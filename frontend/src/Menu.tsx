import {useEffect,useState} from "react";
type Data={selected:string,periods:{id:string;name:string}[],stations:{name:string;items:string[]}[]};
export function Menu({hall}:{hall:string}){
 const [period,setPeriod]=useState(""),[attempt,retry]=useState(0),[data,setData]=useState<Data|null>(null),[error,fail]=useState(false);
 useEffect(()=>{const controller=new AbortController();let current=true;setData(null);fail(false);
 const timeout=window.setTimeout(()=>controller.abort(),13000);
 fetch("/api/live/menu?hall="+encodeURIComponent(hall)+(period?"&period="+encodeURIComponent(period):""),{signal:controller.signal}).then(async r=>{
  if(!r.ok)throw Error();const result=await r.json();if(current)setData(result);
 }).catch(()=>{if(current)fail(true)}).finally(()=>clearTimeout(timeout));return()=>{current=false;clearTimeout(timeout);controller.abort()}},[hall,period,attempt]);
 return <section aria-label="Dining hall menu">{error?<div className="menu-recovery"><p role="status">Dining Services hasn’t returned today’s menu.</p><div><button onClick={()=>retry(x=>x+1)}>Retry menu</button><a href={"https://dining.charlotte.edu/dining-options/dining-halls/"+(hall==="sovi"?"sovi":"social-704")+"/"} target="_blank" rel="noreferrer">Official dining hall page ↗</a></div></div>:!data?<p role="status">Checking today’s menu…</p>:<>
 {data.periods.length>0&&<label>Meal<select value={data.selected} onChange={e=>setPeriod(e.target.value)}>{data.periods.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>}
 {data.stations.length?data.stations.map(s=><div key={s.name}><h3>{s.name}</h3><ul>{s.items.map((name,i)=><li key={i}>{name}</li>)}</ul></div>):<p>No menu items published.</p>}</>}</section>
}
