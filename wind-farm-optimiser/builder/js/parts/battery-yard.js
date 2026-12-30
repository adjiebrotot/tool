/* Battery yard: its size here stands for the one in Design */
export default {
  id: 'battery-yard', k: 'bat', cat: 'batt', name: 'Battery yard', words: 'bess storage mwh container evening', place: 'point', size: [60, 40], turns: true,
  icon: '<rect x="3" y="4.5" width="8" height="6.4" rx="1"/><rect x="13" y="4.5" width="8" height="6.4" rx="1"/><rect x="3" y="13.1" width="8" height="6.4" rx="1"/><rect x="13" y="13.1" width="8" height="6.4" rx="1"/>',
  make: (app, x, y) => ({ k: 'bat', x, y, l: 60, w: 40, a: 0, mw: app.d.battery.mw || 50, mwh: (app.d.battery.mw || 50) * (app.d.battery.h || 4) }),
  fields: (F, q, app) => { const inv = app.d.items.filter(i => i.k === 'inv' && i.of === q.id), n = app.F.num; return F.group('Battery', F.row(F.num('mw', 'Power', { unit: 'MW', min: 0.1 }), F.num('mwh', 'Energy', { unit: 'MWh', min: 0.1 })), `<div class="fk-kvs">${F.kv('Runs for', n(q.mwh / q.mw, 1) + ' h')}${F.kv('Its inverters', inv.length ? n(inv.reduce((s, i) => s + (i.mw || 0), 0), 1) + ' MW' : 'Counted with it')}</div>`) + F.group('Yard', F.row(F.num('l', 'Length', { unit: 'm', min: 5 }), F.num('w', 'Width', { unit: 'm', min: 5 })), F.row(F.num('a', 'Turned', { unit: '°' }), F.num('z', 'Level', { unit: 'm', blank: 'Balanced' }))); },
  checks: (app, q, name) => { const inv = app.d.items.filter(i => i.k === 'inv' && i.of === q.id), s = inv.reduce((a, i) => a + (i.mw || 0), 0); return inv.length && s < q.mw - 1e-6 ? { kind: 'warn', title: name, text: `Its inverters pass ${app.F.num(s, 1)} of its ${app.F.num(q.mw, 1)} MW.` } : null; },
};
