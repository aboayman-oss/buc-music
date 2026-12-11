// Hero background: a five-line music staff that swells like the ocean.
// Purposeful motion: it reacts to the visitor's touch with an acoustic ripple.
// Pauses off screen / in background tabs; draws one static frame for reduced motion.
import { motion } from '../core/motion.js';

const LINES = 5;

export function initHeroWaves(canvas) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  const host = canvas.parentElement;
  let w = 0;
  let h = 0;
  let raf = 0;
  let visible = true;
  const ripples = [];
  const start = performance.now();
  // First-open intro: the staff stays hidden, then unfolds from one line into five.
  let revealAt = document.documentElement.classList.contains('has-intro') ? Infinity : -Infinity;
  let revealDur = 1;
  const revealed = (now) =>
    revealAt === -Infinity ? 1 : revealAt === Infinity ? 0 : Math.min(1, Math.max(0, (now - revealAt) / revealDur));

  const resize = () => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const r = canvas.getBoundingClientRect();
    w = r.width;
    h = r.height;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (motion.reduced || !raf) draw(performance.now());
  };

  const centerY = (x) => {
    // Rises gently toward the right, echoing the poster's music ribbon.
    const u = x / Math.max(1, w);
    const mobile = w < 640;
    return h * ((mobile ? 0.86 : 0.74) - (mobile ? 0.2 : 0.3) * u) + Math.sin(u * Math.PI) * h * -0.04;
  };

  const draw = (now) => {
    const t = motion.reduced ? 0 : (now - start) / 1000;
    ctx.clearRect(0, 0, w, h);
    const rv = revealed(now);
    if (rv <= 0) return;
    const spread = rv >= 1 ? 1 : 1 - Math.pow(1 - rv, 3);
    const xEnd = rv >= 1 ? w + 10 : -10 + (w + 20) * Math.min(1, spread * 1.25);
    ctx.globalAlpha = rv >= 1 ? 1 : Math.min(1, rv * 1.8);
    const gap = Math.max(12, Math.min(24, h * 0.034)) * (0.1 + 0.9 * spread);
    const step = w < 600 ? 5 : 6;

    // purge old ripples
    for (let i = ripples.length - 1; i >= 0; i--) if (t - ripples[i].t > 3.2) ripples.splice(i, 1);

    for (let i = 0; i < LINES; i++) {
      const k = i - (LINES - 1) / 2;
      const grad = ctx.createLinearGradient(0, 0, w, 0);
      const gold = i === 1;
      const a = gold ? 0.55 : 0.32 + 0.06 * (2 - Math.abs(k));
      grad.addColorStop(0, `rgba(110,172,201,0)`);
      grad.addColorStop(0.18, gold ? `rgba(232,194,122,${a * 0.6})` : `rgba(110,172,201,${a * 0.7})`);
      grad.addColorStop(0.62, gold ? `rgba(232,194,122,${a})` : `rgba(140,243,248,${a})`);
      grad.addColorStop(1, gold ? `rgba(232,194,122,${a * 0.5})` : `rgba(110,172,201,${a * 0.5})`);
      ctx.strokeStyle = grad;
      ctx.lineWidth = gold ? 1.6 : 1.15;
      ctx.beginPath();
      for (let x = -10; x <= xEnd; x += step) {
        const breathe = 1 + 0.22 * Math.sin(x * 0.0035 + t * 0.35);
        let y =
          centerY(x) +
          k * gap * breathe +
          Math.sin(x * 0.0062 + t * 0.55 + i * 0.32) * h * 0.026 +
          Math.sin(x * 0.0021 - t * 0.28) * h * 0.04;
        for (const r of ripples) {
          const age = t - r.t;
          const front = Math.abs(x - r.x) - age * 260;
          const env = Math.exp(-(front * front) / 5200) * Math.exp(-age * 1.4);
          y += Math.sin((x - r.x) * 0.06 - age * 9 + i * 0.5) * 14 * env;
        }
        if (x <= -10) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  };

  const loop = (now) => {
    draw(now);
    raf = visible && !document.hidden && !motion.reduced ? requestAnimationFrame(loop) : 0;
  };
  const play = () => {
    if (!raf && visible && !document.hidden && !motion.reduced) raf = requestAnimationFrame(loop);
  };
  const stop = () => {
    cancelAnimationFrame(raf);
    raf = 0;
  };

  let lastRipple = 0;
  host.addEventListener(
    'pointerdown',
    (e) => {
      if (motion.reduced) return;
      const r = canvas.getBoundingClientRect();
      ripples.push({ x: e.clientX - r.left, t: (performance.now() - start) / 1000 });
      play();
    },
    { passive: true },
  );
  host.addEventListener(
    'pointermove',
    (e) => {
      if (motion.reduced || e.pointerType !== 'mouse') return;
      const now = performance.now();
      if (now - lastRipple < 420) return;
      lastRipple = now;
      const r = canvas.getBoundingClientRect();
      ripples.push({ x: e.clientX - r.left, t: (now - start) / 1000 });
    },
    { passive: true },
  );

  if ('IntersectionObserver' in window) {
    new IntersectionObserver((entries) => {
      visible = entries[0].isIntersecting;
      visible ? play() : stop();
    }).observe(canvas);
  }
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : play()));
  motion.onChange((reduced) => (reduced ? (stop(), draw(0)) : play()));

  if ('ResizeObserver' in window) new ResizeObserver(resize).observe(canvas);
  else window.addEventListener('resize', resize);
  resize();
  play();

  return {
    hide() {
      revealAt = Infinity;
      ctx.clearRect(0, 0, w, h);
    },
    reveal(duration = 1200, delay = 0) {
      if (revealAt !== Infinity) return;
      revealAt = performance.now() + delay;
      revealDur = Math.max(1, duration);
      if (motion.reduced) {
        revealAt = -Infinity;
        draw(performance.now());
      } else play();
    },
  };
}
