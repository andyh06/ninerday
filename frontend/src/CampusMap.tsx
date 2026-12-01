import {useEffect,useMemo,useRef,useState} from "react";
import {ArrowLeft,ArrowUpRight,BookOpen,BedDouble,Building2,BusFront,CarFront,CalendarDays,Check,ChevronRight,Utensils,GraduationCap,Layers,LocateFixed,MapPin,Satellite,Minus,Pin,Plus,Printer,Route,Search,X} from "lucide-react";
import iconArt from "./map-icons.json";
import {places,routes,type Bus,type CampusState,type Place} from "./companion";
import {buildingCalendar,calendarUrl,locationSearch,roomCalendars} from "./roomCalendars";
import type {FavoritePlaces} from "./userPlaces";
import {Availability} from "./Availability";
import {Arrivals,CheckTime} from "./Widgets";

type Coord=[number,number];
type Layer={addTo:(m:Layer)=>Layer;remove:()=>void;bindTooltip:(s:HTMLElement,opts?:object)=>Layer;on:(name:string,cb:()=>void)=>Layer;setView:(c:Coord,z:number)=>Layer;zoomIn:()=>void;zoomOut:()=>void;getZoom:()=>number;invalidateSize:()=>void};
type Leaflet={map:(e:HTMLElement,o:object)=>Layer;layerGroup:()=>Layer;tileLayer:(s:string,o:object)=>Layer;geoJSON:(g:object,o:object)=>Layer;divIcon:(o:object)=>object;marker:(c:Coord,o:object)=>Layer;circleMarker:(c:Coord,o:object)=>Layer};
declare global{interface Window{L?:Leaflet}}
const layers=[
 {id:"Buildings",name:"Buildings",icon:Building2,color:"#346e65"},
 {id:"Classrooms",name:"Academic buildings",icon:GraduationCap,color:"#29629a"},
 {id:"Housing",name:"Residence halls",icon:BedDouble,color:"#785538"},
 {id:"Dining",name:"Dining & cafés",icon:Utensils,color:"#ab501f"},
 {id:"Parking",name:"Parking decks",icon:CarFront,color:"#50629d"},
 {id:"Bus stops",name:"Bus stops",icon:BusFront,color:"#036d72"},
 {id:"Buses",name:"Live buses",icon:BusFront,color:"#653a93"},
 {id:"Routes",name:"Bus routes",icon:Route,color:"#515c30"},
 {id:"Study spaces",name:"Study spaces",icon:BookOpen,color:"#825720"},
 {id:"Printing",name:"Printing",icon:Printer,color:"#6e527d"},
] as const;
const defaultLayers=["Buildings","Housing","Classrooms","Dining","Study spaces","Parking"];
const noBuses:Bus[]=[];
function tooltip(text:string){const span=document.createElement("span");span.textContent=text;return span}
const pinArt=new Map(Object.entries(iconArt));
type Props={favorites:FavoritePlaces;campus:CampusState;initialMode:string;initialCategory:string;selected:string;choose:(s:string)=>void;stop:string;setStop:(s:string)=>void;close:()=>void};
export function CampusMapView({favorites,campus,initialMode,initialCategory,selected,choose,stop,setStop,close}:Props){
 const [enabled,setEnabled]=useState<string[]>(()=>initialMode==="Transit"?["Bus stops","Buses","Routes"]:initialCategory==="All"?defaultLayers:[initialCategory]);
 const [panel,setPanel]=useState<string|null>(initialMode==="Places"?null:initialMode);
 const [q,setQ]=useState(""),[route,setRoute]=useState("All routes"),[vehicle,setVehicle]=useState(""),[message,setMessage]=useState(""),[position,setPosition]=useState<Coord|null>(null),[zoom,setZoom]=useState(16),[tileError,setTileError]=useState(false);
 const el=useRef<HTMLDivElement>(null),map=useRef<Layer|null>(null);
 const [basemap,setBasemap]=useState<"aerial"|"streets">("aerial");
 const [outlines,setOutlines]=useState<[number,object][]>([]);
 const current=places.find(p=>p.id===selected),feeds=campus.value?.feeds;
 const buses=feeds?.buses.ok?feeds.buses.data:noBuses;
 const bus=buses.find(v=>v.id===vehicle);
 const decks=feeds?.parking.ok?feeds.parking.data:[];
 const matches=useMemo(()=>places.filter(p=>[p.name,...p.aliases||[],p.note].join(" ").toLowerCase().includes(q.trim().toLowerCase())),[q]);
 const pickPlace=(id:string)=>{choose(id);setVehicle("");setPanel(null);setQ("");setMessage("")};
 const chooseRef=useRef(pickPlace);chooseRef.current=pickPlace;
 useEffect(()=>{
   if(!el.current||!window.L)return;
   const L=window.L,m=L.map(el.current,{zoomControl:false,zoomAnimation:false,markerZoomAnimation:false,minZoom:12,maxZoom:19}).setView([35.3073,-80.7336],16);map.current=m;
   m.on("zoomend",()=>setZoom(m.getZoom()));const ro=new ResizeObserver(()=>m.invalidateSize());ro.observe(el.current);
   const controller=new AbortController();fetch("/campus/outlines.json",{signal:controller.signal}).then(r=>r.json()).then(setOutlines).catch(()=>{});
   return ()=>{controller.abort();ro.disconnect();m.remove();map.current=null};
 },[]);
 useEffect(()=>{
   const m=map.current,L=window.L;
   if(!m||!L)return;
   const aerial=basemap==="aerial";
   let loaded=false;
   setTileError(false);
   const tile=L.tileLayer(aerial?
     "https://openmaps.uncc.edu/opengis/rest/services/Basemaps/Aerial_Basemap/MapServer/tile/{z}/{y}/{x}":
     "https://tile.openstreetmap.org/{z}/{x}/{y}.png",{
     maxZoom:19,
     attribution:aerial?'<a href="https://maps.charlotte.edu/">UNC Charlotte Facilities · aerial imagery</a>':'© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a> · UNC Charlotte Facilities'
   }).addTo(m);
   tile.on("tileload",()=>{loaded=true;setTileError(false)}).on("tileerror",()=>{if(!loaded)setTileError(true)});
   return ()=>{tile.remove()};
 },[basemap]);
 useEffect(()=>{
   const m=map.current,L=window.L;if(!m||!L)return;
   const group=L.layerGroup().addTo(m);
   for(const [kind,geometry] of outlines){
     const green=kind>=500;if(!green&&!enabled.some(x=>x==="Buildings"||x==="Classrooms"))continue;
     L.geoJSON(geometry,{interactive:false,style:{color:green?"#9fbd95":"#879789",weight:1,fillColor:green?"#c7dcb0":"#d1d4c2",fillOpacity:basemap==="aerial"?.24:.68}}).addTo(group);
   }
   if(enabled.includes("Routes"))for(const r of routes.filter(r=>route==="All routes"||r.name===route))L.geoJSON(r.geometry,{interactive:false,style:{color:r.color,weight:5,opacity:.9}}).addTo(group);
   return ()=>group.remove();
 },[outlines,enabled,route,basemap]);
 useEffect(()=>{
   const m=map.current,L=window.L;if(!m||!L)return;const g=L.layerGroup().addTo(m);
   for(const p of places.filter(p=>enabled.includes(p.category)||p.id===selected)){
     const style=layers.find(l=>l.id===p.category);if(!style)continue;
     const active=p.id===selected;
     const small=!active&&zoom<17&&(p.category==="Classrooms"||p.category==="Buildings"||p.category==="Housing");
     const icon=L.divIcon({html:'<span class="pin-shape" style="--pin:'+style.color+'">'+(small?'':pinArt.get(style.id==="Dining"&&/(starbucks|coffee|cup|caf[ée])/i.test(p.name)?"Cafe":style.id==="Dining"&&/\bmarket\b/i.test(p.name)?"Market":style.id))+'</span>',className:'campus-pin'+(active?' chosen':'')+(small?' compact':''),iconSize:small?[13,13]:[30,30],iconAnchor:small?[6,6]:[15,15]});
     L.marker([p.lat,p.lng],{icon,title:p.name,alt:p.name,zIndexOffset:active?1500:small?-200:0}).bindTooltip(tooltip(p.name),{direction:"top",offset:[0,-12]}).on("click",()=>chooseRef.current(p.id)).addTo(g);
   }
   if(enabled.includes("Buses"))for(const b of buses.filter(b=>route==="All routes"||route.toLowerCase().replace(/\s+line$/,"")===b.route?.toLowerCase())){
    const icon=L.divIcon({html:'<span class="pin-shape live-bus">'+pinArt.get("Buses")+'</span>',className:"campus-pin",iconSize:[32,32],iconAnchor:[16,16]});
    L.marker([b.lat,b.lng],{icon,title:b.route+" · "+b.name,alt:"Bus "+b.name,zIndexOffset:1200}).bindTooltip(tooltip(b.route+" · "+b.name)).on("click",()=>{choose("");setVehicle(b.id);setPanel(null);setQ("");setMessage("")}).addTo(g);
   }
   if(position)L.circleMarker(position,{radius:7,color:"white",weight:3,fillColor:"#2869cb",fillOpacity:1}).addTo(g);
   return ()=>g.remove();
 },[enabled,selected,buses,zoom,route,position,choose]);
 useEffect(()=>{if(current)map.current?.setView([current.lat,current.lng],17)},[current]);
 function layer(id:string){setEnabled(prev=>prev.includes(id)?prev.filter(x=>x!==id):[...prev,id]);choose("");setVehicle("")}
 function show(name:string){choose("");setVehicle("");setQ("");setPanel(p=>p===name?null:name);
   if(name==="Transit")setEnabled(p=>[...new Set([...p,"Bus stops","Routes","Buses"])]);
   if(name==="Parking")setEnabled(p=>[...new Set([...p,"Parking"])]);
 }
 function select(p:Place){setEnabled(prev=>prev.includes(p.category)?prev:[...prev,p.category]);pickPlace(p.id)}
 function locate(){if(!navigator.geolocation){setMessage("Location unavailable.");return}
   navigator.geolocation.getCurrentPosition(r=>{const c:Coord=[r.coords.latitude,r.coords.longitude];setPosition(c);map.current?.setView(c,17);setMessage("Your location")},()=>setMessage("Location unavailable. Search for a place."),{timeout:10000})}
 useEffect(()=>{const key=(e:KeyboardEvent)=>{if(e.key!=="Escape")return;if(panel||current||vehicle){setPanel(null);setQ("");choose("");setVehicle("")}else close()};window.addEventListener("keydown",key);return()=>window.removeEventListener("keydown",key)},[panel,current,vehicle,choose,close]);
 const selectedDeck=decks.find(d=>d.name===current?.name);
 const stopId=current?.id.startsWith("passio-")?current.id.slice(7):undefined;
 useEffect(()=>{if(stopId)setStop(stopId)},[stopId,setStop]);
 return <section className="map-screen" aria-label="Campus map">
   <div className="map-canvas" ref={el} aria-label="Interactive campus map"/>
   <div className="map-toolbar"><button className="map-round" aria-label="Exit map" onClick={close}><ArrowLeft/></button><div className="map-search"><Search size={18}/><input aria-label="Find a place" placeholder="Search campus" type="search" value={q} onChange={e=>{setQ(e.target.value);setPanel(e.target.value?"Search":null)}}/></div><button className="map-round" aria-label="Map layers" aria-expanded={panel==="Layers"} onClick={()=>show("Layers")}><Layers/></button></div>
   <div className="map-quick">{["Transit","Parking","Places","Calendars"].map(name=><button className={panel===name?"on":""} key={name} onClick={()=>show(name)}>{name==="Transit"?<BusFront/>:name==="Parking"?<CarFront/>:name==="Calendars"?<CalendarDays/>:<MapPin/>}{name}</button>)}</div>
   <div className="map-tools"><button aria-label={basemap==="aerial"?"Switch to street map":"Switch to aerial map"} title={basemap==="aerial"?"Street map":"Aerial map"} onClick={()=>setBasemap(basemap==="aerial"?"streets":"aerial")}><Satellite/></button><button aria-label="Zoom in" onClick={()=>map.current?.zoomIn()}><Plus/></button><button aria-label="Zoom out" onClick={()=>map.current?.zoomOut()}><Minus/></button><button aria-label="My location" onClick={locate}><LocateFixed/></button></div>
   {(message||tileError)&&<div role="status" className="map-msg">{message||"Base map unavailable. Try switching map styles."}</div>}
   {(panel||current||bus)&&<div className="map-sheet"><div className="sheet-head"><h2>{panel==="Search"?"Search results":panel==="Layers"?"Map layers":panel==="Transit"?"Niner Transit":panel==="Parking"?"Parking decks":panel==="Places"?"Campus places":panel==="Calendars"?"Building calendars":current?.name||bus?.route}</h2><button aria-label="Close map panel" onClick={()=>{setPanel(null);setQ("");choose("");setVehicle("")}}><X size={18}/></button></div>
    {panel==="Calendars"&&<ul className="map-calendars">{roomCalendars.map(([name,id])=><li key={id}><a href={calendarUrl(id)} target="_blank" rel="noreferrer">{name} <ArrowUpRight size={14}/></a></li>)}</ul>}
    {panel==="Layers"&&<div className="layer-list">{layers.map(l=><button key={l.id} aria-pressed={enabled.includes(l.id)} onClick={()=>layer(l.id)}><span style={{color:l.color}}><l.icon size={18}/>{l.name}</span>{enabled.includes(l.id)?<Check size={18}/>:<i/>}</button>)}</div>}
    {(panel==="Search"||panel==="Places")&&<div className="map-results">{matches.length?matches.map(p=><button key={p.id} onClick={()=>select(p)}><span><strong>{p.name}</strong><small>{p.category} · {p.note}</small></span><ChevronRight size={17}/></button>):<p>No places match that search.</p>}</div>}
    {panel==="Transit"&&<><CheckTime campus={campus}/><Arrivals campus={campus} stop={stop} setStop={id=>{setStop(id);const p=places.find(p=>p.id==="passio-"+id);if(p)map.current?.setView([p.lat,p.lng],17)}}/><label>Route layer<select value={route} onChange={e=>setRoute(e.target.value)}>{["All routes",...routes.map(r=>r.name)].map(n=><option key={n}>{n}</option>)}</select></label></>}
    {panel==="Parking"&&<><CheckTime campus={campus}/><div className="map-results">{decks.length?decks.map(d=><button key={d.name} onClick={()=>{const p=places.find(p=>p.category==="Parking"&&p.name===d.name);if(p)select(p)}}><strong>{d.name}</strong><Availability percent={d.percent}/></button>):<p>Deck availability unavailable.</p>}</div></>}
    {current&&<><p>{current.category} · {current.note}</p>{selectedDeck&&<Availability percent={selectedDeck.percent}/>}
     <div className="map-detail-actions"><a href={`https://www.google.com/maps/dir/?api=1&destination=${current.lat},${current.lng}&travelmode=walking`} target="_blank" rel="noreferrer">Walking directions <ArrowUpRight size={16}/></a>
     {current.category==="Bus stops"&&(stopId?<div className="map-arrivals"><strong>Arrivals</strong>{stop===stopId?<Arrivals campus={campus} stop={stopId}/>:<p>Checking arrivals…</p>}</div>:<small>Arrival times unavailable for this stop.</small>)}
     {(current.category==="Study spaces"||current.category==="Dining"||current.id==="library")&&<button aria-pressed={favorites.ids.includes(current.id)} onClick={()=>favorites.toggle(current.id)}><Pin size={15}/>{favorites.ids.includes(current.id)?"Unpin place":"Pin place"}</button>}
     {current.category==="Study spaces"&&<a href="https://atkinsreservations.charlotte.edu/" target="_blank" rel="noreferrer">Study rooms ↗</a>}
     {buildingCalendar(current.id)&&<a href={buildingCalendar(current.id)} target="_blank" rel="noreferrer">Building calendar ↗</a>}
     {current.id!=="library"&&current.category==="Classrooms"&&!buildingCalendar(current.id)&&<a href={locationSearch} target="_blank" rel="noreferrer">Room schedule ↗</a>}</div></>}
    {bus&&<p>Bus {bus.name} · Reported {bus.reported}</p>}
   </div>}
 </section>
}
