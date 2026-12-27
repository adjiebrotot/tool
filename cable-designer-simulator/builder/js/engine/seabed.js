/* What stands between a round thing and the sea, K.m/W, by five published formulas: buried, half in the
   seabed, or all of it in the water. FEM needs none of them. They are set beside its answer.

     iec  IEC 60287-2-1: seabed and surface each at one temperature. Buried only.
     cj   Carslaw & Jaeger (1959): the same, with the water's film as a little more seabed on top.
     ms   Morud & Simonsen (2007): a wall between the source and the soil, the seabed at one temperature.
          Buried it is the formula of Bau and Sadhal (1982). Its equation 16 is taken as the integral of
          its equation 12: the two branches meet at |C2| = 1, and both start with 1/(b (pi - b)).
     ov   Ovuworie (2010): the wall, and the water's film on the seabed as well.
     otc  OTC 23033 (Zakarian and others, 2012): as Ovuworie, with the buried part taken as at the depth
          where the pipe is just covered.

   Half buried, all of them share the girth out: b is the angle from the top to the water line, b/pi of
   the surface loses heat to the water and the rest to the seabed (Morud & Simonsen, equation 17).
   The wall is the jacket, or a duct. It belongs in the equations, since it is what keeps the heat from
   crowding into the corner where water, seabed and cable meet, so it is taken out again at the end. */

const { PI, sqrt, acos, acosh, sinh, cosh, sin, tan, atan, atanh, log } = Math;
export const METHODS = [['iec', 'IEC 60287'], ['cj', 'Carslaw & Jaeger'], ['ms', 'Morud & Simonsen'], ['ov', 'Ovuworie'], ['otc', 'OTC 23033']];
const film = m => m === 'cj' || m === 'ov' || m === 'otc';
/* The water's film as a layer of seabed, m. */
export const extra = (m, rho, h) => film(m) ? 1 / (rho * h) : 0;

/* U R / k over the buried part of the surface. H: depth of the centre over the radius. Bp, Bg: the wall
   and the film on the seabed as Biot numbers, U R / k and h R / k. */
export function buriedU(m, H, Bp, Bg) {
  const a = Math.max(1e-3, acosh(Math.max(1, H))), r = Bp / Bg;
  if (m === 'iec') return 1 / (1 / Bp + a);
  if (m === 'cj') return 1 / (1 / Bp + acosh(Math.max(1, H) + 1 / Bg));
  if (m === 'ms') return Bp / sqrt(1 + (Bp * a) ** 2 + 2 * Bp * a / Math.tanh(a));
  return Bp * sinh(a) / sqrt((cosh(a) + Bp * a * sinh(a) + r) ** 2 - (1 + r) ** 2);
}
export function partU(m, H, Bp, Bg) {
  const b = acos(H), s = sin(b), r = Bp / Bg;
  if (m === 'cj') return 1 / (1 / Bp + acosh(1 + 1 / Bg));
  if (m === 'otc') return Bp / sqrt((1 + r) * (1 + 2 * Bp));
  if (m === 'ms') {
    const c = H + s / (b * Bp), t = tan(b / 2), p = s / (b * (PI - b)); if (Math.abs(c - 1) < 1e-6) return p * (1 / t);
    if (c > 1) return 2 * p / sqrt(c * c - 1) * (PI / 2 - atan(sqrt((c + 1) / (c - 1)) * t)); const q = sqrt((1 - c) / (1 + c)); return p / sqrt(1 - c * c) * log((t + q) / (t - q));
  }
  const K = (Bp * b * s - H - r) / (1 + r), p = 2 * Bp * s / ((PI - b) * (1 + r)); if (Math.abs(K - 1) < 1e-6) return p / 2;
  return K < 1 ? p * atan(sqrt((1 - K) / (1 + K))) / sqrt(1 - K * K) : p * atanh(sqrt((K - 1) / (K + 1))) / sqrt(K * K - 1);
}
/* at: 'in' | 'part' | 'out'. d: depth of the centre and De: diameter, m. rho: seabed, K.m/W. Tw: the wall,
   K.m/W. h: film of the water, W/m2K. NaN where the method has no formula. */
export function outside(m, at, d, De, rho, Tw, h) {
  if (at === 'out') return m === 'iec' ? NaN : 1 / (PI * De * h);
  if (at === 'part' && m === 'iec') return NaN; const w = Math.max(1e-4, Tw), k = 1 / rho, R = De / 2, H = d / R, Uw = 1 / (PI * De * w), Bp = Uw * R / k, Bg = h * R / k;
  if (at === 'in') return 1 / (2 * PI * k * buriedU(m, H, Bp, Bg)) - w;
  const b = acos(H) / PI; return 1 / (PI * De * (b / (1 / Uw + 1 / h) + (1 - b) * partU(m, H, Bp, Bg) * k / R)) - w;
}
