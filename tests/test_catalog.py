import json
from pathlib import Path
import unittest
from unittest.mock import patch

import httpx
from fastapi.testclient import TestClient

import catalog
import serve

ROOT = Path(__file__).resolve().parents[1]

class CatalogTests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(serve.app)
        self.case = json.loads((ROOT/"evidence/parity-cases.json").read_text())[0]
        self.enterContext(patch.object(serve, "CATALOG_SOURCE", "supabase"))
        self.enterContext(patch.dict("os.environ", {"SUPABASE_URL": catalog.PROJECT_URL, "SUPABASE_SECRET_KEY":"test-only"}))

    def test_database_failure_is_503(self):
        with patch("catalog.httpx.post", side_effect=httpx.ConnectTimeout("timeout")):
            self.assertEqual(self.client.post("/recommendations", json=self.case["request"]).status_code, 503)
        for data in (None, {}, {"count": 1, "catalog_sha256": catalog.SNAPSHOT_SHA256, "events":[]}):
            with patch("catalog.httpx.post", return_value=httpx.Response(200, request=httpx.Request("POST",catalog.PROJECT_URL), json=data)):
                self.assertEqual(self.client.post("/recommendations", json=self.case["request"]).status_code, 503)

    def test_wrong_project_is_rejected_before_http(self):
        with patch.dict("os.environ", {"SUPABASE_URL":"https://example.invalid"}), patch("catalog.httpx.post") as http:
            self.assertEqual(self.client.post("/recommendations",json=self.case["request"]).status_code, 503)
            http.assert_not_called()

    def test_saved_ids_and_half_open_window_reach_rpc(self):
        saved = self.case["expected"]["results"][0]["event_id"]
        payload = {**self.case["request"], "saved_ids":[saved]}
        response = httpx.Response(200, request=httpx.Request("POST", catalog.PROJECT_URL),
            json={"catalog_sha256":catalog.SNAPSHOT_SHA256, "count":915, "events":serve.BUNDLE["catalog"]})
        with patch("catalog.httpx.post", return_value=response) as http:
            result = self.client.post("/recommendations",json=payload)
            self.assertEqual(result.status_code, 200)
            self.assertNotIn(saved,[e["event_id"] for e in result.json()["results"]])
            request = http.call_args.kwargs["json"]
            self.assertEqual(request["starts"], "2026-11-15T00:00:00+00:00")
            self.assertEqual(request["ends"], "2026-11-29T00:00:00+00:00")
            self.assertEqual(request["saved"], [saved])
