// 05 · Clinical case: glossary terms, Morning/Evening switcher with a live Cairo
// sunset timeline, and the 12-week follow-up track.
import { initSeg, swapPanels } from '../core/seg.js';
import { countUp } from '../core/motion.js';
import { onceVisible } from '../core/observe.js';
import { sunTimes, localMinutes, fmtMinutes } from '../core/sun.js';

const TERMS = {
  cheis: ['ChEIs', 'Cholinesterase inhibitors (e.g., donepezil, rivastigmine, galantamine), cognitive-enhancing drugs used in dementia. In this case they offered limited benefit.'],
  anomia: ['Anomia', 'Word-finding difficulty: the person knows the object or idea but cannot retrieve its name.'],
  bpsd: ['BPSD', 'Behavioral and Psychological Symptoms of Dementia, such as agitation, anxiety and evening sundowning.'],
};

const MORNING = { start: 9 * 60 + 30, len: 30 }; // illustrative: poster specifies "Morning • 30 min"
const PEAK_WINDOW = 150; // early-evening BPSD window shown after sunset (illustrative)

const pct = (min) => `${((min / 1440) * 100).toFixed(3)}%`;

export function initCase(root) {
  if (!root) return;

  // ---- Glossary terms ----
  const pop = root.querySelector('[data-term-pop]');
  const terms = [...root.querySelectorAll('[data-term]')];
  terms.forEach((t) => {
    t.setAttribute('aria-expanded', 'false');
    t.addEventListener('click', () => {
      const open = t.getAttribute('aria-expanded') !== 'true';
      terms.forEach((x) => x.setAttribute('aria-expanded', 'false'));
      if (open) {
        const [name, def] = TERMS[t.dataset.term];
        pop.innerHTML = `<strong>${name}:</strong> ${def}`;
        pop.hidden = false;
        pop.classList.remove('panel-enter');
        void pop.offsetWidth;
        pop.classList.add('panel-enter');
        t.setAttribute('aria-expanded', 'true');
      } else {
        pop.hidden = true;
      }
    });
  });

  // ---- Morning / Evening ----
  const day = root.querySelector('[data-day]');
  const sessions = [...root.querySelectorAll('[data-session]')];
  day.dataset.time = 'morning';
  initSeg(root.querySelector('[data-seg="day"]'), {
    onChange: (v) => {
      day.dataset.time = v;
      swapPanels(sessions, 'data-session', v);
    },
  });

  // ---- 24 h timeline with today's Cairo sunset ----
  const { sunrise, sunset } = sunTimes(new Date());
  const rise = localMinutes(sunrise);
  const set = localMinutes(sunset);
  const q = (s) => root.querySelector(s);
  q('[data-night-am]').style.width = pct(rise);
  q('[data-night-pm]').style.width = pct(1440 - set);
  Object.assign(q('[data-bpsd]').style, { left: pct(set), width: pct(Math.min(PEAK_WINDOW, 1440 - set)) });
  Object.assign(q('[data-block-am]').style, { left: pct(MORNING.start), width: pct(MORNING.len) });
  Object.assign(q('[data-block-pm]').style, { left: pct(set - 60), width: pct(60) });
  q('[data-sunset-mark]').style.left = pct(set);
  q('[data-sunset-note]').innerHTML =
    `Today in Cairo the sun sets at <strong class="num">${fmtMinutes(set)}</strong>, so evening PML begins around <strong class="num">${fmtMinutes(set - 60)}</strong>, ahead of the early-evening BPSD peak <span class="legend-hatch" aria-hidden="true"></span>. Morning time shown is illustrative.`;

  // ---- 12-week follow-up ----
  const weeks = root.querySelector('[data-weeks]');
  const dots = [];
  for (let w = 1; w <= 12; w++) {
    const col = document.createElement('div');
    col.className = `week${w === 12 ? ' week--assess' : ''}`;
    const stack = document.createElement('div');
    stack.className = 'week__dots';
    for (let i = 0; i < 10; i++) {
      const d = document.createElement('span');
      d.className = `week__dot${i >= 7 ? ' am' : ''}`;
      stack.appendChild(d);
      dots.push(d);
    }
    const n = document.createElement('span');
    n.className = 'week__n';
    n.textContent = w === 12 ? 'W12' : String(w);
    col.append(stack, n);
    weeks.appendChild(col);
  }
  const followup = root.querySelector('[data-followup]');
  onceVisible(followup, () => {
    followup.querySelectorAll('[data-count-to]').forEach((el) => countUp(el, Number(el.dataset.countTo), { duration: 1200 }));
    countUp(document.createElement('span'), 120, {
      duration: 1200,
      onUpdate: (k) => {
        const n = Math.round(k * dots.length);
        dots.forEach((d, i) => d.classList.toggle('on', i < n));
      },
    });
  });
}
