/* Access road: drawn by hand beside the ones the tool lays to every turbine */
export default {
  id: 'access-road', k: 'road', cat: 'earth', name: 'Access road', words: 'track strip climb bend width', place: 'line',
  icon: '<path d="M8 3 4.5 21M16 3l3.5 18M12 4v3M12 10.5v3M12 17v3"/>',
  make: (app, p) => ({ k: 'road', p }),
  fields: (F, q, app) => { const r = app.handOf(q), n = app.F.num; return F.group('Road', F.row(F.num('w', 'Width', { unit: 'm', min: 2, max: 30, blank: app.d.road.w }), F.num('climb', 'Steepest', { unit: '%', min: 1, max: 30, blank: app.d.road.climb })), F.num('bend', 'Tightest bend', { unit: 'm', min: 5, blank: app.d.road.bend }), `<div class="fk-kvs">${F.kv('Length', n(app.lengthOf(q)) + ' m')}${r ? F.kv('Climbs up to', n(r.steep, 1) + '%') : ''}</div>`); },
  checks: (app, q, name) => { const r = app.handOf(q), c = q.climb || app.d.road.climb; return r && r.steep > c + 0.05 ? { kind: 'bad', title: name, text: `Climbs ${app.F.num(r.steep, 1)}%, above its ${c}%.` } : null; },
};
