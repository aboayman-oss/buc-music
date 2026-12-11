// Case exercise · Sundowning prevention & pharmacist timing simulator.
// A 24-hour dial with today's Cairo sunset: drag the morning (Active MST + MIT) and
// evening (Receptive PML) sessions, tune the evening volume & tempo, and watch a
// conceptual evening-agitation curve settle or spike. Teaching model, not patient data.
import { sunTimes, localMinutes, fmtMinutes } from '../core/sun.js';
import { motion, clamp, easeOutCubic } from '../core/motion.js';
import { comfortLoad } from './comfort.js';

const CHECK =
  '<svg class="check-draw" viewBox="0 0 52 52" aria-hidden="true"><circle cx="26" cy="26" r="23"/><path d="M15 27l7 7 15-15"/></svg>';
const NS = 'http://www.w3.org/2000/svg';
const MORN_LEN = 30; // poster: Morning • 30 min, 3×/wk
const EVE_LEN = 60; // poster: Evening • 45–60 min daily
const SNAP = 5;
const smooth = (x) => {
  x = clamp(x, 0, 1);
  return x * x * (3 - 2 * x);
};
const mod = (m) => ((m % 1440) + 1440) % 1440;

// ---- Conceptual model ---------------------------------------------------------
/** Early-evening BPSD bump: builds from 90 min before sunset, peaks 1 h after, settles by 4 h after. */
function bump(m, set) {
  const on = set - 90;
  const pk = set + 60;
  const off = set + 240;
  if (m > on && m <= pk) return smooth((m - on) / (pk - on));
  if (m > pk && m < off) return 1 - smooth((m - pk) / (off - pk));
  return 0;
}
const baseline = (m, set) => 0.12 + 0.68 * bump(m, set);

/** Session presence: fades in over 20 min, then a carry-over that decays after it ends. */
function presence(m, s, len, carry) {
  if (m < s) return 0;
  const e = s + len;
  if (m <= e) return smooth((m - s) / 20);
  return Math.exp(-(m - e) / carry);
}

function morningKind(morn, rise, set) {
  const end = morn + MORN_LEN;
  if (morn >= rise - 30 && end <= 12 * 60) return 'morning';
  if (morn >= rise - 30 && end <= set - 180) return 'afternoon';
  return 'late';
}

function evaluate(st) {
  const { set, rise, eve, morn, vol, bpm } = st;
  const load = comfortLoad(vol, bpm);
  const calm = load < 0.4 ? 1 : Math.max(0, 1 - (load - 0.4) / 0.6);
  const audible = clamp(vol / 20, 0, 1);
  const over = Math.max(0, (load - 0.55) / 0.45) * 0.45;
  // Starting once agitation has already built is less effective than prevention.
  const lateness = clamp((baseline(eve, set) - 0.2) / 0.4, 0, 0.8);
  const potency = calm * audible * (1 - lateness);
  const mk = morningKind(morn, rise, set);
  const dayBonus = mk === 'morning' ? 0.88 : 1; // structured daytime activity

  const at = (m) => {
    let a = 0.12 + 0.68 * bump(m, set) * dayBonus;
    a *= 1 - 0.75 * potency * presence(m, eve, EVE_LEN, 150);
    a += over * presence(m, eve, EVE_LEN, 60);
    if (mk === 'late') a += 0.3 * presence(m, morn, MORN_LEN, 90);
    return clamp(a, 0, 1);
  };

  let peak = 0;
  let peakM = set;
  let basePeak = 0;
  for (let m = Math.max(0, set - 180); m <= Math.min(1440, set + 300); m += 5) {
    const a = at(m);
    if (a > peak) {
      peak = a;
      peakM = m;
    }
    basePeak = Math.max(basePeak, baseline(m, set));
  }

  const lead = mod(set - eve + 720) - 720; // minutes before sunset the evening session starts (−: after)
  let status;
  if (load >= 0.7) status = 'over';
  else if (mk === 'late') status = 'active-late';
  else if (lead < 25) status = 'late';
  else if (lead > 120) status = 'early';
  else if (vol < 20) status = 'quiet';
  else if (load >= 0.4) status = 'engage';
  else if (lead < 45 || lead > 75) status = 'close';
  else if (mk !== 'morning') status = 'afternoon';
  else status = 'good';

  return { at, peak, peakM, basePeak, load, status, lead, mk };
}

const STATUS = {
  over: ['bad', '<strong>Overstimulating.</strong> Loud or fast music may heighten agitation in some people with dementia, so the evening climbs instead of settling. Lower the volume or slow the tempo.'],
  'active-late': ['bad', '<strong>Active session too late.</strong> Drumming and singing late in the day raise arousal before the evening. The protocol keeps Active MST + MIT in the morning.'],
  late: ['bad', '<strong>Too late.</strong> By sunset, agitation is already building. Music works best as prevention, started before the early-evening peak.'],
  early: ['warn', '<strong>Too early.</strong> The calming effect fades before the early-evening peak arrives.'],
  quiet: ['warn', '<strong>Too quiet to engage.</strong> The music should be comfortably audible through the headphones.'],
  engage: ['warn', '<strong>Lively for the evening.</strong> Calmer, slower music suits the pre-sunset session.'],
  close: ['warn', '<strong>Close.</strong> The protocol starts 1 hr pre-sunset, ahead of the early-evening peak.'],
  afternoon: ['warn', '<strong>Nearly there.</strong> The protocol schedules the active session in the morning.'],
  good: ['good', '<strong>Stabilized.</strong> Evening PML 1 hr pre-sunset at a calm volume &amp; tempo, with the active session in the morning.'],
};

// ---- UI -----------------------------------------------------------------------
const el = (tag, attrs = {}, parent) => {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  parent?.appendChild(n);
  return n;
};

export function initSundown(root) {
  if (!root) return;
  const $ = (s) => root.querySelector(s);
  const dial = $('[data-sd-dial]');
  const chart = $('[data-sd-chart]');
  const vol = $('[data-sd-vol]');
  const volOut = $('[data-sd-vol-out]');
  const tempo = $('[data-sd-tempo]');
  const tempoOut = $('[data-sd-tempo-out]');
  const statusEl = $('[data-sd-status]');
  const baseOut = $('[data-sd-base]');
  const planOut = $('[data-sd-plan]');
  const baseBar = $('[data-sd-base-bar]');
  const planBar = $('[data-sd-plan-bar]');
  const protoBtn = $('[data-sd-protocol]');
  const result = $('[data-sd-result]');
  const sunNote = $('[data-sd-sun]');

  const { sunrise, sunset } = sunTimes(new Date());
  const rise = localMinutes(sunrise);
  const set = localMinutes(sunset);
  const START = { eve: Math.round((set + 30) / SNAP) * SNAP, morn: 9 * 60 + 30, vol: 76, bpm: 118 };
  const st = { set, rise, ...START };
  let lastStatus = null;
  let tween = 0;

  sunNote.innerHTML = `Today in Cairo: sunrise <strong class="num">${fmtMinutes(rise)}</strong> · sunset <strong class="num">${fmtMinutes(set)}</strong>`;

  // ---- Dial ----
  const C = 160;
  const R = 116;
  const ang = (m) => (mod(m) / 1440) * Math.PI * 2 + Math.PI / 2; // 12:00 at the top
  const pt = (m, r) => [C + r * Math.cos(ang(m)), C + r * Math.sin(ang(m))];
  const arc = (m1, len, r) => {
    const span = clamp(len, 0.5, 1439.5);
    const [x1, y1] = pt(m1, r);
    const [x2, y2] = pt(m1 + span, r);
    return `M${x1.toFixed(2)} ${y1.toFixed(2)}A${r} ${r} 0 ${span > 720 ? 1 : 0} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}`;
  };

  dial.setAttribute('viewBox', '0 0 320 320');
  el('circle', { cx: C, cy: C, r: R, class: 'sd-ring' }, dial);
  el('path', { d: arc(rise, mod(set - rise), R), class: 'sd-day' }, dial);
  el('path', { d: arc(set, mod(rise - set), R), class: 'sd-night' }, dial);
  el('path', { d: arc(set, 150, R - 20), class: 'sd-peak' }, dial);
  el('path', { d: arc(set - 75, 30, R + 20), class: 'sd-ideal' }, dial);
  const ticks = el('g', { class: 'sd-ticks' }, dial);
  for (let h = 0; h < 24; h++) {
    const [x1, y1] = pt(h * 60, R + 14);
    const [x2, y2] = pt(h * 60, R + (h % 6 ? 17 : 22));
    el('line', { x1, y1, x2, y2 }, ticks);
  }
  [
    [0, '00'],
    [360, '06'],
    [720, '12'],
    [1080, '18'],
  ].forEach(([m, t]) => {
    const [x, y] = pt(m, R + 34);
    el('text', { x, y, class: 'sd-hour', 'text-anchor': 'middle', 'dominant-baseline': 'central' }, dial).textContent = t;
  });
  const [sx1, sy1] = pt(set, R - 13);
  const [sx2, sy2] = pt(set, R + 13);
  el('line', { x1: sx1, y1: sy1, x2: sx2, y2: sy2, class: 'sd-sunset' }, dial);

  const mornArc = el('path', { class: 'sd-arc sd-arc--am' }, dial);
  const eveArc = el('path', { class: 'sd-arc sd-arc--pm' }, dial);

  const centre = el('g', { class: 'sd-centre' }, dial);
  const cK = el('text', { x: C, y: C - 30, 'text-anchor': 'middle', class: 'sd-c-k' }, centre);
  cK.textContent = 'Evening PML';
  const cT = el('text', { x: C, y: C + 4, 'text-anchor': 'middle', class: 'sd-c-t' }, centre);
  const cS = el('text', { x: C, y: C + 28, 'text-anchor': 'middle', class: 'sd-c-s' }, centre);
  const cM = el('text', { x: C, y: C + 50, 'text-anchor': 'middle', class: 'sd-c-m' }, centre);

  function handle(kind, icon, label) {
    const g = el('g', { class: `sd-handle sd-handle--${kind}`, tabindex: '0', role: 'slider', 'aria-label': label, 'aria-valuemin': '0', 'aria-valuemax': '1435' }, dial);
    el('circle', { r: 26, class: 'sd-handle__hit' }, g);
    el('circle', { r: 18, class: 'sd-handle__ring' }, g);
    el('use', { href: `#${icon}`, x: -9, y: -9, width: 18, height: 18, class: 'sd-handle__ico' }, g);
    return g;
  }
  const hMorn = handle('am', 'i-sun', 'Morning session start (Active MST + MIT)');
  const hEve = handle('pm', 'i-moon', 'Evening session start (Receptive PML)');

  // ---- Chart ----
  const X0 = 42;
  const X1 = 350;
  const Y0 = 14;
  const Y1 = 150;
  const T0 = 6 * 60;
  const T1 = 24 * 60;
  const xOf = (m) => X0 + ((m - T0) / (T1 - T0)) * (X1 - X0);
  const yOf = (v) => Y1 - v * (Y1 - Y0);
  chart.setAttribute('viewBox', '0 0 360 182');
  const defs = el('defs', {}, chart);
  const grad = el('linearGradient', { id: 'sd-fill', x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
  el('stop', { offset: '0', 'stop-color': '#8CF3F8', 'stop-opacity': '0.28' }, grad);
  el('stop', { offset: '1', 'stop-color': '#8CF3F8', 'stop-opacity': '0' }, grad);
  el('rect', { x: X0, y: Y0, width: X1 - X0, height: yOf(0.6) - Y0, class: 'sd-zone' }, chart);
  el('text', { x: X0 - 6, y: yOf(0.85), class: 'sd-axis', 'text-anchor': 'end', 'dominant-baseline': 'central' }, chart).textContent = 'High';
  el('text', { x: X0 - 6, y: yOf(0.12), class: 'sd-axis', 'text-anchor': 'end', 'dominant-baseline': 'central' }, chart).textContent = 'Calm';
  for (let h = 6; h <= 24; h += 3) {
    el('line', { x1: xOf(h * 60), x2: xOf(h * 60), y1: Y0, y2: Y1, class: 'sd-grid' }, chart);
    el('text', { x: xOf(h * 60), y: Y1 + 19, class: 'sd-axis', 'text-anchor': 'middle' }, chart).textContent = String(h).padStart(2, '0');
  }
  const bandAm = el('rect', { y: Y0, height: Y1 - Y0, class: 'sd-band sd-band--am' }, chart);
  const bandPm = el('rect', { y: Y0, height: Y1 - Y0, class: 'sd-band sd-band--pm' }, chart);
  el('line', { x1: xOf(set), x2: xOf(set), y1: Y0 - 4, y2: Y1, class: 'sd-sunline' }, chart);
  el('text', { x: xOf(set) - 4, y: Y0 + 4, class: 'sd-axis sd-axis--sun', 'text-anchor': 'end', 'dominant-baseline': 'hanging' }, chart).textContent = 'sunset';
  const baseLine = el('path', { class: 'sd-base' }, chart);
  const planArea = el('path', { class: 'sd-area', fill: 'url(#sd-fill)' }, chart);
  const planLine = el('path', { class: 'sd-plan' }, chart);
  const peakDot = el('circle', { r: 4.5, class: 'sd-peakdot' }, chart);

  // Baseline never changes: draw it once.
  {
    let d = '';
    for (let m = T0; m <= T1; m += 5) d += `${m === T0 ? 'M' : 'L'}${xOf(m).toFixed(1)} ${yOf(baseline(m, set)).toFixed(1)}`;
    baseLine.setAttribute('d', d);
  }

  // ---- Render ----
  function render() {
    const ev = evaluate(st);
    // Dial
    mornArc.setAttribute('d', arc(st.morn, MORN_LEN, R));
    eveArc.setAttribute('d', arc(st.eve, EVE_LEN, R));
    const [mx, my] = pt(st.morn, R);
    const [ex, ey] = pt(st.eve, R);
    hMorn.setAttribute('transform', `translate(${mx.toFixed(1)} ${my.toFixed(1)})`);
    hEve.setAttribute('transform', `translate(${ex.toFixed(1)} ${ey.toFixed(1)})`);
    const rel = ev.lead === 0 ? 'at sunset' : ev.lead > 0 ? `${ev.lead} min before sunset` : `${-ev.lead} min after sunset`;
    cT.textContent = `${fmtMinutes(st.eve)}–${fmtMinutes(st.eve + EVE_LEN)}`;
    cS.textContent = rel;
    cM.textContent = `Active MST + MIT ${fmtMinutes(st.morn)}`;
    hEve.setAttribute('aria-valuenow', String(mod(st.eve)));
    hEve.setAttribute('aria-valuetext', `${fmtMinutes(st.eve)}, ${rel}`);
    hMorn.setAttribute('aria-valuenow', String(mod(st.morn)));
    hMorn.setAttribute('aria-valuetext', fmtMinutes(st.morn));

    // Chart
    let d = '';
    for (let m = T0; m <= T1; m += 5) d += `${m === T0 ? 'M' : 'L'}${xOf(m).toFixed(1)} ${yOf(ev.at(m)).toFixed(1)}`;
    planLine.setAttribute('d', d);
    planArea.setAttribute('d', `${d}L${X1} ${Y1}L${X0} ${Y1}Z`);
    peakDot.setAttribute('cx', xOf(ev.peakM).toFixed(1));
    peakDot.setAttribute('cy', yOf(ev.peak).toFixed(1));
    const band = (rect, s, len) => {
      const a = clamp(xOf(s), X0, X1);
      const b = clamp(xOf(s + len), X0, X1);
      rect.setAttribute('x', a.toFixed(1));
      rect.setAttribute('width', Math.max(0, b - a).toFixed(1));
    };
    band(bandAm, st.morn, MORN_LEN);
    band(bandPm, st.eve, EVE_LEN);

    // Readouts
    const base = Math.round(ev.basePeak * 100);
    const plan = Math.round(ev.peak * 100);
    baseOut.textContent = String(base);
    planOut.textContent = String(plan);
    baseBar.style.setProperty('--w', ev.basePeak.toFixed(3));
    planBar.style.setProperty('--w', ev.peak.toFixed(3));
    const [tone, text] = STATUS[ev.status];
    root.dataset.tone = tone;
    if (ev.status !== lastStatus) {
      statusEl.innerHTML = text;
      if (ev.status === 'good') showResult(plan, base);
      else result.hidden = true;
      lastStatus = ev.status;
    } else if (ev.status === 'good') {
      const rp = result.querySelector('[data-sd-r-plan]');
      if (rp) rp.textContent = String(plan);
    }

    // Sliders
    volOut.textContent = `${st.vol}%`;
    tempoOut.textContent = `${st.bpm} BPM`;
    vol.setAttribute('aria-valuetext', `${st.vol}%`);
    tempo.setAttribute('aria-valuetext', `${st.bpm} BPM`);
    vol.style.setProperty('--fill', `${st.vol}%`);
    tempo.style.setProperty('--fill', `${((st.bpm - 56) / (140 - 56)) * 100}%`);
  }

  function showResult(plan, base) {
    result.innerHTML = `
      ${CHECK}
      <div class="result__body">
        <p class="result__big">Protocol matched <span>evening peak <b data-sd-r-plan>${plan}</b> vs ${base} without music</span></p>
        <p><strong>Personalization:</strong> Optimizing timing (1 hr pre-sundowning), volume &amp; tempo to prevent sensory overstimulation.</p>
        <p class="result__why">Individualized music is started before the usual onset of agitation,<a class="cite" href="#ref-gerdner">[7]</a> because sundowning symptoms build in the late afternoon and evening.<a class="cite" href="#ref-sundown">[14]</a> The curve is a teaching model, not patient data.</p>
        <div class="result__actions">
          <button class="btn btn--ghost btn--sm" type="button" data-sd-reset><svg class="ico" aria-hidden="true"><use href="#i-replay"/></svg> Start the challenge again</button>
        </div>
      </div>`;
    result.hidden = false;
    result.querySelector('[data-sd-reset]').addEventListener('click', () => animateTo(START));
  }

  // ---- Interaction ----
  function setFromPointer(kind, e) {
    const r = dial.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * 320 - C;
    const y = ((e.clientY - r.top) / r.height) * 320 - C;
    let a = Math.atan2(y, x) - Math.PI / 2;
    if (a < 0) a += Math.PI * 2;
    const m = Math.round(((a / (Math.PI * 2)) * 1440) / SNAP) * SNAP;
    st[kind] = mod(m);
    render();
  }

  function bindHandle(g, kind) {
    g.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      cancelAnimationFrame(tween);
      g.setPointerCapture?.(e.pointerId);
      g.classList.add('is-drag');
      g.focus({ preventScroll: true });
      const move = (ev) => setFromPointer(kind, ev);
      const up = () => {
        g.classList.remove('is-drag');
        g.removeEventListener('pointermove', move);
        g.removeEventListener('pointerup', up);
        g.removeEventListener('pointercancel', up);
      };
      g.addEventListener('pointermove', move);
      g.addEventListener('pointerup', up);
      g.addEventListener('pointercancel', up);
    });
    g.addEventListener('keydown', (e) => {
      const step = { ArrowRight: SNAP, ArrowUp: SNAP, ArrowLeft: -SNAP, ArrowDown: -SNAP, PageUp: 60, PageDown: -60 }[e.key];
      if (!step) return;
      e.preventDefault();
      cancelAnimationFrame(tween);
      st[kind] = mod(st[kind] + step);
      render();
    });
  }
  bindHandle(hMorn, 'morn');
  bindHandle(hEve, 'eve');

  vol.addEventListener('input', () => {
    cancelAnimationFrame(tween);
    st.vol = Number(vol.value);
    render();
  });
  tempo.addEventListener('input', () => {
    cancelAnimationFrame(tween);
    st.bpm = Number(tempo.value);
    render();
  });

  /** Glide every control to a target plan (used by "Show the protocol"). */
  function animateTo(target) {
    cancelAnimationFrame(tween);
    const from = { eve: st.eve, morn: st.morn, vol: st.vol, bpm: st.bpm };
    // Take the short way round the dial.
    const delta = (a, b) => ((b - a + 720 + 1440) % 1440) - 720;
    const dEve = delta(from.eve, target.eve);
    const dMorn = delta(from.morn, target.morn);
    const apply = (k) => {
      st.eve = mod(Math.round(from.eve + dEve * k));
      st.morn = mod(Math.round(from.morn + dMorn * k));
      st.vol = Math.round(from.vol + (target.vol - from.vol) * k);
      st.bpm = Math.round(from.bpm + (target.bpm - from.bpm) * k);
      vol.value = String(st.vol);
      tempo.value = String(st.bpm);
      render();
    };
    if (motion.reduced) {
      apply(1);
      return;
    }
    const t0 = performance.now();
    const frame = (now) => {
      const k = easeOutCubic(clamp((now - t0) / 900, 0, 1));
      apply(k);
      if (k < 1) tween = requestAnimationFrame(frame);
    };
    tween = requestAnimationFrame(frame);
  }

  protoBtn.addEventListener('click', () => animateTo({ eve: Math.round((set - 60) / SNAP) * SNAP, morn: 9 * 60 + 30, vol: 40, bpm: 66 }));

  vol.value = String(st.vol);
  tempo.value = String(st.bpm);
  render();
}
