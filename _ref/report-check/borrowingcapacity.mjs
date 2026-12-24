// What _ref/report-check.mjs needs to know about the Borrowing Capacity report.
import { grp } from './_lib.mjs';

/* ---- The tool's arithmetic, by code of its own ---- */
const annuity = (pmt, i, n) => { if (pmt <= 0) return 0; if (!i) return pmt * n; let a = 0, b = pmt * n; for (let k = 0; k < 200; k++) { const m = (a + b) / 2; if (m * i / (1 - (1 + i) ** -n) > pmt) b = m; else a = m; } return a; };

// Fields by their ids, the segmented views by their buttons, then one input event to read it all.
const put = (fields, views) => new Function('(' + ((f, v) => {
  for (const [g, val] of Object.entries(v)) document.querySelector('#' + g + ' [data-val="' + val + '"]').click();
  for (const [id, val] of Object.entries(f)) { const e = document.getElementById(id); if (e.type === 'checkbox') e.checked = val; else e.value = val; }
  document.querySelector('.controls').dispatchEvent(new Event('change', { bubbles: true }));
}) + ')(' + JSON.stringify(fields) + ',' + JSON.stringify(views || {}) + ')');

export default {
  run: null,
  ready: () => !!window.__BC && !!document.getElementById('verdict').textContent.trim() && !document.getElementById('reportBtn').hidden,
  before: () => { localStorage.setItem('abt:ctrl:/borrowingcapacity/', '1'); localStorage.setItem('bc-tour-v4-seen', '1'); },
  cites: { geoff: ['Prudential', 'Expenditure Measure'], 'no income': [null, 'Taxation Office'], 'high DTI, low rates': [null, 'Prudential'] },
  engine: /Chart\.js|browser|Quick Start|click|slider|hover|GitHub|bisection/i,
  move: { id: 'incSimple', to: '150,000' },
  open: k => { document.querySelector('.quick-start-btn[data-preset="' + k + '"]').click(); },
  runs: {
    couple: { preset: 'couple' }, 'finance-bro': { preset: 'finance-bro' }, geoff: { preset: 'geoff' }, 'first-home': { preset: 'first-home' }, tradie: { preset: 'tradie' },
    // The deposit is the cap: the same buyer without the insurance.
    'first-home, no LMI': { preset: 'first-home', code: put({ lmiCap: false }) },
    'no income': { preset: 'geoff', code: put({ incSimple: '0' }) },
    'all to debts, investor, no price': { preset: 'geoff', code: put({ price: '0', occupancy: 'investor', rentBoard: '4,500', nsrMin: '1.1', hasSupport: true, csOut: '1,500' }) },
    'savings under costs, strict DTI': { preset: 'couple', code: put({ savings: '40,000', dtiCap: '3', hasCard: false, newPropCosts: '0' }) },
    'cheap home, LVR binds, NSR fails': { preset: 'finance-bro', code: put({ price: '600,000', savings: '2,000,000' }) },
    'tie of LVR and deposit': { preset: 'geoff', code: put({ price: '500,000', depositMode: 'pct', depositPct: '20' }) },
    'everything on': { preset: 'couple', code: put({ incPayg: '120,000', incOvertime: '8,000', incBonus: '12,000', incAllow: '3,000', incCasual: '6,000', hasInvest: true, incRent: '26,000', ipCash: '34,000', ipDep: '6,000', incDiv: '4,000', ipOut: '400',
      hasGov: true, incFtb: '5,000', incPension: '2,000', incCsIn: '3,000', privHealth: false, helpMode: 'commitment', deps: '3', city: 'Gold Coast', incSplit: '30',
      hasHomeLoan: true, olBal: '380,000', olType: 'io', hasPersonal: true, persRepay: '600', persBal: '20,000', hasBnpl: true, bnplRepay: '120', bnplLimit: '2,000', hasRefi: true, refiRepay: '600', refiBal: '20,000',
      hasIo: true, newIo: '5', floorRate: '9', lmiCap: true }, { incModeGroup: 'detailed', debtsModeGroup: 'detailed', loanModeGroup: 'detailed', capsModeGroup: 'detailed' }) },
    'high DTI, low rates': { preset: 'geoff', code: put({ prodRate: '1', buffer: '0', floorRate: '0', dtiCap: '9', umiReq: '0', declaredExp: '0', hasCard: false, newPropCosts: '0', price: '2,000,000', savings: '1,500,000' }, { loanModeGroup: 'detailed', capsModeGroup: 'detailed' }) }
  },
  take: () => { const p = __BC.readInputs(), r = __BC.compute(p); return { p, net: r.netMonthly, living: r.living, commit: r.commitments, assessRate: r.assessRate, n: r.nMonths, lmi: r.lmiFactor, gross: r.grossUnshaded, assessable: r.grossAssessable, debt: r.existingDebt, duty: r.stampDuty }; },
  facts: d => {
    const p = d.p, money = v => '$' + grp(Math.round(Math.abs(v))), priced = p.price > 0, avail = p.depositMode === 'pct' ? p.price * p.depositPct / 100 : p.savings - d.duty - p.otherCosts, lvr = p.lvrMax / 100;
    const serv = annuity(d.net - d.living - d.commit - p.umiReq, d.assessRate / 1200, d.n) / d.lmi;
    const caps = { 'Serviceability': serv, 'Debt to income': Math.max(0, p.dtiCap * (p.dtiBasis === 'assessable' ? d.assessable : d.gross) - d.debt) };
    if (priced) { caps['Loan to value'] = lvr * Math.min(p.price, p.valuation); caps.Deposit = Math.max(0, avail) * lvr / (1 - lvr); }
    let C = Math.min(...Object.values(caps)); if (C < 1) C = 0;
    const out = [[5, 'the capacity', 'Borrowing capacity ' + money(C)]];
    const next = Object.values(caps).filter(v => v - C >= 0.5).sort((x, y) => x - y)[0];
    if (next && Object.values(caps).filter(v => v - C < 0.5).length === 1) out.push([5, 'the next limit', 'next limit ' + money(next)]);
    const bind = Object.keys(caps).find(k => caps[k] - C < 0.5 || (!C && caps[k] < 1)); out.push([5, 'the binding cap', 'Binding constraint ' + bind]);
    if (priced) {
      out.push([5, 'the price within reach', 'Max purchase price ' + money(Math.max(0, C + avail))]);
      const short = p.price - C - avail;
      if (C && avail >= 0.5) out.push([1, 'how it stands against the price', short > 0.5 ? / short of the \$/ : short > -0.5 ? /nothing to spare/ : / more than the \$/]);
    }
    if (!C) out.push([1, 'that nothing is lent', 'The answer is nothing']);
    else { const near = +C.toPrecision(C >= 1e5 ? 3 : 2); out.push([1, 'the rounded capacity', near >= 1e6 ? '$' + +(near / 1e6).toFixed(2) + ' million' : '$' + grp(near)]); }
    return out;
  }
};
