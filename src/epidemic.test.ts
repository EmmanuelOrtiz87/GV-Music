import assert from "node:assert/strict";
import test from "node:test";
import { getEpidemicStream, parseEpidemicTracks, searchEpidemic } from "./epidemic.js";

test("parses Epidemic metadata without inventing downloadable audio URLs", () => {
  const tracks = parseEpidemicTracks({
    tracks: [{ id: "track-1", title: "Ambient Work", mainArtists: ["Artist"], length: 120, isPreviewOnly: true }],
  });
  assert.equal(tracks.length, 1);
  assert.equal(tracks[0]?.id, "epidemic-track-1");
  assert.equal(tracks[0]?.url, "");
  assert.match(tracks[0]?.license ?? "", /Preview oficial/u);
});

test("uses the official search endpoint with a bearer token", async () => {
  let requested = "";
  const tracks = await searchEpidemic("ambient", "token-123", async (input, init) => {
    requested = `${String(input)} ${new Headers(init?.headers).get("Authorization") ?? ""}`;
    return new Response(JSON.stringify({ tracks: [] }), { status: 200 });
  });
  assert.equal(tracks.length, 0);
  assert.match(requested, /\/v0\/tracks\/search\?/u);
  assert.match(requested, /term=ambient/u);
  assert.match(requested, /Bearer/u);
});

test("resolves a signed official playback URL without downloading", async () => {
  const stream = await getEpidemicStream("epidemic-track-1", "token-123", async (input) => {
    assert.match(String(input), /\/v0\/tracks\/track-1\/stream$/u);
    return new Response(JSON.stringify({ url: "https://hls.epidemicsound.com/preview/master.m3u8" }), { status: 200 });
  });
  assert.equal(stream, "https://hls.epidemicsound.com/preview/master.m3u8");
});

test("rejects missing or invalid credentials clearly", async () => {
  await assert.rejects(() => searchEpidemic("ambient", ""), /token Bearer/u);
  await assert.rejects(
    () => getEpidemicStream("epidemic-track-1", "token", async () => new Response("", { status: 401 })),
    /token.*API key/u,
  );
});
