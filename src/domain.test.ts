import assert from "node:assert/strict";
import test from "node:test";

import {
  addToPlaylist,
  canExportTrack,
  canPlayTrack,
  clearPlaybackQueue,
  enqueue,
  removeFromPlaylist,
  validateProviderManifest,
  canConnectProvider,
  SUPPORTED_PROVIDER_POLICIES,
  type Track,
} from "./domain.js";
import { indexSource, isSupportedAudioPath } from "./catalog.js";

const localTrack: Track = {
  id: "track-1",
  path: "C:\\Music\\licensed-track.mp3",
  title: "Licensed Track",
  availability: "available",
  rights: {
    kind: "licensed",
    reference: "license://example/track-1",
    offlinePlayback: true,
  },
};

test("allows an available track with offline rights", () => {
  assert.deepEqual(canPlayTrack(localTrack, true), { allowed: true });
  assert.deepEqual(canExportTrack(localTrack), { allowed: true });
});

test("blocks missing tracks and licenses without offline rights", () => {
  assert.equal(canPlayTrack({ ...localTrack, availability: "missing" }, false).allowed, false);
  assert.equal(
    canPlayTrack(
      {
        ...localTrack,
        rights: { ...localTrack.rights, offlinePlayback: false },
      },
      true,
    ).allowed,
    false,
  );
});

test("requires HTTPS terms for provider connectors", () => {
  const errors = validateProviderManifest({
    providerId: "example",
    displayName: "Example",
    capabilities: {
      search: true,
      streaming: true,
      download: false,
      offlinePlayback: true,
      export: false,
    },
    oauthScopes: ["catalog.read"],
    termsUrl: "http://example.test/terms",
    attributionRequired: true,
  });

  test("does not pretend unsupported commercial connectors are available", () => {
    const epidemic = SUPPORTED_PROVIDER_POLICIES.find((policy) => policy.providerId === "epidemic-sound");
    assert.ok(epidemic);
    assert.equal(
      canConnectProvider(epidemic, { providerId: epidemic.providerId, status: "disconnected" }).allowed,
      false,
    );
  });

  assert.deepEqual(errors, ["termsUrl debe usar HTTPS."]);
});

test("keeps playlist operations immutable and de-duplicates tracks", () => {
  const playlist = {
    id: "playlist-1",
    name: "Focus",
    trackIds: ["track-1"],
    createdAt: "2026-09-18T00:00:00.000Z",
    updatedAt: "2026-09-18T00:00:00.000Z",
  };

  const updated = addToPlaylist(playlist, "track-2");
  assert.deepEqual(playlist.trackIds, ["track-1"]);
  assert.deepEqual(addToPlaylist(updated, "track-2").trackIds, ["track-1", "track-2"]);
  assert.deepEqual(removeFromPlaylist(updated, "track-1").trackIds, ["track-2"]);
});

test("starts a queue at the first enqueued track and can clear it", () => {
  const state = { queue: [], positionSeconds: 0, paused: true };
  const queued = enqueue(state, "track-1");

  assert.deepEqual(queued, {
    queue: ["track-1"],
    currentTrackId: "track-1",
    positionSeconds: 0,
    paused: true,
  });

  test("indexes supported audio entries through a filesystem port", async () => {
    assert.equal(isSupportedAudioPath("C:\\Music\\track.MP3"), true);
    assert.equal(isSupportedAudioPath("/tmp/cover.jpg"), false);

    const tracks = await indexSource(
      { id: "source-1", rootPath: "C:\\Music" },
      {
        async listAudioFiles() {
          return [
            { path: "C:\\Music\\track.mp3", title: "Track" },
            { path: "C:\\Music\\notes.txt", title: "Ignore" },
          ];
        },
      },
    );

    assert.equal(tracks.length, 1);
    assert.equal(tracks[0]?.title, "Track");
    assert.equal(tracks[0]?.rights.kind, "unknown");
  });
  assert.deepEqual(clearPlaybackQueue(queued), {
    queue: [],
    currentTrackId: undefined,
    positionSeconds: 0,
    paused: true,
  });
});
