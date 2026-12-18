// Convoy: riding in a friend's truck you hear their radio (js/music.js radioShare / follow, convoy.js "ra"). The
// browser's audio is faked: elements that "play" and report a duration. Run:
//   node --no-warnings --loader ./tools/three-loader.mjs tests/convoy-radio.test.mjs
import assert from "node:assert/strict";
import test from "node:test";

const made = [];
class FakeAudio {
  constructor() { this.paused = true; this.currentTime = 0; this.volume = 1; this.readyState = 0; this.duration = NaN; this.ls = {}; made.push(this); }
  addEventListener(ev, fn) { (this.ls[ev] ||= []).push(fn); }
  play() { this.paused = false; return Promise.resolve(); }
  pause() { this.paused = true; }
  load() {}
  removeAttribute() {}
  canPlayType() { return "maybe"; }
  meta(d = 200) { this.readyState = 1; this.duration = d; for (const f of this.ls.loadedmetadata || []) f(); }
}
globalThis.Audio = FakeAudio;
globalThis.document = { baseURI: "http://127.0.0.1:8774/longhaul/", createElement: () => new FakeAudio() };
globalThis.location = { hostname: "example.com" };
const manifest = { menu: [], radio: [{ file: "a.mp3", title: "Song A" }, { file: "b.mp3", title: "Song B" }] };
// Radio Browser stand-in: two stations, looked up by id
const STATIONS = [
  { stationuuid: "aaaaaaaa-0000-0000-0000-000000000001", name: "Highway FM", url_resolved: "https://stream.example/highway.mp3", countrycode: "US", tags: "country,truckers", lastcheckok: 1, codec: "MP3", bitrate: 128 },
  { stationuuid: "aaaaaaaa-0000-0000-0000-000000000002", name: "Desert Jazz", url_resolved: "https://stream.example/jazz", countrycode: "MA", tags: "jazz", lastcheckok: 1 },
];
const asked = [];
globalThis.fetch = async (url) => {
  url = String(url);
  if (url.includes("radio-browser")) {
    asked.push(url);
    const id = url.match(/byuuid\/([^?]+)/)?.[1];
    const body = url.endsWith("/json/servers") ? [{ name: "de1.api.radio-browser.info" }] : id ? STATIONS.filter((s) => s.stationuuid === id) : STATIONS;
    return { ok: true, status: 200, json: async () => body };
  }
  return { ok: true, status: 200, json: async () => manifest };
};

const { music } = await import("../js/music.js");
const { Convoy } = await import("../js/convoy.js");
const { live, cleanStation } = await import("../js/radio-live.js");
await music.init();
music.unlock();
const last = () => made[made.length - 1];

test("the driver's radio goes out with their truck, and a rider plays the same track at the same point", () => {
  // Driver: radio playing, 37 s into a track
  music.setContext("radio");
  const el = last();
  el.paused = false; el.currentTime = 37.24;
  const share = music.radioShare();
  assert.match(share.k, /\.mp3$/); assert.equal(share.t, 37.2);
  // Through convoy: packed into st, received by a friend
  const c = Object.create(Convoy.prototype);
  c.me = { id: "me", name: "me" }; c.voice = { on: false };
  const car = { id: "V1", brake: 0, running: true, gear: 1, sel: "D", slots: {}, temp: 90, rpm: 900, load: 0, throttle: 0, wheels: [], fuel: 1, oil: 1, coolant: 1 };
  const p = JSON.parse(JSON.stringify(c.pack({ seed: 1, m: "car", p: { x: 0, y: 0, z: 0 }, q: { x: 0, y: 0, z: 0, w: 1 }, v: { x: 0, y: 0, z: 0 }, sp: 0, fs: [], car, ra: share })));
  assert.deepEqual(p.ra, share);
  const friend = Object.create(Convoy.prototype);
  friend.me = { id: "rider" }; friend.members = new Map(); friend.mySeed = 2; friend.onChange = () => {}; friend.onNotice = () => {};
  friend.receive("st", { ...p, id: "drv", n: "drv" });
  const m = friend.members.get("drv");
  m.st = { m: "car" };
  const got = friend.radioOf("drv");
  assert.deepEqual(got.s, share);
  // Rider (same module stands in for their game): follow puts that track on at that point
  music.setContext("none");
  assert.equal(music.follow(got.s, got.at - 3000), "on");
  music.setContext("follow");
  const rider = last();
  assert.notEqual(rider, el);
  assert.ok(!rider.paused);
  rider.meta(240);
  assert.ok(Math.abs(rider.currentTime - 40.2) < 0.2, `started at ${rider.currentTime}`);
  // Drifting more than a few seconds is pulled back in step; a small drift is left alone
  rider.currentTime = 50;
  music.follow(got.s, got.at - 3000);
  assert.ok(Math.abs(rider.currentTime - 40.2) < 0.3);
  rider.currentTime = 41.5;
  music.follow(got.s, got.at - 3000);
  assert.equal(rider.currentTime, 41.5);
  // Driver changes track: the rider follows; radio off: silence
  const other = manifest.radio.map((t) => t.file).find((f) => !share.k.endsWith(f));
  music.follow({ k: share.k.replace(/[^/]+$/, other), t: 0 });
  assert.notEqual(last(), rider);
  assert.ok(last().src.endsWith(other));
  assert.equal(music.follow(null), "off");
  assert.equal(music.radioStatus().title, undefined);
});

test("a rider never plays a URL it was sent, only tracks of its own; music from the driver's own computer isn't heard", () => {
  music.setContext("follow");
  const before = made.length;
  assert.equal(music.follow({ k: "https://evil.example/x.mp3", t: 0 }), "missing");
  assert.equal(made.length, before, "nothing was loaded");
  assert.equal(music.follow({ o: 1 }), "own");
  assert.equal(made.length, before);
  // Junk in st is dropped
  const friend = Object.create(Convoy.prototype);
  friend.me = { id: "rider" }; friend.members = new Map(); friend.mySeed = 2; friend.onChange = () => {}; friend.onNotice = () => {};
  friend.receive("st", { id: "drv", n: "drv", seed: 9, m: "car", p: [0, 0, 0], ra: { k: 5, t: "x" } });
  assert.equal(friend.members.get("drv").radio, null);
  music.setContext("none");
});

test("live stations: tuning in plays the stream, seek steps through the dial, a rider tunes the same station by its id", async () => {
  const [hw, jazz] = live.cleanList(STATIONS);
  music.setContext("radio");
  music.tuneLive(hw, [hw, jazz]);
  assert.equal(last().src, hw.url);
  assert.equal(music.radioStatus().station, "Live: Highway FM");
  last().paused = false;
  assert.deepEqual(music.radioShare(), { l: hw.id }, "a live station goes out as its id only");
  assert.ok(music.skipRadio(1));
  assert.equal(last().src, jazz.url, "seek: the next station");
  assert.ok(music.skipRadio(1));
  assert.equal(last().src, hw.url, "and round again");
  // A rider who hasn't seen the station looks it up in the directory, then plays the directory's stream
  music.setContext("none");
  const friendOnly = { stationuuid: "aaaaaaaa-0000-0000-0000-000000000002" };
  music.setContext("follow");
  const r = music.follow({ l: friendOnly.stationuuid });
  assert.ok(r === "on" || r === "tuning");
  await new Promise((ok) => setTimeout(ok, 10));
  music.follow({ l: friendOnly.stationuuid });
  assert.equal(last().src, jazz.url);
  assert.equal(music.follow({ l: friendOnly.stationuuid }), "on");
  // Back to the music
  music.setContext("radio");
  music.tuneLive(null);
  assert.ok(!last().src.startsWith("https://stream.example"));
  assert.equal(music.radioStatus().live, undefined);
  music.setContext("follow"); music.follow(null);      // silence, so the fade timer stops and the test can end
  assert.ok(asked.some((u) => /\/json\/url\//.test(u)), "the tune-in was counted with Radio Browser");
});

test("only stations that can play here are offered: HTTPS, a plain stream, a proper id", () => {
  const ok = { stationuuid: "aaaaaaaa-0000-0000-0000-000000000009", name: "  Good  ", url_resolved: "https://x.example/live" };
  assert.equal(cleanStation(ok).name, "Good");
  assert.equal(cleanStation({ ...ok, url_resolved: "http://x.example/live", url: "http://x.example/live" }), null, "plain HTTP is blocked on an HTTPS page");
  assert.equal(cleanStation({ ...ok, url_resolved: "https://x.example/live.m3u8" }), null);
  assert.equal(cleanStation({ ...ok, url_resolved: "https://x.example/a.pls" }), null);
  assert.equal(cleanStation({ ...ok, url_resolved: "javascript:alert(1)" }), null);
  assert.equal(cleanStation({ ...ok, url_resolved: "https://u:p@x.example/live" }), null);
  assert.equal(cleanStation({ ...ok, stationuuid: "../../x" }), null);
  assert.equal(cleanStation({ ...ok, lastcheckok: 0 }), null, "broken stations are left out");
  assert.equal(live.cleanList([ok, ok, null, "x"]).length, 1, "duplicates and junk dropped");
});
