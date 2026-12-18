// Long Haul – AudioWorklet physical combustion & exhaust engine synthesizer.
// Runs on the WebAudio rendering thread; js/audio.js feeds Engine Telemetry via AudioParams and
// engine acoustic profiles via port.postMessage({ type: "profile", profile }).

const TWO_PI = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

const DEFAULT_PROFILE = {
  cyl: 6,
  diesel: 0,
  idle: 650,
  redline: 4200,
  crossplane: 0,
  dualBank: 0,
  pipeMsA: 8.4,
  pipeMsB: 9.2,
  pipeFb: 0.38,
  pipeDamp: 950,
  pulseWidth: 0.0036,
  thumpFreq: 72,
  thumpGain: 1.0,
  intakeFreq: 160,
  intakeGain: 0.85,
  raspGain: 0.65,
  lope: 0.06,
  knockGain: 0,
  knockFreq: 1750,
  turboGain: 0,
  fanGain: 0.28,
  presenceFreq: 300,
  warmthMin: 270,
  warmthMax: 1200,
};

// Crossplane V8 (1-8-4-3-6-5-7-2) bank assignment: L-R-L-L-R-L-R-R
const CROSSPLANE_BANKS = [0, 1, 0, 0, 1, 0, 1, 1];
const CROSSPLANE_OFFSETS = [0, 0.003, -0.002, 0.004, -0.003, 0.002, -0.004, 0.003];

// Deterministic per-cylinder strength & micro-timing variations (creates organic subharmonics)
const CYL_GAIN = [1.04, 0.94, 1.02, 0.96, 1.05, 0.92, 1.01, 0.95, 1.03, 0.96, 1.02, 0.94];
const CYL_TIME = [0.000, 0.003, -0.002, 0.004, -0.003, 0.002, -0.002, 0.003, -0.001, 0.002, -0.003, 0.001];

class EngineWorkletProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [
      { name: "rpm", defaultValue: 0, minValue: 0, maxValue: 10000, automationRate: "k-rate" },
      { name: "throttle", defaultValue: 0, minValue: 0, maxValue: 1, automationRate: "k-rate" },
      { name: "load", defaultValue: 0, minValue: 0, maxValue: 1, automationRate: "k-rate" },
      { name: "ignState", defaultValue: 0, minValue: 0, maxValue: 2, automationRate: "k-rate" },
      { name: "cond", defaultValue: 1, minValue: 0, maxValue: 1, automationRate: "k-rate" },
      { name: "oilP", defaultValue: 1, minValue: 0, maxValue: 1, automationRate: "k-rate" },
      { name: "temp", defaultValue: 80, minValue: -40, maxValue: 400, automationRate: "k-rate" },
      { name: "battery", defaultValue: 1, minValue: 0, maxValue: 1, automationRate: "k-rate" },
      { name: "inCab", defaultValue: 0, minValue: 0, maxValue: 1, automationRate: "k-rate" },
      { name: "exterior", defaultValue: 1, minValue: 0, maxValue: 1, automationRate: "k-rate" },
      { name: "hoodOpen", defaultValue: 0, minValue: 0, maxValue: 1, automationRate: "k-rate" },
      { name: "doorOpen", defaultValue: 0, minValue: 0, maxValue: 1, automationRate: "k-rate" },
      { name: "gain", defaultValue: 0, minValue: 0, maxValue: 2, automationRate: "k-rate" },
    ];
  }

  constructor() {
    super();
    this.p = { ...DEFAULT_PROFILE };
    this.theta = 0;
    this.prevIgn = 0;
    this.flareEnv = 0;
    this.smoothRpm = 0;
    this.smoothThr = 0;
    this.smoothLoad = 0;
    this.smoothGain = 0;
    this.tipInEnv = 0;
    this.lopePhase = 0;
    this.lopeWalk = 0;

    // Bank pulse shapers (0 = bank A, 1 = bank B)
    this.bankRise = new Float32Array(2);
    this.bankPress = new Float32Array(2);
    this.bankEnv = new Float32Array(2);

    // Exhaust waveguide delay lines (2048 samples ~42ms @ 48kHz)
    this.bufA = new Float32Array(2048);
    this.bufB = new Float32Array(2048);
    this.wr = 0;
    this.pipeLpA = 0;
    this.pipeLpB = 0;

    // Resonator & filter states (SVF: low, band)
    this.thumpLp = 0;
    this.thumpBp = 0;
    this.intakeLp1 = 0;
    this.intakeBp1 = 0;
    this.intakeLp2 = 0;
    this.intakeBp2 = 0;
    this.presLp = 0;
    this.presBp = 0;
    this.knockLp = 0;
    this.knockBp = 0;
    this.rodLp = 0;
    this.rodBp = 0;
    this.fanLp = 0;
    this.fanBp = 0;
    this.steamLp = 0;
    this.steamBp = 0;

    // Muffler & cab 2-stage lowpass
    this.muff1 = 0;
    this.muff2 = 0;
    this.dcX = 0;
    this.dcY = 0;

    // Starter, turbo, overrun & limiter states
    this.starterPhase = 0;
    this.starterLp = 0;
    this.compEnv = 0;
    this.turboPhase = 0;
    this.boost = 0;
    this.flutterEnv = 0;
    this.flutterPhase = 0;
    this.popEnv = 0;
    this.cutFlip = 0;
    this.crankFade = 0;
    this.rng = 0x1234567;

    this.port.onmessage = (e) => {
      const msg = e.data;
      if (!msg) return;
      if (msg.type === "profile" && msg.profile) {
        this.p = { ...DEFAULT_PROFILE, ...msg.profile };
      } else if (msg.type === "catch") {
        this.flareEnv = Math.max(this.flareEnv, 1.0);
      }
    };
  }

  rand() {
    let x = this.rng;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.rng = x;
    return ((x >>> 0) / 4294967296) * 2 - 1;
  }

  svf(input, f, q, lpKey, bpKey) {
    const c = Math.min(1.2, 2 * Math.sin(Math.PI * Math.min(f, sampleRate * 0.24) / sampleRate));
    const damp = 1 / Math.max(0.7, q);
    const hp = input - this[lpKey] - damp * this[bpKey];
    const bp = this[bpKey] + c * hp;
    const lp = this[lpKey] + c * bp;
    this[bpKey] = bp;
    this[lpKey] = lp;
    return bp;
  }

  process(inputs, outputs, parameters) {
    const out = outputs[0]?.[0];
    if (!out) return true;
    const len = out.length;

    const p = this.p;
    const targetRpm = parameters.rpm[0];
    const targetThr = parameters.throttle[0];
    const targetLoad = parameters.load[0];
    const ignState = Math.round(parameters.ignState[0]);
    const cond = parameters.cond[0];
    const oilP = parameters.oilP[0];
    const temp = parameters.temp[0];
    const battery = parameters.battery[0];
    const inCab = parameters.inCab[0];
    const exterior = parameters.exterior[0];
    const hoodOpen = parameters.hoodOpen[0];
    const doorOpen = parameters.doorOpen[0];
    const targetGain = parameters.gain[0];

    // Fast silence short-circuit when inactive & stopped
    if (targetGain < 0.0002 && this.smoothGain < 0.0002 && targetRpm < 10 && this.smoothRpm < 10) {
      out.fill(0);
      return true;
    }

    // Detect cranking -> running catch transition
    if (this.prevIgn === 1 && ignState === 2) {
      this.flareEnv = 1.0;
    }
    this.prevIgn = ignState;

    const fs = sampleRate;
    const invFs = 1 / fs;
    const cyl = p.cyl || 6;
    const idle = p.idle || 650;
    const redline = p.redline || 4200;
    const isCranking = ignState === 1;
    const isRunning = ignState === 2;

    // Perspective / openness (0 = sealed cab, 1 = standing outside / open hood)
    const openness = clamp(exterior * 0.9 + hoodOpen * 0.8 + doorOpen * 0.45 + (1 - inCab) * 0.85, 0, 1);
    const hoodBoost = !inCab && hoodOpen > 0.2 ? 1.35 : 1.0;

    // Waveguide delay lengths in samples
    const dA = clamp(p.pipeMsA * 0.001 * fs, 16, 2000);
    const dB = clamp(p.pipeMsB * 0.001 * fs, 16, 2000);
    const dampCoef = clamp(1 - Math.exp(-TWO_PI * p.pipeDamp * invFs), 0.02, 0.92);

    // Block-level slow drift for organic idle breathing
    this.lopePhase += TWO_PI * 1.15 * len * invFs;
    if (this.lopePhase > TWO_PI) this.lopePhase -= TWO_PI;
    this.lopeWalk = this.lopeWalk * 0.94 + this.rand() * 0.06;

    // Precompute block constants for tip-in & turbo flutter
    const thrJump = targetThr - this.smoothThr;
    if (thrJump > 0.04) this.tipInEnv = Math.min(1.2, this.tipInEnv + thrJump * 1.8);
    if (p.turboGain > 0 && this.boost > 0.24 && targetThr < 0.12 && thrJump < -0.15) {
      this.flutterEnv = Math.min(1, this.flutterEnv + this.boost * 0.85);
    }

    // Precompute filter cutoffs for this 128-sample block
    const rpmNorm = clamp(this.smoothRpm / redline, 0, 1.1);
    const firingHz = Math.max(4, (this.smoothRpm / 120) * cyl);
    const maxPulse = Math.max(p.pulseWidth * 2.4, 0.011);
    const pulseSec = clamp(0.42 / firingHz, 0.0014, maxPulse);
    const riseSec = clamp(pulseSec * 0.25, 0.0004, 0.0016);
    const riseDecay = Math.exp(-invFs / riseSec);
    const fallDecay = Math.exp(-invFs / pulseSec);
    const envDecay = Math.exp(-invFs / Math.max(0.005, pulseSec * 2.0));
    const energyScale = 2.4 / Math.pow(Math.max(1, firingHz / 32), 0.28);

    const muffFreq = (p.warmthMin + (p.warmthMax - p.warmthMin) * clamp(this.smoothThr * 0.72 + rpmNorm * 0.48, 0, 1.1))
      * (0.62 + 0.48 * openness) * (this.flareEnv > 0.05 ? 1 + 0.25 * this.flareEnv : 1);
    const muffCoef = clamp(1 - Math.exp(-TWO_PI * clamp(muffFreq, 120, 4800) * invFs), 0.01, 0.9);
    const intakeF = p.intakeFreq * (0.85 + 0.48 * rpmNorm + 0.22 * this.smoothThr);
    const presF = p.presenceFreq * (0.9 + 0.35 * rpmNorm);
    const knockF = p.knockFreq * (0.94 + 0.16 * rpmNorm);
    const fanF = 420 + this.smoothRpm * 0.16;

    const idleProximity = clamp(1 - Math.max(0, this.smoothRpm - idle * 1.1) / (idle * 1.2), 0, 1);
    const wearFactor = clamp((0.48 - cond) / 0.48, 0, 1);
    const knockWear = Math.max(clamp((0.30 - cond) / 0.30, 0, 1), clamp((0.26 - oilP) / 0.26, 0, 1));
    const steamAmt = temp > 115 ? clamp((temp - 115) / 22, 0, 1) : 0;

    // Turbo boost target
    const boostTarget = p.turboGain > 0 && isRunning
      ? clamp(this.smoothLoad * clamp((this.smoothRpm - idle * 0.9) / (redline * 0.55), 0, 1) * 1.2, 0, 1)
      : 0;

    for (let i = 0; i < len; i++) {
      // Smooth k-rate params per sample
      this.smoothRpm += (targetRpm - this.smoothRpm) * 0.0025;
      this.smoothThr += (targetThr - this.smoothThr) * 0.004;
      this.smoothLoad += (targetLoad - this.smoothLoad) * 0.003;
      this.smoothGain += (targetGain - this.smoothGain) * 0.002;
      this.crankFade += ((isCranking ? 1 : 0) - this.crankFade) * 0.003;
      this.flareEnv *= 0.99992;
      this.tipInEnv *= 0.9997;
      this.flutterEnv *= 0.99993;
      this.compEnv *= 0.9992;
      this.popEnv *= 0.997;
      this.boost += (boostTarget - this.boost) * (boostTarget > this.boost ? 0.00004 : 0.000025);

      const rpm = this.smoothRpm;
      const white = this.rand();

      // ── 1. Crankshaft rotation + compression speed wobble ──────────────────
      let dTheta = 0;
      if (rpm > 4) {
        const wobbleAmt = isCranking ? 0.28 : (0.07 * idleProximity + 0.1 * wearFactor * idleProximity);
        const wobble = 1 - wobbleAmt * Math.sin(this.theta * TWO_PI * cyl);
        dTheta = (rpm / 120) * invFs * Math.max(0.45, wobble);
      }
      const prevTheta = this.theta;
      this.theta += dTheta;
      if (this.theta >= 1) this.theta -= 1;

      // ── 2. Check individual cylinder firing events ─────────────────────────
      let knockImp = 0, rodImp = 0;
      if (dTheta > 0) {
        for (let k = 0; k < cyl; k++) {
          let phi = k / cyl + CYL_TIME[k] * (1 + wearFactor * 2.5);
          if (p.crossplane) phi += CROSSPLANE_OFFSETS[k];
          if (phi < 0) phi += 1;
          if (phi >= 1) phi -= 1;

          // Did theta cross phi this sample (including wraparound)?
          const crossed = prevTheta < this.theta
            ? (prevTheta <= phi && phi < this.theta)
            : (prevTheta <= phi || phi < this.theta);

          if (crossed) {
            const bank = p.crossplane ? CROSSPLANE_BANKS[k] : (p.dualBank ? (k & 1) : 0);
            const cylJitter = 1 + this.lopeWalk * p.lope + this.rand() * (0.04 + p.lope * 0.35 + wearFactor * 0.25);
            const strength = CYL_GAIN[k] * cylJitter * energyScale;

            if (isCranking) {
              // Starter compression event (no ignition fire yet, just compression pulse & starter bog)
              this.compEnv = 1.0;
              this.bankRise[bank] += 0.34 * strength;
              this.bankEnv[bank] = Math.min(1.0, this.bankEnv[bank] + 0.26);
            } else if (isRunning) {
              // Rev-limiter fuel/spark cut on petrol engines above redline
              let fired = true;
              if (!p.diesel && rpm > redline * 0.985) {
                this.cutFlip = (this.cutFlip + 1) % 3;
                if (this.cutFlip !== 0) fired = false;
              }
              // Worn-engine random misfire
              if (fired && wearFactor > 0.05 && this.rand() * 0.5 + 0.5 < wearFactor * 0.26 * (0.4 + 0.6 * idleProximity)) {
                fired = false;
                if (this.rand() > 0.45) this.popEnv += 0.5;
              }

              if (fired) {
                const loadPush = 0.68 + 0.68 * this.smoothThr + 0.32 * this.smoothLoad + 0.48 * this.flareEnv;
                this.bankRise[bank] += strength * loadPush;
                this.bankEnv[bank] = Math.min(1.6, this.bankEnv[bank] + 0.72 * strength * (0.5 + 0.6 * this.smoothThr + 0.35 * this.flareEnv));

                // Diesel direct-injection clatter (louder cold & under load)
                if (p.knockGain > 0) {
                  const coldKnock = temp < 65 ? 1 + (65 - temp) * 0.008 : 1;
                  knockImp += p.knockGain * coldKnock * (0.65 + 0.55 * this.smoothLoad) * (0.85 + 0.3 * this.rand()) * 3.8;
                }
                // Rod knock when severely worn or low oil pressure
                if (knockWear > 0.05 && (k % 2 === 0)) {
                  rodImp += knockWear * (1.2 + 0.8 * rpmNorm) * 4.2;
                }
              } else {
                // Unfired cylinder still pumps air
                this.bankRise[bank] += 0.14 * strength;
              }
            } else if (rpm > 35) {
              // Key turned off: coasting compression chugs
              const spinFade = clamp((rpm - 35) / 500, 0, 1);
              this.bankRise[bank] += 0.42 * spinFade * strength;
              this.bankEnv[bank] = Math.min(1.0, this.bankEnv[bank] + 0.22 * spinFade);
            }
          }
        }
      }

      // Overrun / decel exhaust burble pops when lifting off throttle at mid-high RPM
      if (isRunning && !p.diesel && this.smoothThr < 0.08 && rpm > idle * 1.65) {
        if (this.rand() > 0.9988 - 0.0008 * p.lope - 0.001 * wearFactor) {
          this.popEnv += 0.45 + 0.45 * Math.abs(this.rand());
          this.bankRise[0] += 0.45;
        }
      }

      // ── 3. Shape combustion pulses & inject gas turbulence ─────────────────
      let sigA = 0, sigB = 0;
      for (let b = 0; b < 2; b++) {
        this.bankPress[b] += (this.bankRise[b] - this.bankPress[b]) * (1 - riseDecay);
        this.bankRise[b] *= riseDecay;
        this.bankPress[b] *= fallDecay;
        this.bankEnv[b] *= envDecay;

        const pVal = this.bankPress[b];
        const puff = white * this.bankEnv[b] * p.raspGain * (0.28 + 0.72 * this.smoothThr + 0.35 * this.tipInEnv);
        const s = Math.tanh(pVal * 1.35 + 0.18 * pVal * pVal) + puff * 0.34;
        if (b === 0) sigA = s;
        else sigB = s;
      }

      // Add overrun pop into Bank A
      sigA += this.popEnv * white * 0.65;

      // ── 4. Exhaust Waveguide Pipes (Damped Feedback Delay Lines) ───────────
      const wr = this.wr;
      const tapA = this.readDelay(this.bufA, wr, dA);
      this.pipeLpA += (tapA - this.pipeLpA) * dampCoef;
      const inA = Math.tanh(sigA + this.pipeLpA * p.pipeFb);
      this.bufA[wr] = inA;
      let exOut = sigA * 0.55 + this.pipeLpA * 0.62;

      if (p.dualBank) {
        const tapB = this.readDelay(this.bufB, wr, dB);
        this.pipeLpB += (tapB - this.pipeLpB) * dampCoef;
        const inB = Math.tanh(sigB + this.pipeLpB * p.pipeFb);
        this.bufB[wr] = inB;
        exOut = (exOut + sigB * 0.55 + this.pipeLpB * 0.62) * 0.78;
      }
      this.wr = (wr + 1) & 2047;

      // DC block exhaust output
      const dcOut = exOut - this.dcX + 0.996 * this.dcY;
      this.dcX = exOut;
      this.dcY = dcOut;

      // Exhaust chest thump + midrange presence growl + muffler lowpass
      const thump = this.svf(dcOut, p.thumpFreq, 1.5, "thumpLp", "thumpBp") * p.thumpGain;
      const pres = this.svf(dcOut, presF, 1.35, "presLp", "presBp") * (0.38 + 0.78 * this.smoothThr + 0.4 * this.smoothLoad);
      this.muff1 += (dcOut - this.muff1) * muffCoef;
      this.muff2 += (this.muff1 - this.muff2) * muffCoef;
      const exhaust = this.muff2 * 1.15 + thump * 0.85 + pres * 0.65;

      // ── 5. Intake / Induction Growl ────────────────────────────────────────
      const intakePulse = (this.bankEnv[0] + this.bankEnv[1]) * 0.45 + Math.abs(white) * 0.35;
      const intakeDrive = intakePulse * (0.08 + 0.62 * this.smoothThr + 0.85 * this.tipInEnv + 0.4 * this.flareEnv) * (0.28 + 0.85 * rpmNorm);
      const in1 = this.svf(intakeDrive + white * this.tipInEnv * 0.25, intakeF, 2.2, "intakeLp1", "intakeBp1");
      const in2 = this.svf(intakeDrive, intakeF * 2.25, 1.4, "intakeLp2", "intakeBp2");
      const intake = (in1 * 0.85 + in2 * 0.45) * p.intakeGain;

      // ── 6. Starter Motor (only during cranking) ────────────────────────────
      let starter = 0;
      if (this.crankFade > 0.002) {
        const starterHz = (310 + rpm * 0.95) * (0.76 + 0.24 * battery) * (1 - 0.22 * this.compEnv);
        this.starterPhase += starterHz * invFs;
        if (this.starterPhase >= 1) this.starterPhase -= 1;
        const ph = this.starterPhase;
        // Brushed DC starter whine + 1.5x planetary gear mesh + commutator grit
        const saw = ph * 2 - 1;
        const gear = Math.sin(ph * TWO_PI * 1.5);
        const sRaw = (saw * 0.55 + gear * 0.45 + white * 0.14) * (1.15 - 0.35 * this.compEnv);
        this.starterLp += (sRaw - this.starterLp) * 0.18;
        starter = this.starterLp * 0.2 * this.crankFade * (0.65 + 0.35 * openness);
      }

      // ── 7. Mechanical Clatter, Turbocharger, Fan, Steam ────────────────────
      const knockBp = this.svf(knockImp, knockF, 3.6, "knockLp", "knockBp");
      const rodBp = this.svf(rodImp, 1120, 4.5, "rodLp", "rodBp");
      const knockOut = (knockBp * 0.5 + rodBp * 0.55) * (0.24 + 0.76 * openness) * hoodBoost;

      let turbo = 0;
      if (p.turboGain > 0 && this.boost > 0.02) {
        const tHz = 1850 + this.boost * 4100 + rpm * 0.32;
        this.turboPhase += tHz * invFs;
        if (this.turboPhase >= 1) this.turboPhase -= 1;
        const whine = Math.sin(this.turboPhase * TWO_PI) * 0.75 + Math.sin(this.turboPhase * TWO_PI * 2) * 0.25;
        turbo += whine * this.boost * this.boost * p.turboGain * 0.14 * (0.45 + 0.55 * openness);
      }
      if (this.flutterEnv > 0.01) {
        this.flutterPhase += TWO_PI * 17 * invFs;
        if (this.flutterPhase > TWO_PI) this.flutterPhase -= TWO_PI;
        const fMod = 0.5 + 0.5 * Math.sin(this.flutterPhase);
        turbo += white * this.flutterEnv * fMod * p.turboGain * 0.16 * (0.5 + 0.5 * openness);
      }

      // Cooling fan air rush
      const fanSig = this.svf(white, fanF, 0.9, "fanLp", "fanBp") * p.fanGain * (0.04 + 0.42 * rpmNorm * rpmNorm) * (0.35 + 0.65 * openness) * hoodBoost;

      // Overheating coolant steam hiss
      let steam = 0;
      if (steamAmt > 0.01) {
        steam = this.svf(white, 3200, 1.2, "steamLp", "steamBp") * steamAmt * 0.09 * (0.4 + 0.6 * openness);
      }

      // ── 8. Final Mix & Soft Limiter ────────────────────────────────────────
      const mixed = (exhaust + intake + starter + knockOut + turbo + fanSig + steam) * this.smoothGain;
      out[i] = Math.tanh(mixed * 0.95) * 0.85;
    }

    return true;
  }

  readDelay(buf, wr, delaySamples) {
    let idx = wr - delaySamples;
    if (idx < 0) idx += 2048;
    const i0 = idx | 0;
    const i1 = (i0 + 1) & 2047;
    const frac = idx - i0;
    return buf[i0] + (buf[i1] - buf[i0]) * frac;
  }
}

registerProcessor("longhaul-engine", EngineWorkletProcessor);
