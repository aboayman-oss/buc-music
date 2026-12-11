// Shared volume & tempo comfort scale (a teaching guide, not a clinical threshold).
// 0–0.4 calming, 0.4–0.7 engaging, 0.7–1 overstimulating.
import { clamp, lerp } from '../core/motion.js';

const piece = (v, pts) => {
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1];
    const [x1, y1] = pts[i];
    if (v <= x1) return lerp(y0, y1, clamp((v - x0) / (x1 - x0), 0, 1));
  }
  return pts[pts.length - 1][1];
};
const TEMPO_PTS = [[56, 0], [80, 0.4], [110, 0.7], [140, 1]];
const VOL_PTS = [[0, 0], [60, 0.4], [82, 0.7], [100, 1]];

/** Sensory load 0–1 from volume (0–100) and tempo (BPM): the louder or faster wins. */
export const comfortLoad = (volume, bpm) => Math.max(piece(bpm, TEMPO_PTS), piece(volume, VOL_PTS));
export const comfortZone = (load) => (load < 0.4 ? 'calm' : load < 0.7 ? 'engage' : 'over');
