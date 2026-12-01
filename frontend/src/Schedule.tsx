import {useState} from "react";
import {ArrowUpRight, CalendarPlus, MapPin} from "lucide-react";
import {core,clockLabel,freshCourse,places,type Course} from "./companion";
import {buildingCalendar} from "./roomCalendars";
import {todayET} from "./api";
import {Button} from "./components/ui/button";
const days=["Mon","Tue","Wed","Thu","Fri","Sat","Sun"];
export function Schedule({courses,update,onMap,initialDay,adding}:{initialDay:string;adding:boolean;courses:Course[];update:(c:Course[])=>void;onMap:(id:string)=>void}){
 const [date,setDate]=useState(initialDay||todayET()),[draft,edit]=useState<Course|null>(()=>adding?{...freshCourse(),termStart:initialDay,days:[core.weekday(initialDay)]}:null),[error,setError]=useState("");
 const rows=core.classesOnDate(courses,date);
 function change(c:Partial<Course>){if(draft)edit({...draft,...c});setError("")}
 function select(d:Course|null){edit(d);setError("")}
 function save(e:React.FormEvent){e.preventDefault();if(!draft)return;
 const c={...draft,name:draft.name.trim(),building:draft.building.trim(),room:draft.room.trim()};
 if(!core.validateClass(c)){setError("Check the weekdays, room, term dates and start/end times.");return}
 if(courses.some(other=>core.overlaps(c,other))){setError("This class overlaps another class in your schedule.");return}
 update([...courses.filter(x=>x.id!==c.id),c]);setDate(Array.from({length:7},(_,i)=>core.addDays(c.termStart,i)).find(d=>c.days.includes(core.weekday(d)))||date);select(null)}
 const entry=(c:Course)=>{
   const place=places.find(p=>p.name.toLowerCase()===c.building.toLowerCase());
   const calendar=place?buildingCalendar(place.id):undefined;
   return <div className="agenda-row" key={c.id}>
     <div><small>{days.filter((_,i)=>c.days.includes(i)).join(" · ")} · {clockLabel(c.start)} – {clockLabel(c.end)}</small><strong>{c.name}</strong><span>{c.building} · {c.room}</span></div>
     <div className="agenda-actions"><button onClick={()=>select({...c})}>Edit</button>
       {place&&<button aria-label={"Map "+c.building} onClick={()=>onMap(place.id)}><MapPin size={17}/></button>}
       {calendar&&<a href={calendar} target="_blank" rel="noreferrer" aria-label={c.building+" room calendar"}>Room calendar <ArrowUpRight size={14}/></a>}
     </div>
   </div>;
 };

 return <section className="schedule-layout"><div className="section-line"><h1 className="page-title">My schedule</h1>{!draft&&<Button onClick={()=>select(freshCourse())}><CalendarPlus size={16}/> Add class</Button>}</div>
 {draft?<form className="course-form" onSubmit={save}><h2>{courses.some(c=>c.id===draft.id)?"Edit class":"Add a class"}</h2>
 <label>Course name<input required maxLength={35} value={draft.name} placeholder="ITSC 2214" onChange={e=>change({name:e.target.value})}/></label>
 <div className="tool-fields"><label>Building<input required maxLength={100} list="buildings" value={draft.building} onChange={e=>change({building:e.target.value})}/><datalist id="buildings">{places.filter(p=>p.category==="Classrooms"||p.category==="Buildings").map(p=><option key={p.id} value={p.name}/>)}</datalist></label><label>Room<input required maxLength={20} value={draft.room} onChange={e=>change({room:e.target.value})}/></label></div>
 <fieldset><legend>Meeting days</legend><div className="chips">{days.map((d,i)=><button type="button" aria-pressed={draft.days.includes(i)} key={d} onClick={()=>change({days:draft.days.includes(i)?draft.days.filter(x=>x!==i):[...draft.days,i]})}>{d}</button>)}</div></fieldset>
 <div className="tool-fields">{(["start","end","termStart","termEnd"] as const).map((k,i)=><label key={k}>{["Start time","End time","Term begins","Term ends"][i]}<input required type={i<2?"time":"date"} value={draft[k]} onChange={e=>change({[k]:e.target.value})}/></label>)}</div>
 {error&&<p role="alert">{error}</p>}<div className="actions"><Button type="submit">Save class</Button><Button variant="outline" type="button" onClick={()=>select(null)}>Cancel</Button>{courses.some(c=>c.id===draft.id)&&<button type="button" onClick={()=>{if(window.confirm("Remove this class from your timetable?")){update(courses.filter(c=>c.id!==draft.id));select(null)}}}>Remove class</button>}</div></form>
 :<><label className="date-field">Day · Eastern Time<input type="date" required value={date} onChange={e=>e.target.value&&setDate(e.target.value)}/></label>{rows.length?rows.map(entry):<p className="quiet">No classes scheduled for this day.</p>}
 {courses.length>0&&<details><summary>All classes ({courses.length})</summary>{courses.map(entry)}</details>}</>}</section>;
}
