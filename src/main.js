import '@fontsource-variable/inter/wght.css';
import '@fontsource-variable/newsreader/opsz.css';
import '@fontsource-variable/newsreader/wght-italic.css';

import './styles/tokens.css';
import './styles/base.css';
import './styles/layout.css';
import './styles/components.css';
import './styles/brain.css';
import './styles/sections.css';

import { initNav } from './core/nav.js';
import { initReveal } from './core/observe.js';
import { initHeroWaves } from './science/hero-waves.js';
import { initBrain } from './science/brain.js';
import { initChallenge } from './science/challenge.js';
import { initModalities } from './science/modalities.js';
import { initCase } from './science/case.js';
import { initPharmacist } from './science/pharmacist.js';

const $ = (s) => document.querySelector(s);

const safe = (name, fn) => {
  try {
    fn();
  } catch (err) {
    // One broken widget must never take the rest of the page down at the booth.
    console.error(`[${name}]`, err);
  }
};

safe('nav', initNav);
safe('hero', () => initHeroWaves($('[data-hero-waves]')));
safe('brain', () => initBrain($('[data-brain]')));
safe('challenge', () => initChallenge($('#challenge')));
safe('modalities', () => initModalities($('[data-modalities]')));
safe('case', () => initCase($('#case')));
safe('pharmacist', () => initPharmacist($('[data-pharm]')));
safe('reveal', () => initReveal());
