// Hand-drawn line art (64×64) for the memory cards and the anomia pictures.
// Strokes inherit currentColor; `.f` parts are filled.

export const ART = {
  // ---- Music, 1970s–80s and today ----
  cassette: {
    label: 'Cassette',
    d: '<rect x="7" y="15" width="50" height="34" rx="4"/><rect x="16" y="22" width="32" height="12" rx="2"/><circle cx="24" cy="28" r="3"/><circle cx="40" cy="28" r="3"/><path d="M18 49l4-8h20l4 8"/>',
  },
  record: {
    label: 'Record',
    d: '<circle cx="32" cy="32" r="24"/><circle cx="32" cy="32" r="8"/><circle class="f" cx="32" cy="32" r="2"/><path d="M32 15a17 17 0 0 1 17 17M15 32a17 17 0 0 0 9 15"/>',
  },
  headphones: {
    label: 'Headphones',
    d: '<path d="M12 40v-7a20 20 0 0 1 40 0v7"/><rect x="8" y="37" width="10" height="17" rx="4"/><rect x="46" y="37" width="10" height="17" rx="4"/>',
  },
  drum: {
    label: 'Hand drum',
    d: '<ellipse cx="32" cy="15" rx="17" ry="5"/><path d="M15 15c0 14 5 27 7 39h20c2-12 7-25 7-39"/><path d="M17 26c9 4 21 4 30 0M22 15l6 11M42 15l-6 11"/>',
  },
  piano: {
    label: 'Piano',
    d: '<rect x="7" y="17" width="50" height="31" rx="3"/><path d="M15.3 48V33M23.6 48V33M32 48V17M40.3 48V33M48.6 48V33"/><path class="f" d="M13 17h5v16h-5zM21.3 17h5v16h-5zM38 17h5v16h-5zM46.3 17h5v16h-5z"/>',
  },
  // ---- Everyday ----
  teacup: {
    label: 'Teacup',
    d: '<path d="M13 26h31v8a15.5 15.5 0 0 1-31 0z"/><path d="M44 29h3a6 6 0 0 1 0 12h-5"/><path d="M8 53c9 4 37 4 46 0"/><path d="M23 19c-2-3 2-5 0-9M33 19c-2-3 2-5 0-9"/>',
  },
  water: {
    label: 'Glass of water',
    d: '<path d="M17 10h30l-4 44H21z"/><path d="M19.5 27c4 2 8.5 2 12.5 0s8.5-2 12.5 0"/><circle cx="27" cy="38" r="1.6"/><circle cx="36" cy="44" r="1.3"/>',
  },
  lamp: {
    label: 'Light bulb',
    d: '<path d="M32 9a15 15 0 0 1 8.5 27.4V42h-17v-5.6A15 15 0 0 1 32 9z"/><path d="M25 47h14M27 52h10M28 26l4 6 4-6"/>',
  },
  phone: {
    label: 'Telephone',
    d: '<path d="M8 25c0-9 48-9 48 0v5H45v-5c-7-2-19-2-26 0v5H8z"/><path d="M19 30l-6 16v7h38v-7l-6-16"/><circle cx="32" cy="43" r="6"/>',
  },
  clock: {
    label: 'Clock',
    d: '<circle cx="32" cy="33" r="22"/><path d="M32 33V20M32 33l9 6"/><path d="M32 13v3M52 33h-3M32 53v-3M12 33h3"/><path d="M15 11l-5 5M49 11l5 5"/>',
  },
  // ---- Anomia pictures ----
  kettle: {
    label: 'Kettle',
    d: '<path d="M14 52c0-17 7-27 18-27s18 10 18 27z"/><path d="M8 52h48"/><path d="M24 25c0-5 16-5 16 0"/><circle cx="32" cy="18" r="2.5"/><path d="M20 27c0-15 24-15 24 0"/><path d="M15 41L7 30h5l6 6"/>',
  },
  glasses: {
    label: 'Glasses',
    d: '<circle cx="19" cy="35" r="10"/><circle cx="45" cy="35" r="10"/><path d="M29 34q3-4 6 0"/><path d="M9 33L4 26M55 33l5-7"/>',
  },
  umbrella: {
    label: 'Umbrella',
    d: '<path d="M8 32a24 21 0 0 1 48 0q-4-4-8 0q-4-4-8 0q-4-4-8 0q-4-4-8 0q-4-4-8 0q-4-4-8 0z"/><path d="M32 32v18a4 4 0 0 1-8 0M32 11V7"/>',
  },
  scissors: {
    label: 'Scissors',
    d: '<circle cx="19" cy="47" r="7"/><circle cx="45" cy="47" r="7"/><path d="M23 41L48 8M41 41L16 8"/><circle class="f" cx="32" cy="27.5" r="1.8"/>',
  },
  metronome: {
    label: 'Metronome',
    d: '<path d="M17 53L27 10h10l10 43z"/><path d="M13 53h38"/><path d="M32 46l11-28"/><rect x="36" y="27" width="6" height="5" rx="1" transform="rotate(21 39 29.5)"/><path d="M25 39h4M24 44h4"/>',
  },
  tambourine: {
    label: 'Tambourine',
    d: '<circle cx="32" cy="32" r="23"/><circle cx="32" cy="32" r="16"/><g class="f"><circle cx="32" cy="12.5" r="3"/><circle cx="48.9" cy="22.3" r="3"/><circle cx="48.9" cy="41.7" r="3"/><circle cx="32" cy="51.5" r="3"/><circle cx="15.1" cy="41.7" r="3"/><circle cx="15.1" cy="22.3" r="3"/></g>',
  },
  harmonica: {
    label: 'Harmonica',
    d: '<rect x="5" y="21" width="54" height="22" rx="4"/><path d="M5 30h54"/><path class="f" d="M10 34h3v5h-3zM16.5 34h3v5h-3zM23 34h3v5h-3zM29.5 34h3v5h-3zM36 34h3v5h-3zM42.5 34h3v5h-3zM49 34h3v5h-3z"/>',
  },
  accordion: {
    label: 'Accordion',
    d: '<rect x="5" y="15" width="12" height="34" rx="2"/><rect x="47" y="15" width="12" height="34" rx="2"/><path d="M17 15l5 34 5-34 5 34 5-34 5 34 5-34"/><path d="M17 15h30M17 49h30"/><g class="f"><circle cx="53" cy="22" r="1.5"/><circle cx="53" cy="28" r="1.5"/><circle cx="53" cy="34" r="1.5"/><circle cx="53" cy="40" r="1.5"/></g>',
  },
  xylophone: {
    label: 'Xylophone',
    d: '<rect x="6" y="12" width="7" height="42" rx="2"/><rect x="16" y="15" width="7" height="36" rx="2"/><rect x="26" y="18" width="7" height="30" rx="2"/><rect x="36" y="21" width="7" height="24" rx="2"/><rect x="46" y="24" width="7" height="18" rx="2"/><path d="M50 58l9-9"/><circle class="f" cx="60" cy="47.5" r="2.6"/>',
  },
};

export const artSVG = (key, cls = 'art') =>
  `<svg class="${cls}" viewBox="0 0 64 64" aria-hidden="true" focusable="false">${ART[key].d}</svg>`;
