import {useEffect,useState} from "react";
import {todayET} from "./api";
import transitStops from "./transit-stops.json";
import geography from "./campus-places.json";

export type Tab = "Today" | "Map" | "Campus" | "Dining" | "Schedule" | "Saved" | "About";
export type Place = typeof geography.places[number];
export const places:Place[]=[
 ...geography.places.filter(p=>p.category!=="Bus stops"),
 ...transitStops.map(p=>({id:"passio-"+p.id,name:p.name,category:"Bus stops",note:"Niner Transit",lat:p.lat,lng:p.lng,aliases:[]})),
];
export const routes=geography.routes;
export type Course={id:string,name:string,title:string,building:string,room:string,days:number[],start:string,end:string,termStart:string,termEnd:string};
type Core={validateClass:(c:Course)=>boolean;overlaps:(a:Course,b:Course)=>boolean;addDays:(date:string,n:number)=>string;weekday:(date:string)=>number;classesOnDate:(c:Course[],date:string)=>Course[];nextClass:(c:Course[])=>Course & {date:string,inProgress:boolean}|null;calendar:(c:Course[])=>string};
declare global { interface Window {NinerCore:Core} }
export const core=window.NinerCore;
const courseKey="ninerday.courses.v1";
export function readCourses():Course[]{try{const list=JSON.parse(localStorage.getItem(courseKey)||"[]");return Array.isArray(list)?list.filter(core.validateClass):[]}catch{return []}}
export const storeCourses=(rows:Course[])=>localStorage.setItem(courseKey,JSON.stringify(rows));
export const freshCourse=():Course=>({id:crypto.randomUUID(),name:"",title:"",building:"",room:"",days:[core.weekday(todayET())],start:"09:00",end:"10:00",termStart:todayET(),termEnd:core.addDays(todayET(),100)});
export type Bus={id:string,name:string,route:string,lat:number,lng:number,reported:string};
export type Deck={name:string,percent:number|null};
export type Story={title:string,summary:string,date:string,url:string};
type Feed<T>={ok:true,data:T}|{ok:false};
export type CampusData={checked:string;stops:Record<string,string>;feeds:{
 parking:Feed<Deck[]>; buses:Feed<Bus[]>; arrivals:Feed<{stop:string;rows:{route:string;eta:string;bus:string}[]}>;
 library:Feed<{label:string;date:string}>;cafe:Feed<{label:string;date:string}>;recreation:Feed<{dates:string;days:string[]}[]>;
 closures?:Feed<{dates:string;reason:string}[]>;diningNews:Feed<Story[]>;transitNews:Feed<Story[]>;
}};
export function useCampus(stop:string){
 const [value,setValue]=useState<CampusData|null>(null);
 const [failed,setFailed]=useState(false);
 const [revision,retry]=useState(0);
 useEffect(()=>{
   let active=true,controller:AbortController|undefined;
   setValue(null);setFailed(false);
   async function update(){
     if(document.hidden || controller)return;
     controller=new AbortController();
     const timer=setTimeout(()=>controller?.abort(),12000);
     try{
       const r=await fetch("/api/live/campus?stop="+encodeURIComponent(stop),{signal:controller.signal});
       if(!r.ok)throw Error();
       const body:CampusData=await r.json();if(!body.checked||!body.feeds||!body.stops)throw Error();
       if(active){setValue(body);setFailed(false)}
     }catch{if(active){setFailed(true);setValue(null)}}finally{clearTimeout(timer);controller=undefined}
   }
   update();const poll=setInterval(update,60000);
   document.addEventListener("visibilitychange",update);
   return()=>{active=false;controller?.abort();clearInterval(poll);document.removeEventListener("visibilitychange",update)};
 },[stop,revision]);
 return {value,failed,retry:()=>retry(n=>n+1)};
}
export type CampusState=ReturnType<typeof useCampus>;
export const clockLabel=(t:string)=>new Intl.DateTimeFormat("en-US",{timeZone:"UTC",hour:"numeric",minute:"2-digit"}).format(new Date("2024-01-01T"+t+":00Z"));
