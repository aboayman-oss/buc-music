// Tap-to-explain glossary terms. Markup inside `root`:
//   <button class="term" type="button" data-term="key">Word</button>
//   <div class="term-pop" data-term-pop hidden role="note"></div>
// `terms` maps key → [display name, plain-language definition (may contain a cite link)].
export function initGlossary(root, terms) {
  const pop = root?.querySelector('[data-term-pop]');
  if (!pop) return;
  const buttons = [...root.querySelectorAll('[data-term]')].filter((t) => terms[t.dataset.term]);
  buttons.forEach((t) => {
    t.setAttribute('aria-expanded', 'false');
    t.addEventListener('click', () => {
      const open = t.getAttribute('aria-expanded') !== 'true';
      buttons.forEach((x) => x.setAttribute('aria-expanded', 'false'));
      if (!open) {
        pop.hidden = true;
        return;
      }
      const [name, def] = terms[t.dataset.term];
      pop.innerHTML = `<strong>${name}:</strong> ${def}`;
      pop.hidden = false;
      pop.classList.remove('panel-enter');
      void pop.offsetWidth;
      pop.classList.add('panel-enter');
      t.setAttribute('aria-expanded', 'true');
    });
  });
}
