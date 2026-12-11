// Game · Memory card match, with a Gentle clinical mode built on errorless-learning ideas:
// fewer cards, a face-up preview, no "wrong" feedback and hints before errors pile up.
import { initSeg } from '../core/seg.js';
import { motion } from '../core/motion.js';
import { ART, artSVG } from './art.js';

const CHECK =
  '<svg class="check-draw" viewBox="0 0 52 52" aria-hidden="true"><circle cx="26" cy="26" r="23"/><path d="M15 27l7 7 15-15"/></svg>';

const MODES = {
  gentle: { pairs: 4, preview: 5000, flipBack: 1500, hintAfter: 2 },
  standard: { pairs: 6, preview: 0, flipBack: 850, hintAfter: Infinity },
};

// Each picture has a hue so look-alike outlines are still easy to tell apart.
const POOL = [
  ['cassette', 'gold'],
  ['record', 'coral'],
  ['headphones', 'glow'],
  ['drum', 'gold'],
  ['piano', 'sky'],
  ['teacup', 'coral'],
  ['water', 'sky'],
  ['lamp', 'gold'],
  ['phone', 'glow'],
  ['clock', 'sea'],
];

const shuffle = (a) => {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

/** Pick `n` pictures, preferring distinct hues. */
function pickSet(n) {
  const pool = shuffle(POOL.slice());
  const out = [];
  const used = new Set();
  for (const p of pool) if (out.length < n && !used.has(p[1])) (out.push(p), used.add(p[1]));
  for (const p of pool) if (out.length < n && !out.includes(p)) out.push(p);
  return out;
}

export function initMemory(root) {
  if (!root) return;
  const $ = (s) => root.querySelector(s);
  const grid = $('[data-mm-grid]');
  const startBtn = $('[data-mm-start]');
  const startLabel = $('[data-mm-start-label]');
  const pairsOut = $('[data-mm-pairs]');
  const turnsOut = $('[data-mm-turns]');
  const status = $('[data-mm-status]');
  const preview = $('[data-mm-preview]');
  const result = $('[data-mm-result]');
  const live = $('[data-mm-live]');

  let mode = 'gentle';
  let cards = [];
  let open = []; // face-up, unmatched cards (max 2)
  let flipTimer = 0;
  let previewTimer = 0;
  let previewing = false;
  let turns = 0;
  let found = 0;
  let missStreak = 0;
  let seen = new Set(); // card ids the player has turned over at least once
  let playing = false;

  const modeSeg = initSeg($('[data-seg="mm-mode"]'), {
    onChange: (v) => {
      mode = v;
      root.dataset.mode = v;
      deal();
    },
  });
  root.dataset.mode = mode;

  function say(text) {
    live.textContent = '';
    requestAnimationFrame(() => (live.textContent = text));
  }

  function updateStats() {
    pairsOut.textContent = `${found}/${MODES[mode].pairs}`;
    turnsOut.textContent = String(turns);
  }

  function deal() {
    clearTimeout(flipTimer);
    clearTimeout(previewTimer);
    previewing = false;
    preview.hidden = true;
    result.hidden = true;
    playing = false;
    open = [];
    turns = 0;
    found = 0;
    missStreak = 0;
    seen = new Set();
    const cfg = MODES[mode];
    const set = pickSet(cfg.pairs);
    const deck = shuffle(set.flatMap(([key, hue]) => [{ key, hue }, { key, hue }]));
    grid.innerHTML = '';
    grid.dataset.count = String(deck.length);
    cards = deck.map((c, i) => {
      const el = document.createElement('button');
      el.type = 'button';
      el.className = 'mcard';
      el.style.setProperty('--i', String(i));
      el.dataset.hue = c.hue;
      el.innerHTML = `
        <span class="mcard__inner">
          <span class="mcard__face mcard__back" aria-hidden="true">
            <svg viewBox="0 0 40 40"><path d="M6 15c5-4 9-4 14 0s9 4 14 0M6 22c5-4 9-4 14 0s9 4 14 0M6 29c5-4 9-4 14 0s9 4 14 0"/></svg>
          </span>
          <span class="mcard__face mcard__front" aria-hidden="true">${artSVG(c.key, 'mcard__art')}<span class="mcard__label">${ART[c.key].label}</span></span>
        </span>`;
      const card = { id: i, key: c.key, el, up: false, matched: false };
      el.addEventListener('click', () => tap(card));
      label(card);
      grid.appendChild(el);
      return card;
    });
    updateStats();
    startBtn.hidden = false;
    startLabel.textContent = 'Deal the cards';
    status.textContent = mode === 'gentle' ? 'Gentle mode: 8 cards, a 5-second look first, and hints if a pair is hard to find.' : 'Standard mode: 12 cards, no preview. Find all 6 pairs in as few turns as you can.';
    grid.classList.add('is-idle');
  }

  function label(card) {
    const n = card.id + 1;
    card.el.setAttribute(
      'aria-label',
      card.matched ? `Card ${n}: ${ART[card.key].label}, matched` : card.up ? `Card ${n}: ${ART[card.key].label}` : `Card ${n}, face down`,
    );
    card.el.disabled = !playing || card.matched;
  }

  function flip(card, up) {
    card.up = up;
    card.el.classList.toggle('is-up', up);
    label(card);
  }

  function begin() {
    grid.classList.remove('is-idle');
    startBtn.hidden = true;
    result.hidden = true;
    playing = true;
    const cfg = MODES[mode];
    if (cfg.preview) {
      previewing = true;
      cards.forEach((c) => flip(c, true));
      preview.hidden = false;
      preview.style.setProperty('--dur', `${cfg.preview}ms`);
      preview.classList.remove('is-running');
      void preview.offsetWidth;
      preview.classList.add('is-running');
      status.textContent = 'Take a good look. The cards turn over in a moment (tap any card to start now).';
      say('Preview: all cards are face up for five seconds.');
      previewTimer = setTimeout(endPreview, cfg.preview);
    } else {
      status.textContent = 'Turn over two cards at a time to find a pair.';
      cards.forEach((c) => label(c));
      cards[0]?.el.focus({ preventScroll: true });
    }
  }

  function endPreview() {
    if (!previewing) return;
    previewing = false;
    clearTimeout(previewTimer);
    preview.hidden = true;
    cards.forEach((c) => {
      seen.add(c.id);
      flip(c, false);
    });
    status.textContent = 'Turn over two cards at a time to find a pair.';
  }

  function settleOpen() {
    // Interruptible: a pending mismatch turns back at once when the player moves on.
    clearTimeout(flipTimer);
    if (open.length === 2) open.forEach((c) => flip(c, false));
    open = [];
    cards.forEach((c) => c.el.classList.remove('is-hint'));
  }

  function tap(card) {
    if (!playing || card.matched) return;
    if (previewing) {
      endPreview();
      return;
    }
    if (open.length === 2) settleOpen();
    if (card.up) return;
    flip(card, true);
    open.push(card);

    if (open.length === 1) {
      // Gentle hint: after a couple of misses, softly mark the partner if it has been seen.
      if (missStreak >= MODES[mode].hintAfter) {
        const partner = cards.find((c) => c !== card && c.key === card.key && !c.matched);
        if (partner && seen.has(partner.id)) partner.el.classList.add('is-hint');
      }
      seen.add(card.id);
      return;
    }

    seen.add(card.id);
    turns++;
    const [a, b] = open;
    cards.forEach((c) => c.el.classList.remove('is-hint'));
    if (a.key === b.key) {
      a.matched = b.matched = true;
      found++;
      missStreak = 0;
      open = [];
      [a, b].forEach((c) => {
        c.el.classList.add('is-matched');
        label(c);
      });
      say(`Match: ${ART[a.key].label}. ${found} of ${MODES[mode].pairs} pairs.`);
      updateStats();
      if (found === MODES[mode].pairs) setTimeout(finish, motion.reduced ? 200 : 650);
    } else {
      missStreak++;
      updateStats();
      if (mode === 'gentle') say(`${ART[a.key].label} and ${ART[b.key].label}. Not a pair yet.`);
      else say('Not a pair.');
      flipTimer = setTimeout(settleOpen, MODES[mode].flipBack);
    }
  }

  function finish() {
    playing = false;
    cards.forEach(label);
    const pairs = MODES[mode].pairs;
    const extra = turns - pairs;
    const gentle = mode === 'gentle';
    const msg = gentle
      ? 'Every pair found, at your own pace.'
      : extra <= pairs / 2
        ? 'Sharp recall: very few extra turns.'
        : 'Every pair found. Each turn you remembered where a card was.';
    result.innerHTML = `
      ${CHECK}
      <div class="result__body">
        <p class="result__big">${pairs} of ${pairs} pairs <span>in ${turns} turns</span></p>
        <p>${msg} ${gentle ? '' : `A perfect game takes ${pairs} turns.`}</p>
        <p class="result__why">${
          gentle
            ? 'Gentle mode follows errorless-learning ideas used in dementia care: a preview, fewer cards, no “wrong” signals and hints before mistakes build up.<a class="cite" href="#ref-dewerd">[11]</a>'
            : 'Remembering where each picture was draws on short-term visual memory, one of the skills affected by memory loss.'
        }</p>
        <div class="result__actions">
          <button class="btn btn--primary btn--sm" type="button" data-again><svg class="ico" aria-hidden="true"><use href="#i-replay"/></svg> Play again</button>
          <button class="btn btn--ghost btn--sm" type="button" data-switch>${gentle ? 'Try Standard mode' : 'Try Gentle mode'} <svg class="ico" aria-hidden="true"><use href="#i-arrow"/></svg></button>
        </div>
      </div>`;
    result.hidden = false;
    status.textContent = '';
    result.querySelector('[data-again]').addEventListener('click', () => {
      deal();
      begin();
    });
    result.querySelector('[data-switch]').addEventListener('click', () => {
      modeSeg.select(gentle ? 'standard' : 'gentle');
      begin();
    });
  }

  startBtn.addEventListener('click', begin);
  deal();
}
