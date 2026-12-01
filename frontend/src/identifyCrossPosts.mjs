function normalize(value){
 return (value||"").normalize("NFKC").toLowerCase().replace(/[\p{P}\p{S}]+/gu," ").trim().replace(/\s+/g," ");
}

// Pair Campus Events and Niner Engage only when their scheduled time, title,
// and venue agree. Repeated sessions and different rooms stay separate.
export function identifyCrossPosts(events){
 const primary=new Map();
 for(const event of events){
   if((event.source||event.source_id)!=="ninerengage"||!event.location)continue;
   const key=Date.parse(event.start_at)+"|"+normalize(event.title+" at "+event.location);
   primary.set(key,event);
 }
 const duplicates=new Map();
 for(const event of events){
   if((event.source||event.source_id)!=="campusevents")continue;
   const match=primary.get(Date.parse(event.start_at)+"|"+normalize(event.title));
   if(match&&(!event.location||normalize(event.location)===normalize(match.location)))duplicates.set(event,match);
 }
 return duplicates;
}
