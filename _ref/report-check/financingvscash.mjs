// What _ref/report-check.mjs needs to know about the Finance vs Cash report.
import { grp } from './_lib.mjs';

// A whole state, put in the way a scenario file puts it: the fields, the offers, what is swept.
const keyed = f => Object.fromEntries(Object.entries(f).map(([k, v]) => [(typeof v === 'boolean' ? 'c:' : 'v:') + k, v]));
const state = (fields, offers, vars) => new Function('__persist.load(' + JSON.stringify({ __fields: keyed(Object.assign({ purchaseCost: '20,000', availableCash: '30,000', baseRf: '4.5', rateConvention: 'nominal', optTarget: 'netBenefit', inflationToggle: false, inflationRate: '2.5', offerPricing: false, currencySymbol: '$', chartMetric: 'wealth', optMetric: 'netBenefit' }, fields)),
  __extra: Object.assign({ scenarios: offers, active: 0 }, vars ? { optimise: { vars } } : {}) }) + ')');
const loan = (name, financeRate, termPeriods, more) => Object.assign({ name, financeRate, termPeriods, freq: 'monthly', loanType: 'annuity' }, more);

/* ---- The tool's arithmetic, by code of its own ---- */
const PPY = { weekly: 52, fortnightly: 26, monthly: 12, yearly: 1 };
const pay = (b, r, n, left = 0) => r ? (b - left / (1 + r) ** n) * r / (1 - (1 + r) ** -n) : (b - left) / n;
const root = f => { let a = -0.5, b = 5; for (let i = 0; i < 200; i++) { const m = (a + b) / 2; if (f(m) > 0) b = m; else a = m; } return (a + b) / 2; };
function score(s, C, A, rf, conv, priced) {
  const m = PPY[s.freq], n = s.termPeriods, price = !priced ? C : s.priceType === 'amount' ? s.priceValue || C : C * (1 - (s.priceValue || 0) / 100), down = price * (s.downPaymentPct || 0) / 100, S = price - down;
  const share = s.feeType === 'pct', how = s.feeTreatment || 'upfront', f = s.feeAmt || 0, L = S <= 0 ? 0 : how === 'discount' && share ? S / (1 - f / 100) : how === 'upfront' ? S : S + (share ? S * f / 100 : f), fee = S <= 0 ? 0 : share ? (how === 'discount' ? L : S) * f / 100 : f, day = down + (how === 'upfront' ? fee : 0);
  if (day > A + 1e-9 || how === 'discount' && share && f >= 100) return null;
  const per = y => conv === 'nominal' ? y / 100 / m : (1 + y / 100) ** (1 / m) - 1, band = i => (s.ratePeriods || []).find(p => i <= p.toPeriod), at = i => per(s.rateMode === 'schedule' && band(i) ? (band(i).rate ?? (band(i).rateMin + band(i).rateMax) / 2) : s.financeRate), k = s.ioPeriods || 0, R = [];
  let b = L, kr = null, interest = 0;
  if (s.loanType === 'knownPayment') { kr = root(r => { let x = L; for (let i = 0; i < n; i++) x = x * (1 + r) - s.knownPayment; return x; }); }
  if (L > 0) for (let i = 1; i <= n; i++) {
    const r = kr ?? at(i), due = b * r, left = n - i + 1; let p;
    if (s.loanType === 'flat') p = L / n + L * r; else if (i === n) p = b + due;
    else if (s.loanType === 'knownPayment') p = s.knownPayment; else if (s.loanType === 'bullet') p = 0; else if (s.loanType === 'interestOnly') p = i <= k ? due : pay(b, r, left); else if (s.loanType === 'deferred') p = i <= k ? 0 : pay(b, r, left);
    else p = pay(b, r, left, s.loanType === 'balloon' ? L * s.residualPct / 100 : 0);
    const it = s.loanType === 'flat' ? L * r : due; interest += it; b += it - p; R.push(p);
  }
  const g = (1 + rf / 100) ** (1 / m), end = R.reduce((w, p) => w * g - p - (s.adminFee || 0), A - day) * (R.length ? 1 : g ** n), cash = (A - C) * g ** n;
  return { name: s.name, nb: end - cash, end, interest, years: n / m, price };
}

export default {
  run: 'simBtn',
  // A first visit without the tour, with the inputs open. The tool's own saved state is kept at hand: a run is put in as a scenario file would put it.
  before: () => {
    localStorage.setItem('fvc-tour-v8-seen', '1'); localStorage.setItem('abt:ctrl:/financingvscash/', '1');
    let P; Object.defineProperty(window, 'Persist', { configurable: true, get: () => P, set: v => { const init = v.init; v.init = function () { return (window.__persist = init.apply(v, arguments)); }; P = v; } });
  },
  ready: () => { const b = document.getElementById('simBtn'); return b.getAttribute('aria-busy') === 'false' && !document.body.classList.contains('is-stale') && !!document.querySelector('#verdict h2'); },
  go: () => { const b = document.getElementById('simBtn'); if (!b.disabled) b.click(); },
  engine: /bisection|Chart\.js|Plotly|browser|algorithm|software/i,
  move: { id: 'purchaseCost', to: '44,000' },
  open: k => document.querySelector('.quick-start-btn[data-preset="' + k + '"]').click(),
  runs: {
    house: { preset: 'house' }, car: { preset: 'car' }, phone: { preset: 'phone' }, card: { preset: 'card' }, motorbike: { preset: 'motorbike' }, deferred: { preset: 'deferred' },
    // One offer, cash for the price and not a dollar more, earning nothing: it runs out before the loan does.
    one: { code: state({ purchaseCost: '50,000', availableCash: '50,000', baseRf: '0' }, [loan('Dealer loan', 5, 60)]) },
    // Level with paying cash: a loan at the return on cash, and a purchase with nothing borrowed.
    level: { code: state({ rateConvention: 'ear' }, [loan('Loan at 4.5%', 4.5, 36), loan('All down', 5, 24, { downPaymentPct: 100 })]) },
    // Debts left to the end, one of them never repaid until then, at a price of its own.
    lump: { code: state({ offerPricing: true, purchaseCost: '80,000', availableCash: '120,000', baseRf: '6' }, [loan('Pay it all at the end', 5, 4, { freq: 'yearly', loanType: 'bullet' }), loan('Interest only', 5.5, 48, { loanType: 'interestOnly', ioPeriods: 48 }), loan('Interest, then principal', 7, 60, { loanType: 'interestOnly', ioPeriods: 24, priceType: 'amount', priceValue: 82000 }), loan('Balloon', 5, 60, { loanType: 'balloon', residualPct: 40, priceType: 'discount', priceValue: 3 })]) },
    // Two offers that cannot be worked out, a loan below the return on cash, and one that asks for less than it lends.
    dropped: { code: state({ purchaseCost: '9,000', availableCash: '9,500' }, [loan('Bank loan', 3, 24), loan('Big deposit', 6, 24, { downPaymentPct: 90, feeAmt: 2000 }), loan('All of it a fee', 6, 24, { feeAmt: 100, feeType: 'pct', feeTreatment: 'discount' }), loan('Twelve small ones', 6, 12, { loanType: 'knownPayment', knownPayment: 700 })]) },
    // Nine offers of every length, two with one name, one with a long name, ranked by interest.
    many: { code: state({ optTarget: 'lowestInterest', baseRf: '7' }, [loan('Bank', 6, 60), loan('Bank', 8, 36), loan('Credit union member loan with a repayment every fortnight', 5.5, 130, { freq: 'fortnightly' }), loan('Weekly plan', 9, 104, { freq: 'weekly', adminFee: 1 }), loan('Once a year', 6.5, 5, { freq: 'yearly' }), loan('Flat', 4, 48, { loanType: 'flat' }), loan('Fee in the loan', 5, 60, { feeAmt: 3, feeType: 'pct', feeTreatment: 'capitalise' }), loan('Fee held back', 5, 60, { feeAmt: 3, feeType: 'pct', feeTreatment: 'discount' }), loan('Short and dear', 9, 6)]) },
    // One short loan, in today's money.
    today: { code: state({ inflationToggle: true, purchaseCost: '1,200', availableCash: '3,000', inflationRate: '6' }, [loan('Twenty weekly payments', 0, 20, { freq: 'weekly', feeAmt: 15 })]) },
    // Optimise: one setting that turns the answer over, two at once, and one that is a list.
    'sweep-one': { code: state({}, [loan('Dealer loan', 6, 48, { feeAmt: 250 })], [{ key: 'financeRate', start: 0, end: 10, steps: 21 }]) },
    'sweep-two': { code: state({ availableCash: '25,000' }, [loan('Dealer loan', 4, 36, { downPaymentPct: 10 })], [{ key: 'financeRate', start: 2, end: 8, steps: 7 }, { key: 'term', start: 12, end: 72, steps: 6 }]) },
    'sweep-fee': { code: state({}, [loan('Dealer loan', 6, 48, { feeAmt: 3, feeType: 'pct' })], [{ key: 'feeTreatment', start: 0, end: 0, steps: 3, pick: ['upfront', 'capitalise', 'discount'] }]) }
  },
  // The state, and the comparison table as the report prints it: a column for each offer.
  take: () => {
    const T = ToolReport.last.model.sections[4].blocks.filter(b => b.t === 'table' && b.rows.some(r => r[0] === 'Net Benefit')), cols = {};
    T.forEach((t, k) => t.rows.forEach(r => { cols[r[0]] = (cols[r[0]] || []).concat(r.slice(k ? 1 : 2)); }));
    return Object.assign({ cols, tested: (ToolReport.last.model.sections[4].blocks.filter(b => b.t === 'table')[1] || { rows: [] }).rows }, window.__persist.snapshot());
  },
  facts: ({ __fields, __extra: E, cols, tested }) => {
    const F = Object.fromEntries(Object.entries(__fields).map(([k, v]) => [k.slice(2), v]));
    const num = v => +String(v).replace(/,/g, ''), C = num(F.purchaseCost), A = num(F.availableCash), rf = num(F.baseRf), out = [];
    const cell = (what, got, wanted) => out.push([5, what, got === wanted ? /^/ : wanted + ' in the table, where it says ' + got]);
    const all = E.scenarios.map(s => score(s, C, A, rf, F.rateConvention, F.offerPricing)), ok = all.filter(Boolean), real = F.inflationToggle ? y => (1 + num(F.inflationRate) / 100) ** -y : () => 1;
    ok.forEach(r => { r.nb *= real(r.years); if (Math.abs(r.nb) < 0.006) r.nb = 0; r.end *= real(r.years); });
    const M = v => { const a = Math.abs(v), d = C < 10000 || (a >= 0.005 && a < 10) ? 2 : 0; return (v < 0 && +a.toFixed(d) ? '−' : '') + F.currencySymbol + grp(a, d); };
    if (E.optimise) { // one offer, tested: every row of a one-setting table is worked out again
      const V = E.optimise.vars, s = E.scenarios[E.active], v = V[0], K = { fee: { 'Paid upfront': 'upfront', 'Added to the loan': 'capitalise', 'Deducted from the advance': 'discount' } }.fee;
      if (V.length === 1) tested.forEach(r => cell('the Net Benefit at ' + r[0], r[1], M(score(Object.assign({}, s, { [v.key]: K[r[0]] || parseFloat(r[0]) }), C, A, rf, F.rateConvention, F.offerPricing).nb)));
      else { const g = []; for (let a = 0; a < V[0].steps; a++) for (let b = 0; b < V[1].steps; b++) { const at = (q, i) => q.start + (q.end - q.start) * i / (q.steps - 1); g.push(score(Object.assign({}, s, { financeRate: at(V[0], a), termPeriods: at(V[1], b) }), C, A, rf, F.rateConvention, F.offerPricing).nb); }
        out.push([5, 'the best of all combinations', 'The best result, ' + M(Math.max(...g))], [5, 'the worst of all combinations', 'the worst, ' + M(Math.min(...g))], [5, 'how many combinations financing wins', 'in ' + g.filter(n => n > 0.005).length + ' of the ' + g.length]); }
      return out;
    }
    const last = Math.max(...ok.map(r => r.years)), wins = ok.some(r => r.nb >= 0), best = wins ? ok.reduce((p, r) => r.nb / real(r.years) * (1 + rf / 100) ** (last - r.years) > p.nb / real(p.years) * (1 + rf / 100) ** (last - p.years) ? r : p) : ok.reduce((p, r) => r.nb > p.nb ? r : p);
    out.push([1, 'which way of paying comes out best', wins ? best.nb === 0 ? /paying cash end level/ : 'Financing comes out best' : 'Paying cash comes out best']);
    if (ok.length > 1) out.push([1, 'the offer it turns on', '“' + best.name + '”']);
    ok.forEach((r, i) => { cell('the Net Benefit of ' + r.name, cols['Net Benefit'][i], M(r.nb)); cell('the ending wealth of ' + r.name, cols['Ending wealth'][i], M(r.end)); if (!F.inflationToggle) cell('the interest on ' + r.name, cols['Total interest'][i], M(r.interest)); });
    out.push([5, 'the Net Benefit in the key figures', M(Math.abs(best.nb))]);
    out.push([5, 'what paying cash leaves', M((A - C) * (1 + rf / 100) ** last * real(last))]);
    if (all.length > ok.length) out.push([1, 'how many could not be worked out', /could not be worked out/]);
    return out;
  }
};
