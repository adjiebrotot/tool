/* Solar Farm Site Optimiser: the energy engine.
 *
 * Pure functions on plain arrays, no page and no network, so the worker, the page and the
 * audit (Node) run the same code. Angles are radians unless a name ends in Deg.
 *
 *   sunYear()      one year of weather, with the sun's place in every daylight step
 *   geometry()     what a row sees at a spacing: sky, ground and its neighbours, by sun angle
 *   lightYear()    light on the panel and panel power for every step (M6 to M8)
 *   clip()         grid MWh a year for a ratio of panel MW to grid MW
 *   slopeCurves()  how a year changes with a table's climb and with higher or lower rows (M9)
 *
 * Directions: x is across the rows (east for trackers and east-west tables, towards the
 * equator for fixed tables), y along them, z up. The sun's angle "th" and a panel's angle
 * "be" are measured in the x-z plane from straight up, positive towards +x. */

export const D2R = Math.PI / 180, HOUR = 3600000, DAY = 86400000;
export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

/* ── The technology records (IN14 to IN18). Prices are assumed, see the page's own date. ── */
export const PANELS = {
  one:  { name: 'One-sided', gamma: -0.0035, back: 0,   shade: 'half', wm2: 215, price: 0.33 },
  two:  { name: 'Two-sided', gamma: -0.0030, back: 0.8, shade: 'half', wm2: 225, price: 0.35 },
  thin: { name: 'Thin film', gamma: -0.0032, back: 0,   shade: 'even', wm2: 190, price: 0.34 }
};
export const INVERTERS = {
  central: { name: 'Central', eff: 0.98,  unlike: 0.010, price: 0.053 },
  string:  { name: 'String',  eff: 0.982, unlike: 0.004, price: 0.069 }
};
export const MOUNTS = {
  track: { name: 'Tracker', frame: 0.17 },
  fixed: { name: 'Fixed', frame: 0.13 },
  ew:    { name: 'East-west', frame: 0.13 }
};
/* ── The losses (IN37 to IN46), each taken once, on its own line ── */
export const LOSSES = {
  reflect: 0.05,   // ASHRAE's b0, for direct light
  skyGlass: 0.04,  // C19: reflection off the glass, light from the sky
  dirt: 0.02, unlike: 0.01, first: 0.015, label: 0.01, wiring: 0.02, joints: 0.005,
  station: 0.015, stops: 0.02, real: 0.05, fade: 0.007
};
// IN42: energy cut inside the hour, by panel MW for each grid MW.
export const INSIDE = [[1.0, 0], [1.2, 0.009], [1.3, 0.015], [1.5, 0.025], [2.0, 0.035]];
export function insideLoss(ratio, table = INSIDE) {
  if (ratio <= table[0][0]) return table[0][1];
  for (let i = 1; i < table.length; i++) if (ratio <= table[i][0]) {
    const [a, b] = table[i - 1], [c, d] = table[i];
    return b + (d - b) * (ratio - a) / (c - a);
  }
  return table[table.length - 1][1];
}
export const THERMAL = { u0: 25, u1: 6.84, wind: 0.8 };

/* ── The sun (NOAA's general solar position formulas, the same as re-weather.js) ── */
export function sun(t, lat, lon) {
  const d = new Date(t), y = d.getUTCFullYear(), y0 = Date.UTC(y, 0, 1), doy = Math.floor((t - y0) / DAY);
  const hr = (t - y0 - doy * DAY) / HOUR, ny = (Date.UTC(y + 1, 0, 1) - y0) / DAY;
  const g = 2 * Math.PI / ny * (doy + (hr - 12) / 24), cg = Math.cos(g), sg = Math.sin(g), c2 = Math.cos(2 * g), s2 = Math.sin(2 * g);
  const eq = 229.18 * (0.000075 + 0.001868 * cg - 0.032077 * sg - 0.014615 * c2 - 0.040849 * s2);
  const dec = 0.006918 - 0.399912 * cg + 0.070257 * sg - 0.006758 * c2 + 0.000907 * s2 - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const ha = ((hr * 60 + eq + 4 * lon) / 4 - 180) * D2R, ph = lat * D2R;
  const cz = Math.sin(ph) * Math.sin(dec) + Math.cos(ph) * Math.cos(dec) * Math.cos(ha);
  // East, north and up parts of the direction to the sun.
  return {
    e: -Math.cos(dec) * Math.sin(ha), n: Math.sin(dec) * Math.cos(ph) - Math.cos(dec) * Math.sin(ph) * Math.cos(ha), u: clamp(cz, -1, 1),
    i0: 1361 * (1.00011 + 0.034221 * cg + 0.00128 * sg + 0.000719 * c2 + 0.000077 * s2)
  };
}
// Erbs: the share of light that comes from the sky, when a record has no split.
export function erbs(kt) {
  return kt <= 0.22 ? 1 - 0.09 * kt : kt <= 0.8 ? 0.9511 - 0.1604 * kt + 4.388 * kt * kt - 16.638 * kt ** 3 + 12.336 * kt ** 4 : 0.165;
}

/* ── A year of weather, step by step ──
   wx is re-weather.js's record: hourly columns from t0 (UTC), each value the mean over the
   hour its stamp starts. Light: G flat, F from the sky. own is the reader's record, if any:
   { t0, step (minutes), G: [...], F?: [...], plane: 'flat' | 'panel' }.
   zone names the clock the evening hours are on. */
export function sunYear(wx, site, own) {
  const { lat, lon, yr } = site, y0 = Date.UTC(yr, 0, 1), y1 = Date.UTC(yr + 1, 0, 1);
  const stepH = own ? own.step / 60 : 1, dt = stepH * HOUR;
  const N = Math.round((y1 - y0) / dt), at = (col, i) => {
    let v = i >= 0 && i < wx.n ? col[i] : null;
    for (let d = 1; d <= 7 && v == null; d++) v = col[i - 24 * d] ?? col[i + 24 * d] ?? null;
    return v;
  };
  const clock = clockOf(site.zone, lon), out = {
    n: 0, N, stepH, lat, lon, yr, zone: site.zone, south: lat < 0,
    e: new Float32Array(N), no: new Float32Array(N), u: new Float32Array(N), i0: new Float32Array(N),
    B: new Float32Array(N), D: new Float32Array(N), T: new Float32Array(N), w: new Float32Array(N),
    k: new Int32Array(N), ghi: 0, dif: 0
  };
  const hourOf = new Uint8Array(N), monthOf = new Uint8Array(N), dayOf = new Int32Array(N);
  let m = 0;
  // The year runs on the site's own clock, so its first and last steps are midnight there.
  const off0 = clock(y0) * HOUR;
  for (let j = 0; j < N; j++) {
    const t = y0 - off0 + j * dt, loc = new Date(t + clock(t) * HOUR);
    hourOf[j] = loc.getUTCHours(); monthOf[j] = loc.getUTCMonth(); dayOf[j] = Math.floor((j * dt) / DAY);
    // A clock half an hour off UTC takes part of each of two UTC hours.
    const xi = (t - wx.t0) / HOUR, i = Math.floor(xi + 1e-9), fr = own ? 0 : xi - i;
    const mix = col => { const a = at(col, i); if (fr < 1e-6) return a; const b = at(col, i + 1); return a == null ? b : b == null ? a : (1 - fr) * a + fr * b; };
    let G = mix(wx.G), F = mix(wx.F);
    const ratioF = G > 0 && F != null ? clamp(F / G, 0, 1) : null;
    let scale = null;
    if (own) {
      const q = Math.round((t - own.t0) / dt), v = q >= 0 && q < own.G.length ? own.G[q] : null;
      if (v != null) {
        if (own.plane === 'panel') scale = v;
        else { G = v; F = own.F && own.F[q] != null ? own.F[q] : ratioF == null ? null : ratioF * v; }
      }
    }
    if (!(G > 0) && !(scale > 0)) continue;
    // The sun in the middle of the part of the step it is up.
    let s = sun(t + dt / 2, lat, lon);
    const s0 = sun(t, lat, lon), s1 = sun(t + dt, lat, lon);
    if (s0.u <= 0 || s1.u <= 0) {
      let a = 0, b = 1;
      if (s0.u <= 0 && s1.u <= 0 && s.u <= 0) { s = null; }
      else {
        for (let q = 0; q < 12 && s0.u <= 0; q++) { const c = q / 12; if (sun(t + c * dt, lat, lon).u <= 0) a = c; else break; }
        for (let q = 12; q > 0 && s1.u <= 0; q--) { const c = q / 12; if (sun(t + c * dt, lat, lon).u <= 0) b = c; else break; }
        s = sun(t + (a + b) / 2 * dt, lat, lon);
      }
    }
    if (!s || s.u < 0.01) {
      if (!(G > 0)) continue;
      // Twilight in the hour's mean: all of it from the sky.
      const v = s || sun(t + dt / 2, lat, lon), h = Math.hypot(v.e, v.n) || 1;
      s = { e: v.e / h, n: v.n / h, u: 0.01, i0: v.i0 }; F = G;
    }
    G = Math.max(G || 0, 0);
    if (F == null) F = G * erbs(clamp(G / (s.i0 * s.u), 0, 1));
    F = clamp(F, 0, G);
    // Direct light square to the sun, never more than clear air lets through.
    let B = (G - F) / s.u;
    if (B > 0.82 * s.i0) { B = 0.82 * s.i0; F = Math.max(F, G - B * s.u); }
    out.e[m] = s.e; out.no[m] = s.n; out.u[m] = s.u; out.i0[m] = s.i0;
    out.B[m] = B; out.D[m] = F;
    const T = at(wx.T, i), w = at(wx.W10, i);
    out.T[m] = T == null ? 25 : T; out.w[m] = w == null ? 1 : w;
    out.k[m] = j; out.ghi += G * stepH / 1000; out.dif += F * stepH / 1000;
    if (scale != null) (out.panel || (out.panel = new Float32Array(N).fill(-1)))[m] = scale;
    m++;
  }
  out.n = m;
  for (const c of ['e', 'no', 'u', 'i0', 'B', 'D', 'T', 'w', 'k']) out[c] = out[c].slice(0, m);
  if (out.panel) out.panel = out.panel.slice(0, m);
  out.hourOf = hourOf; out.monthOf = monthOf; out.dayOf = dayOf;
  return out;
}
/* Hours ahead of UTC at a time, on a named clock, or by longitude when there is none. */
export function clockOf(zone, lon) {
  let f = null;
  try { if (zone) f = new Intl.DateTimeFormat('en-GB', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }); } catch (e) { f = null; }
  if (!f) { const o = Math.round(lon / 15); return () => o; }
  const kept = new Map();
  return t => {
    const d = Math.floor(t / HOUR / 6);
    if (kept.has(d)) return kept.get(d);
    const p = {};
    for (const x of f.formatToParts(new Date(d * 6 * HOUR))) p[x.type] = +x.value;
    const o = (Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - d * 6 * HOUR) / HOUR;
    kept.set(d, o);
    return o;
  };
}

/* ── Shade ──
   M8: the share of a panel in the shade of the next row on the sun's side. pw is the spacing
   over the panel's width, tanG how far that row stands up (+) or down for each metre across. */
export function shade(th, be, pw, tanG) {
  const c = Math.cos(th - be);
  if (c <= 1e-4) return 0;
  // How far apart the rows stand, looking from the sun: a higher neighbour closes the gap.
  const up = Math.cos(th) - tanG * Math.abs(Math.sin(th));
  const f = 1 - pw * up / c;
  return f <= 0 ? 0 : f >= 1 ? 1 : f;
}
/* The share of direct light lost with a share f of the panel shaded. A half-cell panel is
   two halves of 12 cell rows: the first row in shade stops its whole half. Thin film loses
   light in step. Rows of panels up the table share the shade, the lowest first. */
export function shadeLoss(f, kind, rows = 1) {
  if (f <= 0) return 0;
  if (kind === 'even') return f;
  let s = 0;
  for (let r = 0; r < rows; r++) {
    const g = clamp(f * rows - r, 0, 1);
    s += 0.5 * Math.min(1, 24 * g) + 0.5 * Math.min(1, Math.max(0, (g - 0.5) * 24));
  }
  return s / rows;
}
/* How a tracker turns: to face the sun, turning back before its row shades the next.
   tanG is the slope it allows for (0: as if the ground were flat). */
export function trackAngle(th, pw, limit, tanG = 0, back = true) {
  let be = th;
  if (back) {
    const c = pw * (Math.cos(th) - tanG * Math.abs(Math.sin(th)));
    if (c < 1) be = th - Math.sign(th) * Math.acos(clamp(c, -1, 1));
  }
  return clamp(be, -limit, limit);
}

/* ── What a row sees ──
   A two-dimensional picture of long rows. For a table's angle it gives, for the front and the
   back: the share of the view that is open sky past the neighbours, and the share that is
   ground. The ground is taken as evenly lit, its mean over one spacing, as pvlib does. */
const NB = 24, NP = 5, NR = 40;
function view(segs, p, seg, side) {
  const [x0, z0, x1, z1] = seg; let sky = 0, see = 0;
  const nxs = -(z1 - z0), nzs = x1 - x0, L = Math.hypot(nxs, nzs), nx = nxs / L * side, nz = nzs / L * side, tx = (x1 - x0) / L, tz = (z1 - z0) / L;
  for (let q = 0; q < NP; q++) {
    const s = (q + 0.5) / NP, px = x0 + (x1 - x0) * s, pz = z0 + (z1 - z0) * s;
    for (let r = 0; r < NR; r++) {
      // Equal shares of a flat plate's view: equal steps in the sine from the normal.
      const sn = -1 + (2 * r + 1) / NR, cs = Math.sqrt(1 - sn * sn), dx = nx * cs + tx * sn, dz = nz * cs + tz * sn;
      let hit = false;
      if (Math.abs(dx) > 1e-6) {
        const dir = dx > 0 ? 1 : -1;
        for (let k = 0; k <= 8 && !hit; k++) for (const g of segs) {
          if (k === 0 && g === seg) continue;
          const o = dir * k * p, ax = g[0] + o - px, az = g[1] - pz, bx = g[2] + o - px, bz = g[3] - pz;
          const ca = ax * dz - az * dx, cb = bx * dz - bz * dx;
          if ((ca > 0) === (cb > 0)) continue;
          const t = ca / (ca - cb), hx = ax + (bx - ax) * t, hz = az + (bz - az) * t;
          if (hx * dx + hz * dz > 1e-6) {
            // A row is in the way only above the ground the ray would have met first.
            hit = pz + dz * (hx * dx + hz * dz) > 0;
            if (hit) break;
          }
        }
      }
      if (!hit) { if (dz >= 0) sky++; else see++; }
    }
  }
  return { sky: sky / (NP * NR), see: see / (NP * NR) };
}
function groundSky(segs, p) {
  const M = 48; let sum = 0;
  for (let b = 0; b < NB; b++) {
    const px = (b + 0.5) / NB * p; let s = 0;
    for (let r = 0; r < M; r++) {
      const sn = -1 + (2 * r + 1) / M, cs = Math.sqrt(1 - sn * sn), dx = sn, dz = cs, dir = dx > 0 ? 1 : -1;
      let hit = false;
      for (let k = -1; k <= 7 && !hit; k++) for (const g of segs) {
        const o = dir * k * p, ax = g[0] + o - px, az = g[1], bx = g[2] + o - px, bz = g[3];
        const ca = ax * dz - az * dx, cb = bx * dz - bz * dx;
        if ((ca > 0) !== (cb > 0)) { hit = true; break; }
      }
      if (!hit) s++;
    }
    sum += s / M;
  }
  return sum / NB;
}
// The share of the ground that is lit, for a sun at th.
function lit(segs, p, th) {
  if (Math.abs(th) > 89 * D2R) return 0;
  const tn = Math.tan(th); let lo = Infinity, hi = -Infinity;
  for (const g of segs) { const a = g[0] - g[1] * tn, b = g[2] - g[3] * tn; lo = Math.min(lo, a, b); hi = Math.max(hi, a, b); }
  return Math.max(0, 1 - (hi - lo) / p);
}

export const STEP_TH = 2 * D2R;
/* Everything a spacing decides, on flat ground, by the sun's angle across the rows.
   d: { mount, pw (spacing over panel width), tilt, limit, W, H (middle of the table above ground) }.
   Faces: one, or the east and west halves of an east-west table. */
export function geometry(d) {
  const { mount, W = 2.38 } = d, p = d.pw * W;
  const nth = Math.round(Math.PI / STEP_TH) + 1;
  const make = segs => {
    const gs = groundSky(segs, p);
    return segs.map(seg => [1, -1].map(side => { const v = view(segs, p, seg, side); return { sky: v.sky, gsky: gs * v.see, see: v.see }; }));
  };
  const faces = mount === 'ew' ? 2 : 1, g = { ...d, p, faces, nth, sky: [], gsky: [], glit: [], bsky: [], bgsky: [], bglit: [] };
  for (let f = 0; f < faces; f++) for (const c of ['sky', 'gsky', 'glit', 'bsky', 'bgsky', 'bglit']) g[c].push(new Float32Array(nth));
  let segs = null, seen = null;
  for (let i = 0; i < nth; i++) {
    const th = -Math.PI / 2 + i * STEP_TH;
    if (mount === 'track') {
      if (i > (nth - 1) / 2) { // the other side of noon is the mirror
        const m = nth - 1 - i;
        for (const c of ['sky', 'gsky', 'glit', 'bsky', 'bgsky', 'bglit']) g[c][0][i] = g[c][0][m];
        continue;
      }
      const be = trackAngle(th, d.pw, d.limit, 0, d.back !== false), H = d.H || 1.7, h = W / 2;
      segs = [[-h * Math.cos(be), H + h * Math.sin(be), h * Math.cos(be), H - h * Math.sin(be)]];
      seen = make(segs);
    } else if (!segs) {
      const b = d.tilt, low = d.low || 0.7, w = W * Math.cos(b), z = W * Math.sin(b);
      // Fixed: the low edge faces the equator (+x). East-west: a ridge with a face each way.
      segs = mount === 'fixed' ? [[-w / 2, low + z, w / 2, low]] : [[0.05, low + z, w + 0.05, low], [-w - 0.05, low, -0.05, low + z]];
      seen = make(segs);
    }
    const l = lit(segs, p, th);
    for (let f = 0; f < faces; f++) {
      const [a, b] = seen[f];
      g.sky[f][i] = a.sky; g.gsky[f][i] = a.gsky; g.glit[f][i] = l * a.see;
      g.bsky[f][i] = b.sky; g.bgsky[f][i] = b.gsky; g.bglit[f][i] = l * b.see;
    }
  }
  return g;
}

/* The sky a front face sees past the row on its low side, for that row standing tanG higher
   for each metre across, less the same on level ground. */
function skyShift(be, pw, tanG) {
  const b = Math.abs(be), c = Math.cos(b), s = Math.sin(b); let d = 0;
  for (let q = 0; q < NP; q++) {
    const o = (q + 0.5) / NP - 0.5, zx = (0.5 + o) * s, run = pw - (0.5 + o) * c;
    const p0 = Math.max(0, Math.atan2(zx, run)), p1 = Math.max(0, Math.atan2(zx + pw * tanG, run));
    d += (Math.cos(b + p1) - Math.cos(b + p0)) / 2;
  }
  return d / NP;
}
// ASHRAE's rule for the light a glass front reflects.
export const glass = (ca, b0) => ca <= 0.05 ? 0 : Math.max(0, 1 - b0 * (1 / ca - 1));

/* Power before the inverter for every daylight step, as kW per kW of panels, and the year's
   light by step of the loss chain. o:
     panel (a PANELS record), b0, skyGlass, albedo, keep (what the losses before the inverter
     leave), thermal, climb (m per m towards +y), tanE and tanW (the next rows' slope on the +x
     and -x side), slopes (the tracker allows for them), open (no neighbours at all), rows.
   sums: poa (light on the open, truly tracking panel is asked for with geometry's own back:false). */
export function lightYear(Y, g, o) {
  const n = Y.n, out = o.out || new Float32Array(n), P = o.panel, b0 = o.b0 ?? LOSSES.reflect, sg = 1 - (o.skyGlass ?? LOSSES.skyGlass);
  const al = o.albedo ?? 0.2, keep = o.keep ?? 1, th0 = o.thermal || THERMAL, a = o.climb || 0, tE = o.tanE || 0, tW = o.tanW || 0;
  const ca = 1 / Math.sqrt(1 + a * a), sa = a * ca, open = !!o.open, track = g.mount === 'track', rows = o.rows || g.rows || 1, sum = { poa: 0, glass: 0, light: 0, back: 0, cool: 0, dc: 0 };
  const eq = Y.south ? 1 : -1, nf = g.faces, h = Y.stepH / 1000, tc = Math.cos((o.turn || 0) * D2R), ts = Math.sin((o.turn || 0) * D2R);
  for (let i = 0; i < n; i++) {
    const e = Y.e[i] * tc - Y.no[i] * ts, no = Y.no[i] * tc + Y.e[i] * ts, u = Y.u[i], B = Y.B[i], D = Y.D[i], i0 = Y.i0[i];
    // Across the rows, along them, and up from a table that climbs.
    let sx, sy, sz;
    if (g.mount === 'fixed') { sx = no * eq; sy = e; sz = u; }
    else { sx = e; sy = no * ca + u * sa; sz = -no * sa + u * ca; }
    const th = Math.atan2(sx, sz), pr = Math.sqrt(Math.max(0, 1 - sy * sy)), tg = sx >= 0 ? tE : tW;
    const aH = clamp(B / i0, 0, 1), Bn = B + aH * D / Math.max(u, 0.0175), Dd = (1 - aH) * D, Bh = Bn * u;
    let G = 0, poa = 0, gl = 0, bk = 0;
    const be = track ? trackAngle(o.slopes ? th : Math.atan2(e, u), g.pw, g.limit, o.slopes ? tg : 0, g.back !== false) : g.tilt;
    // The views are kept by the angle the row would turn to on level ground.
    const thv = track ? Math.atan2(e, u) : th, q = clamp((thv + Math.PI / 2) / STEP_TH, 0, g.nth - 1.001), j = q | 0, w = q - j;
    for (let f = 0; f < nf; f++) {
      const bf = f ? -be : be, c = Math.cos(th - bf) * pr;
      const cb = Math.cos(bf), vo = (1 + cb * ca) / 2, go = (1 - cb * ca) / 2;
      let v = vo, gs = go, gb = go, loss = 0;
      if (!open) {
        const A = g.sky[f], C = g.gsky[f], E = g.glit[f];
        v = (A[j] + (A[j + 1] - A[j]) * w) * (a ? (1 + cb * ca) / (1 + cb) : 1);
        gs = C[j] + (C[j + 1] - C[j]) * w; gb = E[j] + (E[j + 1] - E[j]) * w;
        const tl = bf >= 0 ? tE : tW;
        if (tl && bf) v = Math.max(0, v + skyShift(bf, g.pw, tl));
        if (c > 0) { const s = shade(th, bf, g.pw, tg); if (s > 0) loss = shadeLoss(s, P.shade, rows); }
      }
      const dir = c > 0 ? Bn * c : 0, kd = c > 0 ? glass(c, b0) : 0, ground = al * (Bh * gb + Dd * gs);
      let got = dir * kd * (1 - loss) + sg * Dd * v + ground;
      poa += dir * (1 - loss) + Dd * v + ground;
      gl += got;
      if (P.back && !open) {
        const A = g.bsky[f], C = g.bgsky[f], E = g.bglit[f];
        let r = Dd * (A[j] + (A[j + 1] - A[j]) * w) + al * (Bh * (E[j] + (E[j + 1] - E[j]) * w) + Dd * (C[j] + (C[j + 1] - C[j]) * w));
        if (c < 0) r += Bn * -c * glass(-c, b0) * (1 - shadeLoss(shade(th, bf + Math.PI, g.pw, tg), P.shade, rows));
        bk += r; got += P.back * r;
      }
      G += got;
      if (nf > 1) { // each half has its own strings
        const Tc = Y.T[i] + got / (th0.u0 + th0.u1 * th0.wind * Y.w[i]), k = got / 1000 * (1 + P.gamma * (Tc - 25));
        sum.dc += k * h * 500; out[i] = (f ? out[i] : 0) + k * keep / 2;
      }
    }
    poa /= nf; gl /= nf; bk /= nf; G /= nf;
    // The reader's own record on the panel's plane sets the light, the model only its split.
    if (Y.panel && Y.panel[i] >= 0 && poa > 0) { const s = Y.panel[i] / poa; poa *= s; gl *= s; bk *= s; G *= s; if (nf > 1) out[i] *= s; }
    if (nf === 1) {
      const Tc = Y.T[i] + G / (th0.u0 + th0.u1 * th0.wind * Y.w[i]), k = Math.max(0, G / 1000 * (1 + P.gamma * (Tc - 25)));
      sum.dc += k * h * 1000; out[i] = k * keep;
    }
    sum.poa += poa * h; sum.glass += gl * h; sum.back += bk * h; sum.light += G * h;
  }
  sum.x = out;
  return sum;
}
/* What the losses before the inverter leave (IN37 to IN40, with the inverter type's share of IN38). */
export function keepBefore(L, inv) {
  return (1 - L.dirt) * (1 - L.unlike) * (1 - inv.unlike) * (1 - L.first) * (1 - L.label) * (1 - L.wiring) * (1 - L.joints);
}
export const keepAfter = L => (1 - L.station) * (1 - L.stops) * (1 - L.real);
/* What each step's energy is worth and whether the farm may send it, from the price settings:
     { day, eve, from, to (clock hours of the evening), hours (24 shares), months (12 shares),
       stop: { from, to, months } }
   cls: 0 day, 1 evening, 2 told to stop. shape: the share of that price in each step. */
export function priceSteps(Y, p) {
  const cls = new Uint8Array(Y.N), shaped = !!(p.hours || p.months), shape = shaped ? new Float32Array(Y.N) : null, from = p.from ?? 17, to = p.to ?? 21;
  const within = (h, a, b) => a === b ? false : a < b ? h >= a && h < b : h >= a || h < b, st = p.stop && p.stop.from !== p.stop.to ? p.stop : null;
  for (let j = 0; j < Y.N; j++) {
    const h = Y.hourOf[j], m = Y.monthOf[j];
    cls[j] = st && within(h, st.from, st.to) && (!st.months || st.months.includes(m)) ? 2 : within(h, from, to) ? 1 : 0;
    if (shape) shape[j] = (p.hours ? p.hours[h] : 1) * (p.months ? p.months[m] : 1);
  }
  return { cls, shape, stops: !!st };
}
/* kWh a year for each kW of panels at the inverter's outlet, cut at the grid limit: kd by day
   and ke in the evening, vd and ve the same weighted by the price's shape, free with no limit. */
export function clip(x, eff, ratio, Y, ps) {
  const top = ratio > 0 ? 1 / ratio : Infinity, h = Y.stepH, k = Y.k, cls = ps && ps.cls, shape = ps && ps.shape;
  let kd = 0, ke = 0, vd = 0, ve = 0, free = 0;
  for (let i = 0; i < x.length; i++) {
    const v = x[i] * eff, c = v > top ? top : v, z = cls ? cls[k[i]] : 0; free += v;
    if (z === 0) { kd += c; if (shape) vd += c * shape[k[i]]; } else if (z === 1) { ke += c; if (shape) ve += c * shape[k[i]]; }
  }
  if (!shape) { vd = kd; ve = ke; }
  return { kd: kd * h, ke: ke * h, vd: vd * h, ve: ve * h, free: free * h };
}

/* ── Slopes (M9) ──
   How a year's energy, cut at the grid limit, changes with a table's own climb towards north
   and with the next rows standing higher or lower, as shares of the flat year.
   The loss starts at once when the next row stands a few centimetres higher, because the first
   row of cells stops half a panel, so the steps are fine near level ground. */
const HALF = [0.001, 0.0025, 0.005, 0.0075, 0.01, 0.015, 0.02, 0.03, 0.05, 0.075, 0.1, 0.15, 0.25];
const both = a => [...a.map(v => -v).reverse(), 0, ...a];
export const CROSS = both(HALF), CLIMB = both([0.005, 0.01, 0.02, 0.03, 0.05, 0.075, 0.1, 0.15]);
export function slopeCurves(Y, g, o, eff, ratio) {
  const out = new Float32Array(Y.n), top = 1 / ratio, run = extra => {
    const s = lightYear(Y, g, { ...o, ...extra, out }); let t = 0;
    for (let i = 0; i < Y.n; i++) { const v = s.x[i] * eff; t += v > top ? top : v; }
    return t;
  };
  const flat = run({}), line = (at, key) => Float64Array.from(at, v => v ? run({ [key]: v }) / flat - 1 : 0);
  return { flat: flat * Y.stepH, climb: g.mount === 'fixed' ? new Float64Array(CLIMB.length) : line(CLIMB, 'climb'), up: line(CROSS, 'tanE'), down: line(CROSS, 'tanW') };
}
export function onCurve(at, a, v) {
  const n = at.length; if (v <= at[0]) return a[0]; if (v >= at[n - 1]) return a[n - 1];
  let i = 0; while (at[i + 1] < v) i++;
  return a[i] + (a[i + 1] - a[i]) * (v - at[i]) / (at[i + 1] - at[i]);
}

/* ── The money a design costs to build (M3) ──
   Prices are per watt of panels, for the default 215 W/m² panel. A panel with fewer watts to
   the square metre needs more frame and cable for each of them, so both follow the area. */
export const COSTS = { panel: { one: 0.33, two: 0.35, thin: 0.34 }, inverter: { central: 0.053, string: 0.069 }, frame: { track: 0.17, fixed: 0.13, ew: 0.13 }, labour: 0.30,
  cableA: 0.05, cableB: 0.0175, cableMV: 0.012, land: 7000, connection: 0, other: 0, post: 30 };
export const WM2 = 215;
export function buildParts(d, C) {
  const w = d.pdc * 1e6, area = WM2 / d.wm2, B = d.battery;
  // Wiring is every cable up to the stations. The part of the rate that stands for the medium
  // voltage circuits gives way to the drawn route's own cost, once there is one.
  const all = w * (C.cableA + C.cableB / (d.cover / 100)) * area, mv = w * C.cableMV;
  const o = {
    panels: w * C.panel[d.panel], frames: w * C.frame[d.mount] * area, labour: w * C.labour, inverters: d.pac * 1e6 * C.inverter[d.inv],
    wiring: Math.max(0, all - mv), cable: d.cable != null ? d.cable : mv, land: d.ha * C.land, connection: C.connection || 0,
    posts: d.posts || 0, soil: d.soil || 0, battery: B ? B.build : 0, other: C.other || 0
  };
  o.total = Object.values(o).reduce((a, b) => a + b, 0);
  return o;
}

/* ── Tables on the ground ──
   Along the row, tables stand in pairs with a gap inside the pair and a road between pairs;
   across the rows, a road follows every `block` rows. */
export const ROWS = { gap: 4, road: 8, block: 28, blockRoad: 6 };
export const tableOf = (D, mount) => ({ L: D.table.L, W: D.table.W, faces: mount === 'ew' ? 2 : 1, rows: mount === 'fixed' ? D.table.rows || 1 : 1 });
export function tableKW(D, mount, panel) { const t = tableOf(D, mount); return D.table.kW * t.faces * t.rows * D.panels[panel].wm2 / WM2; }
// Width of glass across a row, the cover's top line, and the ground one table takes with its roads.
export const glassW = (D, mount) => { const t = tableOf(D, mount); return t.W * t.faces * t.rows; };
export function haPerTable(D, pitch, R = ROWS) { return pitch * (D.table.L + (R.gap + R.road) / 2) * (1 + R.blockRoad / (R.block * pitch)) / 1e4; }

export const RATIOS = (lo, hi) => Array.from({ length: Math.round((hi - lo) * 20) + 1 }, (_, i) => +(lo + i * 0.05).toFixed(2));
const same = (a, b) => a.panel === b.panel && a.inv === b.inv && a.mount === b.mount;

/* ── The search (section 7.7, first row) ──
   S: { Y, D (design settings), C (costs), M (money), L (losses), fits(mount, pitch) → tables that
   the marked ground holds, or Infinity, memo (kept between runs), tick(share, best) → a promise
   that lets the page breathe and throws when it is stopped }. */
export async function search(S) {
  const { Y, D, C, L, fits } = S, memo = S.memo || (S.memo = new Map()), k = S.rates, goal = D.goal, ps = priceSteps(Y, D.price), after = keepAfter(L);
  const pick = (v, all) => !v || v === 'all' ? all : [v], panels = pick(D.panel, Object.keys(D.panels)), invs = pick(D.inv, Object.keys(D.inverters)), mounts = pick(D.mount, ['track', 'fixed', 'ew']);
  const day = D.price.day || 0, eve = D.price.eve ?? day, lim = (D.limit ?? 60) * D2R, wantB = D.battery && D.battery.mode !== 'none';
  const ratios = D.ratio ? [D.ratio] : RATIOS(1, 2), key = JSON.stringify([Y.id || 0, D.albedo, L.reflect, L.skyGlass, D.price.from, D.price.to, D.price.hours, D.price.months, D.price.stop, D.limit]);
  const tiltsOf = m => m === 'track' ? [0] : D.tilt ? [D.tilt] : m === 'fixed' ? [10, 15, 20, 25, 30] : [10, 15, 20];
  const lo = D.cover || D.coverLo || 16, hi = D.cover || D.coverHi || 70, room = new Map(), bests = [], all = [];
  const roomAt = (m, pitch) => { const q = m + pitch.toFixed(3); if (!room.has(q)) room.set(q, fits ? fits(m, pitch) : Infinity); return room.get(q); };
  let done = 0, total = 0, best = null, tried = 0;

  const lightAt = (m, p, t, c) => {
    const pw = (m === 'ew' ? 2 : 1) * 100 / c, rows = tableOf(D, m).rows;
    const gk = ['g', m, t, c, D.limit].join(); let g = memo.get(gk);
    if (!g) { g = geometry({ mount: m, pw, limit: lim, tilt: t * D2R, rows, W: D.table.W * rows }); memo.set(gk, g); }
    return { g, run: out => lightYear(Y, g, { panel: D.panels[p], albedo: D.albedo, b0: L.reflect, skyGlass: L.skyGlass, rows, out }) };
  };
  const energyAt = (m, p, t, c) => {
    const q = key + [m, p, t, c, D.table.W, tableOf(D, m).rows, ...Object.values(D.panels[p])].join(); let e = memo.get(q);
    if (!e) { e = { x: null, by: {} }; memo.set(q, e); }
    for (const i of invs) {
      const f = keepBefore(L, D.inverters[i]) * D.inverters[i].eff, w = f.toFixed(6) + ratios.length + ratios[0];
      if (!e.by[w]) { if (!e.x) e.x = lightAt(m, p, t, c).run().x; e.by[w] = ratios.map(r => clip(e.x, f, r, Y, ps)); }
    }
    e.x = null;
    return i => e.by[(keepBefore(L, D.inverters[i]) * D.inverters[i].eff).toFixed(6) + ratios.length + ratios[0]];
  };
  // A design at a size, priced. bat: what a battery run gave, per grid MW.
  const design = (m, p, i, t, c, ratio, e, bat) => {
    const pitch = glassW(D, m) / (c / 100), kW = tableKW(D, m, p), max = roomAt(m, pitch) * kW / 1000;
    let pac, pdc;
    if (goal.kind === 'most') { pdc = max; pac = pdc / ratio; if (D.gridMW > 0 && pac > D.gridMW) { pac = D.gridMW; pdc = pac * ratio; } }
    else if (goal.count === 'dc') { pdc = goal.mw; pac = pdc / ratio; if (D.gridMW > 0 && pac > D.gridMW * 1.0005) return null; }
    else { pac = goal.mw; pdc = pac * ratio; }
    if (!isFinite(pdc) || pdc <= 0) return null;
    const short = pdc > max * 1.0005; if (short && goal.kind !== 'most') { pdc = max; pac = pdc / ratio; }
    if (!(pdc > 0)) return null;
    const tables = Math.round(pdc * 1000 / kW), ha = tables * haPerTable(D, pitch), cut = 1 - (bat && bat.place === 'inv' ? 0 : insideLoss(ratio, L.inside));
    const kwh = bat ? bat.sold / ratio : e.kd + e.ke, val = bat ? bat.value / ratio : e.vd * day + e.ve * eve;
    const d = { mount: m, panel: p, inv: i, tilt: t, cover: c, pitch, ratio, pac, pdc, tables, ha, wm2: D.panels[p].wm2, short, mwh: kwh * pdc * cut * after, value: val * pdc * cut * after, battery: null };
    if (bat) d.battery = { ...S.batteryCost(bat.P * pac, bat.E * pac), mw: bat.P * pac, mwh: bat.E * pac, place: bat.place };
    d.build = buildParts(d, C).total; d.inverter = pac * 1e6 * C.inverter[i];
    d.npc = k.build * d.build + k.mwh * d.mwh + k.value * d.value + k.ac * pac + k.dc * pdc + k.ha * ha + k.inverter * d.inverter + k.fixed + (d.battery ? d.battery.upkeep * k.annuity + d.battery.swap * k.at(d.battery.swapYear) : 0);
    tried++;
    return d;
  };
  // Which of two designs the goal prefers.
  const better = S.better = (a, b) => {
    if (!b) return true; if (!a) return false;
    if (goal.kind === 'most') {
      const pa = a.npc <= goal.limit, pb = b.npc <= goal.limit;
      if (pa !== pb) return pa; if (pa) return a.pac > b.pac * 1.0001 || (a.pac > b.pac * 0.9999 && a.npc < b.npc); return a.npc / a.pac < b.npc / b.pac;
    }
    if (a.short !== b.short) return !a.short;
    if (a.short) { const x = goal.count === 'dc' ? a.pdc - b.pdc : a.pac - b.pac; if (Math.abs(x) > 1e-6) return x > 0; }
    return a.npc < b.npc;
  };
  const consider = (T, d) => { if (!d) return; if (better(d, T.best)) T.best = d; if (!d.short) { const z = T.grid[d.ratio] || (T.grid[d.ratio] = {}); if (better(d, z[d.cover])) z[d.cover] = d; } const q = T.byCover[d.cover]; if (better(d, q)) T.byCover[d.cover] = d; if (!T.earn || d.npc < T.earn.npc) T.earn = d; if (better(d, best)) best = d; };
  const visit = (m, p, t, c, Ts) => { const at = energyAt(m, p, t, c); for (const T of Ts) { const e = at(T.inv); for (let r = 0; r < ratios.length; r++) { const d = design(m, p, T.inv, t, c, ratios[r], e[r]); consider(T, d); } } };

  const step = D.cover ? 1 : 2, plan = [];
  for (const m of mounts) for (const p of panels) { const Ts = invs.map(inv => ({ mount: m, panel: p, inv, best: null, earn: null, byCover: {}, grid: {} })); bests.push(...Ts); for (const t of tiltsOf(m)) for (let c = lo; c <= hi; c += m === 'track' ? step : step === 1 ? 1 : 4) plan.push([m, p, t, c, Ts]); }
  total = plan.length * 1.35;
  for (const [m, p, t, c, Ts] of plan) { visit(m, p, t, c, Ts); if (++done % 6 === 0) await S.tick(done / total, best, tried); }
  // Every cover and tilt beside the best ones so far, a point at a time.
  if (!D.cover || !D.tilt) for (const m of mounts) for (const p of panels) {
    const Ts = bests.filter(T => T.mount === m && T.panel === p), seen = new Set();
    for (let pass = 0; pass < (m === 'track' ? 1 : 2); pass++) for (const T of [...Ts]) {
      if (!T.best) continue; const { cover: c0, tilt: t0 } = T.best;
      const cs = D.cover ? [c0] : [-3, -2, -1, 0, 1, 2, 3].map(v => c0 + v).filter(v => v >= lo && v <= hi), ts = m === 'track' || D.tilt ? [t0] : pass ? [-1, 0, 1].map(v => t0 + v) : [-3, 0, 2].map(v => t0 + v);
      for (const t of ts.filter(v => m === 'track' || D.tilt || (v >= 10 && v <= 30))) for (const c of cs) { const q = t + ',' + c; if (seen.has(q)) continue; seen.add(q); visit(m, p, t, c, Ts); }
    }
    await S.tick(Math.min(0.97, (done += plan.length * 0.35 / (mounts.length * panels.length)) / total), best, tried);
  }

  // The battery: the size the reader set, or the best of a few, on top of each technology.
  let why = '';
  if (wantB) {
    const B = D.battery, places = B.place === 'best' || !B.place ? ['inv', 'grid'] : [B.place], flat = !(eve * Math.max(D.eff.inv, D.eff.grid) > day);
    if (B.mode === 'best' && flat) why = 'flat';
    const acOf = d => goal.kind === 'most' || goal.count === 'dc' ? d.pac : goal.mw;
    const x = new Float32Array(Y.N);
    for (const T of bests) {
      if (!T.best) continue;
      const base = T.best, from = { best: B.mode === 'set' ? null : T.best, earn: T.earn };
      const sizes = B.mode === 'set' ? [[B.mw / acOf(base), B.mw * B.h / acOf(base)]] : [0.25, 0.5, 0.75, 1].flatMap(P => [2, 4, 6].map(h => [P, P * h]));
      let win = null; const tried2 = new Set();
      const go = (c, r, P, E, place) => {
        const q = [c, r, P, E, place].join(); if (tried2.has(q) || c < lo || c > hi || r < 1 || r > 2.4) return; tried2.add(q);
        const lk = ['b', T.mount, T.panel, base.tilt, c].join(); let l = S.last && S.last.k === lk ? S.last.x : null;
        if (!l) { l = lightAt(T.mount, T.panel, base.tilt, c).run().x; S.last = { k: lk, x: l }; }
        const f = keepBefore(L, D.inverters[T.inv]) * D.inverters[T.inv].eff * r; x.fill(0); for (let i = 0; i < Y.n; i++) x[Y.k[i]] = l[i] * f;
        const b = runBattery(S, x, ps, { P, E, place }), d = design(T.mount, T.panel, T.inv, base.tilt, c, r, null, { ...b, P, E, place });
        if (d && (B.mode === 'set' || true) && better(d, win)) win = d; if (d) { if (better(d, best)) best = d; if (!d.short) { const y = T.grid[r] || (T.grid[r] = {}); if (better(d, y[c])) y[c] = d; } const z = T.byCover[c]; if (B.mode === 'set' ? (!z || !z.battery || better(d, z)) : better(d, z)) T.byCover[c] = d; }
      };
      if (B.mode === 'set') { T.best = null; for (const c in T.byCover) if (!T.byCover[c].battery) delete T.byCover[c]; best = best && best.battery ? best : null; }
      const cs = D.cover ? [D.cover] : [-8, -4, 0, 4].map(v => base.cover + v), rs = D.ratio ? [D.ratio] : [0, 0.2, 0.4, 0.6, 0.9].map(v => +Math.min(2.4, base.ratio + v).toFixed(2));
      for (const c of cs) for (const r of rs) for (const [P, E] of sizes) go(c, r, P, E, places[0]);
      if (win && places[1]) for (const v of [0]) go(win.cover, win.ratio, win.battery.mw / win.pac, win.battery.mwh / win.pac, places[1]);
      for (let pass = 0; pass < 2 && win; pass++) { const w = win, P = w.battery.mw / w.pac, E = w.battery.mwh / w.pac; for (const c of D.cover ? [w.cover] : [-2, -1, 0, 1, 2].map(v => w.cover + v)) for (const r of D.ratio ? [w.ratio] : [-0.1, -0.05, 0, 0.05, 0.1].map(v => +(w.ratio + v).toFixed(2))) go(c, r, P, E, w.battery.place); }
      if (win && (B.mode === 'set' || better(win, from.best))) { T.best = win; if (win.npc < T.earn.npc || B.mode === 'set') T.earn = win; } else T.best = from.best;
      T.withBattery = win;
      await S.tick(0.98, best, tried);
    }
    if (!why && B.mode === 'best' && best && !best.battery) why = 'price';
  }

  const techs = bests.filter(T => T.best).sort((a, b) => better(a.best, b.best) ? -1 : 1);
  if (!techs.length) return null;
  const win = techs[0], near = [], runCost = d => d.build + k.dc * d.pdc + k.ha * d.ha;
  // D8: every design the data can't tell from the best one.
  const gap = 0.01 * runCost(win.best);
  for (const T of techs) for (const c in T.byCover) { const d = T.byCover[c]; if (d.short === win.best.short && d.npc <= win.best.npc + gap) near.push(d); }
  // The few to lay out on the real ground: the winner's own technology, best first.
  const few = []; for (const r in win.grid) for (const c in win.grid[r]) few.push(win.grid[r][c]); few.sort((a, b) => better(a, b) ? -1 : 1); if (!few.length) few.push(win.best);
  const covers = near.filter(d => same(d, win.best)).map(d => d.cover);
  return { best: win.best, techs, near, few, lines: win.grid, gap, covers: [Math.min(...covers), Math.max(...covers)], curve: Object.values(win.byCover).sort((a, b) => a.cover - b.cover), earn: techs.reduce((a, T) => !a || T.earn.npc < a.npc ? T.earn : a, null), tried, why,
    // NPC against size, at the winner's own technology: each size at its own best spacing.
    sizes: () => {
      const max = Math.max(...Object.values(win.byCover).map(d => { const n = roomAt(d.mount, d.pitch); return isFinite(n) ? n * tableKW(D, d.mount, d.panel) / 1000 / d.ratio : 0; })), ref = win.best.pac, top = Math.max(ref, Math.min(max || ref * 1.5, ref * 2)), out = [];
      for (let q = 1; q <= 24; q++) {
        const mw = top * q / 24; let b = null;
        for (const c in win.byCover) {
          const s = win.byCover[c], n = roomAt(s.mount, s.pitch) * tableKW(D, s.mount, s.panel) / 1000, use = Math.min(n, mw * s.ratio), pac = use / s.ratio; if (pac < mw * 0.999) continue;
          const f = pac / s.pac, fixed = k.fixed + C.connection + C.other, v = (s.npc - fixed) * f + fixed; if (!b || v < b.npc) b = { mw, npc: v, cover: s.cover };
        }
        if (b) out.push(b);
      }
      return out;
    } };
}
/* One battery through the year. A price with a shape of its own goes to the daily solver. */
export function runBattery(S, x, ps, b, trace) {
  const D = S.D, day = D.price.day || 0, eve = D.price.eve ?? day, o = { P: b.P, E: b.E, eff: b.place === 'grid' ? D.eff.grid : D.eff.inv, beside: b.place !== 'grid', dt: S.Y.stepH, day, eve, trace };
  if (!ps.shape) return S.twoPrice(x, ps.cls, o);
  const price = new Float32Array(x.length), stop = ps.stops ? new Uint8Array(x.length) : null;
  for (let j = 0; j < x.length; j++) { price[j] = (ps.cls[j] === 1 ? eve : day) * ps.shape[j]; if (stop) stop[j] = ps.cls[j] === 2 ? 1 : 0; }
  return S.anyPrice(x, price, { ...o, stop });
}
