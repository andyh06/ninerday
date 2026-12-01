import { useEffect, useRef, useState, type FormEvent } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowUpRight,
  ArrowRight,
  Bookmark,
  CalendarDays,
  Check,
  Compass,
  House,
  Info,
  MapPin,
  SlidersHorizontal,
  Sunrise,
  Map as CampusMap,
  Bus,
  Car,
  Utensils,
  BookOpen,
  Dumbbell,
  X,
} from "lucide-react";
import { Button } from "./components/ui/button";
import {
  formatET,
  initial,
  readSaved,
  recommend,
  storageKey,
  topics,
  todayET,
  windowLabel,
  type CampusEvent,
  type Filters,
} from "./api";
import "./style.css";

import {CampusMapView} from "./CampusMap";
import {Schedule} from "./Schedule";
import {Home,Dining,Facilities,Parking,Arrivals,CheckTime,News} from "./Widgets";
import {readCourses,storeCourses,useCampus,type Tab,type Course} from "./companion";
import "./companion.css";
const tabs:Tab[]=["Today","Map","Campus","Dining","Schedule","Saved","About"];
function currentTab():Tab{return tabs.find(t=>t.toLowerCase()===location.hash.slice(1))||"Today"}
const resources = [
  ["Campus map", "Buildings and walking directions", "https://maps.charlotte.edu/", CampusMap],
  ["Niner Transit", "Bus routes and tracking", "https://pats.charlotte.edu/transportation/on-campus-transportation/niner-transit-bus-service/", Bus],
  ["Parking", "Deck availability", "https://parkingavailability.charlotte.edu/", Car],
  ["Dining", "Dining hall and café hours", "https://dineoncampus.com/unccharlotte/hours-of-operation", Utensils],
  ["Atkins Library", "Library hours", "https://library.charlotte.edu/visit-study/hours", BookOpen],
  ["University Recreation", "Gym and pool hours", "https://urec.charlotte.edu/hours", Dumbbell],
] as const;
type Search =
  | { state: "loading" }
  | { state: "error"; message: string }
  | { state: "ready"; events: CampusEvent[]; mode:"model"|"calendar"; sources:Record<string,string> };

function EventRow({
  event,
  saved,
  toggle,
  show,
}: {
  event: CampusEvent;
  saved: boolean;
  toggle: () => void;
  show:()=>void;
}) {
  const url = event.url && /^https?:\/\//i.test(event.url) ? event.url : null;
  const [failedImage, setFailedImage] = useState<string | null>(null);
  const image = event.image_url?.startsWith("https://") && event.image_url !== failedImage
    ? event.image_url : null;
  return (
    <li className={image ? "event with-image" : "event"}>
      {image ? (
        <img className="event-photo" src={image} alt="" width={128} height={96}
          loading="lazy" decoding="async" referrerPolicy="no-referrer"
          onError={() => setFailedImage(image)} />
      ) : (
      <time className="calendar" dateTime={event.start_at}>
        <small>{formatET(event.start_at, { month: "short" })}</small>
        <b>{formatET(event.start_at, { day: "numeric" })}</b>
      </time>)}
      <div className="event-body">
        <div className="event-time">
          {formatET(event.start_at, image ? { weekday:"short", month:"short", day:"numeric" } : { weekday: "short" })} ·{" "}
          {formatET(event.start_at, {
            hour: "numeric",
            minute: "2-digit",
            timeZoneName: "short",
          })}{" "}
          · {formatET(event.start_at, { year: "numeric" })}
        </div>
        <h3>
          <button className="event-detail" onClick={show}>{event.title}</button>
        </h3>
          {url&&<a className="source-link" href={url} target="_blank" rel="noreferrer" aria-label={"Official event page for "+event.title}><ArrowUpRight size={15}/> Official listing</a>}
        <div className="place">
          <MapPin size={14} />
          {event.location || "Location not listed"}
        </div>
        {!!event.topics.length && (
          <div className="tags">
            {event.topics.map((t) => (
              <span key={t}>{t}</span>
            ))}
          </div>
        )}
      </div>
      <Button
        variant="ghost"
        className="save"
        aria-pressed={saved}
        aria-label={(saved ? "Unsave " : "Save ") + event.title}
        onClick={toggle}
      >
        <Bookmark fill={saved ? "currentColor" : "none"} size={20} />
      </Button>
    </li>
  );
}

function FiltersDialog({
  filters,
  apply,
  close,
}: {
  filters: Filters;
  apply: (f: Filters) => void;
  close: () => void;
}) {
  const [draft, setDraft] = useState(filters);
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  function submit(e: FormEvent) {
    e.preventDefault();
    apply(draft);
    close();
  }
  return (
    <dialog ref={ref} onCancel={close} aria-labelledby="filter-title">
      <form onSubmit={submit}>
        <div className="dialog-head">
          <h2 id="filter-title">Search preferences</h2>
          <Button
            type="button"
            variant="ghost"
            aria-label="Close preferences"
            onClick={close}
          >
            <X size={20} />
          </Button>
        </div>
        <label>
          What are you looking for? <span>Optional</span>
          <textarea
            rows={3}
            maxLength={1000}
            value={draft.free_text}
            placeholder="Coding workshops, live music…"
            onChange={(e) => setDraft({ ...draft, free_text: e.target.value })}
          />
        </label>
        <label>
          Start date <span>14-day window · Eastern Time</span>
          <input
            type="date"
            required
            min={todayET()}
            max="2099-12-31"
            value={draft.date}
            onChange={(e) => setDraft({ ...draft, date: e.target.value })}
          />
        </label>
        <label>
          Number of results
          <input
            type="number"
            min={1}
            max={50}
            step={1}
            required
            value={Number.isFinite(draft.limit) ? draft.limit : ""}
            onChange={(e) =>
              setDraft({ ...draft, limit: e.target.valueAsNumber })
            }
          />
        </label>
        <Button type="submit">
          Show events <ArrowRight size={17} />
        </Button>
      </form>
    </dialog>
  );
}

function App() {
  const [tab, switchTab] = useState<Tab>(currentTab);
  function setTab(t:Tab){switchTab(t);location.hash=t.toLowerCase();setNotice("");window.scrollTo({top:0})}
  useEffect(()=>{const sync=()=>{switchTab(currentTab());window.scrollTo({top:0})};window.addEventListener("hashchange",sync);return()=>window.removeEventListener("hashchange",sync)},[]);
  const [section,setSection]=useState("Events"),[source,setSource]=useState("All sources");
  const [mapMode,setMapMode]=useState("Places"),[category,setCategory]=useState("All"),[place,choose]=useState("");
  const [stop,setStop]=useState("7514"),campus=useCampus(stop);
  const [courses,setCourses]=useState(readCourses);
  const [detail,setDetail]=useState<CampusEvent|null>(null);
  const detailRef=useRef<HTMLDialogElement>(null);
  useEffect(()=>{if(detail)detailRef.current?.showModal()},[detail]);
  const [,tick]=useState(0);useEffect(()=>{const t=setInterval(()=>tick(x=>x+1),60000);return()=>clearInterval(t)},[]);
  function updateCourses(c:Course[]){setCourses(c);try{storeCourses(c)}catch{setNotice("Changes kept for this visit. Browser storage is unavailable.")}}
  function openMap(mode:string){setMapMode(["Transit","Parking"].includes(mode)?mode:"Places");setCategory(mode==="Transit"?"Bus stops":mode==="Parking"?"Parking":["Study spaces","Classrooms"].includes(mode)?mode:"All");choose("");setTab("Map")}
  function openPlace(id:string){setCategory("All");setMapMode("Places");choose(id);setTab("Map")}
  function openTab(t:Tab){if(t==="Campus")setSection("Events");setTab(t)}
  const busFeed=campus.value?.feeds.buses;
  const [filters, setFilters] = useState<Filters>(initial);
  const [editor, setEditor] = useState(false);
  const [saved, setSaved] = useState(readSaved);
  const savedRef = useRef(saved);
  const [notice, setNotice] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [search, setSearch] = useState<Search>({ state: "loading" });
  useEffect(() => {
    let current = true;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 45000);
    setSearch({ state: "loading" });
    recommend(
      filters,
      savedRef.current.map((e) => e.event_id),
      controller.signal,
      source==="All sources"?undefined:source==="Niner Engage"?"ninerengage":"campusevents",
    )
      .then((result) => {
        if (current) setSearch({ state: "ready", ...result });
      })
      .catch((err) => {
        if (current)
          setSearch({
            state: "error",
            message: controller.signal.aborted
              ? "The search timed out. Try again in a moment."
              : err instanceof TypeError
                ? "Couldn’t connect. Check your connection and try again."
                : err.message,
          });
      })
      .finally(() => clearTimeout(timer));
    return () => {
      current = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [filters, attempt, source]);
  function toggle(event: CampusEvent) {
    const exists = saved.some((e) => e.event_id === event.event_id);
    if (!exists && saved.length >= 50) {
      setNotice("You can save up to 50 events. Remove one to save another.");
      return;
    }
    const next = exists
      ? saved.filter((e) => e.event_id !== event.event_id)
      : [event, ...saved];
    savedRef.current = next;
    setSaved(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
      setNotice(exists ? "Event removed from Saved." : "Event saved.");
    } catch {
      setNotice("Saved for this visit. Browser storage is unavailable.");
    }
  }
  const rows =
    tab === "Saved" ? saved : search.state === "ready" ? search.events.filter(e=>source==="All sources"||(source==="Niner Engage"?e.url?.includes("ninerengage.charlotte.edu"):e.url?.includes("campusevents.charlotte.edu"))) : [];
  const nav = (
    [
      ["Today", House], ["Map", CampusMap], ["Campus", Compass], ["Dining", Utensils], ["Schedule", CalendarDays],
    ] as const
  ).map(([name, Icon]) => (
    <button
      key={name}
      className={tab === name ? "active" : ""}
      aria-current={tab === name ? "page" : undefined}
      onClick={() => {
        openTab(name);
        setNotice("");
        window.scrollTo({ top: 0 });
      }}
    >
      <Icon size={19} />
      {name}

    </button>
  ));
  return (
    <>
      <header>
        <div className="mast">
          <div className="brand">
            <span className="mark">
              <Sunrise size={23} />
            </span>
            <div className="wordmark">NinerDay<small>Unofficial student companion</small></div>
          </div>
          <nav aria-label="Main">{nav}</nav><div className="head-actions"><button aria-label="Saved events" aria-current={tab==="Saved"?"page":undefined} onClick={()=>setTab("Saved")}><Bookmark size={20}/></button><button aria-label="About NinerDay" onClick={()=>setTab("About")}><Info size={19}/></button></div>
        </div>
      </header>
      <main>
        {tab==="Today"&&<Home campus={campus} courses={courses} events={search.state==="ready"?search.events:[]} eventStatus={search.state} open={openTab} openMap={openMap} openFacilities={()=>{setSection("Facilities");setTab("Campus")}} openEvent={setDetail}/>}
        {tab==="Schedule"&&<Schedule courses={courses} update={updateCourses} onMap={openPlace}/>}
        {tab==="Dining"&&<Dining campus={campus} openPlace={openPlace}/>}
        {tab==="Map"&&<><h1 className="page-title">Campus map</h1><div className="seg">{["Places","Transit","Parking"].map(m=><button key={m} aria-pressed={m===mapMode} onClick={()=>openMap(m)}>{m}</button>)}</div>
          {mapMode!=="Places"&&<CheckTime campus={campus}/>}
          {mapMode==="Transit"&&<><h2>Niner Transit</h2><Arrivals campus={campus} stop={stop} setStop={setStop}/></>}
          {mapMode==="Parking"&&<Parking campus={campus}/>}
          <CampusMapView buses={busFeed?.ok?busFeed.data:[]} selected={place} choose={choose} category={category} setCategory={setCategory}/></>}
        {tab==="Campus"&&<><h1 className="page-title">Campus</h1><div className="seg">{["Events","Updates","Facilities","Resources"].map(name=><button key={name} aria-pressed={section===name} onClick={()=>setSection(name)}>{name}</button>)}</div>
        {section==="Facilities"&&<><CheckTime campus={campus}/><Facilities campus={campus}/></>}
        {section==="Updates"&&<><CheckTime campus={campus}/><h2>Parking &amp; Transportation</h2><News items={campus.value?.feeds.transitNews.ok?campus.value.feeds.transitNews.data:undefined}/><h2>Dining Services</h2><News items={campus.value?.feeds.diningNews.ok?campus.value.feeds.diningNews.data:undefined}/></>}</>}
        {(tab === "Campus" && section==="Events") && (
          <>
            <section className="pass">
              <div className="pass-title">
                <span>UNC Charlotte</span>
                <h2 className="campus-events-title">Campus events</h2>
              </div>
              <div className="stub">
                <span>
                  <CalendarDays size={14} /> Date range
                </span>
                <strong>{windowLabel(filters.date)}</strong>
                <small>Eastern Time</small>
              </div>
            </section>
            <section className="interests" aria-label="Interests">
              <div className="section-line">
                <h2>Your interests</h2>
                <Button variant="outline" onClick={() => setEditor(true)}>
                  <SlidersHorizontal size={16} /> Filters
                </Button>
              </div>
              <label className="source-picker">Calendar<select value={source} onChange={e=>setSource(e.target.value)}>{["All sources","Niner Engage","Campus Events"].map(s=><option key={s}>{s}</option>)}</select></label>
              <div className="chips">
                {topics.map((t) => {
                  const on = filters.interests.includes(t);
                  return (
                    <button
                      key={t}
                      aria-pressed={on}
                      onClick={() =>
                        setFilters({
                          ...filters,
                          interests: on
                            ? filters.interests.filter((i) => i !== t)
                            : [...filters.interests, t],
                        })
                      }
                    >
                      {on && <Check size={14} />} {t}
                    </button>
                  );
                })}
              </div>
            </section>
          </>
        )}
        {((tab === "Campus" && section==="Events") || tab === "Saved") && (
          <section
            className="results"
            aria-label={tab === "Saved" ? "Saved events" : "Ranked events"}
          >
            <div className="section-line">
              <h2>
                {tab === "Saved" ? "Saved events" : search.state === "ready" && search.mode === "model" ? "Recommended for you" : "Upcoming events"}
              </h2>
              {(tab === "Saved" || search.state === "ready") && (
                <span className="count">
                  {rows.length} {rows.length === 1 ? "event" : "events"}
                </span>
              )}
            </div>
            {(tab === "Campus" && section==="Events") && search.state === "loading" ? (
              <div role="status" className="state">
                <span className="spinner" /> Finding events…
              </div>
            ) : (tab === "Campus" && section==="Events") && search.state === "error" ? (
              <div role="alert" className="state">
                {search.message}
                <Button
                  variant="outline"
                  onClick={() => setAttempt((n) => n + 1)}
                >
                  Retry search
                </Button>
              </div>
            ) : rows.length === 0 ? (
              <div className="state">
                {tab === "Saved"
                  ? "Save an event to find it here."
                  : "No events match this window."}
                <Button
                  variant="outline"
                  onClick={() =>
                    tab === "Saved" ? openTab("Campus") : setEditor(true)
                  }
                >
                  {tab === "Saved" ? "Discover events" : "Change window"}
                </Button>
              </div>
            ) : (
              <ol className="event-list">
                {rows.map((event) => (
                  <EventRow
                    key={event.event_id}
                    event={event}
                    saved={saved.some((e) => e.event_id === event.event_id)}
                    show={()=>setDetail(event)}
                    toggle={() => toggle(event)}
                  />
                ))}
              </ol>
            )}
          </section>
        )}
        {tab === "Campus" && section==="Resources" && (
          <section className="campus-tools" aria-labelledby="campus-heading">
            <h1 id="campus-heading">Around campus</h1>
            <div className="resource-list">
              {resources.map(([name, detail, href, Icon]) => (
                <a key={href} href={href} target="_blank" rel="noreferrer">
                  <Icon size={23} aria-hidden="true" />
                  <span><strong>{name}</strong><small>{detail}</small></span>
                  <ArrowUpRight size={16} aria-hidden="true" />
                </a>
              ))}
            </div>
          </section>
        )}
        {tab === "About" && (
          <article className="about">
            <span className="eyebrow">About</span>
            <h1>NinerDay</h1>
            <p>An unofficial student companion for UNC Charlotte, built by Group 13 for DTSC 3602.</p>
            <h2>Campus calendars</h2>
            <p>Listings come from Niner Engage and the UNC Charlotte Campus Events calendar. The guide checks for updates every ten minutes while in use. Open an event title for the organizer’s latest details.</p>
            {search.state === "ready" && Object.entries(search.sources).map(([source, stamp]) =>
              <p key={source}>{source === "campusevents" ? "Campus Events" : "Niner Engage"} checked {formatET(stamp, {month:"short", day:"numeric", hour:"numeric", minute:"2-digit", timeZoneName:"short"})}.</p>)}
            <h2>Finding events</h2>
            <p>Upcoming events are listed by date and filtered by your interests and search terms. When personalized ranking is available, Recommended for you uses the group’s fitted model and your saved events.</p>
            <p>
              Saved events stay in this browser. Their IDs are included in your
              next search.
            </p>
          </article>
        )}
        {detail&&<dialog className="event-dialog" ref={detailRef} onClose={()=>setDetail(null)}><div className="dialog-head"><span className="eyebrow">{detail.url?.includes("ninerengage")?"Niner Engage":"Campus Events"}</span><button aria-label="Close event" onClick={()=>setDetail(null)}><X size={20}/></button></div>{detail.image_url&&<img src={detail.image_url} alt="" onError={e=>{e.currentTarget.hidden=true}}/>}<h2>{detail.title}</h2><p>{formatET(detail.start_at,{weekday:"long",month:"long",day:"numeric",hour:"numeric",minute:"2-digit",timeZoneName:"short"})}</p><p>{detail.location||"Location not listed"}</p>{detail.description&&<p className="event-description">{detail.description}</p>}<div className="tags">{detail.topics.map(t=><span key={t}>{t}</span>)}</div><div className="actions"><Button onClick={()=>toggle(detail)}><Bookmark size={16}/>{saved.some(x=>x.event_id===detail.event_id)?"Unsave event":"Save event"}</Button>{detail.url&&/^https?:\/\//i.test(detail.url)&&<a href={detail.url} target="_blank" rel="noreferrer">Official event page ↗</a>}</div></dialog>}
        {notice && (
          <div className="toast" role="status">
            {notice}
            <button aria-label="Dismiss message" onClick={() => setNotice("")}>
              <X size={15} />
            </button>
          </div>
        )}
        {editor && (
          <FiltersDialog
            filters={filters}
            apply={setFilters}
            close={() => setEditor(false)}
          />
        )}
      </main>
      <nav className="mobile-tabs" aria-label="Mobile navigation">
        {nav}
      </nav>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
