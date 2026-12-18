import assert from "node:assert/strict";
import { test } from "node:test";
import { parseRadioStations } from "./radio.js";

test("radio: parsea estaciones con stream y metadatos", () => {
  const stations = parseRadioStations([
    {
      stationuuid: "abc-123",
      name: "Adroit Jazz Underground",
      url_resolved: "https://icecast.walmradio.com:8443/jazz",
      homepage: "https://walmradio.com/jazz",
      tags: "jazz,bebop,smooth jazz",
      country: "The United States Of America",
      codec: "MP3",
      bitrate: 128,
    },
  ]);
  assert.equal(stations.length, 1);
  const station = stations[0]!;
  assert.equal(station.id, "radio-abc-123");
  assert.equal(station.mood, "Live");
  assert.equal(station.source, "Radio Browser");
  assert.equal(station.artist, "jazz · bebop · smooth jazz");
  assert.ok(station.album.includes("MP3"));
  assert.ok(station.album.includes("128 kbps"));
  assert.equal(station.reference, "https://walmradio.com/jazz");
  assert.equal(station.artwork, undefined, "radio sin favicon: portada = gradiente EN VIVO");
});

test("radio: descarta codecs que el navegador no reproduce", () => {
  const stations = parseRadioStations([
    { stationuuid: "1", name: "Flash only", url_resolved: "https://x.example.com/s", codec: "FLASH" },
    { stationuuid: "2", name: "AAC ok", url_resolved: "https://x.example.com/a", codec: "AAC" },
    { stationuuid: "3", name: "Sin url", name2: "", url_resolved: "" },
  ]);
  assert.equal(stations.length, 1);
  assert.equal(stations[0]!.id, "radio-2");
});

test("radio: tolera payload inválido", () => {
  assert.deepEqual(parseRadioStations(null), []);
  assert.deepEqual(parseRadioStations({}), []);
});
