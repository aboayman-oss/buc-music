// Two short ORIGINAL pieces written for this site, synthesized live, that
// evoke each listener group's era. They stand in for the personal favorites a
// real PML playlist would use (no copyrighted recordings, nothing to download).
import { StepClock } from './scheduler.js';
import { rhodes, pad, bass, flute, pluck, bell, subBass, hit, reverb, softClip, tapeWow } from './instruments.js';
import { pick } from './percussion.js';

// Notes are MIDI numbers; positions are 16th-note steps within a bar.
const OLDER = {
  id: 'older',
  title: 'Era sketch: 1970s–80s soft soul',
  meta: 'Original · electric piano, strings, flute & brushes',
  bpm: 72,
  swing: 0.06,
  tone: 6200, // darker, tape-era top end
  verb: 0.34,
  // Per bar: [voicing, bassRoot] (second entry = change on beat 3)
  bars: [
    [[57, 60, 64, 67], 41], // Fmaj9
    [[55, 60, 64, 69], 45], // Am7
    [[57, 62, 65, 72], 46], // Bbmaj9
    [[58, 62, 65, 67], 48, [58, 62, 64, 67]], // C9sus4 → C9
    [[57, 60, 64, 67], 41], // Fmaj9
    [[57, 60, 65, 69], 50], // Dm7
    [[58, 62, 65, 69], 43], // Gm9
    [[58, 62, 65, 67], 48, [58, 62, 64, 67]], // C9sus4 → C9
  ],
  // [bar, step, midi, lengthInSteps]
  melodies: [
    [
      [0, 4, 69, 4], [0, 8, 72, 4], [0, 12, 76, 4],
      [1, 0, 76, 8], [1, 8, 74, 4], [1, 12, 72, 4],
      [2, 0, 74, 12], [2, 12, 72, 4],
      [3, 0, 70, 8], [3, 8, 69, 4], [3, 12, 67, 4],
      [4, 0, 69, 4], [4, 4, 72, 4], [4, 8, 77, 8],
      [5, 0, 76, 4], [5, 4, 74, 4], [5, 8, 72, 8],
      [6, 0, 74, 4], [6, 4, 70, 4], [6, 8, 69, 4], [6, 12, 67, 4],
      [7, 0, 67, 10],
    ],
    [
      [0, 4, 72, 4], [0, 8, 69, 2], [0, 10, 72, 2], [0, 12, 77, 4],
      [1, 0, 76, 6], [1, 6, 74, 2], [1, 8, 72, 8],
      [2, 0, 74, 4], [2, 4, 77, 4], [2, 8, 74, 8],
      [3, 0, 72, 8], [3, 8, 70, 4], [3, 12, 67, 4],
      [4, 0, 69, 6], [4, 6, 72, 2], [4, 8, 77, 6], [4, 14, 76, 2],
      [5, 0, 74, 8], [5, 8, 72, 4], [5, 12, 69, 4],
      [6, 0, 70, 4], [6, 4, 74, 4], [6, 8, 72, 4], [6, 12, 70, 4],
      [7, 0, 69, 4], [7, 4, 67, 4], [7, 8, 64, 8],
    ],
  ],
};

const YOUNGER = {
  id: 'younger',
  title: 'Era sketch: contemporary chill-pop',
  meta: 'Original · synth plucks, sub bass, bell hook & beat',
  bpm: 84,
  swing: 0.14,
  tone: 16000,
  verb: 0.22,
  bars: [
    [[60, 64, 67, 71], 45], // Am9
    [[57, 60, 64, 67], 41], // Fmaj9
    [[55, 60, 62, 64], 48], // Cadd9
    [[55, 59, 62, 64], 43], // G6
    [[60, 64, 67, 71], 45],
    [[57, 60, 64, 67], 41],
    [[55, 60, 62, 64], 48],
    [[55, 59, 62, 64], 43],
  ],
  melodies: [
    [
      [0, 4, 76, 2], [0, 6, 79, 2], [0, 8, 81, 6], [0, 14, 79, 2],
      [1, 0, 76, 8], [1, 10, 72, 2], [1, 12, 74, 4],
      [2, 4, 76, 2], [2, 6, 79, 2], [2, 8, 79, 4], [2, 12, 76, 2], [2, 14, 74, 2],
      [3, 0, 74, 6], [3, 6, 71, 2], [3, 8, 74, 8],
      [4, 4, 76, 2], [4, 6, 79, 2], [4, 8, 84, 4], [4, 12, 83, 4],
      [5, 0, 81, 8], [5, 8, 79, 4], [5, 12, 76, 4],
      [6, 0, 79, 4], [6, 4, 76, 4], [6, 8, 74, 8],
      [7, 0, 71, 4], [7, 4, 74, 4], [7, 8, 76, 8],
    ],
  ],
};

export const SONGS = { older: OLDER, younger: YOUNGER };
const ARP = [0, 2, 1, 3, 2, 1, 3, 2];

function indexMelody(list) {
  const map = new Map();
  list.forEach(([b, s, m, len]) => map.set(b * 16 + s, [m, len]));
  return map;
}
const MEL = {
  older: OLDER.melodies.map(indexMelody),
  younger: YOUNGER.melodies.map(indexMelody),
};

/**
 * Builds the song's mixer inside `dest` and drives it from a look-ahead clock.
 * Works with live and offline contexts.
 */
export class SongPlayer {
  constructor(ctx, dest, kit) {
    this.ctx = ctx;
    this.dest = dest;
    this.kit = kit;
    this.song = OLDER;
    this.bpm = OLDER.bpm;
    this.clock = null;
    this.bus = null;
  }

  setBpm(bpm) {
    this.bpm = bpm;
    if (this.clock) this.clock.bpm = bpm;
  }

  /** Build the bus graph for the current song. */
  mix() {
    const { ctx } = this;
    const s = this.song;
    const out = ctx.createGain();
    out.gain.value = 0;
    const tone = ctx.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.value = s.tone;
    tone.Q.value = 0.5;
    const sat = softClip(ctx, s.id === 'older' ? 1.8 : 1.2);
    const dry = ctx.createGain();
    dry.gain.value = 0.82;
    const send = ctx.createGain();
    send.gain.value = s.verb;
    const verb = reverb(ctx, s.id === 'older' ? 1.7 : 1.3, 3);
    const wow = s.id === 'older' ? tapeWow(ctx, 0.55) : null;
    const pre = wow ? wow.node : tone;
    if (wow) wow.node.connect(tone);
    dry.connect(pre);
    send.connect(verb).connect(pre);
    tone.connect(sat).connect(out);
    out.connect(this.dest);

    // Instrument groups (so the pad can be side-chained / the keys panned).
    const keys = ctx.createGain();
    const padBus = ctx.createGain();
    const drums = ctx.createGain();
    const lead = ctx.createGain();
    const low = ctx.createGain();
    keys.gain.value = 1;
    padBus.gain.value = 1;
    drums.gain.value = s.id === 'older' ? 0.62 : 0.8;
    lead.gain.value = 1;
    low.gain.value = 1;
    [keys, padBus, lead].forEach((g) => {
      g.connect(dry);
      g.connect(send);
    });
    drums.connect(dry);
    low.connect(dry);
    const sendDrums = ctx.createGain();
    sendDrums.gain.value = 0.25;
    drums.connect(sendDrums).connect(send);

    let trem = null;
    let tremOsc = null;
    if (s.id === 'older' && ctx.createStereoPanner) {
      // Suitcase-piano auto-pan.
      trem = ctx.createStereoPanner();
      tremOsc = ctx.createOscillator();
      tremOsc.frequency.value = 3.4;
      const depth = ctx.createGain();
      depth.gain.value = 0.32;
      tremOsc.connect(depth).connect(trem.pan);
      tremOsc.start();
      keys.disconnect();
      keys.connect(trem);
      trem.connect(dry);
      trem.connect(send);
    }
    return { out, keys, padBus, drums, lead, low, wow, tremOsc };
  }

  start(at = this.ctx.currentTime + 0.06) {
    this.stop(0);
    const s = this.song;
    const bus = (this.bus = this.mix());
    bus.out.gain.setValueAtTime(0, at);
    bus.out.gain.linearRampToValueAtTime(0.9, at + 0.25);
    this.clock = new StepClock(this.ctx, {
      bpm: this.bpm,
      swing: s.swing,
      onStep: (step, t, d) => this.step(step, t, d, bus),
    });
    this.clock.start(at);
  }

  stop(fade = 0.14) {
    this.clock?.stop();
    this.clock = null;
    const bus = this.bus;
    this.bus = null;
    if (!bus) return;
    const t = this.ctx.currentTime;
    const g = bus.out.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(0, t + Math.max(0.01, fade));
    const kill = () => {
      try {
        bus.out.disconnect();
        bus.wow?.stop(this.ctx.currentTime);
        bus.tremOsc?.stop();
      } catch {
        /* already gone */
      }
    };
    if (this.ctx instanceof (window.OfflineAudioContext || Object)) kill();
    else setTimeout(kill, (fade + 0.05) * 1000);
  }

  step(n, t, d, bus) {
    const s = this.song;
    const bar = Math.floor(n / 16) % 8;
    const pos = n % 16;
    const cycle = Math.floor(n / 128);
    const [voicing, root, later] = s.bars[bar];
    const chord = later && pos >= 8 ? later : voicing;
    const nextRoot = s.bars[(bar + 1) % 8][1];
    const ctx = this.ctx;
    const kit = this.kit;
    const mels = MEL[s.id];
    const mel = mels[cycle % mels.length];

    if (s.id === 'older') {
      // Electric piano comping: beats 1 & 3, a soft push into the next bar.
      if (pos === 0 || pos === 8) chord.forEach((m) => rhodes(ctx, bus.keys, t, m, d * 7, pos ? 0.55 : 0.72));
      if (pos === 14 && bar % 2 === 1) chord.forEach((m) => rhodes(ctx, bus.keys, t, m, d * 2, 0.4));
      // Strings swell under each chord.
      if (pos === 0 || (later && pos === 8)) {
        const len = later ? 8 : 16;
        // Three string voices (the top three notes) keep the texture light on phones.
        chord.slice(-3).forEach((m) => pad(ctx, bus.padBus, t, m, d * len, 0.8, { cutoff: 1500, attack: 0.9 }));
      }
      // Bass: root, fifth pickup, root, chromatic approach.
      if (pos === 0) bass(ctx, bus.low, t, root, d * 5, 0.85);
      if (pos === 6) bass(ctx, bus.low, t, root + 7, d * 1.6, 0.55);
      if (pos === 8) bass(ctx, bus.low, t, root + (later || root >= 48 ? 0 : 12), d * 4, 0.7);
      if (pos === 14) bass(ctx, bus.low, t, nextRoot + (nextRoot > root ? -1 : 1), d * 1.6, 0.55);
      // Brushes.
      if (pos === 0) hit(ctx, bus.drums, pick(kit, 'kickSoft'), t, { gain: 0.8 });
      if (pos === 8) hit(ctx, bus.drums, pick(kit, 'kickSoft'), t, { gain: 0.55 });
      if (pos === 4 || pos === 12) hit(ctx, bus.drums, pick(kit, 'brush'), t, { gain: 0.5 });
      if (pos % 2 === 0) hit(ctx, bus.drums, pick(kit, 'brushHat'), t, { gain: pos % 4 ? 0.12 : 0.2, pan: 0.25 });
      // Flute melody.
      const note = mel.get(bar * 16 + pos);
      if (note) flute(ctx, bus.lead, t, note[0], d * note[1] * 0.96, 0.75);
    } else {
      // Pluck arpeggio on 8ths, an octave up, ping-ponging in the stereo field.
      if (pos % 2 === 0) {
        const i = ARP[pos / 2];
        pluck(ctx, bus.keys, t, chord[i % chord.length] + 12, pos % 8 === 0 ? 0.8 : 0.55, { pan: pos % 4 ? 0.35 : -0.35 });
      }
      if (pos === 0) chord.slice(-3).forEach((m) => pad(ctx, bus.padBus, t, m, d * 16, 0.8, { cutoff: 1200, attack: 0.4, level: 0.04 }));
      if (pos === 0) subBass(ctx, bus.low, t, root, d * 6, 0.9);
      if (pos === 7) subBass(ctx, bus.low, t, root, d * 2.6, 0.6);
      if (pos === 10) subBass(ctx, bus.low, t, root + (bar % 2 ? 7 : 0), d * 5, 0.75);
      // Beat, with the pad ducking under each kick (side-chain pump).
      const kick = pos === 0 || pos === 8 || (pos === 10 && bar % 2 === 1);
      if (kick) {
        hit(ctx, bus.drums, pick(kit, 'kickPunch'), t, { gain: pos ? 0.62 : 0.75 });
        const g = bus.padBus.gain;
        g.cancelScheduledValues(t);
        g.setValueAtTime(0.35, t);
        g.linearRampToValueAtTime(1, t + 0.22);
      }
      if (pos === 4 || pos === 12) hit(ctx, bus.drums, pick(kit, 'snap'), t, { gain: 0.5 });
      if (pos % 2 === 0) hit(ctx, bus.drums, pick(kit, pos === 14 && bar % 4 === 3 ? 'hatOpen' : 'hat'), t, { gain: pos % 4 ? 0.1 : 0.16, pan: -0.2 });
      if (pos === 15 && bar % 2 === 0) hit(ctx, bus.drums, pick(kit, 'hat'), t, { gain: 0.06, pan: -0.2 });
      const note = mel.get(bar * 16 + pos);
      if (note) bell(ctx, bus.lead, t, note[0], d * note[1] * 0.9, 0.7);
    }
  }
}
