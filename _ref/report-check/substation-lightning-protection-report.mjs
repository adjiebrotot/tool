// What _ref/report-check.mjs needs to know about the Lightning Protection Report of the Substation Designer.
import { page, edit, NAMED, MASTS, grp } from './_substation.mjs';

/* ---- The stroke an insulation stands (IEEE 998), by code of its own ---- */
const corona = (h, V, r) => { let a = 1e-6, b = 2 * h / Math.E; if (b * Math.log(2 * h / b) < V / 1500) return b; for (let i = 0; i < 80; i++) { const m = (a + b) / 2; if (m * Math.log(2 * h / m) < V / 1500) a = m; else b = m; } return Math.max(a, r); };
const stands = (h, r, V) => { const Z = 60 * Math.sqrt(Math.log(2 * h / corona(h, V, r)) * Math.log(2 * h / r)), I = 2.2 * V / Z; return { Z, I, S: 8 * I ** 0.65, M: 9.6 * I ** 0.65 }; };
// (Western Power's worked example: 132 kV at 6 m on a 50 mm radius, 650 kV: 4.6 kA and, to a mast, 25.9 m)
{ const q = stands(6, 0.05, 650); if (Math.abs(q.I - 4.6) > 0.05 || Math.abs(q.M - 25.9) > 0.1) throw new Error('The published example does not come out: ' + JSON.stringify(q)); }

export default {
  ...page, ink: 20, tool: page.tool + '#substation-lightning-protection-report', button: 'sdbRepLightning',
  none: async () => { const G = await import('/substation-designer/builder/js/generator.js'); SDB.load(G.generate(G.TEMPLATES.find(t => t.id === 'gis150').o), 'gis150'); document.getElementById('sdbStart').hidden = true; }, why: 'No live conductor stands outdoors.',
  cites: { zone132: ['Horizon Power', null], 'sphere 45': ['IEEE Std 998', 'Western Power|Horizon'] },
  runs: {
    zone132: { preset: 'zone132' }, dist66: { preset: 'dist66' }, sec132: { preset: 'sec132' }, dbb150: { preset: 'dbb150' }, mtb220: { preset: 'mtb220' }, bh400: { preset: 'bh400' }, dbb220: { preset: 'dbb220' }, ren132: { preset: 'ren132' },
    'full of masts': { preset: 'zone132', code: MASTS },
    'sphere 45': { preset: 'zone132', code: edit(d => { d.site.Rs = 45; }) },
    'sphere 8 and a long name': { preset: 'dbb150', code: edit(d => { d.site.Rs = 8; d.meta.title = 'Upper Kiewa Valley Regional Terminal Station and Switching Yard'; }) },
    'every status and plant by hand': { preset: 'brown:sec132' },
    'by hand with nothing earthed': { preset: 'hand:0', code: edit(d => { for (const y of d.yards) { y.busType = 'tube'; for (const b of y.bays) b.eq = b.eq.filter(e => e.type !== 'gantry'); } d.items = d.items.filter(i => i.type !== 'fence'); }) },
    'by hand with a breaker and a half': { preset: 'hand:3' },
    'earthwires': { preset: 'sec132', code: edit(d => { d.site.ewLink = true; }) },
  },
  // The geometry the report was drawn from, and a sphere held against a sample of its points in 3,000 directions
  take: async () => {
    const M = await import('/substation-designer/builder/js/shield.js'), S = SDB.S, Rs = SDB.d.site.Rs || 24, st = M.study(S, Rs), len = l => l.reduce((a, p, i) => i ? a + Math.hypot(...p.map((v, k) => v - l[i - 1][k])) : 0, 0);
    const all = st.runs.flatMap(r => r.pts.map((p, i) => ({ p, ex: !!r.ex[i] }))), pick = all.filter((_, i) => i % Math.max(1, Math.floor(all.length / 120)) === 0);
    const gap = (c, [a, b]) => { const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = u[0] ** 2 + u[1] ** 2 + u[2] ** 2, t = L ? Math.max(0, Math.min(1, ((c[0] - a[0]) * u[0] + (c[1] - a[1]) * u[1] + (c[2] - a[2]) * u[2]) / L)) : 0; return Math.hypot(c[0] - a[0] - t * u[0], c[1] - a[1] - t * u[1], c[2] - a[2] - t * u[2]); };
    const N = 3000, dirs = Array.from({ length: N }, (_, i) => { const z = 1 - (2 * i + 1) / N, r = Math.sqrt(1 - z * z), f = i * 2.399963; return [r * Math.cos(f), r * Math.sin(f), z]; });
    let miss = 0, more = 0; for (const q of pick) { const near = st.segs.filter(s => gap(q.p, s) < 2 * Rs), hit = dirs.some(v => { const c = q.p.map((x, k) => x + v[k] * Rs); return c[2] >= Rs - 1e-6 && near.every(s => gap(c, s) >= Rs - 1e-6); }); if (hit && !q.ex) miss++; if (!hit && q.ex) more++; }
    const yards = S.yards.filter(y => !y.indoor).map(y => ({ name: y.yard.name, V: +y.yard.LI, r: (y.c.cond || 0.03) / 2, h: Math.max(...st.runs.filter(r => r.yard === y.yard.id).flatMap(r => r.pts.map(p => p[2]))) })).filter(y => isFinite(y.h));
    return { Rs, n: all.length, ex: all.filter(q => q.ex).length, all: st.runs.reduce((a, r) => a + len(r.pts), 0), miss, more, tried: pick.length, masts: SDB.d.items.filter(i => i.type === 'mast').length, yards, model: ToolReport.last.model };
  },
  facts: t => {
    const g = x => grp(x, x % 1 ? 1 : 0), rows = k => t.model.sections.flatMap(s => s.blocks).filter(b => b.t === 'table' && b.text.startsWith(k)).flatMap(b => b.rows), egm = rows('Largest stroke').map(r => r.map(v => String(v).replace(/\u00a0/g, ' ')));
    const out = [
      [1, 'the radius', 'a sphere of ' + g(t.Rs) + ' m'], [4, 'the points tested', 'Live points tested ' + grp(t.n)], [4, 'the stroke of the radius', 'to a wire or the ground ' + ((t.Rs / 8) ** (1 / 0.65)).toFixed(1) + ' kA'],
      [5, 'the lightning masts', 'Lightning masts ' + t.masts], [5, 'the conductor in the open', new RegExp('of ' + grp(Math.round(t.all)).slice(0, -1).replace(/[.]/g, '\\.') + '\\d m in the open')],
      t.ex ? [1, 'that something is reached', /The sphere reaches (all of them|[\d,.]+ m of the conductor)/] : [1, 'that nothing is reached', 'The sphere reaches none of them'],
      // (the study may find a gap that 3,000 directions step over; it may never miss one that they find)
      [5, 'every point a brute-force search reaches (missed ' + t.miss + ', ' + t.more + ' more, of ' + t.tried + ')', !t.miss && t.more <= t.tried * 0.07 ? /./ : 'no point missed'],
    ];
    for (const y of t.yards) { const q = stands(y.h, y.r, y.V), row = egm.find(r => r[0] === y.name), ok = row && Math.abs(row[1] - q.Z) <= 1 && Math.abs(row[2] - q.I) < 0.06 && Math.abs(row[3] - q.S) < 0.12 && Math.abs(row[4] - q.M) < 0.12; out.push([5, 'the stroke the ' + y.name + ' stands', ok ? /./ : [q.Z, q.I, q.S, q.M].map(v => v.toFixed(1)).join(' ') + ' and not ' + (row || []).join(' ')]); }
    return out;
  },
};
