/* Fence and gate: a closed line, its gate at the first point */
export default {
  id: 'fence-and-gate', k: 'fence', cat: 'site', name: 'Fence and gate', words: 'perimeter security gate', place: 'area',
  icon: '<path d="M3 9h18M3 15h18M6 5v14M12 5v14M18 5v14"/>',
  make: (app, p) => ({ k: 'fence', p }),
  fields: (F, q, app) => F.group('Fence', F.row(F.num('gate', 'Gate', { unit: 'm', min: 1, max: 30, blank: 6 }), F.num('h', 'Height', { unit: 'm', min: 0.5, max: 6, blank: 2.4 })), `<div class="fk-kvs">${F.kv('Length', app.F.num(app.lengthOf(q)) + ' m')}${F.kv('Encloses', app.F.num(app.areaOf(q) / 1e4, 2) + ' ha')}</div>`),
};
