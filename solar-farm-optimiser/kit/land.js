/* Farm kit: the land. A flat plane in metres, polygons, open map data, and the usable ground.
 *
 * Every shape a reader draws is kept as longitude and latitude. The work is done on a plane:
 * the UTM grid of the site's zone (MGA2020 in Australia), less a round origin, x east and
 * y north, so a coordinate on a drawing is the plane's plus the origin. */

const D2R = Math.PI / 180, A = 6378137, F = 1 / 298.257222101;

/* ── The map grid (transverse Mercator, Krüger's series, good to a millimetre in a zone) ── */
const n = F / (2 - F), R1 = A / (1 + n) * (1 + n * n / 4 + n ** 4 / 64), K0 = 0.9996, E = Math.sqrt(F * (2 - F));
const AL = [n / 2 - 2 * n * n / 3 + 5 * n ** 3 / 16, 13 * n * n / 48 - 3 * n ** 3 / 5, 61 * n ** 3 / 240];
const BE = [n / 2 - 2 * n * n / 3 + 37 * n ** 3 / 96, n * n / 48 + n ** 3 / 15, 17 * n ** 3 / 480];
const DE = [2 * n - 2 * n * n / 3 - 2 * n ** 3, 7 * n * n / 3 - 8 * n ** 3 / 5, 56 * n ** 3 / 15];
export const zoneOf = lon => Math.min(60, Math.max(1, Math.floor((lon + 180) / 6) + 1));
export function toGrid(lon, lat, zone, south) {
  const la = lat * D2R, dl = (lon - (zone * 6 - 183)) * D2R, s = Math.sin(la);
  const t = Math.sinh(Math.atanh(s) - E * Math.atanh(E * s)), xi = Math.atan2(t, Math.cos(dl)), et = Math.asinh(Math.sin(dl) / Math.hypot(t, Math.cos(dl)));
  let x = xi, y = et;
  for (let j = 1; j <= 3; j++) { x += AL[j - 1] * Math.sin(2 * j * xi) * Math.cosh(2 * j * et); y += AL[j - 1] * Math.cos(2 * j * xi) * Math.sinh(2 * j * et); }
  return [500000 + K0 * R1 * y, (south ? 1e7 : 0) + K0 * R1 * x];
}
export function fromGrid(e, nn, zone, south) {
  const x = (nn - (south ? 1e7 : 0)) / (K0 * R1), y = (e - 500000) / (K0 * R1); let xi = x, et = y;
  for (let j = 1; j <= 3; j++) { xi -= BE[j - 1] * Math.sin(2 * j * x) * Math.cosh(2 * j * y); et -= BE[j - 1] * Math.cos(2 * j * x) * Math.sinh(2 * j * y); }
  const c = Math.asin(Math.sin(xi) / Math.cosh(et)); let la = c;
  for (let j = 1; j <= 3; j++) la += DE[j - 1] * Math.sin(2 * j * c);
  return [zone * 6 - 183 + Math.atan2(Math.sinh(et), Math.cos(xi)) / D2R, la / D2R];
}
export function plane(lon, lat) {
  const zone = zoneOf(lon), south = lat < 0, o = toGrid(lon, lat, zone, south), e0 = Math.round(o[0] / 1000) * 1000, n0 = Math.round(o[1] / 1000) * 1000;
  const au = lat < -9 && lat > -45 && lon > 112 && lon < 154 && zone >= 49 && zone <= 56;
  return {
    zone, south, e0, n0, lon, lat, name: au ? `MGA2020 zone ${zone}` : `WGS 84 / UTM zone ${zone}${south ? 'S' : 'N'}`,
    to: (a, b) => { const p = toGrid(a, b, zone, south); return [p[0] - e0, p[1] - n0]; },
    back: (x, y) => fromGrid(x + e0, y + n0, zone, south),
    // How far grid north lies east of true north, in degrees.
    turn: Math.atan(Math.tan((lon - (zone * 6 - 183)) * D2R) * Math.sin(lat * D2R)) / D2R
  };
}

/* ── Polygons: arrays of [x, y], not closed ── */
export function area(p) { let s = 0; for (let i = 0, j = p.length - 1; i < p.length; j = i++) s += p[j][0] * p[i][1] - p[i][0] * p[j][1]; return s / 2; }
export function centroid(p) {
  let s = 0, x = 0, y = 0;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) { const c = p[j][0] * p[i][1] - p[i][0] * p[j][1]; s += c; x += (p[j][0] + p[i][0]) * c; y += (p[j][1] + p[i][1]) * c; }
  return Math.abs(s) < 1e-9 ? [p.reduce((a, q) => a + q[0], 0) / p.length, p.reduce((a, q) => a + q[1], 0) / p.length] : [x / (3 * s), y / (3 * s)];
}
export function box(list) {
  let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
  for (const p of list) for (const q of p) { if (q[0] < a) a = q[0]; if (q[0] > c) c = q[0]; if (q[1] < b) b = q[1]; if (q[1] > d) d = q[1]; }
  return [a, b, c, d];
}
export function inside(p, x, y) {
  let r = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > y) !== (p[j][1] > y) && x < (p[j][0] - p[i][0]) * (y - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) r = !r;
  return r;
}
export function toSegment(x, y, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy, t = L ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / L)) : 0;
  return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy);
}
export function toEdge(p, x, y) { let d = Infinity; for (let i = 0, j = p.length - 1; i < p.length; j = i++) d = Math.min(d, toSegment(x, y, p[j], p[i])); return d; }
const side = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
export function meet(a, b, c, d) { const p = side(a, b, c), q = side(a, b, d), r = side(c, d, a), s = side(c, d, b); return ((p > 0) !== (q > 0)) && ((r > 0) !== (s > 0)) && p !== 0 && q !== 0 && r !== 0 && s !== 0; }
/* The two sides of a ring that cross, or null. */
export function crossing(p) {
  const m = p.length;
  for (let i = 0; i < m; i++) for (let j = i + 2; j < m; j++) { if (i === 0 && j === m - 1) continue; if (meet(p[i], p[(i + 1) % m], p[j], p[(j + 1) % m])) return [i, j]; }
  return null;
}
/* Whether two rings touch: a side crosses, or one lies in the other. */
export function overlap(p, q) {
  const a = box([p]), b = box([q]); if (a[0] > b[2] || b[0] > a[2] || a[1] > b[3] || b[1] > a[3]) return false;
  for (let i = 0; i < p.length; i++) for (let j = 0; j < q.length; j++) if (meet(p[i], p[(i + 1) % p.length], q[j], q[(j + 1) % q.length])) return true;
  return inside(p, q[0][0], q[0][1]) || inside(q, p[0][0], p[0][1]);
}
export function rect(x, y, w, h, turn = 0) {
  const c = Math.cos(turn * D2R), s = Math.sin(turn * D2R);
  return [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([a, b]) => [x + a * c + b * s, y - a * s + b * c]);
}
export function bearing(a, b) { const v = Math.atan2(b[0] - a[0], b[1] - a[1]) / D2R; return (v + 360) % 360; }
export function bearingText(v) { let d = Math.floor(v), m = Math.round((v - d) * 60); if (m === 60) { d = (d + 1) % 360; m = 0; } return `${d}°${String(m).padStart(2, '0')}'`; }

/* ── No-go ground from OpenStreetMap (S3) ──
   `clear` is the default distance kept from each, in metres, and `half` the half width of a
   line on the map, by its kind. */
export const NOGO = [
  { key: 'power', name: 'Power lines', clear: 30, note: 'each side' },
  { key: 'reserve', name: 'Nature reserves', clear: 0 },
  { key: 'trees', name: 'Trees and scrub', clear: 10 },
  { key: 'water', name: 'Water', clear: 20 },
  { key: 'road', name: 'Roads', clear: 10 },
  { key: 'rail', name: 'Railways', clear: 20 },
  { key: 'building', name: 'Buildings', clear: 20 },
  { key: 'built', name: 'Houses, works and airfields', clear: 20 }
];
const ROAD = { motorway: 16, motorway_link: 8, trunk: 12, trunk_link: 8, primary: 10, primary_link: 6, secondary: 7, secondary_link: 5, tertiary: 5, tertiary_link: 4, unclassified: 4, residential: 4, living_street: 4 };
export function classify(t) {
  if (!t) return null;
  if (t.power === 'line' || t.power === 'minor_line') return ['power', 0, false];
  if (t.highway && ROAD[t.highway] && !t.tunnel) return ['road', ROAD[t.highway], false];
  if (/^(rail|light_rail|narrow_gauge)$/.test(t.railway || '') && !t.tunnel) return ['rail', 5, false];
  if (/^(river|canal)$/.test(t.waterway || '') && !t.tunnel) return ['water', t.waterway === 'river' ? 10 : 6, false];
  if (/^(stream|drain)$/.test(t.waterway || '') && !t.tunnel) return ['water', 1, false];
  if (t.waterway === 'riverbank' || t.waterway === 'dock' || /^(water|wetland|bay)$/.test(t.natural || '') || /^(reservoir|basin)$/.test(t.landuse || '')) return ['water', 0, true];
  if (/^(wood|scrub)$/.test(t.natural || '') || /^(forest|orchard|vineyard|plantation)$/.test(t.landuse || '')) return ['trees', 0, true];
  if (t.leisure === 'nature_reserve' || t.boundary === 'national_park') return ['reserve', 0, true];
  if (t.boundary === 'protected_area') { const c = parseInt(t.protect_class, 10); return c >= 1 && c <= 4 ? ['reserve', 0, true] : null; }
  if (t.building && t.building !== 'no') return ['building', 0, true];
  if (/^(residential|commercial|retail|industrial|cemetery|military|quarry|landfill|railway)$/.test(t.landuse || '') || t.aeroway === 'aerodrome' || t.military) return ['built', 0, true];
  return null;
}
export const MIRRORS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];
export function overpassQuery([s, w, nn, e]) {
  const b = `(${[s, w, nn, e].map(v => v.toFixed(5)).join(',')})`, wr = q => `way${q}${b};relation${q}["type"="multipolygon"]${b};`;
  return '[out:json][timeout:90][maxsize:268435456];(' + `way["power"~"^(line|minor_line)$"]${b};way["highway"~"^(${Object.keys(ROAD).join('|')})$"]${b};way["railway"~"^(rail|light_rail|narrow_gauge)$"]${b};way["waterway"~"^(river|canal|stream|drain|riverbank|dock)$"]${b};` +
    wr('["natural"~"^(water|wetland|bay|wood|scrub)$"]') + wr('["landuse"~"^(reservoir|basin|forest|orchard|vineyard|plantation|residential|commercial|retail|industrial|cemetery|military|quarry|landfill|railway)$"]') +
    `way["leisure"="nature_reserve"]${b};relation["leisure"="nature_reserve"]${b};way["boundary"~"^(national_park|protected_area)$"]${b};relation["boundary"~"^(national_park|protected_area)$"]${b};way["aeroway"="aerodrome"]${b};way["military"]${b};` + wr('["building"]') + ');out tags geom qt;';
}
/* Overpass's answer as features { id, k (a NOGO key), half, line, name, r: [rings of [lon, lat]] }.
   A multipolygon's outer and inner rings travel together: the fill is even-odd. */
export function parseOverpass(json) {
  const out = [];
  for (const e of (json && json.elements) || []) {
    const c = classify(e.tags); if (!c) continue;
    const name = (e.tags && e.tags.name) || '', geom = g => g.filter(Boolean).map(p => [+p.lon.toFixed(6), +p.lat.toFixed(6)]);
    if (e.type === 'way' && e.geometry && e.geometry.length > 1) {
      const r = geom(e.geometry), shut = r.length > 3 && r[0][0] === r[r.length - 1][0] && r[0][1] === r[r.length - 1][1];
      if (c[2] && !shut) continue;
      out.push({ id: 'w' + e.id, k: c[0], half: c[1], line: !c[2], name, r: [c[2] ? r.slice(0, -1) : r] });
    } else if (e.type === 'relation' && e.members && c[2]) {
      const rings = join(e.members.filter(m => m.type === 'way' && m.geometry && m.geometry.length > 1 && m.role !== 'subarea').map(m => geom(m.geometry)));
      if (rings.length) out.push({ id: 'r' + e.id, k: c[0], half: 0, line: false, name, r: rings });
    }
  }
  return out;
}
function join(ways) {
  const eq = (a, b) => a[0] === b[0] && a[1] === b[1], rings = [], open = [];
  for (const w of ways) (w.length > 3 && eq(w[0], w[w.length - 1]) ? rings : open).push(w.slice());
  while (open.length) {
    let cur = open.shift(), grew = true;
    while (grew && !eq(cur[0], cur[cur.length - 1])) {
      grew = false;
      for (let i = 0; i < open.length; i++) {
        const w = open[i], end = cur[cur.length - 1];
        if (eq(w[0], end)) cur = cur.concat(w.slice(1)); else if (eq(w[w.length - 1], end)) cur = cur.concat(w.slice().reverse().slice(1));
        else if (eq(w[w.length - 1], cur[0])) cur = w.concat(cur.slice(1)); else if (eq(w[0], cur[0])) cur = w.slice().reverse().concat(cur.slice(1)); else continue;
        open.splice(i, 1); grew = true; break;
      }
    }
    if (cur.length > 3) rings.push(cur);
  }
  return rings.map(r => eq(r[0], r[r.length - 1]) ? r.slice(0, -1) : r);
}

/* ── The usable ground (step 1 of the engine) ──
   A fine grid over the boundary. why[] says what each cell is, by its middle, for the areas:
   0 outside, 1 usable, 2 too near the boundary, 3 too steep, 4 kept clear by hand, 5 and up
   the NOGO list. free[] is stricter: 1 only where the whole cell is clear, so a table standing
   on free cells crosses nothing. */
export const WHY = { out: 0, ok: 1, edge: 2, steep: 3, hand: 4, first: 5 };
export function ground(o) {
  // o: { rings (boundaries on the plane), clear, keep: [{ r: rings, clear }], found: [{ k, r, line, half, on }], clears: { key: m }, slope(x, y) → share, steep, cell }
  const b = box(o.rings), pad = 8, span = Math.max(b[2] - b[0], b[3] - b[1]), cell = o.cell || (span > 9000 ? 4 : span > 6000 ? 3 : 2);
  const x0 = b[0] - pad, y0 = b[1] - pad, W = Math.ceil((b[2] - b[0] + 2 * pad) / cell), H = Math.ceil((b[3] - b[1] + 2 * pad) / cell), why = new Uint8Array(W * H), free = new Uint8Array(W * H), g = { x0, y0, W, H, cell, why, free }, slack = cell * 0.7072;
  fill(g, o.rings, i => { why[i] = 1; free[i] = 1; });
  // Ground two rules take is counted once, under the first: the edge, the map, the slope, the reader's own areas.
  const edgeClear = Math.max(0, o.clear || 0);
  for (const r of o.rings) stroke(g, r, true, edgeClear + slack, (i, d) => { free[i] = 0; if (d <= edgeClear && why[i]) why[i] = WHY.edge; });
  const mark = (rings, line, dist, code) => {
    if (!line) fill(g, rings, i => { free[i] = 0; if (why[i] === 1) why[i] = code; });
    for (const r of rings) stroke(g, r, !line, dist + slack, (i, d) => { free[i] = 0; if (d <= dist && why[i] === 1) why[i] = code; });
  };
  (o.found || []).forEach(f => { if (f.on === false) return; const q = NOGO.findIndex(t => t.key === f.k); mark(f.r, f.line, (f.half || 0) + (o.clears && o.clears[f.k] != null ? o.clears[f.k] : NOGO[q].clear), WHY.first + q); });
  if (o.slope && o.steep > 0) for (let j = 0, i = 0; j < H; j++) for (let q = 0; q < W; q++, i++) if (free[i] || why[i] === 1) { if (o.slope(x0 + (q + 0.5) * cell, y0 + (j + 0.5) * cell) > o.steep) { free[i] = 0; if (why[i] === 1) why[i] = WHY.steep; } }
  (o.keep || []).forEach(k => { if (k.on !== false) mark(k.r, false, k.clear || 0, WHY.hand); });
  const count = new Float64Array(WHY.first + NOGO.length); for (let i = 0; i < why.length; i++) count[why[i]]++;
  g.ha = Array.from(count, c => c * cell * cell / 1e4); g.drawn = o.rings.reduce((s, r) => s + Math.abs(area(r)), 0) / 1e4;
  // The cells' small error is taken out of the usable figure, so the parts add up to the drawn area.
  const tot = g.ha.slice(1).reduce((a, c) => a + c, 0), kf = tot ? g.drawn / tot : 1; for (let i = 1; i < g.ha.length; i++) g.ha[i] *= kf;
  return g;
}
export function fill(g, rings, paint) {
  const { x0, y0, W, H, cell } = g, b = box(rings), j0 = Math.max(0, Math.floor((b[1] - y0) / cell)), j1 = Math.min(H - 1, Math.ceil((b[3] - y0) / cell)), xs = [];
  for (let j = j0; j <= j1; j++) {
    const y = y0 + (j + 0.5) * cell; xs.length = 0;
    for (const p of rings) for (let i = 0, k = p.length - 1; i < p.length; k = i++) if ((p[i][1] > y) !== (p[k][1] > y)) xs.push((p[k][0] - p[i][0]) * (y - p[i][1]) / (p[k][1] - p[i][1]) + p[i][0]);
    xs.sort((a, c) => a - c);
    for (let q = 0; q + 1 < xs.length; q += 2) for (let i = Math.max(0, Math.ceil((xs[q] - x0) / cell - 0.5)), e = Math.min(W - 1, Math.floor((xs[q + 1] - x0) / cell - 0.5)); i <= e; i++) paint(j * W + i);
  }
}
export function stroke(g, p, shut, dist, paint) {
  const { x0, y0, W, H, cell } = g;
  for (let k = 0; k < p.length - (shut ? 0 : 1); k++) {
    const a = p[k], b = p[(k + 1) % p.length], i0 = Math.max(0, Math.floor((Math.min(a[0], b[0]) - dist - x0) / cell)), i1 = Math.min(W - 1, Math.ceil((Math.max(a[0], b[0]) + dist - x0) / cell)), j0 = Math.max(0, Math.floor((Math.min(a[1], b[1]) - dist - y0) / cell)), j1 = Math.min(H - 1, Math.ceil((Math.max(a[1], b[1]) + dist - y0) / cell));
    const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1e-9;
    for (let j = j0; j <= j1; j++) {
      const y = y0 + (j + 0.5) * cell; let lo = i0, hi = i1;
      if (Math.abs(dy) > 1e-9) { // only the cells near the line itself
        const m = a[0] + (y - a[1]) * dx / dy, w = dist * L / Math.abs(dy), e = Math.abs(dx) < 1e-9 ? 0 : 0;
        lo = Math.max(i0, Math.floor((Math.max(m - w, Math.min(a[0], b[0]) - dist) - x0) / cell) - 1 - e); hi = Math.min(i1, Math.ceil((Math.min(m + w, Math.max(a[0], b[0]) + dist) - x0) / cell) + 1);
      }
      for (let i = lo; i <= hi; i++) { const d = toSegment(x0 + (i + 0.5) * cell, y, a, b); if (d <= dist) paint(j * W + i, d); }
    }
  }
}
/* A summed-area table of the free cells, and the question a table asks of it: is the whole
   of this rectangle clear? */
export function sums(g) {
  const { W, H, free } = g, s = new Uint32Array((W + 1) * (H + 1));
  for (let j = 0; j < H; j++) { let r = 0; for (let i = 0; i < W; i++) { r += free[j * W + i]; s[(j + 1) * (W + 1) + i + 1] = s[j * (W + 1) + i + 1] + r; } }
  g.sum = s; return s;
}
export function clear(g, x0, y0, x1, y1) {
  const { cell, W, H, sum } = g, a = Math.floor((x0 - g.x0) / cell + 1e-6), b = Math.floor((y0 - g.y0) / cell + 1e-6), c = Math.ceil((x1 - g.x0) / cell - 1e-6), d = Math.ceil((y1 - g.y0) / cell - 1e-6);
  if (a < 0 || b < 0 || c > W || d > H) return false;
  const w = W + 1; return sum[d * w + c] - sum[b * w + c] - sum[d * w + a] + sum[b * w + a] === (c - a) * (d - b);
}

/* ── Rows of tables (step 5) ──
   t: { L (along the row), A (across it, on the ground), pitch, alongX (rows run east-west) }.
   Tables stand in pairs on straight roads; the best of several starting offsets is kept. */
export function rows(g, t, R, tries = 4, block) {
  const pair = 2 * t.L + R.gap + R.road, b = [g.x0, g.y0, g.x0 + g.W * g.cell, g.y0 + g.H * g.cell], ux = t.alongX, c0 = ux ? b[1] : b[0], c1 = ux ? b[3] : b[2], a0 = ux ? b[0] : b[1], a1 = ux ? b[2] : b[3], bw = R.block * t.pitch + R.blockRoad;
  let best = null; const nx = tries, ny = tries * 2;
  const run = (oc, oa, keep) => {
    let count = 0; const list = keep ? [] : null;
    for (let k = Math.floor(-bw / t.pitch) - 1, c; (c = c0 + oc + k * t.pitch + Math.floor(k / R.block) * R.blockRoad) < c1; k++) {
      if (c < c0) continue;
      for (let m = -1, a; (a = a0 + oa + m * pair) < a1; m++) for (let h = 0; h < 2; h++) {
        const s = a + h * (t.L + R.gap); if (s < a0 || s + t.L > a1) continue;
        const x0 = ux ? s : c - t.A / 2, y0 = ux ? c - t.A / 2 : s, x1 = ux ? s + t.L : c + t.A / 2, y1 = ux ? c + t.A / 2 : s + t.L;
        if (!clear(g, x0, y0, x1, y1) || (block && block(x0, y0, x1, y1))) continue;
        count++; if (keep) list.push({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, k, s: 2 * m + h, o: 0 });
      }
    }
    return keep ? list : count;
  };
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const oc = i / nx * t.pitch, oa = j / ny * pair, n1 = run(oc, oa); if (!best || n1 > best.count) best = { count: n1, oc, oa }; }
  if (!best) return { count: 0, list: () => [] };
  best.list = () => run(best.oc, best.oa, true); best.pair = pair;
  return best;
}
