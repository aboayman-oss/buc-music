// Part 2 · Interactive Therapy Lab (loaded on demand as the lab nears the viewport).
import { audioSupported } from '../audio/engine.js';
import { initPML } from './pml-station.js';
import { initMIT } from './mit-trainer.js';
import { initMST } from './mst-pads.js';
import { initMemory } from './memory-match.js';
import { initOrbit } from './orbit-tracker.js';
import { initAnomia } from './anomia-cues.js';
import { initSundown } from './sundown-sim.js';

const safe = (name, fn) => {
  try {
    fn();
  } catch (err) {
    console.error(`[${name}]`, err);
  }
};

export function initLab(lab) {
  const $ = (s) => lab.querySelector(s);
  if (!audioSupported) {
    const tip = $('[data-sound-tip-text]');
    if (tip) tip.innerHTML = '<strong>Audio unavailable.</strong> This browser does not support Web Audio. Try an up-to-date Chrome, Safari, Edge or Firefox.';
  }
  safe('pml', () => initPML($('[data-pml]')));
  safe('mit', () => initMIT($('[data-mit]')));
  safe('mst', () => initMST($('[data-mst]')));
  safe('memory', () => initMemory($('[data-memory]')));
  safe('orbit', () => initOrbit($('[data-orbit]')));
  safe('anomia', () => initAnomia($('[data-anomia]')));
  safe('sundown', () => initSundown($('[data-sundown]')));
  lab.classList.add('is-ready');
}
