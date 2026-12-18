import assert from "node:assert/strict";
import { test } from "node:test";
import { parseOpenverseTracks } from "./openverse.js";

test("openverse: parsea pistas CC con licencia y origen", () => {
  const tracks = parseOpenverseTracks({
    result_count: 2,
    results: [
      {
        id: "b3071a42",
        title: "Ambient Flight",
        creator: "Zeropage",
        foreign_landing_url: "https://www.jamendo.com/track/20237",
        url: "https://prod-1.storage.jamendo.com/?trackid=20237&format=mp32",
        license: "by",
        license_version: "3.0",
        license_url: "https://creativecommons.org/licenses/by/3.0/",
        provider: "jamendo",
        genres: ["ambient", "downtempo"],
        duration: 264000,
        thumbnail: "https://api.openverse.org/v1/audio/x/thumb/",
      },
    ],
  });
  assert.equal(tracks.length, 1);
  const track = tracks[0]!;
  assert.equal(track.id, "openverse-b3071a42");
  assert.equal(track.title, "Ambient Flight");
  assert.ok(track.license.startsWith("CC BY 3.0"));
  assert.ok(track.license.includes("creativecommons.org"));
  assert.equal(track.source, "Openverse · jamendo");
  assert.equal(track.mood, "Atmospheric");
  assert.equal(track.reference, "https://www.jamendo.com/track/20237");
  assert.ok(track.artwork);
  assert.equal((track as { durationSeconds?: number }).durationSeconds, 264);
});

test("openverse: descarta resultados sin archivo reproducible https", () => {
  const tracks = parseOpenverseTracks({
    results: [
      { id: "1", title: "Sin URL", url: undefined },
      { id: "2", title: "HTTP inseguro", url: "http://example.com/a.mp3" },
      { id: "3", url: "https://ok.example.com/a.mp3" },
    ],
  });
  assert.equal(tracks.length, 0);
});

test("openverse: tolera payload inválido", () => {
  assert.deepEqual(parseOpenverseTracks(null), []);
  assert.deepEqual(parseOpenverseTracks({ results: "no-array" }), []);
});
