// What _ref/report-check.mjs needs to know about the Global Income Tax Calculator report.
import { grp, sum } from './_lib.mjs';
import { flowFacts } from './_income-tax.mjs';

// One job per entry, typed into the form; the jobs after the first are added with + Add job.
const jobs = (list, view = {}) => new Function(`const list = ${JSON.stringify(list)}, view = ${JSON.stringify(view)};
  const put = (id, v) => { const e = document.getElementById(id); if (e.type === 'checkbox') e.checked = v; else e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); };
  while (window.__GSC.JOBS().length > 1) window.__GSC.removeJob(1);
  list.forEach((job, i) => { if (i) window.__GSC.addJob(); for (const k of ['country', 'dir', 'period', ...Object.keys(job)]) if (k in job) put(k, job[k]); });
  put('dispCur', view.cur || 'local'); put('dispPer', view.per || 'year'); if (view.measure) put('chartMeasure', view.measure);`);
const au = { country: 'AU', amount: '120,000', period: 'annual', dir: 'gross' };

export default {
  ready: () => !!(window.__GSC && window.Chart && document.getElementById('verdict').textContent.trim() && !document.getElementById('reportBtn').hidden),
  before: () => { for (const k of ['gitc-tour-v2-seen']) localStorage.setItem(k, '1'); localStorage.setItem('abt:ctrl:/global-income-tax-calculator/', '1'); },
  run: null,
  cites: { europe: ['ExchangeRate'], 'one job': ['Taxation Office', 'ExchangeRate'] },
  engine: /browser|chart\.js|javascript|\bclick|slider|on screen|\bengine\b/i,
  move: { id: 'amount', to: '190,000' },
  runs: {
    asia: { preset: 'asia' }, europe: { preset: 'europe' }, us: { preset: 'us' }, net: { preset: 'net' }, family: { preset: 'family' },
    'one job': { preset: 'asia', code: jobs([au]) },
    'two equal jobs': { preset: 'asia', code: jobs([au, au]) },
    'net to gross': { preset: 'asia', code: jobs([{ country: 'ES', dir: 'net', amount: '4,500', period: 'monthly' }], { per: 'month' }) },
    'no income tax': { preset: 'asia', code: jobs([{ country: 'AE', amount: '600,000' }, { country: 'QA', amount: '600,000' }]) },
    'very high and very low': { preset: 'asia', code: jobs([{ country: 'GB', amount: '45,000,000' }, { country: 'GB', amount: '3,000' }]) },
    'non-resident': { preset: 'asia', code: jobs([{ country: 'AU', amount: '90,000', auRes: 'foreign' }, { country: 'SG', amount: '90,000', sgRes: 'nonres' }]) },
    'no pay beside a job': { preset: 'asia', code: jobs([au, { country: 'SG', amount: '0' }]) },
    'cash added to the pay': { preset: 'asia', code: jobs([{ country: 'IT', amount: '14,000' }, { country: 'CH', amount: '95,000' }]) },
    'more taken than paid': { preset: 'asia', code: jobs([{ country: 'JP', amount: '75,000' }]) },
    'four currencies and one not covered': { preset: 'asia', code: jobs([{ country: 'ID', amount: '900,000,000' }, { country: 'BE', amount: '12,000' }, { country: 'US', amount: '100,000', usState: 'TX' }, { country: 'NO', amount: '700,000' }], { cur: 'AUD', per: 'month', measure: 'amount' }) }
  },
  open: k => document.querySelector('.quick-start-btn[data-preset="' + k + '"]').click(),
  take: () => { const g = window.__GSC; const jobs = g.JOBS().map(j => g.compute(j)); return { per: document.getElementById('dispPer').value, cur: document.getElementById('dispCur').value, fx: window.GSCEngine.FX,
    flows: ToolReport.last.model.sections.flatMap(s => s.blocks).filter(b => b.t === 'fig' && b.pic.svg).map(b => b.pic.svg),
    jobs: jobs.map(r => r.notSupported ? null : { cur: r.cur, gross: r.gross, tax: r.incomeTax, social: r.social, other: r.other, benefit: r.benefit, net: r.net, lines: r.lines.filter(l => ['tax', 'social', 'other', 'benefit'].includes(l.kind)).map(l => [l.kind, l.amount]) }),
    cards: document.getElementById('compareWrap').textContent }; },
  // Take-home worked again from its parts, the ranking and the shares.
  facts: d => {
    const out = [], div = d.per === 'month' ? 12 : 1, ok = d.jobs.filter(Boolean);
    const curs = [...new Set(d.jobs.map((j, i) => j && j.cur).filter(Boolean))], cc = d.cur !== 'local' ? d.cur : curs.length === 1 ? curs[0] : 'USD';
    const to = (v, a, b) => v / d.fx[a] * d.fx[b];
    const shown = v => grp(Math.round(Math.abs(v)));
    ok.forEach((j, i) => {
      const net = j.gross - (j.tax + j.benefit) - j.social - j.other + j.benefit, cur = d.cur === 'local' ? j.cur : d.cur;
      out.push([5, 'take-home of a job, from its parts', shown(to(net, j.cur, cur) / div)]);
      if (j.gross > 0) out.push([5, 'its share of gross', (net / j.gross * 100).toFixed(1) + '%']);
    });
    const paid = ok.filter(j => j.gross > 0).map(j => ({ net: to(j.net, j.cur, cc) / div, gross: to(j.gross, j.cur, cc) / div }));
    if (paid.length > 1) {
      const n = paid.map(p => p.net).sort((a, b) => b - a), near = v => { const a = Math.abs(v), s = a >= 1e5 ? 10 ** (Math.floor(Math.log10(a)) - 2) : a >= 1000 ? 100 : a >= 100 ? 10 : a >= 10 ? 1 : 0.1; return grp(Math.round(Math.round(v / s) * s)); };
      const allNet = d.jobs.length === paid.length && paid.every(p => Math.abs(p.net - paid[0].net) < 2) && !paid.every(p => Math.abs(p.gross - paid[0].gross) < 1);
      if (allNet) out.push([1, 'the least gross pay', near(Math.min(...paid.map(p => p.gross)))]);
      else { out.push([1, 'the most take-home', near(n[0])]); if (n[0] - n[1] >= 1) out.push([1, 'the lead over the next', near(n[0] - n[1])]); else out.push([1, 'that they are level', /same|level/]); }
    }
    out.push(...flowFacts(ok, d.flows));
    return out;
  }
};
