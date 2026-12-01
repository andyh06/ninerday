// Public Searches from the UNC Charlotte 25Live Locations dropdown.
export const locationSearch="https://25live.collegenet.com/pro/uncc#!/home/search/location";
export const roomCalendars = [
 ["Barnard Building",621848,"building-0016"],
 ["Barnhardt Student Activities Center",621302,"building-0046"],
 ["Belk Gym",621306,"building-0017"],
 ["Bioinformatics Building",621307,"building-0068"],
 ["Burson Building",621308],
 ["Cameron Applied Research Center",621309,"building-0042"],
 ["Center City Building",621310],
 ["College of Education Building",621311],
 ["College of Health and Human Services",621312,"building-0063"],
 ["College of Health and Human Services (second public search)",641587],
 ["Colvard Building",621313,"building-0032"],
 ["Cone University Center",621314,"building-0005"],
 ["Denny Building",621315,"denny"],
 ["Dubois Center",836901],
 ["Duke Centennial Hall",621316,"building-0057"],
 ["EPIC Building",621317,"building-0072"],
 ["Fretwell Building",621318,"fretwell"],
 ["Friday Building",621319,"friday"],
 ["Garinger",649534,"building-0009"],
 ["Grigg Hall",621320,"building-0058"],
 ["Harris Alumni Center",621321,"building-0064"],
 ["Kennedy Building",621322,"building-0001"],
 ["Klein Hall",836902,"building-0097"],
 ["Macy Building",621323,"building-0002"],
 ["McEniry Building",621324,"building-0020"],
 ["Mebane Hall",836898,"building-0052"],
 ["Robinson Building",621325,"building-0051"],
 ["Rowe Building",621327,"building-0019"],
 ["Science Building",717791],
 ["Smith Building",621328,"building-0012"],
 ["Storrs Building",621329,"building-0041"],
 ["Student Union",639511,"union"],
 ["Winningham Building",621330,"building-0010"],
 ["Woodward Building",621331,"woodward"],
] as const;

export const calendarUrl=(id:number)=>locationSearch+"/availability/"+id;
export function buildingCalendar(placeId:string){
 const record=roomCalendars.find(([, , id])=>id===placeId);
 return record?calendarUrl(record[1]):undefined;
}
