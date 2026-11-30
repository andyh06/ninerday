"""Read the versioned serving snapshot from Supabase via its server-only RPC."""
from datetime import timedelta
import os

import httpx

from pipeline_def import parse_dt

PROJECT_URL = "https://spmwoqrgyjilbivzodxw.supabase.co"
SNAPSHOT_SHA256 = "bdcc8edfe5cdd79f28ace27994d912defba84b7b908feed385d90eda4684a09e"

class CatalogUnavailable(Exception):
    pass

def _rpc(name, body):
    url = os.getenv("SUPABASE_URL", "").rstrip("/")
    key = os.getenv("SUPABASE_SECRET_KEY")
    if url != PROJECT_URL or not key:
        raise CatalogUnavailable("Catalog configuration unavailable")

    headers = {"apikey": key}
    if key.startswith("eyJ"):  # Legacy service_role JWT
        headers["Authorization"] = "Bearer " + key
    try:
        response = httpx.post(url + "/rest/v1/rpc/" + name, headers=headers,
                              json=body, timeout=httpx.Timeout(15, connect=5))
        response.raise_for_status()
        return response.json()
    except (httpx.HTTPError, ValueError) as exc:
        raise CatalogUnavailable("Catalog read failed") from exc

def read_window(bundle, profile):
    start = parse_dt(profile["as_of"])
    metadata = bundle["metadata"]
    body = {"snapshot": metadata["artifact_id"], "starts": start.isoformat(),
            "ends": (start + timedelta(days=metadata["window_days"])).isoformat(),
            "saved": profile["saved_ids"]}
    snapshot = _rpc("d5_catalog_window", body)
    try:
        if (not isinstance(snapshot, dict) or snapshot.get("catalog_sha256") != SNAPSHOT_SHA256
                or snapshot.get("count") != metadata["catalog_count"] or not isinstance(snapshot.get("events"), list)):
            raise ValueError("Incorrect or unavailable snapshot")
        return snapshot["events"]
    except (httpx.HTTPError, ValueError) as exc:
        raise CatalogUnavailable("Catalog read failed") from exc

def current_window(profile):
    snapshot = _rpc("d5_current_window", {"starts_at":profile["as_of"], "saved":profile["saved_ids"]})
    if not isinstance(snapshot, dict) or not snapshot.get("sources") or not isinstance(snapshot.get("events"), list):
        raise CatalogUnavailable("Current calendar unavailable")
    return snapshot
