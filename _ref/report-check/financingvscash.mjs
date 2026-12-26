// What _ref/report-check.mjs needs to know about the Finance vs Cash report.
import { grp } from './_lib.mjs';

// A whole state, put in the way a scenario file puts it: the fields, the offers, what is swept.
const keyed = f => Object.fromEntries(Object.entries(f).map(([k, v]) => [(typeof v === 'boolean' ? 'c:' : 'v:') + k, v]));
const state = (fields, offers, vars) => new Function('__persist.load(' + JSON.stringify({ __fields: keyed(Object.assign({ purchaseCost: '20,000', availableCash: '30,000', baseRf: '4.5', rateConvention: 'nominal', optTarget: 'netBenefit', inflationToggle: false, inflationRate: '2.5', offerPricing: false, currencySymbol: '$', chartMetric: 'wealth', optMetric: 'netBenefit' }, fields)),
  __extra: Object.assign({ scenarios: offers, active: 0 }, vars ? { optimise: { vars } } : {}) }) + ')');
const step = (toPeriod, rate, to) => to ? { toPeriod, type: 'floating', rate, rateMin: rate, rateMax: to } : { toPeriod, type: 'fixed', rate };
const loan = (name, financeRate, termPeriods, more) => Object.assign({ name, financeRate, termPeriods, freq: 'monthly', loanType: 'annuity' }, more);

/* ---- The tool's arithmetic, by code of its own ---- */
const PPY = { weekly: 52, fortnightly: 26, monthly: 12, yearly: 1 };
const pay = (b, r, n, left = 0) => r ? (b - left / (1 + r) ** n) * r / (1 - (1 + r) ** -n) : (b - left) / n;
const root = f => { let a = -0.5, b = 5; for (let i = 0; i < 200; i++) { const m = (a + b) / 2; if (f(m) > 0) b = m; else a = m; } return (a + b) / 2; };
/* A loan's row of a figure measured: its debt line and its repayments, against the loan worked out above. '' where they agree. */
function misdrawn(svg, x) {
  const n = x.R.length, line = (svg.match(/<path d="([^"]+)" stroke="#3A71C8"/) || [])[1], bad = [];
  if (!line) return 'there is no debt line';
  const P = [...line.matchAll(/([\d.]+) ([\d.]+)/g)].map(m => [+m[1], +m[2]]), [x0, y0] = P[0], [xn, base] = P[P.length - 1], per = x.L / (base - y0), off = Math.max(x.L, ...x.B) * 0.006;
  const seen = P.slice(1).map(([a, b]) => [Math.round((a - x0) / (xn - x0) * n), (base - b) * per]).filter(([i, v], j, all) => !(i === n && j < all.length - 1));
  seen.forEach(([i, v]) => { if (Math.abs(v - x.B[i - 1]) > off) bad.push('debt after ' + i + ' drawn at ' + v.toFixed(0) + ', it is ' + x.B[i - 1].toFixed(0)); });
  if (n <= 300 && seen.length !== n) bad.push(seen.length + ' points for ' + n + ' periods');
  const paid = x.R.map((v, i) => ({ v, i: x.I[i] })).filter(q => q.v > 0.005), once = paid.length === 1, less = x.interest < -0.005, cut = !once && x.R[n - 1] > 3 * Math.max(...x.R.slice(0, -1)); // the last may be cut short
  if (cut !== /stroke-width="3.5"/.test(svg)) bad.push('the cut in the last bar');
  const band = c => (svg.match(new RegExp('<path d="(M[^"]*Z)" fill="#' + c + '"')) || [])[1], bars = {}, H = []; // height of each repayment, and of its principal
  if (band('1F8A6B')) { // drawn as bands: their height in the middle of each period
    const tall = c => { const d = band(c), out = new Array(n).fill(0); if (!d) return null; let a = 0, h = 0, b = 0; const p = [...d.matchAll(/([MHV])([\d.]+)(?: ([\d.]+))?/g)], from = +p[0][2], foot = +p[0][3], to = +p.filter(q => q[1] === 'H').pop()[2], w = (to - from) / (cut ? n - 1 : n); a = from; for (const q of p.slice(1)) { if (q[1] === 'H') { b = +q[2]; for (let i = 0; i < n; i++) { const mid = from + (i + 0.5) * w; if (mid > a && mid < b) out[i] = h; } a = b; } else h = foot - q[2]; } return out; };
    const p = tall('1F8A6B'), all = tall('B45309') || p; x.R.forEach((v, i) => H.push({ v, i: x.I[i], all: all[i], p: p[i] })); if (cut) H.pop();
  } else {
    for (const m of svg.matchAll(/<rect x="([\d.]+)" y="[\d.]+" width="[\d.]+" height="([\d.]+)" fill="#(1F8A6B|B45309)"/g)) { const b = bars[m[1]] = bars[m[1]] || { p: 0, all: 0 }; b.all += +m[2]; if (m[3] === '1F8A6B') b.p += +m[2]; }
    const B = Object.entries(bars).sort((a, b) => a[0] - b[0]).map(b => b[1]); if (B.length !== paid.length) return bad.concat(B.length + ' bars for ' + paid.length + ' repayments').join('; ');
    paid.forEach((q, j) => H.push(Object.assign({}, q, B[j]))); if (cut) H.pop();
  }
  const unit = Math.max(...H.map(h => h.v)) / Math.max(...H.map(h => h.all));
  H.forEach((h, j) => { const int = less ? 0 : once ? x.interest : Math.max(0, Math.min(h.v, h.i)), slack = h.v * 0.02 + 0.06 * unit; if (Math.abs(h.all * unit - h.v) > slack || Math.abs((h.all - h.p) * unit - int) > slack) bad.push('repayment ' + (j + 1) + ' drawn as ' + (h.all * unit).toFixed(0) + ' with ' + ((h.all - h.p) * unit).toFixed(0) + ' of interest, it is ' + h.v.toFixed(0) + ' with ' + int.toFixed(0)); });
  return bad.slice(0, 3).join('; ');
}
function score(s, C, A, rf, conv, priced) {
  const m = PPY[s.freq], n = s.termPeriods, price = !priced ? C : s.priceType === 'amount' ? s.priceValue || C : C * (1 - (s.priceValue || 0) / 100), down = price * (s.downPaymentPct || 0) / 100, S = price - down;
  const share = s.feeType === 'pct', how = s.feeTreatment || 'upfront', f = s.feeAmt || 0, L = S <= 0 ? 0 : how === 'discount' && share ? S / (1 - f / 100) : how === 'upfront' ? S : S + (share ? S * f / 100 : f), fee = S <= 0 ? 0 : share ? (how === 'discount' ? L : S) * f / 100 : f, day = down + (how === 'upfront' ? fee : 0);
  if (day > A + 1e-9 || how === 'discount' && share && f >= 100) return null;
  const per = y => conv === 'nominal' ? y / 100 / m : (1 + y / 100) ** (1 / m) - 1, band = i => (s.ratePeriods || []).find(p => i <= p.toPeriod), at = i => per(s.rateMode === 'schedule' && band(i) ? (band(i).type === 'floating' ? (band(i).rateMin + band(i).rateMax) / 2 : band(i).rate) : s.financeRate), k = s.ioPeriods || 0, R = [], named = i => s.paymentMode === 'schedule' ? s.paymentPeriods.find(p => i <= p.toPeriod).amount : s.knownPayment;
  let b = L, kr = null, interest = 0; const B = [], I = []; // the debt after each repayment, and the interest of each period
  if (s.loanType === 'knownPayment') { kr = root(r => { let x = L; for (let i = 1; i <= n; i++) x = x * (1 + r) - named(i); return x; }); }
  if (L > 0) for (let i = 1; i <= n; i++) {
    const r = kr ?? at(i), due = b * r, left = n - i + 1; let p;
    if (s.loanType === 'flat') p = L / n + L * r; else if (i === n) p = b + due;
    else if (s.loanType === 'knownPayment') p = named(i); else if (s.loanType === 'bullet') p = 0; else if (s.loanType === 'interestOnly') p = i <= k ? due : pay(b, r, left); else if (s.loanType === 'deferred') p = i <= k ? 0 : pay(b, r, left);
    else p = pay(b, r, left, s.loanType === 'balloon' ? L * s.residualPct / 100 : 0);
    const it = s.loanType === 'flat' ? L * r : due; interest += it; b += it - p; R.push(p); B.push(b); I.push(it);
  }
  const g = (1 + rf / 100) ** (1 / m), end = R.reduce((w, p) => w * g - p - (s.adminFee || 0), A - day) * (R.length ? 1 : g ** n), cash = (A - C) * g ** n;
  return { name: s.name, nb: end - cash, end, interest, years: n / m, price, type: s.loanType, L, R, B, I, k, r1: kr ?? at(1) };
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
    // Loan types at the ends of their settings: a holiday to the very end, no interest-only period, no residual, one payment.
    ends: { code: state({ rateConvention: 'ear' }, [loan('Nothing until the end', 6, 24, { loanType: 'deferred', ioPeriods: 24 }), loan('No interest-only period', 6, 24, { loanType: 'interestOnly', ioPeriods: 0 }), loan('No residual', 6, 24, { loanType: 'balloon', residualPct: 0 }), loan('One payment', 6, 1, { freq: 'yearly', loanType: 'flat' })]) },
    // Rates that move, one of them floating, in every type that can take them.
    moving: { code: state({ rateConvention: 'ear', purchaseCost: '400,000', availableCash: '900,000' }, [loan('Fixed, then floating', 5.8, 360, { rateMode: 'schedule', ratePeriods: [step(24, 5.8), step(360, 5, 8.5)] }), loan('Interest first', 6, 120, { loanType: 'interestOnly', ioPeriods: 24, rateMode: 'schedule', ratePeriods: [step(12, 6), step(120, 7)] }), loan('Residual', 6, 60, { loanType: 'balloon', residualPct: 30, rateMode: 'schedule', ratePeriods: [step(12, 0), step(60, 6)] }), loan('Later', 9, 36, { loanType: 'deferred', ioPeriods: 6, rateMode: 'schedule', ratePeriods: [step(12, 4, 6), step(36, 9)] }), loan('At the end', 5, 24, { loanType: 'bullet', rateMode: 'schedule', ratePeriods: [step(12, 5), step(24, 6)] })]) },
    mixed: { code: state({ rateConvention: 'ear' }, [loan('Three months off', 6, 24, { loanType: 'deferred', ioPeriods: 3 }), loan('None off', 6, 24, { loanType: 'deferred', ioPeriods: 0 }), loan('All off', 6, 24, { loanType: 'deferred', ioPeriods: 24 }), loan('First month', 6, 24, { loanType: 'interestOnly', ioPeriods: 1 }), loan('Stepped', 0, 12, { loanType: 'knownPayment', knownPayment: 1000, paymentMode: 'schedule', paymentPeriods: [{ toPeriod: 6, amount: 1500 }, { toPeriod: 12, amount: 2000 }] })]) },
    // All seven types at once, each with a part of its own in section 2: the longest contents there can be.
    seven: { code: state({ inflationToggle: true, purchaseCost: '40,000', availableCash: '90,000' }, [loan('Bank', 6, 48), loan('Flat', 4, 48, { loanType: 'flat', downPaymentPct: 10 }), loan('Interest first', 6, 48, { loanType: 'interestOnly', ioPeriods: 12 }), loan('Residual', 6, 48, { loanType: 'balloon', residualPct: 20, feeAmt: 2, feeType: 'pct', feeTreatment: 'discount' }), loan('Store plan', 0, 48, { loanType: 'knownPayment', knownPayment: 950 }), loan('At the end', 6, 48, { loanType: 'bullet' }), loan('Later', 6, 48, { loanType: 'deferred', ioPeriods: 12, feeAmt: 300, feeTreatment: 'capitalise' })]) },
    // Every type with no interest in it.
    free: { code: state({}, [loan('Equal parts', 0, 10), loan('Interest first', 0, 24, { loanType: 'interestOnly', ioPeriods: 6 }), loan('Residual', 0, 24, { loanType: 'balloon', residualPct: 50 }), loan('Later', 0, 24, { loanType: 'deferred', ioPeriods: 6 }), loan('At the end', 0, 12, { loanType: 'bullet' })]) },
    // Loans of hundreds of repayments: a lump at the end of them, a late start, and repayments that do not cover the interest at first.
    long: { code: state({ purchaseCost: '400,000', availableCash: '900,000' }, [loan('Interest to the end', 6, 360, { loanType: 'interestOnly', ioPeriods: 360 }), loan('A third left', 6, 240, { loanType: 'balloon', residualPct: 33 }), loan('Ten years on', 5, 120, { loanType: 'bullet' }), loan('Two years off', 6, 360, { loanType: 'deferred', ioPeriods: 24 }), loan('Small, then large', 0, 156, { freq: 'weekly', loanType: 'knownPayment', knownPayment: 1000, paymentMode: 'schedule', paymentPeriods: [{ toPeriod: 52, amount: 200 }, { toPeriod: 156, amount: 4800 }] })]) },
    // One short loan, in today's money.
    today: { code: state({ inflationToggle: true, purchaseCost: '1,200', availableCash: '3,000', inflationRate: '6' }, [loan('Twenty weekly payments', 0, 20, { freq: 'weekly', feeAmt: 15 })]) },
    // Optimise: one setting that turns the answer over, two at once, and one that is a list.
    'sweep-one': { code: state({}, [loan('Dealer loan', 6, 48, { feeAmt: 250 })], [{ key: 'financeRate', start: 0, end: 10, steps: 21 }]) },
    'sweep-two': { code: state({ availableCash: '25,000' }, [loan('Dealer loan', 4, 36, { downPaymentPct: 10 })], [{ key: 'financeRate', start: 2, end: 8, steps: 7 }, { key: 'term', start: 12, end: 72, steps: 6 }]) },
    'sweep-fee': { code: state({}, [loan('Dealer loan', 6, 48, { feeAmt: 3, feeType: 'pct' })], [{ key: 'feeTreatment', start: 0, end: 0, steps: 3, pick: ['upfront', 'capitalise', 'discount'] }]) },
    'sweep-residual': { code: state({ baseRf: '7' }, [loan('Dealer loan', 6, 48, { loanType: 'balloon', residualPct: 0, feeAmt: 200, feeTreatment: 'capitalise' })], [{ key: 'residualPct', start: 0, end: 40, steps: 21 }]) },
    'sweep-holiday': { code: state({}, [loan('Dealer loan', 6, 24, { loanType: 'deferred', ioPeriods: 0 })], [{ key: 'ioPeriods', start: 0, end: 24, steps: 5 }]) }
  },
  // The state, and the comparison table as the report prints it: a column for each offer.
  take: () => {
    const T = ToolReport.last.model.sections[4].blocks.filter(b => b.t === 'table' && b.rows.some(r => r[0] === 'Net Benefit')), cols = {};
    T.forEach((t, k) => t.rows.forEach(r => { cols[r[0]] = (cols[r[0]] || []).concat(r.slice(k ? 1 : 2)); }));
    return Object.assign({ cols, figs: ToolReport.last.model.sections[1].blocks.filter(b => b.t === 'fig').flatMap(b => b.pic.svg.split('<g>').slice(1).map(svg => ({ text: b.text, svg, name: new DOMParser().parseFromString('<g>' + svg.split('</g>')[0] + '</g>', 'text/html').querySelector('text').textContent }))), parts: ToolReport.last.model.sections[1].blocks.filter(b => b.t === 'h3').map(b => b.n + ' ' + b.text), tested: (ToolReport.last.model.sections[4].blocks.filter(b => b.t === 'table')[1] || { rows: [] }).rows }, window.__persist.snapshot());
  },
  facts: ({ __fields, __extra: E, cols, figs, parts, tested }) => {
    const F = Object.fromEntries(Object.entries(__fields).map(([k, v]) => [k.slice(2), v]));
    const num = v => +String(v).replace(/,/g, ''), C = num(F.purchaseCost), A = num(F.availableCash), rf = num(F.baseRf), out = [];
    const cell = (what, got, wanted) => out.push([5, what, got === wanted ? /^/ : wanted + ' in the table, where it says ' + got]);
    const all = E.scenarios.map(s => score(s, C, A, rf, F.rateConvention, F.offerPricing)), ok = all.filter(Boolean), real = F.inflationToggle ? y => (1 + num(F.inflationRate) / 100) ** -y : () => 1;
    ok.forEach(r => { r.nb *= real(r.years); if (Math.abs(r.nb) < 0.006) r.nb = 0; r.end *= real(r.years); });
    const M = v => { const a = Math.abs(v), d = C < 10000 || (a >= 0.005 && a < 10) ? 2 : 0; return (v < 0 && +a.toFixed(d) ? '−' : '') + F.currencySymbol + grp(a, d); };
    /* Section 2: a part for each loan type on the board and none for the others, with one offer's own figures in it. */
    const LOAN = { annuity: 'Amortizing loan', flat: 'Flat-rate loan', interestOnly: 'Interest-only loan', balloon: 'Balloon loan', knownPayment: 'Known repayment', bullet: 'Bullet loan', deferred: 'Deferred start' };
    const lent = (E.optimise ? [all[E.active]] : ok).filter(r => r && r.R.length), P = v => F.currencySymbol + grp(v, v < 100000 ? 2 : 0);
    const used = [...new Set(lent.map(r => r.type))], short = { annuity: 'amortizing', flat: 'flat rate', interestOnly: 'interest-only', balloon: 'balloon', knownPayment: 'known repayment', bullet: 'bullet', deferred: 'deferred start' }, points = used.map((t, i) => '2.3.' + (i + 1) + ' (' + short[t] + ')');
    out.push([2, 'where each loan type is described', (used.length > 1 ? 'subsections ' : 'subsection ') + points.join(', ').replace(/, (?=[^,]*$)/, ' and ') + '.']);
    const rows = figs.slice();
    Object.entries(LOAN).sort((a, b) => used.indexOf(a[0]) - used.indexOf(b[0])).forEach(([t, title]) => {
      const own = lent.filter(r => r.type === t);
      if (!own.length) return out.push([2, 'no part on a type that is not used: ' + title, new RegExp('^(?!.*' + title + ')', 's')]);
      out.push([2, 'a part on ' + title, title], [2, 'its number in the headings', parts[used.indexOf(t)] === '2.3.' + (used.indexOf(t) + 1) + ' ' + title ? /^/ : 'a heading ' + title + ', where it has ' + parts.join(', ')]);
      // Every offer of the type is worked through and drawn, under the name it was given, and nothing else is.
      own.forEach(x => {
        const n = x.R.length, last = x.R[n - 1], after = x.R[Math.min(x.k, n - 1)], row = n > 1 && rows.shift(), wrong = n < 2 ? '' : !row ? 'no figure' : row.name.replace(/( \(offer \d+\))?(, as entered)?$/, '') !== (x.name.length > 60 ? x.name.slice(0, 58) + '…' : x.name) ? 'the figure is of ' + row.name : misdrawn(row.svg, x);
        out.push([2, 'the figure of ' + x.name, wrong || /^/], [2, 'what ' + x.name + ' borrows', 'borrows ' + F.currencySymbol + grp(x.L, Math.abs(x.L - Math.round(x.L)) < 0.005 ? 0 : 2)]);
        ({ interestOnly: [x.R[0], after], balloon: [x.R[0], last], bullet: [last], deferred: [after] }[t] || [x.R[0]]).filter(v => v > 0.005).forEach(v => out.push([2, 'a repayment of ' + x.name, P(v)]));
        if (Math.abs(x.r1) > 1e-9 && x.r1 > 0 && x.years !== n) out.push([2, 'the rate for one period of ' + x.name, grp(x.r1 * 100, 6).replace(/\.?0+$/, '') + '% a ']);
      });
    });
    out.push([2, 'no loan drawn that is not on the board', rows.length ? 'only ' + (figs.length - rows.length) + ' of the ' + figs.length + ' loans drawn' : /^/], [2, 'no loan brought in as an example', /^(?!.*(for example|worked example))/s]);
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
