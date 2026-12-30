/* Medium voltage cable: a run drawn by hand, priced with the circuits */
export default {
  id: 'medium-voltage-cable', k: 'mv', cat: 'site', name: 'Medium voltage cable', words: 'mv circuit collector 33 kv trench', place: 'line',
  icon: '<path d="M3 18h5l7-11h6"/>',
  make: (app, p) => ({ k: 'mv', p }),
  fields: (F, q, app) => F.group('Cable', F.row(F.num('mw', 'Carries', { unit: 'MW', min: 0, blank: 'Not given' }), F.num('n', 'Circuits', { min: 1, max: 12, int: true, blank: 1 })), `<div class="fk-kvs">${F.kv('Length', app.F.num(app.lengthOf(q)) + ' m')}${F.kv('A circuit takes', app.F.num(app.d.cable.cap, 1) + ' MW')}</div>`),
  checks: (app, q, name) => (q.mw > app.d.cable.cap * (q.n || 1) ? { kind: 'bad', title: name, text: `Carries ${app.F.num(q.mw, 1)} MW, above ${app.F.num(app.d.cable.cap * (q.n || 1), 1)} MW.` } : null),
};
