// Replay the original three serving cases against the exported inference parameters.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {fileURLToPath} from "node:url";
import {discover} from "../supabase/functions/live-calendar/ranking.mjs";

const root=fileURLToPath(new URL("../",import.meta.url));
const catalog=JSON.parse(execFileSync(process.env.PYTHON || "python",["-c",
 "import joblib,json;print(json.dumps(joblib.load('pipeline.joblib')['catalog']))"],
 {cwd:root,maxBuffer:16*1024*1024}).toString());
const cases=JSON.parse(readFileSync(new URL("../evidence/parity-cases.json",import.meta.url)));
for(const {request,expected} of cases){
 const saved=request.saved_ids.map(id=>catalog.find(e=>e.id===id)).filter(Boolean);
 const page=discover(catalog,saved,{...request,view:"discover"});
 assert.deepEqual(page.results.map(e=>e.event_id),expected.results.map(e=>e.event_id));
 for(const [i,e] of page.results.entries())assert(Math.abs(e.score-expected.results[i].score)<1e-12);
}
const first=catalog[0], profile={view:"discover",limit:5,as_of:"2026-12-01T00:00:00Z"};
const later={...first,start_at:"2027-02-01T10:00:00Z",id:"future",status:"active"};
assert.equal(discover([later],[],profile).results[0].event_id,"future");
assert.equal(discover([later],[],{...profile,until:"2027-01-01T00:00:00Z"}).results.length,0);
assert.equal(discover([later],[],{...profile,seen_ids:["future"]}).results.length,0);
console.log("Matched original ranks and scores in all three serving cases; open dates, end dates and skips passed.");

const searchProfile={...profile,view:"search",free_text:"show me bassketball at Halton",saved_ids:["title"]};
const listing=(id,title,location,description)=>({...later,id,duplicate_key:id,title,location,description});
const searchEvents=[
  listing("title","Charlotte Basketball","Halton Arena","Conference game"),
  listing("description","Sports this week","Halton Arena","Come watch basketball"),
  listing("irrelevant","Art at Halton","Halton Arena","An exhibit"),
  listing("elsewhere","Basketball","Recreation Center","Intramural game"),
];
const found=discover(searchEvents,[],searchProfile);
assert.deepEqual(found.results.map(event=>event.event_id),["title"]);
assert.equal(found.results[0].score,undefined);
assert.deepEqual(discover(searchEvents,[],{...searchProfile,free_text:"basketball Halton"}).results.map(event=>event.event_id),["title","description"]);
assert.deepEqual(discover(searchEvents,[],{...searchProfile,seen_ids:["title"]}).results,[]);
const code=listing("workshop","Programming Workshop","Woodward Hall","");
assert.equal(discover([code],[],{...searchProfile,free_text:"coding workshops"}).results[0].event_id,"workshop");
console.log("Keyword search handles aliases, typos, venue and title ranking, saved results, and pagination.");

const online=listing("online","Programming Workshop","https://example.com/meeting","");
const sameTime={...online,id:"cross",duplicate_key:"cross",title:"Programming Workshop at Online",location:null,source_id:"campusevents"};
const otherTime={...sameTime,id:"other",duplicate_key:"other",start_at:"2027-02-01T11:00:00Z"};
const paired=discover([{...online,source_id:"ninerengage"},sameTime,otherTime],[],
  {...searchProfile,free_text:"programming",collapse_cross_posts:true});
assert.deepEqual(paired.results.map(event=>event.event_id),["online","other"]);
