/* Pure date, schedule, validation, and export helpers. */
(function(root){
  const TZ='America/New_York';
  const pad=n=>String(n).padStart(2,'0');
  function campusNow(date=new Date()){
    const parts=Object.fromEntries(new Intl.DateTimeFormat('en-CA',{timeZone:TZ,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(date).map(p=>[p.type,p.value]));
    return {date:`${parts.year}-${parts.month}-${parts.day}`,time:`${parts.hour}:${parts.minute}`,minute:Number(parts.hour)*60+Number(parts.minute)};
  }
  function addDays(date,n){const d=new Date(date+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10)}
  const weekday=date=>(new Date(date+'T12:00:00Z').getUTCDay()+6)%7;
  const monday=date=>addDays(date,-weekday(date));
  const minutes=t=>Number(t.split(':')[0])*60+Number(t.split(':')[1]);
  const time=n=>`${pad(Math.floor(n/60))}:${pad(n%60)}`;
  function classesOnDate(classes,date){return classes.filter(c=>c.days.includes(weekday(date))&&date>=c.termStart&&date<=c.termEnd).sort((a,b)=>a.start.localeCompare(b.start))}
  function nextClass(classes,now=campusNow()){
    for(let offset=0;offset<14;offset++){
      const date=addDays(now.date,offset);
      const entry=classesOnDate(classes,date).find(c=>offset>0||minutes(c.end)>now.minute);
      if(entry)return {...entry,date,dayOffset:offset,inProgress:offset===0&&minutes(entry.start)<=now.minute,minutesAway:offset*1440+minutes(entry.start)-now.minute};
    }
    return null;
  }
  function validDate(s){return typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&!Number.isNaN(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s}
  const validTime=t=>typeof t==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(t);
  function validateClass(c){return c&&typeof c.id==='string'&&/^[\w-]{1,80}$/.test(c.id)&&typeof c.name==='string'&&c.name.trim().length>0&&c.name.length<=35&&typeof c.title==='string'&&c.title.length<=70&&validTime(c.start)&&validTime(c.end)&&c.start<c.end&&typeof c.building==='string'&&c.building.length>0&&c.building.length<=100&&typeof c.room==='string'&&c.room.length>0&&c.room.length<=20&&Array.isArray(c.days)&&c.days.length>0&&c.days.length<=7&&new Set(c.days).size===c.days.length&&c.days.every(d=>Number.isInteger(d)&&d>=0&&d<=6)&&validDate(c.termStart)&&validDate(c.termEnd)&&c.termEnd>=c.termStart&&c.termEnd<=addDays(c.termStart,730)}
  function overlaps(a,b){return a.id!==b.id&&a.days.some(d=>b.days.includes(d))&&a.start<b.end&&a.end>b.start&&a.termStart<=b.termEnd&&a.termEnd>=b.termStart}
  function availableRooms(rooms,date,start,duration){
    if(!validDate(date)||!validTime(start)||!Number.isFinite(duration)||duration<=0||duration>240)return [];
    const begin=minutes(start),end=begin+duration,day=weekday(date);
    return rooms.filter(r=>begin>=minutes(r.open)&&end<=minutes(r.close)&&!(r.bookings||[]).some(b=>b.days.includes(day)&&begin<minutes(b.end)&&end>minutes(b.start))).map(r=>({...r,until:(r.bookings||[]).filter(b=>b.days.includes(day)&&minutes(b.start)>=end).map(b=>b.start).sort()[0]||r.close}));
  }
  const escapeICS=s=>String(s).replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/,/g,'\\,').replace(/;/g,'\\;');
  function fold(line){let out='',bytes=0;for(const char of line){const size=new TextEncoder().encode(char).length;if(bytes+size>73){out+='\r\n ';bytes=1}out+=char;bytes+=size}return out}
  function calendar(classes){
    const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Ninerday//Schedule//EN','CALSCALE:GREGORIAN','X-WR-CALNAME:Ninerday classes','BEGIN:VTIMEZONE','TZID:America/New_York','BEGIN:DAYLIGHT','DTSTART:20070311T020000','RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU','TZOFFSETFROM:-0500','TZOFFSETTO:-0400','END:DAYLIGHT','BEGIN:STANDARD','DTSTART:20071104T020000','RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU','TZOFFSETFROM:-0400','TZOFFSETTO:-0500','END:STANDARD','END:VTIMEZONE'];
    const stamp=new Date().toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z/,'Z');
    for(const c of classes.filter(validateClass)){
      let dates=[];for(let d=c.termStart;d<=c.termEnd;d=addDays(d,1))if(c.days.includes(weekday(d)))dates.push(d);
      if(!dates.length)continue;
      const first=dates[0].replaceAll('-','');
      lines.push('BEGIN:VEVENT',`UID:${c.id}@ninerday.local`,`DTSTAMP:${stamp}`,`DTSTART;TZID=${TZ}:${first}T${c.start.replace(':','')}00`,`DTEND;TZID=${TZ}:${first}T${c.end.replace(':','')}00`,`RRULE:FREQ=WEEKLY;BYDAY=${[...c.days].sort().map(d=>['MO','TU','WE','TH','FR','SA','SU'][d]).join(',')};COUNT=${dates.length}`,`SUMMARY:${escapeICS(c.name)}`,`DESCRIPTION:${escapeICS(c.title)}`,`LOCATION:${escapeICS(c.building+' '+c.room)}`,'END:VEVENT');
    }
    lines.push('END:VCALENDAR');return lines.map(fold).join('\r\n')+'\r\n';
  }
  function validateBackup(data){return data&&data.version===1&&Array.isArray(data.classes)&&data.classes.length<=100&&data.classes.every(validateClass)&&new Set(data.classes.map(c=>c.id)).size===data.classes.length&&['saved','pinned'].every(k=>Array.isArray(data[k])&&data[k].length<=500&&data[k].every(s=>typeof s==='string'&&/^[\w-]{1,80}$/.test(s)))&&!data.classes.some((a,i)=>data.classes.slice(i+1).some(b=>overlaps(a,b)))}
  const api={TZ,campusNow,addDays,weekday,monday,minutes,time,classesOnDate,nextClass,validateClass,overlaps,availableRooms,calendar,validateBackup};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.NinerCore=api;
})(typeof window!=='undefined'?window:globalThis);
