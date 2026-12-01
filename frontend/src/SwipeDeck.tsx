import {useRef,useState} from "react";
import {ArrowRight,Bookmark,MapPin,RotateCcw,X} from "lucide-react";
import {formatET,type CampusEvent} from "./api";

import {hasFreeFood} from "./eventPerks";

type Props={interestMatch?:string;event:CampusEvent;save:()=>void;skip:()=>void;undo?:()=>void;details:()=>void};
export function SwipeDeck({event,save,skip,undo,details,interestMatch}:Props){
 const drag=useRef<{x:number,y:number}|null>(null);
 const [offset,setOffset]=useState(0),[broken,setBroken]=useState(false);
 const photo=!broken&&event.image_url?.startsWith("https://")?event.image_url:null;
 function release(dx:number,dy:number){drag.current=null;setOffset(0);if(Math.abs(dx)>65 && Math.abs(dx)>1.3*Math.abs(dy)){if(dx>0)save();else skip()}}
 return <div className="deck-shell">
  <article className="swipe-card" tabIndex={0} aria-label={event.title+". Swipe right to save or left to skip."}
   onKeyDown={e=>{if(e.target!==e.currentTarget||e.repeat)return;if(e.key==="ArrowLeft"||e.key==="ArrowRight"){e.preventDefault();if(e.key==="ArrowRight")save();else skip()}}}
   style={{transform:offset?`translateX(${Math.max(-105,Math.min(105,offset))}px) rotate(${offset/32}deg)`:undefined}}
   onPointerDown={e=>{if(!e.isPrimary||e.button!==0||(e.target as Element).closest("button"))return;drag.current={x:e.clientX,y:e.clientY};e.currentTarget.setPointerCapture(e.pointerId)}}
   onPointerMove={e=>{if(drag.current&&e.isPrimary)setOffset(e.clientX-drag.current.x)}}
   onPointerUp={e=>{if(drag.current&&e.isPrimary)release(e.clientX-drag.current.x,e.clientY-drag.current.y)}}
   onPointerCancel={()=>{drag.current=null;setOffset(0)}}>
   <div className={"deck-cover "+(photo?"has-photo":"date-cover")}>
    {photo?<img src={photo} alt="" referrerPolicy="no-referrer" draggable={false} onError={()=>setBroken(true)} />:<div className="poster-date"><span>{formatET(event.start_at,{month:"long"})}</span><b>{formatET(event.start_at,{day:"numeric"})}</b></div>}
    <span className="deck-source">{event.url?.includes("ninerengage")?"Niner Engage":"Campus Events"}</span>
    {Math.abs(offset)>20&&<span className="swipe-intent">{offset>0?"Save":"Skip"}</span>}
   </div>
   <div className="deck-copy"><small>{formatET(event.start_at,{weekday:"long",month:"short",day:"numeric",hour:"numeric",minute:"2-digit",timeZoneName:"short"})}</small><h2>{event.title}</h2>
    {event.location&&<div className="place"><MapPin size={15}/>{event.location}</div>}
    {hasFreeFood(event.title,event.description)&&<span className="free-food-tag">Free food</span>}
    {event.topics.length>0&&<div className="tags">{event.topics.map(t=><span key={t}>{t}</span>)}</div>}
    {interestMatch&&<details className="match-explanation" onPointerDown={e=>e.stopPropagation()}><summary>Why this event?</summary><p>{interestMatch}</p></details>}
    <button className="inline-action" onClick={details}>Event details <ArrowRight size={15}/></button>
   </div>
  </article>
  <div className="deck-actions"><button aria-label="Undo last swipe" disabled={!undo} onClick={undo}><RotateCcw size={19}/></button><button onClick={skip}><X size={19}/> Skip</button><button className="deck-save" onClick={save}><Bookmark size={18}/> Save</button></div>
  <p className="gesture-hint">Swipe left to skip · Swipe right to save</p>
 </div>
}
