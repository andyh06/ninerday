"""Write a single atomic SQL import to stdout from the verified D4 serving bundle."""
import hashlib
import json
from pathlib import Path
import sys

import joblib

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
artifact = ROOT / "pipeline.joblib"
if hashlib.sha256(artifact.read_bytes()).hexdigest() != (ROOT / "pipeline.sha256").read_text().split()[0]:
    raise ValueError("Unexpected pipeline checksum")
bundle = joblib.load(artifact)
catalog = bundle["catalog"]
ids = {e["id"] for e in catalog}
if len(ids) != len(catalog) or len(ids) != bundle["metadata"]["catalog_count"] or ids.intersection(bundle["excluded_ids"]):
    raise ValueError("Invalid serving catalog")
payload = json.dumps(catalog, sort_keys=True, separators=(",", ":"), ensure_ascii=False)
digest = hashlib.sha256(payload.encode()).hexdigest()
def quote(value):
    return "'" + value.replace("'", "''") + "'"

print("insert into public.d5_catalog_snapshots (artifact_id, catalog_sha256, events) values ("
      + ", ".join(map(quote, (bundle["metadata"]["artifact_id"], digest, payload))) + "::jsonb);")
