import json
import os
import tempfile
from pathlib import Path
import unittest
from unittest.mock import patch
import httpx
from fastapi.testclient import TestClient
import production


class ProductionTest(unittest.TestCase):
    def test_commerce_relay_requires_internal_token_and_fixed_game(self):
        with tempfile.TemporaryDirectory() as tmp:
            token = Path(tmp) / 'token'
            token.write_text('x' * 64)
            with patch.dict(os.environ, {'MEGAX_COMMERCE_TOKEN_FILE': str(token)}):
                self.client.cookies.set('phyntom_session', 'admin')
                self.assertEqual(self.client.post('/store-api/bridge/metal-max', json={}).status_code, 401)
                self.assertEqual(self.calls, [])
                headers = {'Authorization': 'Bearer ' + 'x' * 64}
                self.assertEqual(self.client.post('/store-api/bridge/arbitrary-host', json={}, headers=headers).status_code, 404)
                self.assertEqual(self.client.post('/store-api/bridge/metal-max', json={'action':'characters'}, headers=headers).status_code, 200)
                self.assertEqual(self.calls[-1].url.path, '/api/store/commerce')
                self.assertEqual(self.calls[-1].headers['Authorization'], headers['Authorization'])

    def setUp(self):
        self.calls = []
        original = httpx.AsyncClient

        def upstream(request):
            self.calls.append(request)
            if request.url.path == "/v1/me":
                admin = "phyntom_session=admin" in request.headers.get("cookie", "")
                return httpx.Response(200, json={"user":{"id":"user-" + "a" * 24}, "roles":["admin" if admin else "customer"]})
            return httpx.Response(200, json={"request_id":"b" * 32, "balance":110})

        self.patch = patch.object(production.httpx, "AsyncClient", lambda **kwargs: original(transport=httpx.MockTransport(upstream), **kwargs))
        self.patch.start()
        self.client = TestClient(production.app, base_url="https://180.184.177.162",
            headers={"Origin":"https://180.184.177.162", "X-Fann":"1"})

    def tearDown(self):
        self.client.close()
        self.patch.stop()

    def test_catalog_only_links_to_published_games(self):
        result = self.client.get("/store-api/catalog").json()
        self.assertEqual(result["environment"], "production")
        self.assertEqual(next(g for g in result["games"] if g["id"] == "guandan")["web"], "/games/guandan/")
        self.assertNotIn("store-test", json.dumps(result))
        self.assertNotIn("wyqxx", [g["id"] for g in result["games"]])

    def test_simulated_billing_is_unavailable(self):
        for path in ("billing/orders", "exchange", "billing/guandan", "billing/wyqxx"):
            self.assertEqual(self.client.post("/store-api/" + path, json={}).status_code, 405)
        self.assertEqual(self.calls, [])

    def test_admin_permission_and_origin_are_enforced_before_delivery(self):
        endpoint = "/store-api/admin/credits/metal-max"
        self.assertEqual(self.client.post(endpoint, json={}).status_code, 401)
        self.client.cookies.set("phyntom_session", "customer")
        self.assertEqual(self.client.post(endpoint, json={"roles":["admin"]}).status_code, 403)
        self.assertTrue(all(r.url.path == "/v1/me" for r in self.calls))
        self.client.cookies.set("phyntom_session", "admin")
        self.assertEqual(self.client.post(endpoint, json={}, headers={"Origin":"https://other.invalid"}).status_code, 403)
        payload = dict(request_id="b"*32, player="Player-1", currency="ISC", amount=10, reason="验收")
        self.assertEqual(self.client.post(endpoint, json=payload).status_code, 200)
        self.assertEqual(json.loads(self.calls[-1].content), payload)
        self.assertEqual(self.calls[-1].url.path, "/api/store/admin-credit")

    def test_admin_catalog_and_unknown_game(self):
        self.assertEqual(self.client.get("/store-api/admin/games").status_code, 401)
        self.client.cookies.set("phyntom_session", "admin")
        games = self.client.get("/store-api/admin/games").json()["games"]
        self.assertEqual({g["id"] for g in games}, {"metal-max", "guandan", "foreal"})
        self.assertFalse(any("endpoint" in g for g in games))
        self.assertEqual(self.client.post("/store-api/admin/credits/unknown", json={}).status_code, 404)
