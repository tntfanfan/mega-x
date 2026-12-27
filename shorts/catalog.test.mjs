import test from "node:test";
import assert from "node:assert/strict";
import { parseCatalog, mediaUrl, sampleShows, readLibrary } from "./catalog.ts";

test("samples are explicitly labeled and never pretend to have playable videos", () => {
  assert.equal(parseCatalog({ shows: sampleShows }).length, 6);
  assert.ok(sampleShows.every(show => show.sample && show.episodes.length === 0));
});
test("catalog rejects unsafe media, duplicate episode numbers and duplicate shows", () => {
  const show = { ...sampleShows[0], episodes: [{ number: 1, title: "第一集", id: "test-ep-1", priceFen: 100, quote: "a".repeat(64) }] };
  assert.equal(parseCatalog({ shows: [show] })[0].episodes.length, 1);
  assert.throws(() => parseCatalog({ shows: [show, show] }));
  assert.throws(() => parseCatalog({ shows: [{ ...show, episodes: [show.episodes[0], show.episodes[0]] }] }));
  for (const url of ["javascript:alert(1)", "//evil.example/video.mp4", "/\\evil.example/x", "file:///private.mp4", "http://example.com/x"]) {
    assert.equal(mediaUrl(url), "");
    assert.throws(() => parseCatalog({ shows: [{ ...show, poster: url }] }));
  }
});
test("browser history tolerates corrupted storage and isolates per-user keys", () => {
  const values = { a: JSON.stringify({ saved: ["fog-harbor", 12], progress: { "fog-harbor": { episode: 1, seconds: 12, at: 123 }, bad: { episode: 0 } } }), b: "broken" };
  globalThis.localStorage = { getItem: key => values[key] || null };
  assert.deepEqual(readLibrary("a").saved, ["fog-harbor"]);
  assert.deepEqual(Object.keys(readLibrary("a").progress), ["fog-harbor"]);
  assert.deepEqual(readLibrary("b"), { saved: [], progress: {} });
  assert.deepEqual(readLibrary("other-user"), { saved: [], progress: {} });
});
