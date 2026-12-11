// Synthesized instruments for the PML listening station.
// Every voice takes its AudioContext as an argument, so the same code runs live
// and inside an OfflineAudioContext (used for tests and for pre-rendered drums).
import { mtof } from './engine.js';

const noiseCache = new WeakMap();
export function noiseFor(ctx) {
  let b = noiseCache.get(ctx);
  if (!b) {
    const len = Math.floor(ctx.sampleRate * 2);
    b = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    noiseCache.set(ctx, b);
  }
  return b;
}

const osc = (ctx, type, freq) => {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.value = freq;
  return o;
};
const gainNode = (ctx, v = 0) => {
  const g = ctx.createGain();
  g.gain.value = v;
  return g;
};
const pannerOr = (ctx, pan) => {
  if (!ctx.createStereoPanner) return null;
  const p = ctx.createStereoPanner();
  p.pan.value = pan;
  return p;
};
const linkMod = (src, params) => params.forEach((p) => src && src.connect(p));
/** Block-rate automation: swept filters cost far less CPU, inaudibly. */
export const kRate = (...params) =>
  params.forEach((p) => {
    try {
      p.automationRate = 'k-rate';
    } catch {
      /* older engines: stays a-rate */
    }
  });

// ---- Shared effects ------------------------------------------------------
const reverbCache = new WeakMap();
/** Generated stereo room impulse (no samples to download). */
export function reverb(ctx, seconds = 2.4, decay = 3.2) {
  const key = `${seconds}:${decay}`;
  let map = reverbCache.get(ctx);
  if (!map) reverbCache.set(ctx, (map = {}));
  if (!map[key]) {
    const len = Math.floor(ctx.sampleRate * seconds);
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        const t = i / len;
        // Slight pre-delay and a soft early-reflection bump.
        const early = i < ctx.sampleRate * 0.012 ? 0 : 1;
        d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, decay) * early;
      }
    }
    map[key] = ir;
  }
  const c = ctx.createConvolver();
  c.normalize = true;
  // Mono in, stereo out: half the convolution work of a true-stereo reverb.
  c.channelCount = 1;
  c.channelCountMode = 'explicit';
  c.buffer = map[key];
  return c;
}

export function softClip(ctx, drive = 1.6) {
  const ws = ctx.createWaveShaper();
  const n = 1024;
  const curve = new Float32Array(n);
  const k = Math.tanh(drive);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    curve[i] = Math.tanh(drive * x) / k;
  }
  ws.curve = curve;
  ws.oversample = 'none';
  return ws;
}

/**
 * Tape "wow & flutter" for a whole bus: a short delay line whose time is slowly
 * modulated bends the pitch of everything through it, the way a stretched tape
 * does, at the cost of one node instead of one LFO per oscillator.
 */
export function tapeWow(ctx, depthMs = 0.6) {
  const delay = ctx.createDelay(0.05);
  delay.delayTime.value = 0.012;
  const wow = osc(ctx, 'sine', 0.55);
  const wowAmt = gainNode(ctx, depthMs / 1000);
  const flut = osc(ctx, 'sine', 6.3);
  const flutAmt = gainNode(ctx, (depthMs / 1000) * 0.08);
  wow.connect(wowAmt).connect(delay.delayTime);
  flut.connect(flutAmt).connect(delay.delayTime);
  wow.start();
  flut.start();
  return {
    node: delay,
    stop(t) {
      wow.stop(t);
      flut.stop(t);
    },
  };
}

// ---- Tonal voices --------------------------------------------------------

/** FM electric piano (tine + bar) — the 1970s ballad keyboard. */
export function rhodes(ctx, out, t, m, dur, vel = 0.7, mods = []) {
  const f = mtof(m);
  const car = osc(ctx, 'sine', f);
  const mod = osc(ctx, 'sine', f);
  const tine = osc(ctx, 'sine', f * 14);
  const modG = gainNode(ctx, 0);
  const tineG = gainNode(ctx, 0);
  const amp = gainNode(ctx, 0);
  // Brighter when struck harder; index decays like a real tine settling.
  modG.gain.setValueAtTime(f * (1.1 + vel * 1.4), t);
  modG.gain.setTargetAtTime(f * 0.28, t, 0.32);
  tineG.gain.setValueAtTime(f * 0.9 * vel, t);
  tineG.gain.setTargetAtTime(0, t, 0.025);
  mod.connect(modG).connect(car.frequency);
  tine.connect(tineG).connect(car.frequency);
  const peak = 0.11 * vel;
  amp.gain.setValueAtTime(0, t);
  amp.gain.linearRampToValueAtTime(peak, t + 0.004);
  amp.gain.setTargetAtTime(peak * 0.3, t + 0.004, 0.7);
  amp.gain.setTargetAtTime(0, t + dur, 0.14);
  car.connect(amp).connect(out);
  mods.forEach((n) => linkMod(n, [car.detune, mod.detune]));
  const end = t + dur + 0.55;
  [car, mod].forEach((o) => {
    o.start(t);
    o.stop(end);
  });
  // The tine "ping" is gone within ~0.1 s; free its oscillator early.
  tine.start(t);
  tine.stop(t + 0.18);
}

/** Warm string pad: detuned saws through a gentle low-pass. */
export function pad(ctx, out, t, m, dur, vel = 0.6, { cutoff = 1500, attack = 0.7, level = 0.045, mods = [] } = {}) {
  const f = mtof(m);
  const a = osc(ctx, 'sawtooth', f);
  const b = osc(ctx, 'sawtooth', f);
  a.detune.value = -8;
  b.detune.value = 9;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = cutoff;
  lp.Q.value = 0.6;
  const amp = gainNode(ctx, 0);
  const peak = level * vel;
  amp.gain.setValueAtTime(0, t);
  amp.gain.linearRampToValueAtTime(peak, t + attack);
  amp.gain.setValueAtTime(peak, t + Math.max(attack, dur));
  amp.gain.setTargetAtTime(0, t + Math.max(attack, dur), 0.45);
  a.connect(lp);
  b.connect(lp);
  lp.connect(amp).connect(out);
  mods.forEach((n) => linkMod(n, [a.detune, b.detune]));
  const end = t + Math.max(attack, dur) + 1.3;
  [a, b].forEach((o) => {
    o.start(t);
    o.stop(end);
  });
}

/** Finger-style electric bass with enough harmonics to be heard on phone speakers. */
export function bass(ctx, out, t, m, dur, vel = 0.8, { level = 0.26, mods = [] } = {}) {
  const f = mtof(m);
  const saw = osc(ctx, 'sawtooth', f);
  const sub = osc(ctx, 'sine', f);
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.Q.value = 1.2;
  kRate(lp.frequency);
  lp.frequency.setValueAtTime(1200, t);
  lp.frequency.setTargetAtTime(480, t, 0.09);
  const sawG = gainNode(ctx, 0.55);
  const amp = gainNode(ctx, 0);
  const peak = level * vel;
  amp.gain.setValueAtTime(0, t);
  amp.gain.linearRampToValueAtTime(peak, t + 0.006);
  amp.gain.setTargetAtTime(peak * 0.55, t + 0.006, 0.35);
  amp.gain.setTargetAtTime(0, t + dur, 0.045);
  saw.connect(sawG).connect(lp);
  sub.connect(lp);
  lp.connect(amp).connect(out);
  mods.forEach((n) => linkMod(n, [saw.detune, sub.detune]));
  const end = t + dur + 0.4;
  [saw, sub].forEach((o) => {
    o.start(t);
    o.stop(end);
  });
}

/** Breathy flute-like lead with delayed vibrato. */
export function flute(ctx, out, t, m, dur, vel = 0.7, { mods = [] } = {}) {
  const f = mtof(m);
  const fund = osc(ctx, 'sine', f);
  const tri = osc(ctx, 'triangle', f);
  const triG = gainNode(ctx, 0.26);
  const vib = osc(ctx, 'sine', 5.1);
  const vibAmt = gainNode(ctx, 0);
  vibAmt.gain.setValueAtTime(0, t);
  vibAmt.gain.setValueAtTime(0, t + 0.22);
  vibAmt.gain.linearRampToValueAtTime(13, t + 0.6);
  vib.connect(vibAmt);
  [fund.detune, tri.detune].forEach((p) => vibAmt.connect(p));
  mods.forEach((n) => linkMod(n, [fund.detune, tri.detune]));

  const breath = ctx.createBufferSource();
  breath.buffer = noiseFor(ctx);
  breath.loop = true;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = Math.min(f * 2.2, 9000);
  bp.Q.value = 1.4;
  const breathG = gainNode(ctx, 0);
  breathG.gain.setValueAtTime(0, t);
  breathG.gain.linearRampToValueAtTime(0.03 * vel, t + 0.04);
  breathG.gain.setTargetAtTime(0.012 * vel, t + 0.05, 0.12);
  breathG.gain.setTargetAtTime(0, t + dur, 0.06);

  const amp = gainNode(ctx, 0);
  const peak = 0.13 * vel;
  amp.gain.setValueAtTime(0, t);
  amp.gain.linearRampToValueAtTime(peak * 0.85, t + 0.07);
  amp.gain.linearRampToValueAtTime(peak, t + Math.min(dur, 0.5));
  amp.gain.setTargetAtTime(0, t + dur, 0.07);

  fund.connect(amp);
  tri.connect(triG).connect(amp);
  breath.connect(bp).connect(breathG).connect(amp);
  amp.connect(out);
  const end = t + dur + 0.5;
  [fund, tri, vib].forEach((o) => {
    o.start(t);
    o.stop(end);
  });
  breath.start(t, Math.random() * 1.5);
  breath.stop(end);
}

/** Filtered saw pluck (contemporary arpeggio synth). */
export function pluck(ctx, out, t, m, vel = 0.7, { pan = 0, level = 0.1 } = {}) {
  const f = mtof(m);
  const a = osc(ctx, 'sawtooth', f);
  const b = osc(ctx, 'square', f);
  b.detune.value = 7;
  const bG = gainNode(ctx, 0.35);
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.Q.value = 3.2;
  kRate(lp.frequency);
  lp.frequency.setValueAtTime(900 + 3800 * vel, t);
  lp.frequency.setTargetAtTime(520, t, 0.085);
  const amp = gainNode(ctx, 0);
  const peak = level * vel;
  amp.gain.setValueAtTime(0, t);
  amp.gain.linearRampToValueAtTime(peak, t + 0.003);
  amp.gain.setTargetAtTime(0, t + 0.003, 0.16);
  a.connect(lp);
  b.connect(bG).connect(lp);
  lp.connect(amp);
  const p = pannerOr(ctx, pan);
  if (p) amp.connect(p).connect(out);
  else amp.connect(out);
  const end = t + 1;
  [a, b].forEach((o) => {
    o.start(t);
    o.stop(end);
  });
}

/** Glassy FM bell for the contemporary hook. */
export function bell(ctx, out, t, m, dur, vel = 0.7, { level = 0.1 } = {}) {
  const f = mtof(m);
  const car = osc(ctx, 'sine', f);
  const mod = osc(ctx, 'sine', f * 4);
  const modG = gainNode(ctx, 0);
  modG.gain.setValueAtTime(f * 2.2 * vel, t);
  modG.gain.setTargetAtTime(f * 0.15, t, 0.22);
  mod.connect(modG).connect(car.frequency);
  const amp = gainNode(ctx, 0);
  const peak = level * vel;
  amp.gain.setValueAtTime(0, t);
  amp.gain.linearRampToValueAtTime(peak, t + 0.002);
  amp.gain.setTargetAtTime(peak * 0.35, t + 0.002, 0.3);
  amp.gain.setTargetAtTime(0, t + Math.max(0.12, dur), 0.25);
  car.connect(amp).connect(out);
  const end = t + Math.max(0.12, dur) + 1.6;
  [car, mod].forEach((o) => {
    o.start(t);
    o.stop(end);
  });
}

/** Round sub bass with an octave overtone so phones still carry the line. */
export function subBass(ctx, out, t, m, dur, vel = 0.8, { level = 0.24 } = {}) {
  const f = mtof(m);
  const s = osc(ctx, 'sine', f);
  const tri = osc(ctx, 'triangle', f * 2);
  const triG = gainNode(ctx, 0.55);
  const amp = gainNode(ctx, 0);
  const peak = level * vel;
  amp.gain.setValueAtTime(0, t);
  amp.gain.linearRampToValueAtTime(peak, t + 0.008);
  amp.gain.setTargetAtTime(peak * 0.75, t + 0.01, 0.25);
  amp.gain.setTargetAtTime(0, t + dur, 0.05);
  s.connect(amp);
  tri.connect(triG).connect(amp);
  amp.connect(out);
  const end = t + dur + 0.4;
  [s, tri].forEach((o) => {
    o.start(t);
    o.stop(end);
  });
}

/** Play a pre-rendered one-shot buffer. */
export function hit(ctx, out, buf, t, { gain = 1, rate = 1, pan = 0 } = {}) {
  if (!buf) return null;
  const s = ctx.createBufferSource();
  s.buffer = buf;
  s.playbackRate.value = rate;
  const g = gainNode(ctx, gain);
  s.connect(g);
  const p = pan ? pannerOr(ctx, pan) : null;
  if (p) g.connect(p).connect(out);
  else g.connect(out);
  s.start(t);
  return s;
}
