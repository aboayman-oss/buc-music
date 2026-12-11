// Shared Web Audio engine.
// One AudioContext for the whole site, created and unlocked inside the first
// user gesture (iOS Safari & Android Chrome both require it). Everything plays
// through master → limiter → speakers, and only one demo may own the speakers
// at a time (`claim`).

const AC = window.AudioContext || window.webkitAudioContext;
export const audioSupported = !!AC;

let ctx = null;
let master = null;
let limiter = null;
let noiseBuf = null;
let owner = null;
let ownerStop = null;
let silentEl = null;
const stateListeners = new Set();

const isIOS = () =>
  /iP(hone|ad|od)/.test(navigator.userAgent) ||
  (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1);

// iOS mutes Web Audio when the ring/silent switch is on unless the page's audio
// session is "playback". Safari 16.4+/iOS 17 exposes navigator.audioSession;
// older iOS needs a playing <audio> element to switch category.
function setPlaybackSession() {
  try {
    if (navigator.audioSession && navigator.audioSession.type !== 'playback') {
      navigator.audioSession.type = 'playback';
    }
  } catch {
    /* not fatal */
  }
}

function silentWavUrl() {
  // 0.25 s of 8 kHz, 8-bit mono silence (value 128 = zero for unsigned PCM).
  const n = 2000;
  const buf = new ArrayBuffer(44 + n);
  const v = new DataView(buf);
  const str = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF');
  v.setUint32(4, 36 + n, true);
  str(8, 'WAVE');
  str(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, 8000, true);
  v.setUint32(28, 8000, true);
  v.setUint16(32, 1, true);
  v.setUint16(34, 8, true);
  str(36, 'data');
  v.setUint32(40, n, true);
  for (let i = 0; i < n; i++) v.setUint8(44 + i, 128);
  return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
}

function startSilentLoop() {
  if (silentEl || navigator.audioSession || !isIOS()) return;
  try {
    silentEl = document.createElement('audio');
    silentEl.src = silentWavUrl();
    silentEl.loop = true;
    silentEl.setAttribute('playsinline', '');
    silentEl.setAttribute('x-webkit-airplay', 'deny');
    silentEl.preload = 'auto';
    silentEl.play().catch(() => {});
  } catch {
    silentEl = null;
  }
}

function emit() {
  const s = state();
  stateListeners.forEach((fn) => fn(s));
}

function build() {
  ctx = new AC({ latencyHint: 'interactive' });
  master = ctx.createGain();
  master.gain.value = 0.9;
  // Brick-wall-ish safety limiter so stacked voices never clip on phone speakers.
  limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -6;
  limiter.knee.value = 4;
  limiter.ratio.value = 12;
  limiter.attack.value = 0.003;
  limiter.release.value = 0.12;
  master.connect(limiter).connect(ctx.destination);
  ctx.onstatechange = emit;
}

/**
 * Create/resume the AudioContext. Call synchronously inside a user gesture
 * (click, pointerup, keydown). Safe to call repeatedly.
 */
export function unlock() {
  if (!AC) return null;
  setPlaybackSession();
  if (!ctx) build();
  touch();
  startSilentLoop();
  if (silentEl && silentEl.paused) silentEl.play().catch(() => {});
  if (ctx.state !== 'running') {
    ctx.resume().then(emit, () => {});
  }
  // A one-sample buffer played inside the gesture fully wakes older iOS.
  try {
    const b = ctx.createBuffer(1, 1, ctx.sampleRate);
    const s = ctx.createBufferSource();
    s.buffer = b;
    s.connect(ctx.destination);
    s.start(0);
  } catch {
    /* ignore */
  }
  return ctx;
}

export const getCtx = () => ctx;
export const getMaster = () => master;
export const isRunning = () => !!ctx && ctx.state === 'running';

export function state() {
  if (!AC) return 'unsupported';
  if (!ctx) return 'locked';
  return ctx.state; // suspended | running | interrupted | closed
}

export function onState(fn) {
  stateListeners.add(fn);
  return () => stateListeners.delete(fn);
}

/** Total device-reported output delay in seconds (0 if unknown). */
export function outputLatency() {
  if (!ctx) return 0;
  return (ctx.baseLatency || 0) + (ctx.outputLatency || 0);
}

/**
 * Convert an event timestamp (performance.now() clock) to the AudioContext time
 * of the sound that was reaching the listener's ears at that moment.
 */
export function eventToAudioTime(eventTimeStamp) {
  if (!ctx) return 0;
  const now = performance.now();
  const ts = eventTimeStamp > 0 && eventTimeStamp <= now + 5 ? eventTimeStamp : now;
  if (typeof ctx.getOutputTimestamp === 'function') {
    const o = ctx.getOutputTimestamp();
    if (o && o.performanceTime > 0 && o.contextTime > 0) {
      return o.contextTime + (ts - o.performanceTime) / 1000;
    }
  }
  return ctx.currentTime - (now - ts) / 1000 - outputLatency();
}

/**
 * Take exclusive use of the speakers. Stops whichever demo was playing.
 * Returns a release function.
 */
export function claim(id, stopFn) {
  if (owner && owner !== id && ownerStop) {
    const prev = ownerStop;
    owner = null;
    ownerStop = null;
    try {
      prev();
    } catch (err) {
      console.error('[audio] stop failed', err);
    }
  }
  owner = id;
  ownerStop = stopFn;
  touch();
  return () => {
    if (owner === id) {
      owner = null;
      ownerStop = null;
      touch();
    }
  };
}

export function stopAll() {
  touch();
  if (ownerStop) {
    const fn = ownerStop;
    owner = null;
    ownerStop = null;
    try {
      fn();
    } catch (err) {
      console.error('[audio] stop failed', err);
    }
  }
}

/** 2 s of shared white noise. */
export function noise() {
  if (!ctx) return null;
  if (!noiseBuf) noiseBuf = makeNoise(ctx, 2);
  return noiseBuf;
}

export function makeNoise(c, seconds) {
  const len = Math.floor(c.sampleRate * seconds);
  const b = c.createBuffer(1, len, c.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  return b;
}

export const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

// ---- Lifecycle ----------------------------------------------------------
// Any tap inside an audio demo unlocks audio, so a first pad hit (pointerdown is
// not an unlocking gesture on touch screens) is rescued by its own pointerup.
// Taps elsewhere never start an audio session, which on iOS would pause the
// visitor's own music.
function gestureUnlock(e) {
  if (ctx && ctx.state === 'running') return;
  const t = e.target;
  if (!(t instanceof Element) || !t.closest('[data-audio-demo]')) return;
  unlock();
}
['pointerup', 'touchend', 'click', 'keydown'].forEach((type) =>
  window.addEventListener(type, gestureUnlock, { capture: true, passive: true }),
);

// Suspend the audio thread after a quiet spell to save battery.
let lastActivity = 0;
export function touch() {
  lastActivity = performance.now();
}
setInterval(() => {
  if (ctx && ctx.state === 'running' && !owner && performance.now() - lastActivity > 45000) {
    ctx.suspend().then(emit, () => {});
  }
}, 15000);

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    // Mobile browsers suspend background audio unpredictably; stop cleanly so the
    // UI never shows "playing" while nothing is heard.
    stopAll();
    silentEl?.pause();
  } else if (ctx && owner && ctx.state !== 'running' && ctx.state !== 'closed') {
    ctx.resume().then(emit, () => {});
  }
});
