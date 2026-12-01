// Inference only. Coefficients and IDF come from the checksum-verified sklearn bundle.
import {identifyCrossPosts} from "./identifyCrossPosts.mjs";
import {eventSearch} from "./eventSearch.mjs";
import fit from './weights.json' with {type:'json'};
const fortnight=14*86400000;
function vector(text){
  const counts=new Map();
  for(const token of text.toLowerCase().match(/[\p{L}\p{N}_]+/gu)||[]){
    if(Array.from(token).length>=2 && Object.hasOwn(fit.idf,token)) counts.set(token,(counts.get(token)||0)+1);
  }
  let squared=0;
  for(const [word,n] of counts){const value=n*fit.idf[word];counts.set(word,value);squared+=value*value}
  return {counts,length:Math.sqrt(squared)};
}
function similarity(a,b){
  if(!a.length||!b.length)return 0;
  let dot=0;for(const [k,v] of b.counts)dot+=v*(a.counts.get(k)||0);
  return dot/(a.length*b.length);
}
const eventText=e=>[e.title||'',e.description||''].join(' ');
const group=e=>(e.title||'').toLowerCase().replace(/\([^)]*\)/g,' ').replace(/\s+at\s+.*$/,'').replace(/[^a-z ]+/g,' ').trim().split(/\s+/).join(' ');
const compare=(a,b)=>a<b?-1:a>b?1:0;
export function discover(events,saved,input,include=()=>true){
  const start=Date.parse(input.as_of), end=input.until?Date.parse(input.until):Infinity;
  const interests=new Set(input.interests||[]),savedTopics=new Set(saved.flatMap(e=>e.tags?.topics||[]));
  const search=input.view==="search"?eventSearch(input.free_text):null;
  const query=search?null:vector([[...interests].join(' '),input.free_text||'',...saved.map(eventText)].join(' '));
  const seen=new Set(),groups=new Map(),pool=[];
  for(const e of [...events].sort((a,b)=>compare(a.start_at,b.start_at)||compare(a.id,b.id))){
    const ms=Date.parse(e.start_at),key=e.duplicate_key||e.id;
    if(e.status!=='active'||ms<start||seen.has(key))continue;
    if(input.source && input.source!==e.source_id)continue;
    seen.add(key);pool.push(e);
    if(ms<start+fortnight)groups.set(group(e),(groups.get(group(e))||0)+1);
  }
  const omitted=new Set([...(input.view==="discover"?input.saved_ids||[]:[]),...(input.seen_ids||[])]);
  const crossPosts=input.collapse_cross_posts?identifyCrossPosts(pool.filter(include)):new Map();
  const results=[];
  const terms=(input.free_text||'').trim().toLowerCase().split(/\s+/).filter(Boolean);
  for(const e of pool){
    const ms=Date.parse(e.start_at);if(ms>=end||omitted.has(e.id)||crossPosts.has(e)||!include(e))continue;
    const ts=new Set(e.tags?.topics||[]),matches=[...ts].filter(t=>interests.has(t)).length;
    let score, relevance;
    if(search){
      relevance=search(e);
      if(relevance<0)continue;
    }else if(input.view==='discover' && ms<start+fortnight){
      const overlap=[...ts].filter(t=>savedTopics.has(t)).length;
      const time=new Date(ms);
      const values=[matches,Number(!!matches),overlap/Math.max(1,new Set([...ts,...savedTopics]).size),
        similarity(query,vector(eventText(e))),(ms-start)/86400000,Math.log1p(Array.from(e.description||'').length),ts.size,
        groups.get(group(e)),Number(e.tags?.free_food==='yes'),Number(e.tags?.free_admission==='yes'),time.getUTCHours(),(time.getUTCDay()+6)%7];
      const logit=values.reduce((sum,v,i)=>sum+fit.coef[i]*(v-fit.mean[i])/fit.scale[i],fit.intercept);
      score=1/(1+Math.exp(-logit));
    }else{
      const text=[eventText(e),e.location||'',[...ts].join(' ')].join(' ').toLowerCase();
      if((interests.size&&!matches)||!terms.every(w=>text.includes(w)))continue;
    }
    results.push({event_id:e.id,title:e.title,start_at:e.start_at,location:e.location??null,url:e.url,description:(e.description||'').slice(0,1800),
      image_url:e.image_url??null,source:e.source_id,topics:[...ts].sort(),...(score===undefined?{}:{score}),relevance});
  }
  results.sort((a,b)=>(b.relevance??b.score??-1)-(a.relevance??a.score??-1)||compare(a.start_at,b.start_at)||compare(a.event_id,b.event_id));
  return {mode:results.some(r=>r.score!==undefined)?'model':'calendar',artifact_id:fit.artifact,as_of:input.as_of,has_more:results.length>input.limit,results:results.slice(0,input.limit).map(({relevance,...event})=>event)};
}
