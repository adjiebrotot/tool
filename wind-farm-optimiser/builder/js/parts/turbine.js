/* Wind turbine: its place, type and hub height, with the crane pad and foundation it stands with */
export const fields = (F, q, app) => {
  const T = app.E.types(), rec = app.E.typeOf(q), H = app.E.hubOf(q), tip = H + rec.rotor / 2, o = app.F;
  return F.group('Turbine',
    F.pick('t', 'Type', T.map(t => [t.id, t.name]).map(t => (t[0] === app.d.tech.type ? ['', t[1]] : t))),
    F.seg('ownH', 'Hub height', [[false, 'As the farm, ' + o.short(app.E.farmHub(), 1) + ' m'], [true, 'Its own']], { t: 'bool' }),
    q.H ? F.num('H', 'Hub height, this turbine', { unit: 'm', min: 40, max: 250 }) : '',
    `<div class="fk-kvs">${F.kv('Tip above ground', o.num(tip, 1) + ' m, limit ' + o.short(app.d.tip, 1))}</div>`);
};
export default {
  id: 'wind-turbine', k: 'wt', cat: 'turb', name: 'Wind turbine', words: 'hub height rotor blade tower wtg power curve mw generator', place: 'point',
  icon: '<circle cx="12" cy="8.5" r="1.5"/><path d="M12 7V2M13.3 9.3l4.2 2.6M10.7 9.3 6.5 11.9M12 10v11M9 21h6"/>',
  make: (app, x, y) => ({ k: 'wt', x, y }), fields,
};
