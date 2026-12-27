// What _ref/report-check.mjs needs to know about the Substation Fact Sheet of the Substation Designer.
import { page, edit, NAMED, grp } from './_substation.mjs';

export default {
  ...page, ink: 10, tool: page.tool + '#substation-fact-sheet', button: 'sdbRepFacts', without: ['eq'],
  sections: ['The Substation in Brief', 'What It Will Look Like?', 'What Sets It Apart?', 'How It Works?', 'The Site and Its Surroundings', 'Disclaimer'],
  none: async () => { const M = await import('/substation-designer/builder/js/model.js'); SDB.load(M.bareDesign(), 'bare'); document.getElementById('sdbStart').hidden = true; }, why: 'The design is empty.',
  allow: /Eastern Reinforcement|Alpine Grid/,
  cites: { zone132: ['IEC 61936', 'AS 2067'], 'AS 2067 and a long name': ['AS 2067', 'IEC 61936'], 'clearances typed': 0, gis150: 0 },
  runs: {
    zone132: { preset: 'zone132' }, dist66: { preset: 'dist66' }, sec132: { preset: 'sec132' }, dbb150: { preset: 'dbb150' }, mtb220: { preset: 'mtb220' }, bh400: { preset: 'bh400' }, dbb220: { preset: 'dbb220' }, ren132: { preset: 'ren132' }, gis150: { preset: 'gis150' },
    'AS 2067 and a long name': { preset: 'mtb220', code: edit(d => { for (const y of d.yards) y.clr = { basis: 'au' }; Object.assign(d.meta, { title: 'Upper Kiewa Valley Regional Terminal Station and Switching Yard', project: 'Eastern Reinforcement', client: 'Alpine Grid', site: 'Lot 4, Falls Road, Mount Beauty', status: 'For review' }); d.site.north = 30; }) },
    'clearances typed': { preset: 'sec132', code: edit(d => { for (const y of d.yards) y.clr = { basis: 'iec', H: 4200, E: 3300, ref: 'Utility standard' }; }) },
    'every status and plant by hand': { preset: 'brown:sec132' },
    // Kinds that no template has: knee and vertical-break disconnectors, four chambers to a pole, a hybrid module
    'other switchgear': { preset: 'sec132', code: edit(d => { const E = d.yards[0].bays.flatMap(b => b.eq), of = t => E.filter(e => e.type === t); of('ds').forEach((e, i) => { e.P = { ...e.P, variant: i % 2 ? 'kn' : 'vb', state: 'open' }; }); const C = of('cb'); C.forEach((e, i) => { if (i) e.P = { ...e.P, variant: 'quad' }; else { e.type = 'hyb'; e.P = {}; } }); }) },
    'other plant': { preset: 'bare', code: edit(d => { ['statcom', 'syncon', 'pst', 'hfilter', 'reactor', 'capbank'].forEach((type, i) => d.items.push({ id: 'p' + i, type, x: 25 + 45 * (i % 3), y: 25 + 45 * Math.floor(i / 3), rot: 0, desig: 'P' + i, P: {} })); }) },
    // One busbar and four bays on open land: no transformer, no fence, no building, no road
    'by hand with no transformer': { preset: 'hand:0' }, 'by hand in its own arrangement': { preset: 'hand:7' },
    // No switchyard at all: a transformer with three windings and a mast
    'plant alone': { preset: 'bare', code: edit(d => { d.items.push({ id: 't1', type: 'tx3', x: 40, y: 40, rot: 0, desig: 'TR1', P: {} }, { id: 'm1', type: 'mast', x: 60, y: 40, rot: 0, desig: 'LM1', P: { h: 25 } }); }) },
    'a busbar alone': { preset: 'zone132', code: edit(d => { d.items = []; d.wires = []; d.yards = d.yards.slice(0, 1); d.yards[0].bays = d.yards[0].bays.slice(0, 1); d.yards[0].bays[0].kind = 'spare'; d.yards[0].bays[0].eq = []; }) }
  },
  take: () => {
    const d = SDB.d, bays = d.yards.flatMap(y => y.bays.concat(y.free || [])), P = SDB.d.site.land, tx = d.items.filter(i => /^tx3?$/.test(i.type));
    let a = d.site.W * d.site.D; if (Array.isArray(P) && P.length > 2) a = Math.abs(P.reduce((s, p, i) => { const q = P[(i + 1) % P.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
    return { area: a, kv: Math.max(0, ...d.yards.map(y => +y.kv)), lines: bays.filter(b => b.kind === 'line').length, indoor: SDB.S.yards.some(y => y.indoor), tx: tx.length, mva: tx.map(t => ({ mva: +(t.P || {}).mva, st: t.st })), cb: bays.filter(b => b.kind !== 'spare').flatMap(b => b.eq).filter(e => e.type === 'cb').length, dia: d.yards.some(y => /^(bh|dbrk|ring)$/.test(y.scheme)), brown: d.yards.some(y => y.bays.some(b => b.st)), fence: d.items.filter(i => i.type === 'fence').length,
      ds: [...new Set(Object.values(SDB.S.els).filter(R => R.el.type === 'ds' && R.yard && !SDB.S.yards.find(y => y.id === R.yard.id).indoor && R.el.st !== 'rm').map(R => R.P.variant))] };
  },
  facts: t => [
    [1, 'the site’s area', 'Site area ' + grp(Math.round(t.area)) + ' m²'],
    t.kv && [1, 'the highest voltage', 'Highest voltage ' + t.kv + ' kV'],
    t.tx && t.mva.every(q => q.mva && !q.st) && [1, 'the transformers’ capacity', 'Transformer capacity ' + grp(t.mva.reduce((a, q) => a + q.mva, 0)) + ' MVA'],
    t.lines && !t.dia && !t.brown && !t.indoor && [1, 'its overhead lines', new RegExp('Lines and cables \\d+ ' + t.lines + ' overhead')],
    // The type of its disconnectors, whatever else is told of it
    t.ds.length && [3, 'the type of its disconnectors', new RegExp('(' + t.ds.map(v => ({ cb: 'Centre-break', db: 'Double-break', vb: 'Vertical-break', pg: 'Pantograph', kn: 'Knee-type' })[v]).join('|') + ') disconnector')],
    !t.fence && [5, 'no fence', /^(?!.*fence .* encloses)/],
  ].filter(Boolean),
};
