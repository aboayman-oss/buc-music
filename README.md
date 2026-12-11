# buc-music

Interactive companion to the poster **Targeted Music Therapy Protocols in Post-Ischemic Stroke Dementia**
(Neuropsychiatric Pharmacy Project • Badr University in Cairo).

Live at **https://buc-music.vercel.app**. This URL is printed as a QR code on the poster and must never change.

## Structure

- **Part 1: Explore the Science.** Interactive brain map (stroke deficit, PML, MIT, Active MST), the clinical challenge, the three modalities, the benefits, the 68M case protocol and the clinical pharmacist role.
- **Part 2: Interactive Therapy Lab.** Live Web Audio demos and cognitive exercises (games in progress):
  - **Demo A: PML listening station.** Two short original pieces (1970s–80s soft soul vs contemporary chill-pop), a live oscilloscope, volume and tempo controls, and a comfort guide.
  - **Demo B: MIT trainer.** A formant singing voice intones three functional phrases on two pitches a minor third apart, with synced syllable highlighting and a scored left-hand tap pad.
  - **Demo C: Active MST pads.** Hand drum (centre/edge), maracas and clap pads, plus a 12-beat "Follow the beat" timing exercise.

## Audio architecture (`src/audio/`)

- `engine.js` holds one shared AudioContext, created inside the first tap in the lab. It sets the iOS audio session to `playback` so the silent switch doesn't mute it, and falls back to a silent `<audio>` loop on older iOS. Output runs through a safety limiter. `claim()` makes sure only one demo plays at a time. Audio stops when the tab is hidden.
- `scheduler.js` is a look-ahead step clock, so main-thread work never makes the music stumble.
- `instruments.js` and `songs.js` hold the synthesized instruments and the two original arrangements.
- `percussion.js` renders percussion once into buffers with an OfflineAudioContext, which gives the lowest-latency playback.
- `voice.js` is the formant singer used for MIT.

The lab is code-split (`src/lab/`) and loads as the visitor approaches Part 2.

## Develop

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # outputs to dist/
```

Built with Vite and plain JavaScript modules. There is no framework and no paid service. Fonts are Inter and Newsreader (SIL OFL), self-hosted via Fontsource. All audio is synthesized in the browser.

## Deploy

Vercel deploys `main` to production through the GitHub integration. `vercel.json` pins the Vite build (`npm run build` → `dist`). Work on the `preview` branch to get a Vercel preview URL first.

Educational material only: not medical advice.
