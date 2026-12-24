// What _ref/report-check.mjs needs to know about the Rent vs Own report. The facts are read off the page itself:
// the series of its own chart, its breakeven and starting-cash cards, not off the report's code.
import { writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { grp } from './_lib.mjs';
const KEEP = (process.argv.find(a => a.startsWith('--keep=')) || '').slice(7);
const set = (name, o, more = '') => new Function(`window.__run = ${JSON.stringify(name)}; const o = ${JSON.stringify(o)}; for (const k in o) { const e = document.getElementById(k); if (e.type === 'checkbox') e.checked = o[k]; else e.value = o[k]; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); } ${more}`);
const run = (name, o, more) => ({ code: set(name, o, more) });
// A Quick Start through the page's own link form. There are 158; these are one per money and market.
const PRESETS = ['perth/apt-2br', 'sydney/house-2br', 'jakarta/house-2br', 'london/apt-2br', 'singapore/apt-2br', 'tokyo/apt-2br', 'newyork/apt-2br', 'dubai/apt-2br'];
// Picked as a reader picks it: the city, then the home type.
const quick = sid => [sid.replace(/\W+/g, ' '), { code: `(async () => { window.__run = ${JSON.stringify(sid.replace(/\W+/g, ' '))}; const [city, type] = ${JSON.stringify(sid.split('/'))}, pause = () => new Promise(r => setTimeout(r, 200));
  const q = document.getElementById('qsCity'); q.focus(); q.value = window.RVO_QS.city(city).city; q.dispatchEvent(new Event('input', { bubbles: true })); await pause();
  const o = document.querySelector('#qsCityList .combo-opt[data-key="' + city + '"]'); o.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); o.click(); await pause();
  const t = document.getElementById('qsType'); t.value = type; t.dispatchEvent(new Event('change', { bubbles: true })); await pause(); })()` }];
// A Quick Start with one figure typed over.
const changed = (name, sid, sel, v) => ({ code: quick(sid)[1].code + `.then(() => { window.__run = ${JSON.stringify(name)}; const e = document.querySelector('${sel}'); e.value = '${v}'; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); })` });
// The Detailed mortgage, then its periods typed: [last year of the period, a rate] or [last year, low, high].
const periods = rows => `const put = (e, v) => { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); };
  document.querySelector('#mortgageModeGroup [data-val="detailed"]').click();
  const want = ${JSON.stringify(rows)}, all = () => document.querySelectorAll('#ratePeriodRows .rate-period-row');
  while (all().length < want.length) document.getElementById('addRatePeriod').click();
  want.forEach((w, i) => { put(all()[i].querySelector('.rp-type'), w.length > 2 ? 'floating' : 'fixed'); if (i < want.length - 1) put(all()[i].querySelector('.rp-to'), String(w[0]));
    (w.length > 2 ? ['.rp-min', '.rp-max'] : ['.rp-rate']).forEach((c, k) => put(all()[i].querySelector(c), String(w[k + 1]))); });`;

export default {
  ready: () => !!(window.RVO_QS && window.Chart && document.getElementById('kpiInitialCash').textContent.length > 1),
  before: () => { localStorage.setItem('rvo-tour-v5-seen', '1'); localStorage.setItem('abt:ctrl:/rentvsownhouse/', '1'); },
  run: null,
  // The sources of a Quick Start stand for its own figures alone: the home's kind, and none once the price is the reader's.
  cites: { 'perth apt 2br': ['attached dwellings', 'established houses'], 'sydney house 2br': ['Newtown 2BR houses', 'attached dwellings'], 'jakarta house 2br': ['BCA', 'condos|Colliers'], 'newyork apt 2br': ['Manhattan', 'Queens|Staten'], default: 0,
    'perth, the rate changed': ['REIWA', 'RBA|SQM|duty|fee increase'], 'perth, the price changed': 0, 'perth, the rent changed': 0, 'singapore, the rate changed': 0 },
  engine: /browser|chart\.js|javascript|\bclick|slider|on screen|engine\.js/i,
  move: { id: 'houseGrowth', to: '2' },
  runs: {
    ...Object.fromEntries(PRESETS.map(quick)),
    default: run('default', {}),
    ...Object.fromEntries([['perth, the rate changed', 'perth/apt-2br', '#mortgageRate', '7.77'], ['perth, the price changed', 'perth/apt-2br', '#propertyPrice', '701000'], ['perth, the rent changed', 'perth/apt-2br', '#rentAmount', '3210'], ['singapore, the rate changed', 'singapore/apt-2br', '#riskFreeRate', '1.11']]
      .map(([name, sid, sel, v]) => [name, changed(name, sid, sel, v)])),
    'never catches up': run('never catches up', { houseGrowth: '1', riskFreeRate: '8' }),
    'renting takes it back': run('renting takes it back', { houseGrowth: '3', riskFreeRate: '5', rentInflation: '3', ownOngoingInflation: '7', horizon: '60' }),
    'short loan, dear savings': run('short loan, dear savings', { houseGrowth: '3', riskFreeRate: '7.5', mortgageTerm: '10', rentInflation: '1', horizon: '60' }),
    'cash purchase': run('cash purchase', { downPaymentPct: '100', showReal: false }),
    'rent then buy': run('rent then buy', { rtbEnabled: true, rtbBuyYear: '7', horizon: '25' }),
    'five years': run('five years', { horizon: '5' }),
    'falling home': run('falling home', { houseGrowth: '-4', rentInflation: '0' }),
    'money of each year': run('money of each year', { showReal: false, monthlyBudget: '9000', monthlyBudgetIncrease: '3', initialCash: '300000' }),
    'no buying costs': run('no buying costs', { setupCost: '0', sellingCostPct: '0', rentOngoingCost: '0', ownOngoingCost: '0' }),
    'interest only and floating': run('interest only and floating', { mortgageTerm: '10', horizon: '20', initialCash: '1500000', monthlyBudget: '20000' }, periods([[3, 5.5], [10, 3, 9]]) + ` const io = document.querySelector('input[name="mortgageType"][value="io"]'); io.click();`),
    'floating decides it': run('floating decides it', { houseGrowth: '3.5' }, periods([[2, 5], [30, 2, 10]])),
    'rent free': run('rent free', { rentAmount: '0' })
  },
  take: () => {
    const ch = Chart.getChart(document.getElementById('chartCanvas')), lines = ch.data.datasets.filter(q => !q.isBand), $ = i => document.getElementById(i);
    return { run: window.__run, own: lines[0].data, rent: lines[1].data, rtb: lines[2] ? lines[2].data : null, cash: $('kpiInitialCash').textContent, breakeven: $('kpiBreakeven').textContent,
             budget: $('kpiBudgetRange').textContent, cur: $('currencySymbol').value, verdict: $('verdict').textContent.trim().replace(/\s+/g, ' '), diff: $('verdict').dataset.diff, years: +$('horizon').value,
             assumes: [...document.querySelectorAll('#assumptions li')].map(e => e.textContent) };
  },
  facts: d => {
    if (KEEP) { mkdirSync(KEEP, { recursive: true }); const r = a => a && a.map(Math.round); writeFileSync(join(KEEP, d.run.replace(/\W+/g, '-') + '.result.json'), JSON.stringify({ ...d, own: r(d.own), rent: r(d.rent), rtb: r(d.rtb) })); }
    const H = d.years, full = v => (v <= -0.5 ? '−' : '') + d.cur + grp(Math.abs(Math.round(v))), out = [];
    const own = d.own, rent = d.rent, gap = own[H] - rent[H];
    out.push([5, 'owning’s net equity at the end', full(own[H])], [5, 'renting’s net equity at the end', full(rent[H])], [1, 'the years', H + ' years']);
    if (d.rtb) out.push([5, 'Rent-Then-Buy’s net equity', full(d.rtb[H])]);
    if (gap > 0.5) out.push([1, 'that owning ends ahead', /Owning ends ahead/]); else if (gap < -0.5) out.push([1, 'that renting ends ahead', /Renting ends ahead/]); else out.push([1, 'that they end level', /level/]);
    // Every year the side ahead changes, from the page's own lines.
    let last = 0;
    own.forEach((v, y) => { const s = v - rent[y] > 0.5 ? 1 : v - rent[y] < -0.5 ? -1 : 0; if (!s) return; if (last && s !== last) out.push([5, 'the change of lead in year ' + y, new RegExp((s > 0 ? 'owning passes renting' : 'renting passes owning') + ' in year ' + y + '\\b', 'i')]); last = s; });
    if (gap < -0.5 && own.every((v, y) => v - rent[y] <= 0.5)) out.push([1, 'that owning never catches up', /never catches up/]);
    const top = Math.max(...own.map((v, y) => v - rent[y])), at = own.findIndex((v, y) => v - rent[y] === top);
    if (top >= 0.5) out.push([5, 'owning’s largest lead', new RegExp(full(top).replace('$', '\\$') + ' in year ' + at + '\\b')]);
    return out;
  }
};
