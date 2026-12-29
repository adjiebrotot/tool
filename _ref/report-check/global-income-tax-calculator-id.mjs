// What _ref/report-check.mjs needs to know about the Indonesian Global Income Tax Calculator report: the same runs as
// global-income-tax-calculator.mjs, typed the way the Indonesian page takes figures (120.000).
import { grpId } from './_lib.mjs';
import { flowFacts } from './_income-tax.mjs';

// One job per entry, typed into the form; the jobs after the first are added with + Tambah pekerjaan.
const jobs = (list, view = {}) => new Function(`const list = ${JSON.stringify(list)}, view = ${JSON.stringify(view)};
  const put = (id, v) => { const e = document.getElementById(id); if (e.type === 'checkbox') e.checked = v; else e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); };
  while (window.__GSC.JOBS().length > 1) window.__GSC.removeJob(1);
  list.forEach((job, i) => { if (i) window.__GSC.addJob(); for (const k of ['country', 'dir', 'period', ...Object.keys(job)]) if (k in job) put(k, job[k]); });
  put('dispCur', view.cur || 'local'); put('dispPer', view.per || 'year'); if (view.measure) put('chartMeasure', view.measure);`);
const au = { country: 'AU', amount: '120.000', period: 'yearly', dir: 'gross' };

export default {
  tool: 'global-income-tax-calculator/id',
  ready: () => !!(window.__GSC && window.Chart && document.getElementById('verdict').textContent.trim() && !document.getElementById('reportBtn').hidden),
  before: () => { localStorage.setItem('gitc-id-tour-v2-seen', '1'); localStorage.setItem('abt:ctrl:/global-income-tax-calculator/id/', '1'); },
  run: null,
  cites: { europe: ['ExchangeRate'], 'one job': ['Taxation Office', 'ExchangeRate'] },
  engine: /browser|peramban|chart\.js|javascript|\bklik|kursor|slider|di layar|\btab\b|\bengine\b/i,
  move: { id: 'amount', to: '190.000' },
  runs: {
    asia: { preset: 'asia' }, europe: { preset: 'europe' }, us: { preset: 'us' }, net: { preset: 'net' }, family: { preset: 'family' },
    'one job': { preset: 'asia', code: jobs([au]) },
    'two equal jobs': { preset: 'asia', code: jobs([au, au]) },
    'net to gross': { preset: 'asia', code: jobs([{ country: 'ES', dir: 'net', amount: '4.500', period: 'monthly' }], { per: 'month' }) },
    'no income tax': { preset: 'asia', code: jobs([{ country: 'AE', amount: '600.000' }, { country: 'QA', amount: '600.000' }]) },
    'very high and very low': { preset: 'asia', code: jobs([{ country: 'GB', amount: '45.000.000' }, { country: 'GB', amount: '3.000' }]) },
    'non-resident': { preset: 'asia', code: jobs([{ country: 'AU', amount: '90.000', auRes: 'foreign' }, { country: 'SG', amount: '90.000', sgRes: 'nonres' }]) },
    'no pay beside a job': { preset: 'asia', code: jobs([au, { country: 'SG', amount: '0' }]) },
    'cash added to the pay': { preset: 'asia', code: jobs([{ country: 'IT', amount: '14.000' }, { country: 'CH', amount: '95.000' }]) },
    'more taken than paid': { preset: 'asia', code: jobs([{ country: 'JP', amount: '75.000' }]) },
    'four currencies and one not covered': { preset: 'asia', code: jobs([{ country: 'ID', amount: '900.000.000' }, { country: 'BE', amount: '12.000' }, { country: 'US', amount: '100.000', usState: 'TX' }, { country: 'NO', amount: '700.000' }], { cur: 'AUD', per: 'month', measure: 'amount' }) }
  },
  open: k => document.querySelector('.quick-start-btn[data-preset="' + k + '"]').click(),
  take: () => { const g = window.__GSC; const jobs = g.JOBS().map(j => g.compute(j)); return { per: document.getElementById('dispPer').value, cur: document.getElementById('dispCur').value, fx: window.GSCEngine.FX,
    flows: ToolReport.last.model.sections.flatMap(s => s.blocks).filter(b => b.t === 'fig' && b.pic.svg).map(b => b.pic.svg),
    jobs: jobs.map(r => r.notSupported ? null : { cur: r.cur, gross: r.gross, tax: r.incomeTax, social: r.social, other: r.other, benefit: r.benefit, net: r.net, lines: r.lines.filter(l => ['tax', 'social', 'other', 'benefit'].includes(l.kind)).map(l => [l.kind, l.amount]), target: r.solved ? r.target : null }) }; },
  // Take-home worked again from its parts, then the ranking, the lead and the shares.
  facts: d => {
    const out = [], div = d.per === 'month' ? 12 : 1, ok = d.jobs.filter(Boolean), paid = ok.filter(j => j.gross > 0);
    const curs = [...new Set(ok.map(j => j.cur))], cc = d.cur !== 'local' ? d.cur : curs.length === 1 ? curs[0] : 'USD', to = (v, a, b) => v / d.fx[a] * d.fx[b];
    const net = j => j.gross - j.tax - j.social - j.other, esc = s => s.replace(/[.]/g, '\\.'), num = v => grpId(Math.round(Math.abs(v)));
    // A figure as printed: whole, or in millions to three figures where it would run past its box.
    const cut = t => t.includes(',') ? t.replace(/,?0+$/, '') : t;
    const near = v => { const a = Math.abs(v), s = a >= 1e5 ? 10 ** (Math.floor(Math.log10(a)) - 2) : a >= 1000 ? 100 : a >= 100 ? 10 : a >= 10 ? 1 : 0.1; return Math.round(a / s) * s; };
    const short = v => { const n = near(v), u = n >= 1e12 ? [1e12, ' triliun'] : n >= 1e9 ? [1e9, ' miliar'] : n >= 1e6 ? [1e6, ' juta'] : null; return u ? cut(grpId(n / u[0], 2)) + u[1] : grpId(Math.round(n)); };
    const money = v => new RegExp('(?<![\\d.])(?:' + esc(num(v)) + '|' + esc(short(v)) + ')(?![\\d.]*\\d)');
    const same = paid.length > 1 && paid.every(j => JSON.stringify(j) === JSON.stringify(paid[0]));
    const allNet = !same && paid.length > 1 && paid.length === ok.length && paid.every(j => j.target !== null && Math.abs(to(j.target, j.cur, cc) - to(paid[0].target, paid[0].cur, cc)) < 1);
    paid.forEach(j => {
      const cur = d.cur === 'local' ? j.cur : d.cur;
      out.push([5, allNet ? 'the gross pay of a job' : 'take-home of a job, from its parts', money(to(allNet ? j.gross : net(j), j.cur, cur) / div)]);
      out.push([5, 'its share of gross', grpId(net(j) / j.gross * 100, 1).replace('-', '−') + '% ' + (allNet ? 'jadi gaji bersih' : 'dari gaji kotor')]);
    });
    if (paid.length > 1 && !same) {
      const of = j => to(allNet ? j.gross : net(j), j.cur, cc) / div, n = paid.map(of).sort((a, b) => allNet ? a - b : b - a), gap = Math.abs(n[0] - n[1]);
      out.push([1, allNet ? 'the least gross pay' : 'the most take-home', money(n[0])]);
      if (gap * div >= 0.5) out.push([1, 'the lead over the next', money(gap)], [5, 'the lead over the next, in full', new RegExp(esc(num(gap)) + '|' + esc(num(Math.round(Math.max(n[0], n[1])) - Math.round(Math.min(n[0], n[1])))))]);
      else out.push([1, 'that they are level', /sama/]);
      const keep = paid.map(j => net(j) / j.gross).sort((a, b) => b - a), pct = s => { const p = 100 * s; return grpId(p, (p > 0 && p < 1) || (p > 99 && p < 100) ? 1 : 0) + '%'; };
      if (keep[0] < 0.9999 || keep.at(-1) < 0.9999) out.push([1, 'the largest share kept', pct(keep[0])], [1, 'the smallest share kept', pct(keep.at(-1))]);
    } else if (paid.length) {
      const j = paid[0]; out.push([1, 'the pay the study is of', money((j.target !== null ? j.gross : net(j)) / div)]);
      if (j.gross - net(j) >= 0.5) out.push([1, 'what is taken from it', money((j.gross - net(j)) / div)]);
    }
    out.push(...flowFacts(same ? ok.slice(0, 1) : ok, d.flows));
    return out;
  }
};
