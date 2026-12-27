// Countries and their provinces, for the locator in the report (report-map.js): where in the
// world the route is, which country it is in and which state or province of it.
//
//   borders/countries.json   every country, simplified to about 5 km, as TopoJSON: { c, n } a feature
//   borders/world.json       the land alone, for the small world map
//   borders/<A3>.json        one country's provinces ({ p }) and the countries round it ({ c }), with
//                            `frames`: [west, south, east, north] of each stretch of it that is drawn
//                            on its own (the mainland, Alaska, the Azores); east may pass 180
//
// The shapes are Natural Earth's (public domain), 1:10m, with the lakes cut out. Two places where
// they are not used as they are:
//   Indonesia   Natural Earth has neither Kalimantan Utara nor the provinces Papua was split into in
//               2022, so its provinces are put together from the regencies of BPS (2020), as published
//               by OCHA and geoBoundaries (CC BY 3.0 IGO).
//   Crimea      goes with Ukraine, as in the United Nations' maps.
//
//   npm i mapshaper            (anywhere; give its folder)
//   curl -L -o a1.json https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_1_states_provinces_lakes.geojson
//   curl -L -o a0.json https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_0_countries_lakes.geojson
//   the simplified GeoJSON named by https://www.geoboundaries.org/api/current/gbOpen/IDN/ADM1/ and /ADM2/  → idnADM1.json, idnADM2.json
//   node transmission-line-router/_build/borders.mjs <folder of those four> <folder that holds node_modules/mapshaper> [A3 …]
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const [src, lib, ...only] = process.argv.slice(2);
if (!src || !lib) { console.error('usage: borders.mjs <data folder> <folder with node_modules/mapshaper> [A3 …]'); process.exit(1); }
const mapshaper = createRequire(path.resolve(lib, 'x.js'))('mapshaper');
const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'borders');
const read = (f) => JSON.parse(fs.readFileSync(path.join(src, f), 'utf8'));
const run = (cmd, files) => mapshaper.applyCommands(cmd, files);
const fc = (features) => ({ type: 'FeatureCollection', features });

// The report's typeface holds Latin with its usual accents: Vietnamese's stacked ones and the like are folded away.
const fold = (s) => String(s || '').normalize('NFC').replace(/[^\u0020-\u017f\u2019]/g, (c) => c.normalize('NFD').replace(/[\u0300-\u036f]/g, '')).replace(/[^\u0020-\u017f\u2019]/g, "'").trim();

/* ── The provinces ── */
const NAMES = {}, land = read('a0.json').features;
land.forEach((f) => { NAMES[f.properties.ADM0_A3] = f.properties.NAME_EN || f.properties.ADMIN; });
Object.assign(NAMES, { CHN: 'China', USA: 'United States' });
let provs = read('a1.json').features.filter((f) => f.geometry && f.properties.adm0_a3 !== 'ATA').map((f) => {
  const p = f.properties;
  return { type: 'Feature', geometry: f.geometry, properties: { c: /crimea|sevastopol/i.test(p.name_en || '') ? 'UKR' : p.adm0_a3, p: fold(p.name_en || p.name), id: p.adm1_code } };
});
{
  const PAPUA = {
    'South Papua': ['Merauke', 'Boven Digoel', 'Mappi', 'Asmat'],
    'Central Papua': ['Nabire', 'Paniai', 'Mimika', 'Puncak Jaya', 'Puncak', 'Dogiyai', 'Intan Jaya', 'Deiyai'],
    'Highland Papua': ['Jayawijaya', 'Pegunungan Bintang', 'Yahukimo', 'Tolikara', 'Mamberamo Tengah', 'Yalimo', 'Lanny Jaya', 'Nduga'],
    'Southwest Papua': ['Sorong', 'Kota Sorong', 'Sorong Selatan', 'Raja Ampat', 'Tambrauw', 'Maybrat']
  };
  const RENAME = { 'Special Region of Yogyakarta': 'Yogyakarta', 'Jakarta Special Capital Region': 'Jakarta', 'Bangka-Belitung Islands': 'Bangka Belitung Islands' };
  const j = await run('-i a2.json -each "r=shapeName" -filter-fields r -join a1.json largest-overlap fields=shapeName -o out.json', { 'a2.json': read('idnADM2.json'), 'a1.json': read('idnADM1.json') });
  const reg = JSON.parse(j['out.json']).features, used = new Set();
  reg.forEach((f) => {
    const was = f.properties.shapeName;
    let p = RENAME[was] || was;
    if (/Papua$/.test(was || '')) for (const k in PAPUA) if (PAPUA[k].includes(f.properties.r)) { p = k; used.add(f.properties.r); }
    if (f.properties.r === 'Kepulauan Seribu') p = 'Jakarta';       // too small to meet its province's shape
    if (!p) throw new Error('No province for ' + f.properties.r);
    f.properties = { p };
  });
  const missing = Object.values(PAPUA).flat().filter((r) => !used.has(r));
  if (missing.length) throw new Error('Papua regencies not found: ' + missing.join(', '));
  const d = await run('-i r.json snap -filter "p != null" -dissolve p -clean gap-fill-area=200km2 -o out.json', { 'r.json': fc(reg) });
  const idn = JSON.parse(d['out.json']).features;
  console.log('Indonesia:', idn.length, 'provinces');
  provs = provs.filter((f) => f.properties.c !== 'IDN').concat(idn.map((f) => ({ type: 'Feature', geometry: f.geometry, properties: { c: 'IDN', p: f.properties.p, id: 'IDN-' + f.properties.p } })));
}

/* ── A country's stretches: its islands and mainland, each joined to what lies near it ── */
const polys = (g) => (g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []);
function boxOf(ring) { const b = [Infinity, Infinity, -Infinity, -Infinity]; ring.forEach(([x, y]) => { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); }); return b; }
function areaOf(ring) { let a = 0; for (let i = 0; i < ring.length; i++) { const p = ring[i], q = ring[(i + 1) % ring.length]; a += (p[0] * q[1] - q[0] * p[1]); } return Math.abs(a / 2) * Math.cos(ring[0][1] * Math.PI / 180); }
const NEAR = 5.6, SMALL = 2.5;           // degrees: how far a stretch reaches for a big neighbour, and for a small island
function gap(a, b) {                   // degrees between two boxes, and how far b is turned to be nearest a
  let best = [Infinity, 0];
  for (const t of [-360, 0, 360]) {
    const dx = Math.max(0, b[0] + t - a[2], a[0] - b[2] - t), dy = Math.max(0, b[1] - a[3], a[1] - b[3]);
    const d = Math.hypot(dx * Math.cos((a[1] + a[3]) / 2 * Math.PI / 180), dy);
    if (d < best[0]) best = [d, t];
  }
  return best;
}
function frames(list) {
  const parts = list.flatMap((f) => polys(f.geometry)).map((p) => ({ b: boxOf(p[0]), a: areaOf(p[0]) })).sort((p, q) => q.a - p.a);
  const total = parts.reduce((s, p) => s + p.a, 0), out = [], left = new Set(parts);
  for (const seed of parts) {
    if (!left.has(seed)) continue;
    left.delete(seed);
    const f = { b: seed.b.slice(), a: seed.a };
    for (let more = true; more;) {
      more = false;
      for (const p of left) {
        const [d, t] = gap(f.b, p.b);
        if (d > (p.a > 0.02 * total ? NEAR : SMALL)) continue;
        f.b = [Math.min(f.b[0], p.b[0] + t), Math.min(f.b[1], p.b[1]), Math.max(f.b[2], p.b[2] + t), Math.max(f.b[3], p.b[3])];
        f.a += p.a; left.delete(p); more = true;
      }
    }
    out.push(f.b.map((v) => +v.toFixed(3)));
  }
  return out;
}
const span = (f) => Math.hypot((f[2] - f[0]) * Math.cos((f[1] + f[3]) / 2 * Math.PI / 180), f[3] - f[1]) * 111;   // km, corner to corner

/* ── The files ── */
fs.mkdirSync(OUT, { recursive: true });
let bytes = 0, files = 0;
const write = (name, text) => { fs.writeFileSync(path.join(OUT, name), text); bytes += text.length; files++; };
if (!only.length) {
  fs.readdirSync(OUT).forEach((f) => fs.unlinkSync(path.join(OUT, f)));
  const all = fc(provs.map((f) => ({ ...f, properties: { c: f.properties.c, n: fold(NAMES[f.properties.c] || f.properties.c) } })));
  const o = await run('-i a.json snap -dissolve c copy-fields=n -simplify dp interval=5000 keep-shapes -clean -o countries.json format=topojson quantization=20000 -filter-islands min-area=2500km2 -dissolve -simplify dp interval=40000 -clean -o world.json format=topojson quantization=2000', { 'a.json': all });
  ['countries.json', 'world.json'].forEach((k) => { write(k, o[k]); console.log(k, o[k].length); });
}
provs.forEach((f) => { f.box = polys(f.geometry).map((p) => boxOf(p[0])); });
const meet = (a, b) => gap(a, b)[0] === 0;
for (const c of [...new Set(provs.map((f) => f.properties.c))].sort()) {
  if (only.length && !only.includes(c)) continue;
  const own = provs.filter((f) => f.properties.c === c), fr = frames(own), rects = [];
  const wide = fr.map((f) => { const m = Math.max(f[2] - f[0], f[3] - f[1]) * 0.35 + 0.3; return [f[0] - m, Math.max(-89, f[1] - m), f[2] + m, Math.min(89.9, f[3] + m)]; });
  wide.forEach((b) => { for (const t of [-360, 0, 360]) { const w = Math.max(-180, b[0] + t), e = Math.min(180, b[2] + t); if (e > w) rects.push([w, b[1], e, b[3]]); } });
  const near = provs.filter((f) => f.box.some((b) => wide.some((r) => meet(r, b))));
  // One place, not a country of provinces, where it is a city's width or its provinces are one.
  const single = own.length < 2 || span(fr[0]) < 80;
  const feats = near.map((f) => { const mine = f.properties.c === c; return { type: 'Feature', geometry: f.geometry, properties: { k: mine ? (single ? c : f.properties.id) : '~' + f.properties.c, c: f.properties.c, p: mine && !single ? f.properties.p : undefined } }; });
  const clip = fc(rects.map((r) => ({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [[[r[0], r[1]], [r[0], r[3]], [r[2], r[3]], [r[2], r[1]], [r[0], r[1]]]] } })));
  const tol = Math.round(Math.max(120, Math.min(2500, span(fr[0]) * 1000 / 1500)));
  const o = await run(`-i a.json snap -dissolve k copy-fields=c,p -clip r.json -simplify dp interval=${tol} keep-shapes -filter-fields c,p -o out.json format=topojson quantization=30000`, { 'a.json': fc(feats), 'r.json': clip });
  const t = JSON.parse(o['out.json']);
  delete t.bbox;
  Object.values(t.objects)[0].geometries.forEach((g) => { if (g.properties.p == null) delete g.properties.p; });
  write(c + '.json', JSON.stringify({ frames: fr, ...t }));
  if (only.length) console.log(c, own.length, 'provinces', fr.length, 'stretches', tol, 'm', JSON.stringify({ frames: fr, ...t }).length);
}
console.log(files, 'files,', (bytes / 1e6).toFixed(2), 'MB');
