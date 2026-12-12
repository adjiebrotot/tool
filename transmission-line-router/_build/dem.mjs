// Elevation for the Quick Starts: bakes each one's ground into ../qs/<key>-dem.bin from AWS
// Terrain Tiles (Terrarium PNGs, the tiles the tool reads live), so a Quick Start solves its
// slopes without a download, and the guide, the tour and the checks run the same every time.
//   node transmission-line-router/_build/dem.mjs [key]
// The box is the one bake.mjs bakes the land use for; the zoom is 12 (about 30 m a pixel).
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { QS } from './qs.mjs';
const require = createRequire(import.meta.url);
const TLR = require('../tlr-core.js');
const dir = path.dirname(new URL(import.meta.url).pathname);

// An 8-bit RGB or RGBA PNG, not interlaced (what Terrarium serves), to RGBA bytes.
export function decodePng(buf) {
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error('not a PNG');
  let i = 8, w = 0, h = 0, type = 0;
  const idat = [];
  while (i < buf.length) {
    const len = buf.readUInt32BE(i), t = buf.toString('ascii', i + 4, i + 8);
    if (t === 'IHDR') {
      w = buf.readUInt32BE(i + 8); h = buf.readUInt32BE(i + 12); type = buf[i + 17];
      if (buf[i + 16] !== 8 || (type !== 2 && type !== 6) || buf[i + 20] !== 0) throw new Error('PNG kind not handled');
    } else if (t === 'IDAT') idat.push(buf.subarray(i + 8, i + 8 + len));
    i += 12 + len;
  }
  const raw = zlib.inflateSync(Buffer.concat(idat)), bpp = type === 6 ? 4 : 3, stride = w * bpp;
  const px = new Uint8Array(w * h * bpp), out = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)], src = y * (stride + 1) + 1, row = y * stride;
    for (let x = 0; x < stride; x++) {
      const a = x >= bpp ? px[row + x - bpp] : 0, b = y ? px[row - stride + x] : 0, c = x >= bpp && y ? px[row - stride + x - bpp] : 0;
      let v = raw[src + x];
      if (f === 1) v += a; else if (f === 2) v += b; else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      px[row + x] = v & 255;
    }
  }
  for (let k = 0; k < w * h; k++) { out[4 * k] = px[k * bpp]; out[4 * k + 1] = px[k * bpp + 1]; out[4 * k + 2] = px[k * bpp + 2]; out[4 * k + 3] = 255; }
  return out;
}

function tile(z, x, y) {
  const cache = process.env.BAKE_CACHE ? path.join(process.env.BAKE_CACHE, `terrarium-${z}-${x}-${y}.png`) : null;
  if (cache && fs.existsSync(cache)) return fs.readFileSync(cache);
  const url = TLR.DEM_URL.replace('{z}', z).replace('{x}', x).replace('{y}', y);
  for (let t = 0; t < 4; t++) {
    try {
      const buf = execFileSync('curl', ['-sf', '-m', '60', url], { maxBuffer: 1 << 26 });
      if (cache) fs.writeFileSync(cache, buf);
      return buf;
    } catch (e) { execFileSync('sleep', [String(2 + 3 * t)]); }
  }
  throw new Error('tile ' + url + ' did not load');
}

if (import.meta.url === 'file://' + process.argv[1]) {
  const only = process.argv[2];
  for (const q of QS) {
    if (only && q.key !== only) continue;
    const bbox = TLR.corridor(q.start, q.finish, q.bake).bbox, z = TLR.DEM_ZMAX;
    const tiles = {};
    for (const [x, y] of TLR.demTiles(bbox, z)) tiles[x + '/' + y] = TLR.terrarium(decodePng(tile(z, x, y)));
    const d = TLR.demMosaic({ z, tiles }, bbox), bytes = TLR.encodeDem(d);
    const out = path.join(dir, '..', 'qs', q.key + '-dem.bin');
    fs.writeFileSync(out, bytes);
    let lo = Infinity, hi = -Infinity;
    d.data.forEach(e => { if (e === e) { lo = Math.min(lo, e); hi = Math.max(hi, e); } });
    console.log(q.key, Object.keys(tiles).length, 'tiles,', d.w + ' x ' + d.h, 'pixels,', Math.round(lo) + ' to ' + Math.round(hi) + ' m,', (bytes.length / 1024).toFixed(0) + ' KB');
  }
}
