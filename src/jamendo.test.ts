import assert from "node:assert/strict";
import test from "node:test";
import { parseJamendoTracks, searchJamendo } from "./jamendo.js";

test("parses only safe Jamendo stream and reference URLs", () => {
  const tracks = parseJamendoTracks({
    results: [
      { id: 42, name: "Valid", artist_name: "Artist", audio: "https://api.jamendo.com/files/42.mp3", shareurl: "https://www.jamendo.com/track/42", license_ccurl: "https://creativecommons.org/licenses/by/4.0/" },
      { id: "bad", name: "No stream", audio: "javascript:alert(1)", shareurl: "https://www.jamendo.com/track/bad" },
    ],
  });
  assert.equal(tracks.length, 1);
  assert.deepEqual(tracks[0], {
    id: "jamendo-42", title: "Valid", artist: "Artist", album: "Jamendo",
    license: "Creative Commons · https://creativecommons.org/licenses/by/4.0/",
    source: "Jamendo", url: "https://api.jamendo.com/files/42.mp3",
    reference: "https://www.jamendo.com/track/42", mood: "Atmospheric",
  });
});

test("searches Jamendo with the configured client_id", async () => {
  let requested = "";
  const tracks = await searchJamendo("ambient", "client-123", async (input) => {
    requested = String(input);
    return new Response(JSON.stringify({ results: [] }), { status: 200 });
  });
  assert.equal(tracks.length, 0);
  assert.match(requested, /client_id=client-123/u);
  assert.match(requested, /search=ambient/u);
});

test("fails clearly without a client_id", async () => {
  await assert.rejects(() => searchJamendo("ambient", ""), /client_id oficial/u);
});
