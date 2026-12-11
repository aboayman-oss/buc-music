// 06 · Clinical pharmacist role: role tabs + deprescribing explainer with a
// Peak-End "taper → first-line PML" completion state.
import { initSeg, swapPanels } from '../core/seg.js';

export function initPharmacist(root) {
  if (!root) return;
  const roles = [...root.querySelectorAll('[data-role]')];
  initSeg(root.querySelector('[data-roles]'), {
    onChange: (v) => swapPanels(roles, 'data-role', v),
  });

  const deprx = root.querySelector('[data-deprx]');
  const drugs = [...deprx.querySelectorAll('[data-drug]')];
  const cards = [...deprx.querySelectorAll('[data-drug-card]')];
  const empty = deprx.querySelector('.deprx__empty');
  const taper = deprx.querySelector('[data-taper]');
  const taperBtn = deprx.querySelector('[data-taper-btn]');
  const result = deprx.querySelector('[data-taper-result]');

  const reset = () => {
    result.hidden = true;
    taperBtn.hidden = false;
    cards.forEach((c) => c.classList.remove('is-tapered'));
  };

  drugs.forEach((b) =>
    b.addEventListener('click', () => {
      const key = b.dataset.drug;
      drugs.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      empty.hidden = true;
      swapPanels(cards, 'data-drug-card', key);
      taper.hidden = false;
      reset();
    }),
  );

  taperBtn.addEventListener('click', () => {
    const card = cards.find((c) => !c.hidden);
    card?.classList.add('is-tapered');
    taperBtn.hidden = true;
    result.hidden = false;
    // restart the check-draw animation each time
    result.classList.remove('panel-enter');
    const svg = result.querySelector('.check-draw');
    const clone = svg.cloneNode(true);
    svg.replaceWith(clone);
    void result.offsetWidth;
    result.classList.add('panel-enter');
  });
}
