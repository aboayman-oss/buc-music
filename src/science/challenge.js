// 02 · Clinical challenge: 30% counter + 10×10 survivor grid + symptom cards.
import { countUp } from '../core/motion.js';
import { onceVisible, trackActive } from '../core/observe.js';

export function initChallenge(root) {
  if (!root) return;

  // ---- Stat + dot grid (row by row: 3 in every 10) ----
  const stat = root.querySelector('[data-stat]');
  const numEl = stat.querySelector('[data-count-to]');
  const grid = stat.querySelector('[data-dots]');
  const caption = grid.querySelector('.dots__caption');
  const lit = [];
  const frag = document.createDocumentFragment();
  for (let r = 0; r < 10; r++) {
    for (let c = 0; c < 10; c++) {
      const d = document.createElement('span');
      d.className = 'dot';
      if (c < 3) lit.push(d);
      frag.appendChild(d);
    }
  }
  grid.insertBefore(frag, caption);

  onceVisible(stat, () => {
    countUp(numEl, Number(numEl.dataset.countTo), {
      duration: 1300,
      onUpdate: (k) => {
        const n = Math.round(k * lit.length);
        lit.forEach((d, i) => d.classList.toggle('on', i < n));
      },
    });
  });

  // ---- Symptom cards ----
  const list = root.querySelector('[data-symptoms]');
  trackActive(list);
  list.querySelectorAll('.symptom').forEach((li) => {
    const btn = li.querySelector('.symptom__btn');
    const more = li.querySelector('.symptom__more');
    more.inert = true;
    btn.addEventListener('click', () => {
      const open = !li.classList.contains('is-open');
      li.classList.toggle('is-open', open);
      btn.setAttribute('aria-expanded', String(open));
      more.inert = !open;
    });
  });
}
