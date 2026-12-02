import {useState} from "react";
import {ArrowRight, BusFront, CalendarDays, CarFront, ChevronLeft, ChevronRight, Compass, Map, Plus, Pin, Sparkles, BookmarkPlus, X, BookOpen} from "lucide-react";
import {Availability} from "./Availability";
import {CheckTime,CampusSnapshot,type useDiningOccupancy} from "./Widgets";
import {core, places, clockLabel, type CampusState, type Course} from "./companion";
import {formatET, midnightET, todayET, type CampusEvent} from "./api";
import stops from "./transit-stops.json";
import "./today.css";
import type {FavoritePlaces} from "./userPlaces";

type Commute = {mode:"Bus"|"Parking"; stop:string; deck:string};
const commuteKey="ninerday.home.commute.v1";
export function useHomeCommute(){
  const [choice,setChoice]=useState<Commute>(()=>{
    let record: Partial<Commute> | null = null;
    try {record=JSON.parse(localStorage.getItem(commuteKey)||"null")} catch { /* First visit or storage disabled. */ }
    const pinnedStop=record?.stop;
    return {mode:record?.mode==="Parking"?"Parking":"Bus",stop:pinnedStop&&stops.some(s=>s.id===pinnedStop)?pinnedStop:"",deck:typeof record?.deck==="string"?record.deck:""};
  });
  function change(patch:Partial<Commute>){
    const next={...choice,...patch};
    setChoice(next);
    try {localStorage.setItem(commuteKey,JSON.stringify(next))} catch { /* Keep settings for this visit. */ }
  }
  return {...choice,change};
}

type Props={
  favorites:FavoritePlaces;
  date:string; setDate:(date:string)=>void;
  campus:CampusState; courses:Course[]; saved:CampusEvent[]; commute:ReturnType<typeof useHomeCommute>;
  findEvents:(date:string)=>void;
  occupancy:ReturnType<typeof useDiningOccupancy>;
  discoverEvents:()=>void;
  openMap:(mode:string)=>void; openEvent:(event:CampusEvent)=>void;
  openPlace:(id:string)=>void;
  schedule:(date:string,add:boolean)=>void;
};
const stopChoices=[...stops].sort((a,b)=>a.name.localeCompare(b.name));
const shortTime=(instant:string)=>formatET(instant,{hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
const dayLabel=(date:string,options:Intl.DateTimeFormatOptions)=>formatET(date+"T12:00:00Z",options);

function CommutePanel({campus,commute,openMap}:Pick<Props,"campus"|"commute"|"openMap">){
  const {mode,stop,deck,change}=commute;
  const bus=mode==="Bus";
  const feeds=campus.value?.feeds;
  const decks=feeds?.parking.ok?feeds.parking.data:[];

  const arrivals=feeds?.arrivals;
  const stopName=stops.find(s=>s.id===stop)?.name;
  const prediction=arrivals?.ok&&arrivals.data.stop===stopName?arrivals.data.rows:undefined;
  const waiting=!campus.value&&!campus.failed;
  return <section className="nd-commute" id="today-commute" tabIndex={-1} aria-labelledby="commute-title">
    <div className="nd-section"><h2 id="commute-title">My commute</h2><button onClick={()=>openMap(bus?"Transit":"Parking")}>View map <ArrowRight size={15}/></button></div>
    <div className="nd-switch" role="group" aria-label="Commute method">{(["Bus","Parking"] as const).map(value=><button key={value} aria-pressed={mode===value} onClick={()=>change({mode:value})}>{value==="Bus"?<BusFront size={17}/>:<CarFront size={17}/>} {value}</button>)}</div>
    {bus&&<label className="nd-select">My bus stop
      <select value={stop} onChange={e=>change({stop:e.target.value})}>
        <option value="">Choose a stop</option>
        {stopChoices.map(s=><option value={s.id} key={s.id}>{s.name}</option>)}
      </select>
    </label>}
    <div className="nd-reading" aria-live="polite">
      {bus?(stop?(prediction?(prediction.length?<ul>{prediction.slice(0,3).map((r,i)=><li key={i}><span>{r.route}</span><strong>{r.eta}</strong></li>)}</ul>:"No arrivals currently predicted."):(waiting?"Checking arrivals…":"Arrival predictions unavailable.")):"Pick your usual stop to see the next buses."):
        decks.length?<ul className="nd-parking-list">{[...decks].sort((a,b)=>Number(b.name===deck)-Number(a.name===deck)||a.name.localeCompare(b.name)).map(d=><li key={d.name}>
          <div><strong>{d.name}</strong><Availability percent={d.percent}/></div>
          <button aria-label={deck===d.name?"Unpin "+d.name:"Pin "+d.name} aria-pressed={deck===d.name} onClick={()=>change({deck:deck===d.name?"":d.name})}><Pin size={17}/></button>
        </li>)}</ul>:waiting?"Checking parking decks…":"Parking readings unavailable."}
    </div>
    <CheckTime campus={campus}/>
  </section>;
}

export function Today({date,setDate,favorites,campus,courses,saved,commute,occupancy,findEvents,discoverEvents,openMap,openEvent,schedule,openPlace}:Props){
  const today=todayET(), now=new Date();
  const offset=Math.round((Date.parse(date)-Date.parse(today))/86400000);
  const weekStart=core.addDays(today,Math.floor(offset/7)*7);
  const weekEnd=core.addDays(weekStart,6);
  const currentTime=shortTime(now.toISOString());
  const savedDays=new Set(saved.filter(e=>Date.parse(e.start_at)>=now.getTime()).map(e=>new Intl.DateTimeFormat("en-CA",{timeZone:"America/New_York",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(e.start_at))));
  const start=Date.parse(midnightET(date)),end=Date.parse(midnightET(core.addDays(date,1)));
  const classes=core.classesOnDate(courses,date)
    .filter(c=>offset!==0||c.end>currentTime)
    .map(c=>({key:"c-"+c.id,title:c.name,place:[c.building,c.room].filter(Boolean).join(" · "),time:c.start,
      kind:offset===0&&c.start<=currentTime?"In class":"Class", action:()=>schedule(date,false)}));
  const events=saved.filter(e=>{const when=Date.parse(e.start_at);return when>=(offset===0?now.getTime():start)&&when<end})
    .map(e=>({key:"e-"+e.event_id,title:e.title,place:e.location||"",time:shortTime(e.start_at),kind:"Saved event",action:()=>openEvent(e)}));
  const agenda=[...classes,...events].sort((a,b)=>a.time.localeCompare(b.time)||a.title.localeCompare(b.title));
  const next=agenda[0];
  const nextCourse=classes.find(c=>c.key===next?.key);
  const course=nextCourse&&courses.find(c=>"c-"+c.id===nextCourse.key);
  const building=course&&places.find(p=>p.name===course.building);
  const nextDay=offset===0&&!next?[
    ...savedDays,
    ...courses.flatMap(c=>{
      const startDate=c.termStart>today?c.termStart:core.addDays(today,1);
      return Array.from({length:7},(_,i)=>core.addDays(startDate,i))
        .filter(day=>core.classesOnDate([c],day).length>0);
    })
  ].filter(day=>day>today).sort()[0]:undefined;
  const heading="What’s happening "+(offset===0?"today":offset===1?"tomorrow":offset>1&&offset<7?"on "+dayLabel(date,{weekday:"long"}):"on "+dayLabel(date,{weekday:"long",month:"short",day:"numeric"}));
  const agendaCard=<section className="nd-next" data-empty={!next}><div aria-hidden="true" className="nd-date-stamp"><small>{dayLabel(date,{month:"short"})}</small><b>{Number(date.slice(-2))}</b></div><div className="nd-kicker"><CalendarDays size={16}/>{next?(next.kind==="In class"?"In progress":"Up next"):"My agenda"}</div>
        <h2>{next?.title||"Your day is open"}</h2>
        {next&&<p>{[next.kind,clockLabel(next.time)+" ET",next.place].filter(Boolean).join(" · ")}</p>}
        <div className="nd-actions">{next?<button onClick={next.action}>{next.kind==="Saved event"?"Event details":"View schedule"} <ArrowRight size={16}/></button>:<button onClick={()=>schedule(date,true)}><Plus size={16}/> Add a class</button>}{!next&&offset>=0&&<button onClick={()=>findEvents(date)}>{offset===0?"Find events today":"Find events on "+dayLabel(date,{weekday:"long"})} <ArrowRight size={16}/></button>}{building&&<button onClick={()=>openPlace(building.id)}><Map size={16}/> Locate class</button>}</div>
      </section>;
  return <div className="nd-home">
    <div className="nd-heading"><div><h1>{heading}</h1></div>{next&&<button className="nd-round" aria-label="Add a class to this day" onClick={()=>schedule(date,true)}><Plus size={24}/></button>}</div>
    <nav className="nd-jumps" aria-label="On this page">
      <a href="#today-calendar"><CalendarDays size={15}/> Calendar</a>
      <a href="#today-campus"><BookOpen size={15}/> Campus now</a>
      <a href="#today-commute"><BusFront size={15}/> Commute</a>
    </nav>
    <div className="nd-calendar" id="today-calendar" tabIndex={-1} aria-label="Calendar">
      <div className="nd-week-tools">
        <button aria-label="Previous week" onClick={()=>setDate(core.addDays(date,-7))}><ChevronLeft size={19}/></button>
        <span aria-live="polite">{dayLabel(weekStart,{month:"short",day:"numeric"})} – {dayLabel(weekEnd,{...(weekEnd.slice(0,7)!==weekStart.slice(0,7)?{month:"short"}:{}),day:"numeric"})}</span>
        <button aria-label="Next week" onClick={()=>setDate(core.addDays(date,7))}><ChevronRight size={19}/></button>
        <label className="nd-jump"><CalendarDays size={16}/><span>Jump to date</span><input type="date" aria-label="Jump to date" value={date} onChange={e=>{if(e.target.value&&e.target.value.length===10)setDate(e.target.value)}}/></label>
      </div>
    <div className="nd-week" role="group" aria-label="Choose an agenda day">{Array.from({length:7},(_,i)=>{
      const d=core.addDays(weekStart,i);
      const planned=savedDays.has(d)||core.classesOnDate(courses,d).some(c=>d!==today||c.end>currentTime);
      return <button key={d} data-planned={planned} aria-pressed={d===date} aria-label={dayLabel(d,{weekday:"long",month:"long",day:"numeric"})+(planned?", plans scheduled":"")} onClick={()=>setDate(d)}><small>{dayLabel(d,{weekday:"short"})}</small><b>{Number(d.slice(-2))}</b></button>;
    })}</div>
    </div>
    <div className="nd-current-plan">
      {agendaCard}
      {agenda.length>1&&<section className="nd-later"><h2>Later {offset===0?"today":"that day"}</h2>{agenda.slice(1).map(row=><button key={row.key} onClick={row.action}><time>{clockLabel(row.time)}</time><span><b>{row.title}</b><small>{[row.kind,row.place].filter(Boolean).join(" · ")}</small></span><ChevronRight size={16}/></button>)}</section>}
      {nextDay&&<button className="nd-next-day" onClick={()=>setDate(nextDay)}>
        <CalendarDays size={20}/><span><small>Next planned day</small><b>{dayLabel(nextDay,{weekday:"long",month:"short",day:"numeric"})}</b></span><ChevronRight size={18}/>
      </button>}
      {next&&offset>=0&&<button className="nd-next-day" onClick={()=>findEvents(date)}><Compass size={20}/><span><b>{offset===0?"Find events today":"Find events on "+dayLabel(date,{weekday:"long"})}</b></span><ChevronRight size={18}/></button>}
    </div>
    <button className="nd-discover" onClick={discoverEvents} aria-labelledby="nd-discover-title" aria-describedby="nd-discover-text">
      <span className="nd-discover-icon" aria-hidden="true"><Sparkles size={24}/></span>
      <span className="nd-discover-copy">
        <b id="nd-discover-title">Find an event with AI</b>
        <span id="nd-discover-text">Campus events matched to your interests and saved events.</span>
      </span>
      <ArrowRight className="nd-discover-arrow" aria-hidden="true" size={18}/>
    </button>
    <BookmarkPrompt/>
    <div className="nd-campus-grid">
    <CampusSnapshot occupancy={occupancy} campus={campus}/>
    {favorites.places.length>0&&<section className="nd-favorites" aria-label="Pinned places"><h2>Pinned places</h2>
      <div>{favorites.places.map(place=><button key={place.id} onClick={()=>openPlace(place.id)}><Pin size={15}/> {place.name} <ChevronRight size={15}/></button>)}</div>
    </section>}
      <CommutePanel campus={campus} commute={commute} openMap={openMap}/>
    </div>
  </div>;
}


function BookmarkPrompt(){
  const key="ninerday.shortcut.dismissed";
  const [dismissed,setDismissed]=useState(()=>{
    try{return localStorage.getItem(key)==="1"}
    catch{return false}
  });
  const [expanded,setExpanded]=useState(false);
  if(dismissed||matchMedia("(display-mode: standalone)").matches||
    (navigator as Navigator & {standalone?:boolean}).standalone)return null;
  const apple=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
  return <aside className="nd-bookmark" aria-label="Add a shortcut">
    <button className="nd-bookmark-action" onClick={()=>setExpanded(!expanded)} aria-expanded={expanded} aria-controls="bookmark-steps">
      <BookmarkPlus size={17}/> Add NinerDay to your Home Screen
    </button>
    <button className="nd-bookmark-close" aria-label="Dismiss bookmark prompt" onClick={()=>{
      setDismissed(true);
      try{localStorage.setItem(key,"1")}catch{/* Dismiss for this visit. */}
    }}><X size={17}/></button>
    {expanded&&<p id="bookmark-steps">{apple?"In Safari, tap Share, then Add to Home Screen.":"In Chrome, open the ⋮ menu and choose Add to Home screen. You can also bookmark NinerDay from your browser menu."}</p>}
  </aside>;
}
