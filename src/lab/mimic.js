// Game 3 · Mimic: sequence memory. Watch the pads light up in order, then tap
// them back in the same order. Only the order counts, never speed or rhythm.
import * as audio from '../audio/engine.js';
import { rhodes } from '../audio/instruments.js';
import { initSeg } from '../core/seg.js';
import { initCoach, keepInView } from './coach.js';

const CHECK =
  '<svg class="check-draw" viewBox="0 0 52 52" aria-hidden="true"><circle cx="26" cy="26" r="23"/><path d="M15 27l7 7 15-15"/></svg>';

// Shape, number, colour, position and pitch all differ, so no one cue is needed.
const PADS = [
  { name: 'circle', note: 60 },
  { name: 'triangle', note: 64 },
  { name: 'square', note: 67 },
  { name: 'diamond', note: 72 },
];
const MODES = {
  gentle: { label: 'Gentle', start: 2, tries: 3, on: 620, gap: 320 },
  standard: { label: 'Standard', start: 3, tries: 1, on: 460, gap: 220 },
};
const MAX = 20;
const IDLE = 'Press Start. Watch the pads light up, then tap them back in the same order.';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const readBest = (mode) => {
  try {
    return Number(localStorage.getItem(`buc-mimic-best-${mode}`)) || 0;
  } catch {
    return 0;
  }
};
const saveBest = (mode, n) => {
  try {
    localStorage.setItem(`buc-mimic-best-${mode}`, String(n));
  } catch {
    /* private mode */
  }
};

export function initMimic(root) {
  if (!root) return;
  const $ = (s) => root.querySelector(s);
  const work = $('[data-work]');
  const pads = [...root.querySelectorAll('[data-mpad]')];
  const statusEl = $('[data-mimic-status]');
  const srEl = $('[data-mimic-sr]');
  const lenEl = $('[data-mimic-len]');
  const progEl = $('[data-mimic-prog]');
  const livesEl = $('[data-mimic-lives]');
  const startBtn = $('[data-mimic-start]');
  const startLabel = $('[data-mimic-start-label]');
  const result = $('[data-mimic-result]');

  let mode = 'gentle';
  let game = null; // { seq, pos, shown, tries, best, phase, replay }
  let release = null;
  let muted = false;
  const offTimers = [];

  const level = initSeg($('[data-seg="mimic-level"]'), {
    onChange(v) {
      mode = v;
      stop();
      result.hidden = true;
    },
  });

  // ---- Light & sound ----------------------------------------------------------
  function sound(i, wrong = false) {
    const ctx = audio.getCtx();
    if (muted || !ctx || !audio.isRunning()) return;
    const t = ctx.currentTime + 0.005;
    if (wrong) rhodes(ctx, audio.getMaster(), t, 43, 0.22, 0.45);
    else rhodes(ctx, audio.getMaster(), t, PADS[i].note, 0.3, 0.75);
  }

  function light(i, ms) {
    const p = pads[i];
    p.classList.add('is-lit');
    clearTimeout(offTimers[i]);
    offTimers[i] = setTimeout(() => p.classList.remove('is-lit'), ms);
  }

  function clearPads() {
    pads.forEach((p, i) => {
      clearTimeout(offTimers[i]);
      p.classList.remove('is-lit', 'is-wrong', 'is-expected');
    });
  }

  // ---- Heads-up display ---------------------------------------------------------
  function renderHud() {
    const m = MODES[mode];
    const len = game ? game.seq.length : m.start;
    const filled = !game ? 0 : game.phase === 'watch' ? game.shown : game.pos;
    lenEl.textContent = len;
    progEl.innerHTML = Array.from({ length: len }, (_, k) => `<i${k < filled ? ' class="is-done"' : ''}></i>`).join('');
    const tries = game ? game.tries : m.tries;
    livesEl.hidden = m.tries < 2;
    livesEl.innerHTML = Array.from({ length: m.tries }, (_, k) => `<i${k < tries ? ' class="is-on"' : ''}></i>`).join('');
  }

  function setPhase(p) {
    if (game) game.phase = p;
    root.dataset.phase = p;
    // aria-disabled, not disabled: focus must stay on the pad a keyboard user is on.
    pads.forEach((b) => b.setAttribute('aria-disabled', String(p === 'watch' || p === 'pause')));
  }

  // ---- Rounds -------------------------------------------------------------------
  function nextPad(seq) {
    // Random, but never the same pad three times running.
    let i;
    do i = Math.floor(Math.random() * PADS.length);
    while (seq.length >= 2 && seq[seq.length - 1] === i && seq[seq.length - 2] === i);
    return i;
  }

  async function playback(g) {
    const m = MODES[mode];
    g.shown = 0;
    g.pos = 0;
    setPhase('watch');
    renderHud();
    statusEl.textContent = `${g.replay ? 'Watch again' : 'Watch'}: ${g.seq.length} pads.`;
    g.replay = false;
    await wait(750);
    for (let k = 0; k < g.seq.length; k++) {
      if (game !== g) return;
      const i = g.seq[k];
      light(i, m.on);
      sound(i);
      srEl.textContent = PADS[i].name;
      g.shown = k + 1;
      renderHud();
      await wait(m.on + m.gap);
    }
    if (game !== g) return;
    setPhase('input');
    renderHud();
    statusEl.textContent = `Your turn: tap the ${g.seq.length} pads in the same order.`;
  }

  async function roundWon(g) {
    setPhase('pause');
    g.best = g.seq.length;
    root.classList.remove('is-correct');
    void root.offsetWidth;
    root.classList.add('is-correct');
    if (g.seq.length >= MAX) {
      await wait(700);
      if (game === g) finish(g, true);
      return;
    }
    statusEl.textContent = `Correct! Next: ${g.seq.length + 1} pads.`;
    await wait(1000);
    if (game !== g) return;
    g.seq.push(nextPad(g.seq));
    playback(g);
  }

  async function roundMissed(g, i) {
    setPhase('pause');
    const want = g.seq[g.pos];
    g.tries -= 1;
    renderHud();
    pads[i].classList.add('is-wrong');
    sound(i, true);
    if (navigator.vibrate) navigator.vibrate([30, 40, 30]);
    const left = g.tries > 0 ? ` ${g.tries} ${g.tries === 1 ? 'try' : 'tries'} left.` : '';
    statusEl.textContent = `Not quite: the next pad was ${want + 1}, the ${PADS[want].name}.${left}`;
    await wait(420);
    pads[i].classList.remove('is-wrong');
    if (game !== g) return;
    // Show the pad that was due.
    pads[want].classList.add('is-expected');
    light(want, 800);
    sound(want);
    await wait(1300);
    pads[want].classList.remove('is-expected');
    if (game !== g) return;
    if (g.tries > 0) {
      g.replay = true;
      playback(g); // Gentle: the same sequence again.
    } else {
      finish(g, false);
    }
  }

  function press(i) {
    audio.unlock();
    audio.touch();
    if (!game) {
      // Before a game the pads can be tried freely.
      light(i, 220);
      sound(i);
      return;
    }
    if (game.phase !== 'input') return;
    const g = game;
    if (g.seq[g.pos] !== i) {
      roundMissed(g, i);
      return;
    }
    light(i, 240);
    sound(i);
    g.pos += 1;
    renderHud();
    if (g.pos === g.seq.length) roundWon(g);
  }

  // ---- Game lifecycle -----------------------------------------------------------
  function end() {
    game = null;
    clearPads();
    setPhase('idle');
    startLabel.textContent = 'Start';
    startBtn.setAttribute('aria-label', 'Start Mimic');
    release?.();
    release = null;
  }

  function stop() {
    end();
    statusEl.textContent = IDLE;
    renderHud();
  }

  function start() {
    audio.unlock();
    end();
    muted = false;
    result.hidden = true;
    const m = MODES[mode];
    const seq = [];
    while (seq.length < m.start) seq.push(nextPad(seq));
    game = { seq, pos: 0, shown: 0, tries: m.tries, best: 0, phase: 'watch', replay: false };
    // Another demo taking the speakers only mutes the game; it doesn't end it.
    release = audio.claim('mimic', () => {
      muted = true;
      release = null;
    });
    startLabel.textContent = 'Stop';
    startBtn.setAttribute('aria-label', 'Stop the game');
    keepInView(work);
    playback(game);
  }

  function finish(g, won) {
    const span = g.best;
    const prev = readBest(mode);
    const isBest = span > prev;
    if (isBest) saveBest(mode, span);
    end();
    renderHud();
    const big = span
      ? `${span} <span>${span === 1 ? 'pad' : 'pads'}: your longest sequence</span>`
      : 'Not this time <span>no full sequence yet</span>';
    const note = won
      ? `You reached the maximum of ${MAX}. Remarkable.`
      : isBest && prev
        ? `New personal best in ${MODES[mode].label} mode (was ${prev}).`
        : prev && !isBest
          ? `Your best in ${MODES[mode].label} mode: ${prev}.`
          : 'Each round adds one pad, so the game always ends at the edge of your memory span.';
    const harder = mode === 'gentle' && span >= 5;
    result.innerHTML = `
      ${isBest || won ? CHECK : ''}
      <div class="result__body">
        <p class="result__big">${big}</p>
        <p>${note}</p>
        <div class="result__actions">
          <button class="btn btn--primary btn--sm" type="button" data-again><svg class="ico" aria-hidden="true"><use href="#i-replay"/></svg> Play again</button>
          ${harder ? '<button class="btn btn--ghost btn--sm" type="button" data-harder>Try Standard <svg class="ico" aria-hidden="true"><use href="#i-arrow"/></svg></button>' : ''}
        </div>
      </div>`;
    result.hidden = false;
    result.classList.toggle('is-good', isBest || won);
    statusEl.textContent = `Game over. Longest sequence: ${span}.`;
    result.querySelector('[data-again]').addEventListener('click', start);
    result.querySelector('[data-harder]')?.addEventListener('click', () => {
      level.select('standard');
      start();
    });
  }

  // ---- Input ----------------------------------------------------------------------
  // click, not pointerdown: a scroll that starts on a pad must never count as a tap.
  pads.forEach((p, i) => p.addEventListener('click', () => press(i)));
  root.addEventListener('keydown', (e) => {
    if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    const k = Number(e.key);
    if (k >= 1 && k <= PADS.length) {
      e.preventDefault();
      pads[k - 1].focus({ preventScroll: true });
      press(k - 1);
    }
  });

  // A stop within 350 ms of a start is an accidental double tap, not a decision.
  let pressedAt = -1e9;
  startBtn.addEventListener('click', () => {
    const now = performance.now();
    if (game && now - pressedAt < 350) return;
    pressedAt = now;
    if (game) stop();
    else start();
  });

  setPhase('idle');
  renderHud();
  initCoach(work, {
    key: 'buc-mimic-intro-seen',
    onOpen() {
      if (game) stop();
      result.hidden = true;
    },
    onStart: start,
  });
}
