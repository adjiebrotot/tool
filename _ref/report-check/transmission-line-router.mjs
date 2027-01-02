// What _ref/report-check.mjs needs to know about the Transmission Line Optimal Router's report.
import { grp } from './_lib.mjs';
const km = m => m >= 999.5 ? grp(m / 1000, m >= 99950 ? 0 : 1) + ' km' : grp(m >= 10 ? Math.round(m / 10) * 10 : m) + ' m';
const money = (v, s) => { const a = Math.abs(v), u = a >= 999.5e6 ? [1e9, ' billion'] : a >= 999.5e3 ? [1e6, ' million'] : [1, ''], x = v / u[0]; return s + (u[1] ? (Math.abs(x) >= 9.95 ? grp(x) : x.toFixed(1).replace(/\.0$/, '')) + u[1] : grp(x)); };
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// A great-circle distance in metres, its own.
const gc = (a, b) => { const r = Math.PI / 180, h = Math.sin((b[0] - a[0]) * r / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin((b[1] - a[1]) * r / 2) ** 2; return 2 * 6371000 * Math.asin(Math.sqrt(h)); };
export default {
  ready: () => { const A = window.TLRApp; return !!(A && A.out && !A.running && !A.stale && document.getElementById('runBtn').getAttribute('aria-busy') === 'false'); },
  before: () => { localStorage.setItem('tlr-tour-v1-seen', '1'); localStorage.setItem('abt:ctrl:/transmission-line-router/', '1'); },
  // Nothing from the internet: blank map tiles, no elevation tiles, and an empty map from Overpass.
  net: async page => {
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
    await page.route(/tile\.openstreetmap\.org/, r => r.fulfill({ contentType: 'image/png', headers: { 'access-control-allow-origin': '*' }, body: png }));
    await page.route(/elevation-tiles|photon|nominatim/, r => r.abort());
    await page.route(/interpreter/, r => r.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"elements":[]}' }));
  },
  // The borders behind the locator are cited for the country drawn: BPS's for Indonesia, Natural Earth's elsewhere.
  cites: { hunter: ['Natural Earth', 'Badan Pusat Statistik'], java: ['Badan Pusat Statistik', 'Natural Earth'], 'forest avoided, flat': ['OpenStreetMap', 'Terrain'], 'a long line, no elevation': ['Natural Earth', 'Terrain'],
    'bunbury with towers': ['Terrain'], 'towers on flat cost': ['Terrain'], 'towers without elevation': ['Natural Earth', 'Terrain'] },
  engine: /pyorps|JavaScript|solver|browser|GitHub|GPU|run ?time/i,
  move: { id: 'approach', to: '420' },
  runs: {
    bunbury: { preset: 'bunbury' }, hunter: { preset: 'hunter' }, java: { preset: 'java' },
    'forest avoided, flat': { preset: 'bunbury', set: { avd_forest: true, slope: 'off' } },
    'nothing avoided': { preset: 'hunter', set: { avd_residential: false, avd_special: false, avd_protected: false, avd_building: false, maxSlope: '0', bendCost: '0' } },
    'a short hop': { preset: 'bunbury', set: { corridor: '0.5', approach: '0' }, code: () => { TLRApp.setEnd('start', -33.2500, 115.7300, 'North yard'); TLRApp.setEnd('finish', -33.2462, 115.7330, 'North yard'); } },
    'everything avoided': { preset: 'bunbury', set: { avd_open: true, avd_crop: true, avd_forest: true, avd_wetland: true, avd_water: true, avd_river: true, approach: '0', corridor: '1' } },
    'all free': { preset: 'hunter', set: { buildCost: '0', row: '0', bendCost: '0' } },
    'steep limits, clearance': { preset: 'java', set: { slopeRolling: '3', slopeHilly: '6', slopeMountain: '10', maxSlope: '14', clearance: '40' } },
    'dear bends, own land, long names': { preset: 'bunbury', set: { bendCost: '50,000,000', currency: '' }, code: () => {
      TLRApp.setEnd('start', -33.35077, 115.70126, 'Picton Zone Substation and 132 kV switchyard, South West Interconnected System'); TLRApp.setEnd('finish', -33.15301, 115.76628, '');
      TLRApp.setCustom([{ name: 'Mineral sands lease held by the Kemerton joint venture', factor: 1, price: 0, avoid: true, polys: [[[-33.27, 115.70], [-33.27, 115.79], [-33.24, 115.79], [-33.24, 115.70]]] }]); } },
    // With the towers: a plain line, one that needs the joint search, a cost on flat ground, limits no line keeps, few towers, and no elevation to stand them on.
    'bunbury with towers': { preset: 'bunbury', set: { towersOn: true } },
    'java with towers': { preset: 'java', set: { towersOn: true } },
    'towers on flat cost': { preset: 'hunter', set: { towersOn: true, slope: 'off', twWeight: '18', twSpanMax: '400' } },
    'towers too low': { preset: 'hunter', set: { towersOn: true, twHMin: '9', twHMax: '10', twHStep: '1' } },
    'a short hop with towers': { preset: 'bunbury', set: { towersOn: true, corridor: '0.5', approach: '0' }, code: () => { TLRApp.setEnd('start', -33.2500, 115.7300, 'North yard'); TLRApp.setEnd('finish', -33.2462, 115.7330, 'South yard'); } },
    'towers without elevation': { preset: 'bunbury', set: { towersOn: true, corridor: '1' }, code: () => { TLRApp.setEnd('start', -33.35, 115.95, 'Collie north'); TLRApp.setEnd('finish', -33.20, 116.00, 'Harvey east'); } },
    'a long line, no elevation': { preset: 'bunbury', set: { corridor: '1' }, code: () => { TLRApp.setEnd('start', -33.35, 115.95, 'Collie north'); TLRApp.setEnd('finish', -32.60, 116.10, 'Dwellingup'); } }
  },
  open: k => TLRApp.applyPreset(k, true), go: () => { TLRApp.run(); },
  take: () => { const o = TLRApp.out, p = TLRApp.params(), w = o.towers && o.towers.status === 'ok' ? o.towers : null; return { noTowers: !!o.towers && !w, over: o.overPart || 0,
    tw: w && { list: w.list.map(q => ({ x: q.x, kind: q.kind, cost: q.cost })), clear: Math.min(...w.spans.map(s => s.clear)), need: w.options.clear + w.options.margin, breaks: w.breaks.length },
    line: o.line, lineCost: o.lineCost, count: o.angles.count, bend: p.bendCost, row: p.row, sym: document.getElementById('currency').value,
    avoided: o.avoided || 0, savoided: o.coarse ? 0 : (o.straight.avoided || 0) - (w && o.terrain.steepStraight || 0), slength: o.straight.length, scost: o.straight.cost, coarse: !!o.coarse, byType: Array.from({ length: o.table.length }, (_, i) => o.byType[i] || 0), cust: o.table.length - TLR.LAND.length }; },
  // The length added up from the corners, the cost from its two parts.
  facts: d => {
    let len = 0; for (let i = 1; i < d.line.length; i++) len += gc(d.line[i - 1], d.line[i]);
    const cost = d.lineCost + (d.tw ? d.over : d.bend * d.count), out = [];
    // The corners are rounded to a tenth of a metre and measured on a plane: take the tool's own word to one decimal of a km.
    const L = len >= 999.5 ? new RegExp('\\b(' + [-0.05, 0, 0.05].map(k => esc(km(len * (1 + k / 100)))).join('|') + ')') : /\d+ m\b/;
    out.push([1, 'the route length', L], [5, 'the route length', L]);
    out.push([1, 'the estimated cost', money(cost, d.sym)], [5, 'the estimated cost', money(cost, d.sym)]);
    if (!d.coarse && d.savoided > 5 && d.avoided <= 5) out.push([1, 'that it goes round the avoided ground', /goes round all of that ground/]);
    if (d.avoided > 5) out.push([1, 'the avoided ground crossed', km(d.avoided) + ' of avoided ground'], [5, 'the avoided ground crossed', km(d.avoided)]);
    if (d.avoided <= 5) out.push([1, 'no crossing claimed', /^(?![\s\S]*still crosses)/]);
    out.push([1, 'the angle points', d.count ? /angle points?\b/ : /straight from end to end/]);
    if (!d.coarse && d.scost > cost * 1.006) out.push([1, 'that straight would cost more', /straight across would cost/]);
    if (!d.coarse && cost > d.scost * 1.006) out.push([1, 'that straight would be cheaper', /straight line would be cheaper/]);
    if (d.tw) {
      // The spans from the chainages, the towers' cost added up from the schedule.
      const L = d.tw.list, n = grp(L.length), tc = L.reduce((s, q) => s + q.cost, 0);
      out.push([1, 'the number of towers', new RegExp('stands on (' + n + '|two|three|four|five|six|seven|eight|nine|ten) towers, ' + grp((L[L.length - 1].x - L[0].x) / (L.length - 1)) + ' m apart')], [5, 'the number of towers', new RegExp('\\b' + n + '\\b')]);
      out.push([5, 'the towers’ cost', money(tc, d.sym)], [5, 'the lowest clearance', d.tw.clear.toFixed(1).replace('-', '−') + ' m']);
      out.push([1, d.tw.breaks ? 'the limits broken' : 'that every limit is kept', d.tw.breaks ? /No line was found that keeps every limit/ : /every tower keeps the limits/]);
      if (d.tw.breaks) out.push([5, 'the list of broken limits', /limits? broken/i]);
      out.push([3, 'no word that towers are left out', /^(?![\s\S]*Towers are not placed)/]);
    } else out.push([1, 'that no tower is placed', /No tower is placed/], [3, 'that no tower is placed', /Towers are not placed/]);
    return out;
  }
};
