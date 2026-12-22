/* Regression suite for road bends (builder/js/net.js, parts/road.js): a bend is one arc about one
   centre, the corner radius on the inside and that plus the width on the outside, so the road keeps
   its width all the way round, tangent to the straights either side. Each case draws two pieces
   meeting at an angle on a blank design and checks what the plan is drawn from:

   - the paved surface inside the bend lies on two arcs about the bend's centre, ri and ro, with
     ro - ri equal to the road's width (constant width);
   - each kerb line inside the bend keeps one radius (no tighter arc tucked into the corner);
   - the centre line runs on rc, midway between ri and ro;
   - the centre is rc off both pieces' centre lines (the arc is tangent to both straights);
   - ri is the corner radius set, where the pieces are long enough for it.

   Every template's road bends are held to the same widths.

     node substation-designer/_audit/roads.mjs [--verbose]       needs a static server (PORT, default 8765)

   Exit code 1 on any failed assertion or page error. */

import pw from '/opt/node22/lib/node_modules/playwright/index.js';

const verbose = process.argv.includes('--verbose');
const PORT = process.env.PORT || 8765;
const browser = await pw.chromium.launch();
const page = await browser.newPage();
const errs = [];
page.on('pageerror', e => errs.push(String(e)));
page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
await page.goto(`http://127.0.0.1:${PORT}/substation-designer/builder/`, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(() => window.SDB && window.SDB.S);

const res = await page.evaluate(async () => {
  const M = await import('./js/model.js'), NET = await import('./js/net.js'), { layout } = await import('./js/layout.js'), G = await import('./js/generator.js');
  const out = [];
  const ok = (name, pass, detail) => out.push({ name, pass: !!pass, detail: pass ? '' : detail || '' });
  const f3 = v => (Math.round(v * 1000) / 1000).toFixed(3);
  const TOL = 0.02;
  // Each bend of a laid-out design, in world coordinates, with what is drawn inside its sweep
  function bends(d, S) {
    const res = [];
    for (const it of d.items) {
      if (it.type !== 'road' || !S.net[it.id]) continue;
      const yaw = (it.rot || 0) * Math.PI / 180, c = Math.cos(yaw), s = Math.sin(yaw);
      for (const A of S.net[it.id].arcs) {
        const C = [it.x + A.cx * c - A.cy * s, it.y + A.cx * s + A.cy * c], a0 = A.a0 + yaw, a1 = A.a1 + yaw;
        const lo = Math.min(a0, a1), hi = Math.max(a0, a1), pad = 0.02;
        // Points strictly inside the sweep and near the road
        const inside = p => {
          const r = Math.hypot(p[0] - C[0], p[1] - C[1]);
          if (r < A.ri - 1.2 || r > A.ro + 1.2) return null;
          let a = Math.atan2(p[1] - C[1], p[0] - C[0]);
          while (a < lo - Math.PI) a += 2 * Math.PI;
          while (a > hi + Math.PI) a -= 2 * Math.PI;
          return a > lo + pad && a < hi - pad ? r : null;
        };
        const own = S.prims.filter(p => p.o === it.id || d.items.some(j => j.type === 'road' && j.id === p.o));
        const surf = [], kerbs = [], cl = [];
        for (const p of own) {
          if (p.k === 'slab' && p.m === 'asph') for (const q of p.pg) { const r = inside(q); if (r != null) surf.push(r); }
          if (p.k === 'tube' && p.dc === 'kerb') { const rs = p.pts.map(inside).filter(r => r != null); if (rs.length > 1) kerbs.push(rs); }
          if (p.k === 'tube' && p.m === 'rdcl') for (const q of p.pts) { const r = inside(q); if (r != null) cl.push(r); }
        }
        res.push({ it, A, C, W: A.ro - A.ri, surf, kerbs, cl });
      }
    }
    return res;
  }
  // What every bend must be
  function holds(name, b, W, R) {
    const { A, surf, kerbs, cl } = b;
    ok(name + ': ro - ri is the width', Math.abs(A.ro - A.ri - W) < 1e-6, 'ri ' + f3(A.ri) + ', ro ' + f3(A.ro) + ', width ' + W);
    ok(name + ': centre line midway', Math.abs(A.rc - (A.ri + A.ro) / 2) < 1e-6, 'rc ' + f3(A.rc));
    if (R != null) ok(name + ': inside radius is the corner radius', Math.abs(A.ri - R) < 1e-6, 'ri ' + f3(A.ri) + ' for R ' + R);
    const off = surf.filter(r => Math.abs(r - A.ri) > TOL && Math.abs(r - A.ro) > TOL);
    ok(name + ': surface on the two arcs only', surf.length > 4 && !off.length, surf.length ? off.length + ' of ' + surf.length + ' points off them, e.g. r = ' + f3(off[0] || 0) : 'no surface inside the bend');
    const inner = surf.filter(r => r < A.rc), outer = surf.filter(r => r > A.rc);
    ok(name + ': constant width', inner.length && outer.length && Math.abs(Math.min(...outer) - Math.max(...inner) - W) < TOL, 'outer ' + f3(Math.min(...outer)) + ' less inner ' + f3(Math.max(...inner)));
    const bad = kerbs.filter(rs => Math.max(...rs) - Math.min(...rs) > TOL);
    ok(name + ': every kerb line one radius', kerbs.length >= 2 && !bad.length, kerbs.length + ' kerb lines, ' + bad.length + ' bent off their radius' + (bad.length ? ' (' + f3(Math.min(...bad[0])) + ' to ' + f3(Math.max(...bad[0])) + ')' : ''));
    ok(name + ': centre line on rc', cl.length && cl.every(r => Math.abs(r - A.rc) < TOL), cl.length ? 'centre line from ' + f3(Math.min(...cl)) + ' to ' + f3(Math.max(...cl)) + ', rc ' + f3(A.rc) : 'no centre line inside the bend');
  }

  // ---- Two pieces meeting at an angle, on a blank design, long enough for the full corner radius
  for (const deg of [30, 60, 90, 120, 150]) for (const [W, R] of [[3.5, 6], [5.5, 12], [8, 15]]) for (const widen of [undefined, 'off']) {
    const name = (180 - deg) + '° turn, ' + W + ' m wide, R ' + R + (widen ? ', widening off' : '');
    try {
      const d = M.normalise(M.blankDesign());
      d.site.W = 800; d.site.D = 800;
      const N = [400, 400], a = [N[0] - 250, N[1]], t = (180 - deg) * Math.PI / 180, b = [N[0] + 250 * Math.cos(t), N[1] + 250 * Math.sin(t)];
      const P = { W, R }; if (widen) P.widen = widen;
      NET.addRoute(d, 'road', a, N, { P }); NET.addRoute(d, 'road', N, b, { P });
      const S = layout(d), all = bends(d, S);
      ok(name + ': one bend', all.length === 1, all.length + ' bends');
      if (!all.length) continue;
      holds(name, all[0], W, R);
      // Tangent to both straights: the centre is rc off each piece's centre line
      const C = all[0].C, rc = all[0].A.rc;
      const off = (p, q) => Math.abs((q[0] - p[0]) * (C[1] - p[1]) - (q[1] - p[1]) * (C[0] - p[0])) / Math.hypot(q[0] - p[0], q[1] - p[1]);
      ok(name + ': tangent to both straights', Math.abs(off(a, N) - rc) < 0.01 && Math.abs(off(N, b) - rc) < 0.01, 'centre ' + f3(off(a, N)) + ' and ' + f3(off(N, b)) + ' off them, rc ' + f3(rc));
    } catch (e) { ok(name, false, String(e && e.stack || e)); }
  }

  // ---- A bend between short pieces: smaller arc, still one width, and a warning
  try {
    const d = M.normalise(M.blankDesign());
    d.site.W = 200; d.site.D = 200;
    NET.addRoute(d, 'road', [86, 100], [100, 100], { P: { W: 5.5, R: 12 } }); NET.addRoute(d, 'road', [100, 100], [100, 114], { P: { W: 5.5, R: 12 } });
    const S = layout(d), all = bends(d, S);
    ok('short pieces: one bend', all.length === 1, all.length + ' bends');
    if (all.length) {
      holds('short pieces', all[0], 5.5, null);
      ok('short pieces: arc cut down', all[0].A.ri < 12 - 0.05, 'ri ' + f3(all[0].A.ri));
    }
  } catch (e) { ok('short pieces', false, String(e && e.stack || e)); }

  // ---- A piece whose far end is free gives the bend all of its length: the radius set is kept
  try {
    const d = M.normalise(M.blankDesign());
    d.site.W = 200; d.site.D = 200;
    NET.addRoute(d, 'road', [80, 100], [100, 100], { P: { W: 5.5, R: 12 } }); NET.addRoute(d, 'road', [100, 100], [100, 120], { P: { W: 5.5, R: 12 } });
    const S = layout(d), all = bends(d, S);
    ok('free ends: one bend', all.length === 1, all.length + ' bends');
    if (all.length) { holds('free ends', all[0], 5.5, null); ok('free ends: the radius set', Math.abs(all[0].A.ri - 12) < 0.01, 'ri ' + f3(all[0].A.ri)); }
  } catch (e) { ok('free ends', false, String(e && e.stack || e)); }

  // ---- Every template's bends
  for (const t of G.TEMPLATES) {
    try {
      const d = M.normalise(G.generate(t.o)), S = layout(d), all = bends(d, S);
      all.forEach((b, i) => holds(t.id + ' bend ' + (i + 1) + ' (' + (b.it.desig || b.it.id) + ')', b, b.W, null));
      ok(t.id + ': bends found', true);
    } catch (e) { ok(t.id, false, String(e && e.stack || e)); }
  }
  return out;
});

let fail = 0;
for (const r of res) {
  if (!r.pass) { fail++; console.log('FAIL ' + r.name + (r.detail ? '\n     ' + r.detail : '')); }
  else if (verbose) console.log('ok   ' + r.name);
}
for (const e of errs) { fail++; console.log('page error: ' + e); }
console.log((res.length - res.filter(r => !r.pass).length) + ' of ' + res.length + ' assertions passed');
await browser.close();
process.exit(fail ? 1 : 0);
