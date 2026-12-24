/* ──────────────────────────────────────────────────────────────────────────
   Borrowing Capacity: what its downloaded report says

   Loaded by ../report/button.js on Download Report, never with the page. It
   reads the answer on screen (script.js: compute() and buildSweep()) and
   writes the six sections.

   ── Rules for every sentence here ──
   - Third person. A figure in Results is a point, a sum or a difference of
     what the table or figure beside it shows.
   - Only what counts in this run: a debt, income or cap that is not there is
     not mentioned.
   - Two or more caps can stop the loan at one figure, most often at nil, so
     no sentence names a binding cap without looking for a tie.
   - A cause is given only where compute() has that step.
   ────────────────────────────────────────────────────────────────────────── */
(function(global){
  'use strict';

  global.ToolReport.define('borrowingcapacity', {
    name: 'Borrowing Capacity Calculator',
    advice: 'financial, credit or tax',
    disclaimer: 'An estimate, not a credit assessment, a pre-approval or an offer of finance. Only a lender can say what it will lend.',
    write: write
  });

  // A cap inside a sentence, and as a table and a key name it.
  const CAP = { serv: 'serviceability', dti: 'the debt-to-income cap', lvr: 'the loan-to-value cap', dep: 'the deposit' };
  const NAME = { serv: 'Serviceability', dti: 'Debt to income', lvr: 'Loan to value', dep: 'Deposit' };

  /* ── The answer, read once ── */
  function facts(input, R){
    const p = input.p, r = input.r;
    const x = { p, r, input, sweep: input.sweep };
    const nil = v => Math.abs(v) < 0.5;
    x.money = v => (v < 0 && !nil(v) ? '−' : '') + '$' + R.group(Math.abs(v));
    // As a sentence says it: "about $620,000".
    x.said = v => {
      const a = Math.abs(v), n = R.near(a);
      const s = n >= 1e6 ? '$' + String(+(n / 1e6).toFixed(2)) + ' million' : '$' + R.group(n);
      return (Math.abs(n - a) > 0.5 ? 'about ' : '') + s;
    };
    x.pc = v => +(Number(v) || 0).toFixed(2) + '%';
    x.rate = v => Number(v).toFixed(2) + '%';
    x.times = v => +(Number(v)).toFixed(2) + ' times';
    x.yrs = n => +n + (+n === 1 ? ' year' : ' years');

    x.C = r.maxLoan < 1 ? 0 : r.maxLoan;
    x.priced = r.priced;
    x.G = r.grossUnshaded;
    x.self = input.ui.incWho === 'self' && p.seNpat + p.seAdd > 0;
    x.two = p.adults >= 2;
    x.where = p.city === 'Regional' ? 'a regional area' : p.city;
    x.in = p.city === 'Gold Coast' ? 'on the Gold Coast' : 'in ' + x.where;
    x.deps = p.deps ? R.count(p.deps) + (p.deps === 1 ? ' dependant' : ' dependants') : '';
    x.who = x.two ? 'a two-applicant household' : 'a single applicant';
    x.household = (x.two ? 'two applicants' : 'one applicant') + (x.deps ? ' with ' + x.deps : '');
    x.it = x.two ? 'the household' : 'the applicant';

    // The caps in the order compute() reads them, the ones that stop at C, and the next.
    x.caps = r.caps;
    x.bound = r.caps.filter(c => c.value - r.maxLoan < 0.5 || (!x.C && c.value < 1));
    x.next = r.caps.filter(c => x.bound.indexOf(c) < 0).sort((a, b) => a.value - b.value)[0] || null;
    x.bind = x.bound[0];
    x.gap = x.next ? x.next.value - x.C : 0;
    x.close = x.next && x.C && x.gap <= 0.05 * x.C;
    x.boundNames = R.list(x.bound.map(c => CAP[c.key]));

    // The deposit and what the loan and it come to.
    x.costs = r.purchaseCosts;
    x.avail = r.availFunds;
    x.total = x.C + r.availFunds;
    x.short = x.priced ? p.price - x.total : 0;
    x.ioYears = p.newType === 'io' ? p.newIo : 0;
    x.years = Math.round(r.nMonths / 12);
    x.shaded = r.streams.filter(s => s.amount > 0 && s.shade < 100);
    x.streams = r.streams.filter(s => s.amount > 0);
    x.income = p.dtiBasis === 'assessable' ? 'assessable' : 'gross';
    x.lvrBase = x.priced && p.valuation < p.price ? 'valuation' : 'price';
    x.split2 = x.two ? Math.min(50, Math.max(0, p.incSplit)) : 0;
    return x;
  }

  // What a cap allows, said as the rule it is.
  function capRule(x, key, R){
    const p = x.p, r = x.r;
    if(key === 'serv') return 'serviceability, the monthly budget left for a repayment' + (x.ioYears ? ' of principal and interest' : '') + ' at the assessment rate of ' + x.rate(r.assessRate);
    if(key === 'dti') return 'the debt-to-income cap, ' + x.times(p.dtiCap) + ' the ' + x.money(r.dtiIncome) + ' of ' + x.income + ' income' + (r.existingDebt > 0 ? ', less ' + x.money(r.existingDebt) + ' of existing debt and limits' : '');
    if(key === 'lvr') return 'the loan-to-value cap, ' + x.pc(p.lvrMax) + ' of the ' + x.money(Math.min(p.price, p.valuation)) + ' ' + x.lvrBase;
    return 'the deposit: at ' + R.an(x.pc(p.lvrMax)) + ' loan to value, ' + x.money(Math.max(0, x.avail)) + ' of deposit supports a loan of ' + x.money(r.Ldep);
  }

  // Why a cap allows nothing.
  function nilWhy(x, key){
    const p = x.p, r = x.r;
    if(key === 'serv'){
      if(!x.G) return 'No income is entered, so there is nothing to make a repayment from.';
      if(r.maxRepay > 0) return 'Too little is left each month to support a loan.';
      const out = ['living costs of ' + x.money(r.living), r.commitments >= 0.5 && 'other commitments of ' + x.money(r.commitments), p.umiReq > 0 && 'the ' + x.money(p.umiReq) + ' minimum surplus'].filter(Boolean);
      return 'Net income of ' + x.money(r.netMonthly) + ' a month does not ' + (r.maxRepay > -0.5 ? 'leave anything over after ' : 'cover ') + out_(out) + '.';
    }
    if(key === 'dti'){
      if(!(r.dtiIncome > 0)) return 'No ' + x.income + ' income is counted, so the debt-to-income cap allows no debt at all.';
      return 'Existing debt and limits of ' + x.money(r.existingDebt) + (p.dtiCap * r.dtiIncome - r.existingDebt > -0.5 ? ' use up' : ' are already above') + ' the cap of ' + x.times(p.dtiCap) + ' the ' + x.money(r.dtiIncome) + ' of ' + x.income + ' income.';
    }
    if(key === 'lvr') return x.lvrBase === 'valuation' && !p.valuation ? 'The valuation entered is nil, so there is nothing to lend against.' : 'The loan-to-value cap allows no loan on this property.';
    if(p.depositMode === 'pct') return 'The deposit entered is ' + x.pc(p.depositPct) + ' of the price, so it supports no loan.';
    return 'Savings of ' + x.money(p.savings) + (p.savings < x.costs - 0.5 ? ' do not cover' : ' are used up by') + ' the ' + x.money(x.costs) + ' of stamp duty and costs, so no deposit is left.';
  }
  function out_(a){ return a.length < 2 ? a[0] : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]; }

  // Duty was worked on the price entered, which a total well above it would not keep.
  const dutyLow = x => !!x.C && x.r.stampDuty >= 0.5 && x.total > x.p.price * 1.05;

  // The loan and the deposit against the price.
  function against(x){
    const p = x.p;
    if(x.avail < 0) return 'The savings of ' + x.money(p.savings) + ' also fall ' + x.money(-x.avail) + ' short of the stamp duty and costs.';
    const what = p.depositMode === 'pct' ? 'the ' + x.money(x.avail) + ' deposit' : 'the ' + x.money(x.avail) + ' of savings left after stamp duty and costs';
    if(x.avail < 0.5) return 'With no deposit, ' + (x.C ? 'the loan alone' : 'nothing') + ' goes towards the ' + x.money(p.price) + ' price.';
    if(x.short > 0.5) return (x.C ? 'With ' + what + ', that comes to ' + (x.total >= 1e6 ? x.money(x.total) : x.said(x.total)) + ', ' + x.said(x.short) + ' short of the ' + x.money(p.price) + ' price.'
      : R_cap(what) + ' is all there is towards the ' + x.money(p.price) + ' price, ' + x.said(x.short) + ' short.');
    if(x.short > -0.5) return 'With ' + what + ', that comes to the ' + x.money(p.price) + ' price with nothing to spare.';
    // From a million up, the rounded total would not agree with the difference beside it.
    return 'With ' + what + ', that comes to ' + (x.total >= 1e6 ? x.money(x.total) : x.said(x.total)) + ', ' + x.said(-x.short) + ' more than the ' + x.money(p.price) + ' price.'
      + (dutyLow(x) ? ' The duty counted there is the ' + x.money(x.r.stampDuty) + ' on that price; a dearer home would pay more.' : '');
  }
  function R_cap(s){ return s.charAt(0).toUpperCase() + s.slice(1); }

  /* ── 1. Executive Summary ── */
  function summary(d, x, R){
    const p = x.p, r = x.r;
    d.section('Executive Summary');

    const income = !x.G ? 'with no income entered' : x.self && x.streams.length === 1 ? 'with ' + x.money(x.G) + ' a year of business profit' : 'with ' + x.money(x.G) + ' a year of income before tax';
    const aim = !x.priced ? (p.occupancy === 'investor' ? 'is an investor who still pays rent or board and has no purchase price set yet' : 'has no purchase price set yet')
      : p.occupancy === 'investor' ? 'hopes to buy a ' + x.money(p.price) + ' property as an investor, while still paying rent or board'
      : 'hopes to buy a ' + x.money(p.price) + ' home';
    d.p(R.cap(x.who) + ' ' + x.in + (x.deps ? ' with ' + x.deps : '') + ', ' + income + ', ' + aim + '.',
      'This study works out how much a lender would be likely to lend ' + x.it + ', and which of the lender’s rules decides that.');

    // The answer.
    if(x.C){
      d.p('The answer is ' + x.said(x.C) + '.', x.priced && against(x),
        x.bound.length === 1 ? 'What holds it there is ' + capRule(x, x.bind.key, R) + '.'
          : R.cap(x.boundNames) + (x.bound.length === 2 ? ' both' : ' all') + ' stop the loan at that same figure.');
    } else {
      d.p('The answer is nothing on these figures.', x.bound.map(c => nilWhy(x, c.key)).join(' '), x.priced && x.avail > 0.5 && against(x));
    }

    // What it means: the runner-up, and living costs where the benchmark decides.
    const hem = r.living === r.hem && r.hem > p.declaredExp + 0.5 && p.declaredExp > 0 && (x.bound.some(c => c.key === 'serv'))
      && 'Living costs are counted at the ' + x.money(r.hem) + ' a month household benchmark, above the ' + x.money(p.declaredExp) + ' declared, so declaring less would not raise the loan.';
    if(x.C && x.next){
      if(x.bound.length > 1) d.p('Relieving only one of them would therefore leave the loan where it is. The next limit is ' + CAP[x.next.key] + ', at ' + x.said(x.next.value) + '.', hem);
      else if(x.close) d.p(R.cap(CAP[x.next.key]) + ' ' + (x.gap < 500 ? 'is very close behind' : 'is close behind') + ': it would stop the loan only ' + x.said(x.gap) + ' higher. A change that lifted the first limit alone would add no more than that.', hem);
      else d.p('The other limits leave more room. The nearest is ' + CAP[x.next.key] + ', which would allow ' + x.said(x.next.value) + ', ' + x.said(x.gap) + ' more.', hem);
    } else if(hem) d.p(hem);

    // What it costs.
    if(x.C){
      const actual = x.input.productRepay;
      d.p('A loan of that size is tested at ' + x.money(r.repayAtMax) + ' a month, repaid over ' + x.yrs(x.years) + (x.ioYears ? ' after ' + x.yrs(x.ioYears) + ' of interest only' : '') + '.',
        p.lmiCap && p.lmiRate > 0 && 'That repayment includes the Lenders Mortgage Insurance premium, which is added to the loan.',
        r.assessRate - p.prodRate > 0.005 && 'At the ' + x.rate(p.prodRate) + ' rate on offer, the same repayment would be ' + x.money(actual) + ' a month; the difference is the margin the lender keeps against rate rises.',
        !r.nsrPass && 'Income cover at that repayment is ' + r.nsr.toFixed(2) + ', under the lender’s minimum of ' + p.nsrMin.toFixed(2) + ', so a lender holding to that rule would lend less. The model reports the failure and does not resize the loan.');
    }

    d.p('The figure follows a common approach to assessing a loan, not any one bank’s credit policy: income shading, living-cost benchmarks and caps differ between lenders.',
      x.priced && (r.stampDuty < 0.5 ? 'No stamp duty is entered, and no first home grant is worked out.' : 'Stamp duty is taken as entered, with no concession or first home grant worked out.'),
      'The figures behind the answer are in {sec:Results}.');
  }

  /* ── 2. Methodology ── */
  function methodology(d, x, R){
    const p = x.p, r = x.r;
    d.section('Methodology');
    d.p(x.priced ? 'A lender asks four separate questions and lends the smallest of the four answers: what the income can repay, what multiple of income the total debt may reach, what share of the property may be lent and what loan the deposit reaches.'
      : 'With no price entered, the lender asks two questions and lends the smaller answer: what the income can repay, and what multiple of income the total debt may reach. The loan-to-value and deposit limits need a property.');
    d.math(x.priced ? 'cap4' : 'cap2');
    d.where([['C', 'borrowing capacity']]);

    d.h('Income and tax');
    d.p('Each income stream counts at the share a lender accepts, its shading.', 'Tax is worked on what is actually earned, so the part of a stream that does not count is still taxed.',
      x.two && p.incSplit > 0 && 'Two applicants are taxed as two people: the resident scale and the Low Income Tax Offset run on each share of taxable income.',
      'The Medicare levy is added' + (r.surcharge > 0 ? ', with the surcharge for having no private hospital cover' : '') + (r.helpAsTax > 0 ? ', and the study loan repayment' : '') + '.');
    d.math('counted');
    d.math(r.negGear > 0 ? 'net_ng' : 'net');
    d.where([['A', 'counted (assessable) income, a year'], ['T', 'total tax, a year'], r.negGear > 0 && ['G', 'negative gearing add-back: the higher earner’s marginal rate on the rental loss'], ['N', 'net income, a month']].filter(Boolean));

    d.h('Living costs and commitments');
    d.p('The lender takes the higher of the declared living costs and a benchmark for a household like this one, the Household Expenditure Measure (HEM) {ref:hem}. The benchmark here is a stand-in built from household size, income and city.');
    d.math('hem');
    d.where([['b', '$1,850 a month for one applicant, $2,750 for two'], ['d', 'dependants'], ['c', 'cost-of-living index of the city without housing, Perth = 100'], ['f', 'factor of the income band, from 1.00 to 1.62'], ['E', 'living costs counted, a month']]);
    d.p('Every amount already promised elsewhere comes off what is left.', p.cardLimit > 0 && 'A credit card counts at a share of its whole limit, whether or not it is owed.',
      p.olBal > 0 && 'Other home and investment loans are reassessed at their rate plus the buffer, or the floor if higher.');

    d.h('From a monthly surplus to a loan');
    d.p((r.assessRate > p.prodRate + 1e-9 ? 'The new loan is tested at a rate above the one offered: the product rate plus the buffer, and never below the lender’s floor.' : 'The new loan is tested at the rate offered, since no buffer is added and the lender’s floor is no higher.') + ' The room for a repayment is turned into the loan it can repay over the months tested' + (p.lmiCap && p.lmiRate > 0 ? ', and divided for the insurance premium added to the loan' : '') + '.');
    d.math('rate');
    d.math('room');
    d.math(r.lmiFactor > 1 ? 'serv_lmi' : 'serv');
    d.where([['R', 'the largest new repayment, a month'], ['K', 'existing commitments, a month'], ['U', 'the minimum surplus to be left each month'], ['i', 'assessment rate a month'], ['n', 'months tested: the term, less any interest-only years'], r.lmiFactor > 1 && ['m', 'Lenders Mortgage Insurance premium, as a share of the loan']].filter(Boolean));
    d.p('That loan is then checked two ways: by the income cover, or Net Service Ratio (NSR), and by the Uncommitted Monthly Income (UMI) left over. UMI sizes the loan; the NSR minimum only passes or fails it.');
    d.math('cover');
    d.where([['P', 'assessed repayment on the loan, a month']]);

    d.h(x.priced ? 'The other three caps' : 'The debt-to-income cap');
    d.math('dti');
    d.where([['D', 'existing loan balances and limits']]);
    if(x.priced){
      d.math('lvr');
      d.math('dep');
      d.where([['S', 'deposit: savings less stamp duty and costs, or the entered share of the price']]);
      d.p('The highest price within reach is the capacity plus the deposit, with stamp duty worked on the price entered.');
    }
  }

  /* ── 3. Assumptions: "What this assumes", for this run ── */
  function assumptions(d, x, R){
    const p = x.p, r = x.r;
    d.section('Assumptions');
    d.p('The answer for this ' + (x.priced ? x.money(p.price) + ' purchase' : 'borrower') + ' rests on the following.');

    d.h('The test on the new loan');
    d.bullets([
      'The new loan is tested at ' + x.rate(r.assessRate) + ', ' + (p.prodRate + p.buffer >= p.floorRate - 1e-9
        ? 'the ' + x.rate(p.prodRate) + ' product rate' + (p.buffer >= 0.005 ? ' plus the ' + x.rate(p.buffer) + ' buffer' + (Math.abs(p.buffer - 3) < 1e-9 ? ' that APRA, the bank regulator, expects {ref:apra}' : '') : ' with no buffer added')
        : 'the lender floor, which is above the ' + x.rate(p.prodRate) + ' product rate' + (p.buffer >= 0.005 ? ' plus the ' + x.rate(p.buffer) + ' buffer' : ''))
        + ', as principal and interest over ' + x.yrs(x.years) + (x.ioYears ? ' after ' + x.yrs(x.ioYears) + ' of interest only' : '') + (p.umiReq > 0 ? ', with ' + x.money(p.umiReq) + ' a month left over' : '') + '.'
    ]);

    d.h('Income and tax');
    const study = r.helpAmt > 0 && +p.helpThreshold === 67000 ? ' {ref:help}' : '';
    const shaded = x.shaded.map(s => s.short + ' at ' + x.pc(s.shade));
    d.bullets([
      !x.G ? 'No income is entered.' : !x.shaded.length ? 'The ' + x.money(x.G) + ' a year of income counts in full.'
        : 'Some income counts only in part (' + R.list(shaded) + '), so ' + x.money(r.grossAssessable) + ' of ' + x.money(x.G) + ' is assessed.',
      r.negGear > 0 && 'The ' + x.money(r.rentalLoss) + ' rental loss is negatively geared at the higher earner’s ' + x.pc(r.mRate * 100) + ' marginal rate.',
      r.rentalLoss > 0 && !p.negGear && 'The ' + x.money(r.rentalLoss) + ' rental loss earns no negative gearing add-back.',
      'Tax is the ' + p.taxYear + ' resident scale {ref:ato} with the Low Income Tax Offset {ref:lito} and the Medicare levy {ref:levy}'
        + (r.surcharge > 0 || r.helpAsTax > 0 ? ', plus ' + out_([r.surcharge > 0 && 'the ' + x.money(r.surcharge) + ' Medicare levy surcharge {ref:mls} for having no private hospital cover', r.helpAsTax > 0 && x.money(r.helpAsTax) + ' of study loan repayments' + study].filter(Boolean)) : '') + '.',
      x.two && (x.split2 > 0 ? 'The two applicants are taxed as two people on a ' + x.pc(100 - x.split2) + ' / ' + x.pc(x.split2) + ' split of taxable income.' : 'All the income is taxed in the first applicant’s name.'),
      r.helpAsCommitment > 0 && 'Study loan repayments of ' + x.money(r.helpCommMonthly) + ' a month' + study + ' count as a commitment, not as tax.',
      p.helpMode !== 'none' && !(r.helpAmt > 0) && 'No study loan repayment is due, the repayment income being at or under the ' + x.money(p.helpThreshold) + ' threshold.'
    ]);

    d.h('Household and debts');
    const house = (x.two ? 'a couple' : 'a single person') + (x.deps ? ' with ' + x.deps : '') + ' ' + x.in;
    d.bullets([
      r.hemBinds ? 'Living costs are ' + x.money(r.living) + ' a month, the HEM benchmark for ' + house + (p.declaredExp > 0 && p.declaredExp < r.hem - 0.5 ? ', above the ' + x.money(p.declaredExp) + ' declared' : '') + '.'
        : 'Living costs are the ' + x.money(r.living) + ' a month declared, above the ' + x.money(r.hem) + ' HEM benchmark for ' + house + '.',
      p.olBal > 0 && 'The ' + x.money(p.olBal) + ' of other loans is reassessed at ' + x.rate(r.otherAssessRate) + ' over the ' + x.yrs(Math.round(r.otherMonths / 12)) + ' left, ' + x.money(r.otherRepay) + ' a month.',
      p.cardLimit > 0 && 'Cards and lines of credit count at ' + x.pc(p.cardPct) + ' of the ' + x.money(p.cardLimit) + ' limit a month, not the balance.'
    ]);

    d.h(x.priced ? 'The caps and the purchase' : 'The caps');
    const dti = 'Debt is held to ' + x.times(p.dtiCap) + ' ' + x.income + ' income';
    d.bullets([
      x.priced ? dti + ', and the loan to ' + x.pc(p.lvrMax) + ' of ' + (x.lvrBase === 'valuation' ? 'the ' + x.money(p.valuation) + ' valuation' : 'the price') + (p.lmiCap && p.lmiRate > 0 ? ', with Lenders Mortgage Insurance of ' + x.pc(p.lmiRate) + ' added to the loan' : '') + '.'
        : dti + '. The loan-to-value and deposit caps need a price, and none is entered.',
      x.priced && r.stampDuty < 0.5 && 'No stamp duty is entered, and no first home grant is worked out.',
      x.priced && r.stampDuty >= 0.5 && (p.dutyMode === 'pct' ? 'Stamp duty is ' + x.pc(p.dutyPct) + ' of the price, ' + x.money(r.stampDuty) : 'Stamp duty is the ' + x.money(r.stampDuty) + ' entered') + ', with no state concession or first home grant worked out.',
      x.priced && (p.depositMode === 'pct' ? 'The ' + x.pc(p.depositPct) + ' deposit is paid on top of the ' + x.money(x.costs) + ' of stamp duty and costs.'
        : x.avail < 0 ? 'The ' + x.money(p.savings) + ' of savings does not cover the ' + x.money(x.costs) + ' of stamp duty and costs.'
        : 'The ' + x.money(p.savings) + ' of savings pays ' + x.money(x.costs) + ' of stamp duty and costs first, leaving ' + x.money(x.avail) + ' as the deposit.')
    ]);
  }

  /* ── 4. Input Data: only what counts ── */
  function inputs(d, x, R){
    const p = x.p, r = x.r, m = x.money, mo = v => x.money(v) + ' a month', yr = v => x.money(v) + ' a year';
    const some = a => a.filter(Boolean);
    d.section('Input Data');
    d.p('The figures entered for this run follow, grouped as the lender reads them.', 'An item left out is nil or not used.');

    d.h('Income');
    const rows = some(x.streams.map(s => {
      if(s.key === 'se') return [p.seAdd > 0 ? 'Self-employed net profit' : 'Self-employed profit', yr(p.seNpat) + (p.shdSe < 100 ? ', counted at ' + x.pc(p.shdSe) : '')];
      if(s.key === 'div') return ['Dividends and distributions', yr(p.div) + ', ' + x.pc(p.frankPct) + ' franked' + (p.shdDiv < 100 ? ', counted at ' + x.pc(p.shdDiv) : '')];
      const name = { payg: 'Base salary', ot: 'Overtime', bonus: 'Bonus or commission', allow: 'Allowances', casual: 'Casual or second job', rent: 'Gross rental income', ftb: 'Family Tax Benefit A and B', pension: 'Centrelink pension or DSP', csIn: 'Child support received' }[s.key];
      return [name, yr(s.amount) + (s.shade < 100 ? ', counted at ' + x.pc(s.shade) : '')];
    }));
    if(p.seAdd > 0){ rows.push(['Add-backs', yr(p.seAdd) + (p.shdSe < 100 ? ', counted at ' + x.pc(p.shdSe) : '')]); }
    if(p.ipCash > 0) rows.push(['Investment property deductible costs', yr(p.ipCash)]);
    if(p.ipDep > 0) rows.push(['Depreciation', yr(p.ipDep)]);
    if(r.rentalLoss > 0) rows.push(['Negative gearing add-back', p.negGear ? 'Allowed' : 'Not allowed']);
    if(p.pension > 0) rows.push(['Pension is taxable', p.pensionTaxable ? 'Yes' : 'No']);
    d.pairs(rows.length ? rows : [['Income', 'None entered']]);

    d.h('Household');
    d.pairs(some([
      ['City', p.city === 'Regional' ? 'Regional or other' : p.city],
      ['Applicants', String(p.adults)],
      x.two && ['Second applicant’s share of income', x.pc(x.split2)],
      ['Dependants', String(p.deps)],
      ['Declared living expenses', mo(p.declaredExp)],
      ['Private hospital cover', p.privHealth ? 'Yes' : 'No'],
      ['Resident tax year', p.taxYear],
      p.helpMode !== 'none' && ['Study loan (HELP or HECS)', p.helpMode === 'tax' ? 'Deducted as tax' : 'Treated as a commitment'],
      p.helpMode !== 'none' && ['Repayment threshold', yr(p.helpThreshold)]
    ]));

    d.h('Debts and commitments');
    const debts = some([
      p.olBal > 0 && ['Other home and investment loans', m(p.olBal) + ' at ' + x.rate(p.olRate) + ', ' + x.yrs(p.olTerm) + ' left, ' + (p.olType === 'io' ? 'interest only for ' + x.yrs(p.olIo) : 'principal and interest')],
      p.cardLimit > 0 && ['Card and credit line limits', m(p.cardLimit) + ', assessed at ' + x.pc(p.cardPct) + ' a month'],
      p.persRepay > 0 && ['Personal and car loan repayments', mo(p.persRepay)],
      p.persBal > 0 && ['Personal and car loan balances', m(p.persBal)],
      p.bnplRepay > 0 && ['Buy now pay later instalments', mo(p.bnplRepay)],
      p.bnplLimit > 0 && ['Buy now pay later limits', m(p.bnplLimit)],
      p.csOut > 0 && ['Child support or maintenance paid', mo(p.csOut)],
      ['Occupancy', p.occupancy === 'investor' ? 'Investor, still renting or boarding' : 'Owner occupier'],
      p.occupancy === 'investor' && ['Rent or board after settlement', mo(p.rentBoard)],
      p.ipOut > 0 && ['Investment property outgoings', mo(p.ipOut)],
      ['Strata, rates and insurance on the new property', mo(p.newPropCosts)],
      p.refiRepay > 0 && ['Repayments closing at settlement', mo(p.refiRepay)],
      p.refiBal > 0 && ['Balances closing at settlement', m(p.refiBal)]
    ]);
    d.pairs(debts);

    d.h('Loan and lender policy');
    d.pairs(some([
      ['Product rate', x.rate(p.prodRate) + ' a year'],
      ['Loan term', x.yrs(p.termYears)],
      p.newType === 'io' && ['Interest only to start', x.yrs(p.newIo)],
      ['APRA buffer', x.rate(p.buffer)],
      ['Lender floor', x.rate(p.floorRate)],
      ['Minimum surplus (UMI)', mo(p.umiReq)],
      ['Minimum income cover (NSR)', p.nsrMin.toFixed(2)],
      ['Debt-to-income cap', x.times(p.dtiCap) + ' ' + x.income + ' income'],
      x.priced && ['Maximum loan to value', x.pc(p.lvrMax)],
      p.lmiCap && ['Lenders Mortgage Insurance premium', x.pc(p.lmiRate) + ' of the loan']
    ]));

    d.h('Purchase');
    d.pairs(x.priced ? some([
      ['Purchase price', m(p.price)],
      Math.abs(p.valuation - p.price) >= 0.5 && ['Valuation', m(p.valuation)],
      p.depositMode === 'pct' ? ['Deposit', x.pc(p.depositPct) + ' of the price'] : ['Deposit funds', m(p.savings)],
      ['Stamp duty', p.dutyMode === 'pct' ? x.pc(p.dutyPct) + ' of the price' : m(p.dutyAmt)],
      ['Other purchase costs', m(p.otherCosts)]
    ]) : some([['Purchase price', 'None entered']]));
  }

  /* ── Figure 1 ── */
  function picture(x, R){
    return R.stage(700, { cap: 370 }, function(els){
      const series = x.input.chart().filter(s => s.data.some(q => q.y != null)), css = n => getComputedStyle(document.body).getPropertyValue(n).trim();
      const grid = css('--chart-grid'), ink = css('--chart-text'), rows = x.sweep.rows;
      const short = v => v >= 1e6 ? '$' + +(v / 1e6).toFixed(2) + 'm' : v >= 1e3 ? '$' + Math.round(v / 1e3) + 'k' : '$' + Math.round(v);
      // A limit far above the capacity runs out of the frame, as on the page.
      const shown = series.filter(s => !s.noAutoFit).reduce((a, s) => Math.max(a, ...s.data.map(q => q.y || 0)), 0);
      // Thicker than on screen: the figure is printed small.
      series.forEach(s => { s.borderWidth *= 1.5; });
      const chart = new global.Chart(els.cap.canvas, { type: 'line', data: { datasets: series }, options: {
        responsive: true, maintainAspectRatio: false, animation: false, events: [],
        plugins: { legend: { position: 'top', labels: { color: ink, boxWidth: 34, boxHeight: 1, font: { size: 12 },
          generateLabels: c => c.data.datasets.map(s => ({ text: s.label, fontColor: ink, fillStyle: 'transparent', strokeStyle: s.borderColor, lineWidth: s.borderWidth, lineDash: s.borderDash })) } }, tooltip: { enabled: false } },
        scales: {
          x: { type: 'linear', min: rows[0].x, max: rows[rows.length - 1].x > rows[0].x ? rows[rows.length - 1].x : rows[0].x + 1,
               title: { display: true, text: 'Gross income before tax ($ a year)', color: ink }, ticks: { color: ink, maxTicksLimit: 9, includeBounds: false, callback: short }, grid: { color: grid } },
          y: { min: 0, max: shown > 0 ? niceTop(shown * 1.06) : 1000, title: { display: true, text: 'Loan ($)', color: ink }, ticks: { color: ink, callback: short }, grid: { color: grid } }
        } } });
      const top = chart.scales.y.max;
      const out = { pic: R.picture(els.cap.canvas), over: series.filter(s => s.noAutoFit && s.data.every(q => q.y > top)).map(s => s.label) };
      chart.destroy();
      return out;
    });
  }
  function niceTop(v){
    const step = Math.pow(10, Math.floor(Math.log10(v))) / 2;
    return Math.ceil(v / step) * step;
  }

  // What the drawn lines show, point by point.
  function insights(d, x, R, over){
    const p = x.p, rows = x.sweep.rows, n = rows.length - 1, a = rows[0], z = rows[n], m = x.money;
    const caps = rows.map(q => q.cap), hi = Math.max(...caps), lo = Math.min(...caps);

    let line;
    if(hi < 1) line = 'The capacity is nil at every income drawn, from ' + m(a.x) + ' to ' + m(z.x) + ' a year.';
    else if(hi - lo < 0.5) line = 'The capacity stays at ' + m(hi) + ' across the whole range, from ' + m(a.x) + ' to ' + m(z.x) + ' of gross income.';
    else {
      const downs = [];
      for(let i = 1; i <= n; i++) if(caps[i] < caps[i - 1] - 0.5) downs.push(i);
      line = 'The capacity goes from ' + (a.cap < 1 ? 'nil' : m(a.cap)) + ' at ' + m(a.x) + ' of gross income to ' + (z.cap < 1 ? 'nil' : m(z.cap)) + ' at ' + m(z.x) + '.';
      if(downs.length){
        const h = v => x.input.hemMonthly(p.city, p.adults, p.deps, v);
        const stepped = downs.every(i => h(rows[i].x) > h(rows[i - 1].x) + 0.5);
        line += ' It falls ' + (downs.length === 1 ? 'once' : downs.length === 2 ? 'twice' : R.count(downs.length) + ' times') + ' along the way'
          + (stepped ? (downs.length === 1 ? ', where' : ', each time where') + ' the living-cost benchmark steps up to a higher income band' : '') + '.';
      }
      if(hi > z.cap + 0.5) line += ' Its highest point is ' + m(hi) + '.';
      if(z.cap > 0.5 && caps[n - 1] === z.cap && caps[n - 2] === z.cap){
        let k = n; while(k > 0 && Math.abs(caps[k - 1] - z.cap) < 0.5) k--;
        line += ' From ' + m(rows[k].x) + ' of income it stays at that last figure.';
      }
    }

    // Which limit decides along the range.
    const keys = ['serv', 'dti', 'lvr', 'dep'], runs = [];
    rows.forEach(q => {
      const k = q.cap < 1 ? 'nil' : keys.filter(c => q[c] != null && q[c] - q.cap < 0.5).join('+');
      const last = runs[runs.length - 1];
      if(last && last.k === k) last.to = q.x; else runs.push({ k, from: q.x, to: q.x });
    });
    const real = runs.filter(s => s.k !== 'nil');
    let who = '';
    // Limits level with each other at a point are named together, and take a plural verb.
    const name = s => R.list(s.k.split('+').map(c => CAP[c])), tied = s => s.k.indexOf('+') > 0;
    if(real.length){
      const lead = runs[0].k === 'nil' ? 'Where there is a loan, ' : '';
      if(real.every(s => s.k === real[0].k)) who = R.cap(lead + name(real[0]) + (tied(real[0]) ? ' are level and decide it' : ' is the limit that decides it') + (lead ? '.' : ' at every income drawn.'));
      else if(real.length <= 4) who = R.cap(lead + name(real[0]) + (tied(real[0]) ? ' decide it' : ' decides it') + ' up to ' + m(real[0].to) + ' of income') + real.slice(1).map((s, i) => (i === real.length - 2 ? ', and ' : ', ') + name(s) + ' from ' + m(s.from)).join('') + '.';
      else who = 'The deciding limit changes ' + R.count(real.length - 1) + ' times along the range.';
    }

    const u = rows[x.input.userIndex];
    d.p(line, who);

    d.p(!x.sweep.tiny && u.cap >= 1 && 'At the borrower’s own ' + m(u.x) + ' the capacity is ' + m(u.cap) + ', marked on the line.',
      !x.sweep.tiny && u.cap < 1 && 'At the borrower’s own ' + m(u.x) + ' of income the capacity is nil.',
      x.priced && (x.caps.some(c => c.key === 'dep' && c.value < 0.5) ? 'With no deposit, the deposit limit lies at nil at every income.'
        : 'The loan-to-value and deposit limits are level lines, since they come from the property and the deposit and not from income.'),
      over.length && R.cap(R.list(over.map(s => 'the ' + s.toLowerCase().replace(/ /g, '-')))) + (over.length === 1 ? ' limit lies' : ' limits lie') + ' above the top of the figure at every income.');
  }

  /* ── 5. Results ── */
  function results(d, x, R, fig){
    const p = x.p, r = x.r, m = x.money;
    d.section('Results');
    d.p(x.C && x.G ? 'The capacity of ' + m(x.C) + ' is ' + (x.C / x.G).toFixed(1) + ' times the gross income of ' + m(x.G) + '.'
      : x.C ? 'The capacity comes to ' + m(x.C) + '.' : 'On these figures the capacity is nil.',
      'All amounts are in Australian dollars.');

    const tie = x.bound.length > 1;
    d.metrics([
      { label: 'Borrowing capacity', value: m(x.C) },
      { label: 'Binding constraint', value: NAME[x.bind.key], sub: tie ? 'tied with ' + R.list(x.bound.slice(1).map(c => NAME[c.key].toLowerCase())) : x.next ? 'next limit ' + m(x.next.value) : '' },
      x.priced ? { label: 'Max purchase price', value: m(r.maxPrice), sub: x.C ? 'loan plus ' + m(Math.max(0, x.avail)) + ' deposit' + (dutyLow(x) ? ', duty as on ' + m(p.price) : '') : x.avail >= 0.5 ? 'the deposit alone' : 'no loan and no deposit' }
        : { label: 'Assessment rate', value: x.rate(r.assessRate), sub: 'no price entered' }
    ]);
    d.metrics([
      { label: 'Assessed repayment', value: m(r.repayAtMax) + ' a month', sub: 'at ' + x.rate(r.assessRate) + ' over ' + x.yrs(x.years) },
      { label: 'Income cover (NSR)', value: isFinite(r.nsr) ? r.nsr.toFixed(2) : 'n/a', sub: (r.nsrPass ? 'passes' : 'fails') + ' the ' + p.nsrMin.toFixed(2) + ' minimum' },
      { label: 'Left each month (UMI)', value: m(r.umi), sub: (r.umiPass ? 'passes' : 'fails') + ' the ' + m(p.umiReq) + ' minimum' }
    ]);

    d.h('Capacity across the income range');
    d.p('{fig:cap} redraws the answer at ' + (x.sweep.tiny
      ? 'a salary moved from nil to $300,000 a year, as ' + (x.streams.some(s => ['ftb', 'pension', 'csIn'].indexOf(s.key) < 0) ? 'the income entered from work, business and investment is under $1,000.' : 'no income from work, business or investment is entered.')
      : 'incomes from 40% to 160% of the borrower’s own, moving salary, business and investment income together' + (p.ftb + p.pension + p.csIn > 0 ? ' while government and support payments hold still.' : '.')));
    d.fig('cap', fig.pic, 'Borrowing capacity and its limits against gross income');
    insights(d, x, R, fig.over);

    d.h(x.priced ? 'The four caps' : 'The two caps');
    d.p('{tab:caps} sets the limits side by side.', x.C && !tie && x.next && 'The capacity is the figure ' + CAP[x.bind.key] + ' gives, and every other limit stands above it.',
      tie && x.C > 0 && R.cap(x.boundNames) + ' give the same figure.',
      r.dtiAtMax > 6 && x.C > 0 && x.bind.key !== 'dti' && 'At this loan the debt is ' + r.dtiAtMax.toFixed(2) + ' times income, which lenders report to APRA as a high debt-to-income loan.');
    d.table('caps', { caption: 'The limits on the loan', cols: [{ head: 'Constraint', left: true }, { head: 'Limit' }, { head: 'Above capacity' }],
      rows: x.caps.map(c => [NAME[c.key], m(c.value), c.value - x.C < 0.5 ? '$0' : m(c.value - x.C)]).concat([['Borrowing capacity', m(x.C), '']]), total: 1 });

    d.h('Serviceability build-up');
    d.p('{tab:build} works from income down to the loan that serviceability supports.',
      r.hemBinds && 'Living costs there are the benchmark, not the declared figure.',
      r.maxRepay <= 0 && 'The room for a new repayment is ' + (r.maxRepay > -0.5 ? 'nil' : 'negative') + ', so the loan it supports is nil.');
    const row = (label, v) => [label, m(v), m(v * 12)];
    // Each cell is rounded from its own figure, so a column can miss its total.
    const cell = v => +Math.abs(v).toFixed(0) * (v < 0 ? -1 : 1);   // as money() prints it
    const off = (vals, total) => vals.reduce((a, v) => a + cell(v), 0) !== cell(total);
    const ROUNDED = 'Each figure is rounded to the dollar on its own, so a column may not add exactly.';
    const tax = [r.grossAssessable, -r.netIncTax, -r.medicare, -r.surcharge, -r.helpAsTax, r.negGear > 0 ? r.negGear : 0];
    const spend = [r.netMonthly, -r.living, -r.commitments, -p.umiReq];
    const uneven = [1, 12].some(k => off(tax.map(v => v * k / 12), r.netMonthly * k) || off(spend.map(v => v * k), r.maxRepay * k));
    const build = [
      row('Gross assessable income', r.grossAssessable / 12),
      row('Income tax after LITO', -r.netIncTax / 12),
      row('Medicare levy', -r.medicare / 12),
      r.surcharge > 0 && row('Medicare levy surcharge', -r.surcharge / 12),
      r.helpAsTax > 0 && row('Study loan repayment', -r.helpAsTax / 12),
      r.negGear > 0 && row('Negative gearing add-back', r.negGear / 12),
      row('Net income', r.netMonthly),
      row('Living expenses', -r.living),
      row('Existing commitments', -r.commitments),
      row('Minimum surplus (UMI)', -p.umiReq),
      row('Room for a new repayment', r.maxRepay)
    ].filter(Boolean);
    d.table('build', { caption: 'From income to a repayment', cols: [{ head: 'Item', left: true }, { head: '$ a month' }, { head: '$ a year' }], rows: build, total: 1,
      note: 'Tested at ' + x.rate(r.assessRate) + ' over ' + r.nMonths + ' months' + (r.lmiFactor > 1 ? ', with ' + R.an(x.pc(p.lmiRate)) + ' insurance premium added to the loan' : '') + ', this room supports a loan of ' + m(r.Lserv) + '.' + (uneven ? ' ' + ROUNDED : '') });

    d.h('Monthly commitments');
    const lines = r.commitLines.filter(l => Math.abs(l.value) >= 0.5);
    if(!lines.length) d.p('There are no commitments to take off the income.');
    else {
      const top = lines.filter(l => l.value > 0).sort((a, b) => b.value - a.value);
      d.p('{tab:comm} lists what is already promised each month.',
        top.length > 1 && r.commitments > 0 && largest(top, m),
        r.commitRaw < 0 && 'The facilities closing at settlement outweigh everything else, so the total is held at nil.');
      d.table('comm', { caption: 'Commitments, a month', cols: [{ head: 'Item', left: true }, { head: '$ a month' }],
        rows: lines.map(l => [l.label, m(l.value)]).concat([['Total', m(r.commitments)]]), total: 1,
        note: r.commitRaw >= 0 && off(lines.map(l => l.value), r.commitments) ? ROUNDED : '' });
    }

    if(x.input.ui.incMode === 'detailed' || x.shaded.length){
      d.h('Income shading');
      d.p('{tab:income} shows how much of each stream the lender counts.',
        r.grossUnshaded - r.grossAssessable >= 0.5 ? 'Shading leaves out ' + m(r.grossUnshaded - r.grossAssessable) + ' a year.' : 'Every stream counts in full.');
      d.table('income', { caption: 'Income and the share counted', cols: [{ head: 'Stream', left: true }, { head: 'Entered,\n$ a year' }, { head: 'Counted\nshare' }, { head: 'Assessable,\n$ a year' }],
        rows: x.streams.map(s => [s.label, m(s.amount), x.pc(s.shade), m(s.assessable)]).concat([['Total', m(r.grossUnshaded), x.pc(r.grossUnshaded ? r.grossAssessable / r.grossUnshaded * 100 : 0), m(r.grossAssessable)]]), total: 1,
        note: off(x.streams.map(s => s.amount), r.grossUnshaded) || off(x.streams.map(s => s.assessable), r.grossAssessable) ? ROUNDED : '' });
    }
  }
  function largest(top, m){
    const tied = top.filter(l => top[0].value - l.value < 0.5);
    if(tied.length === 1) return 'The largest item is ' + lower(top[0].label) + ', at ' + m(top[0].value) + '.';
    return tied.length === 2 ? 'The two largest items, ' + lower(tied[0].label) + ' and ' + lower(tied[1].label) + ', are ' + m(top[0].value) + ' each.' : 'No single item is the largest.';
  }
  const lower = s => /^[A-Z]{2}/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1);

  function write(d, input, R){
    const x = facts(input, R), p = x.p, ATO = 'https://www.ato.gov.au/', health = ATO + 'individuals-and-families/medicare-and-private-health-insurance/';
    d.source('hem', 'Melbourne Institute, University of Melbourne, *Household Expenditure Measure*.', 'https://melbourneinstitute.unimelb.edu.au/publications/social-indicator-reports');
    d.source('apra', 'Australian Prudential Regulation Authority, *Strengthening residential mortgage lending assessments*, letter to authorised deposit-taking institutions, 6 October 2021.', 'https://www.apra.gov.au/strengthening-residential-mortgage-lending-assessments');
    d.source('ato', 'Australian Taxation Office, *Tax rates: Australian residents*, ' + p.taxYear.replace('-', '–') + '.', ATO + 'tax-rates-and-codes/tax-rates-australian-residents');
    d.source('lito', 'Australian Taxation Office, *Low income tax offset*.', ATO + 'individuals-and-families/income-deductions-offsets-and-records/tax-offsets/low-income-tax-offset');
    d.source('levy', 'Australian Taxation Office, *Medicare levy*.', health + 'medicare-levy');
    d.source('mls', 'Australian Taxation Office, *Medicare levy surcharge income, thresholds and rates*.', health + 'medicare-levy-surcharge/medicare-levy-surcharge-income-thresholds-and-rates');
    d.source('help', 'Australian Taxation Office, *Study and training loan repayment thresholds and rates*, 2025–26.', ATO + 'tax-rates-and-codes/study-and-training-support-loans-rates-and-repayment-thresholds');
    d.cover({ title: 'Borrowing Capacity Study',
      subtitle: x.priced ? 'A home loan for a ' + x.money(p.price) + ' purchase' : x.G ? 'What ' + x.money(x.G) + ' a year of income can borrow' : 'What a lender would lend',
      of: ['Borrower', R.cap(x.household) + ', ' + (p.city === 'Regional' ? 'regional Australia' : p.city)] });
    summary(d, x, R);
    methodology(d, x, R);
    assumptions(d, x, R);
    inputs(d, x, R);
    results(d, x, R, picture(x, R));
  }
})(window);
