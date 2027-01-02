// What _ref/report-check.mjs needs to know about the Cable Study Report of the Cable Designer & Simulator.
import { grp } from './_lib.mjs';

// A change made to the design on screen, then a run of it: fn(d) in the page
const edit = (fn, arg) => new Function('return (async () => { const d = JSON.parse(JSON.stringify(CDS.d)); await (' + fn + ')(d, ' + JSON.stringify(arg === undefined ? null : arg) + '); CDS.load(d, "edited"); document.getElementById("cdsStart").hidden = true; CDS.simulate(); await new Promise((ok, no) => { const at = setInterval(() => { if (CDS.fresh() && !CDS.run) { clearInterval(at); ok(); } else if (CDS.failed) { clearInterval(at); no(new Error(CDS.failed)); } }, 100); }); })()');

// Several cable designs and systems in one layout. rows: [template, name of the circuit, its options, changes to the cable]; keep: beside what the start holds
const system = (start, rows, { study = {}, scene = {}, keep = false } = {}) => ({ preset: start, code: edit(async (d, [rows, study, scene, keep]) => {
  const { template } = await import('/cable-designer-simulator/builder/js/templates.js'); if (!keep) d.cables.length = d.circuits.length = d.parts.length = 0;
  rows.forEach(([tpl, name, at, cable], i) => { d.cables.push(Object.assign(template(tpl), { id: 'm' + i }, cable)); d.circuits.push({ id: 's' + i, name, cable: 'm' + i, on: true, bond: 'single', form: 'flat', s: 250, x: 0, d: 1, load: { mode: 'amp', I: 0, S: 0 }, ...at }); });
  Object.assign(d.study, study); Object.assign(d.scene, scene);
}, [rows, study, scene, keep]) });
const cur = I => ({ load: { mode: 'cur', I, S: 0 } }), pow = S => ({ load: { mode: 'pow', I: 0, S } });
// A street of eight systems from 1 to 525 kV, with what each is given on top
const street = (more = [], study) => system('flat132', [
  ['hv400-2500cu', '400 kV Line A', { x: -7, d: 1.5, s: 500, bond: 'cross', minor: [500, 520, 480] }], ['hv220-1600cu', '220 kV Line B', { x: -4, d: 1.3, form: 'tre' }], ['hv132-1200al', '132 kV Line C', { x: -2.2, d: 1.1, form: 'touch', bond: 'both' }], ['dc525-2500cu', 'HVDC Link 1', { d: 1.4, s: 600, poles: 2 }],
  ['mv33-3x300cu', '33 kV Feeder 1', { x: 1.6, d: 0.9, bond: 'both' }], ['mv20-3x240al', '20 kV Feeder 2', { x: 2.2, d: 0.9, bond: 'both' }], ['mv10-pilc', '10 kV Feeder 3', { x: 2.7, d: 0.8, bond: 'both' }], ['lv4-240al', 'LV Supply', { x: 3.2, d: 0.6 }],
].map(([a, b, c], i) => [a, b, { ...c, ...more[i] }]), { study });
// A design of the Optimised cable's own tests, and two such cables in the ducts of the 150 kV bank
const chosen = (name, fn = '() => {}') => ({ preset: 'flat132', code: edit('async (d, name) => { const z = (await (await fetch("/cable-designer-simulator/_audit/optimised/designs/" + name + ".json")).json()).design; for (const k in d) delete d[k]; Object.assign(d, z); (' + fn + ')(d); }', name) });
const EVERY = ['lv4-95cu', 'lv4-240al', 'mv10-pilc', 'mv11-240al', 'mv20-3x240al', 'mv33-240al', 'mv33-630cu', 'mv33-3x300cu', 'hv66-630al', 'hv132-630cu', 'hv132-1200al', 'hv132-oil', 'hv150-1000cu', 'hv220-1600cu', 'hv400-2500cu', 'sub66-3x500al', 'sub220-3x1000cu', 'dc320-2000cu', 'dc525-2500cu'];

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
    array66: ['Morud[^]*Cableizer', '60853|60949'], ladder33: ['IEC 60287', '60364'], 'chosen and built to fit': ['IEC 60287-1-1', '60502'], 'chosen for its diameter at 33 kV': ['IEC 60502-2:2014'], 'chosen from a list': ['IEC 60287-1-1', '60502'], 'on a solid tray of steel': ['IEC 60364-5-52:2009'], 'supports compared': ['IEC 60364-5-52:2009'], 'an overload how long': ['IEC 60853-2', '60949'], 'a fault two designs': ['IEC 60949', '60853'],
  },
  runs: {
    flat132: { preset: 'flat132' }, trefoil132: { preset: 'trefoil132' }, bank150: { preset: 'bank150' }, trench33: { preset: 'trench33' }, ladder33: { preset: 'ladder33' }, tunnel400: { preset: 'tunnel400' },
    export220: { preset: 'export220' }, hvdc320: { preset: 'hvdc320' }, array66: { preset: 'array66' }, bundle320: { preset: 'bundle320' }, crossing: { preset: 'crossing' },
    'its own resistance': { preset: 'flat132', code: edit(d => { d.cables[0].con.r20 = 0.031; d.cables[0].tpl = null; }) },
    'loads given one too much': { preset: 'trefoil132', code: edit(d => { d.study.kind = 'cur'; d.circuits[0].load = { mode: 'cur', I: 1150, S: 0 }; d.circuits[1].load = { mode: 'pow', I: 0, S: 90 }; d.circuits[0].name = 'Upper Kiewa Valley Terminal Station to Mount Beauty, feeders'; }) },
    'a tall trench of thermal sand': { preset: 'trefoil132', code: edit(d => { d.circuits.length = 1; d.circuits[0].x = 0; d.circuits[0].d = 1.2; d.parts = [{ id: 'f9', type: 'fill', name: 'Thermal sand', x: 0, d: 0.75, w: 0.4, h: 1.3, rho: 0.6 }]; }) },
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
    'two crossings far apart': { preset: 'crossing', code: edit(d => { d.crossings.push({ ...d.crossings[0], id: 'x9', name: 'Return main', T: 95, z: 300, ang: 90 }); }) },
    'one pole alone': { preset: 'hvdc320', code: edit(d => { d.circuits[0].poles = 1; d.scene.water = 0; d.study.kind = 'cur'; d.circuits[0].load = { mode: 'cur', I: 1500, S: 0 }; }) },
    'wind and sun and an earth conductor': { preset: 'ladder33', code: edit(d => { d.scene.wind = 1.5; d.scene.solar = 700; d.circuits[1].bond = 'both'; d.parts.push({ id: 'p9', type: 'ecc', name: 'Earth wire', x: 0.6, d: 0, mat: 'cu', area: 120, bond: 'bonded' }); }) },
    'an overload already over the limit': { preset: 'flat132', code: edit(d => { d.circuits[0].load = { mode: 'cur', I: 1400, S: 0 }; Object.assign(d.study, { kind: 'emer', find: 'cur', hours: 2, lf0: 1 }); }) },
    'an overload beside a crossing': { preset: 'crossing', code: edit(d => { d.circuits[0].load = { mode: 'cur', I: 900, S: 0 }; Object.assign(d.study, { kind: 'emer', find: 'time', over: 1.3, lf0: 1 }); }) },
    'a day with nothing left to carry': { preset: 'flat132', code: edit(d => { d.study.kind = 'day'; d.parts.push({ id: 'p9', type: 'heat', name: 'Steam main', x: 0, d: 1.35, dia: 200, mode: 'T', T: 180, W: 0, ins: 0, rhoIns: 25 }); }) },
    'a day that never changes': { preset: 'trefoil132', code: edit(d => { d.study.kind = 'day'; d.circuits[0].lf = 1; d.circuits[1].load = { mode: 'cur', I: 600, S: 0 }; d.circuits[1].lf = 1; }) },
    'a pipe with no name through the cables': { preset: 'crossing', code: edit(d => { Object.assign(d.crossings[0], { d: 1.05, T: 250, ins: 0, name: '' }); }) },
    'a fault on one cable': { preset: 'array66', code: edit(d => { d.circuits.length = 1; d.circuits[0].load = { mode: 'cur', I: 300, S: 0 }; d.study.kind = 'sc'; }) },
    // Several cable designs and systems at once
    'a street of eight systems': street(),
    'a street with most loads given': street([pow(900), cur(900), cur(1500), pow(1500), cur(300), { on: false }, {}, cur(150)]),
    'a street through a day': street([{ lf: 0.7 }, { lf: 0.8 }, { lf: 1 }, { lf: 0.9 }, { curve: [4, 4, 4, 4, 4, 5, 6, 8, 9, 9, 8, 8, 8, 8, 8, 8, 9, 10, 10, 10, 9, 8, 6, 5] }, { lf: 0.7 }, { lf: 0.8 }, { lf: 0.5, ...cur(200) }], { kind: 'day' }),
    'a street overloaded': street([{}, {}, cur(800)], { kind: 'emer', find: 'cur', hours: 6 }),
    'a fault in a street': street([], { kind: 'sc' }),
    'cables on ladders and in free air': system('ladder33', [['hv132-630cu', '132 kV riser', { x: -1.5, d: -1.5, s: 200 }], ['mv33-3x300cu', '33 kV three-core', { x: 0.8, d: -1.5, bond: 'both' }], ['lv4-95cu', 'LV board', { x: 1.2, d: -1.5 }], ['dc320-2000cu', 'DC link', { x: 2.2, d: -1.5, s: 400 }], ['mv11-240al', '11 kV Aux', { d: -0.8, form: 'touch', ...cur(250) }]]),
    'on a solid tray of steel': { preset: 'ladder33', code: edit(d => { d.scene.mount = 'tray'; d.scene.sup.mat = 'steel'; }) },
    'on a ladder of aluminium at given loads': { preset: 'ladder33', code: edit(d => { d.scene.sup.mat = 'al'; d.study.kind = 'cur'; d.circuits.forEach(c => { c.load = { mode: 'cur', I: 900, S: 0 }; }); }) },
    'hung from a pole of steel': { preset: 'ladder33', code: edit(d => { d.scene.mount = 'pole'; d.scene.sup.mat = 'steel'; d.circuits.forEach(c => { c.d = -7; }); }) },
    'supports compared': { preset: 'ladder33', code: edit(d => { d.study.kind = 'sup'; }) },
    'supports compared under one flat circuit at its load': { preset: 'flat132', code: edit(d => { d.scene.type = 'air'; d.scene.mount = 'bracket'; d.scene.sup.mat = 'steel'; d.circuits[0].d = -1.5; d.study.kind = 'sup'; d.circuits[0].load = { mode: 'cur', I: 1200, S: 0 }; }) },
    'supports compared under a DC pair': system('ladder33', [['dc320-2000cu', 'DC link', { d: -1.5, s: 400 }]], { study: { kind: 'sup' } }),
    'a seabed with four systems': system('export220', [['sub66-3x500al', 'Array string 7', { x: 4, d: 0, bond: 'both' }], ['dc320-2000cu', 'Interconnector', { x: 9, d: 1, s: 1500 }], ['dc525-2500cu', 'Link in the water', { x: -6, d: -0.07, form: 'touch' }]], { scene: { water: 0.1 }, keep: true }),
    'cables in parallel and one pole': system('flat132', [['hv132-630cu', 'Double 132', { x: -2.5, np: 2, s: 200, share: 'imp', bond: 'both' }], ['dc525-2500cu', 'Mono pole', { poles: 1, s: 500 }], ['mv33-3x300cu', 'Twin three-core', { x: 1.5, np: 2, s: 300, bond: 'both' }], ['mv33-630cu', 'Triple 33', { x: 4, np: 3, form: 'tre', s: 400, bond: 'both' }]]),
    'designs and circuits of one name or none': system('flat132', [['hv132-630cu', 'Feeder', { x: -1, form: 'tre', bond: 'both' }], ['hv132-1200al', 'Feeder', { form: 'tre', bond: 'both' }, { name: '132 kV XLPE 630 mm² Cu' }], ['mv33-630cu', ' ', { x: 1, form: 'tre' }, { name: '   ' }]]),
    'long names': system('flat132', [['hv132-630cu', 'Substation North incoming transformer circuit number one, eastern side of the ro', { x: -1, form: 'tre' }, { name: 'Manufacturer reference 2XS(FL)2Y-1x630-RMS/95-76/132(145)kV with fibre in the screen' }], ['mv33-3x300cu', 'IncomerNumber2OfTheNorthernSubstation', { x: 0.5, bond: 'both' }, { name: 'NA2XSEYRGY_3x300RM/25_19-33kV_batch-2026-04-ABCDEFGHIJKLMNOPQRSTUVW' }]]),
    // A cable that is chosen: from a list, built to fit, for two circuits at once, by another goal, and two of them in one design
    'chosen from a list': chosen('list'), 'chosen and built to fit': chosen('custom'), 'chosen for two circuits': chosen('two-loads'),
    'chosen from a list with prices and every limit': chosen('list', d => { const o = d.cables[0].opt; o.list.rows.forEach((r, i) => { r.price = 90 + 7 * i; }); o.list.currency = 'AUD'; d.circuits[0].load.I = 700; o.limits = { current: 85, conductor: [30, 1], screen: [15, 0.5], stress: [9, 5], daily: true, emergency: [1.1, 1], drop: [4, 2, 0.9], sheath: [120, 0.4], field: 60, diameter: 120 }; }),
    'chosen for its lifetime cost': chosen('custom', d => { const o = d.cables[0].opt; o.goal = 'life'; o.life = { price: 0.08, years: 1, rate: 0.04, llf: 0.4 }; d.circuits[0].bond = 'both'; o.limits.sheath = [65, 0.5]; }),
    'chosen for its diameter at 33 kV': chosen('custom', d => { const o = d.cables[0].opt; o.goal = 'diameter'; o.limits = { current: true }; d.cables[0].U = 33; d.circuits[0].load.I = 400; }),
    'chosen where only one could be': { preset: 'trench33', code: edit(d => { const c = d.cables[0]; c.opt = { try: { from: c.tpl, metal: ['cu'], size: [300, 300] } }; d.circuits.forEach(q => { q.load = { mode: 'cur', I: 300, S: 0 }; }); }) },
    'two chosen in one bank': { preset: 'bank150', code: edit(d => { const c = d.cables[0]; ['Feeder cable', 'Spare cable'].forEach((name, i) => { d.cables.push({ ...JSON.parse(JSON.stringify(c)), id: 'z' + i, name, tpl: null, opt: i ? { goal: 'losses' } : {} }); d.circuits[i].cable = 'z' + i; d.circuits[i].load = { mode: 'cur', I: i ? 400 : 800, S: 0 }; }); }) },
    'every design at once': system('flat132', EVERY.map((k, i) => [k, 'System ' + (i + 1), { x: +(1.9 * i - 16.1).toFixed(2), d: 1.2, form: 'tre', bond: 'both', ...cur(/^(lv|sub|mv10)|-3x/.test(k) ? 150 : 400) }])),
  },
  take: async () => {
    const o = CDS.res.out, d = CDS.d, on = d.circuits.map((c, i) => ({ c, i, r: o.rep.circuits[i], find: o.find[i] })).filter(q => q.r && q.r.on);
    const T = i => { const l = o.rep.cables.map((k, j) => [k, j]).filter(([k]) => k.ci === i).map(([k]) => k.Tc); return Math.max(...l); };
    const seen = {}, own = n => (seen[n] = (seen[n] || 0) + 1) > 1 ? n + ' (' + seen[n] + ')' : n;
    const picks = (o.opt || []).map(p => ({ n: p.n, name: p.pick.name, need: Math.max(...p.loads.map(l => l.I)), bad: p.rows.filter(r => !['pick', 'more'].includes(r.state)).length, at: p.rows.findIndex(r => r.i === p.pick.i), De: p.pick.De, I: p.pick.I }));
    return { picks, kind: o.kind, designs: new Set(o.rep.cables.map(k => d.circuits[k.ci].cable)).size, on: on.map(q => { const cab = d.cables.find(k => k.id === q.c.cable), I0 = q.r.stuck ? 0 : q.r.I, I = (o.day ? o.day.I[q.i] : q.r.I), f = o.cross ? o.cross.f[q.i] : 1; return { name: own(q.c.name.trim().replace(/[^\s/-]{29,}/g, w => w.slice(0, 27) + '…') || 'Circuit ' + (q.i + 1)), find: q.find, stuck: !!q.r.stuck, I0, I, Ix: I * (f < 0.9995 ? f : 1), f, Tc: T(q.i), lim: o.rep.cables.find(k => k.ci === q.i).lim.c, std: o.std && o.std.ok ? o.std.circuits[q.i].I : null, dc: cab.sys === 'dc', U: cab.U, cores: cab.cores, poles: q.c.poles, day: o.day ? Math.max(...o.day.T.filter(z => z.ci === q.i).flatMap(z => [...z.T])) : null, M: o.day ? o.day.M[q.i] : null }; }),
      heat: o.rep.cables.filter(k => k.on).reduce((a, k) => a + k.W, 0), emer: o.emer && { find: o.emer.find, over: o.emer.over, hours: o.emer.hours }, study: d.study,
      sc: o.sc && [...new Map(o.rep.cables.map((k, i) => [d.circuits[k.ci].cable, [o.sc[i], d.cables.find(c => c.id === d.circuits[k.ci].cable)]])).values()].map(([q, c]) => ({ I: q.con.I, mat: c.con.mat, area: c.con.area, ins: c.ins.mat, T0: q.con.T0, T1: q.con.T1 })), hot: o.cross && (q => q.z[q.T.indexOf(Math.max(...q.T))])(o.cross.cables.reduce((a, b) => b.peak > a.peak ? b : a)), model: ToolReport.last.model };
  },
  facts: t => {
    const F = t.on.filter(c => c.find && !c.stuck), G = t.on.filter(c => !c.find), out = [], table = k => t.model.sections.flatMap(s => s.blocks).filter(b => b.t === 'table' && b.text.startsWith(k)).flatMap(b => b.rows).map(r => r.map(v => String(v).replace(/\s/g, ' '))), same = (a, b) => a === b ? /./ : 'the table to say ' + b + ', not ' + a;
    // Power from the current and the voltage; the report's own is the run's
    const MVA = c => c.dc ? c.Ix * c.U * (c.cores > 1 ? 2 : c.poles || 2) / 1000 : c.Ix * c.U * (c.cores === 2 ? 1 : Math.sqrt(3)) / 1000, rows = table(F.length || t.on.some(c => c.stuck) ? 'Ampacity' : 'Load and temperature'), back = t.on.length > 4 && t.kind !== 'day' ? 1 : 0; // (more than four circuits have their coolest conductor in the table too)
    t.on.forEach((c, i) => { const r = rows[i]; out.push([5, 'the row of ' + c.name, r && r[0] === c.name ? /./ : 'a row for it'], [5, 'the power of ' + c.name, r && Math.abs(+r[r.length - 3 - back].replace(/,/g, '') - (c.stuck ? 0 : MVA(c))) < 0.6 ? /./ : MVA(c).toFixed(1) + ', not ' + (r || [])[(r || []).length - 3 - back]], [5, 'the hottest conductor of ' + c.name, same(r[r.length - 2 - back], (t.kind === 'day' ? c.day : c.Tc).toFixed(1))]); });
    if (t.designs > 1) { const n = new Set(table('Cable designs').map(q => q[1])).size, m = table('Data of the').length; out.push([4, 'a name of its own for each of the ' + t.designs + ' designs', n === t.designs && m === n ? /./ : 'the ' + t.designs + ' designs, not ' + n + ' and the data of ' + m]); }
    if (F.length === 1) out.push([1, 'the ampacity', F[0].Ix < 0.5 ? 'can carry nothing once the heat' : 'can carry ' + grp(Math.round(F[0].Ix)) + ' A']); else if (F.length) { const a = F.map(c => Math.round(c.Ix)); out.push([1, 'the lowest ampacity', grp(Math.min(...a)) + ' A'], [1, 'the highest ampacity', grp(Math.max(...a)) + ' A']); }
    if (F.length === 1 && F[0].f < 0.9995 && F[0].f > 0.0005) out.push([1, 'what the crossing takes', (100 * (1 - F[0].f)).toFixed(100 * (1 - F[0].f) < 10 ? 1 : 0) + '% off the ampacity']);
    if (F.length === 1 && F[0].std > 1.5) out.push([1, 'the ampacity by IEC 60287', grp(Math.round(F[0].std)) + ' A'], [5, 'the difference to it', (100 * Math.abs(F[0].I0 / F[0].std - 1)).toFixed(100 * Math.abs(F[0].I0 / F[0].std - 1) < 10 ? 1 : 0) + '%']);
    if (t.on.some(c => c.stuck)) out.push([1, 'that nothing can be carried', 'can carry nothing']);
    if (G.length && t.kind !== 'day') { const w = G.reduce((a, b) => b.Tc - b.lim > a.Tc - a.lim ? b : a); out.push([1, 'the hottest conductor of a given load', w.Tc.toFixed(1) + ' °C'], [1, 'how far it is from its limit', Math.abs(w.Tc - w.lim).toFixed(1) + ' °C']); }
    out.push([1, 'the heat', new RegExp('give[s]? off ' + (t.heat >= 99.5 ? grp(Math.round(t.heat)) : t.heat.toFixed(1).replace(/\.0$/, '')).replace('.', '\\.') + ' W')]);
    if (t.emer) out.push([1, 'the overload', Math.round(100 * t.emer.over) + '%'], t.emer.hours === null ? [1, 'that it has no end', 'without end'] : t.emer.find === 'time' && t.emer.hours > 1.05 && t.emer.hours < 48 ? [1, 'how long it lasts', t.emer.hours.toFixed(1).replace(/\.0$/, '') + ' hours'] : [1, 'its limit', 'emergency limit']);
    if (t.sc) for (const q of t.sc) if (q.ins === 'xlpe') { const kA = fault(q.mat, q.area, q.T0, q.T1, t.study.tsc).toFixed(1), what = 'the short circuit of ' + q.area + ' mm²'; out.push([5, what, t.sc.length < 5 ? kA + ' kA' : table('Short-circuit').some(r => r[r.length - 1] === kA) ? /./ : 'a row with ' + kA]); }
    if (t.kind === 'day') for (const c of F) out.push([5, 'the rating factor of ' + c.name, same(rows[t.on.indexOf(c)][3], c.M.toFixed(3))]);
    // A cable that was chosen: every one compared is there or counted, each that was left out says why, and the one under the pick is no cheaper that holds
    const ranks = t.model.sections.flatMap(s => s.blocks).filter(b => b.t === 'table' && b.text.startsWith('Cables compared'));
    t.picks.forEach((p, i) => { const r = (ranks[i] || { rows: [] }).rows.map(q => q.map(v => String(v).replace(/\s/g, ' '))), k = r.find(q => q[6] === 'The pick'); out.push([5, 'the cables compared for pick ' + (i + 1), r.length === Math.min(40, p.n) ? /./ : Math.min(40, p.n) + ' rows, not ' + r.length], [5, 'the pick of ' + p.n, k && k[1].includes(p.name) && +k[0] === p.at + 1 && k[2] === p.De.toFixed(1) && p.I.some(v => grp(Math.round(v)) === k[5]) ? /./ : 'a row for ' + p.name + ', not ' + k], [5, 'a reason for each that was left out', r.every(q => q[6]) ? /./ : 'no empty outcome'], [1, 'the pick in the summary', p.name]); });
    if (!t.picks.length) out.push([5, 'nothing of a choice', ranks.length || t.model.sections.flatMap(s => s.blocks).some(b => /chosen|Choice of/.test(b.text || '')) ? 'no word of a cable chosen' : /./]);
    // The crossing stands on its graph: a line at each figure of the scale through both, and the hottest place among them
    if (t.hot !== null && t.hot !== undefined) {
      const svg = (t.model.sections.flatMap(s => s.blocks).find(b => b.t === 'fig' && /^The route, and/.test(b.text)) || { pic: {} }).pic.svg || '', cut = svg.indexOf('<g transform="translate(0 '), up = svg.slice(0, cut), low = svg.slice(cut);
      const a = [...low.matchAll(/<text x="([\d.]+)"[^>]*text-anchor="middle"[^>]*>(−?[\d.,]+)<\/text>/g)].map(m => [parseFloat(m[2].replace('−', '-').replace(/,/g, '')), +m[1]]), lines = [...up.matchAll(/<path d="([^"]+)"[^>]*stroke-opacity="0?\.14"/g)].flatMap(m => [...m[1].matchAll(/M([\d.]+) [\d.]+L([\d.]+) /g)].map(z => [+z[1], +z[2]])), k = a.length > 1 ? (a[1][1] - a[0][1]) / (a[1][0] - a[0][0]) : 0, x = k ? a[0][1] + (t.hot - a[0][0]) * k : -1;
      const dots = s => [...s.matchAll(/<circle[^>]*?cx="([\d.]+)"[^>]*r="3\.6" fill="([^"]+)"/g)].map(m => [m[2], +m[1]]).sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] - b[1]), A = dots(up), B = dots(low);
      out.push([5, 'the route and its graph, metre under metre', a.length > 2 && lines.length === a.length && lines.every(([p, q], i) => Math.abs(p - q) < 0.06 && Math.abs(p - a[i][1]) < 0.06) ? /./ : 'the same columns, not ' + JSON.stringify([a, lines])], [5, 'the same dots on the cables and on their lines', A.length && A.length === B.length && A.every((q, i) => q[0] === B[i][0] && Math.abs(q[1] - B[i][1]) < 0.11) ? /./ : 'the same dots, not ' + A + ' and ' + B], [5, 'the crossing where it is hottest', x > 50 && x < 650 && k > 12 ? /./ : 'it drawn, at ' + t.hot.toFixed(1) + ' m, large enough to see']);
    }
    return out;
  },
};
