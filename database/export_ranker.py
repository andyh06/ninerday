"""Export only fitted numeric parameters and vocabulary for server-side live discovery."""
import hashlib
import json
import sys
from pathlib import Path

import joblib

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
artifact = ROOT / "pipeline.joblib"
if hashlib.sha256(artifact.read_bytes()).hexdigest() != (ROOT / "pipeline.sha256").read_text().split()[0]:
    raise ValueError("Unexpected artifact")
bundle = joblib.load(artifact)
features, scaler, model = [step for _, step in bundle["pipeline"].steps]
vectorizer = features.vectorizer_
parameters = {
    "artifact": bundle["metadata"]["artifact_id"],
    "idf": {term: float(vectorizer.idf_[index]) for term, index in sorted(vectorizer.vocabulary_.items())},
    "mean": scaler.mean_.tolist(), "scale": scaler.scale_.tolist(),
    "coef": model.coef_[0].tolist(), "intercept": float(model.intercept_[0]),
}
print(json.dumps(parameters, ensure_ascii=False))
