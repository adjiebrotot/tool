/* Every input of the tool in one table: its path in the document, its words, unit and limits, and
   when it applies. The panels are drawn from it, a file or a link is held to it, and the browser
   tests walk through it.

   { k: path, l: label, t: 'num'|'sel'|'seg'|'bool'|'text', u: unit, min, max, int, step,
     o: options [[value, label]], show(ctx): applies, std: left blank it follows the standard,
     off(ctx): the options of a seg that cannot be picked, tip, sub, w: 1 for a line of its own } */

import { resolve, layers, usualD } from './engine/cable.js';
import { DUCT, FILL } from './engine/materials.js';
import { armed, sheet, SPAN } from './engine/support.js';

const N = (k, l, u, min, max, o) => ({ k, l, u, min, max, t: 'num', ...o }), S = (k, l, o, x) => ({ k, l, o, t: 'sel', ...x }), G = (k, l, o, x) => ({ k, l, o, t: 'seg', ...x }), B = (k, l, x) => ({ k, l, t: 'bool', ...x });
const opt = o => Object.entries(o).map(([k, v]) => [k, v.name]);

/* ---- A cable design ---- */
const ac = c => c.sys !== 'dc', dc = c => c.sys === 'dc', multi = c => c.cores > 1, ms = t => c => c.ms.type === t, arm = c => c.arm.type !== 'none', wires = c => arm(c) && c.arm.type !== 'tape', steel = c => c.arm.type === 'steel' || c.arm.type === 'tape', shth = c => c.sh.type !== 'none';
export function armMax(c) { const q = layers(c).outer.find(z => z.key === 'arm'); return q ? Math.floor(Math.PI * (2 * q.r0 + q.r1 - q.r0) / ((c.arm.flat ? c.arm.w : c.arm.d) * q.lay)) : 0; }
export const CABLE = [
  { id: 'con', name: 'Conductor', parts: ['con', 'tape', 'cs', 'duct'], groups: [
    ['Cable', [G('cores', 'Cores', [[1, '1'], [2, '2'], [3, '3'], [4, '4']], { half: 1 }), G('sys', 'System', [['ac', 'AC'], ['dc', 'DC']], { half: 1 }), N('U', c => dc(c) ? 'Voltage to ground' : 'Rated voltage U', 'kV', 0.1, 800, { w: 1 })]],
    ['Conductor', [S('con.mat', 'Material', [['cu', 'Copper'], ['al', 'Aluminium']]), N('con.area', 'Cross-section', 'mm²', 1, 4000), S('con.shape', 'Shape', c => [['solid', 'Solid'], ['stranded', 'Round stranded'], ['compact', 'Compacted'], ['milliken', 'Milliken'], ...(c.cores > 1 ? [['sector', 'Sector']] : []), ['hollow', 'Hollow']]), N('con.d', 'Diameter', 'mm', 0.8, 120, { show: c => c.con.shape !== 'sector' }), N('con.di', 'Duct inside', 'mm', 0, 60, { show: c => c.con.shape === 'hollow' }),
      N('con.r20', 'DC resistance at 20 °C', 'Ω/km', 1e-4, 50, { std: 1, tip: 'IEC 60228 unless you type your own.' }), N('con.a', 'Temperature coefficient', '1/K', 0, 0.02, { std: 1 }), N('con.ks', 'Skin effect factor ks', '', 0, 1, { std: 1, show: ac, tip: 'IEC 60287-1-1, by shape. Below 1 for conductors built to weaken the effect.' }), N('con.kp', 'Proximity factor kp', '', 0, 1, { std: 1, show: ac })]],
    ['Tape and screen', [N('tape.t', 'Tape thickness', 'mm', 0, 5), N('tape.rho', 'Tape resistivity', 'K·m/W', 0.5, 30, { std: 1, show: c => c.tape.t > 0 }), N('cs.t', 'Screen thickness', 'mm', 0, 6), N('cs.rho', 'Screen resistivity', 'K·m/W', 0.5, 30, { std: 1, show: c => c.cs.t > 0 })]]] },
  { id: 'ins', name: 'Insulation', parts: ['ins', 'is', 'wb'], groups: [
    ['Insulation', [S('ins.mat', 'Material', [['xlpe', 'XLPE'], ['epr', 'EPR'], ['pe', 'PE'], ['pvc', 'PVC'], ['oil', 'Oil-filled paper'], ['ppl', 'PPL'], ['mi', 'Mass-impregnated paper']]), N('ins.t', 'Thickness', 'mm', 0.3, 50), N('ins.eps', 'Relative permittivity', '', 1, 20, { std: 1 }), N('ins.tan', 'Loss factor tan δ', '', 0, 0.2, { std: 1, show: ac }), N('ins.rho', 'Thermal resistivity', 'K·m/W', 0.5, 30, { std: 1 }), N('ins.cv', 'Heat capacity', 'MJ/m³K', 0.1, 10, { std: 1, tip: 'Used by the daily cycle and the emergency overload.' }),
      N('ins.sig', 'DC conductivity at 0 °C', 'S/m', 1e-20, 1e-6, { std: 1, show: dc }), N('ins.sa', 'Rise with temperature', '1/K', 0, 0.3, { std: 1, show: dc }), N('ins.sb', 'Rise with field', 'mm/kV', 0, 0.5, { std: 1, show: dc })]],
    ['Insulation screen', [N('is.t', 'Thickness', 'mm', 0, 6), N('is.rho', 'Thermal resistivity', 'K·m/W', 0.5, 30, { std: 1, show: c => c.is.t > 0 })]],
    ['Swelling tape', [N('wb.t', 'Thickness', 'mm', 0, 5), N('wb.rho', 'Thermal resistivity', 'K·m/W', 0.5, 30, { std: 1, show: c => c.wb.t > 0 })]]] },
  { id: 'sh', name: 'Screen and sheath', parts: ['ms', 'sh', 'ij', 'fill', 'belt'], groups: [
    ['Core lay-up', [G('lay.sep', 'Metal over', [[true, 'Each core'], [false, 'All cores']], { show: c => c.con.shape !== 'sector' }), N('lay.gap', 'Gap between cores', 'mm', 0, 30), N('lay.belt', 'Belt insulation', 'mm', 0, 10), N('lay.fill', 'Filler resistivity', 'K·m/W', 0.5, 30, { std: 1 })], multi],
    ['Metallic screen', [G('ms.type', 'Type', [['none', 'None'], ['wire', 'Wires'], ['tape', 'Tape'], ['foil', 'Foil']]), S('ms.mat', 'Material', [['cu', 'Copper'], ['al', 'Aluminium'], ['bronze', 'Bronze']], { show: c => c.ms.type !== 'none' }), N('ms.n', 'Wires', '', 3, 300, { int: 1, show: ms('wire') }), N('ms.d', 'Wire diameter', 'mm', 0.2, 6, { show: ms('wire') }), N('ms.t', 'Thickness', 'mm', 0.02, 3, { show: c => ['tape', 'foil'].includes(c.ms.type) }), N('ms.lay', 'Lay length', 'mm', 0, 5000, { show: c => ['wire', 'tape'].includes(c.ms.type) })]],
    ['Sheath', [S('sh.type', 'Type', [['none', 'None'], ['pb', 'Lead'], ['al', 'Aluminium'], ['cal', 'Corrugated aluminium'], ['cu', 'Copper'], ['ss', 'Stainless steel']]), N('sh.t', 'Thickness', 'mm', 0.05, 12, { show: shth }), N('sh.cor', 'Corrugation depth', 'mm', 0, 20, { show: c => c.sh.type === 'cal' }), N('sh.pitch', 'Corrugation pitch', 'mm', 5, 100, { show: c => c.sh.type === 'cal' }), N('sh.rho', 'Resistivity at 20 °C', 'Ω·m', 1e-9, 1e-5, { std: 1, show: shth }), N('sh.a', 'Temperature coefficient', '1/K', 0, 0.02, { std: 1, show: shth })]],
    ['Inner jacket', [N('ij.t', 'Thickness', 'mm', 0, 15), S('ij.mat', 'Material', [['pe', 'PE'], ['pvc', 'PVC'], ['semi', 'Semiconducting PE']], { show: c => c.ij.t > 0 }), N('ij.rho', 'Thermal resistivity', 'K·m/W', 0.5, 30, { std: 1, show: c => c.ij.t > 0 })]]] },
  { id: 'arm', name: 'Armour and jacket', parts: ['bed', 'arm', 'jk'], groups: [
    ['Bedding', [N('bed.t', 'Thickness', 'mm', 0, 15), N('bed.rho', 'Thermal resistivity', 'K·m/W', 0.5, 30, { std: 1, show: c => c.bed.t > 0 })]],
    ['Armour', [S('arm.type', 'Type', [['none', 'None'], ['steel', 'Steel wires'], ['tape', 'Steel tape'], ['ss', 'Stainless steel wires'], ['al', 'Aluminium wires'], ['cu', 'Copper wires']]), N('arm.d', c => c.arm.type === 'tape' || c.arm.flat ? 'Thickness' : 'Wire diameter', 'mm', 0.1, 12, { show: arm }), B('arm.flat', 'Flat wires', { show: wires }), B('arm.two', 'Two layers', { show: arm }), N('arm.n', 'Wires in a layer', '', 3, 400, { int: 1, show: wires, sub: c => 'Room for ' + armMax(c) }), N('arm.w', 'Wire width', 'mm', 0.5, 30, { show: c => wires(c) && c.arm.flat }), N('arm.lay', 'Lay length', 'mm', 0, 10000, { show: wires }),
      N('arm.mu', 'Relative permeability', '', 1, 5000, { std: 1, show: steel }), N('arm.ang', 'Loss angle', '°', 0, 89, { std: 1, show: steel }), G('arm.loss', 'Armour loss from', [['iec', 'IEC 60287'], ['fem', 'The field']], { show: c => arm(c) && steel(c) && c.cores > 1 && ac(c), tip: 'Twisted armour wires carry no net current, which a flat section cannot show. IEC 60287 is the safer figure.' })]],
    ['Jacket', [S('jk.mat', 'Material', [['pe', 'PE'], ['pvc', 'PVC'], ['cr', 'Polychloroprene'], ['pp', 'Polypropylene yarn'], ['semi', 'Semiconducting PE']]), N('jk.t', 'Thickness', 'mm', 0, 20), N('jk.rho', 'Thermal resistivity', 'K·m/W', 0.5, 30, { std: 1, show: c => c.jk.t > 0 }), N('jk.cv', 'Heat capacity', 'MJ/m³K', 0.1, 10, { std: 1, show: c => c.jk.t > 0 })]]] },
  { id: 'lim', name: 'Limits', parts: [], groups: [
    ['Conductor', [N('lim.c', 'Continuous', '°C', 30, 250, { std: 1 }), N('lim.e', 'Emergency', '°C', 30, 250, { std: 1 }), N('lim.sc', 'Short circuit', '°C', 50, 400, { std: 1, w: 1 })]],
    ['Optional limits', [N('lim.s', 'Jacket surface', '°C', 20, 150, { std: 1, tip: 'The ampacity also stops here. 50 °C is often used against drying out the soil.' }), N('lim.E', 'Peak electric field', 'kV/mm', 0.5, 100, { std: 1 })]]] }
];
/* What a blank field of a cable stands for. */
export function cableStd(c, k) {
  const p = resolve(c), m = { 'con.r20': p.r20, 'con.a': p.a, 'con.ks': p.ks, 'con.kp': p.kp, 'tape.rho': p.rhoT, 'cs.rho': p.rhoC, 'ins.eps': p.eps, 'ins.tan': p.tan, 'ins.rho': p.rhoI, 'ins.cv': p.cvI, 'ins.sig': p.sig, 'ins.sa': p.sa, 'ins.sb': p.sb, 'is.rho': p.rhoS, 'wb.rho': p.rhoW, 'lay.fill': p.rhoF, 'sh.rho': p.sm?.rho, 'sh.a': p.sm?.a, 'ij.rho': p.rhoK, 'bed.rho': p.rhoB, 'arm.mu': 400, 'arm.ang': 45, 'jk.rho': p.rhoJ, 'jk.cv': p.cvJ, 'lim.c': p.lim.c, 'lim.e': p.lim.e, 'lim.sc': p.lim.sc, 'lim.s': null, 'lim.E': null };
  return m[k];
}
/* What follows a change of one input: the usual diameter for a new size, a shape the cores allow. */
export function follow(c, k) {
  if (k === 'cores') { if (c.cores === 1) { if (c.con.shape === 'sector') { c.con.shape = 'compact'; c.con.d = usualD(c); } } else if (c.arm.type === 'none' && !c.bed.t) c.bed.t = 1.5; }
  if (['con.area', 'con.shape', 'con.di'].includes(k)) { if (c.con.shape === 'hollow' && !(c.con.di > 0)) c.con.di = 12; c.con.d = usualD(c); if (c.con.shape === 'sector') c.lay.sep = false; }
  if (k === 'arm.type' && c.arm.type === 'tape') c.arm.d = 0.5; else if (k === 'arm.type' && c.arm.d < 0.8 && !c.arm.flat) c.arm.d = 3.15;
  if (k === 'arm.flat') { if (c.arm.flat) { c.arm.w = 7.5; c.arm.d = Math.min(c.arm.d, 2.5); } else c.arm.d = Math.max(c.arm.d, 2.5); }
  if (k.startsWith('arm.') && k !== 'arm.n' || c.arm.n > armMax(c)) { const m = armMax(c); if (m > 2 && c.arm.type !== 'none' && c.arm.type !== 'tape' && (['arm.type', 'arm.flat', 'arm.w', 'arm.d'].includes(k) || c.arm.n > m)) c.arm.n = Math.max(3, Math.floor(m * 0.97)); }
}

/* ---- A circuit --- ctx: { c: circuit, cab, doc, scene } */
const one = q => q.cab.cores > 1, sc = t => q => q.scene.type === t;
export const depthField = (k = 'd') => ({ ...N(k, q => q.scene.type === 'air' ? 'Height' : q.scene.type === 'subsea' ? 'Centre below seabed' : 'Depth', 'm', -200, 200, { step: 0.05 }), neg: q => q.scene.type === 'air' });
/* An Optimised cable is sized for a load, so its circuit cannot look for one */
const noAmp = (...m) => q => q.cab.opt && m.includes(q.c.load.mode) ? 'Find ampacity is off: this cable needs a load to aim for.' : null;
export const CIRCUIT_F = [
  ['', [{ k: 'name', l: 'Name', t: 'text', w: 1 }, { k: 'cable', l: 'Cable', t: 'sel', w: 1, o: q => q.doc.cables.map(c => [c.id, c.name]) }, B('on', 'In service')]],
  ['', [{ k: 'form', l: 'Formation', t: 'sel', show: q => !one(q), o: q => q.cab.sys === 'dc' ? [['flat', 'Side by side'], ['touch', 'Touching'], ['vert', 'Vertical'], ['custom', 'Custom']] : [['flat', 'Flat'], ['touch', 'Flat, touching'], ['vert', 'Vertical'], ['tre', 'Trefoil, touching'], ['tres', 'Trefoil, spaced'], ['custom', 'Custom']] },
    N('s', 'Axial spacing', 'mm', 1, 50000, { show: q => !one(q) && ['flat', 'vert', 'tres'].includes(q.c.form) }), N('x', 'Position x', 'm', -500, 500, { step: 0.05, show: q => q.c.form !== 'custom' || one(q) }), { ...depthField(), show: q => q.c.form !== 'custom' || one(q) },
    G('poles', 'Poles', [[1, 'One'], [2, 'Two']], { half: 1, show: q => q.cab.sys === 'dc' && !one(q) && q.c.form !== 'custom' }), N('np', q => q.cab.cores > 1 ? 'Cables in parallel' : 'Cables per phase', '', 1, 6, { int: 1, show: q => q.c.form !== 'custom' || one(q) }), N('gs', 'Between them', 'mm', 10, 50000, { show: q => q.c.np > 1 && (q.c.form !== 'custom' || one(q)) }),
    { k: 'order', l: 'Phase order', t: 'sel', show: q => q.cab.sys !== 'dc' && !one(q) && q.c.form !== 'custom', o: ['ABC', 'ACB', 'BAC', 'BCA', 'CAB', 'CBA'].map(v => [v, v]) }]],
  ['', [G('load.mode', 'Load', [['amp', 'Find ampacity'], ['cur', 'Current'], ['pow', 'Power']], { off: q => q.cab.opt ? ['amp'] : [], sub: noAmp('amp') }), N('load.I', q => q.cab?.opt ? 'Current it has to carry' : 'Current', 'A', 0, 20000, { sub: noAmp('cur'), show: q => q.c.load.mode === 'cur' || q.c.load.mode === 'amp' && !q.cab?.opt && q.doc.study.kind === 'cur' }), N('load.S', q => q.cab.sys === 'dc' ? 'Power' : 'Apparent power', q => q.cab.sys === 'dc' ? 'MW' : 'MVA', 0, 50000, { sub: noAmp('pow'), show: q => q.c.load.mode === 'pow' }),
    { k: 'share', l: 'Parallel cables share', t: 'seg', show: q => q.c.np > 1 && q.cab.sys !== 'dc' && !one(q), o: [['equal', 'Equally'], ['imp', 'By impedance']] }]],
  ['', [{ k: 'bond', l: 'Sheath bonding', t: 'sel', w: 1, show: q => q.cab.sys !== 'dc', o: [['single', 'Single point'], ['both', 'Both ends'], ['cross', 'Cross-bonded']] }, N('minor.0', 'Minor section 1', 'm', 1, 5000, { show: q => q.c.bond === 'cross' && !one(q) }), N('minor.1', 'Minor section 2', 'm', 1, 5000, { show: q => q.c.bond === 'cross' && !one(q) }), N('minor.2', 'Minor section 3', 'm', 1, 5000, { w: 1, show: q => q.c.bond === 'cross' && !one(q) })], q => q.cab.sys !== 'dc']
];

/* ---- Components --- ctx: { c: part, doc, scene } */
const XY = [N('x', 'Position x', 'm', -500, 500, { step: 0.05 }), depthField()], NAME = { k: 'name', l: 'Name', t: 'text', w: 1 };
const ductF = p => [N('di', 'Inside diameter', 'mm', 10, 5000), N('do', 'Outside diameter', 'mm', 11, 5500), S('mat', 'Material', opt(DUCT)), N(p, 'Wall resistivity', 'K·m/W', 0.001, 30, { std: 1 }), N('mu', 'Relative permeability', '', 1, 5000, { show: q => q.c.mat === 'steel' }), S('fill', 'Filled with', opt(FILL)), N('rhoFill', 'Filling resistivity', 'K·m/W', 0.05, 10, { std: 1, show: q => q.c.fill !== 'air' }), S('rest', 'Cable lies', [['bottom', 'On the bottom'], ['centre', 'In the centre'], ['free', 'As placed']])];
const metalF = [S('mat', 'Material', [['steel', 'Steel'], ['ss', 'Stainless steel'], ['al', 'Aluminium'], ['cu', 'Copper']]), N('mu', 'Relative permeability', '', 1, 10000, { show: q => q.c.mat === 'steel' }), N('rho', 'Resistivity at 20 °C', 'Ω·m', 1e-9, 1e-5, { std: 1 })];
export const PART_F = {
  duct: [['', [NAME, ...XY]], ['Duct', ductF('rho')]],
  bank: [['', [NAME, ...XY]], ['Bank', [N('rows', 'Rows', '', 1, 8, { int: 1 }), N('cols', 'Columns', '', 1, 8, { int: 1 }), N('px', 'Pitch across', 'm', 0.02, 5, { step: 0.05 }), N('py', 'Pitch down', 'm', 0.02, 5, { step: 0.05 }), N('w', 'Width', 'm', 0.05, 20, { step: 0.05 }), N('h', 'Height', 'm', 0.05, 20, { step: 0.05 }), N('rho', 'Concrete resistivity', 'K·m/W', 0.1, 10), N('cv', 'Heat capacity', 'MJ/m³K', 0.1, 10)]], ['Ducts', ductF('rhoD')]],
  fill: [['', [NAME, ...XY]], ['Backfill', [N('w', 'Width', 'm', 0.05, 50, { step: 0.05, show: q => !q.c.pts }), N('h', 'Height', 'm', 0.05, 50, { step: 0.05, show: q => !q.c.pts }), N('rho', 'Thermal resistivity', 'K·m/W', 0.1, 20), N('cv', 'Heat capacity', 'MJ/m³K', 0.1, 10), B('dry', 'May dry out', { show: q => q.scene.dry })]]],
  trough: [['', [NAME, ...XY]], ['Trough', [N('w', 'Inside width', 'm', 0.05, 10, { step: 0.05 }), N('h', 'Inside height', 'm', 0.05, 10, { step: 0.05 }), N('wall', 'Wall', 'm', 0.01, 1), N('cover', 'Cover', 'm', 0.01, 1), N('rhoW', 'Wall resistivity', 'K·m/W', 0.05, 10), S('fill', 'Filled with', [['air', 'Air'], ['sand', 'Sand']]), N('rho', 'Sand resistivity', 'K·m/W', 0.1, 20, { show: q => q.c.fill !== 'air' })]]],
  heat: [['', [NAME, ...XY]], ['Heat', [N('dia', 'Diameter', 'mm', 5, 5000), G('mode', 'Set by', [['T', 'Temperature'], ['W', 'Heat']], { half: 1 }), N('T', 'Temperature', '°C', -50, 600, { show: q => q.c.mode === 'T' }), N('W', 'Heat', 'W/m', 0, 5000, { show: q => q.c.mode === 'W' }), N('ins', 'Insulation thickness', 'mm', 0, 500), N('rhoIns', 'Insulation resistivity', 'K·m/W', 0.1, 100, { show: q => q.c.ins > 0 })]]],
  ecc: [['', [NAME, ...XY]], ['Earth conductor', [S('mat', 'Material', [['cu', 'Copper'], ['al', 'Aluminium']]), N('area', 'Cross-section', 'mm²', 1, 4000), { k: 'bond', l: 'Bonded', t: 'seg', o: [['open', 'One end'], ['bonded', 'Both ends']] }]]],
  plate: [['', [NAME, ...XY]], ['Shield', [S('shape', 'Shape', [['plate', 'Plate'], ['channel', 'Open raceway'], ['box', 'Closed raceway']]), N('w', 'Width', 'm', 0.02, 20, { step: 0.05 }), N('h', 'Height', 'm', 0.02, 10, { step: 0.05, show: q => q.c.shape !== 'plate' }), N('t', 'Thickness', 'mm', 0.5, 50), N('ang', 'Tilt', '°', -90, 90, { show: q => q.c.shape === 'plate' }), ...metalF]]],
  probe: [['', [NAME, ...XY]]],
  line: [['', [NAME, ...XY]], ['Line', [N('w', 'Length', 'm', 0.01, 500, { step: 0.1 }), N('ang', 'Angle', '°', -90, 90)]]]
};
export const PART_NAME = { duct: 'Duct', bank: 'Duct bank', fill: 'Backfill', trough: 'Trough', heat: 'Heat source', ecc: 'Earth conductor', plate: 'Shield', probe: 'Probe', line: 'Probe line' };
export const partStd = (p, k) => k === 'rho' && p.type === 'plate' ? { steel: 13.8e-8, ss: 70e-8, al: 2.84e-8, cu: 1.7241e-8 }[p.mat] : k === 'rho' || k === 'rhoD' ? DUCT[p.mat]?.rho : k === 'rhoFill' ? FILL[p.fill]?.rho : undefined;

/* ---- A crossing ---- */
const kind = (...t) => q => t.includes(q.c.kind);
export const CROSS_F = [
  ['', [NAME, B('on', 'Included')]],
  ['Place', [N('z', 'Along the route', 'm', -1000, 1000, { step: 0.5 }), N('d', 'Depth', 'm', 0.05, 100, { step: 0.05 }), N('ang', 'Crossing angle', '°', 5, 90, { w: 1 })]],
  ['What crosses', [G('kind', 'Kind', [['circuit', 'Circuit'], ['pipe', 'Pipe'], ['heat', 'Heat']]), { k: 'cable', l: 'Cable', t: 'sel', w: 1, show: kind('circuit'), o: q => q.doc.cables.map(c => [c.id, c.name]) }, { k: 'form', l: 'Formation', t: 'sel', show: kind('circuit'), o: [['flat', 'Flat'], ['touch', 'Flat, touching'], ['tre', 'Trefoil, touching']] }, N('s0', 'Axial spacing', 'mm', 1, 10000, { show: q => q.c.kind === 'circuit' && q.c.form === 'flat' }), N('I', 'Current', 'A', 0, 10000, { show: kind('circuit') }), { k: 'bond', l: 'Bonding', t: 'sel', show: kind('circuit'), o: [['single', 'Single point'], ['both', 'Both ends']] },
    N('T', 'Temperature', '°C', -50, 600, { show: kind('pipe') }), N('dia', 'Pipe diameter', 'mm', 5, 5000, { show: kind('pipe') }), N('ins', 'Insulation thickness', 'mm', 0, 500, { show: kind('pipe') }), N('rhoIns', 'Insulation resistivity', 'K·m/W', 0.1, 100, { show: q => q.c.kind === 'pipe' && q.c.ins > 0 }), N('W', 'Heat of each', 'W/m', 0, 5000, { show: kind('heat') }), N('n', 'Number side by side', '', 1, 20, { int: 1, show: kind('heat', 'pipe') }), N('s', 'Between them', 'm', 0, 50, { step: 0.05, show: q => q.c.kind !== 'circuit' && q.c.n > 1 })]]
];
export const CROSS = { kind: 'circuit', on: true, z: 0, d: 0.5, ang: 90, cable: null, form: 'flat', s0: 250, bond: 'single', I: 300, T: 90, dia: 300, ins: 50, rhoIns: 25, W: 50, n: 1, s: 0.5 };

/* ---- The scene ---- */
const gnd = s => s.type === 'buried' || s.type === 'tunnel', open = s => s.type === 'air' || s.type === 'buried', surfC = s => gnd(s) && s.surf === 'conv';
/* The supports of open air, named. The keys are engine/support.js's. */
export const MOUNT_NAME = { free: 'Ladder', perf: 'Perforated tray', tray: 'Solid tray', wall: 'Against a wall', bracket: 'Wall brackets', pole: 'Pole', tower: 'Lattice tower' }, SUP_MAT = { grp: 'Glass fibre or wood', al: 'Aluminium', ss: 'Stainless steel', steel: 'Steel' };
const laid = s => s.mount === 'free' || sheet(s.mount);
export const supStd = (s, k) => k === 'sup.span' ? SPAN[s.mount] ?? null : undefined;
export const SCENE_F = [
  ['', [G('type', 'Installation', [['buried', 'Buried'], ['air', 'Air'], ['tunnel', 'Tunnel'], ['subsea', 'Subsea']]), N('f', 'Frequency', 'Hz', 1, 400), N('tAir', 'Air temperature', '°C', -60, 90, { show: s => s.type !== 'subsea' })]],
  ['Sea and seabed', [N('tSea', 'Sea temperature', '°C', -5, 50), N('rhoSea', 'Seabed resistivity', 'K·m/W', 0.1, 10), N('cvSea', 'Seabed heat capacity', 'MJ/m³K', 0.1, 10), N('water', 'Water speed', 'm/s', 0, 5)], sceneIs('subsea')],
  ['Soil', [N('tSoil', 'Soil temperature', '°C', -20, 60), N('rho', 'Thermal resistivity', 'K·m/W', 0.1, 20), N('cv', 'Heat capacity', 'MJ/m³K', 0.1, 10)], gnd],
  ['Dry-out', [B('dry', 'Soil dries out'), N('tCrit', 'Critical temperature', '°C', 20, 120, { show: s => s.dry }), N('rhoDry', 'Dry resistivity', 'K·m/W', 0.1, 20, { show: s => s.dry })], gnd],
  ['Ground surface', [G('surf', 'Surface', [['iso', 'At soil temperature'], ['conv', 'Cooled by air']]), N('hSurf', 'Heat transfer', 'W/m²K', 1, 200, { show: surfC, w: 1 })], gnd],
  ['Air', [N('solar', 'Solar radiation', 'W/m²', 0, 1500), N('wind', 'Wind speed', 'm/s', 0, 40), N('absorb', 'Absorptivity', '', 0, 1), N('emis', 'Emissivity', '', 0, 1)], open],
  ['Support', [S('mount', 'Type', Object.entries(MOUNT_NAME), { w: 1 }), S('sup.mat', 'Material', Object.entries(SUP_MAT), { w: 1, show: s => s.mount !== 'wall' }), N('sup.mu', 'Relative permeability', '', 1, 5000, { show: s => s.mount !== 'wall' && s.sup.mat === 'steel' }), N('sup.t', 'Sheet thickness', 'mm', 0.5, 10, { show: s => s.sup.mat !== 'grp' && laid(s) }), N('sup.h', 'Side height', 'mm', 20, 400, { show: laid }), N('sup.p', 'Rung spacing', 'mm', 50, 2000, { show: s => s.mount === 'free' && s.sup.mat !== 'grp' }), N('sup.arm', 'Arm size', 'mm', 30, 400, { show: s => armed(s.mount), tip: 'The leg of an angle, a twelfth of that thick.' }), N('sup.span', s => s.mount === 'bracket' ? 'Between brackets' : 'Span', 'm', 0.1, 2000, { std: 1, show: s => armed(s.mount) && s.sup.mat !== 'grp' })], sceneIs('air')],
  ['Tunnel', [G('tun.shape', 'Shape', [['circ', 'Round'], ['rect', 'Rectangular']]), N('tun.w', s => s.tun.shape === 'circ' ? 'Diameter' : 'Width', 'm', 0.3, 30, { step: 0.1 }), N('tun.h', 'Height', 'm', 0.3, 30, { step: 0.1, show: s => s.tun.shape === 'rect' }), N('tun.x', 'Centre x', 'm', -500, 500), N('tun.d', 'Centre depth', 'm', 0.3, 500), N('tun.wall', 'Lining', 'm', 0.01, 3), N('tun.rho', 'Lining resistivity', 'K·m/W', 0.1, 10), N('tun.tin', 'Inlet air', '°C', -40, 60), N('tun.v', 'Air speed', 'm/s', 0, 30), N('tun.L', 'Length', 'm', 1, 50000)], sceneIs('tunnel')]
];
function sceneIs(t) { return s => s.type === t; }
export const LAYER = [N('d', 'Down to', 'm', 0.02, 200, { step: 0.1 }), N('rho', 'Resistivity', 'K·m/W', 0.1, 20)];

/* ---- Study, mesh and solver ---- */
const k = (...t) => q => t.includes(q.kind);
export const STUDY_F = [
  ['', [{ k: 'kind', l: 'Study', t: 'sel', w: 1, o: [['amp', 'Ampacity'], ['cur', 'Given currents'], ['day', 'Daily cycle'], ['emer', 'Emergency overload'], ['sc', 'Short circuit'], ['sup', 'Compare supports']] }]],
  ['Emergency', [N('lf0', 'Load before', 'of rating', 0, 1.2, { w: 1 }), G('find', 'Find', [['time', 'How long'], ['cur', 'How much']]), N('over', 'Overload', 'of rating', 0.5, 10, { show: q => q.find === 'time' }), N('hours', 'Duration', 'h', 0.02, 2000, { show: q => q.find === 'cur' })], k('emer')],
  ['Fault', [N('tsc', 'Duration', 's', 0.05, 5), N('ti', 'Conductor before', '°C', 0, 250, { std: 1 }), N('tf', 'Conductor after', '°C', 50, 400, { std: 1 }), N('ts', 'Sheath before', '°C', 0, 250, { std: 1 })], k('sc')]
];
export const MESH_F = [['', [{ k: 'q', l: 'Mesh', t: 'seg', o: [['coarse', 'Coarse'], ['medium', 'Medium'], ['fine', 'Fine'], ['custom', 'Custom']] }, N('N', 'Points round a cable', '', 16, 160, { int: 1, show: q => q.q === 'custom' }), N('g', 'Growth', '', 0.08, 0.6, { show: q => q.q === 'custom', tip: 'How fast triangles grow away from a cable. Smaller is finer.' }), N('refine', 'Refinement passes', '', 0, 1, { int: 1 }), N('size', 'Width solved', '× usual', 0.6, 4), N('tol', 'Tolerance', '°C', 0.0001, 1), N('max', 'Most passes', '', 3, 100, { int: 1 })]]];

/* ---- Paths ---- */
export const get = (o, k) => k.split('.').reduce((a, q) => a == null ? a : a[q], o);
export function set(o, k, v) { const p = k.split('.'), l = p.pop(); let a = o; for (const q of p) a = a[q] ??= {}; a[l] = v; }
export const flat = groups => groups.flatMap(g => g[1]);
export const cableFields = CABLE.flatMap(t => t.groups.flatMap(g => g[1]));

/* A value held to its field: undefined when it cannot be read as one. */
export function hold(f, v, ctx) {
  if (f.t === 'num') { if (v === null || v === '' || v === undefined) return f.std ? null : undefined; let n = +v; if (!Number.isFinite(n)) return undefined; if (f.int) n = Math.round(n); return Math.min(f.max ?? n, Math.max(f.min ?? n, n)); }
  if (f.t === 'bool') return v === true || v === false ? v : undefined;
  if (f.t === 'text') return typeof v === 'string' ? v.replace(/[\u0000-\u001f]+/g, ' ').slice(0, 80) : undefined;
  const o = typeof f.o === 'function' ? f.o(ctx) : f.o, hit = o.find(q => String(q[0]) === String(v)); return hit ? hit[0] : undefined;
}
