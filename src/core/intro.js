// First-open intro. Plays once per visitor (never for deep links or reduced motion):
//   a calm pulse line -> a stroke breaks it -> music notes heal it into a sound wave ->
//   the wave draws the brain -> the title rises and glides into the real hero.
// The title, hero copy, top bar and staff lines are the page's own elements, so the
// last frame of the intro *is* the page: nothing is swapped or faded over at the end.
// The only way out early is the Skip button (or Esc): stray taps and swipes do nothing.
import { LATERAL } from '../science/brain-art.js';

const KEY = 'buc-intro-v1';
const html = document.documentElement;
const EASE_OUT = 'cubic-bezier(0.16, 1, 0.3, 1)';
const EASE_INOUT = 'cubic-bezier(0.65, 0, 0.35, 1)';

const clamp01 = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => t * t * (3 - 2 * t);
const outCubic = (t) => 1 - (1 - t) ** 3;
const outQuart = (t) => 1 - (1 - t) ** 4;
const inOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const inOutSine = (t) => (1 - Math.cos(Math.PI * t)) / 2;
const inSine = (t) => 1 - Math.cos((t * Math.PI) / 2);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const frames = (n = 1) =>
  new Promise((r) => {
    const f = () => (--n <= 0 ? r() : requestAnimationFrame(f));
    requestAnimationFrame(f);
  });

// Scene clock (ms). Every beat overlaps the next, so the story never stops and restarts.
const T = {
  pulse: 0, pulseDur: 1100,
  brk: 1100,
  cap1In: 1200, cap1Out: 2420,
  notes: 1480, noteDur: 920, noteGap: 140,
  heal: 2400, healDur: 1000,
  cap2In: 2700, cap2Out: 4000,
  retract: 3400, retractDur: 480,
  draw: 3850, drawDur: 1050,
  fill: 4600,
  recede: 5450,
  title: 5700,
  land: 6750,
};
const LAND = 980; // title glide into the hero
// Development only: ?intro&introSpeed=0.25 plays the whole thing in slow motion for review.
const SPEED = (import.meta.env.DEV && Number(new URLSearchParams(location.search).get('introSpeed'))) || 1;
let frozen = false; // dev review: scene held at one frame
const later = (fn, ms) => setTimeout(() => !frozen && fn(), ms / SPEED);

/* ---------------- scene clock ---------------- */
function makeTimeline(render) {
  const tracks = [];
  let t = 0;
  let last = 0;
  let raf = 0;
  let live = false;
  const tick = (now) => {
    // Capped step: a dropped frame (or a hidden tab) slows the story, never skips it.
    t += Math.min(now - last, 34) * SPEED;
    last = now;
    for (const k of tracks) {
      if (k.done || t < k.at) continue;
      const p = k.dur > 0 ? clamp01((t - k.at) / k.dur) : 1;
      k.fn(p);
      if (p >= 1) k.done = true;
    }
    render(t);
    if (live) raf = requestAnimationFrame(tick);
  };
  return {
    add(at, dur, fn) {
      tracks.push({ at, dur, fn, done: false });
      return this;
    },
    play() {
      live = true;
      last = performance.now();
      raf = requestAnimationFrame(tick);
    },
    stop() {
      live = false;
      cancelAnimationFrame(raf);
    },
    // Development review: step the clock forward to `target` ms and hold that frame.
    seek(target) {
      this.stop();
      while (t < target) {
        t = Math.min(target, t + 16);
        for (const k of tracks) {
          if (k.done || t < k.at) continue;
          const p = k.dur > 0 ? clamp01((t - k.at) / k.dur) : 1;
          k.fn(p);
          if (p >= 1) k.done = true;
        }
      }
      render(t);
    },
    get time() {
      return t;
    },
  };
}

/* ---------------- geometry helpers ---------------- */
const f1 = (n) => n.toFixed(1);

// A soft ECG trace that ends partway up the R wave of the beat that breaks.
function ecgPath(W, y, u, a, xbTarget) {
  const P = Math.max(118 * u, W * 0.3);
  const first = xbTarget - 39 * u;
  const starts = [];
  for (let b = first - P; b > -110 * u; b -= P) starts.unshift(b);
  const beat = (b, end) => {
    const X = (k) => f1(b + k * u);
    const Y = (k) => f1(y + k * a);
    let s = ` L${X(0)} ${f1(y)} Q${X(10)} ${Y(-7)} ${X(20)} ${f1(y)} L${X(30)} ${f1(y)} L${X(34)} ${Y(5)}`;
    if (end) return s + ` L${X(39)} ${Y(-25)}`;
    return s + ` L${X(41)} ${Y(-32)} L${X(48)} ${Y(12)} L${X(53)} ${f1(y)} L${X(66)} ${f1(y)} Q${X(82)} ${Y(-11)} ${X(98)} ${f1(y)}`;
  };
  let d = `M${f1(Math.min(-24, (starts[0] ?? first) - 12))} ${f1(y)}`;
  starts.forEach((b) => (d += beat(b, false)));
  d += beat(first, true);
  return { d, x: first + 39 * u, y: y - 25 * a };
}

// Visible stretches of a closed path as one dash pattern (null = the whole path).
function dashFor(segs, L) {
  const parts = [];
  for (const [a0, b0] of segs) {
    const len = b0 - a0;
    if (len <= 0) continue;
    if (len >= L) return null;
    const a = ((a0 % L) + L) % L;
    const b = a + len;
    if (b > L) parts.push([a, L], [0, b - L]);
    else parts.push([a, b]);
  }
  parts.sort((p, q) => p[0] - q[0]);
  const m = [];
  for (const p of parts) {
    const top = m[m.length - 1];
    if (top && p[0] <= top[1]) top[1] = Math.max(top[1], p[1]);
    else m.push([p[0], p[1]]);
  }
  if (m.length === 1 && m[0][0] < 0.5 && m[0][1] > L - 0.5) return null;
  const out = [0];
  let pos = 0;
  for (const [a, b] of m) {
    out.push(a - pos, b - a);
    pos = b;
  }
  out.push(L * 2 - pos + 1);
  return out.map((n) => n.toFixed(2)).join(' ');
}

const NOTE = {
  eighth:
    '<ellipse rx="6.3" ry="4.6" transform="rotate(-24)"/><path d="M4.6-1.2V-28h1.9v26.8z"/>' +
    '<path d="M6.5-28c.5 4.4 3.5 6.4 6 9 2.4 2.5 2.8 6.2 1.1 9.6.6-3.3-.6-5.8-2.8-7.6-1.5-1.3-3.2-2.1-4.3-3.2z"/>',
  pair:
    '<ellipse rx="6.3" ry="4.6" transform="rotate(-24)"/><ellipse cx="15" cy="-3.4" rx="6.3" ry="4.6" transform="rotate(-24 15 -3.4)"/>' +
    '<path d="M4.6-1.2V-27h1.9v25.8zM19.6-4.6V-30.4h1.9v25.8zM4.6-28.2 21.5-31.6v5L4.6-23.2z"/>',
};

/* ---------------- the scene ---------------- */
function buildScene(scene, W, H) {
  const mobile = W < 640;
  const u = Math.max(1, Math.min(1.5, W / 420));
  const y0 = Math.round(H * (mobile ? 0.43 : 0.45));
  const ecg = ecgPath(W, y0, u, mobile ? 1.1 : 1.35, W * (mobile ? 0.63 : 0.58));
  const B = { x: ecg.x, y: ecg.y };
  const tip = (cls, grad, r) => `<circle class="i-tip ${cls}" r="${r}" fill="url(#${grad})"/>`;
  const noteScale = mobile ? 1 : 1.3;

  scene.innerHTML = `
    <div class="intro__glow intro__glow--deep"></div>
    <div class="intro__glow intro__glow--red"></div>
    <div class="intro__glow intro__glow--gold"></div>
    <svg class="intro__svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="iWaveG" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${W}" y2="0">
          <stop offset="0" stop-color="#E8C27A"/><stop offset=".48" stop-color="#F3D9A4"/><stop offset="1" stop-color="#8CF3F8"/>
        </linearGradient>
        <radialGradient id="iTipC"><stop offset="0" stop-color="#F4FFFF"/><stop offset=".2" stop-color="#C6FBFD" stop-opacity=".9"/><stop offset=".45" stop-color="#8CF3F8" stop-opacity=".32"/><stop offset="1" stop-color="#8CF3F8" stop-opacity="0"/></radialGradient>
        <radialGradient id="iTipG"><stop offset="0" stop-color="#FFF8EA"/><stop offset=".2" stop-color="#F3D9A4" stop-opacity=".9"/><stop offset=".45" stop-color="#E8C27A" stop-opacity=".32"/><stop offset="1" stop-color="#E8C27A" stop-opacity="0"/></radialGradient>
        <radialGradient id="iTipR"><stop offset="0" stop-color="#FFF1EE"/><stop offset=".2" stop-color="#FFB4A8" stop-opacity=".95"/><stop offset=".45" stop-color="#FF8A7A" stop-opacity=".35"/><stop offset="1" stop-color="#FF8A7A" stop-opacity="0"/></radialGradient>
        <radialGradient id="iNoteG"><stop offset="0" stop-color="#F3D9A4" stop-opacity=".42"/><stop offset="1" stop-color="#F3D9A4" stop-opacity="0"/></radialGradient>
        <radialGradient id="iHemi" cx=".44" cy=".4" r=".74"><stop offset="0" stop-color="#1d567d"/><stop offset=".6" stop-color="#123c5d"/><stop offset="1" stop-color="#0c2b47"/></radialGradient>
      </defs>
      <g class="i-ecg">
        <path class="i-ecg-dim" d="${ecg.d}"/>
        <path class="i-ecg-glow" d="${ecg.d}"/>
        <path class="i-ecg-hot" d="${ecg.d}"/>
      </g>
      <circle class="i-ring" cx="${f1(B.x)}" cy="${f1(B.y)}" r="8"/>
      <g class="i-wave"><path class="i-wave-glow"/><path class="i-wave-line"/></g>
      <g class="i-brain-wrap"><g class="i-brain">
        <g class="i-stem">${LATERAL.stem.map((d, i) => `<path d="${d}"${i === 2 ? ' class="i-fill-only"' : ''}/>`).join('')}</g>
        <path class="i-cortex" d="${LATERAL.outline}"/>
        <path class="i-reg i-reg--aud" d="${LATERAL.regions.auditory}"/>
        <path class="i-reg i-reg--wer" d="${LATERAL.regions.wernicke}"/>
        <path class="i-reg i-reg--broca" d="${LATERAL.regions.broca}"/>
        <path class="i-gyri" d="${LATERAL.gyri}"/>
        <path class="i-sulci" d="${LATERAL.sulci}"/>
        <path class="i-outline" d="${LATERAL.outline}"/>
      </g></g>
      <g class="i-notes">
        ${['eighth', 'pair', 'eighth'].map((k) => `<g class="i-note"><circle r="19" fill="url(#iNoteG)"/>${NOTE[k]}</g>`).join('')}
      </g>
      <g class="i-tips">
        ${tip('i-tip--ecg', 'iTipC', 15)}${tip('i-tip--brk', 'iTipR', 22)}
        ${tip('i-tip--wl', 'iTipG', 15)}${tip('i-tip--wr', 'iTipC', 15)}
        ${tip('i-tip--o', 'iTipC', 13)}${tip('i-tip--o', 'iTipC', 13)}${tip('i-tip--o', 'iTipC', 13)}${tip('i-tip--o', 'iTipC', 13)}
      </g>
    </svg>
    <p class="intro__cap">A stroke breaks the brain’s rhythm.</p>
    <p class="intro__cap">Music can help it find a new rhythm.</p>`;

  const $ = (s) => scene.querySelector(s);
  const $$ = (s) => [...scene.querySelectorAll(s)];
  const el = {
    deep: $('.intro__glow--deep'),
    red: $('.intro__glow--red'),
    gold: $('.intro__glow--gold'),
    ecg: $$('.i-ecg path'),
    ecgDim: $('.i-ecg-dim'),
    ecgGlow: $('.i-ecg-glow'),
    ecgHot: $('.i-ecg-hot'),
    ring: $('.i-ring'),
    wave: $('.i-wave'),
    waveGlow: $('.i-wave-glow'),
    waveLine: $('.i-wave-line'),
    brainWrap: $('.i-brain-wrap'),
    brain: $('.i-brain'),
    stem: $('.i-stem'),
    cortex: $('.i-cortex'),
    regs: $$('.i-reg'),
    gyri: $('.i-gyri'),
    sulci: $('.i-sulci'),
    outline: $('.i-outline'),
    notes: $$('.i-note'),
    tipEcg: $('.i-tip--ecg'),
    tipBrk: $('.i-tip--brk'),
    tipWL: $('.i-tip--wl'),
    tipWR: $('.i-tip--wr'),
    tipsO: $$('.i-tip--o'),
    caps: $$('.intro__cap'),
  };

  // Brain: sized to the screen, centred, with its frontal and occipital poles on the
  // line the sound wave travels along, so the wave can pour straight into the outline.
  const bb = el.brain.getBBox();
  const bwTarget = mobile ? W * 0.82 : Math.min(W * 0.42, 540);
  const s = Math.min(bwTarget / bb.width, (H * (mobile ? 0.34 : 0.42)) / bb.height);
  const L = el.outline.getTotalLength();
  const extreme = (sign) => {
    let best = null;
    const probe = (len) => {
      const p = el.outline.getPointAtLength(((len % L) + L) % L);
      if (!best || sign * p.x > sign * best.x) best = { x: p.x, y: p.y, len: ((len % L) + L) % L };
    };
    const N = 96;
    for (let i = 0; i < N; i++) probe((L * i) / N);
    const c = best.len;
    for (let i = -12; i <= 12; i++) probe(c + (L / N) * (i / 12));
    return best;
  };
  const pL = extreme(-1);
  const pR = extreme(1);
  const tx = W / 2 - (bb.x + bb.width / 2) * s;
  const ty = y0 - ((pL.y + pR.y) / 2) * s;
  el.brain.setAttribute('transform', `translate(${f1(tx)} ${f1(ty)}) scale(${s.toFixed(4)})`);
  el.outline.setAttribute('stroke-width', (2.2 / s).toFixed(2));
  el.gyri.setAttribute('stroke-width', (1.15 / s).toFixed(2));
  el.regs.forEach((r) => r.setAttribute('stroke-width', (1.4 / s).toFixed(2)));
  el.stem.setAttribute('stroke-width', (1.1 / s).toFixed(2));
  const toScreen = (p) => ({ x: tx + p.x * s, y: ty + p.y * s });
  const poleL = toScreen(pL);
  const poleR = toScreen(pR);
  const bc = { x: W / 2, y: ty + (bb.y + bb.height / 2) * s };
  const arc = Math.abs(pR.len - pL.len);

  // Glows sit behind the line art; sizes follow the screen.
  const place = (g, x, y, size) => {
    g.style.width = g.style.height = `${size}px`;
    g.style.left = `${x - size / 2}px`;
    g.style.top = `${y - size / 2}px`;
  };
  place(el.red, B.x, B.y, mobile ? 260 : 340);
  place(el.gold, B.x, y0 - 6, mobile ? 280 : 380);
  place(el.deep, bc.x, bc.y, bb.width * s * 1.55);

  const capY = Math.min(H - 150, ty + (bb.y + bb.height) * s + (mobile ? 44 : 56));
  el.caps.forEach((c) => (c.style.top = `${Math.round(capY)}px`));

  // Notes drift in from three sides and land on the break.
  const ns = [
    { from: [W * 0.94, y0 - H * 0.21], ctrl: [W * 0.98, y0 - H * 0.04] },
    { from: [W * 0.16, y0 - H * 0.18], ctrl: [W * 0.34, y0 - H * 0.26] },
    { from: [W * 0.86, y0 + H * 0.17], ctrl: [W * 0.52, y0 + H * 0.16] },
  ].map((n, i) => ({ ...n, to: [B.x + [6, -8, 2][i], B.y + [-4, 2, 8][i]], scale: noteScale, spin: [10, -12, 8][i] }));

  return {
    W, H, mobile, u, y0, B, s, L, sL: pL.len, sR: pR.len, poleL, poleR,
    dMax: Math.max(arc, L - arc) / 2 + 2,
    lambda: mobile ? 62 : 88,
    amp: mobile ? 19 : 28,
    notes: ns,
    el,
  };
}

function runScene(sc, hooks) {
  const { el, W, B, y0, poleL, poleR, L, sL, sR } = sc;
  const K = (2 * Math.PI) / sc.lambda;
  const wv = { a: 0, xa: B.x, xz: B.x, amp: 0, tilt: 0, tips: 0 };
  const ol = { grow: 0, tips: 0, solid: false };
  let tipEcgOn = 0;

  const op = (e, v) => (e.style.opacity = v.toFixed(3));
  const at = (c, x, y, o, k = 1) => {
    c.setAttribute('cx', f1(x));
    c.setAttribute('cy', f1(y));
    c.style.opacity = o.toFixed(3);
    if (k !== 1) c.setAttribute('transform', `translate(${f1(x)} ${f1(y)}) scale(${k.toFixed(3)}) translate(${f1(-x)} ${f1(-y)})`);
  };
  const glow = (g, o, k) => {
    g.style.opacity = o.toFixed(3);
    g.style.transform = `scale(${k.toFixed(3)})`;
  };
  const poleY = (x) => poleL.y + ((poleR.y - poleL.y) * (x - poleL.x)) / (poleR.x - poleL.x);
  const base = (x) => (wv.tilt ? lerp(y0, poleY(x), wv.tilt) : y0);
  const waveD = (phase) => {
    const span = wv.xz - wv.xa;
    if (span < 2) return '';
    const taper = Math.min(46, span / 2);
    let d = '';
    for (let x = wv.xa; ; x += 4) {
      const xx = x > wv.xz ? wv.xz : x;
      const e = Math.min((xx - wv.xa) / taper, (wv.xz - xx) / taper);
      const env = e >= 1 ? 1 : smooth(clamp01(e));
      const prof =
        (0.34 + 0.66 * (0.5 + 0.5 * Math.sin(xx * 0.0125 + 0.8 - phase * 0.16))) *
        (0.64 + 0.36 * Math.sin(xx * 0.033 - phase * 0.45));
      const y = base(xx) + wv.amp * env * prof * Math.sin(xx * K - phase);
      d += `${d ? 'L' : 'M'}${f1(xx)} ${f1(y)}`;
      if (xx >= wv.xz) break;
    }
    return d;
  };

  const render = (t) => {
    // Sound wave: rebuilt every frame so it keeps flowing while it grows and retracts.
    if (wv.a > 0.002) {
      const d = waveD(t * 0.0046);
      el.waveLine.setAttribute('d', d);
      el.waveGlow.setAttribute('d', d);
      op(el.wave, wv.a);
      const tv = wv.a * wv.tips;
      at(el.tipWL, wv.xa, base(wv.xa), wv.xa > -10 ? tv : 0);
      at(el.tipWR, wv.xz, base(wv.xz), wv.xz < W + 10 ? tv : 0);
    } else if (el.wave.style.opacity !== '0') {
      op(el.wave, 0);
      op(el.tipWL, 0);
      op(el.tipWR, 0);
    }
    // Outline: drawn outward from both poles by four bright pen tips.
    if (ol.grow > 0 && !ol.solid) {
      const g = ol.grow;
      const dash = dashFor([[sL - g, sL + g], [sR - g, sR + g]], L);
      el.outline.style.strokeDasharray = dash ?? 'none';
      if (!dash) ol.solid = true;
      [sL - g, sL + g, sR - g, sR + g].forEach((len, i) => {
        const p = el.outline.getPointAtLength(((len % L) + L) % L);
        at(el.tipsO[i], brainX(p.x), brainY(p.y), ol.tips);
      });
    } else if (ol.solid && ol.tips <= 0.001) {
      el.tipsO.forEach((c) => op(c, 0));
    }
  };
  // Brain-local -> screen (the brain group is translate + uniform scale).
  const m = el.brain.transform.baseVal.consolidate().matrix;
  const brainX = (x) => m.e + x * m.a;
  const brainY = (y) => m.f + y * m.d;

  const tl = makeTimeline(render);

  /* 1 · a calm pulse, then the stroke */
  const eLen = el.ecgHot.getTotalLength();
  el.ecg.forEach((p) => {
    p.style.strokeDasharray = `${eLen.toFixed(1)} ${(eLen + 60).toFixed(1)}`;
    p.style.strokeDashoffset = eLen.toFixed(1);
  });
  tl.add(T.pulse, T.pulseDur, (p) => {
    const k = lerp(p, inOutSine(p), 0.55);
    const len = eLen * k;
    el.ecg.forEach((e) => (e.style.strokeDashoffset = (eLen - len).toFixed(1)));
    const pt = el.ecgHot.getPointAtLength(len);
    tipEcgOn = Math.min(1, p * 5);
    at(el.tipEcg, pt.x, pt.y, tipEcgOn);
  });
  tl.add(T.brk, 260, (p) => op(el.tipEcg, 1 - p));
  tl.add(T.brk, 700, (p) => at(el.tipBrk, B.x, B.y, p < 0.15 ? p / 0.15 : 1 - outCubic((p - 0.15) / 0.85), lerp(0.7, 1.5, outCubic(p))));
  tl.add(T.brk, 950, (p) => glow(el.red, p < 0.16 ? outCubic(p / 0.16) : lerp(1, 0.55, inOutSine((p - 0.16) / 0.84)), lerp(0.35, 1.08, outQuart(p))));
  tl.add(T.brk, 820, (p) => {
    el.ring.setAttribute('r', f1(lerp(8, 70 * sc.u, outCubic(p))));
    op(el.ring, (1 - p) * 0.9);
  });
  tl.add(T.brk + 60, 720, (p) => {
    op(el.ecgHot, 1 - inOutSine(p));
    op(el.ecgGlow, 0.16 * (1 - p));
    op(el.ecgDim, lerp(0.55, 0.42, p));
  });

  /* captions */
  const capIn = (c) => (p) => {
    const k = outCubic(p);
    c.style.opacity = k.toFixed(3);
    c.style.transform = `translate3d(0, ${f1(10 * (1 - k))}px, 0)`;
  };
  const capOut = (c) => (p) => {
    const k = inOutSine(p);
    c.style.opacity = (1 - k).toFixed(3);
    c.style.transform = `translate3d(0, ${f1(-8 * k)}px, 0)`;
  };
  tl.add(T.cap1In, 650, capIn(el.caps[0])).add(T.cap1Out, 420, capOut(el.caps[0]));
  tl.add(T.cap2In, 650, capIn(el.caps[1])).add(T.cap2Out, 420, capOut(el.caps[1]));

  /* 2 · music: notes drift in and land on the break */
  sc.notes.forEach((n, i) => {
    const g = el.notes[i];
    tl.add(T.notes + i * T.noteGap, T.noteDur, (p) => {
      const k = inOutCubic(p);
      const q = 1 - k;
      const x = q * q * n.from[0] + 2 * q * k * n.ctrl[0] + k * k * n.to[0];
      const y = q * q * n.from[1] + 2 * q * k * n.ctrl[1] + k * k * n.to[1] + Math.sin(p * Math.PI) * -6;
      const fadeIn = smooth(clamp01(p / 0.3));
      const land = smooth(clamp01((p - 0.8) / 0.2));
      const sc2 = n.scale * lerp(0.85, 1, fadeIn) * (1 - 0.55 * land);
      g.setAttribute('transform', `translate(${f1(x)} ${f1(y)}) rotate(${f1(Math.sin(p * Math.PI * 2) * n.spin)}) scale(${sc2.toFixed(3)})`);
      g.style.opacity = (fadeIn * (1 - land)).toFixed(3);
    });
  });
  const arrive = T.notes + T.noteDur * 0.82;
  tl.add(arrive - 60, 760, (p) => glow(el.gold, outCubic(p) * 0.95, lerp(0.45, 1.12, outQuart(p))));
  tl.add(arrive, 620, (p) => glow(el.red, lerp(0.55, 0, inOutSine(p)), 1.08));

  /* the heal: a sound wave grows out of the break in both directions */
  const reach = Math.max(B.x + 40, W + 40 - B.x);
  tl.add(T.heal, T.healDur, (p) => {
    const k = outCubic(p);
    wv.a = 1;
    wv.tips = 1;
    wv.amp = sc.amp * lerp(0.15, 1, k);
    wv.xa = Math.max(-40, B.x - reach * k);
    wv.xz = Math.min(W + 40, B.x + reach * k);
  });
  tl.add(T.heal, 650, (p) => op(el.ecgDim, 0.42 * (1 - inOutSine(p))));
  tl.add(T.heal + 380, 900, (p) => glow(el.gold, lerp(0.95, 0.32, inOutSine(p)), lerp(1.12, 1.2, p)));

  /* 3 · the wave pours into the brain: its ends run in to the poles, then trace the outline */
  tl.add(T.retract, T.retractDur, (p) => {
    const k = inSine(p);
    wv.xa = lerp(-40, poleL.x, k);
    wv.xz = lerp(W + 40, poleR.x, k);
    wv.tilt = inOutSine(p);
  });
  tl.add(T.draw, T.drawDur, (p) => {
    ol.grow = sc.dMax * outCubic(p);
    ol.tips = Math.min(1, p * 10) * (1 - smooth(clamp01((p - 0.78) / 0.22)));
  });
  tl.add(T.draw, 140, (p) => (wv.tips = 1 - p));
  tl.add(T.draw + 60, 560, (p) => {
    wv.a = 1 - inOutSine(p);
    wv.amp = sc.amp * (1 - 0.7 * p);
  });
  tl.add(T.draw, 520, (p) => glow(el.gold, lerp(0.32, 0, p), 1.2));
  tl.add(T.draw + 200, 1000, (p) => glow(el.deep, 0.75 * outCubic(p), lerp(0.85, 1, outCubic(p))));
  tl.add(T.fill, 720, (p) => {
    const k = outCubic(p);
    op(el.cortex, k);
    op(el.stem, k);
    op(el.gyri, k);
    op(el.sulci, k * 0.9);
  });
  const lightUp = (e, delay, peak, rest) =>
    tl.add(T.fill + delay, 1100, (p) => op(e, p < 0.28 ? peak * outCubic(p / 0.28) : lerp(peak, rest, inOutSine((p - 0.28) / 0.72))));
  lightUp(el.regs[0], 140, 0.62, 0.36); // auditory: hears the music
  lightUp(el.regs[1], 300, 0.4, 0.22); // Wernicke
  lightUp(el.regs[2], 480, 0.66, 0.4); // Broca: speech, recruited through song

  /* 4 · the brain recedes as the title rises in its place */
  const cx = sc.W / 2;
  const cy = parseFloat(el.deep.style.top) + parseFloat(el.deep.style.height) / 2;
  tl.add(T.recede, 620, (p) => {
    const k = inOutCubic(p);
    const z = lerp(1, 0.9, k);
    el.brainWrap.setAttribute('transform', `translate(${f1(cx)} ${f1(cy)}) scale(${z.toFixed(4)}) translate(${f1(-cx)} ${f1(-cy)})`);
    op(el.brainWrap, 1 - k);
    glow(el.deep, 0.75 * (1 - k), lerp(1, 0.92, k));
  });
  tl.add(T.title, 0, () => hooks.title());
  tl.add(T.land, 0, () => hooks.land());
  tl.add(T.land + 40, 0, () => tl.stop());

  tl.play();
  return tl;
}

/* ---------------- controller ---------------- */
// Loaded on demand (first visit, or "Replay the intro"); returns { first, replay }.
export function createIntro({ waves } = {}) {
  const box = document.querySelector('[data-intro]');
  const hero = document.querySelector('.hero');
  if (!box || !hero) {
    html.classList.remove('has-intro', 'intro-lock');
    return { first() {}, replay() {} };
  }
  const scene = box.querySelector('[data-intro-scene]');
  const loader = box.querySelector('.intro__loader');
  const bar = box.querySelector('[data-intro-progress]');
  const skipBtn = box.querySelector('[data-intro-skip]');
  const skipTime = box.querySelector('[data-intro-time]');
  const curtain = box.querySelector('.intro__curtain');
  const topbar = document.querySelector('.topbar');
  const kicker = hero.querySelector('.kicker');
  const title = hero.querySelector('.hero__title');
  const lines = title ? [...title.children] : [];
  const rest = ['.hero__lede', '.hero__ctas', '.hero__facts'].map((s) => hero.querySelector(s)).filter(Boolean);
  const banner = document.querySelector('.half__banner');
  const heroEls = [kicker, title, ...lines, ...rest].filter(Boolean);
  const touched = [...heroEls, topbar, banner].filter(Boolean);

  let phase = 'idle'; // idle | loading | playing | landing | settling | done
  let run = 0;
  let tl = null;
  let size = { W: 0, H: 0 };
  let hold = 'none';
  const anims = [];
  const track = (a) => {
    a.t0 = tl ? tl.time : 0;
    if (SPEED !== 1) a.playbackRate = SPEED;
    anims.push(a);
    return a;
  };

  /* scroll & gesture lock: only the Skip button (or Esc) can end the intro early */
  const KEYS = new Set([' ', 'Spacebar', 'PageDown', 'PageUp', 'ArrowDown', 'ArrowUp', 'Home', 'End']);
  const block = (e) => {
    if (e.cancelable) e.preventDefault();
  };
  const onKey = (e) => {
    if (e.key === 'Escape') skip();
    else if (e.key === 'Tab') {
      // Keyboard focus stays on Skip until the page is handed over.
      block(e);
      skipBtn?.focus();
    } else if (KEYS.has(e.key) && !e.target.closest?.('button')) block(e);
  };
  const onResize = () => {
    const r = box.getBoundingClientRect();
    if (Math.abs(r.width - size.W) > 2 || Math.abs(r.height - size.H) > 140) skip();
  };
  let locked = false;
  function lock() {
    if (locked) return;
    locked = true;
    html.classList.add('intro-live', 'intro-lock');
    addEventListener('wheel', block, { passive: false });
    addEventListener('touchmove', block, { passive: false });
    addEventListener('keydown', onKey);
    addEventListener('resize', onResize);
  }
  function unlock() {
    if (!locked) return;
    locked = false;
    html.classList.remove('intro-lock');
    removeEventListener('wheel', block);
    removeEventListener('touchmove', block);
    removeEventListener('keydown', onKey);
    removeEventListener('resize', onResize);
    if ('scrollRestoration' in history) history.scrollRestoration = 'auto';
  }

  // Jump, never glide: the page's smooth scrolling must not animate behind the intro.
  function toTop() {
    try {
      scrollTo({ top: 0, left: 0, behavior: 'instant' });
    } catch {
      scrollTo(0, 0);
    }
  }

  function preload() {
    const fonts = document.fonts;
    if (!fonts?.load) return Promise.resolve();
    const specs = ['420 48px "Newsreader Variable"', 'italic 380 48px "Newsreader Variable"', '600 16px "Inter Variable"'];
    let n = 0;
    const step = () => bar?.style.setProperty('--p', (0.15 + (0.85 * ++n) / specs.length).toFixed(3));
    const all = Promise.all(specs.map((s) => fonts.load(s).catch(() => {}).then(step)));
    return Promise.race([all, wait(3800)]);
  }

  function measure() {
    const kr = kicker.getBoundingClientRect();
    const tr = title.getBoundingClientRect();
    const range = document.createRange();
    range.selectNodeContents(title);
    const tt = range.getBoundingClientRect();
    const left = Math.min(kr.left, tt.left);
    const right = Math.max(kr.right, tt.right);
    const top = kr.top;
    const bottom = tr.bottom;
    const cx = (left + right) / 2;
    const cy = (top + bottom) / 2;
    const k = Math.min(size.W < 640 ? 1.04 : 1.06, (size.W - 28) / (right - left), (size.H * 0.86) / (bottom - top));
    return {
      hold: `translate3d(${f1(size.W / 2 - cx)}px, ${f1(size.H * 0.46 - cy)}px, 0) scale(${k.toFixed(4)})`,
      kOrigin: `${f1(cx - kr.left)}px ${f1(cy - kr.top)}px`,
      tOrigin: `${f1(cx - tr.left)}px ${f1(cy - tr.top)}px`,
    };
  }

  const hooks = {
    // The real title + kicker appear centred where the brain was.
    title() {
      if (phase !== 'playing') return;
      performance.mark?.('intro:title');
      const m = measure();
      hold = m.hold;
      kicker.style.transformOrigin = m.kOrigin;
      title.style.transformOrigin = m.tOrigin;
      [kicker, title].forEach((e) => {
        e.style.willChange = 'transform, opacity';
        e.style.transform = hold;
      });
      title.style.opacity = '1';
      track(kicker.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 900, delay: 60, easing: EASE_OUT, fill: 'both' }));
      lines.forEach((ln, i) =>
        track(
          ln.animate(
            [
              { opacity: 0, transform: 'translate3d(0, 0.42em, 0)' },
              { opacity: 1, transform: 'none' },
            ],
            { duration: 950, delay: 100 + i * 140, easing: EASE_OUT, fill: 'both' },
          ),
        ),
      );
    },
    // ...then glide into their place in the hero while the page assembles around them.
    land() {
      if (phase !== 'playing') return;
      phase = 'landing';
      performance.mark?.('intro:land');
      const id = run;
      [kicker, title].forEach((e) =>
        track(e.animate([{ transform: hold }, { transform: 'none' }], { duration: LAND, easing: EASE_INOUT, fill: 'forwards' })),
      );
      if (topbar)
        track(
          topbar.animate([{ transform: 'translate3d(0, calc(-100% - 4px), 0)' }, { transform: 'none' }], {
            duration: 820, delay: 300, easing: EASE_OUT, fill: 'both',
          }),
        );
      rest.forEach((e, i) =>
        track(
          e.animate(
            [
              { opacity: 0, transform: 'translate3d(0, 18px, 0)' },
              { opacity: 1, transform: 'none' },
            ],
            { duration: 820, delay: 520 + i * 110, easing: EASE_OUT, fill: 'both' },
          ),
        ),
      );
      if (banner) track(banner.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 700, delay: 760, easing: EASE_OUT, fill: 'both' }));
      waves?.reveal(1250 / SPEED, 120 / SPEED);
      fade(skipBtn, 0, 280);
      later(() => id === run && unlock(), LAND);
      later(() => id === run && finish(), 520 + 110 * (rest.length - 1) + 820 + 60);
    },
  };

  function fade(e, to, duration) {
    if (!e) return;
    const from = getComputedStyle(e).opacity;
    track(e.animate([{ opacity: from }, { opacity: to }], { duration, easing: EASE_OUT, fill: 'forwards' }));
  }

  // From wherever an element is right now to its resting hero state.
  function settleEl(e, duration) {
    const cs = getComputedStyle(e);
    const o = parseFloat(cs.opacity);
    const tf = cs.transform;
    e.getAnimations().forEach((a) => a.cancel());
    const from = { opacity: o, transform: tf && tf !== 'none' ? tf : o < 0.05 ? 'translate3d(0, 8px, 0)' : 'none' };
    track(e.animate([from, { opacity: 1, transform: 'none' }], { duration, easing: EASE_OUT, fill: 'forwards' }));
  }

  function skip() {
    if (!['loading', 'playing', 'landing'].includes(phase)) return;
    phase = 'settling';
    performance.mark?.('intro:skip');
    const id = ++run;
    tl?.stop();
    const D = 190;
    fade(scene, 0, 160);
    fade(loader, 0, 160);
    fade(skipBtn, 0, 140);
    fade(curtain, 0, 160);
    heroEls.forEach((e) => settleEl(e, D));
    if (topbar) settleEl(topbar, D);
    if (banner) settleEl(banner, D);
    waves?.reveal(D, 0);
    setTimeout(() => id === run && finish(), D + 40);
  }

  function finish() {
    if (phase === 'done') return;
    phase = 'done';
    performance.mark?.('intro:end');
    run++;
    tl?.stop();
    tl = null;
    heroEls.forEach((e) => e.classList.contains('reveal') && e.classList.add('is-in'));
    // Freeze transitions so dropping the intro classes can't replay the scroll reveal.
    touched.forEach((e) => (e.style.transition = 'none'));
    html.classList.remove('has-intro', 'intro-cover');
    void html.offsetWidth;
    anims.splice(0).forEach((a) => a.cancel());
    touched.forEach((e) => ['opacity', 'transform', 'transform-origin', 'will-change'].forEach((p) => e.style.removeProperty(p)));
    requestAnimationFrame(() => requestAnimationFrame(() => touched.forEach((e) => e.style.removeProperty('transition'))));
    waves?.reveal(500, 0);
    unlock();
    html.classList.remove('intro-live');
    [loader, skipBtn, skipTime, scene, curtain].forEach((e) => e?.getAnimations().forEach((a) => a.cancel()));
    // The overlay is display:none now; drop the scene's DOM once the page is idle.
    const clear = () => phase === 'done' && (scene.textContent = '');
    if ('requestIdleCallback' in window) requestIdleCallback(clear, { timeout: 3000 });
    else setTimeout(clear, 1500);
    try {
      localStorage.setItem(KEY, '1');
    } catch {
      /* storage blocked: it will simply play again next time */
    }
  }

  let built = null;
  function build() {
    try {
      built = buildScene(scene, size.W, size.H);
    } catch (err) {
      console.error('[intro]', err);
      built = null;
    }
  }

  function start() {
    if (!built) {
      skip();
      return;
    }
    phase = 'playing';
    performance.mark?.('intro:start');
    track(skipBtn.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 600, delay: 450, easing: EASE_OUT, fill: 'both' }));
    if (skipTime)
      track(skipTime.animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: T.land, fill: 'both' }));
    try {
      tl = runScene(built, hooks);
    } catch (err) {
      console.error('[intro]', err);
      skip();
    }
  }

  async function first() {
    if (!html.classList.contains('has-intro') || phase !== 'idle') return;
    phase = 'loading';
    const id = run;
    lock();
    toTop();
    const r = box.getBoundingClientRect();
    size = { W: r.width, H: r.height };
    await preload();
    if (id !== run || phase !== 'loading') return;
    build();
    await frames(2); // let the page settle its layout before frame one
    if (id !== run || phase !== 'loading') return;
    // The loader only shows if loading took a moment; if it did, give it a calm exit.
    const la = loader?.getAnimations()[0];
    const shownFor = la ? (la.currentTime ?? 0) - 280 : -1;
    if (shownFor > 0) {
      if (shownFor < 450) await wait(450 - shownFor);
      if (id !== run || phase !== 'loading') return;
      fade(loader, 0, 420);
      await wait(160);
      if (id !== run || phase !== 'loading') return;
    } else if (loader) {
      la?.cancel();
      loader.style.opacity = '0';
    }
    start();
  }

  async function replay() {
    if (phase !== 'done' && phase !== 'idle') return;
    phase = 'loading';
    const id = ++run;
    html.classList.add('intro-cover');
    if (loader) {
      loader.getAnimations().forEach((a) => a.cancel());
      loader.style.opacity = '0';
    }
    const c = track(curtain.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 360, easing: EASE_INOUT, fill: 'forwards' }));
    await c.finished.catch(() => {});
    if (id !== run) return;
    toTop();
    html.classList.add('has-intro');
    waves?.hide();
    lock();
    const r = box.getBoundingClientRect();
    size = { W: r.width, H: r.height };
    build();
    await frames(2);
    if (id !== run || phase !== 'loading') return;
    fade(curtain, 0, 520);
    start();
  }

  skipBtn?.addEventListener('click', skip);

  if (import.meta.env.DEV) {
    window.__intro = {
      seek(ms) {
        if (!tl) return 'not playing';
        frozen = true;
        tl.seek(ms);
        anims.forEach((a) => {
          a.pause();
          a.currentTime = Math.max(0, ms - a.t0);
        });
        return `held at ${ms} ms`;
      },
    };
  }

  return {
    first: () =>
      first().catch((err) => {
        console.error('[intro]', err);
        finish();
      }),
    replay,
  };
}
