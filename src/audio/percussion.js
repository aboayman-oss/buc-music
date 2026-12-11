// Percussion one-shots, synthesized once into AudioBuffers with an
// OfflineAudioContext (modal synthesis + shaped noise). Playing a buffer is the
// lowest-latency path Web Audio offers, which is what the MST pads need.
// Several "round-robin" variants per sound keep repeated hits from sounding robotic.
const SR = 44100;
const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;

// One shared block of white noise, copied into each offline render.
let noiseData = null;
function noiseFor(oc) {
  if (!noiseData) {
    noiseData = new Float32Array(Math.floor(SR * 1.5));
    for (let i = 0; i < noiseData.length; i++) noiseData[i] = Math.random() * 2 - 1;
  }
  const b = oc.createBuffer(1, noiseData.length, SR);
  if (b.copyToChannel) b.copyToChannel(noiseData, 0);
  else b.getChannelData(0).set(noiseData);
  return b;
}

function render(seconds, build) {
  const oc = new OAC(1, Math.ceil(seconds * SR), SR);
  build(oc, oc.destination);
  return new Promise((resolve, reject) => {
    oc.oncomplete = (e) => resolve(e.renderedBuffer);
    const p = oc.startRendering();
    if (p && typeof p.then === 'function') p.then(resolve, reject);
  }).then((buf) => normalize(buf, 0.9));
}

function normalize(buf, target) {
  const d = buf.getChannelData(0);
  let peak = 0;
  for (let i = 0; i < d.length; i++) peak = Math.max(peak, Math.abs(d[i]));
  if (peak > 0) {
    const k = target / peak;
    for (let i = 0; i < d.length; i++) d[i] *= k;
  }
  // 2 ms fade-out so the tail can never click.
  const fade = Math.floor(SR * 0.002);
  for (let i = 0; i < fade; i++) d[d.length - 1 - i] *= i / fade;
  return buf;
}

const jitter = (v, amt) => v * (1 + (Math.random() * 2 - 1) * amt);

/** Decaying sine "mode" with an optional pitch drop (skin/beater physics). */
function mode(oc, out, { f, amp, decay, from = f, drop = 0.03, at = 0 }) {
  const o = oc.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(from, at);
  if (from !== f) o.frequency.exponentialRampToValueAtTime(f, at + drop);
  const g = oc.createGain();
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(amp, at + 0.0015);
  g.gain.setTargetAtTime(0, at + 0.0015, decay / 3);
  o.connect(g).connect(out);
  o.start(at);
  o.stop(at + decay * 3 + 0.05);
}

/** Filtered noise burst. `filters` is a list of [type, freq, Q]. */
function burst(oc, out, { filters, amp, attack = 0.001, decay, at = 0 }) {
  const n = oc.createBufferSource();
  n.buffer = noiseFor(oc);
  let node = n;
  filters.forEach(([type, freq, Q = 0.7]) => {
    const f = oc.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = Q;
    node.connect(f);
    node = f;
  });
  const g = oc.createGain();
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(amp, at + attack);
  g.gain.setTargetAtTime(0, at + attack, decay / 3);
  node.connect(g).connect(out);
  n.start(at, Math.random() * 0.6);
  n.stop(at + attack + decay * 3 + 0.05);
}

// ---- Sound recipes (each call yields a slightly different variant) --------
const RECIPES = {
  // Hand drum, centre: deep "dum" with a pitch drop.
  drumBass: () =>
    render(0.7, (oc, out) => {
      const f = jitter(86, 0.03);
      mode(oc, out, { f, from: f * 1.6, drop: 0.04, amp: 0.95, decay: 0.42 });
      mode(oc, out, { f: f * 2.18, amp: 0.3, decay: 0.16 });
      mode(oc, out, { f: f * 3.4, amp: 0.12, decay: 0.08 });
      burst(oc, out, { filters: [['lowpass', 700]], amp: 0.35, decay: 0.03 });
    }),
  // Hand drum, edge: ringing open "tone".
  drumTone: () =>
    render(0.5, (oc, out) => {
      const f = jitter(310, 0.03);
      mode(oc, out, { f, from: f * 1.1, drop: 0.015, amp: 0.6, decay: 0.2 });
      mode(oc, out, { f: f * 1.52, amp: 0.38, decay: 0.12 });
      mode(oc, out, { f: f * 2.24, amp: 0.2, decay: 0.08 });
      mode(oc, out, { f: f * 3.36, amp: 0.1, decay: 0.05 });
      burst(oc, out, { filters: [['bandpass', jitter(2300, 0.1), 0.9]], amp: 0.5, decay: 0.035 });
    }),
  // Maracas: seed beads hitting the shell in a quick cluster.
  maracas: () =>
    render(0.3, (oc, out) => {
      const grains = 5 + Math.floor(Math.random() * 3);
      for (let i = 0; i < grains; i++) {
        const at = i === 0 ? 0 : Math.random() * 0.045;
        burst(oc, out, {
          filters: [['highpass', 3600], ['bandpass', jitter(6800, 0.12), 0.8]],
          amp: i === 0 ? 0.9 : 0.25 + Math.random() * 0.35,
          decay: 0.02 + Math.random() * 0.02,
          at,
        });
      }
      burst(oc, out, { filters: [['highpass', 4200]], amp: 0.3, attack: 0.004, decay: 0.09 });
    }),
  // Hand clap: three staggered skin contacts + a short room tail.
  clap: () =>
    render(0.45, (oc, out) => {
      const fc = jitter(1250, 0.08);
      [0, 0.009, 0.019].forEach((at, i) =>
        burst(oc, out, { filters: [['highpass', 500], ['bandpass', fc, 1.1]], amp: [1, 0.75, 0.9][i], decay: 0.012, at }),
      );
      burst(oc, out, { filters: [['highpass', 500], ['bandpass', fc, 0.9]], amp: 0.75, decay: 0.16, at: 0.027 });
      burst(oc, out, { filters: [['bandpass', fc * 2.1, 1.4]], amp: 0.25, decay: 0.05, at: 0.003 });
    }),
  // Metronome: wood-block click (accent = higher, brighter).
  click: () =>
    render(0.14, (oc, out) => {
      mode(oc, out, { f: 1500, amp: 0.7, decay: 0.03 });
      mode(oc, out, { f: 2480, amp: 0.3, decay: 0.02 });
      burst(oc, out, { filters: [['bandpass', 3200, 1.5]], amp: 0.3, decay: 0.006 });
    }),
  clickAccent: () =>
    render(0.14, (oc, out) => {
      mode(oc, out, { f: 2100, amp: 0.75, decay: 0.035 });
      mode(oc, out, { f: 3400, amp: 0.3, decay: 0.022 });
      burst(oc, out, { filters: [['bandpass', 4200, 1.5]], amp: 0.35, decay: 0.007 });
    }),
  // MIT: soft hand-tap thump, audible on small speakers (>150 Hz).
  tap: () =>
    render(0.32, (oc, out) => {
      const f = jitter(160, 0.03);
      mode(oc, out, { f, from: f * 1.35, drop: 0.025, amp: 0.9, decay: 0.12 });
      mode(oc, out, { f: f * 2, amp: 0.22, decay: 0.06 });
      burst(oc, out, { filters: [['lowpass', 1100]], amp: 0.3, decay: 0.02 });
    }),

  // ---- Song kits ----
  kickSoft: () =>
    render(0.5, (oc, out) => {
      mode(oc, out, { f: 64, from: 120, drop: 0.05, amp: 1, decay: 0.32 });
      mode(oc, out, { f: 132, amp: 0.25, decay: 0.08 });
      burst(oc, out, { filters: [['lowpass', 2200]], amp: 0.18, decay: 0.008 });
    }),
  brush: () =>
    render(0.45, (oc, out) => {
      burst(oc, out, { filters: [['bandpass', jitter(2100, 0.1), 0.6]], amp: 0.75, attack: 0.012, decay: 0.16 });
      mode(oc, out, { f: 196, amp: 0.2, decay: 0.07 });
    }),
  brushHat: () =>
    render(0.18, (oc, out) => {
      burst(oc, out, { filters: [['highpass', 6200]], amp: 0.8, attack: 0.004, decay: 0.045 });
    }),
  kickPunch: () =>
    render(0.5, (oc, out) => {
      mode(oc, out, { f: 52, from: 160, drop: 0.045, amp: 1, decay: 0.36 });
      mode(oc, out, { f: 104, from: 200, drop: 0.03, amp: 0.35, decay: 0.12 });
      burst(oc, out, { filters: [['highpass', 2800]], amp: 0.3, decay: 0.006 });
    }),
  snap: () =>
    render(0.3, (oc, out) => {
      [0, 0.007].forEach((at, i) =>
        burst(oc, out, { filters: [['bandpass', jitter(2400, 0.06), 1.5]], amp: i ? 0.7 : 1, decay: 0.03, at }),
      );
      mode(oc, out, { f: 880, amp: 0.15, decay: 0.03 });
    }),
  hat: () =>
    render(0.12, (oc, out) => {
      burst(oc, out, { filters: [['highpass', 8200]], amp: 0.8, decay: 0.03 });
    }),
  hatOpen: () =>
    render(0.4, (oc, out) => {
      burst(oc, out, { filters: [['highpass', 7600]], amp: 0.7, decay: 0.2 });
    }),
};

const VARIANTS = { drumBass: 3, drumTone: 3, maracas: 4, clap: 3, tap: 2, brush: 2, snap: 2 };
let kitPromise = null;

/** Render every sound once (≈50 ms total). Returns { name: AudioBuffer[] }. */
export function loadKit() {
  if (!OAC) return Promise.reject(new Error('OfflineAudioContext unsupported'));
  if (!kitPromise) {
    kitPromise = (async () => {
      const kit = {};
      for (const [name, recipe] of Object.entries(RECIPES)) {
        const n = VARIANTS[name] || 1;
        kit[name] = [];
        for (let i = 0; i < n; i++) kit[name].push(await recipe());
      }
      return kit;
    })();
    kitPromise.catch(() => {
      kitPromise = null;
    });
  }
  return kitPromise;
}

const rr = {};
/** Next round-robin variant of a sound. */
export function pick(kit, name) {
  const list = kit?.[name];
  if (!list?.length) return null;
  rr[name] = ((rr[name] ?? -1) + 1) % list.length;
  return list[rr[name]];
}
