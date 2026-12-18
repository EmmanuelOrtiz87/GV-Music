import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { playlistEvidence, evaluateSmartPlaylists, reconcileSmartPlaylists, isSmartPlaylist, SMART_PREFIX } from "./smart-playlists.js";
import type { MusicTrack } from "./jamendo.js";
import type { Playlist } from "./domain.js";

function track(id: string, source: string): MusicTrack {
  return { id, title: id, artist: "a", album: "b", license: "x", source, url: "", reference: "", mood: "Focus" };
}

const TRACKS = [
  track("local-1", "Esta máquina"),
  track("local-2", "Esta máquina"),
  track("local-3", "Esta máquina"),
  track("jam-1", "Jamendo"),
  track("jam-2", "Jamendo"),
  track("rad-1", "Radio"),
];

describe("evaluateSmartPlaylists", () => {
  it("builds top-played from replayed recents (>=2 plays, most played first)", () => {
    const out = evaluateSmartPlaylists({ tracks: TRACKS, recentIds: ["jam-1", "local-1", "jam-1", "local-1", "local-2", "jam-1"] });
    const top = out.find((p) => p.id === `${SMART_PREFIX}top-played`);
    assert.ok(top);
    assert.deepEqual(top.trackIds, ["jam-1", "local-1"]); // jam-1 x3 antes que local-1 x2; local-2 (x1) queda fuera
  });

  it("skips top-played when nothing was replayed", () => {
    const out = evaluateSmartPlaylists({ tracks: TRACKS, recentIds: ["jam-1", "local-1"] });
    assert.equal(out.some((p) => p.id === `${SMART_PREFIX}top-played`), false);
  });

  it("lists unplayed local tracks", () => {
    const out = evaluateSmartPlaylists({ tracks: TRACKS, recentIds: ["local-1"] });
    const unplayed = out.find((p) => p.id === `${SMART_PREFIX}unplayed-local`);
    assert.ok(unplayed);
    assert.deepEqual(unplayed.trackIds, ["local-2", "local-3"]);
  });

  it("buckets by provider only when >=2 tracks share the source", () => {
    const out = evaluateSmartPlaylists({ tracks: TRACKS, recentIds: [] });
    const sources = out.filter((p) => p.id.startsWith(`${SMART_PREFIX}source:`)).map((p) => p.name);
    assert.ok(sources.some((n) => n.includes("Esta máquina")));
    assert.ok(sources.some((n) => n.includes("Jamendo")));
    assert.equal(sources.some((n) => n.includes("Radio")), false); // 1 track only
  });
});

describe("reconcileSmartPlaylists", () => {
  it("keeps user playlists first and never touches them", () => {
    const user: Playlist = {
      id: "user-1", name: "Mi lista", trackIds: ["jam-1"],
      createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z",
    };
    const out = reconcileSmartPlaylists([user], { tracks: TRACKS, recentIds: [] });
    assert.equal(out[0].id, "user-1");
    assert.ok(out.length > 1);
  });

  it("drops stale smart playlists from a previous run", () => {
    const stale: Playlist = {
      id: `${SMART_PREFIX}gone`, name: "vieja", trackIds: [],
      createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z",
    };
    const out = reconcileSmartPlaylists([stale], { tracks: TRACKS, recentIds: [] });
    assert.equal(out.some((p) => p.id === stale.id), false);
  });

  it("preserves timestamps when content is unchanged (no localStorage churn)", () => {
    const ctx = { tracks: TRACKS, recentIds: [] as string[] };
    const once = reconcileSmartPlaylists([], ctx);
    const twice = reconcileSmartPlaylists(once, ctx);
    assert.deepEqual(once, twice);
  });

  it("isSmartPlaylist identifies the prefix", () => {
    assert.equal(isSmartPlaylist({ id: `${SMART_PREFIX}x` }), true);
    assert.equal(isSmartPlaylist({ id: "user-1" }), false);
  });
});

it("keeps unavailable tracks in order without inferring clearance from a license label", () => {
  const known = { ...TRACKS[0]!, license: "Propiedad del usuario · verificar derechos", reference: "archivo" };
  const catalog = { ...TRACKS[3]!, license: "CC BY", reference: "https://example.invalid/track", url: "https://example.invalid/audio" };
  const input = { id: "user-1", name: "Demo", trackIds: [known.id, "missing", catalog.id] };
  const result = playlistEvidence(input, new Map([[known.id, known], [catalog.id, catalog]]));
  assert.deepEqual(result.entries.map(e => e.id), input.trackIds);
  assert.deepEqual(result.entries.map(e => e.availability), ["reconnect", "missing", "remote"]);
  assert.deepEqual(result.entries.map(e => e.rightsReview), ["pending", "pending", "documented"]);
  assert.equal(result.rule, null);
  assert.equal(playlistEvidence({ ...input, id: "smart:focus" }, new Map()).rule, "smart:focus");
});
