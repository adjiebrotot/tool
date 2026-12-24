// What _ref/report-check.mjs needs to know about the Indonesian PPh 21 Pisah vs Gabung report: the same runs as
// pisahvsgabung.mjs, typed the way the Indonesian page takes figures (600.000.000).
// The page's own keys run the other way round: its pisahTax is Gabung Harta's tax, its gabungTax Pisah Harta's.
import { grpId, sum } from './_lib.mjs';
// An edited ladder, typed into the page's own editor: [the upper limit in Rp million or null, the rate in %] by bracket.
const ladder = rows => new Function(`const rows = ${JSON.stringify(rows)}; rows.forEach((r, i) => { const q = document.querySelectorAll('#bracketsContainer .bracket-row')[i].querySelectorAll('input'), put = (e, v) => { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); };
  put(q[q.length - 1], String(r[1])); if (r[0] !== null) put(document.querySelectorAll('#bracketsContainer .bracket-row')[i].querySelectorAll('input')[1], (r[0] * 1e6).toLocaleString('id-ID')); });`);
const each = o => new Function(`document.getElementById('modeBtnSplit').click(); const o = ${JSON.stringify(o)}; for (const k in o) { const e = document.getElementById(k); e.value = o[k]; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); }`);

export default {
  tool: 'pisahvsgabung/id',
  ready: () => !!(window.__PVG && window.Chart && document.getElementById('kpiPisah').textContent.startsWith('Rp')),
  before: () => { localStorage.setItem('pvg-id-tour-v4-seen', '1'); localStorage.setItem('abt:ctrl:/pisahvsgabung/id/', '1'); },
  run: null,
  cites: { even: ['168 Tahun 2023'], 'no biaya jabatan, shared deductions': ['101/PMK', '168 Tahun'], 'own allowances': ['168 Tahun', '101/PMK'], 'one flat rate': ['101/PMK', 'Harmonisasi'] },
  engine: /browser|peramban|chart\.js|javascript|\bklik|kursor|slider|di layar/i,
  move: { id: 'totalSalaryInput', to: '640.000.000' },
  runs: {
    even: { preset: 'even' }, single: { preset: 'single' }, double: { preset: 'double' },
    'wife alone': { preset: 'even', set: { splitPct: '100' } },
    'one small salary, near the crossover': { preset: 'even', set: { splitPct: '10', totalSalaryInput: '540.000.000', dependents: '2' } },
    'no tax': { preset: 'even', set: { totalSalaryInput: '90.000.000' } },
    'one bracket': { preset: 'even', set: { totalSalaryInput: '160.000.000' } },
    'deductions past a salary': { preset: 'even', code: each({ dependents: '3', husbandSalaryInput: '500.000.000', wifeSalaryInput: '12.000.000', husbandDeductionInput: '31.234.567', wifeDeductionInput: '15.000.000' }) },
    'no biaya jabatan, shared deductions': { preset: 'even', set: { biayaJabatan: false, deductionInput: '40.000.000', totalSalaryInput: '400.000.000', splitPct: '25' } },
    'own allowances': { preset: 'double', set: { ptkpSpouse: '120.000.000', ptkpBase: '60.000.000' } },
    'rates that rise and fall': { preset: 'double', code: ladder([[60, 5], [250, 30], [500, 10], [5000, 35], [null, 35]]) },
    'one flat rate': { preset: 'double', code: ladder([[60, 20], [250, 20], [500, 20], [5000, 20], [null, 20]]) },
    'above the range': { preset: 'double', code: each({ husbandSalaryInput: '39.123.456.789', wifeSalaryInput: '2.000.000.000' }) }
  },
  open: k => document.querySelector('.quick-start-btn[data-preset="' + k + '"]').click(),
  take: () => { const r = __PVG.computeModel(), S = __PVG.state(), c = r.summary.current; return { n: S.dependents, on: S.biayaJabatan, base: S.ptkpBase, k: S.ptkpMarried, i: S.ptkpSpouse, dep: S.ptkpDependent, bands: S.brackets.map(b => [b.to, b.rate]),
    h: c.husbandGross, w: c.wifeGross, dh: S.inputMode === 'individual' ? S.husbandDeduction : S.deduction * (1 - S.splitPct / 100), dw: S.inputMode === 'individual' ? S.wifeDeduction : S.deduction * S.splitPct / 100,
    said: [c.pisahTax, c.gabungTax], shown: ['kpiPisahRate', 'kpiGabungRate'].map(i => document.getElementById(i).textContent), cross: r.summary.crossover, rows: r.rows.map(q => [q.salary, q.pisahTax, q.gabungTax]) }; },
  // Both taxes from the salaries up, by the law as it reads and not by the page's own sums.
  facts: d => {
    const bj = g => d.on ? Math.min(0.05 * g, 6e6) : 0, net = (g, x) => Math.max(0, g - bj(g) - x), whole = v => v > 0 ? Math.floor((v + 1e-6) / 1000) * 1000 : 0;
    const tax = p => sum(d.bands.map(([to, r], i) => { const lo = i ? d.bands[i - 1][0] : 0; return p > lo ? (Math.min(p, to === null ? Infinity : to) - lo) * r : 0; }));
    const both = (h, w, round = whole) => { const a = net(h, d.dh), b = net(w, d.dw), K = d.base + d.k + d.n * d.dep; return [tax(round(a - K)) + tax(round(b - d.base)), tax(round(a + b - K - (b > 0 ? d.i : 0)))]; };
    const cut = t => t.includes(',') ? t.replace(/,?0+$/, '') : t, up = (v, k) => Math.round(v * 10 ** k + 1e-6) / 10 ** k;
    const [G, P] = both(d.h, d.w), gap = Math.abs(P - G), all = d.h + d.w, out = [], full = v => 'Rp ' + grpId(Math.round(v));
    const short = v => 'Rp ' + (v >= 999.95e6 ? cut(grpId(up(v / 1e9, 2), 2)) + ' miliar' : v >= 1e6 ? cut(grpId(up(v / 1e6, 1), 1)) + ' juta' : grpId(v % 100 ? Math.round(v / 1e3) * 1e3 : v));
    const big = Math.max(G, P) >= 1e10 || gap >= 1e9 ? short : full;
    out.push([5, 'the page’s two totals are these', Math.abs(G - d.said[0]) < 1 && Math.abs(P - d.said[1]) < 1 ? /./ : /(?!)/]);
    out.push([5, 'the tax under Gabung Harta', 'Gabung Harta ' + big(G) + ' ' + d.shown[0].match(/[\d,]+%/)[0]], [5, 'the tax under Pisah Harta', 'Pisah Harta ' + big(P) + ' ' + d.shown[1].match(/[\d,]+%/)[0]]);
    out.push([5, 'the effective rates the page shows, worked out again', d.shown.every((t, i) => Math.abs(parseFloat(t.match(/[\d,]+%/)[0].replace(',', '.')) - [G, P][i] / all * 100) < 0.0051) ? /./ : /(?!)/]);
    if (gap >= 1000) { const name = P > G ? 'Gabung Harta' : 'Pisah Harta'; out.push([1, 'which way costs less', new RegExp(name + ' (sedikit )?lebih hemat untuk rumah tangga ini')], [5, 'the saving', 'Penghematan ' + big(gap) + ' dengan ' + name], [1, 'the saving', short(gap) + ' per tahun']); }
    else out.push([1, 'that neither does', /tidak ada cara yang lebih hemat untuk rumah tangga ini|Pajak kedua cara hampir sama/i]);
    // The range the page draws, at every million: where the cheaper way changes, and the largest saving each way.
    const lo = d.rows[0][0], hi = d.rows.at(-1)[0], diff = m => { const [g, p] = both(m * 1e6 * d.h / all, m * 1e6 * d.w / all, v => Math.max(0, v)); return p - g; };
    const side = v => Math.abs(v) < 1000 ? 0 : Math.sign(v), run = Array.from({ length: hi - lo + 1 }, (_, i) => [lo + i, diff(lo + i)]), on = run.filter(r => side(r[1])), turns = on.slice(1).map((r, i) => [on[i], r]).filter(([p, q]) => side(p[1]) !== side(q[1]));
    const sal = m => m >= 999.5 ? cut(grpId(Math.round(m / 10) / 100, 2)) + ' miliar' : grpId(m) + ' juta', any = (a, b) => { const t = new Set(); for (let m = Math.floor(a); m <= Math.ceil(b); m++) t.add(sal(m)); return '(?:' + [...t].join('|').replace(/\./g, '\\.') + ')'; };
    for (const [p, q] of turns) out.push([5, 'the change of the cheaper way after ' + p[0], new RegExp('sekitar Rp ' + any(p[0], Math.min(q[0], p[0] + 8)))], [5, 'the start of the other way at ' + q[0], new RegExp('sekitar Rp ' + any(q[0] - 1, q[0]))]);
    if (turns.length === 1) out.push([1, 'where the cheaper way changes', new RegExp('cara yang lebih hemat berganti pada gaji rumah tangga sekitar Rp ' + any(q0(turns), turns[0][1][0]))]);
    if (d.cross && turns.length) out.push([5, 'the crossover the page shows, near one of these', turns.some(([p, q]) => d.cross > p[0] * 0.9 && d.cross < q[0] * 1.04 + 2) ? /./ : /(?!)/]);
    if (turns.length > 1) out.push([5, 'how often the cheaper way changes', 'berganti ' + ['', '', 'dua', 'tiga', 'empat', 'lima'][turns.length] + ' kali']);
    if (!turns.length) out.push([5, 'that the cheaper way never changes', on.length ? /tidak ada titik balik|kembali sama|sampai batas atas rentang yang dihitung/ : /berimpit pada setiap gaji/]);
    for (const s of [1, -1]) {
      const name = s > 0 ? 'Gabung Harta' : 'Pisah Harta'; let top = Math.max(...run.map(r => s * r[1]));
      if (top < 1000) { out.push([5, 'no saving with ' + name, new RegExp('^(?!.*Penghematan terbesar dengan ' + name + ')', 'i')]); continue; }
      const near = run.find(r => s * r[1] === top)[0];
      for (let m = Math.max(lo, near - 1); m <= Math.min(hi, near + 1); m += 0.0001) top = Math.max(top, s * diff(m));
      const said = [top, top + 1, Math.round(top / 100) * 100].map(v => short(Math.round(v)).replace(/\./g, '\\.'));
      out.push([5, 'the largest saving with ' + name, new RegExp('Penghematan terbesar dengan ' + name + ' adalah (sekitar )?(' + said.join('|') + ') per tahun', 'i')]);
    }
    return out;
  }
};
// The last salary at which the two still cost the same, or the one just before the change.
function q0(turns) { return turns[0][1][0] - 1; }
