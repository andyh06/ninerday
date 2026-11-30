import { useEffect, useRef, useState, type FormEvent } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowUpRight,
  ArrowRight,
  Bookmark,
  CalendarDays,
  Check,
  Compass,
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

type Tab = "Discover" | "Campus" | "Saved" | "About";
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
}: {
  event: CampusEvent;
  saved: boolean;
  toggle: () => void;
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
          {url ? (
            <a href={url} target="_blank" rel="noreferrer">
              {event.title}
              <ArrowUpRight size={15} />
            </a>
          ) : (
            event.title
          )}
        </h3>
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
  const [tab, setTab] = useState<Tab>("Discover");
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
  }, [filters, attempt]);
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
    tab === "Saved" ? saved : search.state === "ready" ? search.events : [];
  const nav = (
    [
      ["Discover", Compass],
      ["Campus", CampusMap],
      ["Saved", Bookmark],
      ["About", Info],
    ] as const
  ).map(([name, Icon]) => (
    <button
      key={name}
      className={tab === name ? "active" : ""}
      aria-current={tab === name ? "page" : undefined}
      onClick={() => {
        setTab(name);
        setNotice("");
        window.scrollTo({ top: 0 });
      }}
    >
      <Icon size={19} />
      {name}
      {name === "Saved" && saved.length > 0 && <small>{saved.length}</small>}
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
          <nav aria-label="Main">{nav}</nav>
        </div>
      </header>
      <main>
        {tab === "Discover" && (
          <>
            <section className="pass">
              <div className="pass-title">
                <span>UNC Charlotte</span>
                <h1>Campus events</h1>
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
        {(tab === "Discover" || tab === "Saved") && (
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
            {tab === "Discover" && search.state === "loading" ? (
              <div role="status" className="state">
                <span className="spinner" /> Finding events…
              </div>
            ) : tab === "Discover" && search.state === "error" ? (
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
                    tab === "Saved" ? setTab("Discover") : setEditor(true)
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
                    toggle={() => toggle(event)}
                  />
                ))}
              </ol>
            )}
          </section>
        )}
        {tab === "Campus" && (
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
