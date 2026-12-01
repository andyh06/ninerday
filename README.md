# NinerDay

An unofficial UNC Charlotte student companion from DTSC 3602, Group 13. Browse upcoming campus events starting today in Eastern Time. Current listings are imported from Niner Engage and UNC Charlotte Campus Events on demand, at most once per source every ten minutes. The About screen shows the last successful refresh for each available source.

[NinerDay](https://ninerday.vercel.app), [Modal API](https://n-a-testing--charlotte-events-d4-api.us-east.modal.run), [API docs](https://n-a-testing--charlotte-events-d4-api.us-east.modal.run/docs)

## Architecture

React, TypeScript, Vite, and a locally styled shadcn/ui Button power the frontend. The browser saves up to 50 events in local storage and sends their IDs with subsequent searches. The Vercel live route refreshes official RSS sources through a Supabase Edge Function, then calls FastAPI on Modal. If ranking is offline, the guide shows current listings in chronological order with topic and text filters.

FastAPI loads the verified fitted bundle once per process. The live endpoint reads the current Supabase window and resolves saved event IDs. The original /recommendations endpoint keeps the frozen D4 replay contract. The original D4 ranking code handles duplicates, grouped events, saved-event features, omissions, and score ties. The scores represent relative relevance learned from AI-assigned ratings. The service returns HTTP 503 when the catalog read fails.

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

To run the isolated desktop and mobile browser tests, run `npx playwright install chromium` and `npm run test:ui` from frontend/. These tests intercept requests in the test browser and use D4 replay responses. They exercise saved IDs, browser persistence, loading, empty results, timeouts, 422/503 responses, offline behavior and retry.

Import postman_collection.json into Postman and run the collection. Its deployed checks cover health, the configured Supabase adapter, pipeline information, the valid ranking order and invalid requests. Capture the Postman runner and individual response views after a passing run.

The D5 database parity record in evidence/d5-database-parity.json compares all three original cases with actual rows read through the Supabase window function. Its scope is a local replay. Other preexisting evidence files date from D4.

## Student companion

NinerDay opens on Today. Map, Campus, Dining and Schedule are primary tabs. Bookmarks and About are in the header. The personal timetable is stored on the device. Campus combines the UNC Charlotte and Niner Engage calendars. Select a calendar to browse only that source, or open an event to see its details and save it.

The Vercel function at `GET /api/live/campus` reads UNC Charlotte Parking Availability (`/decks`), Passio GO agency 1053 (bus locations and stop predictions), the Atkins hours API (building and café), University Recreation's published operating periods, Dining Services' academic-year closures and Dining and PaTS news. It uses public endpoints with no additional credentials. It returns per-source availability, its retrieval timestamp and campus-local times. Parking readings are percentages **available**. Transit predictions older than five minutes are omitted. Check the stop selector in Map → Transit to change stops. The map includes the university's October 19, 2026 public campus-map coordinates and published route paths. Leaflet's license is in `frontend/public/campus/leaflet/LICENSE`. Map tiles are attributed to OpenStreetMap contributors.

Dining-hall menus are requested on demand via `GET /api/live/menu?hall=sovi` or `hall=207`. Dine on Campus can decline server requests. A failed lookup shows an unavailable state with retry. Current classroom vacancy and facility headcounts require a permitted source. The map identifies buildings and study spaces without making room availability claims. Dining hall exterior photographs are from UNC Charlotte Dining Services. The library café hours, closures and dining news have independent sources.

To verify, open Today, select a parking or transit widget, compare the reading in Map, select a different bus stop, and search for a building. Add a recurring class under Schedule, reload and confirm its details. Open Campus → Events, choose each calendar and check that event details show the correct source. The existing `npm run test:ui` command in `frontend` exercises the companion and event flows on desktop and mobile.

### Swipe discovery and map

Campus → Events opens a swipe deck. Swipe right to save, swipe left to skip, or use the buttons and keyboard arrows. Undo restores the last card in the current batch. List switches to chronological browsing. Both views default to all upcoming published dates, with optional inclusive Eastern start and end dates. The fitted model ranks the near-term candidate pool using the original 14-day evaluation horizon. Later matches follow in calendar order.

Apply `database/discovery.sql` after the existing live schema. Deploy the entire `supabase/functions/live-calendar` folder, including `ranking.mjs` and `weights.json`. Discovery can serve the learned features, standardization and logistic coefficients in the Edge Function if the live Modal model endpoint is unavailable. The historical Modal API retains its existing contract. To reproduce the server-side parameter file from the original artifact, run `python database/export_ranker.py > supabase/functions/live-calendar/weights.json`. This reads the fitted artifact without training.

Run `node tests/discovery-ranking.mjs` from the repository root in the project Python environment to verify rank and score parity on the three existing serving cases.

The map fills the viewport. 51 in-area stop pins use Passio GO’s published coordinates and prediction IDs for agency 1053. Search by campus place name, tap a pin, or toggle layers individually. Local polygon overlays use 172 published features from UNC Charlotte Facilities' campus GIS layers 1, 2, 3, 501, 502 and 503. Street tiles require a connection. The colored parking bars indicate percentage available, with red below 15%, amber below 40%, and green at 40% and above.
