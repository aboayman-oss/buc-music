// Viewport observers: one-shot reveals, run-once triggers and live "active" state
// (used to pause looping animations while they are off screen).

const hasIO = 'IntersectionObserver' in window;

export function initReveal(root = document) {
  const els = root.querySelectorAll('.reveal:not(.is-in)');
  if (!hasIO) {
    els.forEach((el) => el.classList.add('is-in'));
    return;
  }
  const io = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-in');
          io.unobserve(entry.target);
        }
      }
    },
    { rootMargin: '0px 0px -8% 0px', threshold: 0.1 },
  );
  els.forEach((el) => io.observe(el));
}

/** Call `cb` once, the first time `el` scrolls into view. */
export function onceVisible(el, cb, { threshold = 0.35, rootMargin = '0px' } = {}) {
  if (!hasIO) {
    cb();
    return;
  }
  const io = new IntersectionObserver(
    (entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        io.disconnect();
        cb();
      }
    },
    { threshold, rootMargin },
  );
  io.observe(el);
}

/** Toggle `is-active` on `el` while it intersects the viewport; optional callback. */
export function trackActive(el, cb, { rootMargin = '80px 0px' } = {}) {
  if (!hasIO) {
    el.classList.add('is-active');
    cb?.(true);
    return;
  }
  const io = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        el.classList.toggle('is-active', entry.isIntersecting);
        cb?.(entry.isIntersecting);
      }
    },
    { rootMargin },
  );
  io.observe(el);
}
