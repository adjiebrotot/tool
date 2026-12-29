/* The walk's vehicles (builder/js/drive.js), driven in Node on every template: no browser.

     node substation-designer/_audit/drive.mjs [template ...]

   Each of the car, the truck and the container truck:
     sizes    as long as its symbol on the Draw panel (marks.js), and its model with it, no heavier
              than a figure should be to fetch
     room     stands on a road, along it, clear of everything
     laps     an hour of driving at random: never over anything its outline cannot pass, off the land
              or folded past its trailer's limit, its wheels never sliding sideways
     corner   turns on its lock at the radius its wheelbase gives
     gate     is stopped by the closed gate and goes through it open
     cost     a frame's driving takes well under a millisecond */

import fs from 'node:fs';
import { layout } from '../builder/js/layout.js';
import { normalise } from '../builder/js/model.js';
import { walkGrid, floorAt } from '../builder/js/walk.js';
import { DRIVE, ahead, fits, placeFor, parked, drive } from '../builder/js/drive.js';
import { SYMBOLS } from '../builder/js/marks.js';

const T = JSON.parse(fs.readFileSync(new URL('../builder/templates.json', import.meta.url))), only = process.argv.slice(2);
let n = 0, bad = 0;
const ok = (what, pass, more = '') => { n++; if (!pass) { bad++; console.log('FAIL ' + what + (more ? ': ' + more : '')); } };
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
// The same run each time
let seed = 7; const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;

const FILE = { car: 'car', truck: 'truck', ctruck: 'container-truck' };
for (const [k, D] of Object.entries(DRIVE)) {
  const long = D.f + (D.t ? D.t.b : D.b), Y = SYMBOLS[k];
  ok(k + ' size', Y && Math.abs(Y.m - long) < 0.15, (Y && Y.m) + ' m drawn, ' + long.toFixed(2) + ' m driven');
  // The model's own box, from its accessors placed by their nodes
  const buf = fs.readFileSync(new URL('../builder/models/' + FILE[k] + '.glb', import.meta.url)), J = JSON.parse(buf.subarray(20, 20 + buf.readUInt32LE(12)));
  let lo = Infinity, hi = -Infinity;
  const div = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 };
  (function walk(list, z0, k0) {
    for (const i of list) {
      const q = J.nodes[i], z = z0 + k0 * (q.translation ? q.translation[2] : 0), s = k0 * (q.scale ? q.scale[2] : 1), spun = q.rotation && Math.abs(q.rotation[1]) > 0.9 ? -1 : 1;
      if (q.mesh != null) for (const p of J.meshes[q.mesh].primitives) { const a = J.accessors[p.attributes.POSITION], d = a.normalized ? div[a.componentType] : 1; for (const v of [a.min[2], a.max[2]]) { const e = z + s * spun * v / d; lo = Math.min(lo, e); hi = Math.max(hi, e); } }
      if (q.children) walk(q.children, z, s * spun);
    }
  })(J.scenes[J.scene || 0].nodes, 0, 1);
  ok(k + ' model', Math.abs(hi - lo - long) < 0.15, (hi - lo).toFixed(2) + ' m modelled, ' + long.toFixed(2) + ' m driven');
  ok(k + ' weight', buf.length < 620e3, buf.length + ' bytes');   // (about the person's)
}

for (const id of only.length ? only : Object.keys(T)) {
  const S = layout(normalise(structuredClone(T[id].design))), G = walkGrid(S), roads = Object.values(S.items).filter(R => R.item.type === 'road').map(R => ({ x: R.item.x, y: R.item.y, hl: R.P.L / 2, yaw: R.yaw || 0 }));
  for (const [k, D] of Object.entries(DRIVE)) {
    const tag = id + ' ' + k, p = placeFor(G, D, S.site.W / 2, S.site.D / 2, 0, roads);
    ok(tag + ' room', p && fits(G, D, p[0], p[1], p[2], p[2], floorAt(G, p[0], p[1])));
    if (!p) continue;
    // On a road: its middle within half a metre of one's centre line
    const on = roads.some(r => { const c = Math.cos(r.yaw), s = Math.sin(r.yaw), dx = p[0] - r.x, dy = p[1] - r.y; return Math.abs(dy * c - dx * s) < 0.5 && Math.abs(dx * c + dy * s) < r.hl + 1; });
    ok(tag + ' on a road', !roads.length || on, p.map(v => v.toFixed(1)).join());
    // At random, a frame at a time
    let V = parked(...p, floorAt(G, p[0], p[1])), go = 1, turn = 0, fast = false, hits = 0, slid = 0, far = 0, over = 0, folded = 0, t0 = performance.now(), N = 4000;
    for (let i = 0; i < N; i++) {
      if (i % 40 === 0) { go = rnd() < 0.7 ? 1 : -1; turn = Math.round(rnd() * 2 - 1); fast = rnd() < 0.4; }
      const x = V.x, y = V.y, a = V.yaw, d = drive(G, D, V, go, turn, fast, 1 / 60), [c, s] = ahead(a + wrap(V.yaw - a) / 2);
      far += Math.abs(d);
      slid = Math.max(slid, Math.abs((V.y - y) * c - (V.x - x) * s));
      if (!fits(G, D, V.x, V.y, V.yaw, V.t, V.z)) over++;
      if (D.t) folded = Math.max(folded, Math.abs(wrap(V.yaw - V.t)));
      if (![V.x, V.y, V.yaw, V.t, V.v, V.st, V.z, V.up].every(isFinite)) hits++;
    }
    const ms = (performance.now() - t0) / N;
    ok(tag + ' laps', !hits && far > 20, far.toFixed(0) + ' m');
    ok(tag + ' clear of everything', over === 0, over + ' frames in something');
    ok(tag + ' never slides', slid < 1e-3, slid.toFixed(4) + ' m sideways in a frame');
    ok(tag + ' trailer', folded < 1.42, folded.toFixed(2) + ' rad');
    ok(tag + ' cost', ms < 0.5, ms.toFixed(3) + ' ms a frame');
  }
}

// ---- On open ground
const bare = { cell: 0.25, nx: 800, ny: 800, W: 200, D: 200, fl: new Uint16Array(640000), ov: new Uint16Array(640000).fill(65535), occ: new Uint8Array(640000), owners: [], leaves: [] };
for (const [k, D] of Object.entries(DRIVE)) {
  const V = parked(100, 100, 0);
  let a = 0, d = 0;
  for (let i = 0; i < 600; i++) drive(bare, D, V, 1, 1, false, 1 / 60);
  for (let i = 0; i < 120; i++) { const y = V.yaw; d += drive(bare, D, V, 1, 1, false, 1 / 60); a += wrap(V.yaw - y); }
  ok(k + ' corner', Math.abs(d / a - D.L / Math.tan(V.st)) < 0.05, (d / a).toFixed(2) + ' m');
  ok(k + ' turns left', a > 0);
  // Nothing asked: it stops
  for (let i = 0; i < 300; i++) drive(bare, D, V, 0, 0, false, 1 / 60);
  ok(k + ' stops', V.v === 0 && Math.abs(V.st) < 1e-9);
  // A closed gate across the way, then open
  const G = Object.assign({}, bare, { leaves: [{ o: 'g', h: [97, 90], d: [1, 0], i: [0, 1], len: 6, slide: 0, f: 0, sg: 1 }] }), U = parked(100, 100 + D.f, 0);
  for (let i = 0; i < 900; i++) drive(G, D, U, 1, 0, false, 1 / 60);
  ok(k + ' stops at a closed gate', U.v === 0 && U.y - D.f > 89.9 && U.y - D.f < 90.4, (U.y - D.f).toFixed(2));
  G.leaves[0].f = 1;
  for (let i = 0; i < 300; i++) drive(G, D, U, 1, 0, false, 1 / 60);
  ok(k + ' goes through it open', U.y - D.f < 85, (U.y - D.f).toFixed(2));
  // A kerb it climbs, a plinth it does not
  for (const [h, over] of [[15, true], [40, false]]) {
    const fl = new Uint16Array(640000); for (let j = 300; j < 340; j++) fl.fill(h, j * 800, j * 800 + 800);
    const K = Object.assign({}, bare, { fl }), W = parked(100, 100 + D.f, 0);
    let top = 0;
    for (let i = 0; i < 1500; i++) { drive(K, D, W, 1, 0, false, 1 / 60); top = Math.max(top, W.z); }
    ok(k + (over ? ' climbs a kerb' : ' stops at a plinth'), over ? W.y < 75 && top > 0.13 : W.v === 0 && W.y - D.f > 84.8, (W.y - D.f).toFixed(2) + ' ' + top.toFixed(2));
  }
}
console.log((bad ? bad + ' of ' : '') + n + ' checks' + (bad ? ' failed' : ' pass'));
process.exit(bad ? 1 : 0);
