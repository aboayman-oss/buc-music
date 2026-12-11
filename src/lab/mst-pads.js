// Demo C · Active MST percussion pads + "Follow the beat" timing exercise.
import * as audio from '../audio/engine.js';
import { loadKit, pick } from '../audio/percussion.js';
import { hit } from '../audio/instruments.js';
import { initSeg } from '../core/seg.js';
import { motion } from '../core/motion.js';
import { initCoach, keepInView } from './coach.js';

const CHECK =
  '<svg class="check-draw" viewBox="0 0 52 52" aria-hidden="true"><circle cx="26" cy="26" r="23"/><path d="M15 27l7 7 15-15"/></svg>';
const COUNT_IN = 4;
const SCORED = 12;
const ON = 0.07; // ±70 ms counts as on the beat
const CLOSE = 0.14; // ±140 ms counts as close

const TEMPO = { 72: 'slow', 96: 'medium', 120: 'fast' };
const IDLE_HINT = 'Tap the pads to play freely, or press Start and tap along with the click.';

const SOUND = {
  drum: { bass: ['drumBass', 0.95], tone: ['drumTone', 0.8] },
  maracas: { any: ['maracas', 0.62] },
  clap: { any: ['clap', 0.8] },
};

export function initMST(root) {
  if (!root) return;
  const $ = (s) => root.querySelector(s);
  const pads = [...root.querySelectorAll('[data-pad]')];
  const work = $('[data-work]');
  const hintEl = $('[data-mst-hint]');
  const startBtn = $('[data-beat-start]');
  const startLabel = $('[data-beat-label]');
  const lights = [...root.querySelectorAll('[data-lights] i')];
  const countEl = $('[data-beat-count]');
  const track = $('[data-beat-track]');
  const result = $('[data-beat-result]');
  const tempoSeg = $('[data-seg="tempo"]');

  let kit = null;
  let pending = null;
  let delayNoted = false;
  let beat = null;
  let release = null;
  const kitReady = loadKit()
    .then((k) => (kit = k))
    .catch((err) => console.error('[mst] kit', err));

  if (!audio.audioSupported) {
    pads.forEach((p) => (p.disabled = true));
    startBtn.disabled = true;
    hintEl.textContent = 'This browser cannot play sound, so the pads are switched off.';
  }

  const readyText = () => `Ready · ${TEMPO[tempo.value]}, ${tempo.value} beats a minute`;
  const tempo = initSeg(tempoSeg, {
    onChange() {
      if (beat) cancelBeat();
      result.hidden = true;
      countEl.textContent = readyText();
    },
  });

  // ---- Sound ------------------------------------------------------------------
  function play(name, zone) {
    const ctx = audio.getCtx();
    if (!ctx || !kit) return false;
    const [buf, gain] = SOUND[name][zone] || SOUND[name].any;
    // Tiny random variations keep repeated hits alive, like a real hand.
    hit(ctx, audio.getMaster(), pick(kit, buf), 0, {
      gain: gain * (0.9 + Math.random() * 0.12),
      rate: 1 + (Math.random() * 2 - 1) * 0.012,
      pan: name === 'maracas' ? 0.18 : name === 'clap' ? -0.12 : 0,
    });
    // Browsers report output delay only once audio is flowing.
    if (!delayNoted) setTimeout(noteDelay, 600);
    return true;
  }

  // Plain words, and only when it matters (Bluetooth headphones add ~100–250 ms).
  function noteDelay() {
    if (delayNoted) return;
    delayNoted = true;
    const ms = Math.round(audio.outputLatency() * 1000);
    if (ms > 60 && !beat) {
      hintEl.textContent = `Your sound arrives about ${ms} ms late (common with Bluetooth headphones). The beat score allows for it.`;
    }
  }

  audio.onState((s) => {
    if (s === 'running' && pending && performance.now() - pending.at < 600) {
      play(pending.name, pending.zone);
      pending = null;
    }
  });

  // ---- Pad interaction -----------------------------------------------------------
  function zoneOf(padEl, e) {
    if (padEl.dataset.pad !== 'drum') return 'any';
    const face = padEl.querySelector('.pad__face').getBoundingClientRect();
    if (!e || e.clientX === undefined || (e.clientX === 0 && e.clientY === 0)) return 'bass';
    const dx = e.clientX - (face.left + face.width / 2);
    const dy = e.clientY - (face.top + face.height / 2);
    const r = Math.hypot(dx, dy) / (Math.min(face.width, face.height) / 2);
    return r < 0.6 ? 'bass' : 'tone';
  }

  function animate(padEl, e, zone) {
    const face = padEl.querySelector('.pad__face');
    padEl.classList.remove('is-hit');
    void padEl.offsetWidth;
    padEl.classList.add('is-hit');
    padEl.dataset.zone = zone;
    if (motion.reduced) return;
    const deep = zone === 'bass';
    face.animate(
      [
        { transform: `scale(${deep ? 0.9 : 0.94}, ${deep ? 0.86 : 0.92})` },
        { transform: 'scale(1.04, 1.05)', offset: 0.42 },
        { transform: 'scale(1)' },
      ],
      { duration: deep ? 190 : 150, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' },
    );
    // Ripple from the touch point.
    const r = padEl.getBoundingClientRect();
    const x = e && e.clientX ? e.clientX - r.left : r.width / 2;
    const y = e && e.clientY ? e.clientY - r.top : r.height / 2;
    if (padEl.querySelectorAll('.pad__ripple').length > 4) return;
    const dot = document.createElement('span');
    dot.className = 'pad__ripple';
    dot.style.left = `${x}px`;
    dot.style.top = `${y}px`;
    padEl.appendChild(dot);
    const size = Math.max(r.width, r.height) * 1.4;
    dot.style.width = dot.style.height = `${size}px`;
    dot
      .animate(
        [
          { transform: 'translate(-50%, -50%) scale(0.05)', opacity: 0.55 },
          { transform: 'translate(-50%, -50%) scale(1)', opacity: 0 },
        ],
        { duration: 520, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' },
      )
      .finished.then(() => dot.remove(), () => dot.remove());
  }

  function strike(padEl, e) {
    const name = padEl.dataset.pad;
    const zone = zoneOf(padEl, e);
    audio.unlock();
    audio.touch();
    animate(padEl, e, zone);
    if (!(audio.isRunning() && play(name, zone))) {
      // First touch on a phone: pointerdown can't unlock audio, its pointerup can.
      pending = { name, zone, at: performance.now() };
      kitReady.then(() => {
        if (pending && audio.isRunning() && performance.now() - pending.at < 600) {
          play(pending.name, pending.zone);
          pending = null;
        }
      });
    }
    if (beat) recordTap(e && e.timeStamp);
  }

  pads.forEach((padEl) => {
    padEl.addEventListener('pointerdown', (e) => {
      if (e.button > 0) return;
      strike(padEl, e);
    });
    padEl.addEventListener('pointerup', () => {
      if (pending && audio.isRunning() && kit && performance.now() - pending.at < 600) {
        play(pending.name, pending.zone);
        pending = null;
      }
    });
    padEl.addEventListener('keydown', (e) => {
      if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
        e.preventDefault();
        strike(padEl, e);
      }
    });
    padEl.addEventListener('contextmenu', (e) => e.preventDefault());
  });

  // ---- Follow the beat --------------------------------------------------------------
  function buildTrack() {
    track.innerHTML = Array.from({ length: SCORED }, (_, i) => `<li data-i="${i}"><span class="sr-only">Beat ${i + 1}</span></li>`).join('');
  }

  let startSeq = 0;
  async function startBeat() {
    const ctx = audio.unlock();
    if (!ctx) return;
    result.hidden = true;
    const seq = ++startSeq;
    try {
      kit = kit || (await loadKit());
    } catch {
      return;
    }
    if (seq !== startSeq || beat) return; // a newer tap took over while the kit loaded
    keepInView(work);
    const bpm = Number(tempo.value);
    const ibi = 60 / bpm;
    const t0 = ctx.currentTime + 0.45;
    const all = Array.from({ length: COUNT_IN + SCORED }, (_, k) => t0 + k * ibi);
    const sources = all.map((t, k) =>
      hit(ctx, audio.getMaster(), kit[k % 4 === 0 ? 'clickAccent' : 'click'][0], t, { gain: k < COUNT_IN ? 0.7 : 0.5 }),
    );
    buildTrack();
    beat = {
      bpm,
      ibi,
      t0,
      beats: all.slice(COUNT_IN),
      last: all[all.length - 1],
      matched: new Array(SCORED).fill(null),
      taps: 0,
      sources,
      raf: 0,
    };
    release = audio.claim('mst-beat', () => cancelBeat(true));
    setTimeout(noteDelay, 600);
    root.classList.add('is-beating');
    startLabel.textContent = 'Stop';
    hintEl.textContent = 'Tap any pad on every click. The 4 count-in clicks are not scored.';
    loop(beat);
  }

  function recordTap(ts) {
    const b = beat;
    const c = audio.eventToAudioTime(ts || performance.now());
    const k = Math.round((c - b.beats[0]) / b.ibi);
    if (k < 0 || k >= SCORED) return;
    const asy = c - b.beats[k];
    if (Math.abs(asy) > b.ibi / 2) return;
    b.taps++;
    if (b.matched[k] === null || Math.abs(asy) < Math.abs(b.matched[k])) {
      b.matched[k] = asy;
      const li = track.children[k];
      if (li) li.dataset.res = Math.abs(asy) <= ON ? 'on' : Math.abs(asy) <= CLOSE ? 'close' : 'off';
    }
  }

  function loop(b) {
    const ctx = audio.getCtx();
    let lastIdx = -2;
    const tick = () => {
      if (beat !== b) return;
      const now = ctx.currentTime - audio.outputLatency();
      const phase = (now - b.t0) / b.ibi;
      const idx = Math.floor(phase);
      const lit = idx >= 0 && phase - idx < 0.25;
      lights.forEach((l, i) => {
        l.classList.toggle('on', lit && idx % 4 === i);
        l.classList.toggle('accent', lit && idx % 4 === 0 && i === 0);
      });
      if (idx !== lastIdx) {
        lastIdx = idx;
        if (idx < 0) countEl.textContent = 'Get ready…';
        else if (idx === COUNT_IN) hintEl.textContent = 'Now: one tap on every click.';
        else if (idx < COUNT_IN) countEl.textContent = `Count-in ${idx + 1} of ${COUNT_IN}`;
        else if (idx < COUNT_IN + SCORED) {
          countEl.textContent = `Beat ${idx - COUNT_IN + 1} of ${SCORED}`;
          track.children[idx - COUNT_IN]?.classList.add('is-now');
          track.children[idx - COUNT_IN - 1]?.classList.remove('is-now');
        }
      }
      if (now > b.last + b.ibi * 0.6) {
        finishBeat(b);
        return;
      }
      b.raf = requestAnimationFrame(tick);
    };
    b.raf = requestAnimationFrame(tick);
  }

  function endRun(b, fromClaim) {
    cancelAnimationFrame(b.raf);
    beat = null;
    if (!fromClaim) release?.();
    release = null;
    root.classList.remove('is-beating');
    startLabel.textContent = 'Start';
    lights.forEach((l) => l.classList.remove('on', 'accent'));
    [...track.children].forEach((li) => li.classList.remove('is-now'));
  }

  function cancelBeat(fromClaim = false) {
    const b = beat;
    if (!b) return;
    const t = audio.getCtx()?.currentTime || 0;
    b.sources.forEach((s) => {
      try {
        s?.stop(t);
      } catch {
        /* not started */
      }
    });
    endRun(b, fromClaim);
    countEl.textContent = readyText();
    hintEl.textContent = 'Stopped. Press Start to try again, or keep playing freely.';
  }

  function finishBeat(b) {
    endRun(b, false);
    const hits = b.matched.filter((v) => v !== null);
    const onTime = hits.filter((a) => Math.abs(a) <= ON).length;
    const close = hits.filter((a) => Math.abs(a) > ON && Math.abs(a) <= CLOSE).length;
    const missed = SCORED - onTime - close;
    const mean = hits.length ? (hits.reduce((s, a) => s + a, 0) / hits.length) * 1000 : 0;
    const sd = hits.length >= 3 ? Math.sqrt(hits.reduce((s, a) => s + (a * 1000 - mean) ** 2, 0) / (hits.length - 1)) : null;
    const steady = sd === null ? null : sd < 35 ? 'very steady' : sd < 60 ? 'steady' : sd < 100 ? 'a little uneven' : 'uneven';
    const good = onTime + close >= 9;
    countEl.textContent = 'Done';
    [...track.children].forEach((li, i) => {
      if (b.matched[i] === null) li.dataset.res = 'miss';
    });

    let avg = '';
    if (hits.length >= 3) {
      const ms = Math.round(Math.abs(mean));
      avg =
        ms <= 8
          ? 'On average you were right on the beat.'
          : mean < 0
            ? `On average <strong>${ms} ms early</strong>: normal, people anticipate the beat.<a class="cite" href="#ref-repp">[10]</a>`
            : `On average <strong>${ms} ms late</strong>: try to anticipate the click rather than react to it.`;
    }
    const tempos = ['72', '96', '120'];
    const nextTempo = tempos[tempos.indexOf(String(b.bpm)) + 1];
    result.innerHTML = `
      ${good ? CHECK : ''}
      <div class="result__body">
        <p class="result__big">${onTime} of ${SCORED} <span>beats on time</span></p>
        <ul class="result__stats">
          <li><span class="dot dot--on"></span>${onTime} on the beat</li>
          <li><span class="dot dot--close"></span>${close} close</li>
          <li><span class="dot dot--miss"></span>${missed} missed</li>
          ${steady ? `<li>Rhythm: ${steady}</li>` : ''}
        </ul>
        <p>${avg || 'Tap any pad each time you hear the click.'}</p>
        <div class="result__actions">
          <button class="btn btn--primary btn--sm" type="button" data-again><svg class="ico" aria-hidden="true"><use href="#i-replay"/></svg> Again</button>
          ${good && nextTempo ? `<button class="btn btn--ghost btn--sm" type="button" data-faster>Try ${TEMPO[nextTempo]} <svg class="ico" aria-hidden="true"><use href="#i-arrow"/></svg></button>` : ''}
        </div>
      </div>`;
    hintEl.textContent = good
      ? 'Holding a steady beat takes prediction, attention and constant correction: the skills Active MST trains.'
      : IDLE_HINT;
    result.hidden = false;
    result.classList.toggle('is-good', good);
    result.querySelector('[data-again]').addEventListener('click', startBeat);
    result.querySelector('[data-faster]')?.addEventListener('click', () => {
      tempo.select(nextTempo);
      startBeat();
    });
  }

  // A stop within 350 ms of a start is an accidental double tap, not a decision.
  let pressedAt = -1e9;
  startBtn.addEventListener('click', () => {
    const now = performance.now();
    if (beat && now - pressedAt < 350) return;
    pressedAt = now;
    if (beat) cancelBeat();
    else startBeat();
  });
  buildTrack();
  initCoach(work, {
    key: 'buc-mst-intro-seen',
    onOpen() {
      cancelBeat();
      result.hidden = true;
    },
    onStart: startBeat,
  });
}
