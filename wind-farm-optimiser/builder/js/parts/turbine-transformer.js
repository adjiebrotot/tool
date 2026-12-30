/* Turbine transformer: stands by its turbine, on the crane pad's side */
export default {
  id: 'turbine-transformer', k: 'tx', cat: 'grid', name: 'Turbine transformer', words: 'mva step up unit gsu voltage', place: 'point', size: [6, 4],
  icon: '<circle cx="12" cy="9" r="4.6"/><circle cx="12" cy="15" r="4.6"/><path d="M12 4.4V1.8M12 19.6v2.6"/>',
  make: (app, x, y) => { const t = app.nearestTurbine(x, y); return { k: 'tx', x, y, mva: Math.ceil((t ? app.E.typeOf(t).mw : app.E.typeOf(null).mw) * 1.1 * 10) / 10, of: t ? t.id : null }; },
  fields: (F, q, app) => F.group('Transformer', F.row(F.num('mva', 'Rating', { unit: 'MVA', min: 0.1 }), F.pick('of', 'Turbine', [['', 'None'], ...app.turbNames()], { t: 'num' })), `<div class="fk-kvs">${F.kv('Voltage', (app.d.cable.kv || 33) + ' kV')}</div>`),
  checks: (app, q, name) => { const t = q.of && app.item(q.of); if (!t) return { kind: 'warn', title: name, text: 'Belongs to no turbine.' }; const mw = app.E.typeOf(t).mw; return q.mva < mw ? { kind: 'bad', title: name, text: `${q.mva} MVA is below its turbine's ${mw} MW.` } : null; },
};
