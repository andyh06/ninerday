import {Availability} from "./Availability";
import {Menu} from "./Menu";
import {useEffect,useRef,useState} from "react";
import {ArrowRight,ArrowUpRight,MapPin,Pin,RefreshCw,X} from "lucide-react";
import {type CampusState,type Story,places} from "./companion";
import type {FavoritePlaces} from "./userPlaces";
import {formatET} from "./api";

export function CheckTime({campus}:{campus:CampusState}){
 return <div className="feed-time"><span>{campus.value?"Checked "+formatET(campus.value.checked,{hour:"numeric",minute:"2-digit",timeZoneName:"short"}):campus.failed?"Campus feeds unavailable":"Checking campus feeds…"}</span><button onClick={campus.retry} aria-label="Refresh campus feeds"><RefreshCw size={15}/></button></div>
}
function pending(c:CampusState){return c.failed||c.value?"Unavailable":"Checking…"}
export function News({items}:{items:Story[]|undefined}){return <div>{items?.length?items.map(n=><details className="news" key={n.url}><summary><small>{formatET(n.date,{month:"short",day:"numeric",year:"numeric"})}</small>{n.title}</summary><p>{n.summary}</p><a href={n.url} target="_blank" rel="noreferrer">Full story ↗</a></details>):<p className="quiet">No updates available.</p>}</div>}
export function Arrivals({campus,stop,setStop}:{campus:CampusState,stop:string,setStop?:(s:string)=>void}){
 const f=campus.value?.feeds.arrivals;
 const names=campus.value?.stops||{"7514":"Student Union West","7530":"Student Union East","7512":"Fretwell North","7521":"Robinson Hall South","7533":"Martin Hall","7534":"Lot 6","7536":"East Deck 2"};
 return <>{setStop&&<label>Bus stop<select value={stop} onChange={e=>setStop(e.target.value)}>{Object.entries(names).map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>}
 {f?.ok?(f.data.rows.length?<ul className="readings">{f.data.rows.slice(0,6).map((r,i)=><li key={i}><span>{r.route} · {r.bus}</span><strong>{r.eta}</strong></li>)}</ul>:<p className="quiet">No recent arrival predictions for this stop.</p>):<p>{pending(campus)}</p>}</>
}
export function Parking({campus}:{campus:CampusState}){
 const f=campus.value?.feeds.parking;
 return <><h2>Parking decks</h2>{f?.ok?<ul className="readings">{f.data.map(d=><li key={d.name}><span>{d.name}</span><Availability percent={d.percent}/></li>)}</ul>:<p>{pending(campus)}</p>}</>
}
const diningSite="https://dineoncampus.com/unccharlotte";
const diningHours=diningSite+"/hours-of-operation";
const halls=[
 {id:"sovi",name:"SoVi",location:"South Village Crossing"},
 {id:"207",name:"Social 704",location:"Popp Martin Student Union"},
] as const;


export function useDiningOccupancy(active:boolean){
 const [data,setData]=useState<Record<string,{count:number;capacity:number;checked:string}|null>|null>(null);
 useEffect(()=>{
  if(!active)return;
  let pending:AbortController|undefined;
  const refresh=()=>{
    if(document.hidden||pending)return;
    const controller=new AbortController();
    pending=controller;
    fetch("/api/live/dining-occupancy",{signal:controller.signal}).then(r=>{if(!r.ok)throw Error();return r.json()})
     .then(next=>{if(!controller.signal.aborted)setData(next)})
     .catch(()=>{if(!controller.signal.aborted)setData({})})
     .finally(()=>{if(pending===controller)pending=undefined});
  };
  refresh();
  const timer=setInterval(refresh,60000);
  document.addEventListener("visibilitychange",refresh);
  return()=>{pending?.abort();clearInterval(timer);document.removeEventListener("visibilitychange",refresh)};
 },[active]);
 return data;
}
type Occupancy=ReturnType<typeof useDiningOccupancy>;
function currentHall(data:Occupancy,id:string){
 const reading=data?.[id];
 return reading&&Date.now()-Date.parse(reading.checked)<150000?reading:null;
}

function OccupancyRing({fraction,label}:{fraction:number|null;label:string}){
 const percent=fraction===null?null:Math.round(Math.min(1,Math.max(0,fraction))*100);
 return <span className="occupancy-ring" role="img" aria-label={percent===null?label:label+" "+percent+" percent"}>
   <span className="occupancy-arc" style={{background:percent===null?undefined:`conic-gradient(var(--ring-ink) ${percent}%, var(--ring-track) 0)`}}/>
   <span aria-hidden="true">{percent===null?"–":percent+"%"}</span>
 </span>;
}

export function CampusSnapshot({campus,occupancy}:{campus:CampusState;occupancy:Occupancy}){
 const [menu,setMenu]=useState<(typeof halls)[number]|null>(null);
 const library=campus.value?.feeds.library;
 const reading=campus.value?.feeds.libraryOccupancy;
 const count=reading?.ok&&reading.data.isOpen?reading.data.count:null;
 const crowd=count!==null?count.toLocaleString("en-US")+" inside":reading?.ok?"Closed":campus.libraryOccupancyLoading?"Checking…":"Count unavailable";
 return <section className="nd-snapshot" id="today-campus" tabIndex={-1} aria-labelledby="snapshot-title">
   <h2 id="snapshot-title">Campus now</h2>
   <div className="nd-snapshot-grid">
    <article className="campus-reading campus-reading-library">
      <OccupancyRing fraction={count===null?null:count/3000} label={count===null?crowd:"Estimated library occupancy"}/>
      <h3>Atkins Library</h3>
      <small>{crowd}</small>
      {library?.ok&&<small>{library.data.label}</small>}
      <a href="https://atkinsreservations.charlotte.edu/" target="_blank" rel="noreferrer">Study rooms <ArrowUpRight size={13}/></a>
    </article>
    {halls.map(hall=>{
      const current=currentHall(occupancy,hall.id);
      const status=current?current.count.toLocaleString("en-US")+" inside":occupancy?"Count unavailable":"Checking…";
      return <article className="campus-reading" key={hall.id}>
        <OccupancyRing fraction={current&&current.capacity>0?current.count/current.capacity:null} label={current?hall.name+" occupancy":status}/>
        <h3>{hall.name}</h3><small>{status}</small>
        <button className="snapshot-menu" onClick={()=>setMenu(hall)} aria-label={hall.name+" menu"}>Menu <ArrowRight size={13}/></button>
      </article>;
    })}
   </div>
   {menu&&<CampusMenu hall={menu} close={()=>setMenu(null)}/>}
 </section>;
}
function CampusMenu({hall,close}:{hall:(typeof halls)[number];close:()=>void}){
 const ref=useRef<HTMLDialogElement>(null);
 useEffect(()=>{ref.current?.showModal()},[]);
 return <dialog ref={ref} className="campus-menu" onClose={close} aria-labelledby="campus-menu-title">
   <div className="dialog-head">
     <h2 id="campus-menu-title">{hall.name} menu</h2>
     <button className="hall-pin" onClick={()=>ref.current?.close()} aria-label="Close menu"><X size={18}/></button>
   </div>
   <Menu hall={hall.id}/>
 </dialog>;
}
export function Facilities({campus}:{campus:CampusState}){
 const feed=campus.value?.feeds.recreation;
 return <details><summary>Recreation center hours</summary>{feed?.ok?feed.data.map(r=><section key={r.dates}><h3>{r.dates}</h3><ul>{r.days.map(day=><li key={day}>{day}</li>)}</ul></section>):<a href="https://urec.charlotte.edu/home/facilities-hours" target="_blank" rel="noreferrer">Official hours ↗</a>}</details>;
}
export function Dining({campus,openPlace,occupancy,favorites}:{campus:CampusState;openPlace:(id:string)=>void;occupancy:Occupancy;favorites:FavoritePlaces}){
 const f=campus.value?.feeds;
 const [menu,setMenu]=useState("");
 return <><div className="page-top dining-heading"><h1 className="page-title">Dining</h1><a href={diningHours} target="_blank" rel="noreferrer">All dining and café hours <ArrowUpRight size={16}/></a></div>
 <div className="nd-dining">{halls.map(hall=>{
    const pinned=favorites.ids.includes(hall.id);
    const current=currentHall(occupancy,hall.id);
    return <article className="dining-hall" key={hall.id}>
      <div className="dining-hall-head"><div><h2>{hall.name}</h2><p>{hall.location}</p></div>
      <button className="hall-pin" aria-label={pinned?"Unpin "+hall.name:"Pin "+hall.name} aria-pressed={pinned} onClick={()=>favorites.toggle(hall.id)}><Pin size={18}/></button></div>
      <div className="hall-reading">
        <OccupancyRing fraction={current&&current.capacity>0?current.count/current.capacity:null} label="Occupancy"/>
        <span><strong>{current?current.count.toLocaleString("en-US")+" inside":occupancy?"Count unavailable":"Checking live count…"}</strong>{current&&<small>Capacity {current.capacity.toLocaleString("en-US")}</small>}</span>
      </div>
      <div className="hall-actions"><button aria-expanded={menu===hall.id} onClick={()=>setMenu(menu===hall.id?"":hall.id)}>Today’s menu <ArrowRight size={15}/></button>
      <button onClick={()=>openPlace(hall.id)}>View on map <MapPin size={15}/></button></div>
      {menu===hall.id&&<Menu key={menu} hall={menu}/>}
    </article>;
 })}</div>
 {f?.closures?.ok&&<details><summary>Dining hall closures this academic year</summary><ul className="readings">{f.closures.data.map(r=><li key={r.dates}><span>{r.reason}</span><strong>{r.dates}</strong></li>)}</ul></details>}
 <details><summary>More dining locations</summary><div className="place-list">{places.filter(p=>p.category==="Dining"&&p.id!=="sovi"&&p.id!=="207").map(p=><button key={p.id} onClick={()=>openPlace(p.id)}>{p.name} <MapPin size={15}/></button>)}</div></details></>;
}
