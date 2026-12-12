// The land, the sea and the big lakes of the whole world, as a coarse grid the long-route pass
// reads (tlr-core.js, coarse): 1/60 of a degree a cell (about 1.85 km north to south), in tiles
// of 10 by 10 degrees under transmission-line-router/land/.
//
// The shapes are OpenStreetMap's, simplified to 1 km by geo-maps (github.com/simonepri/geo-maps,
// data under the ODbL like OpenStreetMap itself). Fetch the two packages from npm and point
// this script at their map.geo.json:
//   npm pack @geo-maps/earth-lands-1km @geo-maps/earth-lakes-1km   (then untar each)
//   node transmission-line-router/_build/landmask.mjs <lands map.geo.json> <lakes map.geo.json>
//
// A tile file holds its 600 rows from north to south, each as runs: one byte a run, the class
// in the top two bits (0 sea, 1 land, 2 lake) and the run's length less one in the low six.
// land/index.json lists every tile that is not all sea: "L" for all land (no file), 1 for a file.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(here, '..', 'land');
const RES = 60, TILE = 10, TN = RES * TILE;          // cells a degree, degrees a tile, cells a tile side
const W = 360 * RES, H = 180 * RES;
const [landsPath, lakesPath] = process.argv.slice(2);
if (!landsPath || !lakesPath) { console.error('usage: landmask.mjs <lands map.geo.json> <lakes map.geo.json>'); process.exit(1); }

const grid = new Uint8Array(W * H);                    // 0 sea

function polygons(file) {
  const d = JSON.parse(fs.readFileSync(file, 'utf8'));
  const geoms = d.type === 'GeometryCollection' ? d.geometries : d.type === 'FeatureCollection' ? d.features.map((f) => f.geometry) : [d];
  const out = [];
  geoms.forEach((g) => {
    if (g.type === 'Polygon') out.push(g.coordinates);
    else if (g.type === 'MultiPolygon') g.coordinates.forEach((p) => out.push(p));
  });
  return out;
}
// Even-odd fill of one polygon's rings (outer and holes) at cell centres.
function fill(rings, paint) {
  let y0 = Infinity, y1 = -Infinity;
  const rs = rings.map((r) => r.map(([lon, lat]) => [(lon + 180) * RES, (90 - lat) * RES]));
  rs.forEach((r) => r.forEach((p) => { if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; }));
  const r0 = Math.max(0, Math.ceil(y0 - 0.5)), r1 = Math.min(H - 1, Math.floor(y1 - 0.5));
  const xs = [];
  for (let row = r0; row <= r1; row++) {
    const yc = row + 0.5; xs.length = 0;
    for (const r of rs) {
      for (let k = 0; k < r.length; k++) {
        const a = r[k], b = r[(k + 1) % r.length];
        if ((a[1] <= yc) !== (b[1] <= yc)) xs.push(a[0] + (yc - a[1]) / (b[1] - a[1]) * (b[0] - a[0]));
      }
    }
    if (xs.length < 2) continue;
    xs.sort((p, q) => p - q);
    for (let i = 0; i + 1 < xs.length; i += 2) {
      const c0 = Math.max(0, Math.ceil(xs[i] - 0.5)), c1 = Math.min(W - 1, Math.floor(xs[i + 1] - 0.5));
      for (let c = c0; c <= c1; c++) paint(row * W + c);
    }
  }
}
let t = Date.now();
polygons(landsPath).forEach((p) => fill(p, (i) => { if (!grid[i]) grid[i] = 1; }));
console.log('land drawn', (Date.now() - t) / 1000, 's');
polygons(lakesPath).forEach((p) => fill(p, (i) => { grid[i] = 2; }));
console.log('lakes drawn', (Date.now() - t) / 1000, 's');

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
const index = {}, name = (tr, tc) => {
  const lat = 90 - tr * TILE, lon = -180 + tc * TILE;     // the tile's north-west corner
  return (lat >= 0 ? 'n' : 's') + Math.abs(lat) + (lon >= 0 ? 'e' : 'w') + Math.abs(lon);
};
let bytes = 0, files = 0;
for (let tr = 0; tr < 180 / TILE; tr++) for (let tc = 0; tc < 360 / TILE; tc++) {
  let land = 0, sea = 0;
  const out = [];
  for (let r = 0; r < TN; r++) {
    const base = (tr * TN + r) * W + tc * TN;
    let c = 0;
    while (c < TN) {
      const v = grid[base + c];
      let n = 1;
      while (c + n < TN && grid[base + c + n] === v && n < 64) n++;
      out.push((v << 6) | (n - 1));
      if (v) land += n; else sea += n;
      c += n;
    }
  }
  if (!land) continue;
  const key = name(tr, tc);
  if (!sea && out.every((b) => b >> 6 === 1)) { index[key] = 'L'; continue; }
  fs.writeFileSync(path.join(OUT, key + '.bin'), Buffer.from(out));
  index[key] = 1; bytes += out.length; files++;
}
fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify({ res: RES, tile: TILE, src: 'OpenStreetMap via geo-maps 1 km (ODbL)', tiles: index }));
console.log(files, 'files,', (bytes / 1e6).toFixed(2), 'MB,', Object.keys(index).length, 'tiles with land');
