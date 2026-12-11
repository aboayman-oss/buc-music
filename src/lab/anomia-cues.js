// Case exercise · Anomia word-finding & cue trainer.
// A least-to-most cueing hierarchy: semantic → phonemic → melodic (the word sung on
// MIT's two pitches with a tap per syllable). The trainer records which cue unlocked
// each word, a "cue profile", rather than scoring right or wrong.
import * as audio from '../audio/engine.js';
import { loadKit, pick as pickHit } from '../audio/percussion.js';
import { hit } from '../audio/instruments.js';
import { singPhrase } from '../audio/voice.js';
import { initSeg } from '../core/seg.js';
import { artSVG } from './art.js';

const CHECK =
  '<svg class="check-draw" viewBox="0 0 52 52" aria-hidden="true"><circle cx="26" cy="26" r="23"/><path d="M15 27l7 7 15-15"/></svg>';

// Syllables: stressed = high pitch, as in MIT. Phonemes use the formant voice's symbols.
const WORDS = {
  telephone: {
    art: 'phone',
    sem: 'You use it to call your family.',
    syl: [
      { text: 'tel', hi: true, on: 't', v: ['E'] },
      { text: 'e', hi: false, on: 'l', v: ['schwa'] },
      { text: 'phone', hi: false, on: 'f', v: ['O', 'U'], coda: ['n'] },
    ],
  },
  kettle: {
    art: 'kettle',
    sem: 'You boil water in it to make tea.',
    syl: [
      { text: 'ket', hi: true, on: 'k', v: ['E'], coda: ['T'] },
      { text: 'tle', hi: false, on: 't', v: ['schwa'], coda: ['L'] },
    ],
  },
  glasses: {
    art: 'glasses',
    sem: 'You wear them to read or to see clearly.',
    syl: [
      { text: 'glass', hi: true, on: ['g', 'l'], v: ['ae'], coda: ['s'] },
      { text: 'es', hi: false, v: ['I'], coda: ['z'] },
    ],
  },
  umbrella: {
    art: 'umbrella',
    sem: 'You open it to stay dry in the rain.',
    syl: [
      { text: 'um', hi: false, v: ['schwa'], coda: ['m'] },
      { text: 'brel', hi: true, on: ['b', 'r'], v: ['E'] },
      { text: 'la', hi: false, on: 'l', v: ['schwa'] },
    ],
  },
  scissors: {
    art: 'scissors',
    sem: 'You use them to cut paper or cloth.',
    syl: [
      { text: 'scis', hi: true, on: 's', v: ['I'] },
      { text: 'sors', hi: false, on: 'z', v: ['er'], coda: ['z'] },
    ],
  },
  metronome: {
    art: 'metronome',
    sem: 'Musicians use it to keep a steady beat. It ticks back and forth.',
    syl: [
      { text: 'met', hi: true, on: 'm', v: ['E'], coda: ['T'] },
      { text: 'ro', hi: false, on: ['t', 'r'], v: ['schwa'] },
      { text: 'nome', hi: false, on: 'n', v: ['O', 'U'], coda: ['m'] },
    ],
  },
  tambourine: {
    art: 'tambourine',
    sem: 'A small hand drum with metal jingles around the rim. You shake or strike it.',
    syl: [
      { text: 'tam', hi: false, on: 't', v: ['ae'], coda: ['m'] },
      { text: 'bou', hi: false, on: 'b', v: ['schwa'] },
      { text: 'rine', hi: true, on: 'r', v: ['i'], coda: ['n'] },
    ],
  },
  harmonica: {
    art: 'harmonica',
    sem: 'A small instrument you blow into, often heard in blues and folk music.',
    syl: [
      { text: 'har', hi: false, on: 'h', v: ['A'], coda: ['r'] },
      { text: 'mon', hi: true, on: 'm', v: ['A'], coda: ['n'] },
      { text: 'i', hi: false, v: ['I'] },
      { text: 'ca', hi: false, on: 'k', v: ['schwa'] },
    ],
  },
  accordion: {
    art: 'accordion',
    sem: 'You squeeze its folded bellows in and out while pressing keys.',
    syl: [
      { text: 'ac', hi: false, v: ['schwa'] },
      { text: 'cor', hi: true, on: 'k', v: ['O'], coda: ['r'] },
      { text: 'di', hi: false, on: 'd', v: ['i'] },
      { text: 'on', hi: false, v: ['schwa'], coda: ['n'] },
    ],
  },
  xylophone: {
    art: 'xylophone',
    sem: 'Wooden bars you strike with mallets. Each bar plays a different note.',
    syl: [
      { text: 'xy', hi: true, on: 'z', v: ['a', 'I'] },
      { text: 'lo', hi: false, on: 'l', v: ['schwa'] },
      { text: 'phone', hi: false, on: 'f', v: ['O', 'U'], coda: ['n'] },
    ],
  },
};

const SETS = {
  everyday: ['telephone', 'kettle', 'glasses', 'umbrella', 'scissors'],
  music: ['metronome', 'tambourine', 'harmonica', 'accordion', 'xylophone'],
};

const LEVELS = ['none', 'semantic', 'phonemic', 'melodic', 'shown'];
const LEVEL_LABEL = {
  none: 'No cue needed',
  semantic: 'Meaning cue',
  phonemic: 'Sound cue',
  melodic: 'Melodic cue',
  shown: 'Shown the word',
};
const FOUND_WITH = {
  none: 'Found with <strong>no cue</strong>.',
  semantic: 'Unlocked by the <strong>meaning (semantic) cue</strong>.',
  phonemic: 'Unlocked by the <strong>first-sound (phonemic) cue</strong>.',
  melodic: 'Unlocked by the <strong>melodic cue</strong>.',
  shown: 'The word was shown. That happens: some words stay out of reach even with every cue.',
};

const SYL_DUR = 0.62;

export function initAnomia(root) {
  if (!root) return;
  const $ = (s) => root.querySelector(s);
  const pic = $('[data-an-pic]');
  const progress = $('[data-an-progress]');
  const cues = $('[data-an-cues]');
  const cueSem = $('[data-cue="semantic"]');
  const cuePho = $('[data-cue="phonemic"]');
  const cueMel = $('[data-cue="melodic"]');
  const semText = $('[data-an-sem]');
  const phoTiles = $('[data-an-pho]');
  const phoText = $('[data-an-pho-text]');
  const melTiles = $('[data-an-mel]');
  const singBtn = $('[data-an-sing]');
  const answer = $('[data-an-answer]');
  const gotBtn = $('[data-an-got]');
  const cueBtn = $('[data-an-cue]');
  const cueLabel = $('[data-an-cue-label]');
  const nextBtn = $('[data-an-next]');
  const nextLabel = $('[data-an-next-label]');
  const actions = $('[data-an-actions]');
  const result = $('[data-an-result]');
  const prompt = $('[data-an-prompt]');

  let setKey = 'everyday';
  let idx = 0;
  let level = 0; // 0 = picture only, 1 semantic, 2 phonemic, 3 melodic
  let log = [];
  let kit = null;
  let release = null;
  let singing = null;
  let singSeq = 0; // bumps on every start/stop so a sing() waiting on the kit can't start late

  initSeg($('[data-seg="an-set"]'), {
    onChange: (v) => {
      setKey = v;
      restart();
    },
  });

  const word = () => WORDS[SETS[setKey][idx]];

  function tiles(el, w, mode) {
    el.innerHTML = w.syl
      .map((s, i) => {
        const shown = mode === 'all' || (mode === 'first' && i === 0);
        return `<span class="syl ${s.hi ? 'syl--hi' : 'syl--lo'}" data-i="${i}"><span class="syl__t">${shown ? s.text : '&nbsp;'.repeat(Math.max(2, s.text.length))}</span></span>`;
      })
      .join('');
  }

  function renderProgress() {
    progress.innerHTML = SETS[setKey]
      .map((k, i) => {
        const done = log[i];
        const state = done ? `is-done lvl-${done}` : i === idx ? 'is-now' : '';
        return `<li class="${state}" aria-label="Word ${i + 1}${done ? `: ${LEVEL_LABEL[done]}` : ''}"></li>`;
      })
      .join('');
  }

  function show() {
    stopSinging();
    level = 0;
    const w = word();
    pic.innerHTML = artSVG(w.art, 'an-art');
    pic.classList.remove('is-in');
    void pic.offsetWidth;
    pic.classList.add('is-in');
    pic.setAttribute('aria-label', `Picture ${idx + 1} of ${SETS[setKey].length}`);
    semText.textContent = w.sem;
    const first = w.syl[0].text;
    const n = w.syl.length;
    phoText.innerHTML = `It starts with <strong>“${first}…”</strong> and has ${n} syllables.`;
    tiles(phoTiles, w, 'first');
    tiles(melTiles, w, 'all');
    [cueSem, cuePho, cueMel].forEach((c) => (c.hidden = true));
    answer.hidden = true;
    answer.innerHTML = '';
    actions.hidden = false;
    nextBtn.hidden = true;
    result.hidden = true;
    cues.hidden = false;
    cueLabel.textContent = 'Give me a cue';
    prompt.textContent = 'What is this called? Say it aloud or in your head.';
    renderProgress();
  }

  function restart() {
    idx = 0;
    log = [];
    show();
  }

  function nextCue() {
    if (level >= 3) {
      reveal('shown');
      return;
    }
    level++;
    const card = [null, cueSem, cuePho, cueMel][level];
    card.hidden = false;
    card.classList.remove('is-in');
    void card.offsetWidth;
    card.classList.add('is-in');
    cueLabel.textContent = level === 3 ? 'Show me the word' : 'Another cue';
    prompt.textContent = level === 3 ? 'Listen, and sing along if you like.' : 'Does that bring it to mind?';
    if (level === 3) sing();
  }

  function reveal(how) {
    stopSinging();
    const lv = how || LEVELS[level];
    log[idx] = lv;
    const w = word();
    answer.innerHTML = `
      <p class="an-answer__word">${w.syl.map((s) => `<span class="${s.hi ? 'is-hi' : ''}">${s.text}</span>`).join('<i aria-hidden="true">·</i>')}</p>
      <p class="an-answer__how lvl-${lv}">${FOUND_WITH[lv]}</p>`;
    answer.hidden = false;
    actions.hidden = true;
    nextBtn.hidden = false;
    const last = idx === SETS[setKey].length - 1;
    nextLabel.textContent = last ? 'See your cue profile' : 'Next picture';
    prompt.textContent = '';
    renderProgress();
    nextBtn.focus({ preventScroll: true });
  }

  function next() {
    if (idx < SETS[setKey].length - 1) {
      idx++;
      show();
    } else finish();
  }

  // ---- Melodic cue: sing the word on two pitches, a tap per syllable -------------
  async function sing() {
    stopSinging();
    const seq = singSeq;
    const w = word();
    const spans = [...melTiles.querySelectorAll('.syl')];
    const ctx = audio.unlock();
    if (!ctx) {
      // No Web Audio: still show the rhythm visually.
      spans.forEach((sp, i) => setTimeout(() => sp.classList.add('is-on'), 300 + i * SYL_DUR * 1000));
      return;
    }
    singBtn.disabled = true;
    try {
      kit = kit || (await loadKit());
    } catch {
      /* taps are optional */
    }
    if (seq !== singSeq) return; // the visitor moved on while the kit loaded
    const t0 = ctx.currentTime + 0.3;
    const out = ctx.createGain();
    out.gain.value = 0.9;
    out.connect(audio.getMaster());
    const sung = singPhrase(ctx, out, { syl: w.syl }, { t0, sylDur: SYL_DUR, low: 220, high: 261.63, vibrato: 14, glide: 0.06 });
    if (kit) sung.onsets.forEach((t) => hit(ctx, audio.getMaster(), pickHit(kit, 'tap'), t, { gain: 0.55 }));
    const s = { sung, out, raf: 0 };
    singing = s;
    release = audio.claim('anomia', () => stopSinging(true));
    root.classList.add('is-singing');
    singBtn.disabled = true;
    const lat = audio.outputLatency();
    const tick = () => {
      if (singing !== s) return;
      const now = ctx.currentTime - lat;
      // Each syllable stays lit until the next one begins (no flicker during consonants).
      spans.forEach((sp, i) => sp.classList.toggle('is-on', now >= sung.onsets[i] - 0.03 && now < (i < spans.length - 1 ? sung.onsets[i + 1] - 0.03 : sung.end)));
      if (now < sung.end + 0.1) s.raf = requestAnimationFrame(tick);
      else stopSinging();
    };
    s.raf = requestAnimationFrame(tick);
  }

  function stopSinging(fromClaim = false) {
    singSeq++;
    const s = singing;
    singing = null;
    root.classList.remove('is-singing');
    singBtn.disabled = false;
    melTiles.querySelectorAll('.syl').forEach((sp) => sp.classList.remove('is-on'));
    if (!s) return;
    cancelAnimationFrame(s.raf);
    s.sung.stop(0.08);
    const ctx = audio.getCtx();
    if (ctx) s.out.gain.setTargetAtTime(0, ctx.currentTime, 0.03);
    setTimeout(() => s.out.disconnect(), 400);
    if (!fromClaim) release?.();
    release = null;
  }

  // ---- Cue profile ----------------------------------------------------------
  function finish() {
    const counts = Object.fromEntries(LEVELS.map((l) => [l, 0]));
    log.forEach((l) => counts[l]++);
    const n = log.length;
    const cueLevels = LEVELS.slice(1, 4);
    const top = Math.max(...cueLevels.map((l) => counts[l]));
    const best = cueLevels.filter((l) => top > 0 && counts[l] === top);
    const anyCue = top > 0;
    const rows = LEVELS.map(
      (l) => `<li class="cp lvl-${l}"><span class="cp__k">${LEVEL_LABEL[l]}</span><span class="cp__bar"><i style="--w:${(counts[l] / n).toFixed(3)}"></i></span><span class="cp__n">${counts[l]}</span></li>`,
    ).join('');
    let read;
    if (counts.none === n) read = 'Every word came without a cue. For someone with anomia the same pictures can be out of reach, and the cue that helps is different for each person.';
    else if (best.length === 1) read = `For you, the <strong>${LEVEL_LABEL[best[0]].toLowerCase()}</strong> helped most often. Which cue works varies from person to person, so recording it guides the next session.`;
    else if (anyCue) read = 'Different cues unlocked different words. Which cue works varies from person to person, so recording it guides the next session.';
    else read = 'Some words stayed out of reach even with every cue, which is normal for unfamiliar names.';
    cues.hidden = true;
    answer.hidden = true;
    nextBtn.hidden = true;
    actions.hidden = true;
    prompt.textContent = '';
    result.innerHTML = `
      ${CHECK}
      <div class="result__body">
        <p class="result__big">Your cue profile <span>${n} words</span></p>
        <ul class="cue-profile">${rows}</ul>
        <p>${read}</p>
        <p class="result__why">Clinicians give the least help first and add support until the word comes. On average, sound-based cues helped more than meaning-based ones in one picture-naming study, but not for everyone.<a class="cite" href="#ref-meteyard">[13]</a> The melodic cue borrows MIT’s two-pitch singing.<a class="cite" href="#ref-norton">[2]</a></p>
        <div class="result__actions">
          <button class="btn btn--primary btn--sm" type="button" data-again><svg class="ico" aria-hidden="true"><use href="#i-replay"/></svg> Again</button>
          <button class="btn btn--ghost btn--sm" type="button" data-other>${setKey === 'everyday' ? 'Try the music words' : 'Try everyday words'} <svg class="ico" aria-hidden="true"><use href="#i-arrow"/></svg></button>
        </div>
      </div>`;
    result.hidden = false;
    renderProgress();
    result.querySelector('[data-again]').addEventListener('click', restart);
    result.querySelector('[data-other]').addEventListener('click', () => {
      root.querySelector(`[data-seg="an-set"] [data-value="${setKey === 'everyday' ? 'music' : 'everyday'}"]`).click();
    });
  }

  if (!audio.audioSupported) singBtn.querySelector('span').textContent = 'Audio unavailable';
  gotBtn.addEventListener('click', () => reveal());
  cueBtn.addEventListener('click', nextCue);
  singBtn.addEventListener('click', sing);
  nextBtn.addEventListener('click', next);
  show();
}
