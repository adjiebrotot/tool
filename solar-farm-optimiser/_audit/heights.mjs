// Table heights and soil worked out together, against every other answer there is, and what digging does to the cost (T-G5 to T-G7).
import { check, done, site, figure, C, Y, H } from './lib.mjs';
import * as R from '../sf-rows.js';
import { rng } from '../../farm-kit/cable.js';
const S = R.SOIL, s = site('merredin'), f = await figure(s);

/* Lines of tables short enough to try every pair of heights and climbs. */
const pick = s.pick, pitch = Y.pitchOf(s.job.D, 'track', pick.cover), geo = C.geometry({ mount: 'track', pw: pitch / 2.38, limit: 60 * C.D2R }), cv = C.slopeCurves(s.ctx.Y, geo, { panel: C.PANELS.one, albedo: 0.2, keep: C.keepBefore(C.LOSSES, C.INVERTERS.central) }, C.INVERTERS.central.eff, 1.2), P = R.POSTS, V = 26000, area = pitch * 9.4;
{ const DC = 0.05, DA = 0.005, rnd = rng(5), off = []; let tried = 0;
  for (let line = 0; line < 4; line++) for (const lam of [null, 6]) {
    const n = 4, g = Float32Array.from({ length: n * 5 }, (_, i) => 300 + 0.35 * (rnd() - 0.5) * (lam == null ? 1 : 2.4) + 0.01 * (line - 1.5) * Math.floor(i / 5) * pitch), list = Array.from({ length: n }, (_, k) => ({ x: k * pitch, y: 0, s: 0 })), o = { list, chains: R.chains(list, pitch, false, true), g, cv, V, P, area, S: lam == null ? null : S, soil: lam || 0, full: true }, got = R.solve(o);
    // Written from the plan's words: the energy lost to slopes, the steel, and the soil moved at its price.
    const own = Array.from({ length: n }, (_, i) => { const z = g.slice(i * 5, i * 5 + 5), m = z.reduce((a, b) => a + b, 0) / 5, out = []; for (let a = -30; a <= 30; a++) for (let c = Math.floor((m + 0.9) / DC); c <= Math.ceil((m + 2.5) / DC); c++) { let v = -V * C.onCurve(C.CLIMB, cv.climb, a * DA), ok = true; for (let q = 0; q < 5 && ok; q++) { const l = c * DC + a * DA * (q - 2) * 9 - z[q]; if (l < P.lo - 1e-6 || l > P.hi + 1e-6) { if (lam == null) ok = false; else if (l < P.lo) v += P.price * (P.lo - P.usual) + (P.lo - l) * area * (S.cut - S.pack * lam) + S.top * area; else v += P.price * (P.hi - P.usual) + (l - P.hi) * area * lam + S.top * area; } else v += P.price * (l - P.usual); } if (ok) out.push([c, a, v]); } return out.sort((x, y) => x[2] - y[2]).slice(0, 700); });
    const between = (l, r) => { let v = 0; for (let q = 0; q < 5; q++) { const u = (r[0] - l[0]) * DC + (r[1] - l[1]) * DA * (q - 2) * 9; if (Math.abs(u) > pitch / 4 + 1e-9) return Infinity; v -= V / 5 * (C.onCurve(C.CROSS, cv.up, u / pitch) + C.onCurve(C.CROSS, cv.down, -u / pitch)); } return v; };
    let best = own[0].map(x => x[2]); for (let i = 1; i < n; i++) best = own[i].map(r => { let m = Infinity; own[i - 1].forEach((l, k) => { if (best[k] + r[2] < m) { const v = best[k] + r[2] + between(l, r); if (v < m) m = v; } tried++; }); return m; });
    off.push(got.cost - Math.min(...best)); }
  check('T-G5', 'eight short lines, heights and ground together: the same answer as trying every one', off.every(v => Math.abs(v) < 0.02), `${(tried / 1e6).toFixed(0)} million pairs, worst US$${Math.max(...off.map(Math.abs)).toFixed(3)}`); }

{ const pl = Y.place(s.ctx, s.job, pick), list = pl.tables.map(t => ({ x: t.x, y: t.y, s: t.s })), g = new Float32Array(list.length * 5); list.forEach((t, i) => { for (let q = 0; q < 5; q++) g[i * 5 + q] = H.heightAt(s.ctx.h, t.x, t.y + (q - 2) * 9); });
  const o = { list, chains: R.chains(list, pitch, false, true), g, cv, V, P, area, S }, bill = r => { const left = S.pack * r.cut - r.fill; let e = 0; for (let i = 0; i < list.length; i++) e += r.up[i] ? -V * r.dE[i] : 1e7; return e + r.posts + S.cut * r.cut + S.top * r.worked + (left < 0 ? -left * S.bring : left / S.pack * S.away); }, quick = await R.digBest(o), full = await R.digBest({ ...o, full: true }), base = f.facts.build + f.money.run;
  // No answer can beat this: the full search at a soil price, with the balance let go.
  const least = R.solve({ ...o, full: true, soil: full.soil }).cost;
  check('T-G6', 'heights and soil of the whole farm: quick against full search, share of build and running cost', (bill(quick) - bill(full)) / base < 0.001, `${(100 * (bill(quick) - bill(full)) / base).toFixed(4)}%, limit 0.1%`); check('T-G6', 'and against the least any answer could cost', (bill(quick) - least) / base < 0.001 && bill(quick) >= least - 1, `${(100 * (bill(quick) - least) / base).toFixed(4)}% above it`); }
{ const out = []; for (const key of ['merredin', 'nyngan', 'java']) for (const cover of [0, 45]) { const q = site(key); q.job.E.dig = true; const p = cover ? { ...q.pick, cover: q.pick.mount === 'track' ? cover : 55, pitch: 0 } : q.pick, r = await figure(q, {}, p); out.push([key, r.npc - r.plain.npc]); } check('T-G7', 'net present cost never goes up when it may dig, three sites at two spacings', out.every(o => o[1] <= 1), out.map(o => `${o[0]} ${(o[1] / 1e3).toFixed(0)}`).join(', ') + ' US$ thousand'); }
done();
