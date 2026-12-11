// Demo A · Receptive PML listening station.
import * as audio from '../audio/engine.js';
import { loadKit } from '../audio/percussion.js';
import { SongPlayer, SONGS } from '../audio/songs.js';
import { initSeg } from '../core/seg.js';
import { trackActive } from '../core/observe.js';
import { motion, clamp, lerp } from '../core/motion.js';

// Piecewise maps onto the comfort scale: 0–0.4 calming, 0.4–0.7 engaging, 0.7–1 over.
const piece = (v, pts) => {
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1];
    const [x1, y1] = pts[i];
    if (v <= x1) return lerp(y0, y1, clamp((v - x0) / (x1 - x0), 0, 1));
  }
  return pts[pts.length - 1][1];
};
const TEMPO_PTS = [[56, 0], [80, 0.4], [110, 0.7], [140, 1]];
const VOL_PTS = [[0, 0], [60, 0.4], [82, 0.7], [100, 1]];

const ZONES = {
  calm: '<strong>Calming.</strong> Slow, soft listening suits the evening session, 1 hr before sundowning.',
  engage: '<strong>Engaging.</strong> Livelier listening for daytime mood and reminiscence. Watch how the person responds.',
  over: '<strong>Overstimulation risk.</strong> Loud or fast music may heighten agitation in some people with dementia. Turn it down or slow it.',
};

export function initPML(root) {
  if (!root) return;
  const $ = (s) => root.querySelector(s);
  const playBtn = $('[data-play]');
  const playLabel = $('[data-play-label]');
  const vol = $('[data-volume]');
  const volOut = $('[data-vol-out]');
  const tempo = $('[data-tempo]');
  const tempoOut = $('[data-tempo-out]');
  const scopeWrap = $('[data-scope-wrap]');
  const canvas = $('[data-scope]');
  const title = $('[data-track-title]');
  const meta = $('[data-track-meta]');
  const comfort = $('[data-comfort]');
  const mark = $('[data-comfort-mark]');
  const comfortText = $('[data-comfort-text]');
  const meter = $('[data-meter]');

  let age = 'older';
  let playing = false;
  let busy = false;
  let player = null;
  let chain = null;
  let release = null;
  let visible = false;
  let zone = '';

  if (!audio.audioSupported) {
    playBtn.disabled = true;
    playLabel.textContent = 'Audio unavailable';
  }

  // ---- Controls -----------------------------------------------------------
  const volGain = () => Math.pow(Number(vol.value) / 100, 1.6) * 1.25;

  function updateComfort() {
    const bpm = Number(tempo.value);
    const v = Number(vol.value);
    const pos = Math.max(piece(bpm, TEMPO_PTS), piece(v, VOL_PTS));
    const z = pos < 0.4 ? 'calm' : pos < 0.7 ? 'engage' : 'over';
    mark.style.setProperty('--pos', pos.toFixed(3));
    if (z !== zone) {
      zone = z;
      comfort.dataset.zone = z;
      comfortText.innerHTML = ZONES[z];
    }
    volOut.textContent = `${v}%`;
    tempoOut.textContent = `${bpm} BPM`;
    // Fill the slider track up to the thumb.
    vol.style.setProperty('--fill', `${v}%`);
    tempo.style.setProperty('--fill', `${((bpm - 56) / (140 - 56)) * 100}%`);
  }

  vol.addEventListener('input', () => {
    updateComfort();
    if (chain) chain.vol.gain.setTargetAtTime(volGain(), chain.ctx.currentTime, 0.03);
  });
  tempo.addEventListener('input', () => {
    updateComfort();
    player?.setBpm(Number(tempo.value));
  });

  function showSong() {
    const s = SONGS[age];
    title.textContent = s.title;
    meta.textContent = s.meta;
    scopeWrap.dataset.age = age;
  }

  initSeg($('[data-seg="age"]'), {
    onChange(v) {
      age = v;
      tempo.value = SONGS[age].bpm;
      showSong();
      updateComfort();
      if (playing && player) {
        player.stop(0.12);
        player.song = SONGS[age];
        player.setBpm(Number(tempo.value));
        player.start(chain.ctx.currentTime + 0.14);
      }
    },
  });

  // ---- Audio --------------------------------------------------------------
  function buildChain(ctx) {
    const volNode = ctx.createGain();
    volNode.gain.value = volGain();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 2048;
    analyser.smoothingTimeConstant = 0.6;
    volNode.connect(analyser);
    analyser.connect(audio.getMaster());
    return { ctx, vol: volNode, analyser, buf: new Uint8Array(analyser.fftSize) };
  }

  async function play() {
    if (busy) return;
    const ctx = audio.unlock(); // synchronous, inside the gesture
    if (!ctx) return;
    busy = true;
    setUI('loading');
    try {
      const kit = await loadKit();
      if (!chain) chain = buildChain(ctx);
      chain.vol.gain.setValueAtTime(volGain(), ctx.currentTime);
      if (!player) player = new SongPlayer(ctx, chain.vol, kit);
      player.song = SONGS[age];
      player.setBpm(Number(tempo.value));
      release = audio.claim('pml', () => stop(true));
      player.start();
      playing = true;
      setUI('playing');
      loop();
      // If the browser kept audio locked, say so instead of pretending to play.
      setTimeout(() => {
        if (playing && !audio.isRunning()) {
          stop();
          playLabel.textContent = 'Tap again for sound';
        }
      }, 900);
    } catch (err) {
      console.error('[pml]', err);
      setUI('idle');
    } finally {
      busy = false;
    }
  }

  function stop(fromClaim = false) {
    player?.stop();
    playing = false;
    if (!fromClaim) release?.();
    release = null;
    setUI('idle');
  }

  function setUI(state) {
    playBtn.setAttribute('aria-pressed', String(state === 'playing'));
    playBtn.dataset.state = state;
    playLabel.textContent = state === 'playing' ? 'Stop' : state === 'loading' ? 'Starting…' : 'Play';
    root.classList.toggle('is-playing', state === 'playing');
  }

  playBtn.addEventListener('click', () => (playing ? stop() : play()));

  // ---- Oscilloscope -------------------------------------------------------
  const g = canvas.getContext('2d');
  let W = 0;
  let H = 0;
  let raf = 0;
  let level = 0;
  let prev = null;

  function size() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const r = canvas.getBoundingClientRect();
    W = Math.max(1, Math.round(r.width * dpr));
    H = Math.max(1, Math.round(r.height * dpr));
    canvas.width = W;
    canvas.height = H;
    prev = new Float32Array(Math.ceil(W / (2 * dpr)) + 2);
    draw(true);
  }

  function colors() {
    return age === 'older'
      ? { line: '#E8C27A', glow: 'rgba(232,194,122,0.35)', fill: 'rgba(232,194,122,0.08)' }
      : { line: '#8CF3F8', glow: 'rgba(140,243,248,0.35)', fill: 'rgba(140,243,248,0.07)' };
  }

  function draw(idle = false) {
    const c = colors();
    g.clearRect(0, 0, W, H);
    const mid = H / 2;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const pts = prev.length;
    let rms = 0;
    if (!idle && chain) {
      const buf = chain.buf;
      chain.analyser.getByteTimeDomainData(buf);
      // Trigger on a rising zero crossing so the trace holds still.
      let start = 0;
      for (let i = 1; i < buf.length / 2; i++) {
        if (buf[i - 1] < 128 && buf[i] >= 128) {
          start = i;
          break;
        }
      }
      const span = Math.min(buf.length - start, 1024);
      const k = motion.reduced ? 0.25 : 0.6; // heavier smoothing when motion is reduced
      for (let p = 0; p < pts; p++) {
        const a = start + Math.floor((p / (pts - 1)) * (span - 1));
        const v = (buf[a] - 128) / 128;
        prev[p] = prev[p] + (v - prev[p]) * k;
      }
      for (let i = 0; i < buf.length; i++) {
        const v = (buf[i] - 128) / 128;
        rms += v * v;
      }
      rms = Math.sqrt(rms / buf.length);
    } else {
      prev.fill(0);
    }
    level += (rms - level) * 0.25;
    meter.style.transform = `scaleX(${clamp(level * 3.2, 0, 1).toFixed(3)})`;

    const amp = H * 0.42;
    g.lineJoin = 'round';
    g.lineCap = 'round';
    g.beginPath();
    for (let p = 0; p < pts; p++) {
      const x = (p / (pts - 1)) * W;
      // Taper the ends so the trace floats rather than hitting the frame.
      const taper = Math.sin((p / (pts - 1)) * Math.PI);
      const y = mid - prev[p] * amp * (0.35 + 0.65 * taper);
      if (p === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.strokeStyle = c.glow;
    g.lineWidth = 6 * dpr;
    g.globalAlpha = idle ? 0.25 : 0.55;
    g.stroke();
    g.globalAlpha = idle ? 0.5 : 1;
    g.strokeStyle = c.line;
    g.lineWidth = 2 * dpr;
    g.stroke();
    g.globalAlpha = 1;
  }

  function loop() {
    cancelAnimationFrame(raf);
    const tick = () => {
      if (!playing && level < 0.002) {
        draw(true);
        return;
      }
      if (visible) draw(!playing);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  }

  trackActive(root, (on) => {
    visible = on;
    if (on && playing) loop();
  });
  if ('ResizeObserver' in window) new ResizeObserver(size).observe(canvas);
  else window.addEventListener('resize', size);

  showSong();
  updateComfort();
  size();
}
