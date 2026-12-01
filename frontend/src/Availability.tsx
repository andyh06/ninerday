export function Availability({percent}:{percent:number|null}){
 const tone=percent===null?"unknown":percent<15?"low":percent<40?"medium":"high";
 const label=percent===null?"Unknown":tone==="low"?"Nearly full":tone==="medium"?"Limited":"Space available";
 return <span className={"availability availability-"+tone} aria-label={percent===null?"Availability unknown":percent+"% available · "+label}>
   <b>{percent===null?"Unavailable":percent+"% available"}</b><span className="availability-track" aria-hidden="true"><i style={{width:(percent??0)+"%"}}/></span><small>{label}</small>
 </span>;
}
