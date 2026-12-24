// What _ref/report-check.mjs needs to know about Valuate Everything's report.
import { grp, sum } from './_lib.mjs';

// A made-up market in the page: the columns, the rows and the items, put through the tool's own state.
export default {
  run: 'valuateBtn',
  ready: () => !!window.__VE && !document.body.classList.contains('is-stale') && document.getElementById('valuateBtn').disabled,
  before: () => { localStorage.setItem('abt:ctrl:/valuateeverything/', '1'); },
  // The page's chart is not what the report draws, so Plotly is answered as in the tool's own audit.
  net: async page => {
    await page.route('**/plotly*.js', r => r.fulfill({ contentType: 'application/javascript', body: 'window.Plotly={react:function(d){return Promise.resolve(d);},relayout:function(){return Promise.resolve();}};' }));
    await page.route(/googletagmanager|googlesyndication|buymeacoffee|jsdelivr/, r => r.fulfill({ contentType: 'application/javascript', body: '' }));
  },
  engine: /Plotly|KaTeX|pivot|Gaussian|normal equations|browser|Quick Start|click|slider|GitHub/i,
  move: { id: 'model', to: 'log' },
  runs: {
    camry: { preset: 'camry' }, house: { preset: 'house' }, camera: { preset: 'camera' }, hotel: { preset: 'hotel' },
    // The four models, and the chart in 3D or held at an item.
    'log, held at an item': { preset: 'camry', set: { model: 'log' }, code: () => { const s = __VE.state; s.chart = { x: 'c2', y: 'c3', hold: 'item:1' }; __VE.state = s; } },
    'ridge, 3D, high inflation': { preset: 'house', set: { model: 'ridge', lambda: '1', inflation: '10', viewDim: '3d' } },
    'quadratic, no inflation': { preset: 'house', set: { model: 'quadratic', inflation: '0' } },
    // Nothing to price: the report is of the model alone, on a Yes/No.
    'no items': { preset: 'hotel', code: () => { const s = __VE.state; s.items = []; s.chart = { x: 'c5', y: '', hold: 'mean' }; __VE.state = s; } },
    'one item, too dear': { preset: 'camera', code: () => { const s = __VE.state; s.items = [{ name: 'A7 III, as new', asking: '1900', vals: { c2: '2018', c3: '400', c4: true, c5: true } }]; __VE.state = s; } },
    'all above, a tie, one far out': { preset: 'camry', code: () => { const s = __VE.state;
      s.items = [{ name: '2021 Ascent Sport, 52,771 km', asking: '36000', vals: { c2: '2021', c3: '52771', c4: true } }, { name: '2021 Ascent Sport, the blue one', asking: '36100', vals: { c2: '2021', c3: '52771', c4: true } },
        { name: 'High mileage taxi', asking: '45000', vals: { c2: '2012', c3: '420000', c4: false } }]; __VE.state = s; } },
    // Names of any length, items with a hole in them, cells that cannot be read, no data year, cents.
    'untidy, small prices': { preset: 'camry', set: { itemWhat: '' }, code: () => {
      const rows = [[3.2, 250, 'Yes', 1, 'a'], [2.9, 250, 'No', 1, ''], [5.4, 500, 'Yes', 1, 'b'], [4.75, 500, 'No', 1, ''], [6.1, 500, 'Yes', 1, ''], ['', 500, 'Yes', 1, ''], [8.8, 1000, 'Yes', 1, ''], [7.9, 1000, 'No', 1, 'c'], [3.35, 'n/a', 'No', 1, '']];
      __VE.state = { columns: [{ id: 'c1', name: 'Price', type: 'price', unit: '' }, { id: 'c2', name: 'Net weight of the beans in the bag, without any packaging', type: 'number', unit: 'g' }, { id: 'c3', name: 'Organic', type: 'bool', unit: '' }, { id: 'c4', name: 'Roasters', type: 'number', unit: '' }, { id: 'c5', name: 'Note', type: 'ignore', unit: '' }],
        rows, items: [{ name: 'Single-origin arabica beans from the Gayo highlands, medium roast, whole beans', asking: '4.1', vals: { c2: '500', c3: true, c4: '1' } }, { name: 'House blend', asking: '', vals: { c2: '1000', c4: '1' } }, { name: 'Mystery bag', asking: '3', vals: { c4: '1' } }], chart: { x: 'c2', y: '', hold: 'mean' } }; } },
    // Many features and items, large money, a feature that hardly counts.
    'many features, large money': { preset: 'camry', set: { currency: 'Rp', itemWhat: 'Rumah di Bekasi' }, code: () => {
      let q = 7; const rnd = () => (q = (q * 16807) % 2147483647) / 2147483647, F = ['Land', 'Floor area', 'Bedrooms', 'Bathrooms', 'Storeys', 'Carport', 'Distance to toll gate', 'Road width', 'Power'], rows = [];
      for (let i = 0; i < 64; i++) { const v = [60 + Math.round(rnd() * 200), 36 + Math.round(rnd() * 200), 2 + Math.floor(rnd() * 4), 1 + Math.floor(rnd() * 3), 1 + Math.floor(rnd() * 2), Math.floor(rnd() * 3), +(0.5 + rnd() * 9).toFixed(1), 4 + Math.floor(rnd() * 6), [1300, 2200, 3500][Math.floor(rnd() * 3)]];
        rows.push([Math.round((3e8 + v[0] * 6e6 + v[1] * 4e6 + v[4] * 9e7 - v[6] * 2.5e7 + (rnd() - 0.5) * 4e8) / 1e6) * 1e6].concat(v, [2024 + Math.floor(rnd() * 3)])); }
      __VE.state = { columns: [{ id: 'c1', name: 'Price', type: 'price', unit: 'IDR' }].concat(F.map((n, i) => ({ id: 'c' + (i + 2), name: n, type: 'number', unit: ['m²', 'm²', '', '', '', '', 'km', 'm', 'VA'][i] })), [{ id: 'c11', name: 'Data year', type: 'datayear', unit: '' }]), rows,
        items: [1, 2, 3, 4, 5, 6].map(k => ({ name: 'House ' + k, asking: String(Math.round(1.15e9 + k * 1.4e8)), vals: { c2: String(80 + k * 25), c3: String(70 + k * 20), c4: '3', c5: '2', c6: '2', c7: '1', c8: String(k), c9: '6', c10: '2200' } })), chart: { x: 'c2', y: '', hold: 'mean' } }; } },
    // Two listings to the term and an exact rule: no error to read a gap against.
    'an exact fit, one feature': { preset: 'camry', code: () => { __VE.state = { columns: [{ id: 'c1', name: 'Price', type: 'price', unit: 'AUD' }, { id: 'c2', name: 'Size', type: 'number', unit: 'm²' }], rows: [[100, 1], [200, 2], [300, 3], [400, 4]].map(r => r.map(String)),
      items: [{ name: 'Plot A', asking: '230', vals: { c2: '2.5' } }, { name: 'Plot B', asking: '350', vals: { c2: '3.5' } }], chart: { x: 'c2', y: '', hold: 'mean' } }; } }
  },
  open: k => __VE.applyQuickStart(k),
  go: () => { document.getElementById('valuateBtn').click(); },
  // The answer's own numbers, read here and worked with here.
  take: () => { const r = __VE.compute(), m = r.model, dated = r.o.dated; return { sym: r.o.sym, log: m.model === 'log', n: m.n, k: m.k, today: r.prep.price.map((p, i) => p * Math.pow(1 + r.o.inflation, r.o.year - r.prep.dataYear[i])), fit: m.fitted, row: r.prep.row, dated,
    items: r.items.filter(q => !q.incomplete && !q.bad).map(q => ({ name: q.name, fair: m.predict(q.vec), ask: Number(__VE.state.items[q.k].asking) || null })) }; },
  facts: d => {
    const out = [], avg = sum(d.today) / d.n, dp = avg < 100 ? 2 : 0, mon = v => d.sym + grp(Math.abs(v), dp), miss = d.today.map((p, i) => p - d.fit[i]);
    const sse = sum(miss.map(v => v * v)), sst = sum(d.today.map(p => (p - avg) ** 2)), dof = d.n - d.k - 1, rmse = Math.sqrt(sse / (dof > 0 ? dof : d.n)), exact = rmse < 1e-6 * avg;
    const short = v => Math.abs(v) >= 1e7 ? null : mon(v);
    out.push([5, 'the fit', 'Model fit (R²) ' + (1 - sse / sst).toFixed(2)], [5, 'the listings and terms', d.n + ' listings, ' + d.k + ' term']);
    if (short(rmse)) out.push([5, 'the typical error', 'Typical error ' + mon(rmse)]);
    if (!exact) { const k = miss.map(Math.abs).indexOf(Math.max(...miss.map(Math.abs))); const off = d.log ? miss.map((v, i) => v / d.fit[i]) : miss, j = d.log ? off.map(Math.abs).indexOf(Math.max(...off.map(Math.abs))) : k;
      out.push([5, 'the largest miss', 'furthest from the line is row ' + d.row[j] + ', ' + (d.log ? grp(Math.abs(100 * off[j]), Math.abs(off[j]) < 0.995 ? 1 : 0) + '%' : mon(miss[k])) + (off[j] > 0 ? ' above' : ' below')]);
      const s = d.log ? Math.sqrt(sum(d.today.map((p, i) => Math.log(p / d.fit[i]) ** 2)) / (dof > 0 ? dof : d.n)) : 0, near = d.today.filter((p, i) => d.log ? Math.abs(Math.log(p / d.fit[i])) <= s : Math.abs(miss[i]) <= rmse).length; out.push([5, 'how many lie within one error', near === d.n ? /All \S+ listings lie within/ : new RegExp('Of the \\S+ listings, ' + (['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'][near] || near) + ' lie')]); }
    const A = d.items.filter(q => q.ask).map(q => ({ ...q, g: q.ask / q.fair - 1 })).sort((a, b) => a.g - b.g), b = A[0], first = s => s.split(/, /)[0];
    if (b) {
      const p = grp(Math.abs(100 * b.g), 1) + '%', tie = A[1] && A[1].g - b.g < 0.005;
      out.push([5, 'the best value', (A.length === 1 ? 'Gap to the fair price ' : b.g < 0.01 ? 'Best value ' : 'Closest to its fair price ') + (b.g < 0 ? '−' : '+') + p]);
      if (Math.abs(b.g) >= 0.01) out.push([1, 'the best gap', new RegExp('\\((' + (Math.abs(b.g) < 0.0995 ? p.replace('.', '\\.') : Math.round(Math.abs(100 * b.g)) + '%') + ')\\) (less|more|below|above)')]);
      if (A.length > 1 && !tie) out.push([1, 'which one it is', new RegExp((b.g < 0.01 ? '(better|best) buy[^.]* is (the )?' : 'The closest is (the )?') + first(b.name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))]);
      if (short(b.fair)) out.push([5, 'its fair price', 'Fair price ' + mon(b.fair)]);
    }
    return out;
  }
};
