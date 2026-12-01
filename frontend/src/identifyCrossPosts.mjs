function normalize(value){
 return (value||"").normalize("NFKC").toLowerCase().replace(/[\p{P}\p{S}]+/gu," ").trim().replace(/\s+/g," ");
}

// Pair Campus Events and Niner Engage only when their scheduled time, title,
// and venue agree. Repeated sessions and different rooms stay separate.
export function identifyCrossPosts(events){
 const primary=new Map();
 for(const event of events){
   if((event.source||event.source_id)!=="ninerengage")continue;
   const title=normalize(event.title);
   const labels=new Set([title]);
   if(event.location)labels.add(normalize(event.title+" at "+event.location));
   if(/^https?:\/\//i.test(event.location||""))labels.add(title+" at online");
   for(const label of labels){
     const key=Date.parse(event.start_at)+"|"+label;
     primary.set(key,primary.has(key)?null:event);
   }
 }
 const duplicates=new Map();
 for(const event of events){
   if((event.source||event.source_id)!=="campusevents")continue;
   const match=primary.get(Date.parse(event.start_at)+"|"+normalize(event.title));
   if(match&&(!event.location||normalize(event.location)===normalize(match.location)))duplicates.set(event,match);
 }
 return duplicates;
}
