// Sticky two-half switcher + per-half scroll progress.
import { clamp } from './motion.js';

export function initNav() {
  const sw = document.querySelector('[data-switch]');
  const thumb = sw?.querySelector('.switch__thumb');
  const opts = [...(sw?.querySelectorAll('.switch__opt') ?? [])];
  const bar = document.querySelector('[data-progress]');
  const science = document.querySelector('[data-half-section="science"]');
  const lab = document.querySelector('[data-half-section="lab"]');
  if (!sw || !science || !lab) return;

  let active = 'science';

  const placeThumb = () => {
    const opt = opts.find((o) => o.dataset.half === active);
    if (!opt || !thumb) return;
    thumb.style.setProperty('--x', `${opt.offsetLeft}px`);
    thumb.style.setProperty('--w', `${opt.offsetWidth}px`);
  };

  const setActive = (half) => {
    if (half === active) return;
    active = half;
    sw.dataset.current = half;
    opts.forEach((o) => {
      const on = o.dataset.half === half;
      o.classList.toggle('is-active', on);
      if (on) o.setAttribute('aria-current', 'true');
      else o.removeAttribute('aria-current');
    });
    placeThumb();
  };

  let ticking = false;
  const update = () => {
    ticking = false;
    const y = window.scrollY;
    const vh = window.innerHeight;
    const labTop = lab.offsetTop;
    const half = y + vh * 0.4 >= labTop ? 'lab' : 'science';
    setActive(half);

    const el = half === 'lab' ? lab : science;
    const top = el.offsetTop;
    const span = Math.max(1, el.offsetHeight - vh * 0.6);
    const p = clamp((y + vh * 0.4 - top) / span, 0, 1);
    bar?.style.setProperty('--p', p.toFixed(4));
  };
  const onScroll = () => {
    if (!ticking) {
      ticking = true;
      requestAnimationFrame(update);
    }
  };

  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', () => {
    placeThumb();
    onScroll();
  });
  if ('ResizeObserver' in window) new ResizeObserver(placeThumb).observe(sw);
  document.fonts?.ready.then(placeThumb);

  sw.dataset.current = active;
  placeThumb();
  update();
}
