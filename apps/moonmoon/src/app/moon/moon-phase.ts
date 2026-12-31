const sin = (degrees: number) => Math.sin((degrees * Math.PI) / 180);

/**
 * How far the moon is around its cycle, in degrees: 0 new, 90 first quarter,
 * 180 full, 270 last quarter. From Meeus, "Astronomical Algorithms", ch. 48;
 * good to about an hour.
 */
export function moonAngle(time: number): number {
  const t = (time / 86_400_000 + 2440587.5 - 2451545) / 36525; // centuries since 2000
  const d = 297.8501921 + 445267.1114034 * t; // mean elongation
  const m = 357.5291092 + 35999.0502909 * t; // sun's mean anomaly
  const mm = 134.9633964 + 477198.8675055 * t; // moon's mean anomaly
  const angle =
    d +
    6.289 * sin(mm) -
    2.1 * sin(m) +
    1.274 * sin(2 * d - mm) +
    0.658 * sin(2 * d) +
    0.214 * sin(2 * mm) +
    0.11 * sin(d);
  return ((angle % 360) + 360) % 360;
}

const PHASES = [
  'New moon',
  'Waxing crescent',
  'First quarter',
  'Waxing gibbous',
  'Full moon',
  'Waning gibbous',
  'Last quarter',
  'Waning crescent',
];

export function moonPhase(now = Date.now()) {
  const angle = moonAngle(now);
  // The four named moments last about a day each; the rest of the cycle is in between.
  const nearest = Math.round(angle / 90);
  const isMoment = Math.abs(angle - nearest * 90) < 6.5;
  const index = isMoment ? (nearest % 4) * 2 : Math.floor(angle / 90) * 2 + 1;
  return { name: PHASES[index], angle, isFull: index === 4 };
}
