// Accessible segmented control / tablist with a sliding thumb.
// Markup: .seg[role=tablist] > button.seg__opt[role=tab][data-value] + .seg__thumb

export function initSeg(seg, { onChange } = {}) {
  const opts = [...seg.querySelectorAll('[role="tab"]')];
  const thumb = seg.querySelector('.seg__thumb');
  let current = opts.find((o) => o.getAttribute('aria-selected') === 'true') || opts[0];

  const place = () => {
    if (!thumb || !current) return;
    thumb.style.setProperty('--x', `${current.offsetLeft}px`);
    thumb.style.setProperty('--w', `${current.offsetWidth}px`);
  };

  const select = (opt, { focus = false, silent = false } = {}) => {
    if (!opt) return;
    const changed = opt !== current;
    opts.forEach((o) => {
      const on = o === opt;
      o.setAttribute('aria-selected', String(on));
      o.tabIndex = on ? 0 : -1;
    });
    current = opt;
    seg.dataset.current = opt.dataset.value;
    place();
    if (focus) opt.focus();
    if (!silent && (changed || opt.dataset.force)) onChange?.(opt.dataset.value);
  };

  opts.forEach((o) => o.addEventListener('click', () => select(o)));

  seg.addEventListener('keydown', (e) => {
    const i = opts.indexOf(document.activeElement);
    if (i < 0) return;
    let next = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = opts[(i + 1) % opts.length];
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = opts[(i - 1 + opts.length) % opts.length];
    else if (e.key === 'Home') next = opts[0];
    else if (e.key === 'End') next = opts[opts.length - 1];
    if (next) {
      e.preventDefault();
      select(next, { focus: true });
    }
  });

  if ('ResizeObserver' in window) new ResizeObserver(place).observe(seg);
  else window.addEventListener('resize', place);
  document.fonts?.ready.then(place);

  select(current, { silent: true });
  requestAnimationFrame(() => requestAnimationFrame(() => seg.classList.add('is-ready')));

  return {
    select: (value, o) => select(opts.find((x) => x.dataset.value === value), o),
    get value() {
      return current?.dataset.value;
    },
  };
}

/**
 * Show the panel whose `attr` matches `value` among `panels`, with a short
 * enter animation. Exits are instant so fast tapping never stacks transitions.
 */
export function swapPanels(panels, attr, value) {
  panels.forEach((p) => {
    const on = p.getAttribute(attr) === value;
    if (on) {
      p.hidden = false;
      p.classList.remove('panel-enter');
      void p.offsetWidth; // restart the enter animation
      p.classList.add('panel-enter');
    } else {
      p.hidden = true;
    }
  });
}
