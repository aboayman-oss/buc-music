// Interactive brain map: Stroke deficit · PML · MIT · Active MST.
// Built on real anatomical line art (credits in brain-art.js and brain-art-medial.js):
// a side view of the left hemisphere; for MIT it shrinks into the left half and a mirrored
// right hemisphere joins it, back to back, so both sides are seen at once; and a midline
// view for PML's deep structures, loaded on demand.
// States are pure CSS classes on the <svg>, so every transition is interruptible.
import { motion } from '../core/motion.js';
import { initSeg, swapPanels } from '../core/seg.js';
import { trackActive } from '../core/observe.js';
import { LATERAL as L } from './brain-art.js';

const MODES = {
  baseline: {
    view: 'lat',
    label: 'Side view of the left hemisphere: a clot blocks the left middle cerebral artery, leaving an ischemic core over the speech and motor areas.',
    steps: [],
  },
  pml: {
    view: 'med',
    label: 'Midline view: a familiar song activates the SMA and anterior cingulate, then the hippocampus and limbic system, boosting mesolimbic dopamine.',
    steps: [
      'A familiar song engages intact musical memory networks: SMA & anterior cingulate',
      'These activate the hippocampus & limbic system',
      'Boosting mesolimbic dopamine (VTA → nucleus accumbens)',
    ],
  },
  mit: {
    view: 'lat',
    label: 'Both hemispheres side by side: the damaged left Broca’s area blocks the usual speech route, so the intact right hemisphere takes over. Left-hand tapping drives the right motor cortex, the right auditory cortex hears the melody, the sung phrase travels the right arcuate pathway and the right Broca’s area is recruited for speech.',
    steps: [
      'The stroke has damaged left-hemisphere speech centers',
      'Phrases are sung on high/low pitches while the left hand taps each syllable',
      'The signal bypasses the damaged left side',
      'Right Broca’s area is recruited via neuroplasticity',
    ],
  },
  mst: {
    view: 'lat',
    label: 'Side view: rhythmic percussion drives the sensorimotor strip; frontal and parietal attention hubs lock to the beat and a new route forms around the damage.',
    steps: [
      'Active rhythm drives the sensorimotor strip in both hemispheres',
      'Frontal & parietal attention hubs lock to the beat',
      'Functional reorganization of frontoparietal attention networks',
    ],
  },
};

// ---- Figure: 1040 × 950. Labels live in a band above (y < 150) and below (y > 840)
// the art, so they can be large enough to read on a phone. ------------------------------
const W = 1040;
const H = 950;

// ---- Lateral art units (1024 × 731; front = left) -----------------------------------
const LAT_X = 10;
const LAT_Y = 120;
const lat = (x, y) => [LAT_X + x, LAT_Y + y];

// ---- MIT pair: both hemispheres side by side, back to back ---------------------------
// The art spans x 36-980 and y 47-712. The left side view shrinks into the left half
// (front at x = 10) and a mirrored right hemisphere sits beside it (front at x = 1030),
// their backs meeting at the midline, so the two Broca's areas mirror each other.
const PAIR_S = 0.527;
const PAIR_Y = 330;
const PAIR_LX = -9;
const PAIR_RX = 1049;
const MID = 520;
const pl = (x, y) => [+(PAIR_LX + x * PAIR_S).toFixed(1), +(PAIR_Y + y * PAIR_S).toFixed(1)];
const pr = (x, y) => [+(PAIR_RX - x * PAIR_S).toFixed(1), +(PAIR_Y + y * PAIR_S).toFixed(1)];
// One transform (origin 0 0) carries the full-size side view to its place in the pair.
const PAIR_T = `translate(${(PAIR_LX - LAT_X * PAIR_S).toFixed(2)}px, ${(PAIR_Y - LAT_Y * PAIR_S).toFixed(2)}px) scale(${PAIR_S})`;
/** Map every absolute "x,y" pair of a path into screen space. */
const mapPath = (d, f) => d.replace(/(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/g, (_, x, y) => f(+x, +y).join(','));

/** Smooth path through points (Catmull–Rom → cubic Bézier). */
function smooth(pts) {
  let d = `M${pts[0][0]},${pts[0][1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const [p0, p1, p2, p3] = [pts[i - 1] || pts[i], pts[i], pts[i + 1], pts[i + 2] || pts[i + 1]];
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${c1[0].toFixed(1)},${c1[1].toFixed(1)} ${c2[0].toFixed(1)},${c2[1].toFixed(1)} ${p2[0]},${p2[1]}`;
  }
  return d;
}

const CENTRAL = [[572, 55], [562, 81], [546, 98], [510, 111], [492, 130], [488, 169], [468, 221], [449, 260], [436, 312]];
const shift = (pts, dx, dy) => pts.map(([x, y]) => [x + dx, y + dy]);
const PRE = smooth(shift(CENTRAL, -27, -12)); // precentral gyrus: motor
const POST = smooth(shift(CENTRAL, 27, 12)); // postcentral gyrus: sensory

const TRUNK = 'M298,700C300,630 304,530 318,448';
const CLOT = [318, 448];
const BLOOD = 'M302,610C304,540 308,490 318,448'; // the visible flow, up to the clot
const BRANCHES = [
  'M336,462C318,416 282,364 214,312',
  'M340,456C352,396 356,318 326,232',
  'M350,448C400,384 432,292 444,196',
  'M360,440C448,378 520,290 566,204',
  'M372,446C470,398 586,352 690,300',
  'M368,458C468,452 590,432 712,402',
  'M356,470C426,500 528,520 632,510',
];
const ARCUATE = 'M590,352C628,296 566,246 482,252C410,258 352,290 300,344';
const SLF = 'M232,204C380,112 604,100 742,172';
const REORG = 'M232,204C292,150 330,138 402,138C482,138 540,104 620,114C684,122 722,146 742,172';
const HUB_F = [232, 204];
const HUB_P = [742, 172];
const HAND = [470, 124];
const BROCA_C = [290, 352];
const AUD_C = [492, 357];
const CORE_C = [346, 372];

// ---- Medial art units (295 × 326; front = left) -------------------------------------
const MED_S = 2.85;
const MED_X = 105;
const MED_Y = 140;
const m = (u, v) => [+(MED_X + u * MED_S).toFixed(1), +(MED_Y + v * MED_S).toFixed(1)];
const ACC = smooth([[122, 53], [96, 55], [74, 66], [63, 86], [64, 108], [72, 122]]);
const HIPPO = smooth([[128, 146], [150, 140], [174, 132], [196, 120], [206, 108]]);
const SMA_C = [112, 24];
const VTA_C = [153, 137];
const NACC_C = [103, 124];

// ---- Label bands ----------------------------------------------------------------------
const TOP = 84; // first baseline, top band
const BOT = 878; // first baseline, bottom band
const L_X = 14;
const R_X = W - 14;
const TOP_LEAD = 146; // leaders leave the top band here …
const BOT_LEAD = 838; // … and the bottom band here

function label(cls, x, y, lines, { anchor = 'start', tone = '', to } = {}) {
  const lead = to
    ? `<path class="leader" d="M${to[0]},${to[1]}L${to[2]},${to[3]}"/><circle class="leader-dot" cx="${to[2]}" cy="${to[3]}" r="7"/>`
    : '';
  const tspans = lines.map((t, i) => `<tspan x="${x}"${i ? ' dy="1.12em"' : ''}>${t}</tspan>`).join('');
  return `<g class="x lbl ${tone} ${cls}">${lead}<text x="${x}" y="${y}" text-anchor="${anchor}">${tspans}</text></g>`;
}
const tl = (cls, lines, tone, at) => label(cls, L_X, TOP, lines, { tone, to: at && [150, TOP_LEAD, ...at] });
const tr = (cls, lines, tone, at) => label(cls, R_X, TOP, lines, { anchor: 'end', tone, to: at && [890, TOP_LEAD, ...at] });
const bl = (cls, lines, tone, at) => label(cls, L_X, BOT, lines, { tone, to: at && [150, BOT_LEAD, ...at] });
const br = (cls, lines, tone, at) => label(cls, R_X, BOT, lines, { anchor: 'end', tone, to: at && [890, BOT_LEAD, ...at] });

function glowNode(cls, [x, y], r, grad = 'bGlow') {
  return `<g class="${cls}"><circle class="halo pulse" cx="${x}" cy="${y}" r="${r}" fill="url(#${grad})"/><circle class="core" cx="${x}" cy="${y}" r="11"/></g>`;
}

function buildSVG() {
  const R = L.regions;
  const [brx, bry] = BROCA_C;
  const hand = pr(...HAND);
  const ARC_AT = pr(599, 305); // a point on the right arcuate, near its back end
  const STEM = `<g class="art-stem">${L.stem.map((d, i) => `<path d="${d}"${i === 2 ? ' class="fill-only"' : ''}/>`).join('')}</g>`;
  const LINES = `<g class="art-lines"><path class="art-gyri" d="${L.gyri}"/><path class="art-sulci" d="${L.sulci}"/><path class="art-outline" d="${L.outline}"/></g>`;
  const sma = m(...SMA_C);
  const vta = m(...VTA_C);
  const nacc = m(...NACC_C);
  const songToSma = `M428,112C440,140 ${sma[0] - 60},${sma[1] - 30} ${sma[0] - 30},${sma[1] - 4}`;
  const songToAcc = `M70,160C96,260 230,300 ${m(94, 56).join(',')}`;
  const smaToHippo = `M${sma.join(',')}C${m(150, 46).join(',')} ${m(184, 80).join(',')} ${m(196, 118).join(',')}`;
  const accToAmyg = `M${m(66, 104).join(',')}C${m(80, 134).join(',')} ${m(106, 148).join(',')} ${m(126, 147).join(',')}`;
  const vtaToNacc = `M${vta.join(',')}C${m(138, 132).join(',')} ${m(120, 126).join(',')} ${nacc.join(',')}`;
  const vtaToPfc = `M${vta.join(',')}C${m(128, 112).join(',')} ${m(92, 96).join(',')} ${m(58, 82).join(',')}`;
  return `
<svg class="bsvg m-baseline" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">
  <defs>
    <radialGradient id="bHemi" cx="42%" cy="36%" r="78%">
      <stop offset="0" stop-color="#22557e"/><stop offset=".6" stop-color="#174468"/><stop offset="1" stop-color="#0e2e4b"/>
    </radialGradient>
    <radialGradient id="bGlow"><stop offset="0" stop-color="#8CF3F8" stop-opacity=".95"/><stop offset=".45" stop-color="#8CF3F8" stop-opacity=".32"/><stop offset="1" stop-color="#8CF3F8" stop-opacity="0"/></radialGradient>
    <radialGradient id="bGold"><stop offset="0" stop-color="#F3D9A4" stop-opacity=".95"/><stop offset=".45" stop-color="#E8C27A" stop-opacity=".35"/><stop offset="1" stop-color="#E8C27A" stop-opacity="0"/></radialGradient>
    <radialGradient id="bTerr"><stop offset="0" stop-color="#FF9E8F" stop-opacity=".26"/><stop offset=".7" stop-color="#FF9E8F" stop-opacity=".12"/><stop offset="1" stop-color="#FF9E8F" stop-opacity="0"/></radialGradient>
    <linearGradient id="bTrunk" gradientUnits="userSpaceOnUse" x1="0" y1="700" x2="0" y2="590"><stop offset="0" stop-color="#FF9E8F" stop-opacity="0"/><stop offset="1" stop-color="#FF9E8F" stop-opacity=".9"/></linearGradient>
    <radialGradient id="bCore"><stop offset="0" stop-color="#FF9E8F" stop-opacity=".8"/><stop offset=".55" stop-color="#FF9E8F" stop-opacity=".4"/><stop offset="1" stop-color="#FF9E8F" stop-opacity="0"/></radialGradient>
    <clipPath id="bClipCortex"><path d="${L.outline}"/></clipPath>
    <linearGradient id="bFade" x1="0" y1="0" x2="0" y2="1"><stop offset=".84" stop-color="#fff"/><stop offset=".93" stop-color="#fff" stop-opacity="0"/></linearGradient>
    <mask id="bMedFade" maskUnits="userSpaceOnUse" x="0" y="0" width="${W}" height="${H}"><rect width="${W}" height="${H}" fill="url(#bFade)"/></mask>
  </defs>

  <!-- ===================== LATERAL VIEW ===================== -->
  <g class="view view--lat">
    <!-- The left hemisphere: full size, or the left half of the MIT pair -->
    <g class="lat-main" style="--pair: ${PAIR_T}">
      <g transform="translate(${LAT_X} ${LAT_Y})">
        ${STEM}
        <path class="art-cortex" d="${L.outline}"/>

        <!-- Under the line art: territory, core, regions -->
        <g clip-path="url(#bClipCortex)">
          <ellipse class="x x-territory breathe" cx="430" cy="330" rx="440" ry="290" fill="url(#bTerr)"/>
          <path class="x x-broca-hurt" d="${R.broca}"/>
          <path class="x x-strip strip b-beat" d="${PRE}"/>
          <path class="x x-strip strip strip--post b-beat" d="${POST}"/>
          <ellipse class="x x-core breathe" cx="${CORE_C[0]}" cy="${CORE_C[1]}" rx="128" ry="100" fill="url(#bCore)"/>
        </g>

        ${LINES}

        <!-- Left MCA: blood stops at the clot; the branches beyond it carry nothing -->
        <g class="x x-mca">
          <g clip-path="url(#bClipCortex)">${BRANCHES.map((d) => `<path class="vessel vessel--dead" d="${d}"/>`).join('')}</g>
          <path class="vessel vessel--trunk" d="${TRUNK}"/>
          <path class="vflow" pathLength="100" d="${BLOOD}"/>
          <circle class="clot-halo pulse" cx="${CLOT[0]}" cy="${CLOT[1]}" r="34" fill="url(#bCore)"/>
          <circle class="clot" cx="${CLOT[0]}" cy="${CLOT[1]}" r="12"/>
        </g>

        <!-- MIT, left side: the usual speech route ends at the damaged Broca's area -->
        <path class="x x-arcL" pathLength="100" d="${ARCUATE}"/>
        <path class="x x-mark xmark" d="M${brx - 34},${bry - 34} l68,68 m0,-68 l-68,68"/>

        <!-- MST: frontoparietal attention network -->
        <g class="x x-fp">
          <path class="link" pathLength="100" d="${SLF}"/>
          <path class="flow" pathLength="100" d="${SLF}"/>
        </g>
        <g class="x x-reorg">
          <path class="link link--new" pathLength="100" d="${REORG}"/>
          <path class="flow flow--fast" pathLength="100" d="${REORG}"/>
          <circle class="core" cx="402" cy="138" r="9"/><circle class="core" cx="620" cy="114" r="9"/>
        </g>
        <g class="x x-fp">
          <g class="hub b-beat"><circle cx="${HUB_F[0]}" cy="${HUB_F[1]}" r="62" fill="url(#bGlow)"/><circle class="core" cx="${HUB_F[0]}" cy="${HUB_F[1]}" r="12"/></g>
          <g class="hub b-beat"><circle cx="${HUB_P[0]}" cy="${HUB_P[1]}" r="62" fill="url(#bGlow)"/><circle class="core" cx="${HUB_P[0]}" cy="${HUB_P[1]}" r="12"/></g>
        </g>
      </g>
    </g>

    <!-- MIT: the intact right hemisphere, mirrored, beside the left one -->
    <path class="x x-midline" d="M${MID},${PAIR_Y + 40}V${PAIR_Y + 330}"/>
    <g class="hemi-r">
      <g transform="translate(${PAIR_RX} ${PAIR_Y}) scale(${-PAIR_S} ${PAIR_S})">
        ${STEM}
        <path class="art-cortex" d="${L.outline}"/>
        <g clip-path="url(#bClipCortex)">
          <path class="x x-aud" d="${R.auditory}"/>
          <path class="x x-broca-new" d="${R.broca}"/>
        </g>
        ${LINES}
      </g>
      <!-- Activity is drawn at screen scale, so glows and lines keep their weight -->
      <g class="x x-aud-glow">${glowNode('', pr(...AUD_C), 64)}</g>
      <g class="x x-arc">
        <path class="link" pathLength="100" d="${mapPath(ARCUATE, pr)}"/>
        <path class="flow" pathLength="100" d="${mapPath(ARCUATE, pr)}"/>
      </g>
      <g class="x x-hand">
        <circle class="halo pulse" cx="${hand[0]}" cy="${hand[1]}" r="54" fill="url(#bGlow)"/>
        <circle class="tap-ring" cx="${hand[0]}" cy="${hand[1]}" r="18"/>
        <circle class="core" cx="${hand[0]}" cy="${hand[1]}" r="11"/>
      </g>
      <g class="x x-broca-glow">${glowNode('', pr(...BROCA_C), 92)}</g>
    </g>

    <!-- Labels sit outside the art, so text is never mirrored or scaled -->
    ${label('x-side-l', L_X, 34, ['← FRONT · LEFT HEMISPHERE, SIDE VIEW'], { tone: 't-muted' })}
    ${label('x-pair', L_X, 34, ['← LEFT HEMISPHERE'], { tone: 't-muted' })}
    ${label('x-pair', R_X, 34, ['RIGHT HEMISPHERE →'], { anchor: 'end', tone: 't-muted' })}

    ${tl('x-core-label', ['Ischemic stroke core', 'speech &amp; motor areas'], 't-lesion', lat(CORE_C[0] - 20, CORE_C[1] - 30))}
    ${bl('x-clot-label', ['Left MCA occlusion', 'a clot blocks the artery'], 't-lesion', lat(CLOT[0] - 6, CLOT[1] + 14))}

    ${tl('x-brocaL-label', ['Left Broca’s area', 'damaged speech centre'], 't-lesion', pl(brx + 10, bry - 62))}
    ${tr('x-brocaR-label', ['Right Broca’s area', 'recruited for speech'], 't-glow', pr(brx + 10, bry - 62))}
    ${label('x-hand-label', MID, 212, ['Right motor cortex', 'moves the tapping left hand'], { anchor: 'middle', tone: 't-glow', to: [716, 270, hand[0], hand[1] - 4] })}
    ${label('x-arc-label', L_X, BOT, ['Right arcuate pathway', 'carries the sung phrase'], { tone: 't-glow', to: [420, BOT_LEAD, ...ARC_AT] })}
    ${br('x-aud-label', ['Right auditory cortex', 'hears the melody'], 't-glow', pr(AUD_C[0], AUD_C[1] + 16))}

    ${tr('x-strip-label', ['Sensorimotor strip', 'pulses with the beat'], 't-glow', lat(519, 86))}
    ${tl('x-hubF-label', ['Frontal hub'], 't-glow', lat(HUB_F[0] - 24, HUB_F[1] - 30))}
    ${br('x-hubP-label', ['Parietal hub'], 't-glow', lat(HUB_P[0] + 20, HUB_P[1] + 26))}
    ${bl('x-reorg-label', ['New route', 'around the damage'], 't-glow', lat(402, 146))}
  </g>

  <!-- ===================== MEDIAL VIEW (PML) ===================== -->
  <g class="view view--med">
    <g class="med-art" data-med-art mask="url(#bMedFade)"></g>
    <g class="med-over" transform="translate(${MED_X} ${MED_Y}) scale(${MED_S})">
      <g class="x x-acc"><path class="acc pulse-soft" d="${ACC}"/></g>
      <g class="x x-limbic"><path class="hippo-ghost" d="${HIPPO}"/><path class="hippo pulse-soft" d="${HIPPO}"/><circle class="amyg" cx="126" cy="147" r="4"/></g>
    </g>

    <g class="x x-song">
      <path class="link link--gold" pathLength="100" d="${songToSma}"/>
      <path class="link link--gold" pathLength="100" d="${songToAcc}"/>
      <path class="flow flow--gold" pathLength="100" d="${songToSma}"/>
      <path class="flow flow--gold" pathLength="100" d="${songToAcc}"/>
      <g transform="translate(26 50)"><g class="song-note">
        <circle cx="44" cy="48" r="60" fill="url(#bGold)"/>
        <path d="M33,74V26l38-9v44" fill="none" stroke="#F3D9A4" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
        <circle cx="24" cy="74" r="10" fill="#F3D9A4"/><circle cx="62" cy="64" r="10" fill="#F3D9A4"/>
      </g></g>
    </g>
    <g class="x x-sma"><ellipse class="pulse" cx="${sma[0]}" cy="${sma[1]}" rx="96" ry="42" fill="url(#bGold)"/><ellipse class="sma-core" cx="${sma[0]}" cy="${sma[1]}" rx="38" ry="14"/></g>

    <g class="x x-limbic">
      <path class="link" pathLength="100" d="${smaToHippo}"/>
      <path class="link" pathLength="100" d="${accToAmyg}"/>
      <path class="flow" pathLength="100" d="${smaToHippo}"/>
      <path class="flow" pathLength="100" d="${accToAmyg}"/>
    </g>
    <g class="x x-da">
      <path class="link link--gold" pathLength="100" d="${vtaToNacc}"/>
      <path class="particles" pathLength="100" d="${vtaToNacc}"/>
      <path class="particles particles--b" pathLength="100" d="${vtaToPfc}"/>
      ${glowNode('nacc', nacc, 74, 'bGold')}
      <circle class="vta" cx="${vta[0]}" cy="${vta[1]}" r="14"/>
    </g>

    ${label('x-med', L_X, 34, ['← FRONT · MIDLINE VIEW'], { tone: 't-muted' })}
    ${label('x-song', 150, 118, ['Familiar song'], { tone: 't-gold' })}
    <g class="x x-sma lbl t-gold"><path class="leader" d="M${590},${TOP_LEAD}L${m(64, 100).join(',')}"/><circle class="leader-dot" cx="${m(64, 100)[0]}" cy="${m(64, 100)[1]}" r="7"/></g>
    ${tr('x-sma', ['SMA &amp; anterior cingulate', 'music memory, still intact'], 't-gold', [sma[0] + 34, sma[1] - 10])}
    ${br('x-limbic', ['Hippocampus', '&amp; limbic system'], 't-glow', m(192, 118))}
    ${bl('x-da', ['Dopamine ↑', 'VTA → nucleus accumbens'], 't-gold', m(124, 128))}
  </g>
</svg>`;
}

// The midline art is ~34 KB gzipped: fetch it once the map is near, never up front.
let medial = null;
function loadMedial(svg) {
  medial ||= import('./brain-art-medial.js').then(({ MEDIAL: M }) => {
    const host = svg.querySelector('[data-med-art]');
    host.innerHTML = `<g transform="translate(${MED_X} ${MED_Y}) scale(${MED_S})">${M.fields
      .map((d, i) => `<path class="med-field med-field--${i}" d="${d}"/>`)
      .join('')}<path class="med-lines" d="${M.lines}"/></g>`;
    svg.classList.add('has-medial');
  });
  return medial;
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
    stage.setAttribute('aria-label', `Brain map. ${MODES[mode].label}`);
  };

  const play = () => {
    cancel();
    const md = MODES[mode];
    svg.classList.remove('m-baseline', 'm-pml', 'm-mit', 'm-mst');
    svg.classList.add(`m-${mode}`);
    svg.classList.toggle('v-med', md.view === 'med');
    if (md.view === 'med') loadMedial(svg).catch(() => {});
    replay.hidden = md.steps.length === 0;
    if (motion.reduced || md.steps.length === 0) {
      setStep(md.steps.length);
      return;
    }
    setStep(0);
    md.steps.forEach((_, i) => timers.push(setTimeout(() => setStep(i + 1), 380 + i * 1900)));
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
  // Warm the midline art once the map is in view, so PML opens without a wait.
  const warm = () => {
    const go = () => loadMedial(svg).catch(() => {});
    if ('requestIdleCallback' in window) requestIdleCallback(go, { timeout: 2500 });
    else setTimeout(go, 600);
  };
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        io.disconnect();
        warm();
      }
    });
    io.observe(root);
  } else {
    warm();
  }
  play();
}
