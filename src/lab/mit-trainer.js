// Demo B · Melodic Intonation Therapy trainer with a left-hand tap pad.
import * as audio from '../audio/engine.js';
import { loadKit, pick } from '../audio/percussion.js';
import { hit } from '../audio/instruments.js';
import { singPhrase, PHRASES } from '../audio/voice.js';
import { initSeg } from '../core/seg.js';
import { motion } from '../core/motion.js';
import { initCoach, keepInView } from './coach.js';

const SVGNS = 'http://www.w3.org/2000/svg';
const CHECK =
  '<svg class="check-draw" viewBox="0 0 52 52" aria-hidden="true"><circle cx="26" cy="26" r="23"/><path d="M15 27l7 7 15-15"/></svg>';

// Two pitches a minor third apart (Norton et al. 2009: e.g. middle C and the A below).
const VOICES = {
  low: { low: 220.0, high: 261.63, scale: 1 }, // A3 / C4
  high: { low: 293.66, high: 349.23, scale: 1.14 }, // D4 / F4
};

const STAGES = {
  1: { label: 'Listen', sylDur: 1.0, scored: false, hint: 'Step 1: press play and listen. Watch which syllables go high; the pad shows the therapist’s taps.' },
  2: { label: 'Sing & tap', sylDur: 1.0, scored: true, hint: 'Step 2: after two count-in taps, tap the pad once as each syllable begins. Sing along if you like.' },
  3: { label: 'Voice fades', sylDur: 1.0, scored: true, hint: 'Step 3: the voice fades out partway. Keep tapping, and singing, on your own.' },
  4: { label: 'Speech', sylDur: 0.5, scored: true, hint: 'Step 4: faster and closer to normal speech. Keep one tap per syllable.' },
};

export function initMIT(root) {
  if (!root) return;
  const $ = (s) => root.querySelector(s);
  const svg = $('[data-contour]');
  const playBtn = $('[data-mit-play]');
  const playLabel = $('[data-mit-play-label]');
  const hint = $('[data-mit-hint]');
  const pad = $('[data-tap-pad]');
  const padSub = $('[data-tap-sub]');
  const brain = $('[data-minibrain]');
  const score = $('[data-mit-score]');
  const steps = [...root.querySelectorAll('[data-stage]')];
  const work = $('[data-work]');

  let phraseKey = 'water';
  let stage = 1;
  let voiceKey = 'low';
  let run = null; // the performance in progress
  let kit = null;
  let release = null;
  let nodes = []; // contour nodes per syllable

  if (!audio.audioSupported) {
    playBtn.disabled = true;
    playLabel.textContent = 'Audio unavailable';
  }

  // ---- Contour ------------------------------------------------------------
  function buildContour() {
    const ph = PHRASES[phraseKey];
    const n = ph.syl.length;
    const W = 360;
    const H = 168;
    const x0 = 64;
    const x1 = W - 26;
    const yHi = 46;
    const yLo = 104;
    const xs = ph.syl.map((_, i) => (n === 1 ? (x0 + x1) / 2 : x0 + ((x1 - x0) * i) / (n - 1)));
    const ys = ph.syl.map((s) => (s.hi ? yHi : yLo));
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.setAttribute(
      'aria-label',
      `Pitch contour for “${ph.label}”: ${ph.syl.map((s) => `${s.text} ${s.hi ? 'high' : 'low'}`).join(', ')}.`,
    );
    let d = `M${xs[0]},${ys[0]}`;
    for (let i = 1; i < n; i++) {
      const mx = (xs[i - 1] + xs[i]) / 2;
      d += ` C${mx},${ys[i - 1]} ${mx},${ys[i]} ${xs[i]},${ys[i]}`;
    }
    svg.innerHTML = `
      <line class="ct-staff" x1="${x0 - 18}" x2="${W - 8}" y1="${yHi}" y2="${yHi}"/>
      <line class="ct-staff" x1="${x0 - 18}" x2="${W - 8}" y1="${yLo}" y2="${yLo}"/>
      <text class="ct-lbl" x="6" y="${yHi + 4}">HIGH</text>
      <text class="ct-lbl" x="6" y="${yLo + 4}">LOW</text>
      <path class="ct-path" d="${d}" pathLength="100"/>
      <path class="ct-path ct-path--on" d="${d}" pathLength="100" data-ct-progress/>
    `;
    nodes = ph.syl.map((s, i) => {
      const g = document.createElementNS(SVGNS, 'g');
      g.setAttribute('class', `ct-node${s.hi ? ' is-hi' : ''}`);
      g.style.setProperty('--d', i);
      g.innerHTML = `<circle class="ct-halo" cx="${xs[i]}" cy="${ys[i]}" r="20"/><circle class="ct-dot" cx="${xs[i]}" cy="${ys[i]}" r="11"/><text class="ct-syl" x="${xs[i]}" y="${H - 16}">${s.text}</text><circle class="ct-tap" cx="${xs[i]}" cy="${H - 6}" r="3.2"/>`;
      svg.appendChild(g);
      return g;
    });
    svg.classList.remove('is-built');
    requestAnimationFrame(() => svg.classList.add('is-built'));
  }

  function setActive(i, progress) {
    nodes.forEach((g, k) => {
      g.classList.toggle('is-on', k === i);
      g.classList.toggle('is-done', k < i);
    });
    const p = svg.querySelector('[data-ct-progress]');
    if (p) p.style.strokeDashoffset = String(100 - progress * 100);
  }

  // ---- Stage selection --------------------------------------------------------
  function setStage(n) {
    stage = n;
    steps.forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.stage) === n)));
    playLabel.textContent = `Play step ${n}`;
    hint.textContent = STAGES[n].hint;
    padSub.textContent = STAGES[n].scored ? 'Tap once per syllable' : 'The therapist taps here';
    playBtn.setAttribute('aria-label', `Play step ${n}: ${STAGES[n].label}`);
    root.dataset.stage = n;
  }
  steps.forEach((b) =>
    b.addEventListener('click', () => {
      stopRun();
      setStage(Number(b.dataset.stage));
      score.hidden = true;
    }),
  );

  initSeg($('[data-seg="phrase"]'), {
    onChange(v) {
      stopRun();
      phraseKey = v;
      score.hidden = true;
      buildContour();
    },
  });
  initSeg($('[data-seg="pitch"]'), {
    onChange(v) {
      voiceKey = v;
    },
  });

  // ---- Tap pad --------------------------------------------------------------------
  function flash() {
    if (!motion.reduced) {
      pad.animate(
        [
          { transform: 'scale(0.93, 0.9)' },
          { transform: 'scale(1.03, 1.04)', offset: 0.45 },
          { transform: 'scale(1)' },
        ],
        { duration: 170, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' },
      );
    }
    pad.classList.remove('is-hit');
    void pad.offsetWidth;
    pad.classList.add('is-hit');
    brain.classList.remove('is-tap');
    void brain.getBoundingClientRect();
    brain.classList.add('is-tap');
  }

  function thump(when, gain = 0.8) {
    const ctx = audio.getCtx();
    if (!ctx || !kit) return;
    hit(ctx, audio.getMaster(), pick(kit, 'tap'), when, { gain });
  }

  function userTap(e) {
    audio.unlock();
    audio.touch();
    flash();
    if (navigator.vibrate) navigator.vibrate(12);
    const ctx = audio.getCtx();
    if (kit && ctx && audio.isRunning()) thump(ctx.currentTime, 0.75);
    if (run && STAGES[run.stage].scored && ctx) {
      run.taps.push(audio.eventToAudioTime(e.timeStamp));
      markTap(run, run.taps[run.taps.length - 1]);
    }
  }
  pad.addEventListener('pointerdown', (e) => {
    if (e.button > 0) return;
    userTap(e);
  });
  pad.addEventListener('keydown', (e) => {
    if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
      e.preventDefault();
      userTap(e);
    }
  });
  // Desktop: the F key sits under the left hand.
  window.addEventListener('keydown', (e) => {
    if (!run || e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === 'f' || e.key === 'F') {
      const t = e.target;
      if (t instanceof HTMLElement && (t.isContentEditable || /input|textarea|select/i.test(t.tagName))) return;
      userTap(e);
    }
  });
  if (!kit) loadKit().then((k) => (kit = k)).catch(() => {});

  // Live feedback: light the syllable's tap dot the moment a tap lands near it.
  function markTap(r, t) {
    const win = r.sylDur * 0.36;
    let best = -1;
    let bestD = Infinity;
    r.onsets.forEach((o, i) => {
      const d = Math.abs(t - o);
      if (d < bestD && d <= win && !r.hits[i]) {
        bestD = d;
        best = i;
      }
    });
    if (best >= 0) {
      r.hits[best] = true;
      nodes[best]?.classList.add('is-tapped');
    }
  }

  // ---- Performance ------------------------------------------------------------------
  let startSeq = 0;
  async function start() {
    const ctx = audio.unlock();
    if (!ctx) return;
    stopRun();
    score.hidden = true;
    const seq = ++startSeq;
    try {
      kit = kit || (await loadKit());
    } catch (err) {
      console.error('[mit]', err);
    }
    if (seq !== startSeq || run) return; // a newer tap took over while the kit loaded
    const st = STAGES[stage];
    const v = VOICES[voiceKey];
    const phrase = PHRASES[phraseKey];
    const n = phrase.syl.length;
    const lead = st.scored ? 2 : 0; // two soft count-in taps before the user joins
    const t0 = ctx.currentTime + 0.35 + lead * st.sylDur;
    const opts = {
      t0,
      sylDur: st.sylDur,
      low: v.low,
      high: v.high,
      scale: v.scale,
      vibrato: stage === 4 ? 0 : 22,
    };
    if (stage === 3) {
      // Support fades: full voice on the first syllable, then gone.
      opts.support = phrase.syl.map((_, i) => Math.max(0, 1 - i * (n > 4 ? 0.5 : 0.6)));
    }
    if (stage === 4) {
      // Narrower, speech-like intonation with a falling end.
      opts.high = v.low * Math.pow(2, 2 / 12);
      opts.glide = 0.06;
      opts.fall = 2;
    }
    nodes.forEach((g) => g.classList.remove('is-tapped', 'is-missed'));

    const voiceOut = ctx.createGain();
    voiceOut.gain.value = 0.9;
    voiceOut.connect(audio.getMaster());
    const sung = singPhrase(ctx, voiceOut, phrase, opts);

    // Count-in (stages 2–4) and the therapist's taps (stage 1).
    for (let i = 0; i < lead; i++) thump(t0 - (lead - i) * st.sylDur, 0.45);
    if (!st.scored) sung.onsets.forEach((t) => thump(t, 0.7));

    const r = {
      stage,
      sylDur: st.sylDur,
      onsets: sung.onsets,
      starts: sung.starts,
      ends: sung.ends,
      end: sung.end,
      taps: [],
      hits: new Array(n).fill(false),
      sung,
      voiceOut,
      autoTaps: !st.scored ? sung.onsets.slice() : [],
      raf: 0,
      lead,
      countIn: Array.from({ length: lead }, (_, i) => t0 - (lead - i) * st.sylDur),
    };
    run = r;
    keepInView(work);
    release = audio.claim('mit', () => stopRun(true));
    root.classList.add('is-running');
    playLabel.textContent = 'Stop';
    hint.textContent = st.scored ? 'Ready… tap as each syllable begins.' : STAGES[stage].hint;
    loop(r);
  }

  function loop(r) {
    const ctx = audio.getCtx();
    const tick = () => {
      if (run !== r) return;
      const now = ctx.currentTime - audio.outputLatency();
      // Visual auto-taps for the therapist, and count-in pulses.
      while (r.autoTaps.length && r.autoTaps[0] <= now) {
        r.autoTaps.shift();
        flash();
      }
      while (r.countIn.length && r.countIn[0] <= now) {
        r.countIn.shift();
        pad.classList.remove('is-cue');
        void pad.offsetWidth;
        pad.classList.add('is-cue');
      }
      let i = -1;
      for (let k = 0; k < r.starts.length; k++) if (now >= r.starts[k] - 0.02) i = k;
      const first = r.starts[0];
      const total = r.ends[r.ends.length - 1] - first;
      const progress = Math.min(1, Math.max(0, (now - first) / total));
      setActive(now > r.ends[r.ends.length - 1] ? -1 : i, progress);
      if (now > r.end + 0.35) {
        finish(r);
        return;
      }
      r.raf = requestAnimationFrame(tick);
    };
    r.raf = requestAnimationFrame(tick);
  }

  function finish(r) {
    cancelAnimationFrame(r.raf);
    run = null;
    release?.();
    release = null;
    root.classList.remove('is-running');
    playLabel.textContent = `Play step ${stage}`;
    setActive(-1, 1);
    if (!STAGES[r.stage].scored) {
      // Guide straight into the first active step.
      hint.textContent = 'Your turn next: tap the pad on each syllable.';
      score.innerHTML = `
        <div class="result__body">
          <p class="result__big">Your turn <span>step 2: sing &amp; tap</span></p>
          <p>The same phrase plays after two count-in taps. Tap the pad once as each syllable begins.</p>
          <div class="result__actions">
            <button class="btn btn--primary btn--sm" type="button" data-next><svg class="ico ico--fill" aria-hidden="true"><use href="#i-play"/></svg> Start step 2</button>
            <button class="btn btn--ghost btn--sm" type="button" data-again><svg class="ico" aria-hidden="true"><use href="#i-replay"/></svg> Hear it again</button>
          </div>
        </div>`;
      score.hidden = false;
      score.classList.remove('is-good');
      score.querySelector('[data-again]').addEventListener('click', start);
      score.querySelector('[data-next]').addEventListener('click', () => {
        setStage(2);
        score.hidden = true;
        start();
      });
      return;
    }
    const n = r.onsets.length;
    const got = r.hits.filter(Boolean).length;
    nodes.forEach((g, i) => g.classList.toggle('is-missed', !r.hits[i]));
    const perfect = got === n;
    const good = got >= n - 1;
    const next = r.stage < 4 ? `<button class="btn btn--ghost btn--sm" type="button" data-next>Next: step ${r.stage + 1} <svg class="ico" aria-hidden="true"><use href="#i-arrow"/></svg></button>` : '';
    const big =
      r.taps.length === 0
        ? 'Your turn <span>tap along next time</span>'
        : `${got} of ${n} <span>syllables tapped in time</span>`;
    score.innerHTML = `
      ${good ? CHECK : ''}
      <div class="result__body">
        <p class="result__big">${big}</p>
        <p>${
          perfect
            ? 'Every syllable paired with a tap. That one-tap-per-syllable pacing is what MIT pairs with the melody.'
            : good
              ? 'Nearly there. Aim each tap at the start of the vowel.'
              : r.taps.length === 0
                ? 'No taps reached the pad this time. Tap the left-hand pad as each syllable begins.'
                : 'Tap once as each syllable begins: the dots under the words show which landed.'
        }</p>
        <div class="result__actions">
          <button class="btn btn--primary btn--sm" type="button" data-again><svg class="ico" aria-hidden="true"><use href="#i-replay"/></svg> Again</button>
          ${next}
        </div>
      </div>`;
    score.hidden = false;
    score.classList.toggle('is-good', good);
    hint.textContent = perfect ? 'Well done.' : STAGES[stage].hint;
    score.querySelector('[data-again]').addEventListener('click', start);
    score.querySelector('[data-next]')?.addEventListener('click', () => {
      setStage(r.stage + 1);
      score.hidden = true;
      start();
    });
  }

  function stopRun(fromClaim = false) {
    const r = run;
    if (!r) return;
    run = null;
    cancelAnimationFrame(r.raf);
    r.sung.stop(0.06);
    setTimeout(() => r.voiceOut.disconnect(), 200);
    if (!fromClaim) release?.();
    release = null;
    root.classList.remove('is-running');
    playLabel.textContent = `Play step ${stage}`;
    setActive(-1, 0);
  }

  // A stop within 350 ms of a start is an accidental double tap, not a decision.
  let pressedAt = -1e9;
  playBtn.addEventListener('click', () => {
    const now = performance.now();
    if (run && now - pressedAt < 350) return;
    pressedAt = now;
    if (run) stopRun();
    else start();
  });

  buildContour();
  setStage(1);
  initCoach(work, {
    key: 'buc-mit-intro-seen',
    onOpen() {
      stopRun();
      score.hidden = true;
    },
    onStart() {
      setStage(1);
      start();
    },
  });
}
