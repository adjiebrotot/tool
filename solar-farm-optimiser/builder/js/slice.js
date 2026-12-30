/* Solar Farm Site Optimiser: what a straight line across the farm cuts through. Pure, so the
 * Section view, the drawings and the audit share it. Distances run along the line from its
 * west or north end; levels are metres above datum. */
import { heightAt } from '../../../farm-kit/heights.js';
import { changeOn } from '../../../farm-kit/earthworks.js';
import { isTable } from '../../sf-layout.js';
const RAD = Math.PI / 180;
/* o: { fig, h, job, dir 'we' | 'ns', at (north of a west-east line, east of the other), from, to, step } */
export function slice(o) {
  const { fig, h, job, dir, at } = o, T = fig.T, np = T.np, P = job.P, m = fig.pick.mount, fx = m === 'fixed', we = dir === 'we', L = job.D.table.L, half = (np - 1) / 2, [w, l] = o.size, step = o.step || 2, ground = [], tables = [], pads = [], z1 = (x, y) => heightAt(h, x, y) + (fig.soil ? changeOn(fig.soil, x, y) : 0), len = Math.abs(o.to - o.from), P0 = d => we ? [o.from + d, at] : [at, o.from - d], D = (x, y) => we ? x - o.from : o.from - y;
  for (let d = 0; d <= len + 1e-6; d += step) { const [x, y] = P0(d); ground.push([d, heightAt(h, x, y), z1(x, y)]); }
  const across = we ? !fx : fx; // the line crosses the rows
  for (let i = 0; i < T.n; i++) {
    if (T.turn[i]) continue; const x = T.x[i], y = T.y[i], d = D(x, y); if (d < -L || d > len + L) continue; const off = we ? at - y : at - x, hw = (we ? l : w) / 2; if (Math.abs(off) > hw + (across ? 0 : 0.4)) continue;
    const lv = s => T.c[i] + T.a[i] * s; // the tube's level, s metres along the table
    if (across) { const s = off, z = lv(s), g = z1(x, y + (we ? s : 0)); tables.push({ i, d, z, ground: heightAt(h, ...(we ? [x, at] : [at, y])), made: g, post: z - g, a: T.a[i] }); }
    else { const posts = []; for (let q = 0; q < np; q++) { const s = (q - half) * P.gap, dd = we ? d + s : d - s; posts.push([dd, T.g1[i * np + q], lv(s)]); } const e = L / 2; tables.push({ i, d, along: true, line: we ? [[d - e, lv(-e)], [d + e, lv(e)]] : [[d - e, lv(e)], [d + e, lv(-e)]], posts, post: Math.max(...posts.map(p => p[2] - p[1])), least: Math.min(...posts.map(p => p[2] - p[1])), a: T.a[i], z: T.c[i] }); }
  }
  for (const s of fig.stations) { const t = s.turn % 180 ? [s.padL, s.padW] : [s.padW, s.padL], off = we ? at - s.y : at - s.x, hw = (we ? t[1] : t[0]) / 2; if (Math.abs(off) > hw) continue; const d = D(s.x, s.y); if (d < 0 || d > len) continue; pads.push({ name: s.name, d, w: we ? t[0] : t[1], level: s.made == null ? z1(s.x, s.y) : s.made }); }
  tables.sort((a, b) => a.d - b.d); return { ground, tables, pads, len, across, dir, at, from: o.from, to: o.to };
}
/* Where panels face with the sun so many degrees up, east or west, and how much of each the
 * next row shades. side: 1 the sun is towards the line's far end, -1 its near end, 0 overhead. */
export function facing(job, pick, side, up = 12) {
  const cover = pick.cover / 100; if (pick.mount !== 'track') return side ? pick.tilt : pick.tilt; if (!side) return 0; let r = 90 - up; const c = Math.cos(r * RAD) / cover; if (c < 1) r -= Math.acos(c) / RAD; return Math.min(job.D.limit || 60, Math.max(0, r)) * side;
}
export function shaded(a, b, W, th, side, up = 12) { // the share of table a that table b, towards the sun, covers
  if (!side || !b) return 0; const s = [Math.cos(up * RAD) * side, Math.sin(up * RAD)], p = [-s[1] * side, s[0] * side].map((v, i) => i ? Math.abs(v) : v), t = [Math.cos(th * RAD), -Math.sin(th * RAD)], e = Math.abs(t[0] * p[0] + t[1] * p[1]) * W / 2, ca = a.z * p[1], cb = (b.d - a.d) * p[0] + b.z * p[1], o = Math.min(ca, cb) + e - (Math.max(ca, cb) - e); return cb < ca ? Math.max(0, o) / (2 * e || 1) : Math.min(1, Math.max(0, o === 2 * e ? 1 : (cb + e - (ca - e)) / (2 * e || 1)));
}
/* The lines on offer: across the rows and along them by every station. */
/* A north to south line runs along the row next to the station, where there is something to see: the pad stands between two rows. */
function beside(fig, s) { const T = fig.T; let b = s.x, d = 60; for (let i = 0; i < T.n; i++) if (Math.abs(T.y[i] - s.y) < 45) { const m = Math.abs(T.x[i] - s.x); if (m > s.padW / 2 && m < d) { d = m; b = T.x[i]; } } return b; }
export function lines(fig, fixed) {
  const s = fig.stations.slice(0, 40), out = s.map(q => ({ dir: 'we', by: q.name, x: q.x, y: q.y })); return [...out, ...s.map(q => ({ dir: 'ns', by: q.name, x: beside(fig, q), y: q.y }))].map((q, i) => ({ ...q, key: q.dir + ':' + q.by, name: `${i + 1}: ${q.dir === 'we' ? 'west to east' : 'north to south'}, by ${q.by}`, no: i + 1 }));
}
export { isTable };
