# NinerDay

An unofficial UNC Charlotte student companion built by DTSC 3602 Group 13. Plan a day around classes and saved events, check the next bus or parking availability, and discover something worth staying on campus for.

[Open NinerDay](https://ninerday.vercel.app/), [interactive API docs](https://n-a-testing--charlotte-events-d4-api.us-east.modal.run/docs), [submission release](https://github.com/n-a-testing/charlotte-events-d4/tree/d5-ninerday-final.1)

| In the app | Try it |
| --- | --- |
| Today | Pick a day, add a recurring class, then use **Locate class** for a recognized building. Pin a bus stop or parking deck for your commute. |
| Campus | Select interests, swipe right to save an event, or switch to a chronological list. Open the organizer’s listing for registration. |
| Map | Search a building, show transit or parking layers, and open walking directions. |
| Dining | Choose a dining hall and meal period. When a menu is unavailable, retry or open its official page. |

## How NinerDay finds events

Open **Campus → Events → For you** to get a ranked deck. Choose interests, describe what you feel like doing, or swipe right to save an event. A save removes that event from future suggestions and includes its ID in the next search. Swipe left skips a card for the current discovery session.

For example, a student who selects *technology*, types *robotics*, and saves a coding workshop gives the model three clues. It compares each candidate’s topics with the selected and saved topics, then compares its title and description with the student’s combined preference text. A robotics meetup can move higher when those signals align. The model combines them with timing and event metadata, so one matching word never guarantees first place.

| Fitted pipeline step | What it does during a search |
| --- | --- |
| `EventProfileFeatures` | Builds 12 numbers for each student–event pair. They capture topic overlap, similarity to saved topics, TF-IDF text similarity, days ahead, description length, topic count, repeated-title group size, free food, free admission, UTC hour and weekday. Topic overlap contributes both a count and a yes/no indicator. |
| `StandardScaler` | Centers and scales those numbers using the means and scales stored with the model. |
| `LogisticRegression` | Combines the scaled features with fitted weights. Higher scores appear first. Ties use start time, then event ID. |

Discovery scores active events in the next 14 days after removing duplicates. Later matching events follow in date order. **By date** browses chronologically. The 14 days describe the model’s candidate window. Students can browse all published future dates. Saving an event changes the inputs to a later search. The fitted weights stay fixed.

D3 used synthetic student profiles and AI-assigned relevance ratings. A score expresses relative relevance for this prototype. Attendance was never measured. The original TF-IDF vocabulary comes from seven historical events, so new words can contribute little or nothing to text matching. The Today agenda uses only a student’s recurring classes and saved events in chronological order.

## Architecture

The React and TypeScript frontend runs on Vercel. A Vercel API route requests current events from a Supabase Edge Function that refreshes the two official calendars and queries the database. For an eligible Discover request, the route also tries the FastAPI model on Modal. If that endpoint is unavailable, the Edge Function can score candidates from the same exported vocabulary, scaling parameters and weights. The response identifies scored and chronological results. No training runs during a request.

FastAPI loads the fitted scikit-learn bundle once per process. Its live endpoint reads current Supabase candidates and looks up saved IDs. The original `/recommendations` endpoint uses the frozen 915-event D4 snapshot for reproducible replay. A database read failure returns HTTP 503. Timetables and saved events stay in browser storage. Only event preferences and saved IDs go with a recommendation request.

Model implementation and checks are in [pipeline_def.py](pipeline_def.py), [the Edge scorer](supabase/functions/live-calendar/ranking.mjs), and [the three-case parity test](tests/discovery-ranking.mjs).

## Deployed verification

The November 30, 2026 production check covered the Today agenda, class creation, saved commute choices, live parking, the full-screen map and swipe-to-save at 390 px and 1280 px. An isolated browser run covered feed failures and retries, validation errors, timeouts, empty results and local persistence. All 15 Python tests passed in the pinned environment, and all three existing ranking cases matched the original scores and order.

The deployed API reports a loaded fitted artifact and a Supabase catalog. All 11 deployment checks passed, including all three ranking replays. The largest score difference from the original bundle was 2.22 × 10⁻¹⁶. A production Vercel discovery request returned three events with the response header `X-NinerDay-Ranker: modal`. The Postman collection passed all 15 assertions across five deployed requests in Newman.

[Postman collection](postman_collection.json), [assertion results](evidence/ninerday-postman-run.json), [deployed parity results](evidence/d5-deployed-verification.json)

## Local setup

Use Python 3.12 and Node 22.12 or later.

~~~sh
python3.12 -m venv .venv
source .venv/bin/activate
pip install -r requirements-lock.txt
python -m unittest discover -s tests -v
uvicorn serve:app --port 8000
~~~

In a second terminal:

~~~sh
cd frontend
npm ci
npm run dev
~~~

Vite proxies live searches to the published Vercel API. Local D4 replay requests default to the embedded catalog. Set CATALOG_SOURCE=supabase to exercise the database adapter and supply the two server variables below. A request can omit all preferences. The API accepts eight known interests, up to 1,000 characters of text, a timezone-aware timestamp and a limit of 1–50.

## Data access

Database project: charlotte-events-data (spmwoqrgyjilbivzodxw). The snapshot is keyed by artifact 53e6aec34c8af66dd1fd. The import script verifies pipeline.sha256, unique event IDs, record count and exclusion of reserved IDs before exporting the catalog. It does not fit a model.

The D5 table and RPC already exist in the project. For an empty installation, apply database/schema.sql once, then run the following pipeline with a trusted database connection. An existing snapshot ID rejects a repeated insert. Do not replace it in place.

~~~sh
set -o pipefail
python database/export_snapshot.py | psql "$DATABASE_URL" -v ON_ERROR_STOP=1
~~~

The public client roles have no table or function access. Server-side reads use the service role. DATABASE_URL is needed only for manual import.

For a fresh live catalog, apply database/live.sql and the output of database/export_exclusions.py together in a transaction, then deploy supabase/functions/live-calendar/index.ts as d5-live-calendar with JWT verification enabled. Never publish held-out event payloads. Successful feed generations replace availability atomically. Failed refreshes retain the last successful generation for up to 24 hours. Saved IDs can still resolve older records.

## Deploy

1. In Modal workspace **n-a-testing**, create a custom secret named **charlotte-d5-catalog**. Set SUPABASE_URL to https://spmwoqrgyjilbivzodxw.supabase.co and SUPABASE_SECRET_KEY to a server secret key from this project. Keep the values in the Modal secret store.
2. Verify the workspace with `MODAL_PROFILE=n-a-testing modal token info`, then run `MODAL_PROFILE=n-a-testing modal deploy modal_serve.py`. The deployment updates the existing D4-compatible API. The Modal image sets CATALOG_SOURCE=supabase and ALLOWED_ORIGINS to the production Vercel origin.
3. Deploy the frontend directory as a Vite project on Vercel using npm ci, npm run build and output directory dist. The server function needs LIVE_FEED_ANON_KEY (the Charlotte project’s legacy anon JWT) to invoke the JWT-protected d5-live-calendar Edge Function. The Edge Function uses its platform-provided service key for database operations.
4. On /health, verify artifact_loaded is true, the artifact ID matches, and catalog_source is supabase. Health checks the fitted artifact. A successful recommendation also exercises the database.

## Verification

Run the local suite above for validation, deterministic predictions, unavailable artifacts, disallowed database configuration, and explicit database failure. To check deployed ranking parity, run from a local bundle-mode environment:

~~~sh
python verify_api.py --base-url https://n-a-testing--charlotte-events-d4-api.us-east.modal.run
~~~

To run the isolated desktop and mobile browser tests, run `npx playwright install chromium` and `npm run test:ui` from frontend/. These tests intercept requests in the test browser and use synthetic UI fixtures. They exercise saved IDs, browser persistence, loading, empty results, timeouts, 422/503 responses, offline behavior and retry.

Import postman_collection.json into Postman and run the collection. Its deployed checks cover health, the configured Supabase adapter, pipeline information, the valid ranking order and invalid requests. Capture the Postman runner and individual response views after a passing run.

The D5 database parity record in evidence/d5-database-parity.json compares all three original cases with actual rows read through the Supabase window function. Its scope is a local replay. Other preexisting evidence files date from D4.

## Student companion

NinerDay opens on Today. Map, Campus, Dining and Schedule are primary tabs. Bookmarks and About are in the header. The personal timetable is stored on the device. Campus combines the UNC Charlotte and Niner Engage calendars. Select a calendar to browse only that source, or open an event to see its details and save it.

The Vercel function at `GET /api/live/campus` reads UNC Charlotte Parking Availability (`/decks`), Passio GO agency 1053 (bus locations and stop predictions), the Atkins hours API (building and café), University Recreation's published operating periods, Dining Services' academic-year closures and Dining and PaTS news. It uses public endpoints with no additional credentials. It returns per-source availability, its retrieval timestamp and campus-local times. Parking readings are percentages **available**. Transit predictions older than five minutes are omitted. Check the stop selector in Map → Transit to change stops. The map includes the university's October 19, 2026 public campus-map coordinates and published route paths. Leaflet's license is in `frontend/public/campus/leaflet/LICENSE`. Map tiles are attributed to OpenStreetMap contributors.

Dining-hall menus are requested on demand via `GET /api/live/menu?hall=sovi` or `hall=207`. Dine on Campus can decline server requests. A failed lookup shows an unavailable state with retry. Current classroom vacancy and facility headcounts require a permitted source. The map identifies buildings and study spaces without making room availability claims. Dining hall exterior photographs are from UNC Charlotte Dining Services. The library café hours, closures and dining news have independent sources.

Today combines recurring classes with saved upcoming events in Eastern Time. Pick a day in the week strip to see its agenda or add a class. Choose a bus stop or parking deck under My commute. These choices stay in this browser. Opening Today does not request event rankings. To verify, reload, compare the pinned reading with View map, select another stop, and search for a building. Add a recurring class under Schedule, reload and confirm its details. Open Campus → Events, choose each calendar and check that event details show the correct source. The existing `npm run test:ui` command in `frontend` exercises the companion and event flows on desktop and mobile.

### Swipe discovery and map

Campus → Events opens a swipe deck. Swipe right to save, swipe left to skip, or use the buttons and keyboard arrows. Undo restores the last card in the current batch. List switches to chronological browsing. Both views default to all upcoming published dates, with optional inclusive Eastern start and end dates. The fitted model ranks the near-term candidate pool using the original 14-day evaluation horizon. Later matches follow in calendar order.

Apply `database/discovery.sql` after the existing live schema. Deploy the entire `supabase/functions/live-calendar` folder, including `ranking.mjs` and `weights.json`. Discovery can serve the learned features, standardization and logistic coefficients in the Edge Function if the live Modal model endpoint is unavailable. The historical Modal API retains its existing contract. To reproduce the server-side parameter file from the original artifact, run `python database/export_ranker.py > supabase/functions/live-calendar/weights.json`. This reads the fitted artifact without training.

Run `node tests/discovery-ranking.mjs` from the repository root in the project Python environment to verify rank and score parity on the three existing serving cases.

The map fills the viewport. 51 in-area stop pins use Passio GO’s published coordinates and prediction IDs for agency 1053. Search by campus place name, tap a pin, or toggle layers individually. Local polygon overlays use 172 published features from UNC Charlotte Facilities' campus GIS layers 1, 2, 3, 501, 502 and 503. Street tiles require a connection. The colored parking bars indicate percentage available, with red below 15%, amber below 40%, and green at 40% and above.


## Student journeys update

Today opens a chronological event search for the selected Eastern day and offers the next planned day in the coming week when today is clear. The commute map opens a pinned stop or recognized deck. Discover offers an optional shared-topic explanation and uses organizer imagery when available. Examples of shared topics explain the match displayed on the card. The fitted scoring pipeline and historical API contract are unchanged.

The campus endpoint accepts additive `scope` query values `facilities`, `parking` and `transit`. The original unscoped response remains available. Vercel caches facility feeds for ten minutes independently of stop selection. The browser requests parking every minute and transit every 30 seconds while visible, with short edge caching for both. These fast feeds serve changing availability and arrivals. CDN caching is per edge and is not a hard global upstream request limit. The arrival endpoint attaches an expiration to each prediction and the app removes expired readings even when the page remains open.

Official Dining Services hall pages link to maintained hours. In-app daily hours for SoVi and Social 704 still lack a verified machine-readable feed. Published closure notices, current menus and hours remain separate. Classroom vacancy and UREC occupancy remain unavailable. See the local setup and deploy sections above for credentials and commands. Run the browser suite with `npm run test:ui`, or set `UI_BASE_URL` for a deployed version with isolated request fixtures.
