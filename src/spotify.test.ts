import { test } from "node:test";
import assert from "node:assert/strict";
import {
  SPOTIFY_PODCAST_CATALOG,
  parseSpotifyUrl,
  searchSpotifyCatalog,
  spotifyEmbedUrl,
  podcastRow,
  podcastRowFromUrl,
} from "./spotify.js";

test("parseSpotifyUrl acepta URL web con y sin intl y querystring", () => {
  assert.deepEqual(parseSpotifyUrl("https://open.spotify.com/show/3CF9ANEicXGxEROA3cOryE"), { type: "show", id: "3CF9ANEicXGxEROA3cOryE" });
  assert.deepEqual(parseSpotifyUrl("https://open.spotify.com/intl-es/episode/4rOoJ6Egrf8K2IrywzwOMk?si=abc"), { type: "episode", id: "4rOoJ6Egrf8K2IrywzwOMk" });
  assert.deepEqual(parseSpotifyUrl("spotify:show:3CF9ANEicXGxEROA3cOryE"), { type: "show", id: "3CF9ANEicXGxEROA3cOryE" });
  assert.equal(parseSpotifyUrl("no es una url"), null);
  assert.equal(parseSpotifyUrl(""), null);
  assert.equal(parseSpotifyUrl("https://youtube.com/watch?v=x"), null);
});

test("spotifyEmbedUrl produce embed oficial con utm gv-music", () => {
  const url = spotifyEmbedUrl("show", "3CF9ANEicXGxEROA3cOryE");
  assert.ok(url.startsWith("https://open.spotify.com/embed/show/3CF9ANEicXGxEROA3cOryE"));
  assert.ok(url.includes("utm_source=gv-music"));
});

test("searchSpotifyCatalog filtra por nombre, categoría e idioma; vacío devuelve todo", () => {
  assert.equal(searchSpotifyCatalog("").length, SPOTIFY_PODCAST_CATALOG.length);
  assert.ok(searchSpotifyCatalog("6 minute").some((p) => p.name.includes("6 Minute English")));
  assert.ok(searchSpotifyCatalog("language").every((p) => p.categories.includes("language")));
  assert.ok(searchSpotifyCatalog("tech").some((p) => p.name.includes("Lex Fridman")));
  assert.equal(searchSpotifyCatalog("zzz-no-match").length, 0);
});

test("podcastRow renderiza iframe oficial con lazy loading y title accesible", () => {
  const row = podcastRow(SPOTIFY_PODCAST_CATALOG[0]);
  assert.ok(row.includes('open.spotify.com/embed/show/3CF9ANEicXGxEROA3cOryE'));
  assert.ok(row.includes('loading="lazy"'));
  assert.ok(row.includes('title="6 Minute English (BBC)"'));
  assert.ok(row.includes("autoplay; clipboard-write; encrypted-media"));
});

test("podcastRowFromUrl acepta URL pegada y rechaza basura", () => {
  const row = podcastRowFromUrl("https://open.spotify.com/show/2MAi0BvDc6GTFvKFPXnkCL");
  assert.ok(row?.includes("2MAi0BvDc6GTFvKFPXnkCL"));
  assert.equal(podcastRowFromUrl("whatever"), null);
});
