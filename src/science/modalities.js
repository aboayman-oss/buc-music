// 03 · Modalities: segmented switch drives the detail card and the comparison column.
import { initSeg, swapPanels } from '../core/seg.js';
import { trackActive } from '../core/observe.js';

export function initModalities(root) {
  if (!root) return;
  const panels = [...root.querySelectorAll('[data-modality]')];
  const cells = [...root.querySelectorAll('[data-col]')];
  const mark = (v) => cells.forEach((c) => c.classList.toggle('is-col', c.dataset.col === v));

  initSeg(root.querySelector('[data-seg="modality"]'), {
    onChange: (v) => {
      swapPanels(panels, 'data-modality', v);
      mark(v);
    },
  });
  mark('pml');
  trackActive(root);
}
