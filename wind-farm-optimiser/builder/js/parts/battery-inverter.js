/* Battery inverter: caps the MW of the yard it serves */
export default {
  id: 'battery-inverter', k: 'inv', cat: 'batt', name: 'Battery inverter', words: 'pcs converter mw bess', place: 'point', size: [12, 3],
  icon: '<rect x="3.5" y="5.5" width="17" height="13" rx="1.5"/><path d="M7.5 12c1.5-3.6 3-3.6 4.5 0s3 3.6 4.5 0"/>',
  make: (app, x, y) => { const b = app.nearest(x, y, 'bat'); return { k: 'inv', x, y, mw: 5, of: b ? b.id : null }; },
  fields: (F, q, app) => F.group('Inverter', F.row(F.num('mw', 'Power', { unit: 'MW', min: 0.1 }), F.pick('of', 'Battery', [['', 'None'], ...app.named('bat')], { t: 'num' }))),
  checks: (app, q, name) => (q.of && app.item(q.of) ? null : { kind: 'warn', title: name, text: 'Serves no battery yard.' }),
};
