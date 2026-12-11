// Sunrise / sunset from the NOAA general solar position equations
// (accurate to a couple of minutes, plenty for a teaching timeline).
const rad = (d) => (d * Math.PI) / 180;
const deg = (r) => (r * 180) / Math.PI;

export const CAIRO = { lat: 30.0444, lon: 31.2357, tz: 'Africa/Cairo' };

/** Returns { sunrise, sunset } as Date objects (absolute instants). */
export function sunTimes(date = new Date(), { lat, lon } = CAIRO) {
  const y = date.getUTCFullYear();
  const dayOfYear = Math.floor((Date.UTC(y, date.getUTCMonth(), date.getUTCDate()) - Date.UTC(y, 0, 0)) / 864e5);
  const g = ((2 * Math.PI) / 365) * (dayOfYear - 1);
  const eqtime =
    229.18 *
    (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const decl =
    0.006918 -
    0.399912 * Math.cos(g) +
    0.070257 * Math.sin(g) -
    0.006758 * Math.cos(2 * g) +
    0.000907 * Math.sin(2 * g) -
    0.002697 * Math.cos(3 * g) +
    0.00148 * Math.sin(3 * g);
  const cosH = Math.cos(rad(90.833)) / (Math.cos(rad(lat)) * Math.cos(decl)) - Math.tan(rad(lat)) * Math.tan(decl);
  const ha = deg(Math.acos(Math.min(1, Math.max(-1, cosH))));
  const base = Date.UTC(y, date.getUTCMonth(), date.getUTCDate());
  const sunriseMin = 720 - 4 * (lon + ha) - eqtime;
  const sunsetMin = 720 - 4 * (lon - ha) - eqtime;
  return { sunrise: new Date(base + sunriseMin * 6e4), sunset: new Date(base + sunsetMin * 6e4) };
}

/** Minutes since local midnight in the given IANA time zone. */
export function localMinutes(d, tz = CAIRO.tz) {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: tz }).formatToParts(d);
    const h = Number(parts.find((p) => p.type === 'hour').value);
    const m = Number(parts.find((p) => p.type === 'minute').value);
    return h * 60 + m;
  } catch {
    return (d.getUTCHours() * 60 + d.getUTCMinutes() + 120) % 1440; // UTC+2 fallback
  }
}

export const fmtMinutes = (min) => {
  const m = ((Math.round(min) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
};
