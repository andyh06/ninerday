import transitStops from "../../src/transit-stops.json" with {type:"json"};
// Each public source fails independently so a delayed provider cannot clear the other widgets.
const et = "America/New_York";
const campusDate = date => new Intl.DateTimeFormat("en-CA", {timeZone:et, year:"numeric",month:"2-digit",day:"2-digit"}).format(date);
const plain = value => String(value ?? "").replace(/<[^>]*>/g," ").replace(/&(?:nbsp|amp|quot|#39|#8217|#8216|#8211|#8212|#8220|#8221|hellip);/g,
  entity => ({"&nbsp;":" ","&amp;":"&","&quot;":'"',"&#39;":"'","&#8217;":"’","&#8216;":"‘","&#8211;":"–","&#8212;":"—","&#8220;":"“","&#8221;":"”","&hellip;":"…"})[entity]).replace(/\s+/g," ").trim();
async function source(url, options={}, html=false) {
  const response=await fetch(url,{...options, signal:AbortSignal.timeout(6500)});
  if(!response.ok) throw Error("Source unavailable");
  return html ? response.text() : response.json();
}
async function hours(id, date) {
  const result=await source("https://atkinsapi.charlotte.edu/hours/",{method:"POST",body:new URLSearchParams({location:id,date})});
  const row=result.data?.find(r=>r.date===date);
  if(!row?.label) throw Error("No published hours");
  return {label:plain(row.label), date};
}
async function libraryOccupancy(){
  const reading=await source("https://atkinsapi.charlotte.edu/occupancy/get/");
  if(typeof reading?.isOpen!=="boolean")throw Error("Invalid library status");
  if(!reading.isOpen)return {isOpen:false,count:null};
  const count=reading.atkins_current_occupancy;
  if(!Number.isSafeInteger(count)||count<0)throw Error("Invalid library count");
  return {isOpen:true,count};
}
async function parking() {
  const data=await source("https://parkingavailability.charlotte.edu/decks");
  if(!Array.isArray(data)||!data.length) throw Error("Missing decks");
  return data.map(d=>({name:d.name,percent:typeof d.percentAvailable==="number" && d.percentAvailable>=0 && d.percentAvailable<=1 ? Math.round(d.percentAvailable*100):null}));
}
const passio="https://passiogo.com/mapGetData.php?";
async function buses(){
  const data=await source(passio+"getBuses=2",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({s0:"1053",sA:1})});
  if(!data.buses || typeof data.buses !== "object") throw Error("Missing bus feed");
  return Object.values(data.buses).map(list=>list?.[0]).filter(v=>v?.userId==="1053" && !Number(v.outdated) && !Number(v.outOfService) && Number(v.latitude)>35 && Number(v.latitude)<36 && Number(v.longitude)<-80 && Number(v.longitude)>-81)
    .map(v=>({id:String(v.busId),name:v.busName,route:v.route,lat:Number(v.latitude),lng:Number(v.longitude),reported:v.created}));
}
const stops=Object.fromEntries(transitStops.map(stop=>[stop.id,stop.name]));
async function arrivals(stop,now){
  const data=await source(passio+"eta=3&userId=1053&stopIds="+stop);
  if(!data.ETAs || typeof data.ETAs!=="object") throw Error("Missing predictions");
  const easternTime = new Intl.DateTimeFormat("en-GB",{timeZone:et,hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23"}).format(now);
  const clock=Date.parse(campusDate(now)+"T"+easternTime+"Z");
  return {stop:stops[stop],rows:(data.ETAs[stop]||[]).filter(r=>{
    const age=clock-Date.parse(String(r.created).replace(" ","T")+"Z");
    return String(r.theStop?.userId)==="1053" && age>=-60000 && age<90000 && r.eta && r.theStop.routeName;
  }).map(r=>{
    const age=clock-Date.parse(String(r.created).replace(" ","T")+"Z");
    return {route:r.theStop.routeName,eta:plain(r.eta),bus:r.busName,expiresAt:now.getTime()+90000-Math.max(0,age)};
  })};
}
async function news(host) {
  const rows=await source("https://"+host+"/wp-json/wp/v2/posts?per_page=4&_fields=id,title,excerpt,date_gmt,link");
  if(!Array.isArray(rows)) throw Error("Missing stories");
  return rows.filter(x=>x.title?.rendered && x.link?.startsWith("https://"+host+"/")).map(x=>({title:plain(x.title.rendered),summary:plain(x.excerpt.rendered),date:x.date_gmt+"Z",url:x.link}));
}
async function closures(now){
  const html=await source("https://dining.charlotte.edu/meal-plans/important-dates/",{},true);
  const year=Number(campusDate(now).slice(0,4)), month=Number(campusDate(now).slice(5,7));
  const start=month>=7?year:year-1;
  const section=html.split("Dining Hall Closures "+start+"-"+(start+1)+"</h2>")[1]?.split("</section>")[0];
  if(!section)throw Error("Current closure calendar unavailable");
  const rows=[...section.matchAll(/<tr>\s*<td[^>]*>([\s\S]*?)<\/td>\s*<td[^>]*>([\s\S]*?)<\/td>\s*<\/tr>/gi)];
  if(!rows.length)throw Error("Closure dates unavailable");
  return rows.map(m=>({dates:plain(m[1]),reason:plain(m[2])}));
}
async function recHours(){
  const html=await source("https://urec.charlotte.edu/home/facilities-hours",{},true);
  const section=html.match(/>University Recreation Center \(UREC\)<\/div>([\s\S]*?)<\/section>/i)?.[1];
  if(!section) throw Error("Schedule not published");
  const periods=[...section.matchAll(/<p[^>]*>([^<>]*\d{4}\s*[-–]\s*[^<>]*\d{4})<\/p>\s*<p>([\s\S]*?)<\/p>/gi)].map(m=>({dates:plain(m[1]),days:m[2].split(/<br\s*\/?>/i).map(plain)}));
  if(!periods.length) throw Error("Hours unavailable");
  return periods;
}
export default async function handler(req,res){
  if(req.method!=="GET")return res.status(405).end();
  const stop=String(req.query?.stop||"7514");
  if(!Object.hasOwn(stops,stop))return res.status(400).json({error:"Unknown stop"});
  const now=new Date();
  const date=campusDate(now);
  const scope=req.query?.scope;
  if(scope&&!["transit","facilities","parking","library-occupancy"].includes(scope))return res.status(400).json({error:"Unknown feed"});
  const tasks={};
  if(!scope||scope==="transit"){tasks.buses=buses();tasks.arrivals=arrivals(stop,now)}
  if(!scope||scope==="parking")tasks.parking=parking();
  if(!scope||scope==="library-occupancy")tasks.libraryOccupancy=libraryOccupancy();
  if(!scope||scope==="facilities")Object.assign(tasks,{library:hours("1",date),cafe:Promise.reject(Error("Dining café hours source unavailable")),recreation:recHours(),closures:closures(now),diningNews:news("dining.charlotte.edu"),transitNews:news("pats.charlotte.edu")});
  const feeds=Object.fromEntries(await Promise.all(Object.entries(tasks).map(async ([key,promise])=>{
    try{return [key,{ok:true,data:await promise}]}catch{return [key,{ok:false}]}
  })));
  res.setHeader("Cache-Control","public, max-age=0, s-maxage="+(scope==="facilities"?600:30));
  return res.status(200).json({checked:new Date().toISOString(),stops,feeds});
}
