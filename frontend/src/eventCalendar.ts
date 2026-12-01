import type {CampusEvent} from "./api";
const escapeText=(value:string)=>value.replace(/\\/g,"\\\\").replace(/\r\n|\r|\n/g,"\\n").replace(/[,;]/g,c=>"\\"+c);
const timestamp=(date:Date)=>date.toISOString().slice(0,19).replace(/[-:]/g,"")+"Z";
// iCalendar recommends folding content lines at 75 octets. Continuations
// reserve one octet for the leading space.
const encoder=new TextEncoder();
function fold(line:string){
 let output="",width=0;
 for(const char of line){
  const bytes=encoder.encode(char).length;
  if(width+bytes>75){output+="\r\n ";width=1}
  output+=char;width+=bytes;
 }
 return output;
}
export function downloadCalendar(event:CampusEvent){
 const lines=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//NinerDay//Campus Events//EN","BEGIN:VEVENT",
  "UID:"+escapeText(event.event_id)+"@ninerday.vercel.app","DTSTAMP:"+timestamp(new Date()),
  "DTSTART:"+timestamp(new Date(event.start_at)),"SUMMARY:"+escapeText(event.title)];
 if(event.location)lines.push("LOCATION:"+escapeText(event.location));
 if(event.url&&/^https?:\/\/[^\r\n]+$/i.test(event.url))lines.push("URL:"+event.url);
 lines.push("END:VEVENT","END:VCALENDAR");
 const url=URL.createObjectURL(new Blob([lines.map(fold).join("\r\n")+"\r\n"],{type:"text/calendar;charset=utf-8"}));
 const link=document.createElement("a");
 link.href=url;link.download="ninerday-event.ics";
 document.body.append(link);link.click();link.remove();
 window.setTimeout(()=>URL.revokeObjectURL(url),10000);
}
