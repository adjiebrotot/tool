// Bakes each Quick Start's OpenStreetMap land use into ../qs/<key>.json, so a Quick Start opens
// without asking Overpass (and the guide, the tour and the checks run the same every time).
//   node transmission-line-router/_build/bake.mjs [key]
// The corridor baked is the Quick Start's own with BAKE_BUFFER metres either side: a reader may
// widen the corridor that far before the tool fetches live data for it. The ground's elevation
// for the same box is baked by dem.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { overpass } from './overpass.mjs';
import { QS } from './qs.mjs';
const require = createRequire(import.meta.url);
const TLR = require('../tlr-core.js');
const dir = path.dirname(new URL(import.meta.url).pathname);
const only = process.argv[2];
for (const q of QS) {
  if (only && q.key !== only) continue;
  const cor = TLR.corridor(q.start, q.finish, q.bake);
  const b = cor.bbox;
  console.log(q.key, 'box', b.map(x => x.toFixed(4)).join(','), (cor.area / 1e6).toFixed(0) + ' km²');
  // The raw answer is kept outside the repo (BAKE_CACHE), so a change to the bake does not ask Overpass again.
  const cache = process.env.BAKE_CACHE ? path.join(process.env.BAKE_CACHE, q.key + '-' + q.bake + '.json') : null;
  let json;
  if (cache && fs.existsSync(cache)) json = JSON.parse(fs.readFileSync(cache, 'utf8'));
  else { json = overpass(TLR.overpassQuery(b, true)); if (cache) fs.writeFileSync(cache, JSON.stringify(json)); }
  const data = TLR.parseOverpass(json);
  data.f = data.f.map(f => [f[0], f[1], f[2].map(r => TLR.simplify(r, 2.5))]);
  // A building inside a residential area adds nothing while that area is avoided (the Quick
  // Starts avoid it), so only the ones outside are kept. A live fetch keeps every building.
  data.b = dropTownBuildings(data.f, data.b);
  const feats = data.f;
  const enc = TLR.encode(data, b.map(x => +x.toFixed(5)));
  enc.bake = q.bake; enc.at = new Date().toISOString().slice(0, 10);
  const counts = {};
  feats.forEach(f => { counts[f[0]] = (counts[f[0]] || 0) + 1; });
  counts.building = data.b.length / 3;
  const out = path.join(dir, '..', 'qs', q.key + '.json');
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.writeFileSync(out, JSON.stringify(enc));
  console.log('  ', json.elements.length, 'elements ->', feats.length, 'features,', (fs.statSync(out).size / 1024).toFixed(0) + ' KB', JSON.stringify(counts));
}

function dropTownBuildings(feats, b) {
  const towns = feats.filter(f => f[0] === 'residential').map(f => f[2]);
  // A coarse index: each town's rings by 0.01 degree tile of its box.
  const idx = new Map();
  towns.forEach((rings, ti) => {
    let a = Infinity, b = -Infinity, c = Infinity, d = -Infinity;
    rings.forEach(r => { for (let i = 0; i < r.length; i += 2) { a = Math.min(a, r[i]); b = Math.max(b, r[i]); c = Math.min(c, r[i + 1]); d = Math.max(d, r[i + 1]); } });
    for (let x = Math.floor(a * 100); x <= Math.floor(b * 100); x++) for (let y = Math.floor(c * 100); y <= Math.floor(d * 100); y++) {
      const k = x + ',' + y; if (!idx.has(k)) idx.set(k, []); idx.get(k).push(ti);
    }
  });
  const inRings = (rings, x, y) => { let inside = false; rings.forEach(r => { for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) { if ((r[i + 1] > y) !== (r[j + 1] > y) && x < (r[j] - r[i]) * (y - r[i + 1]) / (r[j + 1] - r[i + 1]) + r[i]) inside = !inside; } }); return inside; };
  let dropped = 0;
  const out = [];
  for (let i = 0; i < b.length; i += 3) {
    const x = b[i], y = b[i + 1];
    const list = idx.get(Math.floor(x * 100) + ',' + Math.floor(y * 100)) || [];
    if (list.some(ti => inRings(towns[ti], x, y))) dropped++; else out.push(x, y, b[i + 2]);
  }
  console.log('   buildings inside residential areas left out:', dropped);
  return out;
}
