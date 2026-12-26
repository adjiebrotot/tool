/* The Finance vs Cash report (ToolReport, ../report/): its words, tables and
   figures. script.js hands it the run on the board (reportData); everything
   said here is read from that run. Two reports live here: a comparison of
   loan offers, and one offer tested at many settings (▶ Optimise). */
(function(global){
'use strict';

const EPS = 0.005; // half a cent: the tool's own line for "level"
const PER = { weekly: 'week', fortnightly: 'fortnight', monthly: 'month', yearly: 'year' };
const TYPE = { annuity: 'Amortizing', flat: 'Flat rate', interestOnly: 'Interest-only', balloon: 'Balloon', knownPayment: 'Known repayment', bullet: 'Bullet', deferred: 'Deferred start' };
const FEE_PAID = { upfront: 'Paid upfront', capitalise: 'Added to the loan', discount: 'Deducted from the advance' };

/* ── Figures as the report writes them ── */
function speech(input, R){
  const cur = input.symbol, small = input.I.purchaseCost < 10000;
  const F = {
    // A figure of the results, the same in a table and in section 5.
    M(v){ const a = Math.abs(v), dp = small || (a >= EPS && a < 10) ? 2 : 0; return (v < 0 && +a.toFixed(dp) ? '−' : '') + cur + R.group(a, dp); },
    // A repayment, to the cent as a contract states it.
    P(v){ return cur + R.group(Math.abs(v), Math.abs(v) < 100000 ? 2 : 0); },
    // An amount the reader entered: cents only where they were typed.
    E(v){ return cur + R.group(v, Math.abs(v - Math.round(v)) < EPS ? 0 : 2); },
    // A figure as a summary says it: "about $3,100".
    say(v){
      const a = Math.abs(v);
      if(a < 10) return cur + R.group(a, 2).replace(/\.00$/, '');
      if(a >= 999500){ const s = R.money(a, cur), shown = parseFloat(s.slice(cur.length).replace(/,/g, '')) * (/billion/.test(s) ? 1e9 : 1e6); return (Math.abs(a - shown) > 1 ? 'about ' : '') + s; }
      const n = R.near(a);
      return (Math.abs(n - a) > EPS ? 'about ' : '') + cur + R.group(n);
    },
    pc(v){ return (v < -EPS ? '−' : '') + R.group(Math.abs(v), 2).replace(/\.?0+$/, '') + '%'; },
    pc2(v){ return (v < -EPS ? '−' : '') + R.group(Math.abs(v), 2) + '%'; },
    many(n, one, many){ return R.count(n) + ' ' + (n === 1 ? one : many || one + 's'); },
    // A length of time in words: "five years", "18 months", "15 years and seven months".
    dur(y){
      const whole = v => Math.abs(v - Math.round(v)) < 1e-6, m = Math.round(y * 12), w = Math.round(y * 52);
      if(whole(y) && y > 0.5) return F.many(Math.round(y), 'year');
      if(whole(y * 12)) return m <= 24 ? F.many(m, 'month') : F.many(Math.floor(m / 12), 'year') + ' and ' + F.many(m % 12, 'month');
      if(whole(y * 52) && w <= 104) return F.many(w, 'week');
      return m <= 24 ? 'about ' + F.many(m, 'month') : m % 12 ? 'about ' + F.many(Math.floor(m / 12), 'year') + ' and ' + F.many(m % 12, 'month') : 'about ' + F.many(m / 12, 'year');
    },
    gap(v, f){ return v > EPS ? f(v) + ' ahead' : v < -EPS ? f(-v) + ' behind' : 'level'; },
    first(y){ const t = F.dur(y); return (/^about /.test(t) ? 'about ' : '') + 'the first ' + t.replace(/^about /, '').replace(/^one /, ''); }, // "the first year", "about the first 18 months"
    a(v){ return (/^(8\d*|11|18)$/.test(R.group(v).split(',')[0]) ? 'an ' : 'a ') + F.E(v); }
  };
  return F;
}

/* ── One offer, with everything its sentences rest on ── */
function known(o, input, F, taken){
  const n = o.run, r = o.shown, C = input.I.purchaseCost, freq = PER[o.sc.freq];
  const x = { o, sc: o.sc, name: o.name, q: '“' + o.name + '”', type: o.sc.loanType || 'annuity', n, r, freq, floats: o.floats };
  if(taken && taken(o)){ x.name = o.name + ' (offer ' + (o.i + 1) + ')'; x.q = '“' + o.name + '” (offer ' + (o.i + 1) + ')'; }
  if(!n) return x;
  const S = n.amort.schedule, body = S.length > 1 ? S.slice(0, -1) : S, pays = body.map(p => p.payment);
  x.years = n.termYears; x.nb = Math.abs(r.netBenefit) <= EPS ? 0 : r.netBenefit; x.loan = n.financed > EPS && S.length > 0;
  x.disc = Math.abs(C - n.price) < EPS ? 0 : C - n.price;
  x.fees = n.totalFee > EPS; x.dayFee = n.cashFee > EPS;
  // What the financing buyer's cash earns beyond the cash buyer's, in the money of each date.
  x.earn = n.netBenefit - x.disc + n.totalFinanceCost;
  if(x.loan){
    x.lo = Math.min(...pays); x.hi = Math.max(...pays); x.last = n.finalPayment;
    x.none = S.length > 1 && x.hi < EPS; x.level = x.hi - x.lo < EPS;
    x.lump = S.length > 1 && !x.none && x.last > 1.5 * x.hi;
    x.out = n.timeline.findIndex(t => t.investBal < -EPS); // the repayment the invested cash no longer covers
  }
  x.pays = !x.loan ? 'nothing after the day of purchase' : S.length === 1 || x.none ? 'one payment of ' + F.P(x.last) + ' at the end'
    : (x.level ? F.P(x.lo) : 'between ' + F.P(x.lo) + ' and ' + F.P(x.hi)) + ' a ' + freq + (x.lump ? ', then ' + F.P(x.last) + ' at the end' : '');
  return x;
}

/* ── How each loan type is worked out ──
   What loan-types/ explains, for the types on the board and no other: how the
   type works, its formulas, and every offer of that type put through them and
   drawn, never a loan made up for the purpose. A line there that changes is
   changed here too. */
const LOAN = { annuity: 'Amortizing loan', flat: 'Flat-rate loan', interestOnly: 'Interest-only loan', balloon: 'Balloon loan', knownPayment: 'Known repayment', bullet: 'Bullet loan', deferred: 'Deferred start' };
const SHAPE = { annuity: 'amortizing loans', flat: 'flat-rate loans', interestOnly: 'interest-only loans', balloon: 'balloon loans', knownPayment: 'loans with known repayments', bullet: 'bullet loans', deferred: 'loans with a deferred start' };
const mid = p => (p.min + p.max) / 2;

// one: the report is about a single offer; as: which of its settings, where they are tested ('as entered').
function loanTypes(d, input, R, F, L, where, one, as){
  const I = input.I, types = [...new Set(L.map(x => x.type))], S = input.sweep;
  const tested = k => !!S && S.specs.some(s => s.key === k), reaches = (k, v) => !!S && S.specs.some((s, i) => s.key === k && S.values[i].includes(v));
  const rows = x => x.n.amort.schedule, varies = x => x.o.rates.some(p => Math.abs(mid(p) - mid(x.o.rates[0])) > 1e-9), free = x => Math.abs(x.n.totalInterest) < EPS;
  const whole = x => x.o.span >= x.n.n - 1, still = !tested('financeRate') && !tested('rateShift'), fixed = !tested('ioPeriods') && !tested('term');
  const sL = ['L', 'amount borrowed'], sr = ['r', 'loan rate per repayment period'], sR = ['R', 'repayment'], sRn = ['Rn', 'last repayment'];

  d.h('Loan type calculation');
  const down = L.filter(x => x.n.down > EPS).length, inside = L.filter(x => x.n.fee > EPS && x.n.feeTreatment !== 'upfront'), held = x => x.n.feeTreatment === 'discount' && x.sc.feeType === 'pct', ded = inside.some(held), add = inside.some(x => !held(x));
  const owes = types.some(t => t !== 'flat'), moving = L.some(varies), price = 'The amount borrowed is the price' + (down === L.length && !tested('downPaymentPct') ? ' less the down payment.' : down || tested('downPaymentPct') ? ' less any down payment.' : '.');
  if(inside.length){
    d.p(price, 'A fee that is not paid on the day becomes part of the debt' + (ded ? '. Where it is a percentage held back from the advance, the loan is made larger so that what arrives still covers the price' : '') + ', and interest is charged on it.');
    if(add) d.math('fee_add'); if(ded) d.math('fee_ded');
    where(sL, ['S', 'price less any down payment'], add && ['F', 'one-off fee'], ded && ['f', 'the fee as a share of the loan']);
  }
  d.p(!inside.length && price, owes && 'The debt grows by its interest each period and falls by what is repaid. The last repayment clears whatever is left.', owes && types.includes('flat') && 'A flat-rate loan charges its interest differently, as subsection {sub:' + LOAN.flat + '} sets out.');
  if(owes){ d.math(moving ? 'balance_sched' : 'balance'); where(sL, ['B', 'debt after repayment k'], moving ? ['rk', 'loan rate for period k'] : sr); }
  if(L.some(x => x.type !== 'knownPayment' && x.sc.freq !== 'yearly' && (!still || x.o.rates.some(p => p.max > 0)))){
    d.p(I.rateConvention === 'nominal' ? 'Loan rates are entered as nominal annual rates, so the rate for one period is the yearly rate divided by the repayments in a year.' : 'Loan rates are entered as effective annual rates, so the rate for one period is the one that compounds back to the yearly rate over a year.');
    d.math(I.rateConvention === 'nominal' ? 'rate_nominal' : 'rate_effective'); where(sr, ['m', 'repayments a year']);
  }
  d.p('The calculation specific to ' + (types.length > 1 ? 'each loan type is described in subsections ' : 'the loan type used is described in subsection ') + R.list(types.map(t => '{sub:' + LOAN[t] + '} (' + TYPE[t].toLowerCase() + ')')) + '.',
    (types.length > 1 ? 'Each' : 'It') + ' is worked through there with the ' + (L.length > 1 ? 'loans’' : 'loan’s') + ' own figures.',
    input.today && I.inflationRate > 0 && 'Amounts there are as the lender charges them, in the money of the date they fall on.');

  let drawn = false;
  types.forEach(t => {
    const own = L.filter(x => x.type === t), zero = still && own.every(free), moves = own.some(varies), full = fixed && own.every(whole), ends = !full && (!fixed || own.some(whole));
    const level = moves ? 'The repayments after that' : 'Equal repayments then', clear = 'equal repayments clear the debt from the start.';
    // The setting that makes the type what it is, and whether an offer leaves it at zero.
    const knob = { interestOnly: ['interest-only period', 'ioPeriods', x => !x.o.span], deferred: ['payment holiday', 'ioPeriods', x => !x.o.span], balloon: ['residual', 'residualPct', x => !(x.n.residualAmt > EPS)] }[t], bare = !!knob && !tested(knob[1]) && fixed && own.every(knob[2]);
    let split = false; // a formula with the level repayment in it, which a rate of zero has no use for
    d.h3(LOAN[t]);
    const say = (...s) => d.p(...s);
    const equal = s => { say(s, !zero && 'Each is part interest and part principal, which pays off the debt.'); d.math('annuity'); where(sR, sL, sr); split = true; };
    if(t === 'knownPayment'){
      say('The lender names the repayments and not the rate, so the calculation runs backwards. The rate is the one that leaves the debt at exactly zero after the last repayment. No formula gives it directly, so it is found by trial, running the whole loan again at each rate tried.');
      d.math('known'); where(sL, sr);
    }
    else if(!tested('term') && own.every(x => x.n.n === 1)){ say('The loan lasts a single period, so one payment returns the amount borrowed' + (zero ? ', and no interest is charged.' : ' with the interest of that period.')); d.math('once'); where(sL, sr); }
    else if(zero && (t === 'annuity' || t === 'flat')){ say('No interest is charged, so the amount borrowed is split into equal repayments.'); d.math('zero'); where(sR, sL); }
    else if(t === 'annuity' && moves){
      say('Each repayment covers the interest on the debt that is left, and the rest of it, the principal, pays off debt. When the rate changes, the repayment is worked out again on the debt and the periods that are left, so that the debt still ends at zero. Between changes it stays the same.');
      d.math('annuity_sched'); d.math('split_sched'); split = true;
    }
    else if(t === 'annuity'){
      say('Every repayment is the same size, set so that the debt is exactly zero after the last one. Part of it is the interest on the debt that is left, and the rest, the principal, pays off debt. As the debt falls, the interest shrinks and the principal grows.');
      d.math('annuity'); d.math('split'); where(sR, sL, sr); split = true;
    }
    else if(t === 'flat'){
      say('Interest is worked out once, on the amount first borrowed, and the same interest is charged with every repayment, however much has been repaid by then. The part that pays off debt, the principal, is also the same each time. Nothing compounds.');
      d.math('flat'); d.math('flat_total'); where(sR, sL, sr);
    }
    else if(t === 'interestOnly' && full){ say('Every repayment covers interest alone, so the debt never falls. The last one also returns the whole amount borrowed.'); d.math('io_full'); where(sL, sr, sRn); }
    else if(bare) equal('No ' + knob[0] + ' is entered, so ' + clear);
    else if(t === 'interestOnly'){
      say('The first repayments cover interest alone. None of that touches the debt, which stays at the amount borrowed. ' + level + ' clear it in the periods that are left' + (ends ? ', unless interest alone runs to the end: the last repayment then returns the whole amount.' : '.'));
      d.math('io_part'); where(sL, sr, ['q', 'repayments of interest alone']); split = true;
    }
    else if(t === 'balloon'){
      say('The repayments bring the debt down to an agreed amount, the residual, instead of to zero. The present value of the residual, at the loan rate, is taken out of the loan first, and the repayments are set to pay off the rest. The residual itself falls due with the last repayment.');
      d.math('balloon'); where(sR, sL, sr, ['rho', 'residual, as a share of the amount borrowed'], sRn); split = true;
    }
    else if(t === 'bullet'){
      say(zero ? 'Nothing is paid until the end. No interest is charged, so one payment then returns the amount borrowed.' : 'Nothing is paid until the end. The interest of each period is added to the debt and is charged interest itself from then on, and one payment settles all of it.');
      d.math('bullet'); if(!moves && !zero) d.math('bullet_total'); where(sRn, sL, sr);
    }
    else if(full){ say('The payment holiday lasts until the last repayment, which settles the whole debt.', !zero && 'The interest of each period is added to the debt until then.'); d.math('bullet'); where(sRn, sL, sr); }
    else {
      say('Nothing is paid during the payment holiday' + (zero ? '. ' : ', but interest still runs and is added to the debt. ') + level + ' clear the ' + (zero ? '' : 'larger ') + 'debt in the periods that are left' + (ends ? ', unless the holiday lasts until the last repayment, which then settles all of it.' : '.'));
      d.math('deferred'); where(sL, sr, ['h', 'periods in the payment holiday'], ['Bh', 'debt when the holiday ends']); split = true;
    }
    d.p(moves && t !== 'annuity' && 'Where the rate changes over the term, each period is charged the rate of its own date' + (split ? ', and the repayment is worked out again whenever the rate moves.' : '.'),
      split && (reaches('financeRate', 0) || own.some(x => rows(x).some(p => Math.abs(p.rate) < 1e-12))) && 'Where the rate is zero, what is to be paid off is split equally over the repayments instead.',
      knob && split && !bare && (reaches(knob[1], 0) || own.some(knob[2])) && 'Where no ' + knob[0] + ' is entered, ' + clear);
    /* The offers themselves, each with its own figures, then all of them drawn. A single payment has no shape to show. */
    const o = x => ({ input, R, F, varies: varies(x), free: free(x), whole: whole(x), cut: cutShort(x), without: knob && !bare && knob[2](x) ? ', with no ' + knob[0] : '' }), show = own.filter(x => x.n.n > 1), pics = show.length ? loanFigures(show, as, R, F, input) : [];
    const each = own.map(x => example(x, as ? R.cap(as) + ', the offer' : one ? 'The offer' : x.q, o(x)) + (x.n.n > 1 ? halfway(x, o(x)) : '')), names = pics.map((_, i) => '{fig:type-' + t + i + '}');
    const draws = pics.length > 0 && R.list(names) + (pics.length > 1 ? ' draw ' : ' draws ') + (own.length === 1 ? 'this loan' : show.length < own.length ? R.list(show.map(x => x.q)) : own.length === 2 ? 'both loans' : 'the ' + R.count(own.length) + ' loans') + (drawn ? ' in the same way.' : ', the repayments on the left and the debt on the right.');
    if(own.length === 1) d.p(each[0], draws); else { d.bullets(each); d.p(draws); }
    if(!pics.length) return;
    drawn = true;
    pics.forEach((pic, i) => d.fig('type-' + t + i, pic, 'Repayments and debt of ' + (show.length > 1 ? 'the ' + SHAPE[t] + (pics.length > 1 ? ' (' + (i + 1) + ' of ' + pics.length + ')' : '') : one ? 'the offer' + (as ? ' ' + as : '') : show[0].q)));
    // What the figures show: a sentence that holds for every loan is said once, one that does not names its own.
    const says = new Map(); show.forEach(x => shown(x, o(x)).filter(Boolean).forEach(q => says.set(q, (says.get(q) || []).concat(x.q))));
    d.p(...[...says].map(([q, who]) => q.replace(/ (on|of) \u0001/, who.length === show.length ? '' : ' $1 ' + R.list(who))), show.some(x => x.floats) && 'A floating rate is drawn at the middle of its range.');
  });
}

// One offer put through its type's formulas, with the figures of its own schedule.
function example(x, who, o){
  const { R, F } = o, S = x.n.amort.schedule, n = S.length, first = S[0], last = S[n - 1], k = Math.min(x.o.span, n), t = x.type, f = x.freq, cur = o.input.symbol;
  const span = c => R.group(c) + ' ' + f + (c === 1 ? '' : 's'), opening = c => 'the first ' + (c === 1 ? f : span(c)), per = r => (r < 0 ? '−' : '') + R.group(Math.abs(r * 100), 6).replace(/\.?0+$/, '') + '% a ' + f;
  // A repayment and its two parts, rounded so that the parts make the whole.
  const part = p => { const dp = Math.abs(p.payment) < 100000 ? 2 : 0, u = Math.pow(10, dp), a = Math.round(p.payment * u), i = Math.round(p.interest * u), g = v => cur + R.group(Math.abs(v) / u, dp); return { all: g(a), interest: g(i), principal: g(a - i), none: i === 0 }; };
  const A = part(first), Z = part(last), Y = mid(x.o.rates[0]), range = x.o.rates[0].max - x.o.rates[0].min > 1e-9 ? ' (the middle of its range)' : '';
  const borrows = who + ' borrows ' + F.E(first.startBal);
  if(t === 'knownPayment'){
    const same = x.o.pays.every(p => Math.abs(p.amount - x.o.pays[0].amount) < EPS);
    return borrows + (n === 1 ? ' and repays it with one payment of ' + A.all + '.' : same ? ' and repays ' + A.all + ' a ' + f + ' over ' + span(n) + '.' : ' and repays it over ' + span(n) + ', starting at ' + A.all + ' a ' + f + '.')
      + (o.free ? ' What is repaid is exactly the amount borrowed, so the rate is zero.' : x.n.totalInterest < 0 ? ' What is repaid is less than the amount borrowed, so the rate is below zero.' : ' The rate that brings the debt to zero is ' + per(first.rate) + ', and the interest of the first ' + f + ' comes to ' + A.interest + '.');
  }
  const rate = !o.varies && o.free ? ' at no interest' : (o.varies ? ', opening at ' : ' at ') + F.pc(Y) + ' a year' + range + (f === 'year' || !(Y > 0) ? '' : ', or ' + per(first.rate));
  const start = borrows + ' over ' + span(n) + rate + o.without, all = A.none ? ', all of it principal.' : ', made up of ' + A.interest + ' of interest and ' + A.principal + ' of principal.';
  if(n === 1) return start + '. It is repaid in one payment of ' + A.all + (A.none ? '.' : ', of which ' + A.interest + ' is interest.');
  const equal = () => start + '. ' + (o.varies ? 'The first repayment is ' + A.all + all : o.free ? 'The repayment is ' + A.all + ' a ' + f + '.' : 'The repayment is ' + A.all + ' a ' + f + '. The first is made up of ' + A.interest + ' of interest and ' + A.principal + ' of principal, the last of ' + Z.interest + ' and ' + Z.principal + '.');
  if(t === 'flat') return o.free ? equal() : start + '. Each repayment is ' + A.principal + ' of principal and ' + A.interest + ' of interest, ' + A.all + ' in all. The interest comes to ' + F.P(x.n.totalInterest) + ' by the end.';
  if(t === 'bullet' || (t === 'deferred' && o.whole)) return start + '. Nothing is due until the last ' + f + ', when one payment of ' + Z.all + ' settles it' + (o.free ? '.' : ', of which ' + part({ payment: last.payment, interest: x.n.totalInterest }).interest + ' is interest.');
  if(t === 'balloon' && x.n.residualAmt > EPS) return start + ', with a residual of ' + F.pc(x.sc.residualPct) + ', or ' + F.E(x.n.residualAmt) + '. ' + (o.varies ? 'The first repayment is ' + A.all : 'The repayment is ' + A.all + ' a ' + f) + ', and the last one, with the residual in it, is ' + Z.all + '.';
  if(t === 'interestOnly' && o.whole) return start + '. ' + (o.free ? 'Nothing is due until the last ' + f + ', when ' + Z.all + ' is returned.' : o.varies ? 'The first repayment is ' + A.all + ', all of it interest, and the last one, with the amount borrowed in it, is ' + Z.all + '.' : 'It pays ' + A.all + ' of interest a ' + f + ', and ' + Z.all + ' in the last ' + f + '.');
  if(t === 'interestOnly' && k) return start + '. ' + (o.free ? 'Nothing is due for ' + opening(k) + ', and ' : o.varies ? 'The first repayment is ' + A.all + ', all of it interest, and the first after the interest-only period is ' : 'It pays ' + A.all + ' of interest ' + (k === 1 ? '' : 'a ' + f + ' ') + 'for ' + opening(k) + ', and ') + part(S[k]).all + (o.varies && !o.free ? '.' : ' a ' + f + ' after that.');
  if(t === 'deferred' && k) return start + '. Nothing is paid for ' + opening(k) + (o.free ? '' : ', and the debt grows to ' + F.P(S[k].startBal)) + '. ' + (o.varies ? 'The first repayment after that is ' + part(S[k]).all + '.' : 'The repayment after that is ' + part(S[k]).all + ' a ' + f + '.');
  return equal();
}

// A last payment that dwarfs the others is cut short in a figure, or they could not be read.
function cutShort(x){ const S = x.n.amort.schedule, most = Math.max(0, ...S.slice(0, -1).map(p => p.payment)); return most > EPS && S[S.length - 1].payment > 3 * most; }
// How far a loan that is paid off all along has come by the middle of its term.
function halfway(x, o){
  const S = x.n.amort.schedule, n = S.length, half = Math.floor(n / 2), k = Math.min(x.o.span, n), t = x.type;
  if(t !== 'knownPayment' && (o.free || t === 'flat' || t === 'bullet' || ((t === 'interestOnly' || t === 'deferred') && k) || (t === 'balloon' && x.n.residualAmt > EPS))) return '';
  return ' After ' + half + ' of the ' + n + ' ' + x.freq + 's, ' + Math.round(S[half - 1].endBal / S[0].startBal * 100) + '% of the amount borrowed is still owed.';
}
// What a loan's figure shows, beyond what its type's text has said. " of \u0001" is where the loan is named, if it has to be.
function shown(x, o){
  const S = x.n.amort.schedule, n = S.length, k = Math.min(x.o.span, n), t = x.type, f = x.freq, L = S[0].startBal, late = 'the last ' + f, of = ' of \u0001', on = ' on \u0001';
  const cut = o.cut && 'In the figure the last repayment' + of + ' is cut short and marked with its full amount.';
  if(t === 'knownPayment') return ['The last repayment' + of + ' brings the debt to zero.', x.n.amort.negAm && 'The debt' + on + ' grows wherever a repayment does not cover the interest.'];
  if(t === 'bullet' || (t === 'deferred' && o.whole)) return ['The left side' + of + ' is empty until ' + late + '.', o.free ? 'The debt' + on + ' stays level until then.' : 'The debt' + on + ' grows ' + (o.varies ? '' : 'by more each ' + f + ', ') + 'up to the marked point, which is the size of the one payment.'];
  if(t === 'interestOnly' && o.whole) return ['The debt' + on + ' stays level until ' + late + ', when it is returned all at once.', cut];
  if(t === 'interestOnly' && k) return ['The debt' + on + ' stays level for the first ' + (k === 1 ? f : k + ' ' + f + 's') + ' and falls ' + (o.free ? 'in equal steps after that.' : 'after that, once the repayments hold principal too.')];
  if(t === 'balloon' && x.n.residualAmt > EPS) return ['The debt' + on + ' falls to the dashed line, the residual, and the last repayment returns what is left.', cut];
  if(t === 'deferred' && k) return ['The left side' + of + ' is empty during the payment holiday, while the debt ' + (S[k].startBal > L + EPS ? 'grows to the marked point.' : 'stays level.') + ' The repayments after that bring it down to zero.'];
  if(o.free) return ['Every repayment' + of + ' is principal alone, so the debt falls in equal steps.'];
  if(t === 'flat') return ['The interest in the last repayment' + of + ' is as large as in the first, although the debt has been falling all along. It is charged on the dashed line, the amount first borrowed.'];
  return [o.varies ? 'The repayments' + of + ' change size where the rate does.' : 'Interest, the upper part of each repayment' + of + ', thins out towards the end, so the debt falls slowly at first and faster later.'];
}

/* ── What both reports say ── */
function methodology(d, input, R, F, X, as){
  const I = input.I, any = f => X.some(f), one = X.length === 1, D = any(x => x.n.down > EPS), F0 = any(x => x.dayFee), a = any(x => x.n.adminFee > EPS), L = X.filter(x => x.loan);
  d.section('Methodology');
  d.h('Two paths from the same cash');
  d.p('Both paths start with ' + F.E(I.availableCash) + '. Paying cash spends ' + F.E(I.purchaseCost) + ' on the day' + (I.availableCash - I.purchaseCost > EPS ? ' and leaves the rest' + (I.riskFreeRate > 0 ? ' invested' : ' in the bank') : ' and leaves nothing') + '.',
    'Financing spends only ' + (D || F0 ? R.list([D && 'the down payment', F0 && 'any fee due that day'].filter(Boolean)) : 'what is due that day, which here is nothing') + ', ' + (I.riskFreeRate > 0 ? 'keeps the rest invested at the same return' : 'keeps the rest in the bank') + ' and pays each repayment out of it.');
  d.math('path' + (D ? '_d' : '') + (F0 ? '_f' : '') + (a ? '_a' : ''));
  d.math('cash');
  d.where([['A', 'cash the buyer has on the day'], ['C', 'the cash price'], D && ['D', 'down payment'], F0 && ['F0', 'fee paid on the day'], ['W', 'cash still invested after repayment k'], ['Rk', 'repayment k'], a && ['a', 'admin fee on each repayment'],
    ['i', 'return on cash over one repayment period'], ['n', 'number of repayments']]);
  d.h('Net Benefit');
  d.p((L.some(x => x.out >= 0) ? 'When the last repayment is due, each path is left with cash or with a shortfall counted as money owed, and the two can be compared directly.' : 'Once the loan is repaid, nothing is owed on either path, so what is left can be compared directly.') + ' The difference is the Net Benefit: above zero, financing leaves the buyer with more; below zero, paying cash does.');
  d.math('nb');
  if(L.length){
    const seen = {}, where = (...rows) => { const fresh = rows.filter(r => r && !seen[r[0]]); fresh.forEach(r => { seen[r[0]] = 1; }); if(fresh.length) d.where(fresh); };
    loanTypes(d, input, R, F, L, where, one, as);
    d.h('What a loan costs a year');
    const Fx = L.some(x => x.n.fee > EPS), ax = L.some(x => x.n.adminFee > EPS);
    d.p('Loans of different shapes are compared by their effective rate: the yearly rate at which the repayments are worth exactly the amount borrowed.' + (Fx || ax ? ' The all-in rate counts the fees as well, which makes it the one to hold against the return on cash.' : ''));
    d.math('eff'); where(['re', 'effective rate per repayment period'], ['m', 'repayments a year']);
    if(Fx || ax){ d.math('allin' + (Fx ? '_f' : '') + (ax ? '_a' : '')); where(['ra', 'all-in rate per repayment period'], Fx && ['F', 'one-off fee'], ax && !a && ['a', 'admin fee on each repayment']); }
  }
  if(input.today && I.inflationRate > 0){
    d.h('Today’s money');
    d.p('Amounts that fall due years apart are not worth the same, so each is divided by the rise in prices up to its own date.' + (L.length ? ' A total is the sum of its parts, each brought back this way.' : ''));
    d.math('today'); d.where([['xt', 'an amount t years from now'], ['pi', 'inflation a year']]);
  }
}

function moneyLine(input, F, years){
  const I = input.I;
  return !input.today ? 'Amounts are in the money of the date they fall on, as a lender’s statement shows them. No allowance is made for rising prices.'
    : I.inflationRate > 0 ? 'Amounts are in today’s money. Prices are taken to rise ' + F.pc(I.inflationRate) + ' a year, so ' + F.E(100) + ' in ' + F.dur(years) + ' counts as ' + F.M(100 / Math.pow(1 + I.inflationRate / 100, years)) + ' here.'
    : 'Amounts are in today’s money, with prices taken to stand still, so they are the same as in the money of each date.';
}

function rateText(x, F){
  if(x.type === 'knownPayment') return 'Not quoted';
  return x.sc.rateMode === 'schedule' ? (x.floats ? 'Scheduled, part floating' : 'Scheduled') : F.pc2(x.sc.financeRate);
}
const fits = (s, w) => String(s).split(/\s+/).reduce((l, t) => { while(t.length > w){ l.push(t.slice(0, w)); t = t.slice(w); } const p = l[l.length - 1]; if(p && (p + ' ' + t).length <= w) l[l.length - 1] = p + ' ' + t; else l.push(t); return l; }, []);
const head = name => { const l = fits(name, 15); return l.length > 6 ? l.slice(0, 5).concat(l[5].slice(0, 13) + '…').join('\n') : l.join('\n'); };
// A table with a column for each offer, carried on in even parts when there are many.
function wide(d, key, caption, first, X, rows, more){
  const per = X.length <= 5 ? 5 : 4, parts = Math.ceil(X.length / per), size = Math.ceil(X.length / parts);
  for(let k = 0; k < parts; k++){
    const own = X.slice(k * size, (k + 1) * size);
    d.table(key, Object.assign({ caption, more: k > 0, cols: [{ head: first, left: true }].concat(more && !k && more.col ? [more.col] : [], own.map(x => ({ head: head(x.name) }))),
      rows: rows.map(r => [r[0]].concat(more && !k && more.col ? [r[1]] : [], own.map(x => r[2](x)))) }, more && more.total ? { total: more.total } : {}, more && more.note && k === parts - 1 ? { note: more.note } : {}));
  }
}

function inputs(d, input, R, F, X, sweep){
  const I = input.I, any = f => X.some(f), one = X.length === 1, quoted = X.filter(x => x.type !== 'knownPayment' && x.sc.freq !== 'yearly');
  d.section('Input Data');
  d.p('These are the figures entered for this study' + (sweep ? ', with the offer as it stood before any setting was changed' : '') + '.');
  d.h('Purchase');
  d.pairs([['Cash price', F.E(I.purchaseCost)], ['Cash available on the day', F.E(I.availableCash)]]);
  const span = x => R.group(x.o.span) + ' ' + x.freq + (x.o.span === 1 ? '' : 's');
  const rows = [
    ['Loan type', '', x => x.n && !x.loan ? 'None' : TYPE[x.type]],
    any(x => x.disc) && ['Price of the offer', '', x => F.E(x.o.price)],
    any(x => x.sc.downPaymentPct > 0) && ['Down payment', '', x => F.pc(x.sc.downPaymentPct)],
    ['Term', '', x => R.group(x.sc.termPeriods) + ' ' + x.freq + (x.sc.termPeriods === 1 ? '' : 's')],
    ['Repaid', '', x => R.cap(x.sc.freq)],
    ['Rate a year', '', x => rateText(x, F)],
    any(x => x.type === 'knownPayment') && ['Repayment', '', x => x.type !== 'knownPayment' ? '–' : x.o.pays.length > 1 ? 'Scheduled' : F.E(x.o.pays[0].amount)],
    any(x => x.type === 'interestOnly') && ['Interest alone for', '', x => x.type === 'interestOnly' ? span(x) : '–'],
    any(x => x.type === 'deferred') && ['Payment holiday', '', x => x.type === 'deferred' ? span(x) : '–'],
    any(x => x.type === 'balloon') && ['Residual at the end', '', x => x.type === 'balloon' ? F.pc(x.sc.residualPct) + ' of loan' : '–'],
    any(x => x.sc.feeAmt > 0) && ['One-off fee', '', x => !(x.sc.feeAmt > 0) ? 'None' : x.sc.feeType === 'pct' ? F.pc(x.sc.feeAmt) + ' of loan' : F.E(x.sc.feeAmt)],
    any(x => x.sc.feeAmt > 0) && ['How it is paid', '', x => !(x.sc.feeAmt > 0) ? '–' : FEE_PAID[x.sc.feeTreatment || 'upfront']],
    any(x => x.sc.adminFee > 0) && ['Admin fee', '', x => x.sc.adminFee > 0 ? F.E(x.sc.adminFee) + ' a ' + x.freq : 'None']
  ].filter(Boolean);
  d.h(one ? 'The loan offer' : 'Loan offers');
  if(one) d.pairs([['Name', X[0].name]].concat(rows.map(r => [r[0], r[2](X[0])])));
  else { d.p('{tab:offers} sets out the ' + F.many(X.length, 'offer') + ' as entered.'); wide(d, 'offers', 'The loan offers', '', X, rows); }
  const S = X.filter(x => x.sc.rateMode === 'schedule' && x.type !== 'knownPayment'), Q = X.filter(x => x.type === 'knownPayment' && x.o.pays.length > 1);
  const when = (x, p) => R.cap(x.freq) + (p.from === p.to ? ' ' + R.group(p.from) : 's ' + R.group(p.from) + ' to ' + R.group(p.to));
  const col = one ? [] : [{ head: 'Offer', left: true }], cell = (x, k) => one ? [] : [k ? '' : x.name];
  if(S.length){ d.p('{tab:rates} gives the rate through the term' + (one ? '' : ' of ' + R.list(S.map(x => x.q))) + '.');
    d.table('rates', { caption: 'Rate schedule', cols: col.concat([{ head: 'Repayments', left: true }, { head: 'Rate a year' }]), rows: [].concat(...S.map(x => x.o.rates.map((p, k) => cell(x, k).concat([when(x, p), p.max - p.min > 1e-9 ? F.pc2(p.min) + ' to ' + F.pc2(p.max) : F.pc2(p.min)])))) }); }
  if(Q.length){ d.p('{tab:pays} gives the repayments the lender names' + (one ? '' : ' for ' + R.list(Q.map(x => x.q))) + '.');
    d.table('pays', { caption: 'Repayment schedule', cols: col.concat([{ head: 'Repayments', left: true }, { head: 'Each' }]), rows: [].concat(...Q.map(x => x.o.pays.map((p, k) => cell(x, k).concat([when(x, p), F.E(p.amount)])))) }); }
  d.h('Cash and rates');
  d.pairs([['Return on cash', F.pc2(I.riskFreeRate) + ' a year'], quoted.length > 0 && ['Loan rates are quoted as', I.rateConvention === 'nominal' ? 'Nominal annual (APR)' : 'Effective annual (EAR)'],
    input.today && ['Inflation', F.pc2(I.inflationRate) + ' a year'], ['Amounts shown in', input.today ? 'Today’s money' : 'Money of each date'],
    !sweep && input.target !== 'netBenefit' && ['Offers ranked by', input.target === 'lowestInterest' ? 'Lowest total interest' : 'Lowest financing cost']]);
}

/* ── Assumptions, shared by both reports ── */
function cashLines(input, R, F, X){
  const I = input.I, rf = I.riskFreeRate, priced = X.filter(x => x.disc), out = X.filter(x => x.loan && x.out > 0);
  return ['The buyer has ' + F.E(I.availableCash) + ' and adds nothing to it later. ' + (rf > 0 ? 'What is not spent earns ' + F.pc(rf) + ' a year throughout, whatever happens to interest rates, and each repayment is taken out of it.' : 'What is not spent earns nothing, and each repayment is taken out of it.'),
    out.length > 0 && (X.length === 1 ? 'That cash does not cover every repayment. It runs out ' + ends(out[0], F) + ', and what is still to be paid then is' : (out.length === X.length ? 'That cash covers all the repayments of none of the loans' : out.length > 3 ? 'With ' + R.count(out.length) + ' of the offers that cash does not cover every repayment' : 'With ' + R.list(out.map(x => x.q)) + ' that cash does not cover every repayment') + ', and what is still to be paid when it runs out is') +
      (rf > 0 ? ' counted as money owed at the same ' + F.pc(rf) + ' a year.' : ' counted as money owed at no interest.'),
    'Tax is left out: ' + (rf > 0 ? 'the return on cash is not taxed and ' : '') + 'loan interest is not deducted.',
    (priced.length ? 'Paying cash costs ' + F.E(I.purchaseCost) + ' and each offer charges the price in {sec:Input Data}. A lower price is money that stays invested.' : 'The purchase costs ' + F.E(I.purchaseCost) + ' either way.') + ' What it is later worth is the same on both paths and is not counted.'];
}
const ends = (x, F) => x.out >= x.n.n ? 'with the last repayment' : 'after ' + F.dur(x.out / x.n.ppy);

/* ── The comparison ── */
function facts(input, R, F){
  const I = input.I, all = input.offers, twice = o => all.filter(p => p.name === o.name).length > 1;
  const X = all.filter(o => o.run).map(o => known(o, input, F, twice)), lost = all.filter(o => !o.run).map(o => known(o, input, F, twice));
  // Offers that end on different dates are ranked where the longest ends: a lead or a gap goes on earning until then, as the tool ranks them.
  X.forEach(x => { x.atEnd = x.nb ? x.n.netBenefit * Math.pow(1 + I.riskFreeRate / 100, input.years - x.years) : 0; });
  const lead = X[R.argmax(X.map(x => x.atEnd))], near = X[R.argmax(X.map(x => x.nb))], cash = X.every(x => x.nb < 0), hero = cash ? near : lead;
  const W = input.wealth, end = W.xs.length - 1;
  X.forEach((x, k) => {
    // The offer's line in Figure 1 against the cash line: where it starts, where it ends, and where they cross.
    const y = W.lines[k].y, g = y.map((v, j) => { const q = v - W.cash[j]; return Math.abs(q) <= EPS ? 0 : q; }), turns = []; let was = 0;
    g.forEach((v, j) => { const s = Math.sign(v); if(s && was && s !== was){ const p = g[j - 1], t = W.xs[j - 1] + (W.xs[j] - W.xs[j - 1]) * (p === 0 ? 0 : p / (p - v)); turns.push({ up: s > 0, at: x.n ? Math.ceil(t / W.upy * x.n.ppy - 1e-9) / x.n.ppy : Math.ceil(t - 1e-9) / W.upy }); } if(s) was = s; });
    Object.assign(x, { g, turns, first: g[0], final: g[end], above: g.every(v => v >= 0) && g.some(v => v > 0), below: g.every(v => v <= 0) && g.some(v => v < 0) });
    const L = W.lines[k]; if(L.lo) x.band = [L.lo[end], L.hi[end]].sort((a, b) => a - b);
    if(x.r.bandLo && x.r.bandHi) x.nbBand = [x.r.bandLo.netBenefit, x.r.bandHi.netBenefit].sort((a, b) => a - b);
  });
  return { I, X, lost, lead, near, cash, hero, N: X.length, rf: I.riskFreeRate, C: I.purchaseCost, A: I.availableCash, rest: I.availableCash - I.purchaseCost, one: X.length === 1,
    sameEnd: X.every(x => Math.abs(x.years - input.years) < 1e-9), years: input.years, W, end, loans: X.filter(x => x.loan), today: input.today && I.inflationRate > 0 };
}
const WHY = { upfront: 'its down payment and fee come to more than the cash available', fee: 'a fee of the whole loan leaves nothing to pay for the purchase with', unsolvable: 'no rate of interest lets its repayments pay the loan off' };

// Offers ranked by interest or cost, and the one that ranks first is not the one that leaves the most.
const ranksElse = (x, input) => input.target !== 'netBenefit' && !x.cash && x.N > 1 && x.hero.nb > 0 && x.X.find(o => o.o.i === input.best) !== x.hero;
// The cash left on the day, to the unit where rounding would hide what was paid out of it.
function kept(x, F){ const v = x.hero.n.cashAfter; return x.A - v > EPS && F.say(v).replace('about ', '') === F.say(x.A).replace('about ', '') ? F.E(v) : F.say(v); }

function summary(d, x, R, F, input){
  const { X, hero, N, rf, cash } = x, earns = rf > 0 ? 'the ' + F.pc(rf) + ' the cash earns' : 'the cash, which earns nothing', after = o => ' after ' + F.dur(o.years);
  const inc = o => o.fees ? ', fees included,' : '', off = o => Math.abs(o.disc);
  d.section('Executive Summary');
  /* The situation and the question */
  const priced = X.filter(o => o.disc);
  d.p('A buyer with ' + F.E(x.A) + ' in cash can ' + (x.rest > EPS ? 'pay for ' + F.a(x.C) + ' purchase in full today, or finance it and keep more of the cash ' : 'spend all of it on ' + F.a(x.C) + ' purchase today, or finance the purchase and keep the cash ') + (rf > 0 ? 'invested at ' + F.pc(rf) + ' a year' : 'in the bank') + '.',
    'This study compares paying cash with ' + (N === 1 ? 'one loan offer, ' + hero.q + ', and works out' : F.many(N, 'loan offer') + ', to find') + ' which leaves the buyer with more once the loan is repaid.',
    x.lost.length > 0 && (x.lost.length === 1 ? 'One more, ' + x.lost[0].q + ', could not be worked out, because ' + WHY[x.lost[0].o.why] + '.' : F.many(x.lost.length, 'more offer').replace(/^./, c => c.toUpperCase()) + ' could not be worked out, for the reasons in {sec:Assumptions}.'),
    priced.length === 1 && 'With ' + (N === 1 ? 'the offer' : priced[0].q) + ', the price is ' + F.say(off(priced[0])) + (priced[0].disc > 0 ? ' below' : ' above') + ' the cash price.',
    priced.length > 1 && 'The offers do not all charge the cash price.');
  /* The answer */
  const costs = X.every(o => o.loan && !o.disc && o.n.allInRate != null && o.n.allInRate > rf + EPS), cheap = costs && X.reduce((p, o) => o.n.allInRate < p.n.allInRate ? o : p), r = hero.n.allInRate;
  const off1 = ranksElse(x, input), worst = X.reduce((p, o) => o.nb < p.nb ? o : p), rest = X.filter(o => o !== hero), other = rest[0];
  if(cash){
    d.p('Paying cash comes out best.', costs && N > 1 && 'Every offer costs more a year than the cash earns: the cheapest works out at ' + F.pc(cheap.n.allInRate) + (cheap.fees ? ', fees included' : '') + ', against ' + F.pc(rf) + '.',
      costs && N === 1 && 'The loan costs ' + F.pc(r) + ' a year' + (hero.fees ? ' once its fees are counted' : '') + ', while the cash ' + (rf > 0 ? 'earns ' + F.pc(rf) : 'earns nothing') + '.',
      (N === 1 ? 'Financing' : 'The closest offer, ' + hero.q + ',') + ' ends ' + F.say(hero.nb) + ' behind' + after(hero) + (x.today ? ', in today’s money' : '') + '.',
      costs && N > 1 && cheap !== hero && hero.years < cheap.years - 1e-9 && r > cheap.n.allInRate + 0.1 && 'Its loan costs ' + F.pc(r) + ' a year' + (inc(hero) || ',') + ' more than the ' + F.pc(cheap.n.allInRate) + ' of ' + cheap.q + ', the cheapest, but it runs for a shorter time.',
      !costs && hero.loan && r != null && (hero.disc > 0 ? 'Its lower price is not enough: the loan costs ' + F.pc(r) + ' a year' + inc(hero) + ' against ' + earns + ', and that takes back more than the ' + F.say(hero.disc).replace('about ', '') + ' saved.'
        : hero.disc < 0 ? (r > rf ? 'It charges more than the cash price, and its loan costs more than the cash earns.' : 'Its loan is cheap enough, at ' + F.pc(r) + ' a year against ' + earns + ', but not by enough to make up for the higher price.')
        : 'Its loan costs ' + F.pc(r) + ' a year' + inc(hero) + ' against ' + earns + '.'));
  } else if(hero.nb === 0){
    d.p((N === 1 ? 'Financing' : hero.q) + ' and paying cash end level' + after(hero) + '.', !hero.loan ? 'Nothing is borrowed: it is paid in full on the day at the cash price, the same as a cash purchase.' : !hero.disc && 'Its loan costs exactly what the cash earns, so neither side gains.',
      rest.length > 0 && rest.every(o => o.nb === 0) && (rest.length === 1 ? 'The other offer, ' + other.q + ', ends level too.' : 'So do all the others.'),
      rest.length > 0 && rest.every(o => o.nb < 0) && (rest.length === 1 ? 'The other offer, ' + other.q + ', ends ' + F.say(other.nb) + ' behind' + after(other) + '.' : 'All the others end behind paying cash.'));
  } else {
    d.p('Financing comes out best' + (N > 1 ? ', with ' + hero.q : '') + (off1 ? ', which is not the offer ranked first on ' + (input.target === 'lowestInterest' ? 'interest' : 'financing cost') : '') + '. It ends ' + F.say(hero.nb) + ' ahead of paying cash' + after(hero) + (x.today ? ', in today’s money' : '') + '.',
      !hero.loan ? 'Nothing is borrowed: it is paid in full on the day, at a price ' + F.say(hero.disc) + ' lower.' : r == null ? ''
      : hero.disc > 0 ? (r > rf + EPS ? 'Its loan costs more than the cash earns, ' + F.pc(r) + ' a year against ' + F.pc(rf) + ', so the lead comes from its price, which is ' + F.say(hero.disc) + ' below the cash price.' : 'Its price is ' + F.say(hero.disc) + ' lower, and its loan costs ' + (r < rf - EPS ? 'less than the cash earns, ' + F.pc(r) + ' a year against ' + F.pc(rf) : 'just what the cash earns') + '.')
      : hero.disc < 0 ? 'It charges ' + F.say(hero.disc) + ' more than the cash price, and makes up for it with a loan at ' + F.pc(r) + ' a year against ' + earns + '.'
      : r < -EPS ? 'Its repayments add up to less than the amount borrowed.' : r < EPS ? 'It charges nothing for the credit, while the cash it leaves free earns ' + F.pc(rf) + ' a year.' : 'Its loan costs ' + F.pc(r) + ' a year' + (inc(hero) || ',') + ' less than ' + earns + '.');
  }
  /* What it changes: the other offers, and what the difference is made of */
  const money = hero.n.totalFinanceCost, what = hero.n.totalInterest > EPS ? (hero.fees ? 'interest and fees' : 'interest') : 'fees', earned = hero.earn, turn = hero.turns.length === 1 && hero.turns[0], late = o => o.nb > hero.nb && !cash;
  const tied = N > 1 && hero.nb === 0, It = tied ? hero.q : 'It';
  const made = !hero.loan || !(money > EPS) ? ''
    : x.today ? (tied ? 'The ' + what + ' on ' + hero.q : 'Its ' + what) + (what === 'interest' ? ' comes' : ' come') + ' to ' + F.say(hero.r.totalFinanceCost) + '.'
    : !(earned > EPS) ? (rf > 0 ? '' : 'All of the ' + what + ' it pays, ' + F.say(money) + ', is a loss, since the cash kept back earns nothing.')
    : hero.disc ? 'Three things make up the difference: ' + F.say(hero.disc) + (hero.disc > 0 ? ' less' : ' more') + ' on the price, ' + F.say(earned) + ' more earned on the cash kept back, and ' + F.say(money) + ' of ' + what + '.'
    : cash && -hero.nb < 0.35 * money ? (N === 1 ? 'It' : hero.q) + ' pays ' + F.say(money) + ' in ' + what + ', yet ends only ' + F.say(hero.nb) + ' behind, because the cash it leaves free goes on earning.'
    : cash ? 'The ' + what + ' on ' + (N === 1 ? 'it' : hero.q) + (what === 'interest' ? ' comes to ' : ' come to ') + F.say(money) + ', of which the cash it leaves free earns back ' + F.say(earned) + '.'
    : hero.nb === 0 ? It + ' pays ' + F.say(money) + ' in ' + what + ', and the extra cash it keeps invested earns exactly that.'
    : 'It pays ' + F.say(money) + ' in ' + what + ', and the extra cash it keeps invested earns ' + F.say(earned) + '.';
  const cross = turn && turn.at > 0 && turn.at < hero.years - 1e-9 && (cash && !turn.up ? (N === 1 ? 'The offer' : hero.q) + ' is ahead for ' + F.first(turn.at) + ' and falls behind from then on.' : !cash && turn.up ? (hero.dayFee && !hero.disc ? 'Its fee puts it behind at first, and it' : 'It starts behind and') + ' draws ahead after ' + F.dur(turn.at) + '.' : '');
  const line = o => o.nb > 0 ? 'also beats paying cash, by ' + F.say(o.nb) + after(o) : o.nb < 0 ? (cash ? 'ends ' + F.say(o.nb) + ' behind' + after(o) : 'falls ' + F.say(o.nb) + ' short of paying cash' + after(o)) : 'ends level with paying cash';
  const beat = X.filter(o => o.nb > 0).length, alike = rest.length > 0 && rest.every(o => F.say(o.nb) === F.say(hero.nb) && Math.sign(o.nb) === Math.sign(hero.nb) && Math.abs(o.years - hero.years) < 1e-9);
  const others = N === 1 || hero.nb === 0 ? '' : alike ? (N === 2 ? 'The other offer, ' + other.q + ', ends in the same place to within a rounding.' : 'The other offers end in the same place to within a rounding.')
    : N === 2 ? 'The other offer, ' + other.q + ', ' + line(other) + (late(other) ? ', a larger figure only because it has longer to grow' : '') + '.'
    : cash ? 'The furthest behind is ' + worst.q + ', by ' + F.say(worst.nb) + after(worst) + '.'
    : beat === N ? 'All ' + R.count(N) + ' offers beat paying cash.' : beat > 1 ? R.cap(R.count(beat)) + ' of the ' + R.count(N) + ' offers beat paying cash, and ' + worst.q + (worst.nb < 0 ? (X.filter(o => o.nb < 0).length === 1 ? ' falls short, by ' : ' falls furthest short, by ') + F.say(worst.nb) + after(worst) : ' ends level with it') + '.'
    : (N === 3 ? 'Neither of the other two beats' : 'None of the other ' + R.count(N - 1) + ' offers beats') + ' paying cash.' + (worst.nb < 0 ? ' The weakest, ' + worst.q + ', falls ' + F.say(worst.nb) + ' short' + after(worst) + '.' : '');
  d.p(made, cross, others);
  /* Ranked another way */
  if(input.target !== 'netBenefit'){
    const t = X.find(o => o.o.i === input.best), int = input.target === 'lowestInterest', v = int ? t.r.totalInterest : t.r.totalFinanceCost;
    if(N > 1) d.p('The offers were ranked by ' + (int ? 'the interest they charge' : 'what they cost in interest and fees') + '. On that measure ' + t.q + ' comes first, ' + (v > EPS ? 'at ' + F.say(v) : 'at nothing at all') + (t === hero && !cash ? ', and it is also the offer that leaves the most.' : t === hero ? ', the same offer that ends closest to paying cash.' : ', though it ' + (t.nb > 0 ? 'ends ' + F.say(t.nb) + ' ahead of paying cash, less than ' + hero.q + ' does.' : t.nb < 0 ? 'ends ' + F.say(t.nb) + ' behind paying cash.' : 'only ends level with paying cash.')));
  }
  /* What it is worth, or asks for */
  if(hero.loan && hero.n.cashAfter - x.rest > EPS)
    d.p((cash ? 'What financing does give is cash in hand.' : 'Financing also leaves cash in hand.') + ' On the day the buyer keeps ' + kept(x, F) + ' with ' + (N === 1 ? 'the loan' : hero.q) + ', against ' + (x.rest > EPS ? F.say(x.rest) : 'nothing') + ' after paying in full, and in return owes ' + hero.pays + (hero.none || hero.n.n === 1 ? '' : ' for ' + F.dur(hero.years)).replace(/^( for .*)$/, hero.lump ? '' : '$1') + (x.today ? ', in the money of each date' : '') + '.',
      hero.out > 0 && 'That cash runs out ' + ends(hero, F) + (hero.out >= hero.n.n ? ', which it does not quite cover' : ', before the loan is repaid') + '; the rest is counted as money owed at ' + (rf > 0 ? 'the rate the cash earned.' : 'no interest.'));
  /* How to read it */
  const fl = X.filter(o => o.nbBand && o.nbBand[1] - o.nbBand[0] > 0.5), f = fl.includes(hero) ? hero : fl[0];
  const bk = f && f.nbBand, edge = bk && (bk[1] < 0 ? F.say(bk[1]) + ' to ' + F.say(bk[0]) + ' behind' : bk[0] > 0 ? F.say(bk[0]) + ' to ' + F.say(bk[1]) + ' ahead of' : 'anywhere from ' + F.say(bk[0]) + ' behind to ' + F.say(bk[1]) + ' ahead of');
  d.p(f && 'The rate of ' + (N === 1 ? 'the loan' : f.q) + ' floats. The figures take the middle of its range; across the whole range the offer ends ' + edge + ' paying cash.');
  // With no difference in price the all-in rate is the return on cash at which the two sides end level.
  const level = !hero.disc && r != null && r > EPS && hero.loan ? r : null;
  d.p(rf > 0 ? 'Every figure takes the cash to earn ' + F.pc(rf) + ' a year, untaxed, for the whole time.' : 'Every figure takes the cash to earn nothing for the whole time.',
    level != null && cash && costs && (fl.length ? 'With the floating rate at the middle of its range, financing' : 'Financing') + ' would come out ahead only if the cash earned more than ' + F.pc(cheap.n.allInRate) + ' a year.',
    level != null && !cash && hero.nb > 0 && (hero.nbBand ? 'With its floating rate at the middle of its range, ' : '') + (N === 1 ? (hero.nbBand ? 'financing' : 'Financing') : hero.q) + ' stays ahead of paying cash as long as the cash earns more than ' + F.pc(level) + '.',
    '{sec:Assumptions} lists what else the result rests on.');
}

function assumptions(d, x, R, F, input){
  const { X, N, I } = x;
  d.section('Assumptions');
  d.p('The comparison rests on the points below, on top of the figures in {sec:Input Data}.');
  d.h('Cash and the purchase');
  d.bullets(cashLines(input, R, F, X));
  d.h('The ' + (N === 1 ? 'loan' : 'loans'));
  const fl = X.filter(o => o.nbBand);
  d.bullets([
    N === 1 ? 'The offer is scored when it ends, after ' + F.dur(x.years) + ', against paying cash over the same time.' : x.sameEnd ? 'Every offer is scored after ' + F.dur(x.years) + ', when the loans end, against paying cash over the same time.'
      : 'Each offer is scored when it ends, against paying cash over the same time. To rank offers of different lengths, each result is carried to the end of the longest, ' + F.dur(x.years) + (x.rf > 0 ? ', at the ' + F.pc(x.rf) + ' the cash earns.' : '.'),
    x.loans.length > 0 && 'The first repayment falls one period after the purchase. Every repayment is made on time, and no loan is repaid early.'.replace('no loan is', N === 1 ? 'the loan is not' : 'no loan is'),
    fl.length > 0 && 'The floating rate of ' + (N === 1 ? 'the loan' : R.list(fl.map(o => o.q))) + ' is held at the middle of its range. The lowest and highest rates are worked out as two more cases, not as a forecast.',
    x.lost.length > 0 && x.lost.map(o => o.q + ' is not part of the comparison, because ' + WHY[o.o.why]).join('. ') + '.'
  ]);
  d.h('How amounts are shown');
  d.bullets([moneyLine(input, F, x.years)]);
}

/* ── Figures ── */
const css = n => getComputedStyle(document.body).getPropertyValue(n).trim();
function legend(items, canvas){
  const K = canvas.width / canvas.clientWidth || 3, g = document.createElement('canvas').getContext('2d'), font = '500 ' + 12 * K + 'px "DM Sans", sans-serif', ink = css('--text'), W = SharedLegend.W * K;
  g.font = font;
  return { rows: SharedLegend.layout(items, s => g.measureText(s).width, canvas.width - 24 * K, W, 7 * K, 20 * K),
    row(c, row, left, y){ let at = left; c.font = font; c.textBaseline = 'middle'; c.textAlign = 'left';
      row.items.forEach(it => { SharedLegend.paint(c, it.swatch, at, y, K); at += W + 7 * K; c.fillStyle = ink; c.fillText(it.label, at, y); at += c.measureText(it.label).width + 20 * K; }); } };
}
function draw(R, el, datasets, x, y){
  const grid = css('--chart-grid'), ink = css('--chart-text'), font = { size: 12, family: '"DM Sans", sans-serif' };
  const c = new Chart(el.canvas, { type: 'line', data: x.labels ? { labels: x.labels, datasets } : { datasets }, options: { responsive: true, maintainAspectRatio: false, animation: false, events: [], layout: { padding: { top: 6, right: 14 } }, plugins: { legend: { display: false }, tooltip: { enabled: false } },
    scales: { x: Object.assign(x.labels ? { type: 'category' } : { type: 'linear', bounds: 'data', min: x.min, max: x.max }, { title: { display: true, text: x.title, color: ink, font }, ticks: Object.assign({ color: ink, font, maxTicksLimit: 12, maxRotation: 0 }, x.labels ? {} : { callback: x.tick || (v => R2(v)) }), grid: { color: grid } }),
      y: { title: { display: true, text: y.title, color: ink, font }, ticks: { color: ink, font, callback: y.tick }, grid: { color: grid } } } } });
  const pic = R.picture(el.canvas, legend(datasets.filter(q => q.label).map(q => ({ label: q.label, swatch: q.spec || SharedLegend.specOf(q) })), el.canvas));
  c.destroy();
  return pic;
}
const R2 = v => String(+(+v).toFixed(2));
// A figure drawn as an SVG, 700 wide: its letters (over: the ground's colour, kept clear around them), and the picture it makes.
const text = (x, y, s, o) => '<text x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" font-size="' + (o.size || 11.5) + '" fill="' + (o.fill || css('--chart-text')) + '" text-anchor="' + (o.anchor || 'middle') + '"' + (o.turn ? ' transform="rotate(-90 ' + x + ' ' + y + ')"' : '') + (o.bold ? ' font-weight="700"' : '') + (o.over ? ' paint-order="stroke" stroke="' + o.over + '" stroke-width="4"' : '') + '>' + String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;') + '</text>';
function drawing(R, out, h){
  const pic = R.vector('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 700 ' + h.toFixed(0) + '">' + out + '</svg>');
  pic.svg = pic.svg.replace('<svg ', '<svg width="' + pic.w + '" height="' + pic.h + '" '); // a size of its own, for whatever opens it as a picture
  return pic;
}
// Money on an axis, short: $1.2m, $45k.
function tick(cur, step){ return v => { const a = Math.abs(v), s = a >= 1e9 ? [1e9, 'b'] : a >= 1e6 ? [1e6, 'm'] : a >= 1e4 ? [1e3, 'k'] : [1, '']; return (v < 0 ? '−' : '') + cur + String(+(a / s[0]).toFixed(s[1] ? 2 : a < 10 && a % 1 ? 2 : 0)).replace(/\B(?=(\d{3})+(?!\d))/g, s[1] ? '' : ',') + s[1]; }; }

// The loans of one type as their lenders run them, each under its own name: what every repayment is made of, and the debt after it.
// Three to a picture at most. The colours are those of the Loan Types page.
const PART = { principal: '#1F8A6B', interest: '#B45309', debt: '#3A71C8' };
const COUNT = { week: [1, 2, 4, 13, 26, 52, 104, 156, 260], fortnight: [1, 2, 4, 13, 26, 52, 78, 130, 260], month: [1, 2, 3, 6, 12, 24, 36, 48, 60, 120], year: [1, 2, 3, 5, 10] };
function loanFigures(all, as, R, F, input){
  const S = x => x.n.amort.schedule, most = x => { const P = S(x).map(p => p.payment); return cutShort(x) ? Math.max(...P.slice(0, -1)) * 1.6 : Math.max(...P) * 1.02; };
  // What the last lump settles stands to the end, and then goes at once.
  const lump = x => { const P = S(x), last = P[P.length - 1].payment; return P.filter(p => p.payment > EPS).length === 1 ? last : x.type === 'balloon' && x.n.residualAmt > EPS ? x.n.residualAmt : cutShort(x) && x.type === 'interestOnly' ? P[0].startBal : 0; };
  const peak = x => Math.max(S(x)[0].startBal, lump(x), ...S(x).map(p => p.endBal)) * 1.13;
  // Loans repaid as often as each other are drawn to one scale, unless one of them would be too small in it to read.
  const alike = all.every(x => x.freq === all[0].freq), scale = (f, same) => { const v = all.map(f), top = Math.max(...v); return x => same && Math.min(...v) >= top * 0.3 ? top : f(x); };
  const to = { n: scale(x => x.n.n, alike), pay: scale(most, alike), debt: scale(peak, true) }, count = Math.ceil(all.length / 3), pics = [];
  for(let i = 0, at = 0; i < count; i++){
    const few = Math.ceil((all.length - at) / (count - i)), group = all.slice(at, at + few), H = all.length > 1 ? 108 : 130, row = H + 98; at += few;
    pics.push(R.stage(700, {}, () => drawing(R, group.map((x, j) => '<g>' + loanRow(x, as, j * row, H, { n: to.n(x), pay: to.pay(x), debt: to.debt(x) }, lump(x), R, F, input) + '</g>').join(''), few * row - 12)));
  }
  return pics;
}
// One loan: its name, its repayments on the left and its debt on the right, from y down, H high, to the scale given.
function loanRow(x, as, y0, H, to, lump, R, F, input){
  const S = x.n.amort.schedule, n = S.length, t = x.type, L = S[0].startBal, last = S[n - 1], k = Math.min(x.o.span, n), once = S.filter(p => p.payment > EPS).length === 1, sum = x.n.totalInterest, less = sum < -EPS, res = t === 'balloon' && x.n.residualAmt > EPS, cut = cutShort(x);
  const T = y0 + 46, base = T + H, pt = v => v.toFixed(2), short = tick(input.symbol), every = COUNT[x.freq].find(c => to.n / c <= 6) || Math.ceil(to.n / 6), ink = css('--text'), muted = css('--muted'), grid = css('--chart-grid');
  const name = x.name.length > 60 ? x.name.slice(0, 58) + '…' : x.name;
  let out = text(0, y0 + 13, name + (as ? ', ' + as : ''), { anchor: 'start', bold: 1, size: 12.5, fill: ink });
  const panel = (from, title, max, at) => { // its frame: round steps up the side, the periods along the foot
    const pow = Math.pow(10, Math.floor(Math.log10(max / 5))), ends = q => Math.ceil(max / q - 1e-9) * q, step = [10, 5, 2.5, 2, 1].map(q => q * pow).filter(q => max / q <= 5 + 1e-9 && max / q > 2).reduce((a, q) => ends(q) < ends(a) - 1e-9 * max ? q : a), top = ends(step), marks = [];
    for(let v = 0; v <= top + step / 2; v += step) marks.push(v);
    const x0 = from + 10 + Math.max(...marks.map(v => short(v).length)) * 6.6, w = from + 326 - x0, y = v => base - Math.min(v, top) / top * H;
    marks.forEach(v => { out += '<line x1="' + pt(x0) + '" y1="' + pt(y(v)) + '" x2="' + pt(x0 + w) + '" y2="' + pt(y(v)) + '" stroke="' + grid + '" stroke-width="' + (v ? 0.7 : 1.2) + '"/>' + text(x0 - 6, y(v) + 4, short(v), { anchor: 'end' }); });
    for(let i = at ? every : 0; i <= to.n; i += every) out += text(x0 + (i - at) / to.n * w, base + 16, i, {});
    out += text(from, y0 + 33, title, { anchor: 'start', size: 12, fill: ink }) + text(x0 + w / 2, base + 33, R.cap(x.freq) + 's', { size: 12 });
    return { x0, w, y };
  };

  /* The repayments: principal below, interest on top, or one colour where less is repaid than was borrowed. */
  const P = panel(0, 'Each repayment', to.pay, 0.5), slot = P.w / to.n, end = P.x0 + n * slot, bars = once || slot >= 4.2;
  const whole = once && !less ? L : 0, split = p => less ? p.payment : Math.max(0, Math.min(p.payment, whole || p.principal)), box = (a, w, lo, hi, c) => hi - lo > 1e-9 ? '<rect x="' + pt(a) + '" y="' + pt(P.y(hi)) + '" width="' + pt(w) + '" height="' + pt(P.y(lo) - P.y(hi)) + '" fill="' + c + '"/>' : '';
  const bar = (p, a, w) => { const low = split(p), y = P.y(low); out += box(a, w, 0, low, PART.principal) + box(a, w, low, p.payment, PART.interest) + (bars && y - P.y(p.payment) > 5 && base - y > 5 ? '<rect x="' + pt(a) + '" y="' + pt(y - 0.6) + '" width="' + pt(w) + '" height="1.2" fill="#FFFFFF"/>' : ''); };
  const thick = Math.min(24, Math.max(once ? 14 : bars ? 3 : 5, slot * 0.78)), left = i => Math.min(P.x0 + (i + 0.5) * slot - thick / 2, end - thick);
  if(bars) S.forEach((p, i) => { if(p.payment > EPS) bar(p, left(i), thick); });
  else { // too many to tell apart: one band for each part, a step at each repayment
    const own = cut ? S.slice(0, -1) : S, band = (f, c) => { let path = 'M' + pt(P.x0) + ' ' + pt(base), was = base; own.forEach((p, i) => { const y = P.y(f(p)); if(Math.abs(y - was) > 0.04){ path += 'H' + pt(P.x0 + i * slot) + 'V' + pt(y); was = y; } }); return '<path d="' + path + 'H' + pt(P.x0 + own.length * slot) + 'V' + pt(base) + 'Z" fill="' + c + '"/>'; };
    if(!less && sum > EPS) out += band(p => p.payment, PART.interest);
    out += band(split, PART.principal);
    if(cut) bar(last, end - thick, thick);
  }
  if(cut){ const a = bars ? left(n - 1) : end - thick, y = P.y(last.payment); out += '<path d="M' + pt(a - 3) + ' ' + pt(y + 17) + 'L' + pt(a + thick + 3) + ' ' + pt(y + 11) + '" stroke="#FFFFFF" stroke-width="3.5" fill="none"/>' + text(a - 6, y + 13, F.P(last.payment), { anchor: 'end', fill: ink, over: '#FFFFFF' }); }
  const key = less ? [['Repayment', PART.principal, 78]] : [['Principal', PART.principal, 68]].concat(sum > EPS ? [['Interest', PART.interest, 62]] : []); let kx = P.x0 + P.w - key.reduce((w, q) => w + q[2] + 14, -14);
  key.forEach(q => { out += '<rect x="' + pt(kx) + '" y="' + (y0 + 24) + '" width="13" height="10" rx="2" fill="' + q[1] + '"/>' + text(kx + 19, y0 + 33, q[0], { anchor: 'start', size: 12, fill: ink }); kx += q[2] + 14; });

  /* The debt. */
  const D = panel(362, 'Debt still owed', to.debt, 0), X = i => D.x0 + i / to.n * D.w, gap = Math.ceil(n / 300);
  let line = 'M' + pt(X(0)) + ' ' + pt(D.y(L)); S.forEach((p, i) => { const j = i + 1; if(j === n && lump) line += 'L' + pt(X(n)) + ' ' + pt(D.y(lump)); if(j % gap === 0 || j === k || j >= n - 1) line += 'L' + pt(X(j)) + ' ' + pt(D.y(p.endBal)); });
  out += '<path d="' + line + 'L' + pt(X(0)) + ' ' + pt(base) + 'Z" fill="' + PART.debt + '" fill-opacity="0.12"/>';
  const level = (v, says, up) => { out += '<path d="M' + pt(D.x0) + ' ' + pt(D.y(v)) + 'H' + pt(D.x0 + D.w) + '" stroke="' + muted + '" stroke-width="1.4" stroke-dasharray="6 4" fill="none"/>' + text(up ? D.x0 + D.w : D.x0 + 7, D.y(v) + (up || base - D.y(v) < 22 ? -6 : 15), says, { anchor: up ? 'end' : 'start', fill: ink, over: up ? '#FFFFFF' : '#E7EEF8' }); }; // the ground: the page, or the wash under the debt
  if(t === 'flat' && sum > EPS) level(L, 'Interest is charged on ' + F.E(L), true);
  if(res) level(x.n.residualAmt, 'Residual, ' + F.E(x.n.residualAmt));
  out += '<path d="' + line + '" stroke="' + PART.debt + '" stroke-width="2.2" stroke-linejoin="round" fill="none"/>';
  // The most the debt grows to, where nothing is paid at first.
  const at = once ? n : t === 'deferred' && k && k < n ? k : 0, high = once ? last.payment : at ? S[at].startBal : 0, far = at > to.n * 0.6;
  if(at && high > L + EPS) out += '<circle cx="' + pt(X(at)) + '" cy="' + pt(D.y(high)) + '" r="4.2" fill="' + PART.debt + '" stroke="#FFFFFF" stroke-width="1.6"/>' + text(X(at) + (far ? 4 : -4), D.y(high) - 9, F.P(high), { anchor: far ? 'end' : 'start', fill: ink, over: '#FFFFFF' });
  return out;
}

function figures(x, R, input, F){
  const W = x.W, D = input.debt, yrs = x.years >= 2, u = yrs ? W.upy : 1, unit = yrs ? 'Years' : R.cap(W.unit) + 's', cur = input.symbol, mode = input.today ? 'today’s money' : 'money of each date';
  return R.stage(700, { wealth: 330, debt: 300 }, els => {
    const colour = x.X.map(o => o.o.color()), dash = colour.map((c, k) => [[], [9, 3], [2, 3], [9, 3, 2, 3]][colour.slice(0, k).filter(q => q === c).length % 4]), muted = css('--muted'), at = (S, y) => S.xs.map((v, k) => ({ x: v / u, y: y[k] }));
    const lines = S => { const own = [], bands = []; let named = false;
      S.lines.forEach((l, k) => { if(S === D && !x.X[k].loan) return;
        own.push({ label: x.X[k].name.length > 60 ? x.X[k].name.slice(0, 58) + '…' : x.X[k].name, data: at(S, l.y), borderColor: colour[k], backgroundColor: 'transparent', borderWidth: 2.2, borderDash: dash[k], pointRadius: 0, tension: 0 }); // offers past the sixth reuse a colour, dashed
        if(l.lo){ const b = { borderColor: 'transparent', borderWidth: 0, pointRadius: 0, tension: 0 };
          bands.push(Object.assign({ data: at(S, l.hi), backgroundColor: 'transparent', fill: false }, b), Object.assign({ label: named ? '' : 'Range of the floating rate', spec: { type: 'area', fill: colour[k] + '30' }, data: at(S, l.lo), backgroundColor: colour[k] + '30', fill: '-1' }, b)); named = true; } });
      return { own, bands }; };
    const go = (el, S, title, cash) => { const l = lines(S), ds = (cash ? [{ label: 'Paying cash', data: at(S, S.cash), borderColor: muted, backgroundColor: 'transparent', borderWidth: 2, borderDash: [6, 4], pointRadius: 0, tension: 0 }] : []).concat(l.own, l.bands);
      return draw(R, el, ds, { title: unit, min: 0, max: S.maxX / u }, { title: title + ' (' + cur + ', ' + mode + ')', tick: tick(cur) }); };
    return { wealth: go(els.wealth, W, 'Wealth', true), debt: x.loans.length ? go(els.debt, D, 'Debt', false) : null };
  });
}

/* ── Results ── */
function results(d, x, R, F, input){
  const { X, N, hero, cash, W, end, loans } = x, pics = figures(x, R, input, F), span = F.dur(x.years), offers = N === 1 ? 'the offer' : 'the ' + F.many(N, 'offer');
  d.section('Results');
  d.p('{fig:wealth} follows paying cash and ' + offers + ' over ' + span + '.', loans.length > 0 && '{fig:debt} shows the debt behind ' + (loans.length === 1 ? 'the loan' : 'each loan') + ',', loans.length > 0 && 'and {tab:compare} sets ' + (N === 1 ? 'the two ways of paying' : 'every figure') + ' side by side.', !loans.length && '{tab:compare} sets the figures side by side.');
  const level = X.filter(o => o.nb === 0).length;
  const tag = N === 1 ? 'the offer' : ranksElse(x, input) ? 'the offer that leaves most' : hero.name.length > 34 ? (cash ? 'the closest offer' : 'the best offer') : hero.q;
  d.metrics([
    { label: 'Best strategy', value: cash ? 'Pay cash' : hero.nb === 0 ? 'Level' : 'Finance', sub: cash ? F.M(-hero.nb) + ' ahead of ' + (N === 1 ? 'the offer' : 'the closest offer') : hero.nb === 0 ? 'paying cash and ' + (level < 2 ? tag : level < N ? R.count(level) + ' offers' : N === 2 ? 'both offers' : 'all ' + R.count(N) + ' offers') : 'ahead by ' + F.M(hero.nb) + (N === 1 ? '' : ' with ' + tag) },
    hero.loan && hero.n.effectiveRate != null && { label: 'Effective rate', value: F.pc2(hero.n.effectiveRate), sub: 'a year' + (N === 1 ? '' : ' on ' + tag) },
    { label: 'Total interest', value: F.M(hero.r.totalInterest), sub: hero.loan ? (N === 1 ? 'over ' + F.dur(hero.years) : 'on ' + tag) : 'nothing is borrowed' },
    { label: 'Wealth after paying cash', value: F.M(input.cash), sub: 'after ' + span }
  ].filter(Boolean));
  /* Figure 1 */
  d.h('Ending wealth');
  d.p('{fig:wealth} shows what the buyer would have at each date: the cash still invested, less any debt still owed.');
  d.fig('wealth', pics.wealth, 'Ending wealth over time');
  const c0 = W.cash[0], c1 = W.cash[end], on = X.filter(o => !o.above && !o.below && !o.turns.length), ahead = X.filter(o => o.above), behind = X.filter(o => o.below), cross = X.filter(o => o.turns.length), Q = l => R.list(l.map(o => o.q)), The = N === 1 ? 'The offer' : '';
  const turnText = o => { const t = o.turns, s = The || o.q; return t.length > 1 ? s + ' passes paying cash and falls back ' + F.many(t.length, 'time') + ' in all, and ends ' + F.gap(o.final, F.M) + '.' : t[0].up ? s + ' starts ' + F.M(-o.first) + ' behind' + (o.dayFee && !o.disc ? ', the size of its fee' : '') + ', and is ahead of paying cash from ' + F.dur(t[0].at) + ' on.' : s + ' is ahead of paying cash for ' + F.first(t[0].at) + ' and behind it from then on.'; };
  d.p(c0 > EPS || c1 > EPS ? 'Paying cash leaves ' + F.M(c0) + ' on the day, ' + (Math.abs(c1 - c0) <= EPS ? 'and it stays there.' : 'which ' + (c1 > c0 ? 'grows' : 'shrinks') + ' to ' + F.M(c1) + ' after ' + span + (c1 < c0 ? (x.rf > 0 ? ', since prices rise faster than the cash earns.' : ', as prices rise and the cash earns nothing.') : '.')) : 'Paying cash takes all of the buyer’s money, so its line stays at zero.',
    on.length === N ? (N === 1 ? 'The offer' : 'No offer') + (N === 1 ? ' never' : ' ever') + ' moves away from it.' : behind.length === N ? (N === 1 ? 'The offer is' : 'No offer is ever ahead of it' + (behind.some(o => o.first < 0) ? '.' : ': they all start level and fall behind.')).replace(/^The offer is$/, 'The offer is never ahead of it.') : ahead.length === N ? (N === 1 ? 'The offer is never behind it.' : 'No offer is ever behind it.')
      : (N < 6 ? [behind.length > 0 && Q(behind) + (behind.length === 1 ? ' is' : ' are') + ' behind it all the way.', ahead.length > 0 && Q(ahead) + (ahead.length === 1 ? ' is' : ' are') + ' ahead all the way.', on.length > 0 && Q(on) + (on.length === 1 ? ' stays' : ' stay') + ' level with it.'].filter(Boolean).join(' ') : ''),
    cross.length <= 3 ? cross.map(turnText).join(' ') : R.cap(R.count(cross.length)) + ' of the offers change places with paying cash on the way.');
  const order = X.slice().sort((a, b) => b.final - a.final), gapsAt = 'After ' + span + (x.sameEnd ? '' : ', where the figure ends') + ', ';
  d.p(X.every(o => !o.final) ? gapsAt + (N === 1 ? 'the offer is' : N === 2 ? 'both offers are' : 'all the offers are') + ' level with it.' : N === 1 ? gapsAt + 'the offer is ' + F.gap(X[0].final, F.M) + (X[0].final ? ' of paying cash.'.replace(' of', X[0].final > 0 ? ' of' : '') : ' with paying cash.')
    : N <= 4 ? gapsAt + R.list(order.map((o, k) => o.q + ' is ' + F.gap(o.final, F.M))) + (order.every(o => o.final < 0) ? ' paying cash' : order.every(o => o.final > 0) ? ' of paying cash' : ', measured against paying cash') + '.'
    : gapsAt + 'the offers run from ' + order[0].q + ', ' + F.gap(order[0].final, F.M) + ', to ' + order[N - 1].q + ', ' + F.gap(order[N - 1].final, F.M) + ', measured against paying cash.',
    !x.sameEnd && !x.today && x.rf > 0 && X.some(o => o.years < x.years - 1e-9 && o.nb) && 'A loan that ends sooner is carried on to that date at ' + F.pc(x.rf) + ' a year, so its gap goes on growing after it is repaid.',
    ...X.filter(o => o.band).slice(0, 2).map(o => 'At that date the shaded range of ' + (N === 1 ? 'the floating rate' : o.q) + ' runs from ' + F.M(o.band[0]) + ' to ' + F.M(o.band[1]) + '.'));
  /* Figure 2 */
  if(loans.length){
    d.h('Loan balance');
    d.p('{fig:debt} shows how much is still owed' + (loans.length === 1 ? '' : ' on each loan') + '.' + (x.today ? ' In today’s money a debt also shrinks as prices rise, so ' + (loans.length === 1 ? 'the line falls' : 'the lines fall') + ' faster than a lender’s statement would.' : ''));
    d.fig('debt', pics.debt, 'Loan balance over time');
    d.p(...debtText(x, R, F, input));
  }
  compare(d, x, R, F, input);
  yearly(d, X.filter(o => o.loan), R, F, input, N === 1);
}

function debtText(x, R, F, input){
  const S = input.debt, one = x.N === 1, H = [], T = [];
  x.loans.forEach(o => {
    const y = S.lines[x.X.indexOf(o)].y, L = y[0], q = one ? 'The loan' : o.q, n0 = o.n, owed = n0.timeline.map((t, j) => t.loanBal / (x.today ? Math.pow(1 + input.I.inflationRate / 100, j / n0.ppy) : 1)), top = R.argmax(owed), n = o.n, sch = n.amort.schedule, before = sch[sch.length - 1].startBal, stop = Math.round(o.years * S.upy), end = 'after ' + F.dur(o.years);
    if(sch.length === 1 || o.none){ T.push(n.totalInterest > EPS && sch.length > 1 ? q + ' repays nothing until the end, when ' + F.M(o.r.finalPayment) + ' is due ' + end + ' on the ' + F.M(L) + ' borrowed.' : q + ' is repaid in one payment of ' + F.M(o.r.finalPayment) + ' ' + end + '.'); return; }
    if(owed[top] > L * 1.001) T.push('The debt on ' + (one ? 'the loan' : o.q) + ' first grows, from ' + F.M(L) + ' to ' + F.M(owed[top]) + ' after ' + F.dur(top / n.ppy) + (o.type === 'deferred' ? ', because nothing is paid during the holiday.' : ', because the first repayments do not cover the interest.'));
    if(before > 0.999 * n.financed && before < 1.001 * n.financed && sch.every(p => Math.abs(p.startBal - n.financed) < 0.001 * n.financed)){ T.push(q + ' keeps the whole ' + F.M(n.financed) + ' owing until the last repayment, which returns it.'); return; }
    if(o.lump) T.push(q + ' leaves ' + F.M(o.r.finalPayment) + ' to be paid at the very end' + (o.type === 'balloon' ? ', most of it the residual.'.replace('most of it', n.residualAmt > 0.5 * o.last ? 'most of it' : 'part of it') : '.'));
    const k = owed.findIndex((v, j) => j && v <= L / 2); // the repayment that takes it to half
    if(k > 0) H.push({ o, at: k / n.ppy, share: k / n.ppy / o.years });
  });
  const name = h => one ? 'the loan' : h.o.q, down = x.today ? 'is down to half of its starting value' : 'is half repaid'; H.sort((a, b) => a.at - b.at);
  const when = h => 'after ' + F.dur(h.at), slow = H.filter(h => h.share > 0.52);
  const half = !H.length ? '' : H.length === 1 ? R.cap(name(H[0])) + ' ' + down + ' ' + when(H[0]) + '.' : H.length <= 4 ? 'Of the debts, ' + R.list(H.map((h, i) => name(h) + (i ? ' ' : ' ' + down + ' ') + when(h))) + '.'
    : 'The quickest to ' + (x.today ? 'halve' : 'be half repaid') + ' is ' + name(H[0]) + ', ' + when(H[0]) + ', and the slowest is ' + name(H[H.length - 1]) + ', ' + when(H[H.length - 1]) + '.';
  const many = T.length > 5 ? T.slice(0, 5) : T;
  return [half.replace('Of the debts, ', ''), !x.today && slow.length > 0 && slow.length === H.length && H.every(h => h.o.type === 'annuity' || h.o.type === 'knownPayment') && (one ? 'That is past the middle of the term, because interest takes more of the early repayments than of the late ones.' : '')].concat(many).filter(Boolean);
}

/* Table 1: the tool's Scenario Comparison, in full */
function compareRows(X, F, input, pays, R){
  const any = f => X.some(f), I = input.I, shift = input.today && I.inflationRate > 0, dash = '–';
  const loan = f => x => x.loan ? f(x) : dash;
  return [
    ['Loan type', 'None', x => x.loan ? TYPE[x.type] : 'None'],
    any(x => x.disc) && ['Price paid', F.M(I.purchaseCost), x => F.M(x.n.price)],
    any(x => x.n.down > EPS) && ['Down payment', dash, x => x.n.down > EPS ? F.M(x.n.down) : F.M(0)],
    ['Amount borrowed', dash, loan(x => F.M(x.n.financed))],
    any(x => x.loan && (x.level || x.none) && !(x.n.n === 1)) && ['Repayment' + (shift ? ', as charged' : ''), dash, loan(x => x.n.n === 1 ? dash : x.none ? 'None' : x.level ? F.P(x.lo) : 'Varies')],
    any(x => x.loan && !x.level) && ['Smallest repayment', dash, loan(x => x.level ? dash : F.P(x.lo))],
    any(x => x.loan && !x.level) && ['Largest repayment', dash, loan(x => x.level ? dash : F.P(x.hi))],
    any(x => x.loan && (Math.abs(x.last - x.hi) > EPS || x.n.n === 1)) && ['Last repayment' + (shift ? ', as charged' : ''), dash, loan(x => F.P(x.last))],
    ['Effective rate', dash, loan(x => x.n.effectiveRate == null ? dash : F.pc2(x.n.effectiveRate))],
    any(x => x.loan && x.fees) && ['All-in rate, with fees', dash, loan(x => x.n.allInRate == null ? dash : F.pc2(x.n.allInRate))],
    ['Total interest', F.M(0), x => F.M(x.r.totalInterest)],
    any(x => x.fees) && ['Total fees', F.M(0), x => F.M(x.r.totalFee)],
    any(x => x.fees) && ['Interest and fees', F.M(0), x => F.M(x.r.totalFinanceCost)],
    ['Paid out in all', F.M(I.purchaseCost), x => F.M(x.r.totalOOP)],
    ['Scored after', pays, x => R.cap(F.dur(x.years).replace('about ', ''))],
    ['Ending wealth', F.M(input.cash), x => F.M(x.r.endWealth)],
    any(x => x.r.bandLo && x.r.bandHi) && ['Lowest, over the rate’s range', dash, x => x.r.bandLo && x.r.bandHi ? F.M(Math.min(x.r.bandLo.endWealth, x.r.bandHi.endWealth)) : dash],
    any(x => x.r.bandLo && x.r.bandHi) && ['Highest, over the rate’s range', dash, x => x.r.bandLo && x.r.bandHi ? F.M(Math.max(x.r.bandLo.endWealth, x.r.bandHi.endWealth)) : dash],
    ['Paying cash, at the same date', dash, x => F.M(x.r.cashBaseWealth)],
    ['Net Benefit', dash, x => F.M(x.nb)]
  ].filter(Boolean);
}
// A difference of two rounded figures can miss the rounded difference by one: said where it happens.
function rounds(X, input, F){
  const v = s => +String(s).replace('−', '-').replace(input.symbol, '').replace(/,/g, ''), near = (a, b) => Math.abs(v(a) - v(b)) < 1e-6;
  return X.every(x => near(F.M(x.r.endWealth - x.r.cashBaseWealth), F.M(x.nb)) && Math.abs(v(F.M(x.r.endWealth)) - v(F.M(x.r.cashBaseWealth)) - v(F.M(x.nb))) < 1e-6) ? '' : 'Each figure is rounded on its own, so a difference can be out by one in the last digit.';
}
function compare(d, x, R, F, input){
  const { X, N, loans } = x, note = [!x.sameEnd && 'Paying cash is shown after ' + F.dur(x.years) + ', the longest of the terms. Each offer’s Net Benefit is taken at its own end, against the row above it.', rounds(X, input, F)].filter(Boolean).join(' ');
  d.h('Side by side');
  d.p('{tab:compare} gives every figure of the comparison' + (x.sameEnd ? '' : ', each offer at the end of its own term') + '.');
  wide(d, 'compare', 'Paying cash and ' + (N === 1 ? 'the offer' : 'the offers') + ' compared', '', X, compareRows(X, F, input, R.cap(F.dur(x.years)), R), { col: { head: 'Paying\ncash' }, note });
  const flat = loans.filter(o => o.type === 'flat' && o.sc.financeRate > 0), kn = loans.filter(o => o.type === 'knownPayment' && o.n.effectiveRate != null), who = o => N === 1 ? 'the offer' : o.q;
  const fee = loans.filter(o => o.n.fee + o.n.totalAdminFee > EPS && o.n.allInRate != null && o.n.allInRate - o.n.effectiveRate >= 0.1).sort((a, b) => (b.n.allInRate - b.n.effectiveRate) - (a.n.allInRate - a.n.effectiveRate))[0];
  const big = X.reduce((p, o) => o.r.totalInterest > p.r.totalInterest ? o : p), least = X.reduce((p, o) => o.r.totalInterest < p.r.totalInterest ? o : p), late = !x.cash && X.find(o => o !== x.hero && o.nb > x.hero.nb);
  d.p(flat.length > 0 && R.cap(who(flat[0])) + ' is quoted at ' + F.pc(flat[0].sc.financeRate) + ' a year but costs ' + F.pc2(flat[0].n.effectiveRate) + ', because its interest is charged on the full loan to the end.',
    kn.length > 0 && kn.length <= 4 && (kn.length === 1 ? 'The repayments of ' + who(kn[0]) + ' work out at ' + F.pc2(kn[0].n.effectiveRate) + ' a year.' : (kn.length === N ? 'From their repayments, the rates work out at ' : 'The plans that name only a repayment work out at ') + R.list(kn.map(o => F.pc2(o.n.effectiveRate) + ' a year for ' + o.q)) + '.'),
    fee && 'Fees take the rate of ' + who(fee) + ' from ' + F.pc2(fee.n.effectiveRate) + ' to ' + F.pc2(fee.n.allInRate) + ' a year' + (N > 1 ? ', the most of any offer' : '') + '.',
    least.r.totalInterest < -EPS && (kn.length === 1 && kn[0] === least ? 'They' : 'The repayments of ' + who(least)) + ' add up to ' + F.M(-least.r.totalInterest) + ' less than the amount borrowed, so its interest shows as a negative figure.',
    N > 1 && least.r.totalInterest >= -EPS && big.r.totalInterest - least.r.totalInterest > 1 && 'Interest runs from ' + F.M(least.r.totalInterest) + ' for ' + least.q + ' to ' + F.M(big.r.totalInterest) + ' for ' + big.q + '.',
    late && late.q + ' shows a larger Net Benefit than ' + x.hero.q + ', but later. Carried to the same date, ' + x.hero.q + ' is ahead.');
}

/* Table 2: what leaves the buyer's hands, year by year */
function yearly(d, X, R, F, input, one){
  if(!X.length) return;
  const T = Math.max(...X.map(x => x.years)), Y = Math.ceil(T - 1e-9); if(Y < 2) return;
  const step = Y <= 20 ? 1 : [2, 5, 10, 20, 25, 50, 100, 200].find(s => Y / s <= 20) || Math.ceil(Y / 20), blocks = Math.ceil(Y / step);
  X.forEach(x => { x.by = Array(blocks).fill(0); x.r.timeline.forEach((t, k) => { if(k) x.by[Math.min(blocks - 1, Math.floor((Math.ceil(k / x.n.ppy - 1e-9) - 1) / step))] += t.cumPaid - x.r.timeline[k - 1].cumPaid; }); x.day = x.n.down + x.n.cashFee; });
  const day = X.some(x => x.day > EPS), label = b => step === 1 ? 'Year ' + (b + 1) : b * step + 1 === Y ? 'Year ' + Y : 'Years ' + (b * step + 1) + (step === 2 ? ' and ' : ' to ') + Math.min(Y, (b + 1) * step);
  const rows = [day && ['On the day', '', x => F.M(x.day)]].filter(Boolean).concat(Array.from({ length: blocks }, (_, b) => [label(b), '', x => b * step >= x.years - 1e-9 ? '–' : F.M(x.by[b])]), [['In all', '', x => F.M(x.r.totalOOP)]]);
  const v = s => +String(s).replace('−', '-').replace(input.symbol, '').replace(/,/g, ''), out = X.some(x => Math.abs(R.sum(rows.slice(0, -1), r => { const c = r[2](x); return c === '–' ? 0 : v(c); }) - v(F.M(x.r.totalOOP))) > 1e-6);
  d.h(step === 1 ? 'Payments by year' : 'Payments by period');
  const adm = X.some(x => x.n.adminFee > EPS), dn = X.some(x => x.n.down > EPS), fe = X.some(x => x.n.cashFee > EPS);
  d.p('{tab:years} adds up the repayments' + (adm ? ' and admin fees' : '') + (step === 1 ? ' of each year' : ' over the years') + (day ? ', after what is paid on the day: ' + R.list([dn && 'the down payment', fe && 'the fee'].filter(Boolean)) : '') + '.');
  wide(d, 'years', step === 1 ? 'Payments by year' : 'Payments by period', '', X, rows, { total: 1, note: [input.today && input.I.inflationRate > 0 && 'In today’s money, so a level repayment shrinks from year to year.', out && 'Rounded, so a column can differ from its total in the last digit.'].filter(Boolean).join(' ') });
  const yr = x => Math.min(x.by.length, Math.ceil(x.years - 1e-9)) - 1, lump = X.filter(x => (x.lump || x.none) && x.by[yr(x)] - x.r.finalPayment > 1), who = x => one ? 'the loan' : x.q;
  if(step === 1) d.p(lump.length > 0 && lump.length <= 3 && lump.map(x => { const b = yr(x); return 'The last payment on ' + who(x) + ' is ' + F.M(x.r.finalPayment) + ' of the ' + F.M(x.by[b]) + ' paid in year ' + (b + 1) + '.'; }).join(' '));
}

/* ── One offer, tested at many settings ── */
const SETS = { financeRate: ['the interest rate', 'an interest rate of'], rateShift: ['the loan’s rates', 'the rates moved by'], term: ['the term', 'a term of'], ioPeriods: ['the interest-only span', 'an interest-only span of'], residualPct: ['the residual', 'a residual of'], knownPayment: ['the repayment', 'a repayment of'],
  priceValue: ['the price of the offer', 'a price of'], downPaymentPct: ['the down payment', 'a down payment of'], feeAmt: ['the one-off fee', 'a one-off fee of'], adminFee: ['the admin fee', 'an admin fee of'], riskFreeRate: ['the return on cash', 'a return on cash of'], feeTreatment: ['the way the fee is paid', 'the fee', 'fee payment'] };
const GOAL = { netBenefit: 'Net Benefit', endWealth: 'ending wealth', totalInterest: 'total interest', totalFinanceCost: 'interest and fees', effectiveRate: 'effective rate', inflAdjNetBenefit: 'Net Benefit in today’s money' };

function sweepFacts(input, R, F){
  const S = input.sweep, base = known(S.base.offer, input, F), full = q => Object.assign(known(q.offer, input, F), { vals: q.vals, rf: q.rf });
  const holiday = base.type === 'deferred', set = S.specs.map(sp => (sp.key === 'ioPeriods' && holiday ? ['the payment holiday', 'a payment holiday of'] : SETS[sp.key]) || [sp.label.toLowerCase(), sp.label.toLowerCase() + ' of']);
  set.forEach((s, k) => { set[k] = Object.assign(s.slice(), { short: s[2] || s[0].replace(/^the /, '') }); });
  const num = (sp, v) => { // one tested value, in words
    if(sp.kind === 'list') return FEE_PAID[v].toLowerCase();
    const n = +v, a = Math.abs(n), t = R.group(a, 2).replace(/\.?0+$/, ''), u = sp.unit || '';
    if(u === 'money') return F.E(n);
    if(u === 'pp') return (n < 0 ? '−' : n > 0 ? '+' : '') + t + (a === 1 ? ' point' : ' points');
    if(u === '% of cash') return t + '% of the cash price';
    if(u === '% off') return t + '% off the cash price';
    return /^%/.test(u) ? t + '%' : t + ' ' + (a === 1 ? u.replace(/s$/, '') : u);
  };
  const at = vals => R.list(S.specs.map((sp, k) => set[k][1] + ' ' + num(sp, vals[k]))), money = S.kind === 'money';
  const val = v => money ? F.M(Math.abs(v) <= EPS ? 0 : v) : F.pc2(v), sayV = v => money ? (v < -EPS ? '−' : '') + F.say(v) : F.pc(v), ok = S.v.map((v, i) => v == null ? -1 : i).filter(i => i >= 0);
  const net = S.metric === 'netBenefit' || S.metric === 'inflAdjNetBenefit', bestV = S.v[S.bestAt], worstV = S.v[S.worstAt], tol = Math.max(EPS, 1e-9 * Math.abs(bestV));
  return { S, base, best: full(S.best), worst: full(S.worst), set, num, at, val, sayV, ok, net, bestV, worstV, flat: Math.abs(bestV - worstV) <= tol, ties: ok.filter(i => Math.abs(S.v[i] - bestV) <= tol).length, goal: GOAL[S.metric], two: S.specs.length === 2,
    ran: ok.length, total: S.v.length, win: ok.filter(i => S.rows[i].nb > EPS).length, level: ok.filter(i => Math.abs(S.rows[i].nb) <= EPS).length, isWorst: !(Math.abs(bestV - worstV) <= tol) && S.specs.every((sp, k) => String(S.worst.vals[k]) === String(S.baseVals[k])), isBase: S.specs.every((sp, k) => String(S.best.vals[k]) === String(S.baseVals[k])), n0: S.values[0].length, today: input.today && input.I.inflationRate > 0 };
}
const what = z => R0(z.set.map(s => s[0]));
const R0 = a => a.join(' and ');

function sweepSummary(d, z, R, F, input){
  const I = input.I, S = z.S, b = z.base, B = z.best, rf = I.riskFreeRate, W = R.count, ways = z.two ? 'combinations' : S.specs[0].kind === 'list' ? 'ways' : 'values', range = (k) => S.specs[k].kind === 'list' ? 'in ' + F.many(S.values[k].length, 'way') : 'from ' + z.num(S.specs[k], S.values[k][0]) + ' to ' + z.num(S.specs[k], S.values[k][S.values[k].length - 1]);
  const beat = v => v > EPS ? F.say(v) + ' ahead of paying cash' : v < -EPS ? F.say(v) + ' behind paying cash' : 'level with paying cash';
  d.section('Executive Summary');
  d.p('A buyer with ' + F.E(I.availableCash) + ' in cash can pay for ' + F.a(I.purchaseCost) + ' purchase in full, or finance it with ' + b.q + '.',
    'This study keeps that offer and changes ' + (z.two ? 'two things about the plan, ' + R.list(z.set.map((s, k) => s[0] + ' (' + range(k) + ')')) : S.specs[0].kind === 'list' ? 'only ' + z.set[0][0] : S.specs[0].key === 'riskFreeRate' ? 'only what the cash earns, ' + range(0) : 'only ' + z.set[0][0] + ', ' + range(0)) + ', to see how far ' + (z.goal === 'interest and fees' ? 'its cost in interest and fees moves' : 'its ' + z.goal + ' moves') + '.' +
    (z.net ? ' Net Benefit is what financing leaves over paying cash.' : ''));
  const now = S.baseV, gain = now == null ? null : Math.abs(z.bestV - now);
  if(z.flat) d.p('It does not move at all. Every one of the ' + W(z.ran) + ' ' + ways + ' tested gives the same ' + z.goal + ', ' + z.sayV(z.bestV) + '.');
  else d.p((z.net ? 'The offer ' + (z.bestV < -EPS ? 'loses least' : 'does best') + ' with ' + z.at(S.best.vals) + ', where it ends ' + beat(z.bestV) + '.' : 'The ' + (S.hi ? 'highest ' : 'lowest ') + z.goal + ', ' + z.sayV(z.bestV) + ', ' + (z.goal === 'interest and fees' ? 'come' : 'comes') + ' with ' + z.at(S.best.vals) + '.'),
    z.ties > 1 && 'It shares that result with ' + F.many(z.ties - 1, 'other') + ' of the ' + W(z.ran) + ' ' + ways + ' tested.',
    z.isBase ? 'That is the plan as it was entered.' : now == null ? 'The plan as it was entered could not be worked out, because ' + WHY[b.o.why] + '.' : gain <= EPS ? 'The plan as it was entered does just as well.' : 'As entered, with ' + z.at(S.baseVals) + ', ' + (z.net ? 'it ends ' + beat(now) : (z.goal === 'interest and fees' ? 'they come to ' : 'it is ') + z.sayV(now)) + (z.isWorst ? ', the worst of all the settings tested.' : '.'));
  const lost = z.ran - z.win - z.level, sp = S.specs[0], sides = z.two || sp.kind === 'list' || z.level ? [] : z.ok.slice(1).map((q, k) => [z.ok[k], q]).filter(q => (S.rows[q[0]].nb > 0) !== (S.rows[q[1]].nb > 0));
  const turn = sides.length === 1 && [S.rows[sides[0][0]].nb > 0, z.num(sp, S.values[0][sides[0][0]]), z.num(sp, S.values[0][sides[0][1]])]; // where the answer changes hands, once
  if(!z.flat || !z.net) d.p(z.win === z.ran ? 'Financing beats paying cash ' + (ways === 'ways' ? 'in all ' + W(z.ran) + ' ways.' : 'at every one of the ' + W(z.ran) + ' ' + ways + ' tested.') : lost === z.ran ? 'Paying cash stays ahead ' + (ways === 'ways' ? 'in all ' + W(z.ran) + ' ways, so ' + z.set[0][0] + ' does not change the choice.' : 'at every one of the ' + W(z.ran) + ' ' + ways + ' tested, so no setting in the range changes the choice.') : turn ? 'The better choice changes within the range: financing is ahead of paying cash ' + (turn[0] ? 'up to ' + turn[1] + ' and behind it from ' + turn[2] + ' on.' : 'from ' + turn[2] + ' on and behind it up to ' + turn[1] + '.') : z.win ? 'The choice does change within the range: financing beats paying cash at ' + W(z.win) + ' of the ' + W(z.ran) + ' ' + ways + ' tested.' : 'Financing never beats paying cash in the range, though it draws level at ' + F.many(z.level, 'setting') + '.',
    !z.two && moves(z, R, true));
  if(B.loan && b.loan && !z.isBase && !z.flat && S.metric !== 'totalFinanceCost' && S.metric !== 'totalInterest' && Math.abs(B.r.totalFinanceCost - b.r.totalFinanceCost) > 1)
    { const lasts = S.specs.some(sp => sp.key === 'term'), asks = q => q.pays + (lasts && q.n.n > 1 ? ' for ' + F.dur(q.years) : ''), fees = B.fees || b.fees ? ' and fees' : '', c0 = F.say(B.r.totalFinanceCost), c1 = F.say(b.r.totalFinanceCost);
      const cost = c0 !== c1 && (B.r.totalFinanceCost < b.r.totalFinanceCost ? 'costs less' : 'costs more') + ' in interest' + fees + ', ' + c0 + ' against ' + c1 + ' as entered', ask = asks(B) !== asks(b) && 'asks for ' + asks(B) + ', against ' + asks(b);
      d.p((cost || ask) && 'The best setting ' + (cost && ask ? cost + ', and ' + ask : cost || ask + ' as entered') + '.'); }
  d.p(S.specs.every(q => q.kind !== 'list') && 'Values between the tested ones were not tried.', S.specs.some(sp => sp.key === 'term') ? 'Each term is scored at its own end, so a longer one is also judged later.' : '', !S.specs.some(sp => sp.key === 'riskFreeRate') && (rf > 0 ? 'The cash earns ' + F.pc(rf) + ' a year in every test.' : 'The cash earns nothing in any test.'));
}
// How the result moves as one setting goes from its first tested value to its last.
function moves(z, R, brief){
  const S = z.S, sp = S.specs[0]; if(sp.kind === 'list' || z.flat) return '';
  const p = z.ok.map(i => ({ x: S.values[0][i], v: S.v[i] })); if(p.length < 3) return '';
  const tol = Math.max(EPS, 1e-6 * Math.abs(z.bestV - z.worstV)), up = p.every((q, i) => !i || q.v >= p[i - 1].v - tol), down = p.every((q, i) => !i || q.v <= p[i - 1].v + tol), name = z.set[0][0] === 'the loan’s rates' ? 'the rates rise' : z.set[0][0] + ' rises'; const grows = { term: 'the term grows', ioPeriods: z.set[0][0] + ' grows' }[sp.key] || name;
    const f = p[0], l = p[p.length - 1], hi = p.reduce((a, q) => q.v > a.v ? q : a), lo = p.reduce((a, q) => q.v < a.v ? q : a), G = R.cap(z.goal), is = z.goal === 'interest and fees', N = q => z.num(sp, q.x);
  if(brief) return G + (up || down ? (up ? (is ? ' rise' : ' rises') : is ? ' fall' : ' falls') + ' all the way as ' + grows + '.' : (is ? ' do' : ' does') + ' not move one way: ' + (is ? 'they are' : 'it is') + ' highest at ' + N(hi) + ' and lowest at ' + N(lo) + '.');
  return up || down ? G + (up ? (is ? ' rise' : ' rises') : (is ? ' fall' : ' falls')) + ' all the way, from ' + z.val(f.v) + ' at ' + N(f) + ' to ' + z.val(l.v) + ' at ' + N(l) + '.'
    : G + (is ? ' go' : ' goes') + ' from ' + z.val(f.v) + ' at ' + N(f) + ' to ' + z.val(l.v) + ' at ' + N(l) + ', but not in one direction: ' + (is ? 'they are' : 'it is') + ' highest at ' + N(hi) + ', ' + z.val(hi.v) + ', and lowest at ' + N(lo) + ', ' + z.val(lo.v) + '.';
}

function sweepFigure(z, R, F, input){
  const S = z.S, cur = input.symbol, mode = input.today ? 'today’s money' : 'money of each date', unit = sp => sp.unit === 'money' ? ' (' + cur + ')' : sp.unit ? ' (' + (sp.unit === '%/yr' ? '% a year' : sp.unit === 'pp' ? 'percentage points' : sp.unit) + ')' : '';
  const axis = k => R.cap(z.set[k].short) + unit(S.specs[k]), title = R.cap(z.goal) + (S.kind === 'money' ? ' (' + cur + (S.metric === 'inflAdjNetBenefit' ? '' : ', ' + mode) + ')' : ' (% a year)');
  if(!z.two) return R.stage(700, { run: 330 }, els => {
    const sp = S.specs[0], X = S.values[0], ink = css('--text'), mark = css('--muted'), colour = z.base.o.color();
    const pt = (x, y) => ({ x, y }), only = (i, v) => [pt(+X[i], v)], xs = X.map(Number).concat(S.baseV == null ? [] : [+S.baseVals[0]]), lo = Math.min(...xs), hi = Math.max(...xs);
    if(sp.kind === 'list') return draw(R, els.run, [{ type: 'bar', label: R.cap(z.goal), data: S.v, backgroundColor: colour, maxBarThickness: 90, spec: { type: 'area', fill: colour } }], { labels: X.map(v => FEE_PAID[v]), title: axis(0) }, { title, tick: S.kind === 'pct' ? v => R2(v) + '%' : tick(cur) });
    const ds = [{ label: R.cap(z.goal), data: X.map((x, i) => pt(+x, S.v[i])), borderColor: colour, backgroundColor: colour, borderWidth: 2.2, clip: false, pointRadius: X.length > 30 ? 0 : 3, tension: 0, spanGaps: false },
      { label: 'Best tested', data: only(S.bestAt, z.bestV), showLine: false, clip: false, pointStyle: 'circle', pointRadius: 8, borderColor: ink, backgroundColor: 'transparent', borderWidth: 2, spec: { type: 'point', color: ink, point: { shape: 'ring', stroke: ink, radius: 4.5, width: 2 } } }];
    if(S.baseV != null) ds.push({ label: 'As entered', data: [pt(+S.baseVals[0], S.baseV)], showLine: false, clip: false, pointStyle: 'rect', pointRadius: 6, borderColor: mark, backgroundColor: mark, spec: { type: 'point', color: mark, point: { shape: 'rect', fill: mark, radius: 4 } } });
    if(z.net) ds.push({ label: 'Level with paying cash', data: [pt(lo, 0), pt(hi, 0)], borderColor: mark, borderWidth: 1.2, borderDash: [4, 4], pointRadius: 0 });
    const step = tick(cur);
    return draw(R, els.run, ds, { min: lo, max: hi, title: axis(0), tick: v => sp.unit === 'money' ? step(v) : R2(v) }, { title, tick: S.kind === 'pct' ? v => R2(v) + '%' : step });
  });
  return R.stage(700, {}, () => { // two settings: a map of the tested combinations, a colour for each result
    const mix = (a, b, t) => { const h = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16)), p = h(a), q = h(b); return 'rgb(' + p.map((v, i) => Math.round(v + (q[i] - v) * t)).join(',') + ')'; };
    const bad = css('--gold'), mid = '#E6EBF3', good = css('--line-a'), ink = css('--text'), A = S.values[0], B = S.values[1], L = 96, T = 12, W = 700 - L - 14, cw = W / A.length, ch = Math.max(9, Math.min(34, 380 / B.length)), H = ch * B.length;
    const lo = Math.min(z.bestV, z.worstV), hi = Math.max(z.bestV, z.worstV), shade = v => { let t = hi > lo ? (v - lo) / (hi - lo) : 0.5; if(!S.hi) t = 1 - t; return t < 0.5 ? mix(bad, mid, t * 2) : mix(mid, good, t * 2 - 1); };
    const short = (sp, v) => sp.kind === 'list' ? FEE_PAID[v] : sp.unit === 'money' ? tick(cur)(+v) : (sp.unit === 'pp' && v > 0 ? '+' : '') + R2(v).replace('-', '−') + (/^%/.test(sp.unit || '') ? '%' : ''), y = j => T + H - (j + 1) * ch; let out = '';
    const cells = cw >= 52 && ch >= 16, every = (n, room, need) => Math.max(1, Math.ceil(need / (room / n))), sx = every(A.length, W, S.specs[0].kind === 'list' ? 150 : 46), sy = every(B.length, H, 15);
    B.forEach((_, j) => A.forEach((_, i) => { const v = S.v[i + j * A.length], x = L + i * cw; out += '<rect x="' + x.toFixed(2) + '" y="' + y(j).toFixed(2) + '" width="' + cw.toFixed(2) + '" height="' + ch.toFixed(2) + '" fill="' + (v == null ? '#FFFFFF' : shade(v)) + '" stroke="#FFFFFF" stroke-width="' + (cells ? 1 : 0.3) + '"/>';
      if(cells) out += text(x + cw / 2, y(j) + ch / 2 + 3.6, v == null ? '–' : S.kind === 'pct' ? R2(v) + '%' : tick(cur)(v), { size: 10, fill: ink }); }));
    A.forEach((v, i) => { if(i % sx === 0) out += text(L + (i + 0.5) * cw, T + H + 16, short(S.specs[0], v), {}); });
    B.forEach((v, j) => { if(j % sy === 0) out += text(L - 7, y(j) + ch / 2 + 4, S.specs[1].kind === 'list' ? FEE_PAID[v].split(' ')[0] : short(S.specs[1], v), { anchor: 'end' }); });
    const ring = (i, j, dash) => '<rect x="' + (L + i * cw + 1).toFixed(2) + '" y="' + (y(j) + 1).toFixed(2) + '" width="' + (cw - 2).toFixed(2) + '" height="' + (ch - 2).toFixed(2) + '" fill="none" stroke="' + ink + '" stroke-width="2"' + (dash ? ' stroke-dasharray="4 3"' : '') + '/>', at = (k, v) => S.values[k].findIndex(q => String(q) === String(v)), b0 = at(0, S.baseVals[0]), b1 = at(1, S.baseVals[1]), n = A.length;
    out += ring(S.bestAt % n, Math.floor(S.bestAt / n)); const own = b0 >= 0 && b1 >= 0 && !z.isBase; if(own) out += ring(b0, b1, true);
    out += text(L + W / 2, T + H + 38, axis(0), { size: 12 }) + text(16, T + H / 2, axis(1), { size: 12, turn: 1 });
    const ky = T + H + 60, steps = 24, bw = 180, bx = L + 90; for(let k = 0; k < steps; k++) out += '<rect x="' + (bx + k * bw / steps).toFixed(2) + '" y="' + (ky - 9) + '" width="' + (bw / steps + 0.4).toFixed(2) + '" height="10" fill="' + shade(lo + (hi - lo) * (k + 0.5) / steps) + '"/>';
    const e = v => S.kind === 'pct' ? R2(v) + '%' : tick(cur)(v); out += text(bx - 7, ky, e(lo), { anchor: 'end' }) + text(bx + bw + 7, ky, e(hi), { anchor: 'start' });
    let kx = bx + bw + 80; out += '<rect x="' + kx + '" y="' + (ky - 10) + '" width="16" height="12" fill="none" stroke="' + ink + '" stroke-width="2"/>' + text(kx + 23, ky, 'Best tested', { anchor: 'start' }); if(own){ kx += 108; out += '<rect x="' + kx + '" y="' + (ky - 10) + '" width="16" height="12" fill="none" stroke="' + ink + '" stroke-width="2" stroke-dasharray="4 3"/>' + text(kx + 23, ky, 'As entered', { anchor: 'start' }); }
    return drawing(R, out, ky + 10);
  });
}

function sweepReport(d, input, R, F){
  const z = sweepFacts(input, R, F), S = z.S, I = input.I, b = z.base, pic = sweepFigure(z, R, F, input), changed = what(z), skipped = z.total - z.ran, solid = b.n ? b : z.best;
  d.cover({ title: 'Loan Offer Study', subtitle: 'What ' + changed + (z.two || S.specs[0].key === 'rateShift' ? ' do' : ' does') + ' to the result of financing ' + F.a(I.purchaseCost) + ' purchase', of: ['Tested', z.total + (z.two ? ' combinations' : ' settings') + ' of one loan offer'] });
  sweepSummary(d, z, R, F, input);
  methodology(d, input, R, F, [solid], b.n ? 'as entered' : 'at the best setting tested');
  d.h('Testing the settings');
  d.p('The whole calculation is repeated for ' + (z.two ? 'each of the ' + z.total + ' combinations of ' + changed : 'each of the ' + z.total + ' settings') + ', and the results are ranked by ' + z.goal + ', the ' + (S.hi ? 'highest' : 'lowest') + ' first.');
  d.section('Assumptions');
  d.p('The results rest on the points below, on top of the figures in {sec:Input Data}.');
  d.h('What is changed'); const T = S.specs.some(sp => sp.key === 'term'), G = S.specs.some(sp => sp.key === 'riskFreeRate');
  d.bullets(['Only ' + (z.two ? R.list(z.set.map(s => s[0])) + ' change' : z.set[0][0] + (S.specs[0].key === 'rateShift' ? ' change' : ' changes')) + ' from one test to the next. Everything else stays as entered.',
    G && 'The return on cash is the same on both paths, so a higher one also makes paying cash leave more.', T && 'Each term is scored when it ends, against paying cash over the same time.',
    T && b.type === 'interestOnly' && 'The interest-only span is never longer than the term.', T && b.type === 'deferred' && 'The payment holiday is never longer than the term.',
    S.specs.some(sp => sp.key === 'rateShift') && 'Every rate in the schedule moves by the same number of points, and none goes below zero.', b.floats && 'A floating rate is held at the middle of its range.',
    skipped > 0 && F.many(skipped, 'setting').replace(/^./, c => c.toUpperCase()) + ' of the ' + z.total + ' could not be worked out, either because the down payment and fee come to more than the cash or because no rate lets the repayments pay the loan off.']);
  d.h('Cash and the purchase'); d.bullets(cashLines(input, R, F, b.n ? [b] : []).map((s, i) => i || !G ? s : s && s.replace(/earns .*? a year throughout/, 'earns the tested return throughout')).map(s => s && G ? s.replace(/ at the same [\d.]+% a year/, ' at the same rate') : s));
  if(!T) d.h('The loan'), d.bullets(['The offer is scored when it ends, after ' + F.dur(solid.years) + ', against paying cash over the same time.', solid.loan && 'The first repayment falls one period after the purchase. Every repayment is made on time, and the loan is not repaid early.']);
  d.h('How amounts are shown'); d.bullets([moneyLine(input, F, solid.years)]);
  inputs(d, input, R, F, [b], true);
  d.h('What was tested');
  d.pairs([].concat(...S.specs.map((sp, k) => { const V = S.values[k]; return sp.kind === 'list' ? [[R.cap(z.set[k][0]), V.map(v => FEE_PAID[v]).join(', ')]] : [[R.cap(z.set[k].short), z.num(sp, V[0]) + ' to ' + z.num(sp, V[V.length - 1]) + ', ' + V.length + ' values']]; })).concat([['Ranked by', R.cap(z.goal) + ', ' + (S.hi ? 'highest' : 'lowest') + ' first']]));
  /* Results */
  d.section('Results');
  d.p('{fig:run} shows the ' + z.goal + ' at every ' + (z.two ? 'combination' : 'setting') + ' tested, and {tab:compare} ' + (z.flat ? 'gives the plan in full.' : z.isBase || z.isWorst ? 'sets the best and the worst side by side.' : 'sets the best and the worst beside the plan as entered.'));
  const sub = vals => S.specs.map((sp, k) => z.num(sp, vals[k])).join(', ');
  d.metrics([{ label: 'Best tested', value: z.val(z.bestV), sub: sub(S.best.vals) }, { label: 'As entered', value: S.baseV == null ? 'None' : z.val(S.baseV), sub: S.baseV == null ? 'could not be worked out' : sub(S.baseVals) }, { label: 'Worst tested', value: z.val(z.worstV), sub: sub(S.worst.vals) },
    b.n ? { label: 'Wealth after paying cash', value: F.M(b.r.cashBaseWealth), sub: 'after ' + F.dur(b.years) } : null].filter(Boolean));
  d.h(R.cap(z.goal) + ' by ' + z.set.map(s => s.short).join(' and '));
  d.p('{fig:run} ' + (z.two ? 'gives each combination a colour, from gold for the worst to blue for the best.' : 'plots every setting tested' + (z.net ? S.specs[0].kind === 'list' ? '. A bar below zero means that paying cash leaves more.' : ', with a dashed line where financing and paying cash end level.' : '.')));
  d.fig('run', pic, R.cap(z.goal) + ' by ' + z.set.map(s => s.short).join(' and '));
  const diff = S.baseV == null ? 0 : Math.abs(z.bestV - S.baseV);
  if(z.flat) d.p('Every setting tested gives ' + z.val(z.bestV) + '.');
  else if(!z.two){
    const list = S.specs[0].kind === 'list', zero = z.net && !list ? z.ok.slice(1).map((i, k) => [z.ok[k], i]).filter(q => S.v[q[0]] * S.v[q[1]] < 0) : [];
    d.p(list ? R.list(z.ok.map(i => R.cap(z.num(S.specs[0], S.values[0][i])).replace(/^./, (c) => i === z.ok[0] ? c : c.toLowerCase()) + ' gives ' + z.val(S.v[i]))) + '.' : moves(z, R) || 'It gives ' + R.list(z.ok.map(i => z.val(S.v[i]) + ' at ' + z.num(S.specs[0], S.values[0][i]))) + '.',
      zero.length === 1 && 'It passes zero between ' + z.num(S.specs[0], S.values[0][zero[0][0]]) + ' and ' + z.num(S.specs[0], S.values[0][zero[0][1]]) + ': financing is ahead ' + (S.v[zero[0][0]] > 0 ? 'below' : 'above') + ' that, and paying cash ' + (S.v[zero[0][0]] > 0 ? 'above' : 'below') + '.',
      zero.length > 1 && 'It passes zero ' + F.many(zero.length, 'time') + ' within the range.',
      S.baseV != null && !z.isBase && diff > EPS && 'As entered, with ' + z.at(S.baseVals) + ', the result is ' + z.val(S.baseV) + '.');
  } else {
    // Along each side with the other held at the tested value nearest the plan: points of the map.
    const n = z.n0, near = k => S.specs[k].kind === 'list' ? Math.max(0, S.values[k].findIndex(v => String(v) === String(S.baseVals[k]))) : R.argmin(S.values[k].map(v => Math.abs(v - S.baseVals[k]))), i0 = near(0), j0 = near(1), row = S.values[0].map((_, i) => S.v[i + j0 * n]), col = S.values[1].map((_, j) => S.v[i0 + j * n]);
    const go = (a, k, o, fix) => { const f = a[0], l = a[a.length - 1]; return f == null || l == null ? '' : 'With ' + z.set[o][1] + ' ' + z.num(S.specs[o], S.values[o][fix]) + ', ' + (S.specs[k].kind === 'list' ? 'the result is ' + z.val(f) + ' with ' : 'going from ') + (S.specs[k].kind === 'list' ? z.set[k][1] + ' ' + z.num(S.specs[k], S.values[k][0]) + ' and ' + z.val(l) + ' with it ' + z.num(S.specs[k], S.values[k][a.length - 1]) + '.' : z.set[k][1] + ' ' + z.num(S.specs[k], S.values[k][0]) + ' to ' + z.num(S.specs[k], S.values[k][a.length - 1]) + ' takes the result from ' + z.val(f) + ' to ' + z.val(l) + '.'); };
    d.p('The best result, ' + z.val(z.bestV) + ', comes with ' + z.at(S.best.vals) + ', and the worst, ' + z.val(z.worstV) + ', with ' + z.at(S.worst.vals) + '.', z.net && (z.win === z.ran ? 'Financing is ahead of paying cash everywhere on the map.' : z.win ? 'Financing is ahead of paying cash in ' + z.win + ' of the ' + z.ran + ' combinations.' : 'Paying cash is ' + (z.level ? 'ahead or level' : 'ahead') + ' everywhere on the map.'));
    d.p(go(row, 0, 1, j0), go(col, 1, 0, i0));
  }
  /* Best, as entered, worst */
  const cols = [[z.best, 'Best tested'], b.n && !z.isBase && !z.isWorst && [b, 'As entered'], !z.flat && S.worstAt !== S.bestAt && [z.worst, z.isWorst ? 'Worst tested, as entered' : 'Worst tested']].filter(Boolean).map(([q, name]) => Object.assign({}, q, { name }));
  if(z.isBase) cols[0].name = 'Best tested, as entered';
  const rows = S.specs.map((sp, k) => [R.cap(z.set[k].short), '–', q => R.cap(z.num(sp, (q.vals || S.baseVals)[k]))]).concat(compareRows(cols, F, Object.assign({}, input, { cash: 0 }), '–', R).filter(r => !['Scored after', 'Ending wealth'].includes(r[0]) || (r[1] = '–')));
  d.h(z.flat ? 'The plan in full' : 'Best, worst and as entered');
  d.p(cols.length < 2 ? '{tab:compare} gives every figure of the plan as entered, beside paying in full.' : '{tab:compare} sets them side by side, with the cost of paying in full.');
  wide(d, 'compare', z.flat ? 'The plan and paying cash compared' : 'The plan at its best and worst tested settings', '', cols, rows, { col: { head: 'Paying\ncash' }, note: rounds(cols, input, F) });
  /* Every value tested */
  if(!z.two){
    const V = S.values[0], costly = S.rows.some(q => q && q.cost - q.interest > EPS), keep = new Set([S.bestAt, S.worstAt, 0, V.length - 1].concat(V.findIndex(v => String(v) === String(S.baseVals[0]))).filter(i => i >= 0)), room = 16; if(V.length <= room) V.forEach((_, i) => keep.add(i)); else for(let k = 0; k < 12; k++) keep.add(Math.round(k * (V.length - 1) / 11));
    const on = [...keep].sort((p, q) => p - q), cell = (i, f, k) => S.rows[i] && S.rows[i][k] != null ? f(S.rows[i][k]) : '–';
    d.p('{tab:tested} lists ' + (on.length === V.length ? 'every setting tested.' : on.length + ' of the ' + V.length + ' settings tested.'));
    d.table('tested', { caption: 'Results by ' + z.set[0].short, cols: [{ head: R.cap(z.set[0].short), left: true }, { head: 'Net Benefit' }, { head: 'Ending\nwealth' }, { head: 'Total\ninterest' }, costly && { head: 'Interest\nand fees' }, { head: 'Effective\nrate' }].filter(Boolean),
      rows: on.map(i => [R.cap(z.num(S.specs[0], V[i])), cell(i, v => F.M(Math.abs(v) <= EPS ? 0 : v), 'nb'), cell(i, F.M, 'end'), cell(i, F.M, 'interest'), costly && cell(i, F.M, 'cost'), cell(i, F.pc2, 'rate')].filter(q => q !== false)),
      note: on.length < V.length ? 'The best, the worst, the plan as entered and an even spread are shown; ' + (V.length - on.length) + ' of the ' + V.length + ' are left out.' : skipped ? 'A dash marks a setting that could not be worked out.' : '' });
  }
}

function write(d, input, R){
  const F = speech(input, R);
  if(input.sweep) return sweepReport(d, input, R, F);
  const x = facts(input, R, F);
  d.cover({ title: 'Finance or Cash Study', subtitle: 'Paying in full or borrowing for ' + F.a(x.C) + ' purchase', of: ['Compared', 'Paying cash and ' + F.many(x.N, 'loan offer') + ', over ' + F.dur(x.years)] });
  summary(d, x, R, F, input);
  methodology(d, input, R, F, x.X);
  assumptions(d, x, R, F, input);
  inputs(d, input, R, F, x.X.concat(x.lost).sort((a, b) => a.o.i - b.o.i));
  results(d, x, R, F, input);
}
global.ToolReport.define('financingvscash', { name: 'Finance vs Cash Scenario Explorer', advice: 'financial, credit or tax', write,
  disclaimer: 'The results are an estimate under the assumptions in {sec:Assumptions}, not an offer of finance. A projection is not a prediction, and only the lender’s own contract says what a loan will cost.' });
})(window);
