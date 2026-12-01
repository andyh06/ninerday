const halls={sovi:"587124593191a200db4e68af","207":"58711fef3191a200e44e67a1"};
const dateET=()=>new Intl.DateTimeFormat("en-CA",{timeZone:"America/New_York",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
async function read(url){
 const response=await fetch(url,{signal:AbortSignal.timeout(4000)});
 if(!response.ok)throw Error("Menu unavailable");
 return response.json();
}
export default async function handler(req,res){
 if(req.method!=="GET")return res.status(405).end();
 const {hall,period}=req.query;
 if(!Object.hasOwn(halls,hall)||typeof hall!=="string"||(period!==undefined&&(!/^[a-z\d_-]{1,80}$/i.test(period)||typeof period!=="string")))return res.status(400).json({error:"Invalid menu selection"});
 const date=dateET(), base="https://api.dineoncampus.com/v1/location/"+halls[hall]+"/periods", query="?platform=0&date="+date;
 try{
  const listing=await read(base+query);
  if(!Array.isArray(listing.periods))throw Error();
  const periods=listing.periods.filter(p=>p.id && p.name).map(p=>({id:String(p.id),name:p.name}));
  const selected=period?periods.find(p=>p.id===period):periods[0];
  if(period&&!selected)return res.status(400).json({error:"Meal period unavailable"});
  let stations=[];
  if(selected){
   const menu=await read(base+"/"+encodeURIComponent(selected.id)+query);
   const categories=menu.menu?.periods?.categories;
   if(!Array.isArray(categories))throw Error();
   stations=categories.map(c=>({name:c.name,items:(c.items||[]).map(i=>i.name).filter(Boolean)})).filter(c=>c.items.length);
  }
  res.setHeader("Cache-Control","public, max-age=0, s-maxage=300");
  return res.status(200).json({date,periods,selected:selected?.id||"",stations});
 }catch{return res.status(503).json({error:"Dining Services hasn’t supplied a menu for this request."})}
}
