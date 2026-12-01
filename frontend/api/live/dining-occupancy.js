const provider = "https://app.safespace.io";
const halls = {
  sovi: "15da3cfa-044a-4ef7-92d9-f77f54c9fc3b",
  207: "7a9c0a24-920c-42c7-872d-74f1e98bcf01",
};

// The public display opens a scoped guest session and subscribes to this hall.
async function occupancy(space) {
  const signal = AbortSignal.timeout(4500);
  const display = await fetch(provider+"/api/display/live-occupancy/"+space.slice(0,8)+"?view=iconlabel",{signal});
  if (!display.ok) throw Error("Display unavailable");
  const cookies = display.headers.getSetCookie().map(line=>line.split(";",1)[0])
    .filter(line=>/^(socketauth|connect\.sid)=/.test(line)).join("; ");
  const html=await display.text();
  const capacity=Number(html.match(/\bvar maxCapacity\s*=\s*(\d+)/)?.[1]);
  if (!cookies || !(capacity>0)) throw Error("Public display changed");
  const channel=provider+"/veart/socket.io/?EIO=3&transport=polling";
  async function packet(url,body){
    const response=await fetch(url,{signal,headers:{Cookie:cookies,...(body?{"Content-Type":"text/plain;charset=UTF-8"}:{})},...(body?{method:"POST",body}:{})});
    if (!response.ok) throw Error("Display connection failed");
    return response.text();
  }
  const handshake=await packet(channel);
  const sid=handshake.match(/"sid":"([A-Za-z0-9_-]+)"/)?.[1];
  if (!sid) throw Error("Invalid display session");
  const session=channel+"&sid="+sid;
  const subscribe="42"+JSON.stringify(["manualoccupancy:subscribe",space]);
  await packet(session,subscribe.length+":"+subscribe);
  for(let i=0;i<3;i++){
    const reply=await packet(session);
    const data=reply.match(/42\["manualoccupancy:data",\s*(\{[^}]*\})\]/);
    if(!data)continue;
    const value=JSON.parse(data[1]).occupants;
    const count=Number(value);
    if(value==null||value===""||!Number.isInteger(count)||count<0)throw Error("Invalid occupancy");
    return {count,capacity,checked:new Date().toISOString()};
  }
  throw Error("No reading received");
}
export default async function handler(req,res){
  if(req.method!=="GET")return res.status(405).end();
  const readings=await Promise.all(Object.entries(halls).map(async ([hall,space])=>{
    try{return [hall,await occupancy(space)]}catch{return [hall,null]}
  }));
  res.setHeader("Cache-Control","public, max-age=0, s-maxage=60");
  return res.status(200).json(Object.fromEntries(readings));
}
