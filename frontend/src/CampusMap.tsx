import {useEffect,useRef,useState} from "react";
import {MapPin,LocateFixed} from "lucide-react";
import {places,routes,type Bus,type Place} from "./companion";
import {Button} from "./components/ui/button";

type Layer={addTo:(map:Layer)=>Layer;remove:()=>void;bindTooltip:(s:HTMLElement)=>Layer;on:(name:string,cb:()=>void)=>Layer;setView:(c:number[],z:number)=>Layer;panTo:(c:number[])=>Layer};
type Leaflet={map:(e:HTMLElement)=>Layer;layerGroup:()=>Layer;tileLayer:(url:string,opts:object)=>Layer;circleMarker:(c:number[],opts:object)=>Layer;geoJSON:(g:object,o:object)=>Layer};
declare global{interface Window{L?:Leaflet}}
export function CampusMapView({buses,selected,choose,category,setCategory}:{buses:Bus[],selected:string,choose:(p:string)=>void,category:string,setCategory:(s:string)=>void}){
 const [q,setQ]=useState(""),[route,setRoute]=useState(""),[message,setMessage]=useState("");
 const host=useRef<HTMLDivElement>(null), map=useRef<Layer|null>(null);
 const filtered=places.filter(p=>(category==="All"||p.category===category) && [p.name,...p.aliases||[],p.note].join(" ").toLowerCase().includes(q.toLowerCase()));
 const current=places.find(p=>p.id===selected);
 useEffect(()=>{if(!host.current||!window.L)return;const m=window.L.map(host.current).setView([35.307,-80.7335],15);
 window.L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>'}).addTo(m);map.current=m;
 return ()=>{m.remove();map.current=null}},[]);
 useEffect(()=>{const L=window.L,m=map.current;if(!L||!m)return;
 const layer=L.layerGroup().addTo(m);const geometry=routes.find(r=>r.name===route);if(geometry)L.geoJSON(geometry.geometry,{style:{color:geometry.color,weight:5}}).addTo(layer);
 const label=(text:string)=>{const span=document.createElement("span");span.textContent=text;return span};
 for(const p of filtered){const active=p.id===selected;L.circleMarker([p.lat,p.lng],{radius:active?10:5,color:"white",weight:2,fillColor:active?"#b0562f":"#14654c",fillOpacity:1}).bindTooltip(label(p.name)).on("click",()=>choose(p.id)).addTo(layer)}
 if(category==="All"||category==="Bus stops")for(const bus of buses.filter(b=>!route||b.route===route))L.circleMarker([bus.lat,bus.lng],{radius:8,color:"white",weight:2,fillColor:"#604591",fillOpacity:1}).bindTooltip(label(bus.route+" · Bus "+bus.name)).on("click",()=>setMessage(bus.route+" · Bus "+bus.name+" · Reported "+bus.reported)).addTo(layer);
 return ()=>{layer.remove()};
 },[q,category,buses,selected,route,choose]);
 useEffect(()=>{if(current)map.current?.setView([current.lat,current.lng],17)},[current]);
 function pick(p:Place){choose(p.id);setMessage("")}
 return <><div className="tool-fields"><label>Find a place<input type="search" value={q} onChange={e=>setQ(e.target.value)} placeholder="Building, bus stop or amenity"/></label><label>Show<select value={category} onChange={e=>{setCategory(e.target.value);choose("")}}>{["All",...new Set(places.map(p=>p.category))].map(c=><option key={c}>{c}</option>)}</select></label></div>
 {category==="Bus stops"&&<label>Route on map<select value={route} onChange={e=>setRoute(e.target.value)}><option value="">All buses</option>{routes.map(r=><option key={r.name}>{r.name}</option>)}</select></label>}
 <div className="campus-map" ref={host} aria-label="Map of UNC Charlotte"/><div className="map-caption">Campus locations · Purple markers show reporting buses <button onClick={()=>{if(!navigator.geolocation){setMessage("Location unavailable.");return}navigator.geolocation.getCurrentPosition(p=>{map.current?.setView([p.coords.latitude,p.coords.longitude],17);setMessage("Map centered on your location.")},()=>setMessage("Location unavailable. Search for a building instead."))}}><LocateFixed size={15}/> Locate me</button></div>
 {message&&<p role="status">{message}</p>}
 {current&&<div className="selection"><MapPin size={18}/><div><strong>{current.name}</strong><small>{current.note||current.category}</small></div><a href={`https://www.google.com/maps/dir/?api=1&destination=${current.lat},${current.lng}&travelmode=walking`} target="_blank" rel="noreferrer">Directions ↗</a></div>}
 {category==="Classrooms"&&<p>Classroom buildings are mapped. Live room vacancy is unavailable. <a href="https://25live.charlotte.edu/" target="_blank" rel="noreferrer">University room schedule ↗</a></p>}
 {category==="Study spaces"&&<p><a href="https://atkinsreservations.charlotte.edu/" target="_blank" rel="noreferrer">Check Atkins study-room availability ↗</a></p>}
 <details open={!!q}><summary>{filtered.length} mapped places</summary><div className="place-list">{filtered.map(p=><Button variant="ghost" key={p.id} onClick={()=>pick(p)}>{p.name} <small>{p.note}</small></Button>)}</div></details></>;
}
