// Motion helpers: reduced-motion awareness, easing, count-up.
const mq = window.matchMedia('(prefers-reduced-motion: reduce)');

export const motion = {
  get reduced() {
    return mq.matches;
  },
  onChange(fn) {
    mq.addEventListener?.('change', () => fn(mq.matches));
  },
};

// Matches the site entry curve cubic-bezier(0.16, 1, 0.3, 1) closely enough for JS tweens.
export const easeOutExpo = (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));
export const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;

/**
 * Animate a number inside `el` from 0 to `to`.
 * Returns a cancel function. Honors reduced motion (jumps straight to the end).
 */
export function countUp(el, to, { duration = 1200, from = 0, onUpdate } = {}) {
  if (motion.reduced) {
    el.textContent = String(to);
    onUpdate?.(1);
    return () => {};
  }
  let raf = 0;
  const start = performance.now();
  const tick = (now) => {
    const t = clamp((now - start) / duration, 0, 1);
    const k = easeOutCubic(t);
    el.textContent = String(Math.round(lerp(from, to, k)));
    onUpdate?.(k);
    if (t < 1) raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
  return () => cancelAnimationFrame(raf);
}

/** Sleep that can be cancelled via an AbortSignal. */
export function wait(ms, signal) {
  return new Promise((resolve, reject) => {
    const id = setTimeout(resolve, ms);
    signal?.addEventListener('abort', () => {
      clearTimeout(id);
      reject(new DOMException('aborted', 'AbortError'));
    });
  });
}
