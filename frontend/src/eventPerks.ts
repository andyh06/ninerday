// A conservative rule-based classifier for perk tags. Evidence must come from
// the organizer's listing. Negative or ambiguous descriptions stay untagged.
export function hasFreeFood(title:string,description?:string){
 const text=[title,description].filter(Boolean).join(" ").replace(/<[^>]+>/g," ").replace(/&nbsp;/gi," ");
 const positive=/\b(?:free|complimentary)\s+(?:(?:light|hot)\s+)?(?:food|pizza|refreshments|snacks|breakfast|lunch|dinner|meal|coffee)\b|\b(?:food|pizza|refreshments|snacks|breakfast|lunch|dinner|meals?)\s+(?:will be |is |are )?(?:provided|served)\s+(?:for free|at no cost)\b/i;
 const excluded=/\b(?:no|without)\s+(?:free\s+)?(?:food|pizza|refreshments|snacks|breakfast|lunch|dinner|meals?)\b|\b(?:food|meals?)\s+(?:available for purchase|sold separately|not provided)\b/i;
 const evidence=text.replace(/\b(?:gluten|dairy|nut|sugar|caffeine)[ -]free\s+\w+/gi,"");
 return positive.test(evidence)&&!excluded.test(evidence);
}
