/* Everything the Export menu and the Sheets tab hand over */
import { csv, num, save, short, slug, toast } from '../../../farm-kit/builder-shell.js';
import { item, names, own } from './state.js';
const FM = window.FarmMoney, FL = window.FarmLand, WF = window.WF;

export function create(app) {
  const file = () => slug(app.title()), d = () => app.d, ll = p => app.proj.inv(p[0], p[1]);
  const z = (x, y) => { const G = app.data.ground(); return G ? window.FarmHeights.at(G, x, y) : NaN; };
  /* What the layout is made of, as areas, lines and points in degrees */
  function things() {
    const N = names(d()), R = app.E.R, out = [], put = (name, kind, c, p) => out.push({ name, kind, c, p: p || {} });
    d().rings.forEach((r, i) => put(d().rings.length > 1 ? 'Boundary ' + (i + 1) : 'Boundary', 'area', r.map(ll), { layer: 'boundary' })); if (d().hub) put('Grid connection', 'point', [ll([d().hub.x, d().hub.y])], { layer: 'grid', mw: d().grid.mw, kv: d().grid.kv });
    own(d()).forEach(q => { const t = app.E.typeOf(q), e = app.E.eachOf(q.id), H = app.E.hubOf(q); put(N.get(q.id), 'point', [ll([q.x, q.y])], { layer: 'turbines', turbine: t.name, mw: t.mw, rotor_m: t.rotor, hub_m: H, tip_m: +(H + t.rotor / 2).toFixed(2), easting: q.x, northing: q.y, ground_m: +z(q.x, q.y).toFixed(2) || null, gwh: e && app.energyMode() === 'ok' ? +(e.e / 1000).toFixed(2) : null, wake_pct: e ? +(e.wake * 100).toFixed(2) : null }); });
    d().items.filter(q => q.k === 'wt' && q.ghost).forEach(q => put(N.get(q.id), 'point', [ll([q.x, q.y])], { layer: 'neighbour turbines' }));
    if (R) R.roads.forEach((r, i) => put('Road ' + (i + 1), 'line', r.path.map(ll), { layer: 'roads', circuit: r.circuit >= 0 ? 'C' + (r.circuit + 1) : null, length_m: Math.round(r.len), steepest_pct: +r.steep.toFixed(1) }));
    if (R) R.hand.forEach((r, i) => put('Drawn road ' + (i + 1), 'line', r.path.map(ll), { layer: 'roads', length_m: Math.round(r.len) }));
    if (R) R.pads.forEach((p, i) => { const a = p.ang * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); put('Crane pad ' + N.get(R.ids[i]), 'area', [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(k => ll([p.cx + k[0] * p.l / 2 * c - k[1] * p.w / 2 * s, p.cy + k[0] * p.l / 2 * s + k[1] * p.w / 2 * c])), { layer: 'pads', level_m: +p.level.toFixed(2) }); });
    d().items.forEach(q => { const p = app.part, nm = { home: 'Home', keep: 'Keep clear', mv: 'Cable', fence: 'Fence', mast: 'Wind mast', sw: 'Switching station', bat: 'Battery yard', inv: 'Battery inverter' }[q.k]; void p; if (nm) put(nm, q.k === 'mv' ? 'line' : q.p ? 'area' : 'point', (q.p || [[q.x, q.y]]).map(ll), { layer: nm.toLowerCase() }); });
    return out;
  }
  const X = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const A = {
    kml() {
      const co = (c, shut) => (shut ? c.concat([c[0]]) : c).map(p => p[1].toFixed(7) + ',' + p[0].toFixed(7) + ',0').join(' '), T = things(), layers = [...new Set(T.map(q => q.p.layer))];
      const mark = q => `<Placemark><name>${X(q.name)}</name>${`<ExtendedData>${Object.keys(q.p).filter(k => q.p[k] != null).map(k => `<Data name="${k}"><value>${X(q.p[k])}</value></Data>`).join('')}</ExtendedData>`}${q.kind === 'area' ? `<Polygon><outerBoundaryIs><LinearRing><coordinates>${co(q.c, true)}</coordinates></LinearRing></outerBoundaryIs></Polygon>` : q.kind === 'line' ? `<LineString><tessellate>1</tessellate><coordinates>${co(q.c)}</coordinates></LineString>` : `<Point><coordinates>${co(q.c)}</coordinates></Point>`}</Placemark>`;
      save(new Blob([`<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>${X(app.title())}</name>${layers.map(l => `<Folder><name>${X(l)}</name>${T.filter(q => q.p.layer === l).map(mark).join('')}</Folder>`).join('')}</Document></kml>`], { type: 'application/vnd.google-earth.kml+xml' }), file() + '-layout.kml');
    },
    geojson() { const r = p => [+p[1].toFixed(7), +p[0].toFixed(7)]; save(new Blob([JSON.stringify({ type: 'FeatureCollection', name: app.title(), features: things().map(q => ({ type: 'Feature', properties: { name: q.name, ...q.p }, geometry: q.kind === 'area' ? { type: 'Polygon', coordinates: [q.c.concat([q.c[0]]).map(r)] } : q.kind === 'line' ? { type: 'LineString', coordinates: q.c.map(r) } : { type: 'Point', coordinates: r(q.c[0]) } })) })], { type: 'application/geo+json' }), file() + '-layout.geojson'); },
    tables() { save(csv(tables()), file() + '-tables.csv'); },
    cash() { save(csv(cash()), file() + '-cash.csv'); },
  };
  const some = () => { if (app.E.R && app.E.R.n) return true; toast('No turbines yet.', 'warn'); return false; };
  function tables() {
    const R = app.E.R, N = names(d()), ok = app.energyMode() === 'ok', out = [['Turbine', 'Type', 'Easting, m', 'Northing, m', 'Latitude', 'Longitude', 'Ground, m', 'Hub height, m', 'Tip height, m', 'Circuit', 'Energy, GWh a year', 'Lost to wakes, %', 'Pad level, m', 'Pad cut, m³', 'Pad fill, m³']];
    own(d()).forEach(q => { const i = R.index.get(q.id), t = app.E.typeOf(q), H = app.E.hubOf(q), e = R.each[i], p = R.pads[i], g = ll([q.x, q.y]); out.push([N.get(q.id), t.name, q.x, q.y, g[0].toFixed(6), g[1].toFixed(6), num(z(q.x, q.y), 2), H, +(H + t.rotor / 2).toFixed(2), R.circuitOf[i] >= 0 ? 'C' + (R.circuitOf[i] + 1) : '', ok ? (e.e / 1000).toFixed(2) : '', (e.wake * 100).toFixed(2), p ? p.level.toFixed(2) : '', p ? Math.round(p.cut) : '', p ? Math.round(p.fill) : '']); });
    out.push([], ['Circuit', 'Turbines', 'Load, MW', 'Cable, m']); R.circuits.forEach((c, i) => out.push(['C' + (i + 1), c.turbs.map(k => N.get(R.ids[k])).join(' '), c.mw.toFixed(1), Math.round(c.own + c.trunk)]));
    out.push([], ['Cost', 'US$']); app.costs().forEach(c => out.push([c[0], Math.round(c[1])])); out.push(['Build', Math.round(R.usd)]);
    if (R.earth) out.push([], ['Soil', 'm³'], ['Cut', Math.round(R.earth.cut)], ['Fill', Math.round(R.earth.fill)], ['Brought in', Math.round(R.earth.bring)], ['Taken away', Math.round(R.earth.take)]);
    return out;
  }
  function cash() {
    const R = app.E.R, k = 1 + d().money.disc / 100, out = [['Year', 'Money in, US$', 'Money out, US$', 'Net, US$', 'Net in today’s money, US$', 'Running total, US$']], up = R.rev - R.years.reduce((s, y) => s + y.rev / k ** y.t, 0); let sum = 0;
    const row = (t, a, b) => { const pv = (a - b) / k ** t; sum += pv; out.push([t, Math.round(a), Math.round(b), Math.round(a - b), Math.round(pv), Math.round(sum)]); };
    row(0, up, R.usd); R.years.forEach((y, i) => row(y.t, y.rev, y.cost + (i === R.years.length - 1 ? R.close * k ** y.t : 0))); return out;
  }
  void short; void item; void FM; void FL; void WF;
  return { take: async what => {
    if (['tables', 'cash'].includes(what) && !some()) return; if (A[what]) { A[what](); return; }
    if (what === 'all') { if (!some()) return; for (const w of ['3d-png', 'plan-pdf', 'earth-pdf', 'yield-pdf', 'kml', 'tables']) { await app.take(w); await new Promise(r => setTimeout(r, 400)); } return; }
    const m = await import('./deliver.js'); if (!some()) return; await m.take(app, what);
  }, tables, cash, things };
}
