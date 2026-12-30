// Cut and fill: volumes by hand and by a second method, the soil's balance, and locked ground (T-G1 to T-G4, T-G8).
import { check, near, done, site, figure, H } from './lib.mjs';
import * as G from '../../farm-kit/earthworks.js';
import * as R from '../sf-rows.js';
const S = R.SOIL, grid = (f, W = 81, cell = 5) => ({ x0: 0, y0: 0, cell, W, H: W, z: Float32Array.from({ length: W * W }, (_, i) => f((i % W) * cell, Math.floor(i / W) * cell)) });

{ const h = grid(x => 0.05 * x), r = [[100, 100], [160, 100], [160, 140], [100, 140]], v = G.finished({ h, win: [80, 80, 180, 160], cell: 2, batter: 0, works: [{ kind: 'level', r, level: 0.05 * 130 }] }); near('T-G1', 'a 60 by 40 m pad on an even 5% slope: cut', v.cut, 900, 9, ' m³', 1); near('T-G1', 'and fill', v.fill, 900, 9, ' m³', 1); }

const s = site('merredin'), f = await figure(s);
{ const q = site('merredin'); q.ctx.h = { ...q.ctx.h, z: new Float32Array(q.ctx.h.z.length).fill(300) }; const r = await figure(q); check('T-G2', 'flat ground with cut and fill on: nothing is dug', r.soil.under.cut + r.soil.under.fill === 0 && r.soil.cut + r.soil.fill < 1, `${r.soil.under.cut} m³ under the tables, ${(r.soil.cut + r.soil.fill).toFixed(1)} in all`); }

/* The same change measured another way: the old and the finished ground as two sheets of triangles, and the space between them split exactly where they cross. */
function sheets(soil) {
  const { D, W, H: n, cell } = soil; let cut = 0, fill = 0; const A = cell * cell / 2, tri = (a, b, c) => { const v = [a, b, c].sort((p, q) => p - q), [l, m, t] = v, all = (l + m + t) / 3; if (l >= 0) return [0, all]; if (t <= 0) return [-all, 0]; const up = m <= 0 ? t ** 3 / (3 * (t - l) * (t - m)) : all + (-l) ** 3 / (3 * (t - l) * (m - l)); return [up - all, up]; };
  for (let j = 0; j + 1 < n; j++) for (let i = 0; i + 1 < W; i++) { const k = j * W + i; for (const t of [tri(D[k], D[k + 1], D[k + W]), tri(D[k + 1], D[k + W], D[k + W + 1])]) { cut += t[0] * A; fill += t[1] * A; } } return { cut, fill };
}
{ const off = [], one = async (name, q) => { const r = await figure(q), v = sheets(r.soil); off.push([name, 100 * (v.cut / r.soil.cut - 1), 100 * (v.fill / r.soil.fill - 1), r]); return r; };
  await one('Merredin', s); const e = site('merredin'); e.job.E.rule = 'even'; await one('even blocks', e); await one('Nyngan', site('nyngan')); const j = site('java'); j.job.E.dig = true; await one('Java', j);
  check('T-G3', 'volumes of four whole sites within 2% of a surface to surface sum', off.every(o => Math.abs(o[1]) <= 2 && Math.abs(o[2]) <= 2), off.map(o => `${o[0]} ${o[1].toFixed(1)} and ${o[2].toFixed(1)}%`).join(', '));
  // The change under each table's posts, from the layout itself, is the change on the drawing.
  const post = off.map(([name, , , r]) => { const T = r.T, np = T.g0.length / T.n; let w = 0, c = 0; for (let i = 0; i < T.n; i++) { if (T.turn[i]) continue; const d = T.g1[i * np + 2] - T.g0[i * np + 2], v = r.soil.D[Math.floor((T.y[i] - r.soil.y0) / r.soil.cell) * r.soil.W + Math.floor((T.x[i] - r.soil.x0) / r.soil.cell)]; if (Math.abs(d) > 0.02) { c++; w = Math.max(w, Math.abs(v - d)); } } return [name, c, w]; }); check('Y6', 'at the middle of every table whose ground changes, the drawing holds the change its posts were given', post.every(p => p[2] < 0.02), post.map(p => `${p[0]} ${p[1]} tables`).join(', '));
  const left = off.map(([name, , , r]) => [name, Math.abs(r.soil.left) / Math.max(1, r.soil.fill), Math.abs(r.soil.left), r.soil.bringCost + r.soil.awayCost]); check('T-G4', 'soil dug, once compacted, is the soil needed within 0.5%, or what is left is priced', left.every(l => l[1] <= 0.005 || l[3] > 0), left.map(l => `${l[0]} ${(100 * l[1]).toFixed(2)}%`).join(', ')); }

{ const q = site('merredin'), t = f.T, mid = Math.floor(t.n / 2), x = t.x[mid], y = t.y[mid], box = (a, b, c, d) => [[a, b], [c, b], [c, d], [a, d]], lock = box(x + 30, y - 30, x + 130, y + 60); q.job.works = [{ kind: 'level', r: box(x - 30, y - 30, x + 30, y + 30), level: H.heightAt(q.ctx.h, x, y) + 0.8 }, { kind: 'lock', r: lock }]; const r = await figure(q), o = r.soil; let moved = 0, seen = 0, pad = 0;
  for (let j = 0; j < o.H; j++) for (let i = 0; i < o.W; i++) { const X = o.x0 + (i + 0.5) * o.cell, Z = o.y0 + (j + 0.5) * o.cell; if (X > lock[0][0] && X < lock[1][0] && Z > lock[0][1] && Z < lock[2][1]) { seen++; if (o.D[j * o.W + i] !== 0) moved++; } else if (Math.abs(X - x) < 28 && Math.abs(Z - y) < 28) pad = Math.max(pad, Math.abs(H.heightAt(q.ctx.h, X, Z) + o.D[j * o.W + i] - H.heightAt(q.ctx.h, x, y) - 0.8)); }
  check('T-G8', "a reader's pad beside locked ground: the pad is at its level and the locked ground is untouched", seen > 900 && !moved && pad < 0.01, `${seen} cells locked, ${moved} moved`); check('T-G8', 'and the soil balances elsewhere', Math.abs(o.left) <= 0.005 * o.fill || o.bringCost + o.awayCost > 0, `${o.fill.toFixed(0)} m³ filled, ${Math.abs(o.left).toFixed(0)} m³ left over`); }
done();
