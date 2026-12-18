// Long Haul – synthesized sound. One AudioContext, three buses under the master:
//   master → sfx (engine, tyres, tools, UI) / ambience (wind, rain, thunder) / music (soundtrack elements, see music.js)
// Other modules never touch WebAudio: they call sfx(name) on the bus, and main feeds update() every frame.
// A one-shot with opts.pos (absolute world position) is attenuated by its distance to the listener (setListener).
import { on } from "./core/bus.js";

let ctx = null, master, busSfx, busAmb, busMusic, cabFilter;
let noise = null;
const vol = { master: 0.8, music: 0.6, sfx: 0.8, ambience: 0.7 };
let muted = false;

// Continuous voices
let eng = null, road = null, wind = null, rain = null, horn = null, pour = null, squeal = null;
let rattleT = 0;
let others = [];             // engine voices of nearby NPC-driven vehicles (created lazily, dropped on suspend)
let workletReady = false;

const ENGINE_PROFILES = {
  engine_i4s: {
    cyl: 4, diesel: 0, idle: 850, redline: 6000, crossplane: 0, dualBank: 0,
    pipeMsA: 4.6, pipeMsB: 4.9, pipeFb: 0.34, pipeDamp: 1350, pulseWidth: 0.0024,
    thumpFreq: 96, thumpGain: 0.85, intakeFreq: 240, intakeGain: 0.95, raspGain: 0.72,
    lope: 0.08, knockGain: 0, knockFreq: 1800, turboGain: 0, fanGain: 0.14,
    presenceFreq: 460, warmthMin: 360, warmthMax: 1750,
  },
  engine_i4: {
    cyl: 4, diesel: 0, idle: 800, redline: 5400, crossplane: 0, dualBank: 0,
    pipeMsA: 5.9, pipeMsB: 6.2, pipeFb: 0.35, pipeDamp: 1150, pulseWidth: 0.003,
    thumpFreq: 84, thumpGain: 0.95, intakeFreq: 205, intakeGain: 0.9, raspGain: 0.68,
    lope: 0.09, knockGain: 0, knockFreq: 1800, turboGain: 0, fanGain: 0.18,
    presenceFreq: 380, warmthMin: 320, warmthMax: 1450,
  },
  engine_v6: {
    cyl: 6, diesel: 0, idle: 700, redline: 4800, crossplane: 0, dualBank: 1,
    pipeMsA: 6.5, pipeMsB: 7.4, pipeFb: 0.37, pipeDamp: 1120, pulseWidth: 0.0031,
    thumpFreq: 78, thumpGain: 0.95, intakeFreq: 185, intakeGain: 0.95, raspGain: 0.72,
    lope: 0.09, knockGain: 0, knockFreq: 1750, turboGain: 0, fanGain: 0.2,
    presenceFreq: 350, warmthMin: 300, warmthMax: 1400,
  },
  engine_i6: {
    cyl: 6, diesel: 0, idle: 650, redline: 4200, crossplane: 0, dualBank: 0,
    pipeMsA: 8.4, pipeMsB: 8.8, pipeFb: 0.38, pipeDamp: 950, pulseWidth: 0.0036,
    thumpFreq: 72, thumpGain: 1.0, intakeFreq: 160, intakeGain: 0.88, raspGain: 0.62,
    lope: 0.05, knockGain: 0, knockFreq: 1750, turboGain: 0, fanGain: 0.3,
    presenceFreq: 300, warmthMin: 270, warmthMax: 1200,
  },
  engine_v8: {
    cyl: 8, diesel: 0, idle: 700, redline: 4800, crossplane: 1, dualBank: 1,
    pipeMsA: 7.8, pipeMsB: 9.5, pipeFb: 0.4, pipeDamp: 1050, pulseWidth: 0.0038,
    thumpFreq: 68, thumpGain: 1.08, intakeFreq: 150, intakeGain: 0.98, raspGain: 0.78,
    lope: 0.14, knockGain: 0, knockFreq: 1750, turboGain: 0, fanGain: 0.32,
    presenceFreq: 290, warmthMin: 260, warmthMax: 1300,
  },
  engine_bigblock: {
    cyl: 8, diesel: 0, idle: 750, redline: 5200, crossplane: 1, dualBank: 1,
    pipeMsA: 9.2, pipeMsB: 11.4, pipeFb: 0.42, pipeDamp: 980, pulseWidth: 0.0046,
    thumpFreq: 58, thumpGain: 1.25, intakeFreq: 128, intakeGain: 1.15, raspGain: 0.9,
    lope: 0.21, knockGain: 0, knockFreq: 1750, turboGain: 0, fanGain: 0.38,
    presenceFreq: 250, warmthMin: 240, warmthMax: 1280,
  },
  engine_v12: {
    cyl: 12, diesel: 0, idle: 700, redline: 7200, crossplane: 0, dualBank: 1,
    pipeMsA: 5.4, pipeMsB: 5.9, pipeFb: 0.38, pipeDamp: 1550, pulseWidth: 0.0021,
    thumpFreq: 82, thumpGain: 0.85, intakeFreq: 225, intakeGain: 0.95, raspGain: 0.74,
    lope: 0.03, knockGain: 0, knockFreq: 1850, turboGain: 0, fanGain: 0.15,
    presenceFreq: 480, warmthMin: 340, warmthMax: 1950,
  },
  engine_diesel: {
    cyl: 6, diesel: 1, idle: 650, redline: 2800, crossplane: 0, dualBank: 0,
    pipeMsA: 10.6, pipeMsB: 11.1, pipeFb: 0.36, pipeDamp: 820, pulseWidth: 0.0052,
    thumpFreq: 62, thumpGain: 1.15, intakeFreq: 135, intakeGain: 0.65, raspGain: 0.55,
    lope: 0.08, knockGain: 0.68, knockFreq: 1850, turboGain: 0.28, fanGain: 0.45,
    presenceFreq: 230, warmthMin: 250, warmthMax: 950,
  },
  engine_diesel_hd: {
    cyl: 6, diesel: 1, idle: 600, redline: 2100, crossplane: 0, dualBank: 1,
    pipeMsA: 13.2, pipeMsB: 14.1, pipeFb: 0.4, pipeDamp: 740, pulseWidth: 0.0064,
    thumpFreq: 52, thumpGain: 1.35, intakeFreq: 115, intakeGain: 0.72, raspGain: 0.62,
    lope: 0.07, knockGain: 0.95, knockFreq: 1600, turboGain: 0.64, fanGain: 0.56,
    presenceFreq: 200, warmthMin: 220, warmthMax: 880,
  },
};

function profileKey(tel) {
  if (tel.engineType && ENGINE_PROFILES[tel.engineType]) return tel.engineType;
  if (tel.diesel) return (tel.redline && tel.redline <= 2300) ? "engine_diesel_hd" : "engine_diesel";
  if (tel.cyl === 12) return "engine_v12";
  if (tel.cyl === 8) return "engine_v8";
  if (tel.cyl === 4) return "engine_i4";
  return "engine_i6";
}

// Positioned one-shots: full volume within NEAR metres, smooth roll-off, nothing beyond FAR.
const NEAR = 6, FAR = 120;
let listener = null, listenerInCab = false;
let dest = null;             // where tone()/burst() connect while a one-shot is being built (null = the sfx bus)
const lastPlayed = new Map();   // "name@x,z" → ms: the same sound from the same spot at most every RATE_MS
const RATE_MS = 60;
function distTo(pos) {
  if (!pos || !listener) return 0;
  const dx = (pos.x || 0) - listener.x, dy = (pos.y || 0) - listener.y, dz = (pos.z || 0) - listener.z;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}
// 1 inside NEAR, about 0.2 at 30 m, 0.07 at 60 m, 0 from FAR on.
export function attenuation(d) {
  if (!(d > NEAR)) return 1;
  if (d >= FAR) return 0;
  return (NEAR / d) ** 0.75 * (1 - (d - NEAR) / (FAR - NEAR)) ** 1.5;
}

function noiseBuffer(c, seconds) {
  const b = c.createBuffer(1, c.sampleRate * seconds, c.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
}
function loopNoise() {
  const s = ctx.createBufferSource();
  s.buffer = noise; s.loop = true; s.loopStart = Math.random(); s.start();
  return s;
}
const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; if (to) g.connect(to); return g; };
const filter = (type, f, q, to) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; if (q) b.Q.value = q; if (to) b.connect(to); return b; };
const osc = (type, f, to) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; if (to) o.connect(to); o.start(); return o; };
const set = (param, v, tc = 0.06) => param.setTargetAtTime(v, ctx.currentTime, tc);

function init() {
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  master = gain(1, ctx.destination);
  busSfx = gain(1, master);
  busMusic = gain(1, master);
  // Ambience passes through a low-pass that closes when you sit in a cab or stand indoors
  cabFilter = filter("lowpass", 18000, 0.3, master);
  busAmb = gain(1, cabFilter);
  noise = noiseBuffer(ctx, 2.5);
  applyVolume();

  // Engine: physical combustion/exhaust AudioWorklet when ready, plus fallback oscillator graph.
  {
    const out = gain(0, busSfx);
    const lp = filter("lowpass", 300, 1.2, out);
    const shaper = ctx.createWaveShaper();
    const curve = new Float32Array(257);
    for (let i = 0; i < 257; i++) { const x = i / 128 - 1; curve[i] = Math.tanh(2.2 * x); }
    shaper.curve = curve; shaper.connect(lp);
    const mix = gain(0.5, shaper);
    const o1 = osc("sawtooth", 40, mix), o2 = osc("square", 20, gain(0.6, mix)), o3 = osc("sawtooth", 60, gain(0.25, mix));
    const nf = filter("bandpass", 200, 1.4, gain(0.5, lp));
    loopNoise().connect(nf);
    const lfo = osc("sine", 5.5), lfoGain = gain(1.5);
    lfo.connect(lfoGain); lfoGain.connect(o1.frequency); lfoGain.connect(o2.frequency);
    eng = { out, lp, o1, o2, o3, nf, lfo, worklet: null, profileKey: null };
    if (ctx.audioWorklet) {
      ctx.audioWorklet.addModule(new URL("./engine-worklet.js", import.meta.url).href)
        .then(() => {
          workletReady = true;
          if (!ctx || !eng) return;
          const node = new AudioWorkletNode(ctx, "longhaul-engine", { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [1] });
          node.connect(busSfx);
          eng.worklet = node;
          set(eng.out.gain, 0, 0.05);
        })
        .catch(() => {});
    }
  }
  // Tyres on the surface
  {
    const out = gain(0, busSfx);
    const bp = filter("bandpass", 400, 0.7, out);
    loopNoise().connect(bp);
    const crackle = gain(0, out), hp = filter("highpass", 1800, 0.5, crackle);
    loopNoise().connect(hp);
    road = { out, bp, crackle };
  }
  // Tyre squeal: a sliding tyre on pavement sings – two narrow noise bands and a wavering tone, pitch falling into a
  // lower scrub when the wheels lock under braking
  {
    const out = gain(0, busSfx);
    const bp = filter("bandpass", 1700, 9, out), bp2 = filter("bandpass", 2600, 6, gain(0.45, out));
    loopNoise().connect(bp); loopNoise().connect(bp2);
    const tg = gain(0.018, out), tone = osc("sawtooth", 1250, filter("bandpass", 1250, 4, tg));
    const wob = osc("sine", 9), wg = gain(45); wob.connect(wg); wg.connect(tone.frequency); wg.connect(bp.frequency);
    squeal = { out, bp, bp2, tone };
  }
  { const out = gain(0, busAmb), bp = filter("bandpass", 500, 0.6, out); loopNoise().connect(bp); wind = { out, bp }; }
  { const out = gain(0, busAmb), hp = filter("highpass", 2500, 0.4, out); loopNoise().connect(hp); rain = { out }; }
  {
    const out = gain(0, busSfx), bp = filter("bandpass", 720, 0.85, out);
    const shaper = ctx.createWaveShaper(), curve = new Float32Array(257);
    for (let i = 0; i < 257; i++) { const x = i / 128 - 1; curve[i] = Math.tanh(1.8 * x); }
    shaper.curve = curve; shaper.connect(bp);
    const h1 = osc("sawtooth", 349, gain(0.52, shaper)), h2 = osc("sawtooth", 440, gain(0.45, shaper));
    horn = { out, h1, h2 };
  }
  { const out = gain(0, busSfx), bp = filter("bandpass", 900, 2.5, out); loopNoise().connect(bp); const l = osc("sine", 7), lg = gain(260); l.connect(lg); lg.connect(bp.frequency); pour = { out, bp }; }
}

function applyVolume() {
  if (!ctx) return;
  set(master.gain, muted ? 0 : vol.master, 0.03);
  set(busSfx.gain, vol.sfx, 0.03);
  set(busAmb.gain, vol.ambience, 0.03);
  set(busMusic.gain, vol.music, 0.03);
}

// ── One-shots ──────────────────────────────────────────
function tone(f, dur, o = {}) {
  const t = ctx.currentTime + (o.delay || 0);
  const s = ctx.createOscillator(); s.type = o.type || "sine";
  s.frequency.setValueAtTime(f, t);
  if (o.to) s.frequency.exponentialRampToValueAtTime(Math.max(1, o.to), t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(o.vol || 0.1, t + (o.attack || 0.005));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(g); g.connect(o.bus || dest || busSfx);
  s.onended = () => { s.disconnect(); g.disconnect(); };
  s.start(t); s.stop(t + dur + 0.05);
}
function burst(dur, o = {}) {
  const t = ctx.currentTime + (o.delay || 0);
  const s = ctx.createBufferSource(); s.buffer = noise; s.loopStart = 0; s.loop = true;
  const f = ctx.createBiquadFilter(); f.type = o.type || "bandpass"; f.Q.value = o.q || 0.8;
  f.frequency.setValueAtTime(o.f || 800, t);
  if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(o.vol || 0.15, t + (o.attack || 0.004));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(o.bus || dest || busSfx);
  s.onended = () => { s.disconnect(); f.disconnect(); g.disconnect(); };
  s.start(t, Math.random() * 2); s.stop(t + dur + 0.05);
}

const STEP = {
  asphalt: { f: 900, q: 0.9, vol: 0.05, dur: 0.07 }, concrete: { f: 1100, q: 1, vol: 0.05, dur: 0.06 },
  gravel: { f: 2600, q: 0.5, vol: 0.08, dur: 0.16 }, dirt: { f: 500, q: 0.7, vol: 0.06, dur: 0.11 },
  sand: { f: 320, q: 0.5, vol: 0.07, dur: 0.18 }, rock: { f: 1500, q: 1.2, vol: 0.05, dur: 0.06 },
  wood: { f: 260, q: 2.5, vol: 0.09, dur: 0.09 },
};
const vol01 = (v, d) => Math.max(0, Math.min(1, v ?? d));
const SFX = {
  jump: () => burst(0.12, { f: 650, vol: 0.09, to: 1300 }),
  bandage: () => { burst(0.24, { f: 2200, vol: 0.08 }); burst(0.13, { f: 1300, vol: 0.07, delay: 0.2 }); },
  inventory: () => burst(0.15, { f: 950, vol: 0.1, to: 1600 }),
  switch: () => { burst(0.025, { f: 2400, q: 3, vol: 0.12 }); tone(340, 0.035, { vol: 0.04 }); },
  ignition_key: () => {
    burst(0.022, { f: 3600, q: 3.5, vol: 0.14 });
    tone(520, 0.04, { type: "triangle", vol: 0.04, to: 320 });
    burst(0.018, { f: 2200, q: 4, vol: 0.08, delay: 0.035 });
  },
  starter_click: () => {
    for (let i = 0; i < 4; i++) {
      const d = i * 0.085 + (i % 2) * 0.012;
      burst(0.018, { f: 2400, q: 3.5, vol: 0.18, delay: d });
      tone(175, 0.03, { type: "triangle", vol: 0.08, to: 110, delay: d });
    }
  },
  engine_catch: (o) => {
    const big = !!o?.diesel;
    burst(0.03, { f: 2100, q: 3, vol: 0.1 });
    burst(0.26, { type: "lowpass", f: big ? 360 : 520, vol: 0.24, to: 180 });
    tone(big ? 46 : 62, 0.28, { type: "triangle", vol: 0.12, to: big ? 76 : 110 });
  },
  engine_stop: (o) => {
    burst(0.02, { f: 2400, q: 3.5, vol: 0.09 });
    burst(0.18, { type: "lowpass", f: o?.diesel ? 260 : 320, vol: 0.14, delay: 0.06, to: 90 });
  },
  engine_blow: (o) => {   // the engine letting go: a crack, a deep low blow, metal clattering and a long hiss
    const v = vol01(o.vol, 1);
    burst(0.05, { f: 1600, q: 0.5, vol: 0.3 * v });
    tone(46, 1.1, { vol: 0.45 * v, to: 24 });
    tone(68, 0.6, { type: "triangle", vol: 0.18 * v, to: 30 });
    burst(0.9, { type: "lowpass", f: 280, vol: 0.5 * v, to: 60 });
    for (let i = 0; i < 6; i++) burst(0.05, { f: 800 + Math.random() * 1600, q: 5, vol: (0.1 - i * 0.012) * v, delay: 0.1 + i * 0.07 + Math.random() * 0.04 });
    burst(2.2, { f: 2600, q: 0.4, vol: 0.06 * v, delay: 0.3, attack: 0.2, to: 1400 });
  },
  engine_fail: () => {
    burst(0.18, { type: "lowpass", f: 340, vol: 0.2, to: 110 });
    tone(82, 0.16, { type: "triangle", vol: 0.09, to: 34 });
    burst(0.03, { f: 1600, q: 2.5, vol: 0.08, delay: 0.08 });
  },
  parking_brake: () => { for (let i = 0; i < 4; i++) burst(0.025, { f: 1700 + i * 150, q: 3, vol: 0.11, delay: i * 0.035 }); },
  gear_shift: (o) => {
    if (o?.manual) {
      burst(0.035, { f: 1150, q: 2.6, vol: 0.14 });
      tone(145, 0.06, { type: "triangle", vol: 0.08, to: 85, delay: 0.025 });
      burst(0.04, { f: 680, q: 2, vol: 0.1, delay: 0.03 });
    } else {
      burst(0.045, { type: "lowpass", f: 340, vol: 0.08 });
      tone(85, 0.06, { type: "triangle", vol: 0.045, to: 58 });
    }
  },
  crash: (o) => {
    const v = Math.max(0.05, Math.min(1, o.vol ?? 0.7));
    SFX.thud({ vol: v });
    burst(0.24, { f: 1400, q: 1.5, vol: 0.35 * v, to: 400 });
    tone(190, 0.32, { type: "triangle", vol: 0.13 * v, to: 70 });
    if (v > 0.55) burst(0.2, { f: 3800, vol: 0.16 * v, delay: 0.04 });
  },
  // Crash damage (vehicles/models.js): a panel folding, a body sliding along something, the windscreen going, bits falling
  metal_crunch: (o) => {
    const v = vol01(o.vol, 0.7);
    burst(0.3, { type: "lowpass", f: 520, vol: 0.34 * v, to: 160 });
    tone(140, 0.26, { type: "triangle", vol: 0.12 * v, to: 55 });
    for (let i = 0; i < 4 + v * 6; i++) {                   // the crumple: stuttering creaks and tears of sheet steel
      burst(0.04 + Math.random() * 0.05, { f: 700 + Math.random() * 1800, q: 4 + Math.random() * 6, vol: (0.07 + Math.random() * 0.08) * v, delay: Math.random() * 0.22 });
    }
    burst(0.18, { f: 2900, q: 1.2, vol: 0.08 * v, delay: 0.03, to: 1500 });
  },
  metal_scrape: (o) => {
    const v = vol01(o.vol, 0.6);
    burst(0.11, { f: 1900 + Math.random() * 900, q: 7, vol: 0.12 * v, attack: 0.01 });
    burst(0.11, { f: 4200 + Math.random() * 1500, q: 3, vol: 0.05 * v, attack: 0.01 });
    burst(0.1, { type: "lowpass", f: 300, vol: 0.12 * v });
  },
  glass_crack: (o) => {
    const v = vol01(o.vol, 0.9);
    burst(0.05, { f: 5200, q: 1.5, vol: 0.32 * v });
    burst(0.16, { f: 3200, q: 2.5, vol: 0.12 * v, delay: 0.02, to: 6000 });
    for (let i = 0; i < 7; i++) tone(3000 + Math.random() * 4200, 0.05 + Math.random() * 0.08, { vol: 0.025 * v, delay: 0.03 + Math.random() * 0.3 });
  },
  debris: (o) => {         // chips and trim pattering down
    const v = vol01(o.vol, 0.6);
    for (let i = 0; i < 5 + v * 7; i++) {
      const at = 0.18 + Math.random() * 0.55;
      burst(0.03, { f: 1600 + Math.random() * 2600, q: 5, vol: 0.06 * v, delay: at });
      if (Math.random() < 0.4) tone(1800 + Math.random() * 2400, 0.06, { vol: 0.012 * v, delay: at });
    }
  },
  // Where a bullet stops
  bullet_dirt: (o) => { const v = vol01(o.vol, 1); burst(0.09, { type: "lowpass", f: 600, vol: 0.2 * v }); burst(0.05, { f: 1500, q: 0.8, vol: 0.06 * v }); },
  bullet_flesh: (o) => { const v = vol01(o.vol, 1); burst(0.07, { type: "lowpass", f: 380, vol: 0.32 * v }); tone(90, 0.08, { vol: 0.12 * v, to: 50 }); },
  ricochet: (o) => {
    const v = vol01(o.vol, 1);
    burst(0.03, { f: 3400, q: 2, vol: 0.18 * v });
    tone(2600 + Math.random() * 1600, 0.32, { type: "sine", vol: 0.045 * v, to: 900 + Math.random() * 400, delay: 0.01 });
  },
  ui_click: () => tone(660, 0.07, { vol: 0.04 }),
  ui_back: () => tone(440, 0.08, { vol: 0.04, to: 330 }),
  school_pa_on: () => {
    burst(.05, { f: 1750, q: 2.4, vol: .11 });
    tone(784, .16, { type: "triangle", vol: .075, delay: .025 });
    tone(988, .18, { type: "triangle", vol: .055, delay: .155 });
  },
  school_pa_off: () => burst(.07, { f: 1480, q: 2.8, vol: .095, to: 850 }),
  error: () => { tone(180, 0.12, { type: "square", vol: 0.04 }); tone(140, 0.14, { type: "square", vol: 0.04, delay: 0.1 }); },
  door_open: () => { burst(0.05, { f: 1800, vol: 0.12, q: 2 }); tone(140, 0.25, { type: "triangle", vol: 0.05, to: 190, delay: 0.03 }); },
  door_close: () => { burst(0.12, { type: "lowpass", f: 420, vol: 0.4 }); tone(70, 0.16, { vol: 0.2, to: 45 }); burst(0.03, { f: 2400, vol: 0.08, q: 3, delay: 0.02 }); },
  hood_open: () => { burst(0.04, { f: 2200, vol: 0.1, q: 3 }); tone(210, 0.4, { type: "sawtooth", vol: 0.02, to: 320, delay: 0.04 }); },
  hood_close: () => { burst(0.16, { type: "lowpass", f: 300, vol: 0.45 }); tone(60, 0.2, { vol: 0.22, to: 40 }); },
  container: () => { burst(0.07, { f: 1300, vol: 0.1, q: 2 }); tone(240, 0.18, { type: "triangle", vol: 0.04, to: 300, delay: 0.03 }); },
  pickup: () => burst(0.08, { f: 1400, vol: 0.07, to: 2600 }),
  drop: () => burst(0.1, { type: "lowpass", f: 500, vol: 0.14 }),
  throw: () => burst(0.22, { f: 600, vol: 0.07, to: 1800, q: 0.5 }),
  thud: (o) => { const v = Math.min(1, o.vol === undefined ? 0.6 : o.vol); burst(0.14, { type: "lowpass", f: 260, vol: 0.3 * v }); tone(65, 0.15, { vol: 0.2 * v, to: 40 }); },
  bump: (o) => {
    const v = Math.max(0, Math.min(1, o.vol ?? 0.5));
    const metal = ["metal", "smooth", "chrome"].includes(o.material);
    if (metal) {
      // A short click followed by the hollow ring of a steel drum or panel.
      burst(0.035, { f: 2600, q: 2, vol: 0.16 * v });
      tone(185, 0.27, { type: "triangle", vol: 0.16 * v, to: 150 });
      tone(520, 0.17, { vol: 0.07 * v, to: 470 });
    } else if (o.material === "wood") {
      burst(0.075, { f: 650, q: 2.5, vol: 0.2 * v });
      tone(125, 0.1, { type: "triangle", vol: 0.12 * v, to: 85 });
    } else {
      burst(0.09, { type: "lowpass", f: o.material === "rubber" ? 180 : 450, vol: 0.2 * v });
      tone(75, 0.1, { vol: 0.09 * v, to: 45 });
    }
  },
  land: (o) => {
    const v = o.vol ?? 0.6, s = STEP[o.surface] || STEP.dirt;
    burst(0.15, { f: s.f, q: s.q, vol: 0.2 * v });
    tone(85, 0.13, { vol: 0.16 * v, to: 45 });
  },
  ratchet: () => { for (let i = 0; i < 5; i++) burst(0.025, { f: 3200, q: 4, vol: 0.09, delay: i * 0.07 }); },
  wheel_fit: () => { tone(90, 0.18, { vol: 0.2, to: 60 }); for (let i = 0; i < 4; i++) burst(0.03, { f: 2800, q: 5, vol: 0.09, delay: 0.15 + i * 0.09 }); },
  eat: () => { for (let i = 0; i < 3; i++) burst(0.07, { f: 1500, q: 1.5, vol: 0.06, delay: i * 0.16 }); },
  drink: () => { for (let i = 0; i < 3; i++) tone(300 + i * 60, 0.09, { vol: 0.05, to: 520 + i * 60, delay: i * 0.15 }); },
  cash: () => { tone(1320, 0.09, { vol: 0.05 }); tone(1760, 0.16, { vol: 0.05, delay: 0.08 }); },
  discover: () => { tone(392, 0.25, { type: "triangle", vol: 0.05 }); tone(587, 0.4, { type: "triangle", vol: 0.05, delay: 0.16 }); },
  footstep: (o) => {
    const s = STEP[o.surface] || STEP.dirt, v = o.vol ?? 1;
    burst(s.dur, { f: s.f * (0.85 + Math.random() * 0.3), q: s.q, vol: s.vol * v * 1.8 });
    tone(o.surface === "wood" ? 140 : 95, 0.075, { type: "triangle", vol: 0.055 * v, to: 55 });
  },
  crank: (o) => {
    // Starter Bendix / ring-gear engagement clunk; continuous cranking motor + compression chugs play live in the worklet
    const big = !!o?.diesel;
    burst(0.04, { f: big ? 950 : 1400, q: 2.2, vol: 0.22 });
    tone(big ? 105 : 145, 0.085, { type: "triangle", vol: 0.14, to: big ? 65 : 85 });
    burst(0.07, { f: 420, q: 1.5, vol: 0.12, delay: 0.02 });
  },
  // ── strangers (§14.8) ──
  npc_step: (o) => {      // someone else's footstep: the player's, at roughly half the level
    const s = STEP[o.surface] || STEP.dirt, v = vol01(o.vol, 1);
    burst(s.dur, { f: s.f * (0.85 + Math.random() * 0.3), q: s.q, vol: s.vol * v * 0.9 });
    tone(o.surface === "wood" ? 140 : 95, 0.07, { type: "triangle", vol: 0.026 * v, to: 55 });
  },
  npc_talk: (o) => {      // two or three soft syllables; opts.rate sets the voice pitch
    const v = vol01(o.vol, 1), r = Math.max(0.5, Math.min(2, o.rate || 1)), n = 2 + (Math.random() < 0.5 ? 1 : 0);
    for (let i = 0; i < n; i++) {
      const f = 165 * r * (0.92 + Math.random() * 0.2), d = i * 0.085;
      tone(f, 0.075, { type: "triangle", vol: 0.04 * v, to: f * (i === n - 1 ? 0.82 : 1.06), attack: 0.012, delay: d });
      burst(0.06, { f: 880 * r * (0.85 + Math.random() * 0.35), q: 5, vol: 0.03 * v, attack: 0.012, delay: d });
    }
  },
  threat: (o) => {        // low, tense: two saws a semitone apart beating against each other
    const v = vol01(o.vol, 1);
    tone(73.4, 1.1, { type: "sawtooth", vol: 0.06 * v, to: 69.3, attack: 0.09 });
    tone(77.8, 1.1, { type: "sawtooth", vol: 0.05 * v, to: 73.4, attack: 0.09 });
    burst(0.9, { type: "lowpass", f: 240, vol: 0.14 * v, to: 110, attack: 0.12 });
  },
  pursuit_alert: (o) => { // urgent, rising
    const v = vol01(o.vol, 1);
    [330, 440, 587].forEach((f, i) => tone(f, 0.16, { type: "square", vol: 0.035 * v, to: f * 1.12, delay: i * 0.11 }));
    tone(784, 0.4, { type: "triangle", vol: 0.06 * v, to: 880, delay: 0.33 });
    burst(0.5, { f: 500, q: 1.2, vol: 0.07 * v, to: 3200, attack: 0.3 });
  },
  pursuit_end: (o) => {   // release: a falling, settling figure
    const v = vol01(o.vol, 1);
    tone(659, 0.28, { type: "triangle", vol: 0.05 * v });
    tone(523, 0.32, { type: "triangle", vol: 0.05 * v, delay: 0.15 });
    tone(392, 0.8, { type: "triangle", vol: 0.06 * v, delay: 0.31 });
    burst(0.8, { f: 2200, q: 0.6, vol: 0.04 * v, to: 350, attack: 0.05 });
  },
  barricade_hit: (o) => { // wood crack, then loose boards clattering
    const v = vol01(o.vol, 0.8);
    burst(0.05, { f: 1900, q: 1.2, vol: 0.34 * v });
    burst(0.1, { f: 620, q: 2.5, vol: 0.3 * v });
    tone(135, 0.13, { type: "triangle", vol: 0.16 * v, to: 80 });
    let d = 0.09;
    for (let i = 0; i < 5; i++) {
      burst(0.045, { f: 480 + Math.random() * 520, q: 3.5, vol: (0.17 - i * 0.025) * v, delay: d });
      d += 0.06 + Math.random() * 0.1;
    }
  },
  barrel_hit: (o) => {    // hollow steel boom, then the drum rolling away
    const v = vol01(o.vol, 0.8);
    burst(0.04, { f: 2500, q: 2, vol: 0.2 * v });
    tone(92, 0.6, { type: "triangle", vol: 0.26 * v, to: 78 });
    tone(238, 0.42, { vol: 0.1 * v, to: 214 });
    tone(415, 0.25, { vol: 0.05 * v, to: 388 });
    for (let i = 0; i < 4; i++) {
      const d = 0.28 + i * 0.17, k = (1 - i * 0.2) * v;
      tone(118 - i * 5, 0.11, { type: "triangle", vol: 0.1 * k, to: 90, delay: d });
      burst(0.04, { f: 1500, q: 2, vol: 0.05 * k, delay: d });
    }
  },
  punch: (o) => {         // dull body impact
    const v = vol01(o.vol, 0.8);
    burst(0.09, { type: "lowpass", f: 330, vol: 0.36 * v });
    tone(110, 0.12, { vol: 0.17 * v, to: 50 });
    burst(0.03, { f: 1100, q: 1, vol: 0.06 * v });
  },
  gunshot: (o) => {       // sharp crack and a low boom; opts.big = rifle
    const v = vol01(o.vol, 1), big = !!o.big;
    burst(0.03, { f: 3200, q: 0.4, vol: 0.5 * v });
    burst(big ? 0.32 : 0.22, { type: "lowpass", f: big ? 700 : 950, vol: (big ? 0.62 : 0.5) * v, to: 140 });
    tone(big ? 70 : 95, big ? 0.28 : 0.18, { vol: 0.32 * v, to: 35 });
    burst(0.5, { type: "lowpass", f: 380, vol: 0.08 * v, delay: 0.06 });          // the desert answering
  },
  gun_empty: () => burst(0.025, { f: 2600, q: 4, vol: 0.12 }),
  reload: () => { burst(0.05, { f: 1900, q: 3, vol: 0.12 }); burst(0.06, { f: 1300, q: 3, vol: 0.13, delay: 0.32 }); burst(0.04, { f: 2600, q: 4, vol: 0.12, delay: 0.55 }); },
  knife_swing: () => burst(0.14, { f: 1800, q: 0.6, vol: 0.07, to: 3800 }),
  knife_hit: (o) => { const v = vol01(o.vol, 1); burst(0.07, { type: "lowpass", f: 420, vol: 0.3 * v }); burst(0.05, { f: 2400, q: 1.5, vol: 0.06 * v }); },
  pay: (o) => {           // notes counted out, a few coins
    const v = vol01(o.vol, 1);
    burst(0.11, { f: 3400, q: 0.7, vol: 0.05 * v, attack: 0.02 });
    burst(0.1, { f: 2900, q: 0.7, vol: 0.05 * v, attack: 0.02, delay: 0.13 });
    [2090, 2640, 1870].forEach((f, i) => tone(f, 0.09, { vol: 0.03 * v, delay: 0.24 + i * 0.07 }));
  },
  npc_horn: (o) => {      // another car's horn: opts.dur seconds (default 0.45), opts.rate shifts the pitch
    const v = vol01(o.vol, 1), r = Math.max(0.6, Math.min(1.6, o.rate || 1)), dur = Math.max(0.12, Math.min(1.5, o.dur || 0.45));
    const t = ctx.currentTime, g = ctx.createGain(), lp = filter("lowpass", 1500, 0.5, g);
    const a = ctx.createOscillator(), b = ctx.createOscillator();
    a.type = b.type = "square"; a.frequency.value = 370 * r; b.frequency.value = 466 * r;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.07 * v, t + 0.02);
    g.gain.setValueAtTime(0.07 * v, t + dur); g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.06);
    a.connect(lp); b.connect(lp); g.connect(dest || busSfx);
    a.onended = () => { a.disconnect(); b.disconnect(); lp.disconnect(); g.disconnect(); };
    a.start(t); b.start(t); a.stop(t + dur + 0.1); b.stop(t + dur + 0.1);
  },
  tyre_skid: (o) => {     // short squeal
    const v = vol01(o.vol, 0.8);
    burst(0.45, { f: 1650, q: 9, vol: 0.2 * v, to: 1150, attack: 0.03 });
    burst(0.4, { f: 2300, q: 6, vol: 0.07 * v, to: 1700, attack: 0.03 });
    tone(1280, 0.4, { type: "sawtooth", vol: 0.012 * v, to: 980, attack: 0.03 });
  },
  rattle: (o) => { const v = o.vol || 0.5; burst(0.05, { f: 2100, q: 3, vol: 0.05 * v }); burst(0.09, { type: "lowpass", f: 220, vol: 0.2 * v }); },
  pour_start: () => { if (pour) set(pour.out.gain, 0.09, 0.05); },
  pour_stop: () => { if (pour) set(pour.out.gain, 0, 0.05); },
  thunder: () => {
    const t = ctx.currentTime, src = ctx.createBufferSource();
    src.buffer = noiseBuffer(ctx, 3);
    const lp = filter("lowpass", 180), g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.7, t + 0.08); g.gain.exponentialRampToValueAtTime(0.0001, t + 2.8);
    src.connect(lp); lp.connect(g); g.connect(busAmb); src.start(); src.stop(t + 3);
  },
};
export const SFX_NAMES = Object.keys(SFX);

function play(name, opts = {}) {
  if (!ctx) return;
  if (ctx.state === "suspended" && ["ui_click", "ui_back", "error"].includes(name)) {
    // Menu input is a user gesture; pause must not make its buttons silent.
    ctx.resume().then(() => play(name, opts)).catch(() => {});
    return;
  }
  if (ctx.state !== "running") return;
  const fn = SFX[name];
  if (!fn) return;
  const pos = opts.pos || null;
  if (!STATEFUL.has(name)) {   // a caller bug must not machine-gun a sound: one per name and spot every RATE_MS
    const key = pos ? `${name}@${Math.round((pos.x || 0) / 2)},${Math.round((pos.z || 0) / 2)}` : name;
    const now = performance.now(), last = lastPlayed.get(key);
    if (last !== undefined && now - last < RATE_MS) return;
    if (lastPlayed.size > 200) for (const [k, t] of lastPlayed) if (now - t > 1000) lastPlayed.delete(k);
    lastPlayed.set(key, now);
  }
  const d = pos && listener ? distTo(pos) : 0, a = attenuation(d);
  if (a < 0.003) return;
  let node = null;
  if (a < 1 || (pos && listener && listenerInCab)) {
    // Distance takes level and a little top end; sitting in a cab muffles what happens outside.
    node = gain(a);
    const lp = filter("lowpass", Math.min(listenerInCab ? 2600 : 18000, 16000 * a ** 0.5 + 1400), 0.3, busSfx);
    node.connect(lp);
    setTimeout(() => { try { node.disconnect(); lp.disconnect(); } catch (e) {} }, 4000);
  }
  dest = node;
  try { fn(opts); } catch (e) {}
  dest = null;
}
const STATEFUL = new Set(["pour_start", "pour_stop"]);

// Engine of another vehicle: uses AudioWorklet when ready, or lightweight fallback.
function otherVoice() {
  if (workletReady && ctx.audioWorklet) {
    const worklet = new AudioWorkletNode(ctx, "longhaul-engine", { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [1] });
    worklet.connect(busSfx);
    return { worklet, profileKey: null };
  }
  const out = gain(0, busSfx), lp = filter("lowpass", 260, 1, out), mix = gain(0.5, lp);
  const o1 = osc("sawtooth", 40, mix), o2 = osc("square", 20, gain(0.55, mix));
  return { out, lp, mix, o1, o2, profileKey: null };
}
function dropOthers() {
  for (const v of others) {
    try {
      if (v.worklet) { v.worklet.disconnect(); }
      else { v.o1.stop(); v.o2.stop(); v.o1.disconnect(); v.o2.disconnect(); v.mix.disconnect(); v.lp.disconnect(); v.out.disconnect(); }
    } catch (e) {}
  }
  others = [];
}

function updateWorkletVoice(v, tel, { near, inCab, exterior, hoodOpen, doorOpen }) {
  const node = v.worklet;
  const key = profileKey(tel);
  if (v.profileKey !== key) {
    v.profileKey = key;
    node.port.postMessage({ type: "profile", profile: ENGINE_PROFILES[key] });
  }
  const p = node.parameters;
  const ign = tel.ignition === "running" ? 2 : tel.ignition === "cranking" ? 1 : 0;
  const rpm = Math.max(0, tel.rpm || 0);
  const thr = Math.max(0, Math.min(1, tel.throttle ?? tel.load ?? 0));
  const load = Math.max(0, Math.min(1, tel.load || 0));
  const redline = tel.redline || ENGINE_PROFILES[key].redline || 4500;
  const rpmNorm = Math.min(1.1, rpm / redline);

  let g = 0;
  if (ign === 2) {
    g = (0.14 + load * 0.16 + thr * 0.08 + rpmNorm * 0.08) * near * (inCab ? 0.92 : 0.88) * (tel.diesel ? 1.18 : 1);
  } else if (ign === 1) {
    g = 0.28 * near * (inCab ? 0.88 : 0.95);
  } else if (rpm > 20) {
    g = 0.16 * Math.min(1, rpm / 320) * near;
  }

  set(p.get("rpm"), rpm, 0.025);
  set(p.get("throttle"), thr, 0.025);
  set(p.get("load"), load, 0.03);
  p.get("ignState").setValueAtTime(ign, ctx.currentTime);
  set(p.get("cond"), Math.max(0, Math.min(1, (tel.engineCond ?? 100) / 100)), 0.1);
  set(p.get("oilP"), Math.max(0, Math.min(1, tel.oilPressure ?? 1)), 0.1);
  set(p.get("temp"), tel.temp ?? 82, 0.2);
  set(p.get("battery"), Math.max(0, Math.min(1, (tel.battery ?? 100) / 100)), 0.1);
  set(p.get("inCab"), inCab ? 1 : 0, 0.08);
  set(p.get("exterior"), exterior ? 1 : 0, 0.08);
  set(p.get("hoodOpen"), hoodOpen ? 1 : 0, 0.08);
  set(p.get("doorOpen"), Math.max(0, Math.min(1, doorOpen || 0)), 0.08);
  set(p.get("gain"), g, ign === 0 && rpm < 20 ? 0.09 : 0.035);
}
on("sfx", ({ name, opts }) => play(name, opts));

// Dying: two recorded clips (audio/sfx) on their own <audio> elements, since main suspends the WebAudio context the
// moment you die. A hard crash crunches the moment it happens (crunch()); a death flatlines once that has finished.
const CRUNCH_MS = 2400;
let deathClips = [], crunchAt = -1e9;
function deathClip(src, delay, level) {
  const a = new Audio(src);
  a.volume = Math.max(0, Math.min(1, (muted ? 0 : vol.master * vol.sfx) * level));
  const t = setTimeout(() => { a.play().catch(() => {}); }, delay);
  deathClips.push({ a, t });
}

// Recorded clips played on <audio> elements (looping or one-shot), at master × sfx volume times their own level.
// Used for the town's dogs. A handle's volume can be changed while it plays (distance to the dog, etc.).
const clips = new Set();
let clipsPaused = false;
const clipLevel = (c) => Math.max(0, Math.min(1, (muted ? 0 : vol.master * vol.sfx) * c.level));
function clip(src, { loop = false, volume = 1 } = {}) {
  if (clipsPaused && !loop) return null;
  const el = new Audio(src), c = { el, level: volume };
  el.loop = loop; el.preload = "auto"; el.volume = clipLevel(c);
  clips.add(c);
  el.onended = () => { if (!loop) clips.delete(c); };
  if (!clipsPaused) el.play().catch(() => {});
  c.setVolume = (v) => { c.level = v; el.volume = clipLevel(c); };
  c.stop = () => { clips.delete(c); try { el.pause(); el.removeAttribute("src"); el.load(); } catch (e) {} };
  return c;
}

export const audio = {
  get ready() { return !!ctx; },
  get context() { return ctx; },
  get musicBus() { return busMusic; },
  // Must be called from a user gesture the first time (browser autoplay rules)
  start() { try { if (!ctx) init(); if (ctx.state !== "running") ctx.resume(); } catch (e) {} },
  suspend() { try { if (pour) pour.out.gain.value = 0; dropOthers(); ctx && ctx.suspend(); } catch (e) {} },
  // A bone-crunching hit, played on impact (a hard crash, survived or not)
  crunch() {
    if (performance.now() - crunchAt < 700) return;
    crunchAt = performance.now();
    deathClip("audio/sfx/death_crunch.mp3", 0, 1);
  },
  // violent: a crash, fall, beating or stabbing. The flatline waits for the crunch to finish: the one already playing
  // from the impact, or one played now
  death(violent) {
    for (const { a, t } of deathClips) if (!/death_crunch/.test(a.src)) { clearTimeout(t); try { a.pause(); a.src = ""; } catch (e) {} }
    deathClips = deathClips.filter(({ a }) => /death_crunch/.test(a.src));
    const since = performance.now() - crunchAt;
    if (violent && since > 20000) { this.crunch(); deathClip("audio/sfx/flatline.mp3", CRUNCH_MS, 0.85); }      // not crunched on impact
    else deathClip("audio/sfx/flatline.mp3", since < CRUNCH_MS ? CRUNCH_MS - since : 0, 0.85);
  },
  // Leaving the game-over screen cuts the flatline off
  stopDeath() {
    for (const { a, t } of deathClips) { clearTimeout(t); try { a.pause(); a.src = ""; } catch (e) {} }
    deathClips = []; crunchAt = -1e9;
  },
  // Where the player's ears are (absolute world position); main calls this every frame.
  setListener(pos) {
    if (!pos) { listener = null; return; }
    if (!listener) listener = { x: 0, y: 0, z: 0 };
    listener.x = pos.x || 0; listener.y = pos.y || 0; listener.z = pos.z || 0;
  },
  setVolumes(v, isMuted) { Object.assign(vol, v); muted = !!isMuted; applyVolume(); for (const c of clips) c.el.volume = clipLevel(c); },
  clip,
  // the game's pause menu: recorded clips (the dogs) stop where they are and carry on afterwards
  pauseClips() { clipsPaused = true; for (const c of clips) try { c.el.pause(); } catch (e) {} },
  resumeClips() { clipsPaused = false; for (const c of clips) c.el.play().catch(() => {}); },
  play,

  // s: { active, tel (Telemetry|null: the vehicle you sit in or stand next to), inCab, chaseCam, dist (m to that vehicle),
  //      indoors, wind 0..1, rain 0..1, horn, rough (0..1 suspension activity),
  //      others: [{ tel, dist }] (at most 2: engines of nearby NPC-driven vehicles; keep the order stable) }
  update(s, dt = 0.016) {
    listenerInCab = !!(s.active && s.inCab);
    if (!ctx) return;
    const tel = s.active ? s.tel : null;
    const near = tel ? (s.inCab ? 1 : Math.max(0, 1 - (s.dist || 0) / 45) ** 2) : 0;
    const activeEng = tel && (tel.ignition === "running" || tel.ignition === "cranking" || (tel.rpm || 0) > 20);
    if (eng.worklet) {
      if (activeEng) {
        updateWorkletVoice(eng, tel, {
          near,
          inCab: !!s.inCab,
          exterior: !s.inCab || !!s.chaseCam,
          hoodOpen: !!tel.hoodOpen,
          doorOpen: tel.doorOpen || 0,
        });
      } else {
        set(eng.worklet.parameters.get("gain"), 0, 0.1);
        set(eng.worklet.parameters.get("rpm"), 0, 0.08);
        eng.worklet.parameters.get("ignState").setValueAtTime(0, ctx.currentTime);
      }
    } else if (tel && tel.ignition === "running") {
      const rpm = Math.max(500, tel.rpm), load = Math.max(0, Math.min(1, tel.load || 0));
      const f = (rpm / 60) * (tel.cyl || 6) / 2;
      set(eng.o1.frequency, f, 0.04); set(eng.o2.frequency, f / 2, 0.04); set(eng.o3.frequency, f * 1.5, 0.04);
      const dz = tel.diesel ? 1.6 : 1;
      set(eng.lp.frequency, (180 + rpm * 0.12 + load * 900 * (s.inCab ? 0.7 : 1)) * dz, 0.08);
      set(eng.nf.frequency, (120 + rpm * 0.1) * dz, 0.1);
      set(eng.out.gain, (0.05 + load * 0.07 + (rpm / (tel.redline || 5000)) * 0.03) * near * (s.inCab ? 1 : 0.8) * (tel.diesel ? 1.3 : 1), 0.08);
      eng.lfo.frequency.value = 4 + rpm / 400;
    } else set(eng.out.gain, 0, 0.12);

    // Other engines: audible further out than your own idling truck, duller from inside a cab
    const list = s.active && Array.isArray(s.others) ? s.others : null;
    for (let i = 0; i < 2; i++) {
      const o = list && list[i], t = o && o.tel;
      if (t && (t.ignition === "running" || t.ignition === "cranking") && (o.dist || 0) < FAR) {
        if (others[i] && !others[i].worklet && workletReady && ctx.audioWorklet) {
          try { others[i].o1.stop(); others[i].o2.stop(); others[i].o1.disconnect(); others[i].o2.disconnect(); others[i].mix.disconnect(); others[i].lp.disconnect(); others[i].out.disconnect(); } catch (e) {}
          others[i] = null;
        }
        const v = others[i] || (others[i] = otherVoice());
        const a = Math.max(0, 1 - (o.dist || 0) / FAR) ** 2;
        if (v.worklet) {
          updateWorkletVoice(v, t, {
            near: a * (s.inCab ? 0.58 : 0.95),
            inCab: !!s.inCab,
            exterior: !s.inCab,
            hoodOpen: false,
            doorOpen: 0,
          });
        } else {
          const rpm = Math.max(500, t.rpm || 0), load = Math.max(0, Math.min(1, t.load || 0)), f = (rpm / 60) * (t.cyl || 6) / 2;
          set(v.o1.frequency, f, 0.05); set(v.o2.frequency, f / 2, 0.05);
          set(v.lp.frequency, (160 + rpm * 0.1 + load * 700) * (s.inCab ? 0.6 : 1), 0.1);
          set(v.out.gain, (0.05 + load * 0.07 + (rpm / (t.redline || 5000)) * 0.03) * a * (s.inCab ? 0.6 : 1), 0.1);
        }
      } else if (others[i]) {
        if (others[i].worklet) set(others[i].worklet.parameters.get("gain"), 0, 0.15);
        else set(others[i].out.gain, 0, 0.15);
      }
    }

    // Tyre noise by surface; loose surfaces add crackle
    const sp = tel ? Math.abs(tel.speed) : 0;
    const loose = tel && (tel.surface === "gravel" || tel.surface === "dirt" || tel.surface === "sand");
    const roll = tel && tel.grounded !== 0 ? Math.min(1, sp / 30) : 0;
    set(road.out.gain, roll * (loose ? 0.11 : 0.06) * near + (tel ? (tel.slip || 0) * 0.05 * near : 0), 0.12);
    set(road.bp.frequency, (loose ? 520 : 300) + sp * (loose ? 26 : 14), 0.15);
    // Loose ground crackles as it rolls; a spinning tyre there flings grit (more crackle), on pavement it hisses
    set(road.crackle.gain, loose ? roll * 0.5 + (tel.slip || 0) * 0.45 : (tel ? (tel.slip || 0) * 0.6 : 0), 0.1);
    // Squeal: sliding on pavement (hard braking, wheelspin, a cornering slide)
    const paved = tel && (tel.surface === "asphalt" || tel.surface === "concrete");
    const slide = paved && tel.grounded && sp > 2 ? Math.max(0, ((tel.slip || 0) - 0.3) / 0.7) * Math.min(1, sp / 10) : 0;
    const locked = tel ? Math.min(1, Math.max(0, (tel.brake || 0) - 0.6) / 0.4) : 0;
    set(squeal.out.gain, Math.min(1, slide * 1.3) * 0.17 * near, slide > 0 ? 0.04 : 0.12);
    const pitch = 1 + Math.min(0.25, sp / 120) - locked * 0.28;
    set(squeal.bp.frequency, 1700 * pitch, 0.08); set(squeal.bp2.frequency, 2600 * pitch, 0.08); set(squeal.tone.frequency, 1250 * pitch, 0.08);

    // Suspension rattles on rough ground
    rattleT -= dt;
    if (tel && s.inCab && s.rough > 0.25 && rattleT <= 0) { play("rattle", { vol: Math.min(1, s.rough) }); rattleT = 0.12 + Math.random() * 0.3; }

    const gust = s.active ? Math.min(0.2, (s.inCab ? sp * 0.0022 : 0) + s.wind * 0.14 + 0.012) : 0;
    set(wind.out.gain, gust, 0.3);
    set(wind.bp.frequency, 360 + sp * 12 + s.wind * 420, 0.3);
    set(rain.out.gain, s.active ? s.rain * 0.09 : 0, 0.4);
    set(cabFilter.frequency, s.inCab ? 1500 : s.indoors ? 2600 : 18000, 0.25);
    if (horn.h1 && horn.h2) {
      const air = !!tel?.diesel;
      set(horn.h1.frequency, air ? 185 : 349, 0.02);
      set(horn.h2.frequency, air ? 233 : 440, 0.02);
    }
    set(horn.out.gain, s.active && s.horn ? 0.09 * Math.max(near, 0.3) : 0, 0.02);
    if (!s.active) set(pour.out.gain, 0, 0.05);
  },
};
