import {Availability} from "./Availability";
import {Menu} from "./Menu";
import {useState} from "react";
import {ArrowRight,BusFront,CarFront,LibraryBig,Coffee,Utensils,BookOpen,MapPin,CalendarDays,RefreshCw} from "lucide-react";
import {type CampusState,type Course,type Tab,type Story,core,places,clockLabel} from "./companion";
import {formatET,type CampusEvent} from "./api";
import {Button} from "./components/ui/button";

export function CheckTime({campus}:{campus:CampusState}){
 return <div className="feed-time"><span>{campus.value?"Checked "+formatET(campus.value.checked,{hour:"numeric",minute:"2-digit",timeZoneName:"short"}):campus.failed?"Campus feeds unavailable":"Checking campus feeds…"}</span><button onClick={campus.retry} aria-label="Refresh campus feeds"><RefreshCw size={15}/></button></div>
}
function pending(c:CampusState){return c.failed||c.value?"Unavailable":"Checking…"}
export function News({items}:{items:Story[]|undefined}){return <div>{items?.length?items.map(n=><details className="news" key={n.url}><summary><small>{formatET(n.date,{month:"short",day:"numeric",year:"numeric"})}</small>{n.title}</summary><p>{n.summary}</p><a href={n.url} target="_blank" rel="noreferrer">Full story ↗</a></details>):<p className="quiet">No updates available.</p>}</div>}
export function Arrivals({campus,stop,setStop}:{campus:CampusState,stop:string,setStop:(s:string)=>void}){
 const f=campus.value?.feeds.arrivals;
 const names=campus.value?.stops||{"7514":"Student Union West","7530":"Student Union East","7512":"Fretwell North","7521":"Robinson Hall South","7533":"Martin Hall","7534":"Lot 6","7536":"East Deck 2"};
 return <><label>Bus stop<select value={stop} onChange={e=>setStop(e.target.value)}>{Object.entries(names).map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>
 {f?.ok?(f.data.rows.length?<ul className="readings">{f.data.rows.slice(0,6).map((r,i)=><li key={i}><span>{r.route} · {r.bus}</span><strong>{r.eta}</strong></li>)}</ul>:<p className="quiet">No recent arrival predictions for this stop.</p>):<p>{pending(campus)}</p>}</>
}
export function Parking({campus}:{campus:CampusState}){
 const f=campus.value?.feeds.parking;
 return <><h2>Parking decks</h2>{f?.ok?<ul className="readings">{f.data.map(d=><li key={d.name}><span>{d.name}</span><Availability percent={d.percent}/></li>)}</ul>:<p>{pending(campus)}</p>}</>
}
export function Facilities({campus}:{campus:CampusState}){
 const f=campus.value?.feeds;
 return <><h2>Facility hours</h2><ul className="readings"><li><span>Atkins Library</span><strong>{f?.library.ok?f.library.data.label:pending(campus)}</strong></li><li><span>Library Café</span><strong>{f?.cafe.ok?f.cafe.data.label:pending(campus)}</strong></li></ul>
 <h3>University Recreation Center</h3>{f?.recreation.ok?f.recreation.data.map(r=><details key={r.dates}><summary>{r.dates}</summary><ul>{r.days.map(day=><li key={day}>{day}</li>)}</ul></details>):<p>{pending(campus)}</p>}<p className="quiet">Live headcounts are unavailable.</p></>;
}
export function Dining({campus,openPlace}:{campus:CampusState,openPlace:(id:string)=>void}){
 const f=campus.value?.feeds;
 const [panel,setPanel]=useState("Locations"),[menu,setMenu]=useState("");
 return <><div className="page-top"><span className="eyebrow">UNC Charlotte</span><h1 className="page-title">Dining</h1></div><div className="seg">{["Locations","Dining updates"].map(x=><button key={x} aria-pressed={panel===x} onClick={()=>setPanel(x)}>{x}</button>)}</div><CheckTime campus={campus}/>
 {panel==="Locations"?<><div className="food-pair">{["sovi","207"].map(id=>{const p=places.find(x=>x.id===id)!;return <div key={id}><img className="dining-photo" alt={id==="sovi"?"South Village Crossing":"Popp Martin Student Union"} src={"https://dining.charlotte.edu/wp-content/uploads/sites/22/2026/03/"+(id==="sovi"?"53759891293_49857e293b_4k-1180x787.jpg":"53288095804_5dcae20f57_6k-scaled-e1773164257262-1180x787.jpg")} loading="lazy" onError={e=>{e.currentTarget.hidden=true}}/><h2>{p.name}</h2><p>{id==="sovi"?"South Village Crossing":"Popp Martin Student Union"}</p><small>Today’s hours unavailable</small><button aria-expanded={menu===id} onClick={()=>setMenu(menu===id?"":id)}>Today’s menu <ArrowRight size={15}/></button><button onClick={()=>openPlace(id)}>View on map <ArrowRight size={15}/></button></div>})}</div>
 {menu&&<><h2>{menu==="sovi"?"SoVi":"Social 704"} menu</h2><Menu key={menu} hall={menu}/></>}{f?.diningNews.ok && f.diningNews.data[0]&&<><h2>Dining bulletin</h2><News items={[f.diningNews.data[0]]}/></>}
 <h2>Library Café</h2><div className="selection"><Coffee size={21}/><div><strong>{f?.cafe.ok?f.cafe.data.label:pending(campus)}</strong><small>Today’s published hours · Atkins Library</small></div></div>
 {f?.closures?.ok&&<details><summary>Dining hall closures this academic year</summary><ul className="readings">{f.closures.data.map(r=><li key={r.dates}><span>{r.reason}</span><strong>{r.dates}</strong></li>)}</ul></details>}
 <details><summary>More dining locations</summary><div className="place-list">{places.filter(p=>p.category==="Dining"&&p.id!=="sovi"&&p.id!=="207").map(p=><button key={p.id} onClick={()=>openPlace(p.id)}>{p.name} <MapPin size={15}/></button>)}</div></details></>:<News items={f?.diningNews.ok?f.diningNews.data:undefined}/>}</>;
}
type HomeProps={campus:CampusState,courses:Course[],events:CampusEvent[],eventStatus:string,open:(tab:Tab)=>void,openMap:(mode:string)=>void,openFacilities:()=>void,openEvent:(e:CampusEvent)=>void};
export function Home({campus,courses,events,eventStatus,open,openMap,openFacilities,openEvent}:HomeProps){
 const f=campus.value?.feeds, next=core.nextClass(courses);
 const first=events.find(e=>e.image_url)||events[0];
 const decks=f?.parking.ok?f.parking.data:[];
 const deck=decks.find(d=>d.name==="Union Deck"&&d.percent!==null)||decks.find(d=>d.name.toLowerCase().includes("union")&&d.percent!==null)||decks.find(d=>d.percent!==null);
 const arrivals=f?.arrivals.ok?f.arrivals.data:undefined;
 const diningBulletin=f?.diningNews.ok?f.diningNews.data[0]:undefined;
 const widgets=[
  {name:"Niner Transit",icon:BusFront,value:arrivals?.rows[0]?.eta|| (f?.buses.ok?f.buses.data.length+" buses reporting":pending(campus)),detail:arrivals?.rows[0]?arrivals.rows[0].route+" · "+arrivals.stop:"Routes and stop arrivals",action:()=>openMap("Transit")},
  {name:"Parking",icon:CarFront,value:deck?deck.percent+"% available":pending(campus),detail:deck?.name||"Deck availability",action:()=>openMap("Parking")},
  {name:"Atkins Library",icon:LibraryBig,value:f?.library.ok?f.library.data.label:pending(campus),detail:"Today’s building hours",action:openFacilities},
  {name:"Dining",icon:Coffee,value:f?.cafe.ok?f.cafe.data.label:diningBulletin?.title||pending(campus),detail:f?.cafe.ok?"Library Café hours today":diningBulletin?"Dining Services · "+formatET(diningBulletin.date,{month:"short",day:"numeric"}):"Dining Services",action:()=>open("Dining")}
 ];
 return <><div className="day-intro"><span className="eyebrow">{formatET(new Date().toISOString(),{weekday:"long",month:"long",day:"numeric"})}</span><h1 className="page-title">Today on campus</h1></div>
 <div className="home-grid"><section className="next-class"><span><CalendarDays size={16}/> Up next</span><h2>{next?next.name:"Your next class"}</h2><p>{next?(next.inProgress?"In progress":formatET(next.date+"T12:00:00Z",{weekday:"short",month:"short",day:"numeric"})+" · "+clockLabel(next.start))+" · "+next.building+" "+next.room:courses.length?"No classes in the next two weeks.":"Add your classes to see what’s next."}</p><button onClick={()=>open("Schedule")}>{next||courses.length?"View schedule":"Add a class"} <ArrowRight size={16}/></button></section>
 <section className="home-highlight"><span className="eyebrow">Campus highlight</span>{first?<button onClick={()=>openEvent(first)}>{first.image_url&&<img src={first.image_url} alt="" onError={e=>{e.currentTarget.hidden=true}}/>}<div><small>{formatET(first.start_at,{weekday:"short",month:"short",day:"numeric",hour:"numeric",minute:"2-digit"})}</small><strong>{first.title}</strong></div><ArrowRight size={17}/></button>:<p>{eventStatus==="loading"?"Finding events…":eventStatus==="error"?"Campus events unavailable.":"No upcoming events in this window."}</p>}</section></div>
 <div className="section-line status-title"><h2>Campus right now</h2><CheckTime campus={campus}/></div>
 <div className="widget-grid">{widgets.map(w=><button className="live-widget" key={w.name} onClick={w.action}><span><w.icon size={20}/>{w.name}</span>{w.name==="Parking"?<Availability percent={deck?.percent??null}/>:<strong>{w.value}</strong>}<small>{w.detail}</small></button>)}</div>
 <div className="shortcuts"><Button variant="outline" onClick={()=>openMap("Study spaces")}><BookOpen size={16}/> Find a study space</Button><Button variant="outline" onClick={()=>openMap("Classrooms")}><MapPin size={16}/> Find a classroom</Button><Button variant="outline" onClick={()=>open("Campus")}><CalendarDays size={16}/> Browse campus events</Button></div></>;
}
