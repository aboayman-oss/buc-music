// Game · Orbiting spheres: a multiple-object-tracking task (after Pylyshyn & Storm, 1988).
// Targets glow, then every sphere drifts on smoothly curving, orbiting paths that weave
// past one another. When they stop, the player taps the spheres they were tracking.
import { initSeg } from '../core/seg.js';
import { motion, clamp, easeOutCubic } from '../core/motion.js';

const CHECK =
  '<svg class="check-draw" viewBox="0 0 52 52" aria-hidden="true"><circle cx="26" cy="26" r="23"/><path d="M15 27l7 7 15-15"/></svg>';

// Older adults track fewer objects, especially faster or for longer (Sekuler et al., 2008),
// so Gentle mode is slower, shorter and has fewer spheres.
const LEVELS = {
  gentle: { n: 6, targets: 2, maxTargets: 3, speed: 0.2, track: 6000 },
  standard: { n: 8, targets: 3, maxTargets: 4, speed: 0.3, track: 8000 },
};
const CUE_MS = 2200;
const TAU = Math.PI * 2;
const angDiff = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const rand = (a, b) => a + Math.random() * (b - a);

/** One physics step for the swarm (field radius 1). Exported for testing. */
export function stepSwarm(spheres, dt, v, dir, rs) {
  const bound = 1 - rs - 0.03;
  const minD = rs * 2.3;
  for (const s of spheres) {
    // Smoothly varying turn rate → curved arcs.
    s.turnT -= dt;
    if (s.turnT <= 0) {
      s.turnTo = rand(-1.5, 1.5);
      s.turnT = rand(0.7, 1.7);
    }
    s.turn += (s.turnTo - s.turn) * Math.min(1, dt * 2.2);
    const r = Math.hypot(s.x, s.y);
    const ang = Math.atan2(s.y, s.x);
    // Gentle pull onto an orbit around the centre.
    let steer = angDiff(ang + (dir * Math.PI) / 2, s.h) * 0.55;
    // Turn inward smoothly near the rim.
    const edge = bound - 0.16;
    if (r > edge) steer += angDiff(ang + Math.PI, s.h) * ((r - edge) / 0.16) * 3.2;
    // Drift outward when crowding the centre.
    if (r < 0.18) steer += angDiff(ang, s.h) * 0.8;
    s.h += (s.turn + steer) * dt;
  }
  // Keep spheres apart so they weave past each other instead of overlapping.
  for (let i = 0; i < spheres.length; i++) {
    for (let j = i + 1; j < spheres.length; j++) {
      const a = spheres[i];
      const b = spheres[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy) || 1e-6;
      if (d < minD * 1.35) {
        const away = Math.atan2(dy, dx);
        const k = ((minD * 1.35 - d) / (minD * 1.35)) * 4 * dt;
        a.h += angDiff(away + Math.PI, a.h) * k;
        b.h += angDiff(away, b.h) * k;
      }
      if (d < minD) {
        const push = (minD - d) / 2;
        const ux = dx / d;
        const uy = dy / d;
        a.x -= ux * push;
        a.y -= uy * push;
        b.x += ux * push;
        b.y += uy * push;
      }
    }
  }
  for (const s of spheres) {
    s.x += Math.cos(s.h) * v * dt;
    s.y += Math.sin(s.h) * v * dt;
    const r = Math.hypot(s.x, s.y);
    if (r > bound) {
      s.x *= bound / r;
      s.y *= bound / r;
      s.h = Math.atan2(s.y, s.x) + (dir * Math.PI) / 2; // slide along the rim
    }
  }
}

export function initOrbit(root) {
  if (!root) return;
  const $ = (s) => root.querySelector(s);
  const arena = $('[data-orbit-arena]');
  const field = $('[data-orbit-field]');
  const startBtn = $('[data-orbit-start]');
  const startLabel = $('[data-orbit-start-label]');
  const status = $('[data-orbit-status]');
  const timer = $('[data-orbit-timer] circle');
  const setTimer = (p) => timer.setAttribute('stroke-dashoffset', (100 - p * 100).toFixed(2));
  const result = $('[data-orbit-result]');

  let level = 'gentle';
  let targets = LEVELS.gentle.targets;
  let spheres = [];
  let phase = 'idle'; // idle | cue | track | respond | reveal
  let raf = 0;
  let size = 0; // arena diameter in px
  let rs = 0.14; // sphere radius in field units (field radius = 1)
  let picks = new Set();
  let cueTimer = 0;
  let checkTimer = 0;

  initSeg($('[data-seg="orbit-level"]'), {
    onChange: (v) => {
      level = v;
      targets = LEVELS[v].targets;
      reset();
    },
  });

  function measure() {
    size = arena.clientWidth;
    const d = clamp(size * 0.14, 48, 62);
    arena.style.setProperty('--d', `${d}px`);
    rs = d / 2 / (size / 2);
    place();
  }

  function place() {
    const R = size / 2;
    for (const s of spheres) s.el.style.transform = `translate3d(${(R + s.x * R).toFixed(1)}px, ${(R + s.y * R).toFixed(1)}px, 0)`;
  }

  function build() {
    const { n } = LEVELS[level];
    field.innerHTML = '';
    spheres = Array.from({ length: n }, (_, i) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'sphere';
      el.setAttribute('aria-label', `Sphere ${i + 1}`);
      el.disabled = true;
      const a = (i / n) * TAU - Math.PI / 2;
      const r = n > 6 && i % 2 ? 0.36 : 0.62;
      const s = { i, el, x: Math.cos(a) * r, y: Math.sin(a) * r, h: a + Math.PI / 2, turn: 0, turnTo: 0, turnT: 0, target: false };
      el.addEventListener('click', () => pick(s));
      field.appendChild(el);
      return s;
    });
    place();
  }

  function reset() {
    cancelAnimationFrame(raf);
    clearTimeout(cueTimer);
    clearTimeout(checkTimer);
    phase = 'idle';
    root.dataset.phase = phase;
    picks = new Set();
    result.hidden = true;
    build();
    measure();
    startBtn.hidden = false;
    startLabel.textContent = 'Start';
    setTimer(0);
    status.textContent = `${targets} of ${LEVELS[level].n} spheres will glow gold. Keep track of them while they move.`;
  }

  function start() {
    reset();
    startBtn.hidden = true;
    const ids = [...spheres.keys()].sort(() => Math.random() - 0.5).slice(0, targets);
    ids.forEach((i) => {
      spheres[i].target = true;
      spheres[i].el.classList.add('is-target');
    });
    phase = 'cue';
    root.dataset.phase = phase;
    status.textContent = `Remember these ${targets}.`;
    cueTimer = setTimeout(track, CUE_MS);
  }

  // ---- Motion ---------------------------------------------------------------
  function track() {
    spheres.forEach((s) => {
      s.el.classList.remove('is-target');
      s.turnTo = rand(-1.4, 1.4);
      s.turnT = rand(0.6, 1.6);
    });
    phase = 'track';
    root.dataset.phase = phase;
    status.textContent = 'Keep your eyes on them…';
    const cfg = LEVELS[level];
    const speed = cfg.speed * (motion.reduced ? 0.7 : 1);
    const total = cfg.track / 1000;
    const dir = Math.random() < 0.5 ? 1 : -1; // the swarm's orbit direction
    let t = 0;
    let last = performance.now();

    const step = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      t += dt;
      // Ease in and glide to a stop so nothing jumps.
      const env = Math.min(easeOutCubic(clamp(t / 0.7, 0, 1)), easeOutCubic(clamp((total - t) / 0.8, 0, 1)));
      stepSwarm(spheres, dt, speed * env, dir, rs);
      place();
      setTimer(clamp(t / total, 0, 1));
      if (t < total) raf = requestAnimationFrame(step);
      else respond();
    };
    raf = requestAnimationFrame(step);
  }

  // ---- Response ------------------------------------------------------------
  function respond() {
    phase = 'respond';
    root.dataset.phase = phase;
    picks = new Set();
    spheres.forEach((s) => (s.el.disabled = false));
    status.textContent = `Tap the ${targets} spheres you tracked. 0 of ${targets} chosen.`;
    spheres[0].el.focus({ preventScroll: true });
  }

  function pick(s) {
    if (phase !== 'respond') return;
    if (picks.has(s)) {
      picks.delete(s);
      s.el.classList.remove('is-picked');
      s.el.setAttribute('aria-pressed', 'false');
    } else {
      picks.add(s);
      s.el.classList.add('is-picked');
      s.el.setAttribute('aria-pressed', 'true');
    }
    status.textContent = `Tap the ${targets} spheres you tracked. ${picks.size} of ${targets} chosen.`;
    clearTimeout(checkTimer);
    if (picks.size === targets) checkTimer = setTimeout(reveal, 320);
  }

  function reveal() {
    phase = 'reveal';
    root.dataset.phase = phase;
    let hits = 0;
    spheres.forEach((s) => {
      s.el.disabled = true;
      s.el.removeAttribute('aria-pressed');
      const picked = picks.has(s);
      if (s.target && picked) {
        hits++;
        s.el.classList.add('is-hit');
      } else if (s.target) s.el.classList.add('is-missed');
      else if (picked) s.el.classList.add('is-wrong');
    });
    const cfg = LEVELS[level];
    const perfect = hits === targets;
    const canAdd = perfect && targets < cfg.maxTargets;
    status.textContent = perfect ? 'All tracked.' : 'Dashed rings show the spheres you were tracking.';
    result.innerHTML = `
      ${perfect ? CHECK : ''}
      <div class="result__body">
        <p class="result__big">${hits} of ${targets} <span>spheres tracked</span></p>
        <p>${
          perfect
            ? 'You held every target in mind while they moved.'
            : hits
              ? 'Spheres that pass close together are easy to swap. That is the hard part for everyone.'
              : 'Tracking moving objects is harder than it looks. Try following them with your eyes only.'
        }</p>
        <p class="result__why">Following several moving objects at once draws on sustained attention and working memory, the skills behind the case’s poor attention &amp; executive dysfunction. This is a research task<a class="cite" href="#ref-pylyshyn">[12]</a> used here to show the skill, not a treatment.</p>
        <div class="result__actions">
          <button class="btn btn--primary btn--sm" type="button" data-again><svg class="ico" aria-hidden="true"><use href="#i-replay"/></svg> Again</button>
          ${canAdd ? `<button class="btn btn--ghost btn--sm" type="button" data-more>Track ${targets + 1} <svg class="ico" aria-hidden="true"><use href="#i-arrow"/></svg></button>` : ''}
        </div>
      </div>`;
    result.hidden = false;
    result.classList.toggle('is-good', perfect);
    result.querySelector('[data-again]').addEventListener('click', start);
    result.querySelector('[data-more]')?.addEventListener('click', () => {
      targets++;
      start();
    });
  }

  startBtn.addEventListener('click', start);
  if ('ResizeObserver' in window) new ResizeObserver(measure).observe(arena);
  else window.addEventListener('resize', measure);
  reset();
}
