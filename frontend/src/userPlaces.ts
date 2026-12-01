import {useState} from "react";
import {places} from "./companion";

const key="ninerday.favorite-places.v1";
export function useFavoritePlaces(){
 const [ids,setIds]=useState<string[]>(()=>{
   try{
     const saved=JSON.parse(localStorage.getItem(key)||"[]");
     return Array.isArray(saved)?saved.filter(id=>typeof id==="string"):[];
   }catch{return []}
 });
 function toggle(id:string){
   const next=ids.includes(id)?ids.filter(saved=>saved!==id):[...ids,id];
   setIds(next);
   try{localStorage.setItem(key,JSON.stringify(next))}catch{/* The pin still works during this visit. */}
 }
 return {ids,toggle,places:ids.flatMap(id=>places.filter(place=>place.id===id))};
}
export type FavoritePlaces=ReturnType<typeof useFavoritePlaces>;
