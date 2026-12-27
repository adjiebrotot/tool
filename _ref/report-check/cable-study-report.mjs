// What _ref/report-check.mjs needs to know about the Cable Study Report of the Cable Designer & Simulator.
import { grp } from './_lib.mjs';

// A change made to the design on screen, then a run of it: fn(d) in the page
const edit = (fn, arg) => new Function('return (async () => { const d = JSON.parse(JSON.stringify(CDS.d)); await (' + fn + ')(d, ' + JSON.stringify(arg === undefined ? null : arg) + '); CDS.load(d, "edited"); document.getElementById("cdsStart").hidden = true; CDS.simulate(); await new Promise((ok, no) => { const at = setInterval(() => { if (CDS.fresh() && !CDS.run) { clearInterval(at); ok(); } else if (CDS.failed) { clearInterval(at); no(new Error(CDS.failed)); } }, 100); }); })()');

/* ---- What the report is held to, by code of its own ---- */
// IEC 60949 for a copper or an aluminium conductor in XLPE
const fault = (mat, A, T0, T1, t) => { const [K, b, X, Y] = mat === 'cu' ? [226, 234.5, 0.41, 0.12] : [148, 228, 0.57, 0.16]; return Math.sqrt(1 + X * Math.sqrt(t / A) + Y * t / A) * K * A * Math.sqrt(Math.log((T1 + b) / (T0 + b)) / t) / 1000; };
if (Math.abs(fault('cu', 1000, 90, 250, 1) - 144.6) > 0.8) throw new Error('The short circuit of 1000 mm² of copper does not come out: ' + fault('cu', 1000, 90, 250, 1));

export default {
  tool: 'cable-designer-simulator/builder#cable-study-report', button: 'cdsRepStudy', run: null, wait: 170000, ink: 20,
  before: () => { localStorage.setItem('abt:ctrl:/cable-designer-simulator/builder/', '1'); },
  ready: () => !!window.CDS && !!CDS.ready && typeof ToolReport !== 'undefined' && !CDS.run && (!CDS.d.circuits.length || CDS.fresh()),
  open: async k => {
    CDS.quick(k); document.getElementById('cdsStart').hidden = true; if (!CDS.fresh() && !CDS.run) CDS.simulate();
    await new Promise((ok, no) => { const at = setInterval(() => { if (CDS.fresh() && !CDS.run) { clearInterval(at); ok(); } else if (CDS.failed) { clearInterval(at); no(new Error(CDS.failed)); } }, 100); });
  },
  show: () => { const m = document.getElementById('cdsExportMenu'), b = document.getElementById('cdsExport'); if (!m.hidden) b.click(); b.click(); },
  none: () => { const d = JSON.parse(JSON.stringify(CDS.d)); d.scene.tSoil += 3; CDS.load(d, 'edited'); }, why: 'Needs a fresh simulation.',
  engine: /browser|canvas|click|button|GitHub|JavaScript|CDS|\bmesh|\bnodes?\b|triangle|tolerance|solver|\bpass(es)? of\b/i,
  cites: {
    flat132: ['IEC 60287-1-1:2023[^]*IEC 60228', '60853|60949|3-3|Morud|Cableizer'], 'its own resistance': ['IEC 60287-1-1', 'IEC 60228'], tunnel400: ['IEC 60287', '60853|60949|3-3|Morud'], crossing: ['3-3:2007', '60853|60949'],
    array66: ['Morud[^]*Cableizer', '60853|60949'], 'an overload how long': ['IEC 60853-2', '60949'], 'a fault two designs': ['IEC 60949', '60853'],
  },
  runs: {
    flat132: { preset: 'flat132' }, trefoil132: { preset: 'trefoil132' }, bank150: { preset: 'bank150' }, trench33: { preset: 'trench33' }, ladder33: { preset: 'ladder33' }, tunnel400: { preset: 'tunnel400' },
    export220: { preset: 'export220' }, hvdc320: { preset: 'hvdc320' }, array66: { preset: 'array66' }, bundle320: { preset: 'bundle320' }, crossing: { preset: 'crossing' },
    'its own resistance': { preset: 'flat132', code: edit(d => { d.cables[0].con.r20 = 0.031; d.cables[0].tpl = null; }) },
    'loads given one too much': { preset: 'trefoil132', code: edit(d => { d.study.kind = 'cur'; d.circuits[0].load = { mode: 'cur', I: 1150, S: 0 }; d.circuits[1].load = { mode: 'pow', I: 0, S: 90 }; d.circuits[0].name = 'Upper Kiewa Valley Terminal Station to Mount Beauty, feeders'; }) },
    'one rated beside one given': { preset: 'bank150', code: edit(d => { d.circuits[1].load = { mode: 'cur', I: 400, S: 0 }; }) },
    'nothing left to carry': { preset: 'flat132', code: edit(d => { d.parts.push({ id: 'p9', type: 'heat', name: 'Steam main', x: 0, d: 1.35, dia: 200, mode: 'T', T: 180, W: 0, ins: 0, rhoIns: 25 }); }) },
    'a day by the hour and one by its factor': { preset: 'trefoil132', code: edit(d => { d.study.kind = 'day'; d.circuits[0].curve = [2, 2, 2, 2, 2, 3, 6, 9, 10, 9, 8, 7, 7, 6, 6, 6, 7, 9, 8, 6, 5, 4, 3, 2]; d.circuits[1].lf = 0.6; }) },
    'a day given past the limit': { preset: 'trench33', code: edit(d => { d.study.kind = 'day'; for (const c of d.circuits) { c.load = { mode: 'cur', I: 560, S: 0 }; c.lf = 0.7; } }) },
    'an overload how long': { preset: 'flat132', code: edit(d => { Object.assign(d.study, { kind: 'emer', find: 'time', over: 1.3, lf0: 0.8 }); }) },
    'an overload without end': { preset: 'trefoil132', code: edit(d => { Object.assign(d.study, { kind: 'emer', find: 'time', over: 1.02, lf0: 0 }); }) },
    'an overload how much': { preset: 'tunnel400', code: edit(d => { Object.assign(d.study, { kind: 'emer', find: 'cur', hours: 0.5, lf0: 0.75 }); }) },
    'a fault two designs': { preset: 'trefoil132', code: edit(d => { Object.assign(d.study, { kind: 'sc', tsc: 0.5 }); const c = JSON.parse(JSON.stringify(d.cables[0])); c.id = 'k9'; c.name = 'The older cable'; c.con.area = 500; c.con.d = 26.5; c.con.mat = 'al'; c.tpl = null; d.cables.push(c); d.circuits[1].cable = 'k9'; }) },
    'limits on the jacket and the field and one circuit off': { preset: 'trefoil132', code: edit(d => { d.cables[0].lim.s = 50; d.cables[0].lim.E = 5; d.circuits[1].on = false; d.name = ''; }) },
    'layers and wind over the ground and two crossings': { preset: 'crossing', code: edit(d => { d.scene.layers = [{ d: 0.6, rho: 1.5 }]; d.scene.surf = 'conv'; d.crossings.push({ ...d.crossings[0], id: 'x9', name: 'Heating mains', kind: 'heat', W: 40, z: 9, d: 0.5, n: 2, s: 0.4, ang: 90 }); d.circuits[0].load = { mode: 'cur', I: 900, S: 0 }; }) },
    'one pole alone': { preset: 'hvdc320', code: edit(d => { d.circuits[0].poles = 1; d.scene.water = 0; d.study.kind = 'cur'; d.circuits[0].load = { mode: 'cur', I: 1500, S: 0 }; }) },
    'wind and sun and an earth conductor': { preset: 'ladder33', code: edit(d => { d.scene.wind = 1.5; d.scene.solar = 700; d.circuits[1].bond = 'both'; d.parts.push({ id: 'p9', type: 'ecc', name: 'Earth wire', x: 0.6, d: 0, mat: 'cu', area: 120, bond: 'bonded' }); }) },
    'an overload already over the limit': { preset: 'flat132', code: edit(d => { d.circuits[0].load = { mode: 'cur', I: 1400, S: 0 }; Object.assign(d.study, { kind: 'emer', find: 'cur', hours: 2, lf0: 1 }); }) },
    'an overload beside a crossing': { preset: 'crossing', code: edit(d => { d.circuits[0].load = { mode: 'cur', I: 900, S: 0 }; Object.assign(d.study, { kind: 'emer', find: 'time', over: 1.3, lf0: 1 }); }) },
    'a day with nothing left to carry': { preset: 'flat132', code: edit(d => { d.study.kind = 'day'; d.parts.push({ id: 'p9', type: 'heat', name: 'Steam main', x: 0, d: 1.35, dia: 200, mode: 'T', T: 180, W: 0, ins: 0, rhoIns: 25 }); }) },
    'a day that never changes': { preset: 'trefoil132', code: edit(d => { d.study.kind = 'day'; d.circuits[0].lf = 1; d.circuits[1].load = { mode: 'cur', I: 600, S: 0 }; d.circuits[1].lf = 1; }) },
    'a pipe with no name through the cables': { preset: 'crossing', code: edit(d => { Object.assign(d.crossings[0], { d: 1.05, T: 250, ins: 0, name: '' }); }) },
    'a fault on one cable': { preset: 'array66', code: edit(d => { d.circuits.length = 1; d.circuits[0].load = { mode: 'cur', I: 300, S: 0 }; d.study.kind = 'sc'; }) },
  },
  take: async () => {
    const o = CDS.res.out, d = CDS.d, on = d.circuits.map((c, i) => ({ c, i, r: o.rep.circuits[i], find: o.find[i] })).filter(q => q.r && q.r.on);
    const T = i => { const l = o.rep.cables.map((k, j) => [k, j]).filter(([k]) => k.ci === i).map(([k]) => k.Tc); return Math.max(...l); };
    return { kind: o.kind, on: on.map(q => { const cab = d.cables.find(k => k.id === q.c.cable), I0 = q.r.stuck ? 0 : q.r.I, I = (o.day ? o.day.I[q.i] : q.r.I), f = o.cross ? o.cross.f[q.i] : 1; return { name: q.c.name || 'Circuit ' + (q.i + 1), find: q.find, stuck: !!q.r.stuck, I0, I, Ix: I * (f < 0.9995 ? f : 1), f, Tc: T(q.i), lim: o.rep.cables.find(k => k.ci === q.i).lim.c, std: o.std && o.std.ok ? o.std.circuits[q.i].I : null, dc: cab.sys === 'dc', U: cab.U, cores: cab.cores, poles: q.c.poles, day: o.day ? Math.max(...o.day.T.filter(z => z.ci === q.i).flatMap(z => [...z.T])) : null, M: o.day ? o.day.M[q.i] : null }; }),
      heat: o.rep.cables.filter(k => k.on).reduce((a, k) => a + k.W, 0), emer: o.emer && { find: o.emer.find, over: o.emer.over, hours: o.emer.hours }, study: d.study,
      sc: o.sc && [...new Map(o.rep.cables.map((k, i) => [d.circuits[k.ci].cable, [o.sc[i], d.cables.find(c => c.id === d.circuits[k.ci].cable)]])).values()].map(([q, c]) => ({ I: q.con.I, mat: c.con.mat, area: c.con.area, ins: c.ins.mat, T0: q.con.T0, T1: q.con.T1 })), model: ToolReport.last.model };
  },
  facts: t => {
    const F = t.on.filter(c => c.find && !c.stuck), G = t.on.filter(c => !c.find), out = [], table = k => t.model.sections.flatMap(s => s.blocks).filter(b => b.t === 'table' && b.text.startsWith(k)).flatMap(b => b.rows).map(r => r.map(v => String(v).replace(/ /g, ' '))), same = (a, b) => a === b ? /./ : 'the table to say ' + b + ', not ' + a;
    // Power from the current and the voltage; the report's own is the run's
    const MVA = c => c.dc ? c.Ix * c.U * (c.cores > 1 ? 2 : c.poles || 2) / 1000 : c.Ix * c.U * (c.cores === 2 ? 1 : Math.sqrt(3)) / 1000, rows = table(F.length || t.on.some(c => c.stuck) ? 'Ampacity' : 'Load and temperature');
    t.on.forEach((c, i) => { const r = rows[i]; out.push([5, 'the row of ' + c.name, r && r[0] === c.name ? /./ : 'a row for it'], [5, 'the power of ' + c.name, r && Math.abs(+r[r.length - 3].replace(/,/g, '') - (c.stuck ? 0 : MVA(c))) < 0.6 ? /./ : MVA(c).toFixed(1) + ', not ' + (r || [])[(r || []).length - 3]], [5, 'the hottest conductor of ' + c.name, same(r[r.length - 2], (t.kind === 'day' ? c.day : c.Tc).toFixed(1))]); });
    if (F.length === 1) out.push([1, 'the ampacity', F[0].Ix < 0.5 ? 'can carry nothing once the heat' : 'can carry ' + grp(Math.round(F[0].Ix)) + ' A']); else if (F.length) { const a = F.map(c => Math.round(c.Ix)); out.push([1, 'the lowest ampacity', grp(Math.min(...a)) + ' A'], [1, 'the highest ampacity', grp(Math.max(...a)) + ' A']); }
    if (F.length === 1 && F[0].f < 0.9995 && F[0].f > 0.0005) out.push([1, 'what the crossing takes', (100 * (1 - F[0].f)).toFixed(100 * (1 - F[0].f) < 10 ? 1 : 0) + '% off the ampacity']);
    if (F.length === 1 && F[0].std > 1.5) out.push([1, 'the ampacity by IEC 60287', grp(Math.round(F[0].std)) + ' A'], [5, 'the difference to it', (100 * Math.abs(F[0].I0 / F[0].std - 1)).toFixed(100 * Math.abs(F[0].I0 / F[0].std - 1) < 10 ? 1 : 0) + '%']);
    if (t.on.some(c => c.stuck)) out.push([1, 'that nothing can be carried', 'can carry nothing']);
    if (G.length && t.kind !== 'day') { const w = G.reduce((a, b) => b.Tc - b.lim > a.Tc - a.lim ? b : a); out.push([1, 'the hottest conductor of a given load', w.Tc.toFixed(1) + ' °C'], [1, 'how far it is from its limit', Math.abs(w.Tc - w.lim).toFixed(1) + ' °C']); }
    out.push([1, 'the heat', new RegExp('give[s]? off ' + (t.heat >= 99.5 ? grp(Math.round(t.heat)) : t.heat.toFixed(1).replace(/\.0$/, '')).replace('.', '\\.') + ' W')]);
    if (t.emer) out.push([1, 'the overload', Math.round(100 * t.emer.over) + '%'], t.emer.hours === null ? [1, 'that it has no end', 'without end'] : t.emer.find === 'time' && t.emer.hours > 1.05 && t.emer.hours < 48 ? [1, 'how long it lasts', t.emer.hours.toFixed(1).replace(/\.0$/, '') + ' hours'] : [1, 'its limit', 'emergency limit']);
    if (t.sc) for (const q of t.sc) if (q.ins === 'xlpe') out.push([5, 'the short circuit of ' + q.area + ' mm²', fault(q.mat, q.area, q.T0, q.T1, t.study.tsc).toFixed(1) + ' kA']);
    if (t.kind === 'day') for (const c of F) out.push([5, 'the rating factor of ' + c.name, same(rows[t.on.indexOf(c)][3], c.M.toFixed(3))]);
    return out;
  },
};
