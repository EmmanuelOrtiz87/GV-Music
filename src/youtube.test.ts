import test from "node:test";
import assert from "node:assert/strict";
import { parseYouTubeResults, searchYouTubeProxy } from "./youtube.js";

test("parses playable YouTube videos without inventing audio URLs", () => {
  const tracks = parseYouTubeResults({
    items: [{
      id: { videoId: "abc123" },
      snippet: { title: "Ambient <b>Live</b>", channelTitle: "Channel", thumbnails: { medium: { url: "https://i.ytimg.com/thumb.jpg" } } },
    }, { id: { channelId: "not-a-video" }, snippet: { title: "Ignored" } }],
  });
  assert.equal(tracks.length, 1);
  assert.equal(tracks[0]?.videoId, "abc123");
  assert.equal(tracks[0]?.url, "");
  assert.match(tracks[0]?.reference ?? "", /watch\?v=abc123/u);
});

test("reports YouTube proxy errors", async () => {
  await assert.rejects(
    searchYouTubeProxy("ambient", async () => new Response(JSON.stringify({ error: "YouTube API key requerida." }), { status: 401 })),
    /API key requerida/u,
  );
});
