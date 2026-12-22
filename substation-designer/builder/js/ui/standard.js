/* Properties of a switchyard that its standard sets: the voltage and insulation level, the
   clearances, the layout figures, and the named standard they are kept as (standards.js). Every
   one is typed; what is not follows the voltage. */

import { CLASSES, UMS, KV_MAX, RANGE1, RANGE2, BASES, CLR, levelsFor, umFor, safety } from '../classes.js';
import { findAny } from '../model.js';
import { applyStandard, readStandard, carryStandard, follows, standardsFor, savedStandards, saveStandard, forgetStandard } from '../standards.js';
import { h, num, text, select, group, fold, two } from './fields.js';

const uniq = a => [...new Set(a)].sort((x, y) => x - y);
const MV = [3.3, 6.6, 10, 11, 13.8, 15, 20, 22, 24, 34.5];
export const KVS = uniq([...MV, ...CLASSES.map(c => c.kv), 70, 115, 138, 161, 230, 345, 380, 765]);

// The voltage of a yard, and all that follows it. board: an indoor switchboard, metal-clad to 40.5 kV
export function setVoltage(y, kv, Um) {
  y.kv = kv; y.Um = Um || umFor(kv);
  const top = levelsFor(y.Um).slice(-1)[0];
  y.LI = top.LI; y.SI = y.indoor ? 0 : top.SI;
  if (y.indoor && y.Um > 40.5) y.indoor = 'gis';
}

export function voltageFields(y, set) {
  const Um0 = umFor(y.kv), top = levelsFor(y.Um).slice(-1)[0], r2 = y.Um > 245 && !y.indoor;
  const near = Math.min(...UMS.map(u => Math.abs(u - y.Um))), at = r => Math.abs(r.Um - y.Um) <= near + 1e-6;
  const LIs = uniq((y.Um <= 245 ? RANGE1 : RANGE2).filter(at).flatMap(r => r.LI)), SIs = uniq(RANGE2.filter(at).map(r => r.SI));
  const fields = [
    num({ label: 'Nominal voltage', unit: 'kV', value: y.kv, min: 1, max: KV_MAX, step: 'any', list: KVS, tip: 'The network\'s own voltage, any figure. Its highest voltage, insulation level, clearances, heights, spacings and equipment sizes follow it until you type your own.',
      onChange: v => set('Change the voltage', yy => { if (v) setVoltage(yy, v); }) }),
    num({ label: 'Highest voltage Um', unit: 'kV', value: y.Um, def: Um0, custom: Math.abs(y.Um - Um0) > 0.005, min: 1, max: 1200, step: 'any', list: UMS, tip: 'The highest voltage for equipment (IEC 60071-1). By default the standard one next above the nominal voltage.',
      onChange: v => set('Change the highest voltage', yy => setVoltage(yy, yy.kv, v || umFor(yy.kv))) }),
    num({ label: 'Lightning withstand LIWV', unit: 'kV', value: y.LI, def: top.LI, custom: y.LI !== top.LI, min: 10, max: 4000, step: 'any', list: LIs, tip: 'The rated lightning impulse withstand voltage, peak.' + (y.Um <= 245 ? ' Up to a Um of 245 kV the minimum clearance N follows it (IEC 61936-1 Table 1).' : ''),
      onChange: v => set('Change the lightning withstand', yy => { yy.LI = v || top.LI; }) }),
  ];
  if (r2) fields.push(num({ label: 'Switching withstand SIWV', unit: 'kV', value: y.SI, def: top.SI, custom: y.SI !== top.SI, min: 10, max: 3000, step: 'any', list: SIs, tip: 'The rated switching impulse withstand voltage, phase to earth, peak. Above a Um of 245 kV the minimum clearance N follows it (IEC 61936-1 Table 2).',
    onChange: v => set('Change the switching withstand', yy => { yy.SI = v || top.SI; }) }));
  return r2 ? [two(fields[0], fields[1]), two(fields[2], fields[3])] : [two(fields[0], fields[1]), fields[2]];
}

export function clearanceGroup(y, set) {
  const clr = y.clr || {}, sf = safety(y), rows = [];
  for (const [k, [label, tip]] of Object.entries(CLR)) {
    const rest = Object.assign({}, clr); delete rest[k];
    const def = safety(Object.assign({}, y, { clr: rest }))[k];
    rows.push(num({ label, unit: 'mm', value: sf[k], def, custom: clr[k] > 0, min: 10, max: 30000, step: 10, tip: tip + ' By default from the basis' + (k === 'N' || k === 'Npp' ? ' and the insulation level.' : ', which adds to N.'),
      onChange: v => set('Change ' + label.toLowerCase(), yy => { yy.clr = Object.assign({}, yy.clr); if (v == null) delete yy.clr[k]; else yy.clr[k] = v; }) }));
  }
  const g = fold('clr', 'Clearances', { sum: 'N ' + sf.N + ' mm, ' + (sf.typed.length ? 'typed' : BASES[BASES[clr.basis] ? clr.basis : 'iec'].name) },
    select({ label: 'Basis', value: BASES[clr.basis] ? clr.basis : 'iec', opts: Object.entries(BASES).map(([k, b]) => [k, b.long]), onChange: v => set('Change the clearance basis', yy => { yy.clr = Object.assign({}, yy.clr, { basis: v }); }) }));
  for (let i = 0; i < rows.length; i += 2) g.appendChild(rows[i + 1] ? two(rows[i], rows[i + 1]) : rows[i]);
  if (sf.typed.length) g.appendChild(text({ label: 'Where your figures come from', value: clr.ref || '', placeholder: 'The utility\'s standard and clause', tip: 'Printed on the drawing and cited by the checks beside the figures you typed.', onChange: v => set('Name the source of the clearances', yy => { yy.clr = Object.assign({}, yy.clr); if (v.trim()) yy.clr.ref = v.trim(); else delete yy.clr.ref; }) }));
  g.appendChild(h('p', { class: 'field-sub', text: 'From ' + sf.ref + '.' }));
  if (sf.typed.length) g.appendChild(h('button', { type: 'button', class: 'sdb-link', text: '↺ Restore defaults', title: 'Every clearance back to its basis', onclick: () => set('Restore the clearances', yy => { yy.clr = { basis: clr.basis }; }) }));
  return g;
}

/* The voltage of a yard and the named standard that sets it with its other figures: pick one, keep
   these figures as one, or bring one up to date */
export function standardGroup(app, y, edit, fields) {
  const d = app.d, list = standardsFor(d), now = y.std && list.find(s => s.name === y.std), same = now && follows(y, now);
  const change = (label, fn) => edit(label, dd => { const f = findAny(dd, y.id); if (f) fn(f.yard, dd); });
  const g = group('Voltage and standard', select({ label: 'Named standard', value: now ? y.std : '', opts: [['', 'None: its own figures'], ...list.map(s => [s.name, s.name + ' (' + s.kv + ' kV)'])], tip: 'The voltage, insulation level, clearances and layout figures of a network, kept under a name to use again in any design.',
    onChange: v => change(v ? 'Use the standard ' + v : 'Take the standard off', (yy, dd) => { const s = list.find(q => q.name === v); if (s) { applyStandard(dd, yy, s); if (yy.indoor && yy.Um > 40.5) yy.indoor = 'gis'; } else delete yy.std; }) }));
  const btn = (words, title, onclick) => h('button', { type: 'button', class: 'sdb-add', text: words, title, onclick });
  if (now && !same) g.append(h('p', { class: 'field-sub', text: 'Its figures have changed since ' + y.std + ' was applied.' }),
    h('div', { class: 'sdb-adds' },
      btn('Apply it again', 'Every figure back to the standard\'s', () => change('Use the standard ' + y.std, (yy, dd) => applyStandard(dd, yy, now))),
      btn('Update the standard', 'Save the figures here as ' + y.std + ', for every switchyard that follows it', () => change('Update the standard ' + y.std, (yy, dd) => {
        const s = readStandard(yy, yy.std), on = dd.yards.filter(v => v !== yy && v.std === yy.std && follows(v, now));
        saveStandard(s); carryStandard(dd, s);
        for (const v of on) applyStandard(dd, v, s);
      }))));
  g.append(...fields);
  let name = '';
  const field = text({ label: 'Keep its figures as a standard', value: '', placeholder: 'For example, Utility 150 kV', max: 60, onChange: v => { name = v.trim(); } }), inp = field.querySelector('input');
  inp.addEventListener('input', () => { name = inp.value.trim(); });
  g.append(h('div', { class: 'sdb-std-new' }, field, btn('Save', 'Save the voltage, insulation level, clearances and layout figures under this name', () => {
    if (!name) { inp.focus(); return; }
    const s = readStandard(y, name);
    if (!saveStandard(s)) app.toast('This browser keeps no data, so the standard stays in this design only.', 'warn');
    change('Save the standard ' + name, (yy, dd) => { yy.std = s.name; carryStandard(dd, s); });
  })));
  const mine = savedStandards();
  if (now && mine.some(s => s.name === y.std)) g.append(h('button', { type: 'button', class: 'sdb-link', text: 'Remove ' + y.std + ' from this browser', title: 'Designs that use it keep it', onclick: () => { forgetStandard(y.std); app.toast(y.std + ' is off this browser\'s list. This design keeps it.'); app.refresh(); } }));
  return g;
}
