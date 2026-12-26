"""Run with python fann-gaming-ai/test_local.py after a local build."""

import io
import os
import tempfile
import unittest
import zipfile
from fastapi.testclient import TestClient


class PreviewTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        os.environ.update(
            FANN_DATA=cls.tmp.name,
            FANN_METAL_URL="https://180.184.177.162:8443",
        )
        import local

        cls.client = TestClient(
            local.app, headers={"Origin": "http://testserver", "X-Fann": "1"}
        )

    @classmethod
    def tearDownClass(cls):
        cls.client.close()
        cls.tmp.cleanup()

    def test_launch(self):
        c = self.client
        games = c.get("/store-api/catalog").json()["games"]
        metal = games.pop(0)
        self.assertEqual(metal["id"], "metal-max")
        self.assertTrue(metal["external"])
        self.assertEqual(metal["web"], "https://180.184.177.162:8443")
        self.assertEqual(c.get(metal["cover"]).status_code, 200)
        table = games.pop(0)
        self.assertEqual(table["id"], "guandan")
        self.assertTrue(table["external"] and table["mobile"])
        self.assertTrue(table["web"].endswith("/#play/guandan"))
        self.assertEqual(len(games), 6)
        for g in games:
            for lang in ["en", "zh"]:
                page = c.get(g["web"], params={"lang": lang})
                self.assertEqual(page.status_code, 200)
                self.assertNotIn("__GAME__", page.text)
                data = c.get(g["pc"], params={"lang": lang})
                self.assertEqual(
                    zipfile.ZipFile(io.BytesIO(data.content)).read("index.html"),
                    page.content,
                )
        for event in ["download", "play", "view"]:
            self.assertEqual(c.post("/store-api/event/orbit/" + event).status_code, 200)
            self.assertEqual(
                c.get("/store-api/catalog?admin=true").json()["stats"]["orbit"][event],
                1,
            )

    def test_publish(self):
        c = self.client

        def put(name):
            return c.post("/store-api/upload", files={"file": (name, b"sample")}).json()

        data = dict(
            id="test",
            name="test",
            cover=put("a.png"),
            version="0.1",
            published=True,
            shot1=put("b.jpg"),
            video=put("trailer.mp4"),
            android=put("game.apk"),
            pc=put("game.zip"),
            ios="https://apps.apple.com/app/test",
        )
        self.assertEqual(c.post("/store-api/save", json=data).status_code, 200)
        self.assertEqual(c.get(data["android"]).content, b"sample")
        self.assertEqual(
            c.get(data["pc"], headers={"Range": "bytes=0-2"}).content, b"sam"
        )
        data["published"] = False
        self.assertEqual(c.post("/store-api/save", json=data).status_code, 200)
        self.assertNotIn('"id":"test"', c.get("/store-api/catalog").text)
        self.assertTrue(c.post("/store-api/revert/test").json())
        self.assertIn('"id":"test"', c.get("/store-api/catalog").text)
        c.post("/store-api/save", json=data)
        self.assertEqual(
            c.post(
                "/store-api/save", json={**data, "web": "javascript:alert()"}
            ).status_code,
            422,
        )
        self.assertEqual(
            c.post(
                "/store-api/save", json=data, headers={"Origin": "https://example.com"}
            ).status_code,
            403,
        )

    def test_trial_exchange(self):
        c = self.client
        c.post("/store-api/auth/trial")
        wallet = c.get("/store-api/wallet/metal-max").json()
        self.assertEqual(len(wallet["roles"]), 2)
        body = dict(
            account=wallet["account"],
            game="metal-max",
            role=wallet["roles"][1]["role"],
            points=2,
            request_id="trial-test-000001",
        )
        self.assertEqual(c.post("/store-api/exchange", json=body).status_code, 200)
        updated = c.get("/store-api/wallet/metal-max").json()
        self.assertEqual([r["coins"] for r in updated["roles"]], [0, 20])
        self.assertEqual(updated["points"], 98)
        c.post("/store-api/auth/logout")
        self.assertEqual(c.post("/store-api/exchange", json=body).status_code, 401)

    def test_auth(self):
        c = self.client
        data = dict(email="demo@example.test", password="local-demo-123")
        for action in ["register", "login"]:
            self.assertEqual(
                c.post("/store-api/auth/" + action, json=data).status_code, 200
            )
            self.assertEqual(
                c.get("/store-api/auth/me").json()["user"]["email"], data["email"]
            )
            c.post("/store-api/auth/logout")
            self.assertIsNone(c.get("/store-api/auth/me").json()["user"])


if __name__ == "__main__":
    unittest.main()
