// Interactive schematic brain: Stroke deficit · PML · MIT · Active MST.
// Axial (top-down) "glass brain" for the hemispheric story; medial sagittal view
// for PML's midline/limbic structures. States are pure CSS classes on the <svg>,
// so every transition is interruptible: tapping a new mode never waits.
import { motion } from '../core/motion.js';
import { initSeg, swapPanels } from '../core/seg.js';
import { trackActive } from '../core/observe.js';

const MODES = {
  baseline: {
    view: 'axial',
    label: 'Axial view of both hemispheres with a left MCA ischemic stroke core in the left hemisphere.',
    steps: [],
  },
  pml: {
    view: 'sagittal',
    label: 'Medial view: familiar music activates SMA and anterior cingulate, then hippocampus and limbic system, boosting mesolimbic dopamine.',
    steps: [
      'A familiar song engages intact musical memory networks: SMA & anterior cingulate',
      'These activate the hippocampus & limbic system',
      'Boosting mesolimbic dopamine (VTA → nucleus accumbens)',
    ],
  },
  mit: {
    view: 'axial',
    label: 'Axial view: the damaged left Broca’s area is bypassed; left-hand tapping engages the right motor cortex and the right Broca’s area is recruited.',
    steps: [
      'The stroke has damaged left-hemisphere speech centers',
      'Phrases are sung on high/low pitches while the left hand taps each syllable',
      'The signal bypasses the damaged left side',
      'Right Broca’s area is recruited via neuroplasticity',
    ],
  },
  mst: {
    view: 'axial',
    label: 'Axial view: rhythmic percussion drives sensorimotor cortex; frontoparietal attention networks synchronize and reorganize.',
    steps: [
      'Active rhythm drives the sensorimotor strip in both hemispheres',
      'Frontal & parietal attention hubs lock to the beat',
      'Functional reorganization of frontoparietal attention networks',
    ],
  },
};

const LEFT_HEMI =
  'M197,40 C160,33 114,48 88,92 C64,132 50,180 48,232 C46,292 60,350 94,390 C120,420 160,431 197,428 C194,378 195,300 196,232 C196,160 195,100 197,40 Z';
const CENTRAL_L = 'M195,250 C178,243 166,252 150,240 C134,228 120,236 104,224 C88,213 74,216 56,206';
const CEREBRUM =
  'M58,250 C46,200 58,140 104,104 C148,70 214,58 272,72 C330,86 372,130 372,190 C372,222 362,246 344,262 C326,276 304,276 286,270 C276,268 268,272 262,280 L230,286 C206,292 176,292 150,286 C112,280 74,272 58,250 Z';

function rng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Seeded meandering strokes that read as gyri/sulci once clipped to a hemisphere. */
function gyri(seed, box, count, frontalY = -1) {
  const r = rng(seed);
  let d = '';
  for (let i = 0; i < count; i++) {
    let x = box.x + r() * box.w;
    let y = box.y + r() * box.h;
    let a = frontalY > 0 && y < frontalY ? (r() < 0.5 ? -1 : 1) * (Math.PI / 2) + (r() - 0.5) * 0.7 : r() * Math.PI * 2;
    const n = 6 + Math.floor(r() * 8);
    d += `M${x.toFixed(1)} ${y.toFixed(1)}`;
    for (let j = 0; j < n; j++) {
      a += (r() - 0.5) * 1.7;
      const len = 3.5 + r() * 3.5;
      const cx = x + Math.cos(a) * len;
      const cy = y + Math.sin(a) * len;
      a += (r() - 0.5) * 0.9;
      x = cx + Math.cos(a) * len;
      y = cy + Math.sin(a) * len;
      d += `Q${cx.toFixed(1)} ${cy.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}`;
    }
  }
  return d;
}

const mx = (x) => 400 - x; // mirror to right hemisphere

function region(cls, x, y, r, grad = 'bGlow', extra = '') {
  return `<g class="${cls ? `x ${cls}` : 'node'}">
    <circle class="halo pulse" cx="${x}" cy="${y}" r="${r}" fill="url(#${grad})"/>
    <circle class="core" cx="${x}" cy="${y}" r="${Math.max(3, r * 0.16)}"/>${extra}
  </g>`;
}

function label(cls, x, y, lines, { anchor = 'start', tone = '', leader } = {}) {
  const lead = leader ? `<path class="leader" d="M${leader[0]},${leader[1]} L${leader[2]},${leader[3]}"/>` : '';
  const tspans = lines
    .map((t, i) => `<tspan x="${x}" dy="${i === 0 ? 0 : 15}"${i === 0 ? ' class="t-strong"' : ''}>${t}</tspan>`)
    .join('');
  return `<g class="x ${cls}">${lead}<text x="${x}" y="${y}" text-anchor="${anchor}" class="${tone}">${tspans}</text></g>`;
}

function buildSVG() {
  const box = { x: 50, y: 42, w: 148, h: 386 };
  const gL = gyri(11, box, 120, 205);
  const gR = gyri(29, box, 120, 205);
  const gS = gyri(47, { x: 56, y: 62, w: 316, h: 226 }, 150);

  const dlL = [118, 122], ppL = [124, 330], brL = [74, 168], moL = [126, 218];

  return `
<svg class="bsvg m-baseline" viewBox="0 0 400 456" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">
  <defs>
    <radialGradient id="bHemi" cx="50%" cy="42%" r="70%">
      <stop offset="0" stop-color="#1d4c73"/><stop offset=".6" stop-color="#123a5c"/><stop offset="1" stop-color="#0c2a45"/>
    </radialGradient>
    <radialGradient id="bGlow"><stop offset="0" stop-color="#8CF3F8" stop-opacity=".95"/><stop offset=".45" stop-color="#8CF3F8" stop-opacity=".32"/><stop offset="1" stop-color="#8CF3F8" stop-opacity="0"/></radialGradient>
    <radialGradient id="bGold"><stop offset="0" stop-color="#F3D9A4" stop-opacity=".95"/><stop offset=".45" stop-color="#E8C27A" stop-opacity=".35"/><stop offset="1" stop-color="#E8C27A" stop-opacity="0"/></radialGradient>
    <radialGradient id="bCoral"><stop offset="0" stop-color="#FF9E8F" stop-opacity=".9"/><stop offset=".5" stop-color="#FF9E8F" stop-opacity=".3"/><stop offset="1" stop-color="#FF9E8F" stop-opacity="0"/></radialGradient>
    <radialGradient id="bTerritory" cx="50%" cy="45%" r="55%"><stop offset="0" stop-color="#FF9E8F" stop-opacity=".34"/><stop offset="1" stop-color="#FF9E8F" stop-opacity="0"/></radialGradient>
    <clipPath id="clipHemi"><path d="${LEFT_HEMI}"/></clipPath>
    <clipPath id="clipCere"><path d="${CEREBRUM}"/></clipPath>
  </defs>

  <!-- ===================== AXIAL VIEW ===================== -->
  <g class="view view--axial">
    <g class="hemis">
      <path class="hemi" d="${LEFT_HEMI}"/>
      <path class="hemi" d="${LEFT_HEMI}" transform="matrix(-1 0 0 1 400 0)"/>
    </g>
    <g clip-path="url(#clipHemi)"><path class="gyri" d="${gL}"/></g>
    <g transform="matrix(-1 0 0 1 400 0)"><g clip-path="url(#clipHemi)"><path class="gyri" d="${gR}"/></g></g>

    <!-- MCA territory + sensorimotor strip (clipped) -->
    <g clip-path="url(#clipHemi)">
      <ellipse class="x x-territory" cx="92" cy="232" rx="50" ry="108" fill="url(#bTerritory)"/>
      <path class="x x-strip strip beat" d="${CENTRAL_L}"/>
    </g>
    <g transform="matrix(-1 0 0 1 400 0)"><g clip-path="url(#clipHemi)"><path class="x x-strip strip beat" d="${CENTRAL_L}"/></g></g>

    <path class="landmark" d="${CENTRAL_L}"/>
    <path class="landmark" d="${CENTRAL_L}" transform="matrix(-1 0 0 1 400 0)"/>

    <!-- Stroke core -->
    <g class="x x-lesion">
      <circle class="halo pulse" cx="84" cy="200" r="26" fill="url(#bCoral)"/>
      <circle class="lesion-ring" cx="84" cy="200" r="12"/>
      <circle class="lesion-dot" cx="84" cy="200" r="3.2"/>
    </g>

    <!-- MIT -->
    ${region('x-brocaL', brL[0], brL[1], 20, 'bCoral', `<path class="xmark" d="M${brL[0] - 6},${brL[1] - 6} l12,12 m0,-12 l-12,12"/>`)}
    <path class="x x-bypass link" pathLength="100" d="M74,168 C120,192 160,208 200,208 C240,208 280,192 326,168"/>
    <path class="x x-bypass flow" pathLength="100" d="M74,168 C120,192 160,208 200,208 C240,208 280,192 326,168"/>
    ${region('x-motorR', mx(moL[0]), moL[1], 22, 'bGlow', `<circle class="tap-ring" cx="${mx(moL[0])}" cy="${moL[1]}" r="10"/>`)}
    ${region('x-brocaR', mx(brL[0]), brL[1], 32)}

    <!-- MST: frontoparietal network -->
    <g class="x x-fp">
      <path class="link" pathLength="100" d="M118,122 C100,200 100,262 124,330"/>
      <path class="link" pathLength="100" d="M282,122 C300,200 300,262 276,330"/>
      <path class="link" pathLength="100" d="M118,122 C160,98 240,98 282,122"/>
      <path class="link" pathLength="100" d="M124,330 C160,354 240,354 276,330"/>
      <path class="flow" pathLength="100" d="M282,122 C300,200 300,262 276,330"/>
      <path class="flow" pathLength="100" d="M118,122 C160,98 240,98 282,122"/>
    </g>
    <g class="x x-reorg">
      <path class="link link--new" pathLength="100" d="M124,330 C176,262 226,190 282,122"/>
      <path class="flow" pathLength="100" d="M124,330 C176,262 226,190 282,122"/>
    </g>
    <g class="x x-fp">
      ${['dl', 'pp'].map((k) => {
        const p = k === 'dl' ? dlL : ppL;
        return `<g class="node beat"><circle cx="${p[0]}" cy="${p[1]}" r="16" fill="url(#bGlow)"/><circle class="core" cx="${p[0]}" cy="${p[1]}" r="4"/></g>
                <g class="node beat"><circle cx="${mx(p[0])}" cy="${p[1]}" r="20" fill="url(#bGlow)"/><circle class="core" cx="${mx(p[0])}" cy="${p[1]}" r="4.5"/></g>`;
      }).join('')}
    </g>

    <!-- Labels: axial -->
    ${label('x-orient', 200, 26, ['ANTERIOR'], { anchor: 'middle', tone: 't-muted' })}
    ${label('x-orient', 200, 450, ['POSTERIOR'], { anchor: 'middle', tone: 't-muted' })}
    ${label('x-orient-lr', 16, 246, ['L'], { tone: 't-muted' })}
    ${label('x-orient-lr', 384, 246, ['R'], { anchor: 'end', tone: 't-muted' })}
    ${label('x-lesion-label', 14, 30, ['Left MCA Occlusion', 'Ischemic Stroke Core'], { tone: 't-lesion', leader: [66, 50, 80, 188] })}
    ${label('x-brocaL-label', 14, 30, ['Left Broca’s area', 'damaged speech center'], { tone: 't-lesion', leader: [60, 50, 72, 156] })}
    ${label('x-brocaR-label', 386, 30, ['Right Broca’s area', 'recruited'], { anchor: 'end', tone: 't-glow', leader: [340, 50, 328, 152] })}
    ${label('x-motorR-label', 386, 300, ['Right motor cortex', '← left-hand tap'], { anchor: 'end', tone: 't-glow', leader: [330, 288, 280, 228] })}
    ${label('x-strip-label', 386, 300, ['Sensorimotor strip', 'driven by rhythm'], { anchor: 'end', tone: 't-glow', leader: [330, 288, 300, 244] })}
    ${label('x-fp-label', 200, 92, ['Frontal hubs'], { anchor: 'middle', tone: 't-glow' })}
    ${label('x-fp-label', 200, 382, ['Parietal hubs'], { anchor: 'middle', tone: 't-glow' })}
    ${label('x-reorg-label', 14, 30, ['Reorganized network', 'routes around the core'], { tone: 't-glow', leader: [70, 50, 150, 300] })}
  </g>

  <!-- ===================== SAGITTAL VIEW (PML) ===================== -->
  <g class="view view--sagittal" transform="translate(0 14)">
    <ellipse class="cbl" cx="306" cy="318" rx="52" ry="37"/>
    <path class="cbl-folia" d="M260,306 C290,294 324,294 354,306 M258,320 C290,310 324,310 357,320 M262,334 C292,326 322,326 352,334"/>
    <path class="stem" d="M236,278 C230,296 220,304 222,322 C224,338 232,344 236,360 L240,402 L262,402 C262,360 268,330 268,300 C268,290 266,282 262,276 Z"/>
    <path class="hemi" d="${CEREBRUM}"/>
    <g clip-path="url(#clipCere)"><path class="gyri" d="${gS}"/></g>
    <path class="cingulate" d="M132,214 C124,176 146,146 186,138 C226,130 270,134 300,150"/>
    <path class="cc" d="M152,208 C138,198 140,172 170,163 C206,153 252,153 284,167 C300,175 300,192 288,198"/>
    <ellipse class="thal" cx="238" cy="214" rx="22" ry="14"/>

    <!-- music input -->
    <g class="x x-song">
      <path class="link link--gold" pathLength="100" d="M80,70 C122,56 166,64 194,80"/>
      <path class="link link--gold" pathLength="100" d="M74,84 C96,116 116,148 134,174"/>
      <path class="flow flow--gold" pathLength="100" d="M80,70 C122,56 166,64 194,80"/>
      <path class="flow flow--gold" pathLength="100" d="M74,84 C96,116 116,148 134,174"/>
      <g class="song-note" transform="translate(44 50)">
        <circle cx="16" cy="20" r="22" fill="url(#bGold)"/>
        <path d="M13,28V10l14-3v16" fill="none" stroke="#F3D9A4" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
        <circle cx="10" cy="28" r="3.6" fill="#F3D9A4"/><circle cx="24" cy="25" r="3.6" fill="#F3D9A4"/>
      </g>
    </g>
    <g class="x x-acc"><path class="acc pulse-soft" d="M134,212 C126,178 146,150 184,140"/></g>
    <g class="x x-sma"><ellipse class="pulse" cx="206" cy="82" rx="34" ry="16" fill="url(#bGold)"/><ellipse class="sma-core" cx="206" cy="82" rx="16" ry="6"/></g>

    <g class="x x-limbic">
      <path class="link" pathLength="100" d="M140,196 C150,232 168,254 188,262"/>
      <path class="link" pathLength="100" d="M212,96 C236,150 244,210 232,252"/>
      <path class="flow" pathLength="100" d="M140,196 C150,232 168,254 188,262"/>
      <path class="flow" pathLength="100" d="M212,96 C236,150 244,210 232,252"/>
      <path class="hippo pulse-soft" d="M196,262 C214,252 240,250 262,258 C272,262 276,270 270,276"/>
      <circle class="amyg" cx="188" cy="262" r="8"/>
    </g>
    <g class="x x-da">
      <path class="link link--gold" pathLength="100" d="M248,290 C226,276 194,262 164,238"/>
      <path class="particles" pathLength="100" d="M248,290 C226,276 194,262 164,238"/>
      <path class="particles particles--b" pathLength="100" d="M248,290 C236,282 220,272 206,266"/>
      ${region('', 160, 236, 20, 'bGold')}
      <circle class="vta" cx="248" cy="290" r="6"/>
    </g>

    ${label('x-sag', 386, 18, ['MEDIAL VIEW'], { anchor: 'end', tone: 't-muted' })}
    ${label('x-sag', 14, 240, ['FRONT'], { tone: 't-muted' })}
    ${label('x-song', 78, 40, ['Familiar song'], { tone: 't-gold' })}
    ${label('x-sma', 246, 50, ['SMA'], { tone: 't-gold', leader: [252, 54, 222, 76] })}
    ${label('x-acc', 12, 136, ['Anterior', 'cingulate'], { tone: 't-gold', leader: [64, 150, 130, 186] })}
    ${label('x-limbic', 130, 352, ['Hippocampus &', 'limbic system'], { anchor: 'middle', tone: 't-glow', leader: [160, 338, 214, 262] })}
    ${label('x-da', 12, 300, ['Mesolimbic', 'dopamine ↑'], { tone: 't-gold', leader: [84, 296, 150, 244] })}
  </g>
</svg>`;
}

export function initBrain(root) {
  if (!root) return;
  const stage = root.querySelector('[data-brain-stage]');
  const cards = [...root.querySelectorAll('[data-mode-card]')];
  const replay = root.querySelector('[data-brain-replay]');
  stage.innerHTML = buildSVG();
  const svg = stage.querySelector('svg');

  // Render step lists
  for (const card of cards) {
    const key = card.dataset.modeCard;
    const ol = card.querySelector('[data-steps]');
    if (!ol) continue;
    ol.innerHTML = MODES[key].steps
      .map(
        (s, i) =>
          `<li><button type="button" class="step" data-step="${i + 1}"><span class="step__n num">${i + 1}</span><span class="step__t">${s}</span></button></li>`,
      )
      .join('');
    ol.addEventListener('click', (e) => {
      const b = e.target.closest('[data-step]');
      if (b) {
        cancel();
        setStep(Number(b.dataset.step));
      }
    });
  }

  let mode = 'baseline';
  let timers = [];
  const cancel = () => {
    timers.forEach(clearTimeout);
    timers = [];
  };

  const setStep = (n) => {
    for (let i = 1; i <= 4; i++) svg.classList.toggle(`s${i}`, i <= n);
    const card = cards.find((c) => c.dataset.modeCard === mode);
    card?.querySelectorAll('.step').forEach((b) => {
      const k = Number(b.dataset.step);
      b.classList.toggle('is-done', k < n);
      b.classList.toggle('is-current', k === n);
      b.setAttribute('aria-current', k === n ? 'step' : 'false');
    });
    stage.setAttribute('aria-label', `Schematic brain map. ${MODES[mode].label}`);
  };

  const play = () => {
    cancel();
    const m = MODES[mode];
    svg.classList.remove('m-baseline', 'm-pml', 'm-mit', 'm-mst');
    svg.classList.add(`m-${mode}`);
    svg.classList.toggle('v-sagittal', m.view === 'sagittal');
    replay.hidden = m.steps.length === 0;
    if (motion.reduced || m.steps.length === 0) {
      setStep(m.steps.length);
      return;
    }
    setStep(0);
    m.steps.forEach((_, i) => timers.push(setTimeout(() => setStep(i + 1), 380 + i * 1650)));
  };

  initSeg(root.querySelector('[data-seg="brain"]'), {
    onChange: (value) => {
      mode = value;
      swapPanels(cards, 'data-mode-card', value);
      play();
    },
  });
  replay.addEventListener('click', play);

  trackActive(root);
  play();
}
