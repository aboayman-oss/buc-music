// A small formant singing voice for the MIT demo.
// Glottal-like harmonic source → parallel vowel formant filters (Klatt-style),
// plus shaped noise for consonants. Each syllable's VOWEL lands on its beat
// (consonants are placed just before it, as singers do), so a left-hand tap on
// the beat coincides with what the listener hears as the syllable.
import { noiseFor, kRate } from './instruments.js';

// Adult formant targets in Hz [F1, F2, F3] (after Peterson & Barney, 1952).
const V = {
  i: [290, 2250, 2950],
  I: [400, 1900, 2550],
  ae: [660, 1720, 2410],
  A: [730, 1090, 2440],
  O: [580, 860, 2400],
  er: [490, 1350, 1690],
  schwa: [520, 1450, 2450],
  a: [750, 1250, 2550], // diphthong start of /aɪ/
  E: [530, 1840, 2480],
  U: [440, 1020, 2240],
};

// Consonants: dur (s), voicing amplitude, formant locus, nasal damping, noise.
const C = {
  w: { dur: 0.1, amp: 0.55, f: [300, 700, 2200] },
  l: { dur: 0.085, amp: 0.6, f: [380, 1150, 2600] },
  L: { dur: 0.15, amp: 0.65, f: [430, 850, 2600] }, // dark coda /l/
  m: { dur: 0.1, amp: 0.42, f: [260, 1100, 2300], nasal: 0.22 },
  n: { dur: 0.1, amp: 0.42, f: [260, 1500, 2600], nasal: 0.28 },
  t: { dur: 0.09, amp: 0, stop: { closure: 0.042, burst: 0.012, asp: 0.036, hp: 1 }, f: [400, 1700, 2600] },
  T: { dur: 0.07, amp: 0, stop: { closure: 0.05, burst: 0.01, asp: 0, hp: 1 }, f: [400, 1700, 2600] }, // coda t
  k: { dur: 0.1, amp: 0, stop: { closure: 0.04, burst: 0.018, asp: 0.042, hp: 0 }, f: [400, 1800, 2400] },
  f: { dur: 0.11, amp: 0, fric: 0.32, f: [400, 1300, 2400] },
  dh: { dur: 0.065, amp: 0.38, fric: 0.12, f: [360, 1450, 2500] },
  // Extra sounds for the anomia trainer's sung words.
  p: { dur: 0.09, amp: 0, stop: { closure: 0.045, burst: 0.01, asp: 0.04, hp: 0, amp: 0.4 }, f: [400, 1000, 2300] },
  b: { dur: 0.07, amp: 0, stop: { closure: 0.05, burst: 0.008, asp: 0, hp: 0, amp: 0.25, bar: 0.14 }, f: [300, 900, 2200] },
  d: { dur: 0.07, amp: 0, stop: { closure: 0.045, burst: 0.01, asp: 0, hp: 1, amp: 0.32, bar: 0.14 }, f: [350, 1700, 2600] },
  g: { dur: 0.075, amp: 0, stop: { closure: 0.045, burst: 0.014, asp: 0, hp: 0, amp: 0.4, bar: 0.14 }, f: [350, 1900, 2400] },
  s: { dur: 0.12, amp: 0, fric: 0.5, f: [400, 1700, 2600] },
  z: { dur: 0.09, amp: 0.35, fric: 0.3, f: [300, 1600, 2600] },
  h: { dur: 0.07, amp: 0, asp: 0.3, f: [600, 1300, 2500] },
  r: { dur: 0.09, amp: 0.6, f: [420, 1250, 1650] }, // low F3 is the mark of English /r/
};

/** MIT phrases from the poster's “I want water” example, with natural stress. */
export const PHRASES = {
  water: {
    label: 'I want water',
    syl: [
      { text: 'I', hi: false, v: ['a', 'I'] },
      { text: 'want', hi: true, on: 'w', v: ['A'], coda: ['n', 'T'] },
      { text: 'wa', hi: true, on: 'w', v: ['A'] },
      { text: 'ter', hi: false, on: 't', v: ['er'] },
    ],
  },
  family: {
    label: 'Call my family',
    syl: [
      { text: 'Call', hi: true, on: 'k', v: ['O'], coda: ['L'] },
      { text: 'my', hi: false, on: 'm', v: ['a', 'I'] },
      { text: 'fam', hi: true, on: 'f', v: ['ae'], coda: ['m'] },
      { text: 'i', hi: false, v: ['schwa'] },
      { text: 'ly', hi: false, on: 'l', v: ['i'] },
    ],
  },
  light: {
    label: 'Turn on the light',
    syl: [
      { text: 'Turn', hi: true, on: 't', v: ['er'], coda: ['n'] },
      { text: 'on', hi: false, v: ['A'], coda: ['n'] },
      { text: 'the', hi: false, on: 'dh', v: ['schwa'] },
      { text: 'light', hi: true, on: 'l', v: ['a', 'I'], coda: ['T'] },
    ],
  },
};

const waveCache = new WeakMap();
function glottalWave(ctx) {
  let w = waveCache.get(ctx);
  if (!w) {
    const N = 56;
    const re = new Float32Array(N + 1);
    const im = new Float32Array(N + 1);
    for (let n = 1; n <= N; n++) im[n] = Math.pow(n, -1.25);
    w = ctx.createPeriodicWave(re, im);
    waveCache.set(ctx, w);
  }
  return w;
}

/** Linear-ramp automation that never schedules backwards in time. */
class Track {
  constructor(param, v, t) {
    this.p = param;
    this.t = t;
    this.v = v;
    param.cancelScheduledValues(0);
    param.setValueAtTime(v, t);
  }
  to(t, v) {
    t = Math.max(t, this.t + 0.001);
    this.p.linearRampToValueAtTime(v, t);
    this.t = t;
    this.v = v;
  }
  hold(t) {
    this.to(t, this.v);
  }
}

/**
 * Sing (or speak) a phrase.
 * @returns {{onsets:number[], starts:number[], ends:number[], end:number, stop:(fade?:number)=>void}}
 */
export function singPhrase(ctx, out, phrase, o) {
  const {
    t0, // time of the first vowel onset
    sylDur = 0.95,
    low = 220,
    high = 261.63,
    vibrato = 22, // cents
    glide = 0.07,
    level = 1,
    support = null, // per-syllable loudness multipliers (fading support)
    scale = 1, // formant scale (≈1.15 for a lighter, higher voice)
    fall = 0, // semitones of end-of-phrase fall (speech-like declination)
  } = o;

  const syl = phrase.syl;
  const N = syl.length;
  const onsets = syl.map((_, i) => t0 + i * sylDur);
  const onsOf = (s) => (s.on ? [].concat(s.on) : []); // a single onset or a cluster like ['g', 'l']
  const onDur = syl.map((s) => {
    const o = onsOf(s);
    return o.length ? o.reduce((a, c) => a + C[c].dur, 0) : 0.03;
  });
  const codaDurs = syl.map((s) => (s.coda || []).map((c) => C[c].dur));
  const starts = onsets.map((t, i) => t - onDur[i]);
  const ends = onsets.map((t, i) => (i < N - 1 ? starts[i + 1] : t + sylDur * 0.92));
  const tStart = starts[0] - 0.02;
  const tEnd = ends[N - 1] + 0.25;

  // ---- Graph ----
  const src = ctx.createOscillator();
  src.setPeriodicWave(glottalWave(ctx));
  const vib = ctx.createOscillator();
  vib.frequency.value = 5.4;
  const vibAmt = ctx.createGain();
  vib.connect(vibAmt).connect(src.detune);

  const voiceAmp = ctx.createGain();
  src.connect(voiceAmp);

  const noise = ctx.createBufferSource();
  noise.buffer = noiseFor(ctx);
  noise.loop = true;
  const asp = ctx.createGain();
  asp.gain.value = 0;
  noise.connect(asp);

  const bands = [0, 1, 2, 3].map((k) => {
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    kRate(f.frequency, f.Q);
    const g = ctx.createGain();
    voiceAmp.connect(f);
    asp.connect(f);
    f.connect(g);
    return { f, g };
  });
  const BW = [90, 110, 170, 260];
  const BG = [1, 0.85, 0.5, 0.28];
  bands[3].f.frequency.value = 3350 * scale;
  bands[3].f.Q.value = (3350 * scale) / BW[3];

  // Chest "body": keeps the fundamental present (a bandpass bank alone sounds thin).
  const body = ctx.createBiquadFilter();
  body.type = 'lowpass';
  body.frequency.value = 420;
  const bodyG = ctx.createGain();
  bodyG.gain.value = 0.22;
  voiceAmp.connect(body).connect(bodyG);

  // Frication: a high "t/f/th" hiss and a mid "k" burst.
  const hiss = ctx.createBiquadFilter();
  hiss.type = 'highpass';
  hiss.frequency.value = 3200;
  const hissG = ctx.createGain();
  hissG.gain.value = 0;
  const kb = ctx.createBiquadFilter();
  kb.type = 'bandpass';
  kb.frequency.value = 1900;
  kb.Q.value = 1.6;
  const kbG = ctx.createGain();
  kbG.gain.value = 0;
  noise.connect(hiss).connect(hissG);
  noise.connect(kb).connect(kbG);

  const mix = ctx.createGain();
  mix.gain.value = 0.8 * level; // make-up gain: peaks ≈ 0.65 at level 1
  bands.forEach((b) => b.g.connect(mix));
  bodyG.connect(mix);
  hissG.connect(mix);
  kbG.connect(mix);
  const outG = ctx.createGain();
  mix.connect(outG).connect(out);

  // ---- Automation ----
  const fq = (hz) => Math.max(1, hz);
  const pitchOf = (i) => (syl[i].hi ? high : low);
  const vowelF = (name, f0) => {
    const f = V[name].map((x) => x * scale);
    f[0] = Math.max(f[0], f0 * 1.08); // sung vowels raise F1 above a high f0
    return f;
  };

  const p0 = pitchOf(0);
  const P = new Track(src.frequency, p0, tStart);
  const on0 = onsOf(syl[0]);
  const firstF = on0.length ? C[on0[0]].f : V[syl[0].v[0]];
  const F = [0, 1, 2].map((k) => new Track(bands[k].f.frequency, fq(firstF[k] * scale), tStart));
  const Q = [0, 1, 2].map((k) => new Track(bands[k].f.Q, (firstF[k] * scale) / BW[k], tStart));
  const G = [0, 1, 2, 3].map((k) => new Track(bands[k].g.gain, BG[k], tStart));
  const A = new Track(voiceAmp.gain, 0, tStart);
  const ASP = new Track(asp.gain, 0, tStart);
  const HS = new Track(hissG.gain, 0, tStart);
  const KB = new Track(kbG.gain, 0, tStart);
  const VB = new Track(vibAmt.gain, 0, tStart);
  const OUT = new Track(outG.gain, support ? support[0] : 1, tStart);

  const setFormants = (t, f, ramp) => {
    F.forEach((tr, k) => {
      tr.hold(t);
      tr.to(t + ramp, fq(f[k]));
    });
    Q.forEach((tr, k) => {
      tr.hold(t);
      tr.to(t + ramp, fq(f[k]) / BW[k]);
    });
  };
  const setNasal = (t, damp, ramp) =>
    [1, 2, 3].forEach((k) => {
      G[k].hold(t);
      G[k].to(t + ramp, BG[k] * damp);
    });

  const consonant = (name, t, f0) => {
    const c = C[name];
    const loc = c.f.map((x) => x * scale);
    setFormants(t, loc, 0.03);
    setNasal(t, c.nasal ?? 1, 0.02);
    if (c.stop) {
      const s = c.stop;
      A.hold(t);
      A.to(t + 0.012, s.bar || 0); // closure (a faint voice bar for b, d, g)
      const tb = t + s.closure;
      const burst = s.hp ? HS : KB;
      burst.hold(tb);
      burst.to(tb + 0.002, s.amp ?? 0.55);
      burst.to(tb + s.burst, 0.05);
      burst.to(tb + s.burst + 0.01, 0);
      if (s.asp) {
        ASP.hold(tb + s.burst * 0.6);
        ASP.to(tb + s.burst, 0.34);
        ASP.to(tb + s.burst + s.asp, 0.06);
      }
    } else if (c.fric) {
      A.hold(t);
      A.to(t + 0.025, c.amp);
      HS.hold(t);
      HS.to(t + 0.03, c.fric);
      HS.hold(t + c.dur - 0.025);
      HS.to(t + c.dur, 0);
    } else if (c.asp) {
      A.hold(t);
      A.to(t + 0.02, 0);
      ASP.hold(t);
      ASP.to(t + 0.03, c.asp);
      ASP.hold(t + c.dur - 0.02);
      ASP.to(t + c.dur, 0.015);
    } else {
      A.hold(t);
      A.to(t + 0.03, c.amp);
    }
    return f0;
  };

  syl.forEach((s, i) => {
    const f0 = pitchOf(i);
    const tOn = onsets[i];
    const tS = starts[i];
    // Fading support: the guide voice gets quieter syllable by syllable.
    if (support) {
      OUT.hold(tS);
      OUT.to(tS + 0.12, support[i]);
    }
    // Pitch: legato portamento into the new note around the onset.
    P.hold(Math.max(tS, tOn - glide));
    P.to(tOn + 0.02, f0);

    const ons = onsOf(s);
    if (ons.length) {
      let tc = tS;
      ons.forEach((c) => {
        consonant(c, tc, f0);
        tc += C[c].dur;
      });
    } else {
      A.hold(tS);
      A.to(tS + 0.03, 0.85);
    }

    // Vowel(s)
    const vEnd = ends[i] - codaDurs[i].reduce((a, b) => a + b, 0);
    const vf = vowelF(s.v[0], f0);
    setFormants(tOn - 0.01, vf, ons.length ? 0.06 : 0.03);
    setNasal(tOn - 0.01, 1, 0.04);
    A.hold(tOn - 0.01);
    A.to(tOn + 0.05, 1);
    ASP.hold(tOn);
    ASP.to(tOn + 0.04, 0.015); // a touch of breath in the tone
    if (s.v[1]) {
      const len = vEnd - tOn;
      const v2 = vowelF(s.v[1], f0);
      setFormants(tOn + len * 0.5, v2, len * 0.32);
    }
    // Vibrato blooms on held notes only.
    if (vibrato > 0 && vEnd - tOn > 0.45) {
      VB.hold(tOn + 0.22);
      VB.to(tOn + 0.5, vibrato);
      VB.hold(vEnd - 0.12);
      VB.to(vEnd, 0);
    }
    // Speech-like fall on the last syllable.
    if (fall && i === N - 1) {
      P.hold(tOn + 0.05);
      P.to(vEnd, f0 * Math.pow(2, -fall / 12));
    }
    // Coda consonants.
    let tc = vEnd;
    (s.coda || []).forEach((c) => {
      consonant(c, tc, f0);
      tc += C[c].dur;
    });
  });

  // Release.
  const last = ends[N - 1];
  A.hold(last - 0.12);
  A.to(last + 0.06, 0);
  ASP.hold(last - 0.1);
  ASP.to(last + 0.04, 0);

  const nodes = [src, vib, noise];
  nodes.forEach((n) => n.start(tStart));
  noise.loop = true;
  nodes.forEach((n) => n.stop(tEnd + 0.1));

  return {
    onsets,
    starts,
    ends,
    end: last + 0.1,
    stop(fade = 0.08) {
      const t = ctx.currentTime;
      outG.gain.cancelScheduledValues(t);
      outG.gain.setValueAtTime(outG.gain.value, t);
      outG.gain.linearRampToValueAtTime(0, t + fade);
      nodes.forEach((n) => {
        try {
          n.stop(t + fade + 0.02);
        } catch {
          /* already stopped */
        }
      });
    },
  };
}
