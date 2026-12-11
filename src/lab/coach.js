// Shared by the lab modules: a first-run "how it works" card laid over a
// module's working area, a help button that reopens it, and keeping the
// working area on screen while an exercise runs (mobile first).
import { motion } from '../core/motion.js';

const seen = (key) => {
  try {
    return localStorage.getItem(key) === '1';
  } catch {
    return false;
  }
};
const remember = (key) => {
  try {
    localStorage.setItem(key, '1');
  } catch {
    /* private mode: the card shows again next visit */
  }
};

/** Scroll the working area fully into view, unless it already is. */
export function keepInView(el) {
  const r = el.getBoundingClientRect();
  const top = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
  if (r.top >= top - 4 && r.bottom <= innerHeight + 4) return;
  el.scrollIntoView({
    block: r.height > innerHeight - top ? 'start' : 'nearest',
    behavior: motion.reduced ? 'auto' : 'smooth',
  });
}

/**
 * @param {HTMLElement} work The working area: holds [data-coach] and [data-help].
 * @param {{ key: string, onOpen?: () => void, onStart: () => void }} opts
 */
export function initCoach(work, { key, onOpen, onStart }) {
  const card = work?.querySelector('[data-coach]');
  if (!card) return;
  const help = work.querySelector('[data-help]');
  const startBtn = card.querySelector('[data-coach-start]');
  const closeBtn = card.querySelector('[data-coach-close]');
  const behind = () => [...work.children].filter((c) => c !== card);
  let fromHelp = false;
  // The card may be taller than the controls it covers: the area grows to fit it.
  const fit = () => {
    work.style.minHeight = card.hidden ? '' : `${card.offsetHeight}px`;
  };
  const ro = 'ResizeObserver' in window ? new ResizeObserver(fit) : null;

  function open(first) {
    onOpen?.();
    fromHelp = !first;
    startBtn.hidden = !first;
    closeBtn.textContent = first ? closeBtn.dataset.first : closeBtn.dataset.again;
    closeBtn.classList.toggle('btn--primary', !first);
    closeBtn.classList.toggle('btn--ghost', first);
    card.hidden = false;
    fit();
    ro?.observe(card);
    // Controls under the card are unreachable until it closes.
    behind().forEach((c) => (c.inert = true));
    // First run opens as the visitor scrolls by: never steal focus then.
    if (!first) closeBtn.focus({ preventScroll: true });
  }

  function close() {
    card.hidden = true;
    ro?.unobserve(card);
    fit();
    behind().forEach((c) => (c.inert = false));
    remember(key);
    if (fromHelp) help?.focus({ preventScroll: true });
  }

  startBtn.addEventListener('click', () => {
    close();
    onStart();
  });
  closeBtn.addEventListener('click', close);
  help?.addEventListener('click', () => open(false));
  card.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') close();
  });

  if (!seen(key)) open(true);
}
