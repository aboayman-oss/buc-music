# buc-music

Interactive companion to the poster **Targeted Music Therapy Protocols in Post-Ischemic Stroke Dementia**
(Neuropsychiatric Pharmacy Project • Badr University in Cairo).

Live at **https://buc-music.vercel.app**. This URL is printed as a QR code on the poster and must never change.

## Structure

- **Part 1: Explore the Science.** Interactive brain map (stroke deficit, PML, MIT, Active MST), the clinical challenge, the three modalities, the benefits, the 68M case protocol and the clinical pharmacist role.
- **Part 2: Interactive Therapy Lab.** Live Web Audio demos and cognitive exercises (in progress).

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
