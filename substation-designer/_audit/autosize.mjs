/* node substation-designer/_audit/autosize.mjs [--part=0/4] [--random=seconds[,seed]]   (no browser)
   Land sized to the design (the Quick Builder's own choice) has room for any design, so every form
   the dialog can make must build on it with no error found. The forms below each failed once, on what
   their first word says. --random goes on with forms drawn at random from every choice of the dialog,
   and prints any that fails as a row to add here. */
import { generate, lastFit, lastTrial, spreadCircuits, QB_DEFAULTS } from '../builder/js/generator.js';
import { normalise } from '../builder/js/model.js';
import { layout } from '../builder/js/layout.js';
import { runChecks } from '../builder/js/checks.js';

const arg = k => (process.argv.find(a => a.startsWith('--' + k + '=')) || '').split('=')[1];
const [part, parts] = (arg('part') || '0/1').split('/').map(Number), [secs, seed] = (arg('random') || '0').split(',').map(Number);
// 'n lsc': an overhead line at the higher voltage to the north, a cable at the lower to the south
const circuits = s => spreadCircuits(s.split(' ').map(w => ({ v: w[0] === 'l' ? 'lv' : 'hv', side: w.replace('l', '')[0], type: w.endsWith('c') ? 'cable' : 'ohl' })));

const CASES = [
  ['live parts over the road', 'sc s ls lwc lnc', { kv: 275, scheme: 'mtb', busType: 'tubular', dsType: 'db', cbType: 'cbdt', txs: 4, spares: 2, mva: 160, lv: 20, lvMode: 'indoor', lvGear: 'mc', hvConn: 'cable', lvConn: 'bush' }],
  ['phase to phase', 's s s s s n', { kv: 275, scheme: 'dbb', dsType: 'pg', cbType: 'cbdt', txs: 4, spares: 0, mva: 300, lv: 22, lvMode: 'indoor', lvGear: 'mc', roads: false }],
  ['live parts over the road', 'ec ls', { kv: 220, scheme: 'dbrk', dsType: 'vb', spares: 2, mva: 30, lv: 150, lvMode: 'indoor', lvGear: 'gis', hvConn: 'cable', lvConn: 'bush' }],
  ['a lead to steel', 'n n n e nc lec le lnc le', { kv: 500, busType: 'tubular', dsType: 'pg', cbType: 'cbdt', txs: 3, spares: 0, lv: 20, lvMode: 'none', lvGear: 'mc', lvConn: 'bush', building: false }],
  ['a mast on a bend, live parts over the road', 'w wc e w n w', { kv: 110, scheme: 'dbb', dsType: 'vb', cbType: 'cbdt', spares: 2, mva: 30, lvGear: 'mc', lvConn: 'bush', masts: true }],
  ['a lead to steel', 'ec nc n nc lwc', { kv: 500, scheme: 'mtb', busType: 'tubular', dsType: 'pg', cbType: 'cbdt', txs: 3, spares: 0, mva: 300, lv: 110, lvGear: 'gis', lvConn: 'bush', trenches: false }],
  ['a mast on a bend', 's s s s s w le lnc lw', { kv: 275, dsType: 'vb', txs: 3, mva: 100, lv: 132, lvGear: 'gis', hvConn: 'cable', lvConn: 'bush', building: false, masts: true }],
  ['live parts over the road, phase to phase', 'n n n le', { kv: 500, scheme: 'dbb', dsType: 'db', cbType: 'cbdt', spares: 0, mva: 100, lv: 220, lvMode: 'indoor', lvConn: 'bush', masts: true }],
  ['a lead to steel', 'e lec ln lnc', { kv: 400, scheme: 'dbb', busType: 'tubular', txs: 3, lv: 220, lvConn: 'cable', roads: false, trenches: false }],
  ['live parts over the road, phase to phase', 'n s s s sc s ln le lnc lw', { kv: 500, dsType: 'db', txs: 3, spares: 0, mva: 160, lv: 150, lvMode: 'indoor', lvGear: 'gis', lvConn: 'bush' }],
  ['footings', 'w w e n wc w', { kv: 110, scheme: 'bh', dsType: 'vb', cbType: 'cbdt', spares: 2, mva: 500, lv: 66, lvMode: 'indoor', lvGear: 'gis', hvConn: 'cable', roads: false }],
  ['a lead to steel', 's ln le lnc le', { kv: 275, scheme: 'sbbs', busType: 'tubular', dsType: 'pg', cbType: 'cbdt', spares: 0, mva: 100, lv: 220, lvGear: 'gis', hvConn: 'cable', lvConn: 'cable', masts: true, roads: false, trenches: false }],
  ['footings', 'wc w lsc lnc ls lwc', { kv: 110, scheme: 'bh', dsType: 'pg', txs: 0, spares: 0, mva: 500, lvMode: 'none', lvGear: 'mc', hvConn: 'cable', building: false, trenches: false }],
  ['a lead to steel', 'n w n n n n', { kv: 400, scheme: 'dbb', busType: 'tubular', dsType: 'pg', spares: 0, lv: 20, lvMode: 'none', lvConn: 'cable', roads: false }],
  ['a mast on a bend', 's w ln lnc lec', { kv: 66, scheme: 'bh', busType: 'tubular', dsType: 'pg', txs: 1, spares: 0, mva: 100, lvGear: 'gis', hvConn: 'cable', lvConn: 'bush', masts: true }],
  ['phase to phase', 'e w ln lw ln', { kv: 500, scheme: 'sbbs', dsType: 'pg', cbType: 'cbdt', txs: 3, spares: 0, mva: 500, lv: 20, lvMode: 'none', lvConn: 'cable' }],
  ['phase to phase', 'w n wc w w nc', { kv: 500, dsType: 'pg', cbType: 'cbdt', txs: 4, spares: 0, mva: 500, lv: 20, lvMode: 'none', hvConn: 'cable', lvConn: 'cable', masts: true, trenches: false }],
  ['a lead to steel', 'n n n n n n lwc ln lnc lnc', { kv: 500, scheme: 'mtb', busType: 'tubular', dsType: 'kn', txs: 4, spares: 0, lv: 110, lvMode: 'none', hvConn: 'cable', lvConn: 'bush', masts: true }],
  ['footings', 'e s e nc e lnc ls lnc', { kv: 110, scheme: 'bh', dsType: 'pg', cbType: 'cbdt', spares: 0, mva: 500, lv: 66, lvMode: 'indoor', lvConn: 'bush', masts: true }],
  ['footings', 's e lnc lw lec lec', { kv: 275, scheme: 'ring', busType: 'tubular', dsType: 'pg', cbType: 'cbdt', spares: 0, mva: 100, lv: 110, lvGear: 'gis', lvConn: 'bush' }],
  ['transformers', 'e', { kv: 220, scheme: 'ring', busType: 'tubular', txs: 3, spares: 0, mva: 100, lv: 66, lvMode: 'indoor', lvGear: 'gis', hvConn: 'cable', lvConn: 'bush', masts: true }],
  ['a duct of no length', 'e s ec ec e sc e ls ln lec lw', { kv: 500, scheme: 'sbbs', dsType: 'pg', txs: 5, spares: 2, mva: 300, lv: 150, lvMode: 'none', lvConn: 'bush', masts: true }],
  ['a mast on plant', 'w wc w w s w e w w lsc lec lw lw', { kv: 500, dsType: 'db', txs: 0, spares: 0, mva: 30, lv: 11, lvMode: 'indoor', hvConn: 'cable', lvConn: 'bush', masts: true, trenches: false }],
  ['a mast on plant', 'sc s s lec', { kv: 220, busType: 'tubular', dsType: 'pg', txs: 4, spares: 0, mva: 30, lv: 22, lvMode: 'none', lvGear: 'mc', hvConn: 'cable', lvConn: 'bush', building: false, masts: true }],
  ['a mast on plant', 'wc w w w lwc ls lsc', { kv: 330, scheme: 'dbrk', dsType: 'kn', txs: 3, mva: 100, lvMode: 'indoor', lvGear: 'gis', hvConn: 'cable', lvConn: 'bush', masts: true, trenches: false }],
  ['phase to phase', 'wc n w w w wc w s wc', { kv: 500, scheme: 'dbb', dsType: 'pg', txs: 3, spares: 2, mva: 500, lv: 132, lvMode: 'indoor', hvConn: 'cable', masts: true, roads: false, trenches: false }],
  ['no resistor', 'n s s sc s s', { kv: 66, scheme: 'bh', dsType: 'vb', txs: 6, spares: 0, lvGear: 'mc', lvConn: 'bush', building: false }],
  ['footings', 's nc n n n n lnc ls', { kv: 110, scheme: 'dbrk', dsType: 'vb', txs: 3, spares: 0, lv: 11, lvMode: 'none', lvGear: 'mc', hvConn: 'cable' }],
  ['footings', 'wc w wc ls le lnc', { kv: 110, scheme: 'dbrk', dsType: 'db', cbType: 'cbdt', txs: 1, mva: 500, lv: 22, lvMode: 'indoor', lvConn: 'cable' }],
];
// Three 500/132 kV transformers with open lower voltage bushings feeding a switchboard, on every switchgear
for (const busType of ['strung', 'tubular']) for (const dsType of ['cb', 'db', 'vb', 'pg', 'kn']) for (const cbType of ['cb', 'cbdt'])
  CASES.push(['live parts over the road', 'n n n ls s w e', { kv: 500, lv: 132, txs: 3, spares: 0, lvMode: 'indoor', lvConn: 'bush', busType, dsType, cbType }]);

let n = 0, bad = 0;
function check(why, on, o) {
  let said = '';
  try {
    const d = generate({ ...QB_DEFAULTS, ...o, circuits: circuits(on) });
    if (!d && !lastTrial && why === 'random') return;   // (a form the builder says it cannot make: a ring of seven circuits)
    if (d) { const dn = normalise(d), f = runChecks(layout(dn, { drawingOnly: true }), dn).filter(q => q.sev === 'error'); said = f.map(q => q.title).join('; '); }
    else said = lastFit.message;
  } catch (e) { said = String(e.stack).split('\n').slice(0, 2).join(' '); }
  n++;
  if (said) { bad++; console.log("  ['" + why + "', '" + on + "', " + JSON.stringify(o) + '],\n     ' + said); }
}
CASES.forEach(([why, on, o], i) => { if (i % parts === part) check(why, on, o); });

if (secs) {
  let s = (seed || 1) * 7919 + 1;
  const R = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; }, pick = a => a[Math.floor(R() * a.length)];
  for (let i = 0; i < 9; i++) R();
  for (const end = Date.now() + 1000 * secs; Date.now() < end;) {
    const kv = pick([33, 66, 110, 132, 150, 220, 275, 330, 400, 500]), lv = pick([11, 20, 22, 33, 66, 110, 132, 150, 220].filter(v => v < kv)), all = ['n', 'e', 's', 'w'], main = pick(all);
    const o = {
      kv, lv, txs: pick([0, 1, 2, 2, 3, 3, 4, 5, 6]), spares: pick([0, 0, 1, 2]), mva: pick([30, 60, 100, 160, 300, 500]),
      scheme: pick(['sbb', 'sbb', 'sbbs', 'dbb', 'bh', 'dbrk', 'ring', ...(kv > 33 ? ['mtb'] : [])]), busType: pick(['strung', 'tubular']),
      dsType: pick(['cb', 'db', 'vb', ...(kv > 33 ? ['pg', 'kn'] : [])]), cbType: pick(['cb', 'cbdt']), hvConn: pick(['bush', 'cable']), lvConn: pick(['auto', 'cable', 'bush']),
      lvMode: pick(['indoor', 'none', ...(lv >= 33 ? ['outdoor'] : [])]), lvGear: pick(['auto', 'gis', ...(lv <= 33 ? ['mc'] : [])]),
      building: R() < 0.8, masts: R() < 0.3, roads: R() < 0.8, trenches: R() < 0.8,
    };
    const line = (v, side, cable) => v + side + (cable ? 'c' : '');
    const on = [...Array.from({ length: 1 + Math.floor(R() * 9) }, () => line('', R() < 0.6 ? main : pick(all), R() < 0.2)), ...Array.from({ length: Math.floor(R() * 5) }, () => line('l', pick(all), R() < 0.5))];
    check('random', on.join(' '), o);
  }
}
console.log((n - bad) + ' of ' + n + ' forms built on land sized to them.');
process.exit(bad ? 1 : 0);
