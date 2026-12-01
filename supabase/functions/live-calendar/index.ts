import { XMLParser } from "npm:fast-xml-parser@4.5.3";

import {hasFreeFood} from "./eventPerks.ts";
import {discover} from "./ranking.mjs";

const feeds = {
  campusevents: "https://campusevents.charlotte.edu/calendar.xml",
  ninerengage: "https://ninerengage.charlotte.edu/events.rss",
};
const terms = {
  technology: /\b(technology|coding|computer|robotics?|engineering)\b/i,
  arts: /\b(arts?|music|theatre|dance|concert)\b/i,
  sports: /\b(sports?|soccer|basketball|tennis|athletics)\b/i,
  wellness: /\b(wellness|mental health|stress|yoga)\b/i,
  career: /\b(career|resume|internships?)\b/i,
  community: /\b(volunteer|service|community)\b/i,
  academic: /\b(study|tutoring|academic|learning|dissertation)\b/i,
  culture: /\b(culture|cultural|international)\b/i,
};
const mediaTags = new Set(["enclosure", "thumbnail", "content"]);
const xml = new XMLParser({
  removeNSPrefix: true,
  parseTagValue: false,
  ignoreAttributes: false,
  isArray: name => name === "item",
  updateTag(name, _path, attrs) {
    // Preserve the scalar shape of RSS fields such as GUIDs with isPermaLink.
    if (!mediaTags.has(name)) for (const key of Object.keys(attrs)) delete attrs[key];
    return name;
  }
});

type Media = { "@_url"?: string; "@_type"?: string; "@_medium"?: string };
type FeedItem = Record<string, string> & Partial<Record<"enclosure" | "thumbnail" | "content", Media | Media[]>>;

function eventImage(item: FeedItem): string | null {
  for (const entry of [item.enclosure, item.content, item.thumbnail].flat()) {
    if (!entry?.["@_url"]) continue;
    if (entry["@_type"] && !entry["@_type"].startsWith("image/")) continue;
    if (entry["@_medium"] && entry["@_medium"] !== "image") continue;
    try {
      const url = new URL(entry["@_url"]);
      if (url.protocol === "https:" && !url.username && !url.password &&
          !url.pathname.includes("/assets/main/thumbs/event-")) return url.href;
    } catch { /* Some feeds omit the attachment URL. */ }
  }
  return null;
}
const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
async function rpc(name:string, body:object) {
  const r = await fetch(Deno.env.get("SUPABASE_URL")+"/rest/v1/rpc/"+name, {
    method:"POST", headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json"},
    body:JSON.stringify(body), signal:AbortSignal.timeout(20000),
  });
  if(!r.ok) throw new Error(name+" returned "+r.status);
  const text=await r.text();
  return text ? JSON.parse(text) : null;
}

const clean = (s:unknown) => String(s ?? "").replace(/<[^>]*>/g," ").replace(/&nbsp;/gi," ").replace(/&amp;/gi,"&").replace(/\s+/g," ").trim();
async function hash(value:string) {
  const bytes=new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value)));
  return Array.from(bytes,b=>b.toString(16).padStart(2,"0")).join("");
}
async function normalize(item:FeedItem, source:keyof typeof feeds) {
  const engage=source==="ninerengage";
  const rawDate=String((engage?item.start:item.date) || "");
  if(!/(GMT|Z|[+-]\d\d:?\d\d)$/i.test(rawDate)) return null;
  const ms=Date.parse(rawDate);
  const title=clean(item.title).replace(/^\w{3} \d{1,2}, \d{4}:\s*/,"");
  const link=String(item.link || "").replace(/\/$/,"");
  if(!title || !item.guid || !Number.isFinite(ms) || !link.startsWith(new URL(feeds[source]).origin+"/")) return null;
  if((engage && String(item.status).toLowerCase()!=="confirmed") || /\bcancell?ed\b/i.test(title)) return null;
  const html=String(item.description||"");
  const desc=engage ? html.match(/<div[^>]*class="p-description[^"]*"[^>]*>([\s\S]*?)<\/div>/i)?.[1] : html.split(/Additional Information can be found at|<a href="mailto:/i)[0];
  const description=clean(desc??html);
  const text=title+" "+description+" "+clean(item.category);
  const start_at=new Date(ms).toISOString().replace(".000Z","+00:00");
  const canonical=html.match(/https:\/\/ninerengage\.charlotte\.edu\/event\/\d+/)?.[0]||link;
  return {id:await hash(source+":"+item.guid),source_id:source,title,description,url:link,image_url:eventImage(item),start_at,
    location:clean(item.location)||null,status:"active", duplicate_key:await hash(canonical+"|"+start_at),
    tags:{topics:Object.entries(terms).filter(([,regex])=>regex.test(text)).map(([t])=>t),
      free_food:/\bfree food\b/i.test(text)?"yes":"unknown",free_admission:/\bfree admission\b/i.test(text)?"yes":"unknown"}};
}

async function refresh(row:{source:keyof typeof feeds,attempted_at:string}) {
  const response=await fetch(feeds[row.source],{signal:AbortSignal.timeout(12000)});
  if(!response.ok) throw new Error(row.source+" returned "+response.status);
  const channel=xml.parse(await response.text()).rss?.channel;
  if(!channel || !channel.title) throw new Error("Invalid "+row.source+" RSS");
  const items=channel.item || [];
  const events=(await Promise.all(items.map((item:FeedItem)=>normalize(item,row.source)))).filter(Boolean);
  if(items.length && !events.length && !items.every((x:Record<string,string>)=>/cancell?ed/i.test(String(x.status)+" "+x.title))) throw new Error("No usable entries for "+row.source);
  await rpc("d5_publish_feed",{feed:row.source,stamp:row.attempted_at,items:events});
}

const json=(body:object,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"no-store"}});
Deno.serve(async req=>{
  if(req.method!=="POST") return json({error:"POST required"},405);
  let input;
  try {input=await req.json()} catch {return json({error:"Invalid JSON"},422)}
  const {as_of,interests=[],free_text="",limit=10,saved_ids=[],source}=input || {};
  if((source!==undefined && !Object.hasOwn(feeds,source)) || !Number.isInteger(limit)||limit<1||limit>50||!Array.isArray(interests)||interests.length>8||
    !interests.every(i=>Object.hasOwn(terms,i))||typeof free_text!=="string"||free_text.length>1000||
    !Array.isArray(saved_ids)||saved_ids.length>50||!saved_ids.every(i=>typeof i==="string"&&/^[a-zA-Z0-9_-]{1,128}$/.test(i))||
    (as_of!==undefined && (typeof as_of!=="string" || !Number.isFinite(Date.parse(as_of))))) return json({error:"Invalid search"},422);
  const {view,until,seen_ids=[],free_food_only=false}=input||{};
  if(typeof free_food_only!=="boolean"||(free_food_only&&!view)||(view!==undefined && !["discover","browse","search"].includes(view)) ||
    (until!=null && (typeof until!=="string" || !Number.isFinite(Date.parse(until)) || Date.parse(until)<=Date.parse(as_of))) ||
    !Array.isArray(seen_ids)||seen_ids.length>2000||!seen_ids.every(i=>typeof i==="string"&&/^[a-zA-Z0-9_-]{1,128}$/.test(i)))
    return json({error:"Invalid discovery filters"},422);
  const start=Math.max(Date.now(),as_of?Date.parse(as_of):0);
  try {
    const claims=await rpc("d5_claim_feeds",{});
    const refreshed=await Promise.allSettled(claims.map(refresh));
    for(const result of refreshed) if(result.status==="rejected") console.error(String(result.reason));
    if(view){
      const startISO=new Date(start).toISOString();
      const snapshot=await rpc("d5_discovery_catalog",{starts_at:startISO,saved:saved_ids});
      if(!Object.keys(snapshot.sources).length)return json({error:"Calendar temporarily unavailable"},503);
      const savedById=new Map(snapshot.saved.map(e=>[e.id,e]));
      const history=saved_ids.map(id=>savedById.get(id)).filter(Boolean);
      return json({...discover(snapshot.events,history,{view,until,seen_ids,as_of:startISO,interests,free_text,saved_ids,source,limit,collapse_cross_posts:true},free_food_only?(event)=>hasFreeFood(event.title,event.description):undefined),sources:snapshot.sources});
    }
    const snapshot=await rpc("d5_current_window",{starts_at:new Date(start).toISOString(),saved:[]});
    if(!Object.keys(snapshot.sources).length) return json({error:"Calendar temporarily unavailable"},503);
    const seen=new Set();
    const words=free_text.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const results=[];
    for(const e of snapshot.events.sort((a,b)=>a.start_at.localeCompare(b.start_at)||a.id.localeCompare(b.id))) {
      if(source && e.source_id!==source) continue;
      if(seen.has(e.duplicate_key)) continue;
      seen.add(e.duplicate_key);
      if(saved_ids.includes(e.id) || (interests.length && !e.tags.topics.some(t=>interests.includes(t)))) continue;
      const text=(e.title+" "+e.description+" "+(e.location||"")+" "+e.tags.topics.join(" ")).toLowerCase();
      if(!words.every(word=>text.includes(word))) continue;
      results.push({event_id:e.id,title:e.title,description:clean(e.description).slice(0,1800),start_at:e.start_at,location:e.location,url:e.url,image_url:e.image_url??null,source:e.source_id,topics:e.tags.topics});
      if(results.length===limit) break;
    }
    return json({mode:"calendar",sources:snapshot.sources,as_of:new Date(start).toISOString(),results});
  } catch(err) {console.error(String(err));return json({error:"Calendar temporarily unavailable"},503)}
});
