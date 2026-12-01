# Development and deployment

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

