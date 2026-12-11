import '@fontsource-variable/inter/wght.css';
import '@fontsource-variable/newsreader/opsz.css';
import '@fontsource-variable/newsreader/wght-italic.css';

import './styles/tokens.css';
import './styles/base.css';
import './styles/layout.css';
import './styles/components.css';
import './styles/brain.css';
import './styles/sections.css';
import './styles/lab.css';
import './styles/games.css';

import { initNav } from './core/nav.js';
import { initReveal, onceVisible } from './core/observe.js';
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

// The audio lab is code-split: it loads as the visitor approaches Part 2, so the
// science half stays light on a first scan of the QR code.
const lab = $('#lab');
if (lab) {
  let loading = false;
  const loadLab = () => {
    if (loading) return;
    loading = true;
    import('./lab/index.js')
      .then((m) => m.initLab(lab))
      .catch((err) => console.error('[lab]', err));
  };
  onceVisible(lab, loadLab, { threshold: 0, rootMargin: '900px 0px 900px 0px' });
  // Any touch or focus inside the lab before it loads also triggers it.
  lab.addEventListener('pointerover', loadLab, { once: true, passive: true });
  lab.addEventListener('focusin', loadLab, { once: true });
}

// Enable smooth in-page scrolling only once the first (hash) landing is done.
addEventListener('load', () => setTimeout(() => document.documentElement.classList.add('is-loaded'), 300), { once: true });
