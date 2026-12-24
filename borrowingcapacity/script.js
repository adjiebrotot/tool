/* ═══════════════════════════════════════════════════════════════════════════
   Borrowing Capacity (Australia) — serviceability engine.

   The pipeline below follows the eight steps a lender's credit engine runs.
   Every constant that a lender could set differently is an input, not a magic
   number, so the whole model can be re-derived from what the page shows.

   Step 1  Assessable income = Σ (stream × shading factor).
   Step 2  Tax on ACTUAL taxable income (not the shaded figure):
             income tax − LITO, + Medicare levy, + surcharge when uninsured,
             + HELP, − franking credits. Negative gearing is added back at the
             marginal rate for lenders that allow it.
           Two applicants are taxed as two people, not as one. Taxable income
           is divided by the income split and the progressive scale plus LITO
           run once per applicant, because pooling a couple's income pushes it
           up the brackets and charges tax nobody actually pays. At one
           applicant, or at a split of 0, the arithmetic collapses back to the
           single-taxpayer form.

           Two parts of Step 2 stay on the COMBINED figure on purpose:
             - Medicare levy. It is 2% of each person's taxable income, and
               2%(a) + 2%(b) = 2%(a+b) outside the low income phase-in, so
               pooling already gives the right answer.
             - Medicare Levy Surcharge. The tiers are set on combined family
               income and the surcharge then applies to each person's income,
               which is what combined tier × combined income computes.
           HELP does not. Repayment income is per person, and the page has one
           study loan control that cannot say which applicant holds the debt,
           so it is charged on the HIGHER earner's share of repayment income.
           The negative gearing add-back uses the same earner's marginal
           rate, since a geared property is normally held in that name.
   Step 3  Living expenses = MAX(declared, HEM). HEM scales with household
           composition, an income band, and a city cost index. It excludes
           rent, mortgage, debt repayments and investment property outgoings.
   Step 4  Commitments: other loans re-amortised at MAX(actual + buffer, floor),
           cards on the LIMIT, instalment debt, support paid, post-settlement
           rent, property outgoings, less anything closed at settlement.
   Step 5  Assessment rate = MAX(product rate + APRA buffer, lender floor).
           Interest only shortens the amortisation window to term − IO period.
   Step 6  Max repayment = net income − living − commitments − UMI buffer,
           inverted through the annuity formula to a loan amount.
   Step 7  Capacity = MIN(serviceability, DTI, LVR, deposit).
   Step 8  NSR and UMI pass/fail at the capacity figure.

   The form in front of that pipeline is progressively disclosed. A Simple /
   Detailed segmented control per section decides how many of a lender's knobs
   the user tunes, an Employee / Self-employed control decides which side of the
   income form is live, and a checklist per section decides which groups exist
   at all. readInputs() is the one place any of that touches a number.

   Nothing is asked twice, or asked when it can be worked out. The LVR ceiling
   in Simple is whatever the LMI switch buys, 80% without it and 95% with it,
   and the property is worth what is being paid for it. The deposit is one
   quantity stated either as cash, which the purchase costs come out of, or as
   a share of the price, which they sit on top of.

   Reference data
   - City index: coli_no_housing from
     ../costofliving-comparator/cost_of_living_indices_aggregated.json
     (Numbeo-style, Perth = 100). Housing is excluded there, which is exactly
     what HEM excludes, so the two line up.
   - Tax scales: resident rates with the legislated cut to the lowest bracket
     (16% → 15% → 14% across 2025-26, 2026-27, 2027-28).
   ═══════════════════════════════════════════════════════════════════════════ */
(function(){
'use strict';

const $ = id => document.getElementById(id);
const cssVar = n => getComputedStyle(document.body).getPropertyValue(n).trim();
const clamp = (v,lo,hi) => Math.min(hi, Math.max(lo, v));

/* ───────────────────────── Formatters ───────────────────────── */
const fmt = {
  currency(v, compact=false){
    const n = Number(v||0), abs = Math.abs(n), sign = n<0 ? '−' : '';
    if(!isFinite(n)) return '—';
    if(compact && abs>=1e9) return sign+'$'+(abs/1e9).toFixed(2)+'b';
    if(compact && abs>=1e6) return sign+'$'+(abs/1e6).toFixed(2)+'m';
    if(compact && abs>=1e3) return sign+'$'+(abs/1e3).toFixed(0)+'k';
    return sign+'$'+abs.toLocaleString('en-AU',{maximumFractionDigits:0});
  },
  money0(v){ const n=Math.round(Number(v||0)); return (n<0?'−':'')+'$'+Math.abs(n).toLocaleString('en-AU',{maximumFractionDigits:0}); },
  pct(v,d=2){ return Number(v||0).toFixed(d)+'%'; },
  num(v,d=0){ return Number(v||0).toLocaleString('en-AU',{minimumFractionDigits:d,maximumFractionDigits:d}); },
  ratio(v,d=2){ return isFinite(v) ? Number(v).toFixed(d)+'×' : '∞'; }
};

/* ───────────────────────── Reference data ───────────────────────── */

// Cost of living excluding housing, Perth = 100. Cross-fed from the
// Cost of Living Comparator's aggregated dataset (Australian rows).
const CITY_INDEX = {
  'Sydney':102.0, 'Melbourne':98.8, 'Brisbane':102.7, 'Perth':100.0,
  'Adelaide':109.2, 'Canberra':106.1, 'Hobart':86.5, 'Gold Coast':84.3,
  'Regional':95.0
};

// HEM benchmark, monthly, at the Perth index and the lowest income band.
// Median basic plus 25th percentile discretionary, excluding all housing
// and debt costs.
const HEM_BASE    = { 1:1850, 2:2750 };
const HEM_PER_DEP = 480;
const HEM_BANDS = [
  { upTo:  60000, f:1.00 },
  { upTo:  90000, f:1.08 },
  { upTo: 130000, f:1.18 },
  { upTo: 180000, f:1.30 },
  { upTo: 250000, f:1.45 },
  { upTo: Infinity, f:1.62 }
];

// Resident tax scales. [upper bound of bracket, marginal rate].
const TAX_SCALES = {
  '2025-26': [[18200,0],[45000,0.16],[135000,0.30],[190000,0.37],[Infinity,0.45]],
  '2026-27': [[18200,0],[45000,0.15],[135000,0.30],[190000,0.37],[Infinity,0.45]],
  '2027-28': [[18200,0],[45000,0.14],[135000,0.30],[190000,0.37],[Infinity,0.45]]
};

// Low Income Tax Offset: $700, withdrawn at 5c then 1.5c in the dollar.
const LITO = { max:700, t1:37500, r1:0.05, t2:45000, r2:0.015 };

// Medicare levy: 2%, nil below the low income threshold, phased in at 10c
// in the dollar up to 1.25 × the threshold. Latest published thresholds,
// ATO 2025-26 (the 2026-27 ones come out with the next budget); the Global
// Income Tax Calculator uses the same single figure.
const MEDICARE = { rate:0.02, phaseIn:0.10, single:28011, family:47238, perChild:4338 };

// Medicare Levy Surcharge tiers, ATO 2026-27, as in the Global Income Tax
// Calculator. The family threshold lifts by $1,500 for each dependent child
// after the first.
const MLS = {
  single: [[105000,0],[123000,0.010],[164000,0.0125],[Infinity,0.015]],
  family: [[210000,0],[246000,0.010],[328000,0.0125],[Infinity,0.015]],
  perChildAfterFirst: 1500
};

// HELP: marginal repayment on income above the threshold.
const HELP = { tier2:125000, rate1:0.15, rate2:0.17 };

const FRANKING_COMPANY_RATE = 0.30;

/* ───────────────────────── Tax primitives ───────────────────────── */

function incomeTax(taxable, year){
  const scale = TAX_SCALES[year] || TAX_SCALES['2026-27'];
  let tax = 0, prev = 0;
  for(const [upTo, rate] of scale){
    if(taxable <= prev) break;
    tax += (Math.min(taxable, upTo) - prev) * rate;
    prev = upTo;
  }
  return tax;
}

// Marginal rate on the next dollar, measured rather than looked up, so the
// LITO withdrawal tapers and the Medicare levy phase-in are both included.
// The levy is charged on the combined income (see compute), so `others`, the
// rest of the household's taxable income, sits under it too: a couple's share
// can fall inside the family phase-in band while the levy they actually pay is
// a flat 2%. At one applicant `others` is 0 and nothing changes.
function marginalTaxRate(taxable, year, adults, deps, others = 0){
  const f = x => Math.max(0, incomeTax(x, year) - litoAmount(x)) + medicareLevy(x + others, adults, deps);
  return f(taxable + 1) - f(taxable);
}

function litoAmount(taxable){
  if(taxable <= LITO.t1) return LITO.max;
  if(taxable <= LITO.t2) return Math.max(0, LITO.max - LITO.r1*(taxable - LITO.t1));
  const atT2 = LITO.max - LITO.r1*(LITO.t2 - LITO.t1);
  return Math.max(0, atT2 - LITO.r2*(taxable - LITO.t2));
}

function medicareLevy(taxable, adults, deps){
  const isFamily = adults >= 2 || deps > 0;
  const lower = isFamily ? MEDICARE.family + MEDICARE.perChild*deps : MEDICARE.single;
  const upper = lower * 1.25;
  if(taxable <= lower) return 0;
  if(taxable < upper)  return MEDICARE.phaseIn * (taxable - lower);
  return MEDICARE.rate * taxable;
}

function mlsRate(surchargeIncome, adults, deps){
  const isFamily = adults >= 2 || deps > 0;
  const tiers = isFamily ? MLS.family : MLS.single;
  const lift  = isFamily ? MLS.perChildAfterFirst * Math.max(0, deps - 1) : 0;
  for(const [upTo, rate] of tiers){ if(surchargeIncome <= upTo + lift) return rate; }
  return tiers[tiers.length-1][1];
}

function helpRepayment(repaymentIncome, threshold){
  if(repaymentIncome <= threshold) return 0;
  const tier2 = Math.max(threshold, HELP.tier2);
  if(repaymentIncome <= tier2) return HELP.rate1 * (repaymentIncome - threshold);
  return HELP.rate1*(tier2 - threshold) + HELP.rate2*(repaymentIncome - tier2);
}

/* ───────────────────────── Loan primitives ───────────────────────── */

// Level repayment that amortises P over n periods at periodic rate i.
function amortPayment(P, i, n){
  if(n <= 0 || P <= 0) return 0;
  if(i === 0) return P/n;
  return P * i / (1 - Math.pow(1+i, -n));
}

// The loan a given level repayment can support. The inverse of amortPayment.
function loanFromPayment(pmt, i, n){
  if(n <= 0 || pmt <= 0) return 0;
  if(i === 0) return pmt * n;
  return pmt * (1 - Math.pow(1+i, -n)) / i;
}

/* ───────────────────────── HEM ───────────────────────── */

function hemMonthly(city, adults, deps, grossIncome){
  const base = (HEM_BASE[adults] || HEM_BASE[1]) + HEM_PER_DEP * deps;
  const cityF = (CITY_INDEX[city] != null ? CITY_INDEX[city] : 100) / 100;
  let bandF = HEM_BANDS[HEM_BANDS.length-1].f;
  for(const b of HEM_BANDS){ if(grossIncome <= b.upTo){ bandF = b.f; break; } }
  return base * cityF * bandF;
}

/* ═════════════════════ The engine ═════════════════════ */

function compute(p){
  /* ── Step 1: assessable income ──────────────────────────────────── */
  const divGrossUp  = p.div * (p.frankPct/100) * (FRANKING_COMPANY_RATE/(1-FRANKING_COMPANY_RATE));
  const divGrossed  = p.div + divGrossUp;

  // `short` is the name used inside a sentence (What this assumes), cased as
  // it would be mid-sentence and free of commas, so a list of them stays clear.
  const streams = [
    { key:'payg',    label:'Base salary (PAYG)',              short:'base salary',          amount:p.payg,              shade:p.shdPayg    },
    { key:'ot',      label:'Overtime',                        short:'overtime',             amount:p.overtime,          shade:p.shdOvertime},
    { key:'bonus',   label:'Bonus or commission',             short:'bonus or commission',  amount:p.bonus,             shade:p.shdBonus   },
    { key:'allow',   label:'Allowances',                      short:'allowances',           amount:p.allow,             shade:p.shdAllow   },
    { key:'casual',  label:'Casual or second job',            short:'casual or second job', amount:p.casual,            shade:p.shdCasual  },
    { key:'se',      label:'Self-employed net profit plus add-backs', short:'business profit', amount:p.seNpat + p.seAdd, shade:p.shdSe     },
    { key:'rent',    label:'Gross rental income',             short:'rent',                 amount:p.rent,              shade:p.shdRent    },
    { key:'div',     label:'Dividends, grossed up',           short:'grossed-up dividends', amount:divGrossed,          shade:p.shdDiv     },
    { key:'ftb',     label:'Family Tax Benefit A and B',      short:'Family Tax Benefit',   amount:p.ftb,               shade:p.shdFtb     },
    { key:'pension', label:'Centrelink pension or DSP',       short:'pension',              amount:p.pension,           shade:p.shdPension },
    { key:'csIn',    label:'Child support received',          short:'child support',        amount:p.csIn,              shade:p.shdCsIn    }
  ];
  streams.forEach(s => { s.assessable = s.amount * s.shade/100; });

  const grossAssessable = streams.reduce((a,s) => a + s.assessable, 0);
  const grossUnshaded   = streams.reduce((a,s) => a + s.amount, 0);

  /* ── Step 2: tax on actual taxable income ───────────────────────── */
  const rentalNet    = p.rent - p.ipCash - p.ipDep;   // after interest and depreciation
  const rentalProfit = Math.max(0, rentalNet);
  const rentalLoss   = Math.max(0, -rentalNet);

  const taxableIncome = p.payg + p.overtime + p.bonus + p.allow + p.casual
                      + p.seNpat + rentalProfit + divGrossed
                      + (p.pensionTaxable ? p.pension : 0);

  // Add net investment losses back for the tests that use a wider income base.
  const adjustedIncome = taxableIncome + rentalLoss;

  /* Two applicants are two taxpayers. Split the taxable income and run the
     progressive scale plus LITO once per share, because a couple never pays
     the bracket creep that pooling their income invents. incSplit is the
     SECOND applicant's share, so 0 leaves everything on applicant 1 and
     reproduces the single-taxpayer result exactly. */
  const share2   = p.adults >= 2 ? clamp(p.incSplit, 0, 50) / 100 : 0;
  const shares   = share2 > 0 ? [taxableIncome * (1 - share2), taxableIncome * share2]
                              : [taxableIncome];

  const grossTax  = shares.reduce((a, ti) => a + incomeTax(ti, p.taxYear), 0);
  const netIncTax = shares.reduce((a, ti) => a + Math.max(0, incomeTax(ti, p.taxYear) - litoAmount(ti)), 0);
  // The offset actually applied, not the nominal entitlement, so the build-up
  // table's "tax after LITO" line still adds up when an offset is clipped.
  const lito      = grossTax - netIncTax;
  const medicare  = medicareLevy(taxableIncome, p.adults, p.deps);
  const surcharge = p.privHealth ? 0 : mlsRate(adjustedIncome, p.adults, p.deps) * taxableIncome;
  // HELP is charged on the borrower's own repayment income, never the
  // couple's. The page cannot say who holds the debt, so it is the higher
  // earner's share, applicant 1's, which is the larger repayment of the two.
  const helpIncome = adjustedIncome * (1 - share2);
  const helpAmt   = p.helpMode === 'none' ? 0 : helpRepayment(helpIncome, p.helpThreshold);
  const helpAsTax        = p.helpMode === 'tax'        ? helpAmt : 0;
  const helpAsCommitment = p.helpMode === 'commitment' ? helpAmt : 0;

  // The franking credit is already in income, because the dividend is grossed
  // up in Step 1. Subtracting it from tax as well would count it twice, so the
  // full tax on the grossed-up amount stands.
  const totalTax = netIncTax + medicare + surcharge + helpAsTax;

  // The higher earner's rate, because a geared property is normally held in
  // that name. shares[0] is applicant 1 by construction.
  const mRate    = marginalTaxRate(shares[0], p.taxYear, p.adults, p.deps, taxableIncome - shares[0]);
  const negGear  = p.negGear ? mRate * rentalLoss : 0;

  const netMonthly = (grossAssessable - totalTax + negGear) / 12;

  /* ── Step 3: living expenses ────────────────────────────────────── */
  const hem      = hemMonthly(p.city, p.adults, p.deps, grossUnshaded);
  const living   = Math.max(p.declaredExp, hem);
  const hemBinds = hem >= p.declaredExp;

  /* ── Step 4: existing commitments ───────────────────────────────── */
  const otherAssessRate = Math.max(p.olRate + p.buffer, p.floorRate);
  const otherMonths = p.olType === 'io'
        ? Math.max(1, (p.olTerm - p.olIo)) * 12
        : Math.max(1, p.olTerm) * 12;
  const otherRepay = amortPayment(p.olBal, otherAssessRate/100/12, otherMonths);
  const cardRepay  = p.cardLimit * p.cardPct/100;
  const rentBoard  = p.occupancy === 'investor' ? p.rentBoard : 0;

  const helpCommMonthly = helpAsCommitment / 12;
  const commitLines = [
    { label:'Other home and investment loans, reassessed', value: otherRepay,
      note: p.olBal>0 ? `${fmt.pct(otherAssessRate)} over ${yrs(Math.round(otherMonths/12), 'yr')}` : '' },
    { label:'Credit cards and lines of credit',  value: cardRepay,
      note: p.cardLimit>0 ? `${fmt.pct(p.cardPct)} of the ${fmt.money0(p.cardLimit)} limit` : '' },
    { label:'Personal and car loans',            value: p.persRepay,   note:'' },
    { label:'Buy now pay later',                 value: p.bnplRepay,   note:'' },
    { label:'HELP repayment',                    value: helpCommMonthly,
      note: helpCommMonthly>0 ? 'counted below the line, not as tax' : '' },
    { label:'Child support or maintenance paid', value: p.csOut,       note:'' },
    { label:'Rent or board after settlement',    value: rentBoard,
      note: p.occupancy === 'owner' ? 'nil, owner occupier' : '' },
    { label:'Investment property outgoings',     value: p.ipOut,       note:'not netted off rent' },
    { label:'Strata, rates and insurance on the new property', value: p.newPropCosts, note:'' },
    { label:'Less facilities closed at settlement', value: -p.refiRepay, note:'' }
  ];
  const commitRaw   = commitLines.reduce((a,l) => a + l.value, 0);
  const commitments = Math.max(0, commitRaw);

  /* ── Step 5: assessment rate on the new loan ────────────────────── */
  const assessRate  = Math.max(p.prodRate + p.buffer, p.floorRate);
  const bufferedRate= p.prodRate + p.buffer;
  const i = assessRate/100/12;
  const nMonths = p.newType === 'io'
        ? Math.max(1, (p.termYears - p.newIo)) * 12
        : Math.max(1, p.termYears) * 12;

  /* ── Step 6: solve for the maximum loan ─────────────────────────── */
  const maxRepay  = netMonthly - living - commitments - p.umiReq;
  const lmiFactor = p.lmiCap ? 1 + p.lmiRate/100 : 1;
  const Lserv = Math.max(0, loanFromPayment(Math.max(0, maxRepay), i, nMonths) / lmiFactor);

  /* ── Step 7: the hard caps ──────────────────────────────────────── */
  const dtiIncome   = p.dtiBasis === 'assessable' ? grossAssessable : grossUnshaded;
  const existingDebt= Math.max(0, p.olBal + p.cardLimit + p.persBal + p.bnplLimit - p.refiBal);
  const Ldti = Math.max(0, p.dtiCap * dtiIncome - existingDebt);

  const lvr  = clamp(p.lvrMax, 0, 99.9)/100;
  const Llvr = lvr * Math.min(p.price, p.valuation);

  const stampDuty    = p.dutyMode === 'pct' ? p.price * p.dutyPct/100 : p.dutyAmt;
  const purchaseCosts= stampDuty + p.otherCosts;
  // Two ways of saying the same thing. An amount is the cash in the bank, so
  // the purchase costs come out of it first; a percentage is the down payment
  // itself, so the costs are paid on top of it.
  const availFunds   = p.depositMode === 'pct' ? p.price * p.depositPct/100
                                               : p.savings - purchaseCosts;
  const Ldep = Math.max(0, availFunds / (1 - lvr) * lvr);

  // With no price there is no property to lend against, so the loan to value
  // and deposit caps sit out and the answer is what income alone supports.
  const priced = p.price > 0;
  const caps = [
    { key:'serv', label:'Serviceability',  value:Lserv },
    { key:'dti',  label:'Debt to income',  value:Ldti  },
    { key:'lvr',  label:'Loan to value',   value:Llvr  },
    { key:'dep',  label:'Deposit',         value:Ldep  }
  ].filter(c => priced || (c.key !== 'lvr' && c.key !== 'dep'));
  const maxLoan = Math.min(...caps.map(c => c.value));
  const binding = caps.reduce((a,c) => c.value < a.value ? c : a, caps[0]);

  /* ── Step 8: NSR and UMI at the capacity figure ─────────────────── */
  const repayAtMax = amortPayment(maxLoan * lmiFactor, i, nMonths);
  const outgoings  = living + commitments + repayAtMax;
  const nsr = outgoings > 0 ? netMonthly / outgoings : Infinity;
  const umi = netMonthly - outgoings;

  const maxPrice = Math.max(0, maxLoan + availFunds);
  const dtiAtMax = dtiIncome > 0 ? (maxLoan + existingDebt) / dtiIncome : Infinity;

  return {
    streams, grossAssessable, grossUnshaded, divGrossUp, divGrossed,
    rentalNet, rentalProfit, rentalLoss, taxableIncome, adjustedIncome, helpIncome,
    grossTax, lito, netIncTax, medicare, surcharge, helpAmt, helpAsTax,
    helpAsCommitment, totalTax, mRate, negGear, netMonthly,
    hem, living, hemBinds,
    commitLines, commitRaw, commitments, helpCommMonthly, otherRepay, otherAssessRate, otherMonths, cardRepay,
    assessRate, bufferedRate, nMonths, i, lmiFactor,
    maxRepay, Lserv, Ldti, Llvr, Ldep, caps, maxLoan, binding, priced,
    existingDebt, dtiIncome, dtiAtMax, stampDuty, purchaseCosts, availFunds,
    repayAtMax, outgoings, nsr, umi, maxPrice,
    nsrPass: nsr >= p.nsrMin - 1e-9,
    umiPass: umi >= p.umiReq - 1e-6
  };
}

/* ═════════════════════ Progressive disclosure ═════════════════════

   Two independent dials sit above the form, and readInputs() is the single
   place where either of them can change a number:

   - The Simple / Detailed segmented control governs how much of a section the
     user tunes. Its hidden rows are still live: they hold the standard lender
     setting, which the Simple view discloses in a note underneath the field it
     applies to.
   - The checklists govern whether a thing exists at all. An unticked box zeroes
     its inputs outright, so a group the user has scrolled past never leaks a
     stale figure into the result.
   ══════════════════════════════════════════════════════════════════════════ */

const UI_DEFAULTS = { incWho:'employee', incMode:'simple', debtsMode:'simple',
                      loanMode:'simple', capsMode:'simple' };
const UI = { ...UI_DEFAULTS };

// Segmented control id → the UI key it writes.
const SEG_GROUPS = {
  incWhoGroup:'incWho', incModeGroup:'incMode', debtsModeGroup:'debtsMode',
  loanModeGroup:'loanMode', capsModeGroup:'capsMode'
};

// The detailed employment and business streams, by side of the Employee /
// Self-employed switch. Used both to gate them and to carry the headline
// figure across when the user flips between Simple and Detailed.
const DETAIL_STREAMS = {
  employee: ['incPayg','incOvertime','incBonus','incAllow','incCasual'],
  self:     ['incSeNpat','incSeAdd']
};

function segActive(){
  Object.entries(SEG_GROUPS).forEach(([groupId, key]) => {
    const g = $(groupId); if(!g) return;
    g.querySelectorAll('.seg-btn').forEach(b =>
      b.classList.toggle('active', b.dataset.val === UI[key]));
  });
}

// Rows whose visibility turns on the value of another control rather than on a
// mode or a checklist. Keyed by element id so they go through the same single
// pass, which is what stops one rule showing a row another rule just hid.
const EXTRA_RULES = {
  incSplitRow:      () => str('adults') === '2',
  olIoRow:          () => str('olType') === 'io',
  rentBoardRow:     () => str('occupancy') === 'investor',
  helpThresholdRow: () => str('helpMode') !== 'none',
  dutyPctWrap:      () => str('dutyMode') === 'pct',
  dutyAmtWrap:      () => str('dutyMode') !== 'pct',
  depAmtWrap:       () => str('depositMode') === 'amount',
  depPctWrap:       () => str('depositMode') !== 'amount'
};

// data-adv / data-simple gate on a section's mode, data-who on the Employee /
// Self-employed switch, and data-when on one or more checklist boxes. An
// element may carry several, and every one of them has to pass.
function isVisible(el){
  const d = el.dataset;
  if(d.adv    && UI[d.adv + 'Mode'] !== 'detailed') return false;
  if(d.simple && UI[d.simple + 'Mode'] !== 'simple') return false;
  if(d.who    && UI.incWho !== d.who) return false;
  if(d.when   && !d.when.split(/\s+/).every(id => { const c = $(id); return c && c.checked; })) return false;
  const extra = EXTRA_RULES[el.id];
  return extra ? extra() : true;
}

function applyVisibility(){
  const els = new Set(document.querySelectorAll('[data-adv],[data-simple],[data-who],[data-when]'));
  Object.keys(EXTRA_RULES).forEach(id => { const el = $(id); if(el) els.add(el); });
  els.forEach(el => { el.style.display = isVisible(el) ? '' : 'none'; });
  markFirstRows();
}

// A row separator belongs BETWEEN two visible rows, never under a card's own
// border (a .field-group's title has its own line, from shared.css). CSS cannot express "first row still
// showing" because a hidden row is display:none rather than absent, so the
// first visible row of each card is marked here, on the same pass that decided
// what is visible in the first place.
const RULED = ':scope > .field-row, :scope > .toggle-row, :scope > .slider-block';
function markFirstRows(){
  document.querySelectorAll('.mode-block, .ctrl-panel').forEach(block => {
    let first = true;
    block.querySelectorAll(RULED).forEach(row => {
      const shown = row.style.display !== 'none';
      row.classList.toggle('rule-off', shown && first);
      if(shown) first = false;
    });
  });
}

/* ═════════════════════ Reading the form ═════════════════════ */

const num = id => SharedFmt.parseFormatted($(id).value);
const bool = id => $(id).checked;
const str  = id => $(id).value;
// "1 year", "2 years": the count and its unit, singular at one.
const yrs = (n, unit = 'year') => `${n} ${unit}${n === 1 ? '' : 's'}`;

function readInputs(){
  const p = {
    payg:num('incPayg'),          shdPayg:num('shdPayg'),
    overtime:num('incOvertime'),  shdOvertime:num('shdOvertime'),
    bonus:num('incBonus'),        shdBonus:num('shdBonus'),
    allow:num('incAllow'),        shdAllow:num('shdAllow'),
    casual:num('incCasual'),      shdCasual:num('shdCasual'),
    seNpat:num('incSeNpat'),      seAdd:num('incSeAdd'),  shdSe:num('shdSe'),
    rent:num('incRent'),          shdRent:num('shdRent'),
    ipCash:num('ipCash'),         ipDep:num('ipDep'),     negGear:bool('negGear'),
    div:num('incDiv'),            shdDiv:num('shdDiv'),   frankPct:num('frankPct'),
    ftb:num('incFtb'),            shdFtb:num('shdFtb'),
    pension:num('incPension'),    shdPension:num('shdPension'), pensionTaxable:bool('pensionTaxable'),
    csIn:num('incCsIn'),          shdCsIn:num('shdCsIn'),

    city:str('city'),  adults:parseInt(str('adults'),10) || 1,  deps:num('deps'),
    incSplit:num('incSplit'),
    declaredExp:num('declaredExp'), privHealth:bool('privHealth'),
    helpMode:str('helpMode'), helpThreshold:num('helpThreshold'), taxYear:str('taxYear'),

    olBal:num('olBal'), olRate:num('olRate'), olTerm:num('olTerm'),
    olType:str('olType'), olIo:num('olIo'),
    cardLimit:num('cardLimit'), cardPct:num('cardPct'),
    persRepay:num('persRepay'), persBal:num('persBal'),
    bnplRepay:num('bnplRepay'), bnplLimit:num('bnplLimit'),
    csOut:num('csOut'), occupancy:str('occupancy'), rentBoard:num('rentBoard'),
    ipOut:num('ipOut'), newPropCosts:num('newPropCosts'),
    refiRepay:num('refiRepay'), refiBal:num('refiBal'),

    prodRate:num('prodRate'), buffer:num('buffer'), floorRate:num('floorRate'),
    termYears:num('termYears'), newType:bool('hasIo') ? 'io' : 'pi', newIo:num('newIo'),
    umiReq:num('umiReq'), nsrMin:num('nsrMin'),

    dtiCap:num('dtiCap'), dtiBasis:str('dtiBasis'),
    lvrMax:num('lvrMax'), price:num('price'), valuation:num('valuation'),
    lmiCap:bool('lmiCap'), lmiRate:num('lmiRate'),
    depositMode:str('depositMode'), savings:num('savings'), depositPct:num('depositPct'),
    dutyMode:str('dutyMode'), dutyPct:num('dutyPct'), dutyAmt:num('dutyAmt'),
    otherCosts:num('otherCosts')
  };

  /* ── Income: Simple takes one gross figure at 100%, which is how a lender
        treats base salary and two-year-average business profit alike. ── */
  if(UI.incMode === 'simple'){
    const v = num('incSimple');
    p.payg = UI.incWho === 'employee' ? v : 0;  p.shdPayg = 100;
    p.overtime = p.bonus = p.allow = p.casual = 0;
    p.seNpat = UI.incWho === 'self' ? v : 0;    p.seAdd = 0;  p.shdSe = 100;
  } else {
    if(UI.incWho !== 'employee') p.payg = p.overtime = p.bonus = p.allow = p.casual = 0;
    if(UI.incWho !== 'self')     p.seNpat = p.seAdd = 0;
  }

  /* ── Caps: Simple does not ask for the LVR ceiling or a valuation, because
        both follow from what it already knows. The ceiling is the level the
        LMI switch buys, 80% without it and 95% with it, and the property is
        worth what you are paying for it. ── */
  if(UI.capsMode === 'simple'){
    p.lvrMax    = p.lmiCap ? 95 : 80;
    p.valuation = p.price;
  }

  /* ── Interest only ends before the term does: at or past it there would be
        no principal and interest window left to test the repayment over. ── */
  p.olIo  = clamp(p.olIo, 0, Math.max(0, p.olTerm - 1));
  p.newIo = clamp(p.newIo, 0, Math.max(0, p.termYears - 1));

  /* ── Checklists: an unticked box means the thing does not exist. ── */
  if(!bool('hasInvest')){ p.rent = p.ipCash = p.ipDep = p.div = p.ipOut = 0; }
  if(!bool('hasGov')){ p.ftb = p.pension = p.csIn = 0; }
  if(!bool('hasHomeLoan')){ p.olBal = 0; }
  if(!bool('hasCard')){ p.cardLimit = 0; }
  if(!bool('hasPersonal')){ p.persRepay = p.persBal = 0; }
  if(!bool('hasBnpl')){ p.bnplRepay = p.bnplLimit = 0; }
  if(!bool('hasSupport')){ p.csOut = 0; }
  if(!bool('hasRefi')){ p.refiRepay = p.refiBal = 0; }

  return p;
}

/* ═════════════════════ Income sweep for the chart ═════════════════════ */

// Salary, business and investment income scale together. Government payments
// are needs tested rather than earned, so they hold still.
const SCALABLE = ['payg','overtime','bonus','allow','casual','seNpat','seAdd','rent','div'];
const SWEEP_POINTS = 25;                       // index 12 is the user's own scenario
const USER_INDEX   = (SWEEP_POINTS - 1) / 2;

function buildSweep(p){
  const base = SCALABLE.reduce((a,k) => a + p[k], 0);
  const rows = [];
  const tiny = base < 1000;
  for(let j=0; j<SWEEP_POINTS; j++){
    const q = { ...p };
    if(tiny){
      // Nothing to scale, so sweep a notional salary instead.
      q.payg = 300000 * j/(SWEEP_POINTS-1);
    } else {
      const k = 0.4 + 1.2 * j/(SWEEP_POINTS-1);
      SCALABLE.forEach(key => { q[key] = p[key] * k; });
    }
    const r = compute(q);
    rows.push({ x:r.grossUnshaded, serv:r.Lserv, dti:r.Ldti,
                lvr:r.priced ? r.Llvr : null, dep:r.priced ? r.Ldep : null, cap:r.maxLoan });
  }
  return { rows, tiny };
}

/* ═════════════════════ Rendering ═════════════════════ */

let chart = null;
let last = null;
let persist = null;
let report = null;      // Download Report (../report/button.js)

// Labels and tooltips that follow the Employee / Self-employed switch, so the
// one Simple field reads correctly on either side of it.
const SIMPLE_INC = {
  employee: {
    label: 'Total employment income',
    tip: 'Gross pay for the year, before tax and <strong>excluding</strong> employer super. Counted in full, as a lender treats base salary.'
  },
  self: {
    label: 'Business income you draw on',
    tip: 'Two year average net profit, before personal tax. Counted in full, as a lender treats an established trading history. Add-backs, which are not taxed, are in Detailed.'
  }
};

// The deposit field asks for two different things, so its tip follows the unit.
const DEPOSIT_TIPS = {
  amount: 'Savings, a family gift and any grant. Stamp duty and the purchase costs come out of it first.',
  pct:    'Savings, a family gift and any grant. As a share of the price it is the down payment, with purchase costs on top.'
};

function syncUI(){
  $('incSplitValue').textContent = fmt.pct(num('incSplit'), 0);
  $('cardPctValue').textContent = fmt.pct(num('cardPct'));
  $('bufferValue').textContent  = fmt.pct(num('buffer'));
  $('floorValue').textContent   = fmt.pct(num('floorRate'));
  $('nsrValue').textContent     = num('nsrMin').toFixed(2)+'×';
  $('dtiValue').textContent     = num('dtiCap').toFixed(2)+'×';
  $('lvrValue').textContent     = fmt.pct(num('lvrMax'),0);

  segActive();
  applyVisibility();

  const si = SIMPLE_INC[UI.incWho];
  $('incSimpleLabel').textContent = si.label;
  $('incSimpleTip').setAttribute('data-tip', si.tip);

  // The deposit field changes what it is asking for with its unit.
  const depPct = str('depositMode') === 'pct';
  $('depositLabel').textContent = depPct ? 'Deposit, share of the price' : 'Deposit funds';
  $('depositTip').setAttribute('data-tip', depPct ? DEPOSIT_TIPS.pct : DEPOSIT_TIPS.amount);

  // What each Simple view is quietly assuming on the user's behalf.
  // The same window the engine tests: interest only ends at least a year
  // before the term does (readInputs).
  const olTerm = num('olTerm');
  const olYears = Math.max(1, str('olType')==='io' ? olTerm - clamp(num('olIo'), 0, Math.max(0, olTerm - 1)) : olTerm);
  $('olSimpleNote').textContent = `Reassessed as principal and interest over ${yrs(olYears)}, `
    + `at the higher of this plus the buffer and the lender floor.`;
  $('cardSimpleNote').textContent = `Assessed at ${fmt.pct(num('cardPct'))} of the limit a month, `
    + `whatever the balance.`;
  $('loanSimpleNote').textContent = `Tested at the higher of ${fmt.pct(num('prodRate') + num('buffer'))} `
    + `(product rate plus the ${fmt.pct(num('buffer'))} APRA buffer) and the ${fmt.pct(num('floorRate'))} lender floor, `
    + `keeping ${fmt.money0(num('umiReq'))}/mo left over (UMI) and income cover (NSR) of at least ${num('nsrMin').toFixed(2)}.`;
  $('lvrSimpleNote').textContent = bool('lmiCap')
    ? `Ceiling lifted to 95% LVR, with the ${fmt.pct(num('lmiRate'))} premium capitalised onto the loan.`
    : 'Ceiling held at 80% LVR, the level that avoids LMI.';
}

function renderKpis(r, p){
  $('kpiBind').textContent = r.binding.label;
  $('kpiBind').className = 'value small';
  const second = r.caps.filter(c=>c.key!==r.binding.key).reduce((a,c)=> c.value < a.value ? c : a, { value:Infinity });
  // A tie, at $0 most often, has no next limit above it to name.
  $('kpiBindSub').textContent = second.value - r.maxLoan < 0.5
    ? `${second.label.toLowerCase()} gives the same ${fmt.money0(second.value)}`
    : `next limit is ${fmt.money0(second.value)}, ${fmt.money0(second.value - r.maxLoan)} above`;

  $('kpiPrice').textContent = fmt.money0(r.maxPrice);
  $('kpiPriceSub').textContent = p.depositMode === 'pct'
    ? `loan plus a ${fmt.money0(r.availFunds)} deposit, ${fmt.money0(r.purchaseCosts)} of costs on top`
    : `loan plus ${fmt.money0(r.availFunds)} deposit after ${fmt.money0(r.purchaseCosts)} of costs`;

  $('kpiRepay').textContent = fmt.money0(r.repayAtMax)+'/mo';
  // Over the same window as the test, so with interest only both figures are
  // the principal and interest repayment once the interest only years end.
  const actualRepay = amortPayment(r.maxLoan*r.lmiFactor, p.prodRate/100/12, r.nMonths);
  $('kpiRepaySub').textContent = `at ${fmt.pct(r.assessRate)} over ${yrs(Math.round(r.nMonths/12))}; ${fmt.money0(actualRepay)}/mo at the ${fmt.pct(p.prodRate)} product rate`;

  $('kpiNsr').textContent = fmt.ratio(r.nsr);
  $('kpiNsr').className = 'value ' + (r.nsrPass ? 'pos' : 'neg');
  $('kpiNsrSub').textContent = (r.nsrPass ? 'passes' : 'fails') + ` the ${p.nsrMin.toFixed(2)} minimum`;

  $('kpiUmi').textContent = fmt.money0(r.umi)+'/mo';
  $('kpiUmi').className = 'value ' + (r.umiPass ? 'pos' : 'neg');
  $('kpiUmiSub').textContent = (r.umiPass ? 'passes' : 'fails') + ` the ${fmt.money0(p.umiReq)} minimum surplus`;
}

/* The answer in one sentence: what a lender would lend, and whether that buys
   the home the reader priced. A pass or a miss against their own price, so
   the tone says which. The cards say which cap binds, the price it buys and
   how tight it is, so the sentence repeats none of them. */
function renderVerdict(r, p){
  const loan = fmt.money0(r.maxLoan), price = fmt.money0(p.price);
  let tone, title;
  if(r.maxLoan < 1){
    tone = 'bad';
    title = 'On these figures a lender would not lend anything.';
  } else if(p.price > 0 && r.maxPrice + 0.5 >= p.price){
    tone = 'good';
    title = `A lender would likely lend you up to <span class="v-num">${loan}</span>, enough for the ${price} home you entered.`;
  } else if(p.price > 0){
    tone = 'warn';
    title = `A lender would likely lend you up to <span class="v-num">${loan}</span>, <span class="v-num">${fmt.money0(p.price - r.maxPrice)}</span> short of the ${price} home you entered.`;
  } else {
    tone = '';
    title = `A lender would likely lend you up to <span class="v-num">${loan}</span>.`;
  }
  const body = r.maxRepay <= 0 ? 'Income left after tax, living costs and debts does not cover any repayment at the assessment rate.' : '';
  SharedVerdict.set('verdict', { tone, title, body });
}

function table(head, rows){
  return '<table><thead><tr>' + head.map(h=>`<th>${h}</th>`).join('') + '</tr></thead><tbody>'
       + rows.map(r => `<tr class="${r.cls||''}">` + r.cells.map((c,idx) =>
           `<td class="${(r.cellCls&&r.cellCls[idx])||''}">${c}</td>`).join('') + '</tr>').join('')
       + '</tbody></table>';
}

function renderCaps(r){
  const rows = r.caps.map(c => ({
    cls: c.key===r.binding.key ? 'bind' : '',
    cells: [
      c.label,
      fmt.money0(c.value),
      c.key===r.binding.key ? '—' : '+'+fmt.money0(c.value - r.maxLoan),
      c.key===r.binding.key
        ? '<span class="badge badge-info">Binding</span>'
        : '<span class="badge badge-muted">Room left</span>'
    ],
    cellCls: ['','','','']
  }));
  rows.push({ cls:'total', cells:['Borrowing capacity', fmt.money0(r.maxLoan), '', ''], cellCls:['','','',''] });
  $('capsTableWrap').innerHTML = table(['Constraint','Limit','Headroom','Status'], rows);
}

function renderBuild(r, p){
  const M = v => fmt.money0(v);
  const A = v => fmt.money0(v*12);
  const rows = [];
  // A line that rounds to $0 takes no gain or loss colour: a red $0 reads as a cost.
  const push = (label, monthly, note, cls, cellCls) =>
    rows.push({ cls:cls||'', cells:[label, M(monthly), A(monthly), note||''],
                cellCls: Math.round(monthly*12) === 0 ? ['','','','note'] : (cellCls || ['','','','note']) });

  push('Gross assessable income', r.grossAssessable/12, `${M(r.grossUnshaded/12)}/mo entered, shaded to ${fmt.pct(r.grossUnshaded? r.grossAssessable/r.grossUnshaded*100 : 0,1)}`);
  push('Income tax after LITO', -r.netIncTax/12, `on ${M(r.taxableIncome/12)}/mo taxable, LITO ${M(r.lito/12)}/mo`, '', ['','neg','neg','note']);
  push('Medicare levy', -r.medicare/12, '', '', ['','neg','neg','note']);
  if(r.surcharge > 0) push('Medicare levy surcharge', -r.surcharge/12, 'no private hospital cover', '', ['','neg','neg','note']);
  if(r.helpAsTax > 0) push('HELP repayment', -r.helpAsTax/12, `on ${M(r.helpIncome/12)}/mo repayment income`, '', ['','neg','neg','note']);
  push('Total tax', -r.totalTax/12, r.divGrossUp > 0 && r.totalTax > 0
        ? `includes ${M(r.divGrossUp/12)}/mo of franking credits already counted in income`
        : '', 'total', ['','neg','neg','note']);
  if(r.negGear > 0) push('Negative gearing add-back', r.negGear/12, `${fmt.pct(r.mRate*100,1)} on a ${M(r.rentalLoss/12)}/mo rental loss`, '', ['','pos','pos','note']);
  push('Net income available', r.netMonthly, '', 'total');
  push('Living expenses', -r.living, r.hemBinds
        ? `HEM ${M(r.hem)}/mo overrides the ${M(p.declaredExp)}/mo declared`
        : `declared ${M(p.declaredExp)}/mo exceeds HEM ${M(r.hem)}/mo`, '', ['','neg','neg','note']);
  push('Existing commitments', -r.commitments, '', '', ['','neg','neg','note']);
  push('Minimum left each month (UMI)', -p.umiReq, '', '', ['','neg','neg','note']);
  push('Maximum new repayment', r.maxRepay, r.maxRepay < 0 ? 'a shortfall, so nothing is left for a repayment' : '', 'total', r.maxRepay<0 ? ['','neg','neg','note'] : ['','','','note']);
  rows.push({ cls:'', cells:['Assessment rate', fmt.pct(r.assessRate), '',
        `higher of ${fmt.pct(r.bufferedRate)} buffered and the ${fmt.pct(p.floorRate)} floor`], cellCls:['','','','note'] });
  rows.push({ cls:'', cells:['Amortisation window', yrs(Math.round(r.nMonths/12), 'yr'), r.nMonths+' mo',
        p.newType==='io' ? `${p.termYears} yr term less ${yrs(p.newIo, 'yr')} interest only` : 'full term, principal and interest'], cellCls:['','','','note'] });
  if(r.lmiFactor > 1) rows.push({ cls:'', cells:['LMI capitalised', fmt.pct((r.lmiFactor-1)*100), '',
        'serviced on top of the base loan'], cellCls:['','','','note'] });
  rows.push({ cls:'total', cells:['Loan this supports', fmt.money0(r.Lserv), '',
        'maximum repayment inverted through the annuity formula'], cellCls:['','','','note'] });
  $('buildTableWrap').innerHTML = table(['Item','$ a month','$ a year','Note'], rows);
}

function renderIncome(r){
  const rows = r.streams.filter(s => s.amount !== 0).map(s => ({
    cells:[s.label, fmt.money0(s.amount), fmt.pct(s.shade,0), fmt.money0(s.assessable)], cellCls:['','','','']
  }));
  if(!rows.length) rows.push({ cells:['No income entered','$0','—','$0'], cellCls:['','','',''] });
  rows.push({ cls:'total', cells:['Total', fmt.money0(r.grossUnshaded),
        fmt.pct(r.grossUnshaded ? r.grossAssessable/r.grossUnshaded*100 : 0, 1), fmt.money0(r.grossAssessable)], cellCls:['','','',''] });
  $('incomeTableWrap').innerHTML = table(['Stream','Entered, $ a year','Shading','Assessable, $ a year'], rows);
}

function renderCommitments(r){
  const rows = r.commitLines.filter(l => l.value !== 0).map(l => ({
    cells:[l.label, fmt.money0(l.value), l.note], cellCls:['', l.value<0?'pos':'', 'note']
  }));
  if(!rows.length) rows.push({ cells:['No commitments entered','$0',''], cellCls:['','','note'] });
  rows.push({ cls:'total', cells:['Total monthly commitments', fmt.money0(r.commitments),
        r.commitRaw < 0 ? 'floored at zero, the closures exceed every other commitment' : ''], cellCls:['','','note'] });
  $('commTableWrap').innerHTML = table(['Item','$ a month','Note'], rows);
}

// The HEM benchmark is not a warning, it is the number the assessment actually
// uses, so it is stated where it is entered rather than in the banner.
function renderHemNote(r, p){
  $('hemNote').textContent = r.hemBinds
    ? `HEM of ${fmt.money0(r.hem)}/mo in ${p.city} will be used instead, because it is the higher figure.`
    : `Used as declared, because it is above the ${fmt.money0(r.hem)}/mo HEM for ${p.city}.`;
}

// The deposit means a different quantity in each mode, so the note states the
// whole arithmetic rather than restating the field above it.
function renderDepositNote(r, p){
  const costs = fmt.money0(r.purchaseCosts);
  $('depositNote').textContent = p.depositMode === 'pct'
    ? `${fmt.pct(p.depositPct,1)} of ${fmt.money0(p.price)} is ${fmt.money0(r.availFunds)}, `
      + `with ${costs} of stamp duty and costs on top, so you need `
      + `${fmt.money0(r.availFunds + r.purchaseCosts)} in the bank.`
    : `${fmt.money0(p.savings)} less ${costs} of stamp duty and costs leaves `
      + `${fmt.money0(r.availFunds)} as the deposit, `
      + `${fmt.pct(p.price ? r.availFunds/p.price*100 : 0, 1)} of the ${fmt.money0(p.price)} price.`;
}

function renderWarnings(r, p){
  const msgs = [];
  if(r.maxRepay <= 0)
    msgs.push('Surplus income does not cover any repayment at the assessment rate, so serviceability caps the loan at zero.');
  if(r.commitRaw < 0)
    msgs.push('The facilities closing at settlement are worth more than every other commitment, so commitments were floored at zero.');
  if(p.lvrMax > 80 && !p.lmiCap)
    msgs.push('Above 80% LVR, Lenders Mortgage Insurance is normally payable. Switch it on to feed the premium back into serviceability.');
  if(r.maxLoan >= 1 && r.dtiAtMax > 6 && r.binding.key !== 'dti')
    msgs.push(`At this loan the debt-to-income ratio reaches ${fmt.ratio(r.dtiAtMax)}, which is reportable to APRA as a high-DTI loan.`);
  if(!r.nsrPass)
    msgs.push(`The Net Service Ratio of ${fmt.ratio(r.nsr)} is below the ${p.nsrMin.toFixed(2)} minimum.`);
  const el = $('warnBanner');
  // One point reads as a sentence; several read as a list.
  el.innerHTML = msgs.length === 1
    ? `<p>${msgs[0]}</p>`
    : `<ul>${msgs.map(m => `<li>${m}</li>`).join('')}</ul>`;
  el.classList.toggle('visible', msgs.length > 0);
}

/* ───────────────────────── Chart ───────────────────────── */

// Distinct hue AND distinct dash for every cap, so the chart never relies on
// colour alone to tell the four constraints apart.
const SERIES = [
  { key:'cap',  label:'Borrowing capacity', varName:'--accent-strong', width:3.4, dash:[]     },
  { key:'serv', label:'Serviceability',     varName:'--line-c',        width:1.9, dash:[7,4]  },
  { key:'dti',  label:'Debt to income',     varName:'--gold',          width:1.9, dash:[2,3]  },
  { key:'lvr',  label:'Loan to value',      varName:'--line-d',        width:1.9, dash:[11,4] },
  { key:'dep',  label:'Deposit',            varName:'--muted',         width:1.9, dash:[1,4]  }
];

function renderLegend(datasets){
  const el = $('chartLegend');
  el.innerHTML = '';
  datasets.forEach((ds, idx) => {
    const item = document.createElement('div');
    item.className = 'legend-item';
    // The swatch is read off the dataset itself, so each cap's own dash
    // pattern — and the shading under the capacity line — appear in the key
    // exactly as the chart draws them.
    SharedLegend.attach(item, SharedLegend.specOf(ds), ds.label);
    item.addEventListener('click', () => {
      const hidden = !item.classList.contains('hidden');
      item.classList.toggle('hidden', hidden);
      chart.setDatasetVisibility(idx, !hidden);
      chart.update();
    });
    el.appendChild(item);
  });
}

/* The five lines of the chart, in the colours the page wears now. The downloaded
   report draws them again with these (report.js). */
function capDatasets(sweep, userIdx){
  // A cap far above the answer, such as the deposit cap of a buyer whose LMI
  // lets a small deposit go a long way, would set the y axis on its own and
  // squash the lines that decide the answer into the floor. It still draws and
  // reads in the hover, it just runs off the top instead of setting the scale.
  const capTop = Math.max(0, ...sweep.rows.map(r => r.cap));
  const offScale = key => key !== 'cap' && capTop > 0 &&
    Math.min(...sweep.rows.map(r => r[key] == null ? Infinity : r[key])) > 1.5 * capTop;

  const datasets = SERIES.map(s => {
    const colour = cssVar(s.varName);
    const isCap = s.key === 'cap';
    return {
      noAutoFit: offScale(s.key),
      label: s.label,
      data: sweep.rows.map(r => ({ x:r.x, y:r[s.key] })),
      borderColor: colour,
      backgroundColor: isCap ? colour+'22' : colour,
      borderWidth: s.width,
      borderDash: s.dash,
      fill: isCap ? 'origin' : false,
      tension: 0.12,
      order: isCap ? 0 : 1,
      pointRadius: ctx => (isCap && ctx.dataIndex === userIdx) ? 7 : 0,
      pointHoverRadius: ctx => (isCap && ctx.dataIndex === userIdx) ? 9 : 4,
      // The marker on the user's own income sits on the line it belongs to, so
      // it takes that line's colour rather than a shared accent.
      pointBackgroundColor: colour,
      pointBorderColor: cssVar('--panel'),
      pointBorderWidth: 2
    };
  });
  return datasets;
}

function updateChart(sweep, userIdx){
  if(typeof Chart === 'undefined'){
    $('hoverBox').textContent = 'The chart library could not be loaded, so the chart is unavailable. Every number on this page is still correct.';
    return;
  }
  const grid = cssVar('--chart-grid'), muted = cssVar('--chart-text'), text = cssVar('--text');

  // The sweep is the whole story: the axis starts and ends on it rather than
  // rounding outwards into income the page never evaluated.
  const xs = sweep.rows.map(r => r.x);
  const xMin = Math.min(...xs), xMax = Math.max(...xs);
  const bounded = isFinite(xMin) && isFinite(xMax) && xMax > xMin;

  const datasets = capDatasets(sweep, userIdx);

  const options = {
    responsive: true,
    maintainAspectRatio: false,
    animation: { duration: 250 },
    interaction: { mode:'index', intersect:false },
    plugins: {
      legend: { display:false },
      // The hover card is keyed like the legend: each row carries its cap's
      // own dashed line, which a coloured square could only ever approximate
      // — five caps drawn in five dash patterns read as five squares.
      tooltip: SharedChartTip.options({
        backgroundColor: cssVar('--panel'), titleColor: text, bodyColor: muted,
        borderColor: grid, borderWidth: 1, padding: 10,
        callbacks: {
          title: items => items.length ? 'Gross income '+fmt.money0(items[0].parsed.x) : '',
          label: ctx => `  ${ctx.dataset.label}: ${fmt.currency(ctx.parsed.y, true)}`,
          afterBody(items){
            if(!items.length) return;
            const you = items[0].dataIndex === userIdx ? '  (your scenario)' : '';
            $('hoverBox').textContent = `Gross income ${fmt.money0(items[0].parsed.x)}${you}  |  `
              + items.map(it => `${it.dataset.label}: ${fmt.currency(it.parsed.y, true)}`).join('  |  ');
          }
        }
      }),
      // Panning and zooming stay inside the swept range. Beyond it there is
      // nothing computed to look at, only empty axis. The shared block also
      // floors the pinch, so the chart cannot be zoomed down to two points and
      // a lot of grid.
      zoom: SharedZoom.options(bounded
        ? { min:xMin, max:xMax, points:sweep.rows.length }
        : {}),
      /* The y axis follows the x window: zoom into the bottom of the income
         range and the caps there fill the pane, instead of hugging the axis
         under a scale built for the top of it. Every cap is read against zero
         and none can go negative, so the refitted axis keeps its floor there
         whatever slice is on screen (SharedZoom, shared.js). */
      sharedYFit: { auto:{ axes:['y'], includeZero:true } }
    },
    scales: {
      x: {
        type:'linear',
        ...(bounded ? { min:xMin, max:xMax } : {}),
        title:{ display:true, text:'Gross income before tax ($ a year)', color:muted, font:{size:11} },
        // Round ticks only: the sweep's own ends (0.4× and 1.6× income) are odd
        // figures that would crowd the round ones beside them.
        ticks:{ color:muted, maxTicksLimit:9, font:{size:11}, includeBounds:false, callback:v => fmt.currency(v, true) },
        grid:{ color:grid }
      },
      y: {
        title:{ display:true, text:'Borrowing capacity ($)', color:muted, font:{size:11} },
        // The floor is the fitter's (see sharedYFit above), which holds it at
        // zero on every window rather than only on the opening one.
        min: 0,
        ticks:{ color:muted, font:{size:11}, callback:v => fmt.currency(v, true) },
        grid:{ color:grid }
      }
    }
  };

  if(chart) chart.destroy();
  chart = new Chart($('chartCanvas'), {
    type:'line', data:{ datasets }, options,
    plugins: [SharedZoom.plugin]
  });
  renderLegend(datasets);
}

/* ───────────────────────── Main render ───────────────────────── */

function render(){
  syncUI();
  syncUnitSwitches();
  const p = readInputs();
  const r = compute(p);
  const sweep = buildSweep(p);
  last = { p, r, sweep };

  renderVerdict(r, p);
  renderKpis(r, p);
  renderCaps(r);
  renderBuild(r, p);
  renderIncome(r);
  renderCommitments(r);
  renderHemNote(r, p);
  renderDepositNote(r, p);
  renderWarnings(r, p);
  renderAssumptions(r, p);
  updateChart(sweep, sweep.tiny ? -1 : USER_INDEX);
  if(report) report.sync();
}

/* ── What this assumes ──
   Built from this application: every line names the figure it rests on, and
   a debt, income stream or option left unused says nothing. */
function renderAssumptions(r, p){
  const el = $('assumptions'); if(!el) return;
  const pc = v => (+(Number(v)||0).toFixed(2)) + '%';
  // Interest rates read as they do everywhere else on the page, to 2 places.
  const rt = v => fmt.pct(v);
  const m = fmt.money0;
  const items = [];

  const ioYrs = p.newType === 'io' ? Math.min(p.newIo, p.termYears) : 0;
  items.push(`<strong>The new loan is tested at ${rt(r.assessRate)},</strong> ` +
    (p.prodRate + p.buffer >= p.floorRate
      ? `your ${rt(p.prodRate)} rate plus the ${rt(p.buffer)} buffer`
      : `the ${rt(p.floorRate)} lender floor, above your ${rt(p.prodRate)} rate plus the ${rt(p.buffer)} buffer`) +
    `, as principal and interest over ${yrs(Math.round(r.nMonths/12))}${ioYrs ? ' after ' + yrs(ioYrs) + ' interest only' : ''}` +
    (p.umiReq > 0 ? `, with ${m(p.umiReq)} a month left over (UMI)` : '') +
    '.');

  // Decided by the figures, not the view: Simple still shades rent and
  // dividends at the lender's standard rate even though it hides the setting.
  const shaded = r.streams.filter(s => s.amount > 0 && s.shade < 100);
  if(!shaded.length){
    items.push(`<strong>Your ${m(r.grossUnshaded)} a year of income counts in full.</strong>`);
  } else {
    const list = shaded.map(s => s.short + ' at ' + pc(s.shade));
    const joined = list.length > 1 ? list.slice(0, -1).join(', ') + ' and ' + list[list.length - 1] : list[0];
    items.push(`<strong>Income counts at the share ${UI.incMode === 'simple' ? 'a lender sets' : 'you set'}:</strong> ` +
      joined + `, so ${m(r.grossAssessable)} of ${m(r.grossUnshaded)} is assessed.`);
  }
  if(r.negGear > 0)
    items.push(`<strong>The ${m(r.rentalLoss)} rental loss is negatively geared</strong> at the higher earner's ${pc(r.mRate * 100)} marginal rate.`);

  const extras = [];
  if(r.surcharge > 0) extras.push(`the ${m(r.surcharge)} Medicare levy surcharge for having no private hospital cover`);
  if(r.helpAsTax > 0) extras.push(`${m(r.helpAsTax)} of study loan repayments`);
  items.push(`<strong>Tax is the ${p.taxYear} resident scale</strong> with LITO and the Medicare levy` +
    (extras.length ? ', plus ' + extras.join(' and ') : '') +
    (p.adults >= 2
      ? (p.incSplit > 0 ? `. Two applicants are taxed as two people on a ${pc(100 - clamp(p.incSplit, 0, 50))} / ${pc(clamp(p.incSplit, 0, 50))} split.` : '. All the income is taxed in applicant 1\'s name.')
      : '.'));
  if(r.helpAsCommitment > 0) items.push(`<strong>Study loan repayments of ${m(r.helpCommMonthly)} a month count as a commitment,</strong> not as tax.`);

  const where = p.city === 'Regional' ? 'a regional area' : p.city;
  const house = (p.adults >= 2 ? 'a couple' : 'a single') + (p.deps ? ' with ' + p.deps + (p.deps === 1 ? ' dependant' : ' dependants') : '');
  items.push(r.hemBinds
    ? `<strong>Living costs are ${m(r.living)} a month,</strong> the HEM benchmark for ${house} in ${where}` + (p.declaredExp > 0 ? `, above the ${m(p.declaredExp)} you declared.` : '.')
    : `<strong>Living costs are the ${m(r.living)} a month you declared,</strong> above the ${m(r.hem)} HEM benchmark for ${house} in ${where}.`);

  if(p.olBal > 0)
    items.push(`<strong>Your ${m(p.olBal)} of other loans is reassessed at ${rt(r.otherAssessRate)}</strong> over the ${yrs(Math.round(r.otherMonths/12))} left, ${m(r.otherRepay)} a month.`);
  if(p.cardLimit > 0)
    items.push(`<strong>Cards and lines of credit count at ${pc(p.cardPct)} of the ${m(p.cardLimit)} limit,</strong> not the balance.`);

  const lvrBase = p.valuation < p.price ? 'the ' + m(p.valuation) + ' valuation' : 'the price';
  const dtiText = `Debt is held to ${fmt.num(p.dtiCap, p.dtiCap % 1 ? 1 : 0)}× ${p.dtiBasis === 'assessable' ? 'assessable' : 'gross'} income`;
  items.push(r.priced
    ? `<strong>Capacity is the lowest of four caps, here ${r.binding.label.toLowerCase()}.</strong> ` +
      `${dtiText} and the loan to ${pc(p.lvrMax)} of ${lvrBase}` +
      (p.lmiCap ? `, with LMI of ${pc(p.lmiRate)} added to the loan.` : '.')
    : `<strong>Capacity is the lower of serviceability and debt to income, here ${r.binding.label.toLowerCase()}.</strong> ` +
      `${dtiText}. The loan to value and deposit caps need a price, and none is entered.`);

  if(p.price > 0){
    items.push(p.dutyMode === 'pct'
      ? `<strong>Stamp duty is ${pc(p.dutyPct)} of the price, ${m(r.stampDuty)},</strong> with no state concession or first home grant worked out.`
      : `<strong>No state concession or first home grant is worked out</strong> on the ${m(r.stampDuty)} of stamp duty you entered.`);
    items.push(p.depositMode === 'pct'
      ? `<strong>Your ${pc(p.depositPct)} deposit is paid on top of</strong> ${m(r.purchaseCosts)} of stamp duty and costs.`
      : `<strong>Your ${m(p.savings)} of savings pays ${m(r.purchaseCosts)} of stamp duty and costs first,</strong> leaving ${m(Math.max(0, r.availFunds))} as the deposit.`);
  }

  el.innerHTML = items.map(t => '<li>' + t + '</li>').join('');
}

/* ───────────────────────── Exports ───────────────────────── */

function downloadBlob(content, filename, type){
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function exportCsv(){
  if(!last) return;
  const { r, p, sweep } = last;
  const q = v => `"${String(v).replace(/"/g,'""')}"`;
  const lines = [];
  lines.push(['Borrowing Capacity, tool.adjiebrotots.com/borrowingcapacity'].map(q).join(','));
  lines.push('');
  lines.push(['Result','Value'].map(q).join(','));
  [['Borrowing capacity', Math.round(r.maxLoan)], ['Binding constraint', r.binding.label],
   ['Maximum purchase price', Math.round(r.maxPrice)], ['Assessment rate %', r.assessRate.toFixed(2)],
   ['Assessed repayment per month', Math.round(r.repayAtMax)],
   ['Gross income entered', Math.round(r.grossUnshaded)],
   ['Gross assessable income', Math.round(r.grossAssessable)],
   ['Total tax', Math.round(r.totalTax)],
   ['Net income per month', Math.round(r.netMonthly)],
   ['Living expenses per month', Math.round(r.living)],
   ['HEM benchmark per month', Math.round(r.hem)],
   ['Commitments per month', Math.round(r.commitments)],
   ['Maximum new repayment per month', Math.round(r.maxRepay)],
   ['NSR', isFinite(r.nsr) ? r.nsr.toFixed(3) : 'n/a'],
   ['UMI per month', Math.round(r.umi)],
   ['Serviceability cap', Math.round(r.Lserv)], ['DTI cap', Math.round(r.Ldti)],
   ['LVR cap', r.priced ? Math.round(r.Llvr) : ''], ['Deposit cap', r.priced ? Math.round(r.Ldep) : '']
  ].forEach(row => lines.push(row.map(q).join(',')));
  lines.push('');
  lines.push(['Gross income','Serviceability','DTI cap','LVR cap','Deposit cap','Borrowing capacity'].map(q).join(','));
  const rnd = v => v == null ? '' : Math.round(v);
  sweep.rows.forEach(row => lines.push([Math.round(row.x), Math.round(row.serv), Math.round(row.dti),
        rnd(row.lvr), rnd(row.dep), Math.round(row.cap)].map(q).join(',')));
  downloadBlob(lines.join('\n'), 'borrowing-capacity.csv', 'text/csv;charset=utf-8;');
}

// Composite the chart onto a titled canvas so the PNG stands alone. Five caps
// told apart by their dash patterns are unreadable without a key, so the
// export carries the page's own legend, drawn with the same marks.
/* Exports are drawn from the chart at its desktop size, whatever the screen
   (SharedExport in shared.js), so a phone exports the same picture a laptop does. */
function chartPng(){
  var args = arguments;
  return SharedExport.atDesktopSize('chartCanvas', function(){ return chartPngAtSize.apply(null, args); });
}
function chartPngAtSize(){
  const src = $('chartCanvas');
  const pad = 28, headH = 74, footH = 34;
  const items = SharedLegend.itemsOf('chartLegend');
  const K = 1.4;                                   // 15px label ↔ a 15px-scale mark
  const markW = SharedLegend.W * K, gap = 10, itemGap = 26;
  const legendH = items.length ? 34 : 0;
  // Laid out in CSS px and painted at a fixed 3x, so the picture is the same
  // whatever the screen's pixel density.
  const dpr = window.devicePixelRatio || 1, OUT = 3;
  const plotW = Math.round(src.width / dpr), plotH = Math.round(src.height / dpr);
  const outW = plotW + pad*2, outH = plotH + headH + legendH + footH + pad;
  const out = document.createElement('canvas');
  out.width = outW * OUT;
  out.height = outH * OUT;
  const ctx = out.getContext('2d');
  ctx.scale(OUT, OUT);
  ctx.fillStyle = cssVar('--panel') || '#fff';
  ctx.fillRect(0,0,outW,outH);
  ctx.fillStyle = cssVar('--text');
  ctx.font = '700 26px "DM Sans", sans-serif';
  ctx.fillText('Borrowing capacity across the income range', pad, pad+22);
  ctx.fillStyle = cssVar('--muted');
  ctx.font = '400 15px "DM Sans", sans-serif';
  if(last) ctx.fillText(`Capacity ${fmt.money0(last.r.maxLoan)} · binding constraint: ${last.r.binding.label} · assessed at ${fmt.pct(last.r.assessRate)}`, pad, pad+48);
  ctx.drawImage(src, pad, headH, plotW, plotH);
  if(items.length){
    ctx.font = '500 15px "DM Sans", sans-serif';
    ctx.textBaseline = 'middle';
    const widths = items.map(it => markW + gap + ctx.measureText(it.label).width);
    const totalW = widths.reduce((a,b)=>a+b, 0) + itemGap * (items.length - 1);
    let x = Math.max(pad, (outW - totalW) / 2);
    const cy = headH + plotH + legendH/2;
    items.forEach((it, i) => {
      SharedLegend.paint(ctx, it.swatch || {color:it.color}, x, cy, K);
      x += markW + gap;
      ctx.fillStyle = cssVar('--text');
      ctx.fillText(it.label, x, cy);
      x += widths[i] - markW - gap + itemGap;
    });
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = cssVar('--muted');
  }
  ctx.font = '400 13px "DM Sans", sans-serif';
  ctx.fillText('Made using tool.adjiebrotots.com/borrowingcapacity', pad, outH - 14);
  return out;
}

/* The SVG export lays out exactly as the PNG does — same title, same subtitle,
   same key, same watermark — so the two downloads are the same picture in two
   formats. The plot itself is the canvas Chart.js drew, embedded as an image;
   everything around it is vector, which is what makes the text on an SVG stay
   crisp at any size. */
/* Exports are drawn from the chart at its desktop size, whatever the screen
   (SharedExport in shared.js), so a phone exports the same picture a laptop does. */
function chartSvg(){
  var args = arguments;
  return SharedExport.atDesktopSize('chartCanvas', function(){ return chartSvgAtSize.apply(null, args); });
}
function chartSvgAtSize(){
  const src = $('chartCanvas');
  const NS = 'http://www.w3.org/2000/svg', XL = 'http://www.w3.org/1999/xlink';
  const dpr = window.devicePixelRatio || 1;
  const plotW = Math.round(src.width / dpr), plotH = Math.round(src.height / dpr);
  const pad = 20, headH = 64, footH = 24;   // title, then subtitle, then the plot
  const items = SharedLegend.itemsOf('chartLegend');
  const markW = SharedLegend.W, gap = 7, itemGap = 19;
  const legendH = items.length ? 24 : 0;
  const W = plotW + pad * 2, H = plotH + headH + legendH + footH + pad;

  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('xmlns', NS); svg.setAttribute('xmlns:xlink', XL);
  svg.setAttribute('width', W); svg.setAttribute('height', H);
  svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
  const text = (str, x, y, size, weight, fill, anchor) => {
    const t = document.createElementNS(NS, 'text');
    t.setAttribute('x', x); t.setAttribute('y', y);
    t.setAttribute('font-family', '"DM Sans", sans-serif');
    t.setAttribute('font-size', size); t.setAttribute('font-weight', weight);
    t.setAttribute('fill', fill);
    if(anchor) t.setAttribute('dominant-baseline', anchor);
    t.textContent = str;
    svg.appendChild(t);
    return t;
  };
  const bg = document.createElementNS(NS, 'rect');
  bg.setAttribute('width', W); bg.setAttribute('height', H);
  bg.setAttribute('fill', cssVar('--panel') || '#fff');
  svg.appendChild(bg);

  text('Borrowing capacity across the income range', pad, pad + 16, 19, 700, cssVar('--text'));
  if(last) text(`Capacity ${fmt.money0(last.r.maxLoan)} · binding constraint: ${last.r.binding.label} · assessed at ${fmt.pct(last.r.assessRate)}`,
                pad, pad + 34, 11, 400, cssVar('--muted'));

  const img = document.createElementNS(NS, 'image');
  img.setAttribute('x', pad); img.setAttribute('y', headH);
  img.setAttribute('width', plotW); img.setAttribute('height', plotH);
  const href = src.toDataURL('image/png');
  img.setAttribute('href', href); img.setAttributeNS(XL, 'href', href);
  svg.appendChild(img);

  if(items.length){
    // Measured on a canvas because SVG cannot report a string's width before
    // it is in the document, and the key is centred under the plot.
    const mc = document.createElement('canvas').getContext('2d');
    mc.font = '500 11px "DM Sans", sans-serif';
    const widths = items.map(it => markW + gap + mc.measureText(it.label).width);
    const totalW = widths.reduce((a, b) => a + b, 0) + itemGap * (items.length - 1);
    let x = Math.max(pad, (W - totalW) / 2);
    const cy = headH + plotH + legendH / 2;
    items.forEach((it, i) => {
      svg.appendChild(SharedLegend.svgNode(it.swatch || {color: it.color}, x, cy, 1));
      x += markW + gap;
      text(it.label, x, cy, 11, 500, cssVar('--text'), 'middle');
      x += widths[i] - markW - gap + itemGap;
    });
  }
  text('Made using tool.adjiebrotots.com/borrowingcapacity', pad, H - 10, 10, 400, cssVar('--muted'));

  const xml = '<?xml version="1.0" encoding="utf-8"?>\n' + new XMLSerializer().serializeToString(svg);
  const blob = new Blob([xml], {type: 'image/svg+xml;charset=utf-8'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = 'borrowing-capacity.svg';
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function exportPng(){
  chartPng().toBlob(blob => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'borrowing-capacity.png';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
}

function copyPng(){
  SharedShare.copyImage(() => chartPng(), $('copyBtn'));
}

/* ───────────────────────── Wiring ───────────────────────── */

const DEFAULTS = {};
function captureDefaults(){
  document.querySelectorAll('#tab-income input, #tab-income select, #tab-house input, #tab-house select, '
    + '#tab-debts input, #tab-debts select, #tab-loan input, #tab-loan select, #tab-caps input, #tab-caps select')
    .forEach(el => {
      if(!el.id) return;
      DEFAULTS[el.id] = el.type === 'checkbox' ? el.checked : el.value;
    });
}

function resetAll(){
  Object.keys(DEFAULTS).forEach(id => {
    const el = $(id); if(!el) return;
    if(el.type === 'checkbox') el.checked = DEFAULTS[id];
    else el.value = DEFAULTS[id];
  });
  Object.assign(UI, UI_DEFAULTS);
  if(persist) persist.save();
  render();
}

// Flipping Simple and Detailed must not lose the headline figure, so the two
// views hand it to each other: Detailed opens on streams that add up to the
// number Simple held, and Simple reopens on what the streams on that side of
// the switch now add up to. The primary field takes up the difference, so the
// overtime or add-backs still sitting in Detailed are not counted a second time
// on top of a total that already includes them. Only when Simple holds less
// than those other streams alone does the primary field take the whole figure
// and the others clear.
const setAmount = (id, v) => { $(id).value = SharedFmt.formatThousands(String(v), { maxDecimals:2 }); };

function carryIncome(nextMode, nextWho){
  const primary = nextWho === 'self' ? 'incSeNpat' : 'incPayg';
  // On the self-employed side Simple holds the net profit alone, the figure
  // that is taxed. Add-backs are never taxed, so they live only in Detailed and
  // the net profit crosses both ways on its own.
  if(nextWho === 'self'){
    if(nextMode === 'detailed' && UI.incMode === 'simple') setAmount(primary, num('incSimple'));
    else if(nextMode === 'simple' && UI.incMode === 'detailed') setAmount('incSimple', num(primary));
    return;
  }
  if(nextMode === 'detailed' && UI.incMode === 'simple'){
    const total  = num('incSimple');
    const others = DETAIL_STREAMS[nextWho].filter(id => id !== primary);
    const rest   = others.reduce((a, id) => a + num(id), 0);
    if(total >= rest){
      setAmount(primary, Math.round((total - rest)*100)/100);
    } else {
      setAmount(primary, total);
      others.forEach(id => setAmount(id, 0));
    }
  } else if(nextMode === 'simple' && UI.incMode === 'detailed'){
    setAmount('incSimple', DETAIL_STREAMS[nextWho].reduce((a, id) => a + num(id), 0));
  }
}

// Simple decides the LVR ceiling and the valuation on the user's behalf, so
// Detailed opens on the figures Simple was actually using rather than on
// whatever the dials happened to be left at.
function carryCaps(nextMode){
  if(nextMode !== 'detailed') return;   // only ever called on a real change
  $('lvrMax').value = bool('lmiCap') ? 95 : 80;
  setAmount('valuation', num('price'));
}

/* The report's words and tables are in report.js, loaded on the click. The page
   answers live, so there is always a result to report once it has rendered. */
function wireReport(){
  if(!window.ToolReport || document.documentElement.classList.contains('abt-embed')) return;
  report = ToolReport.attach({
    tool: 'borrowingcapacity', button: $('reportBtn'), files: ['report-eq.js', 'report.js'],
    state: () => last ? 'ready' : 'none',
    data: () => {
      const { p, r, sweep } = last;
      return { p, r, sweep, ui: { ...UI }, hemMonthly, chart: () => capDatasets(sweep, sweep.tiny ? -1 : USER_INDEX),
               userIndex: USER_INDEX, productRepay: amortPayment(r.maxLoan*r.lmiFactor, p.prodRate/100/12, r.nMonths) };
    }
  });
}

/* ═════════════════════ Quick Start scenarios ═════════════════════
   One-click worked examples. Each fills every tab with a named Australian
   borrower, so a first-time visitor reads a real answer instead of a generic
   $140,000 default that describes nobody.

   Sources and basis, all 2025-26:
   - Stamp duty is the state general rate on the scenario's own price:
     NSW $47,295 + $5.50/$100 over $1,168,000; VIC $2,870 + 6% over $130,000;
     WA $11,115 + 4.75% over $360,000; SA $21,330 + $5.50/$100 over $500,000;
     QLD nil under the first home concession, which fully exempts to $700,000.
   - Incomes are full-time ordinary earnings for the occupation, not medians of
     the whole workforce.
   - Living expenses are what the borrower would declare. Where that falls under
     the HEM benchmark the engine uses HEM instead, which is the point.
   - Credit card limits are assessed at 3.8% of the LIMIT, not the balance,
     which is why a barely used card still costs capacity.

   Under the shipped APRA settings (5.90% product rate, 3.00% buffer, 5.50%
   floor) serviceability binds for almost every realistic borrower. That is the
   lesson, not an accident of the numbers.

   Every scenario is a buyer who can afford the home they priced, so the
   verdict opens on "enough" and the reader sees what a workable purchase looks
   like before they start pushing it. Each price is what that borrower would
   realistically shop for, not what the city median says, and each clears its
   price with a few percent to spare so the first slider nudge can tip it over.
   The first home buyer is the one deliberate contrast: they only get there
   because LMI is capitalised, and turning it off lets the thin deposit bind.

   The DTI cap is unreachable here and no scenario should chase it. Stripped to
   zero declared expenses, zero commitments and no minimum surplus, the
   serviceability cap still peaks near 5.8 times gross income against a 6.0 cap,
   and sits nearer 3 to 4 times for anyone real. A DTI-bound borrower needs a
   lender writing a stricter cap than the 6.0 the page opens on.
*/
const QUICK_START_SCENARIOS = {

  /* Sydney investment banking associate. One applicant, no dependants.
     $230k base plus a $90k bonus, which a lender counts at 80% because a bonus
     is not contractual. Detailed income is what makes that shading visible, and
     detailed debts swap the flat note under the card for the rate itself, the
     one commitment here whose setting is worth arguing with a lender about.
     The car loan rows are the same in either mode.
     $1.35M buys a two-bedroom apartment in the inner east or lower north
     shore, which is what $320k on paper actually services at the assessment
     rate. NSW duty on $1.35M = $57,305, which is 4.24%. Strata, rates and insurance on
     an inner Sydney apartment run far above the $350/mo the page opens on. */
  'finance-bro': {
    modes: { incWho:'employee', incMode:'detailed', debtsMode:'detailed',
             loanMode:'simple', capsMode:'simple' },
    vals: {
      city:'Sydney', adults:'1', deps:0, declaredExp:5200, privHealth:true,
      taxYear:'2026-27', helpMode:'none',
      incPayg:230000, shdPayg:100, incBonus:90000, shdBonus:80,
      hasCard:true, cardLimit:25000,
      hasPersonal:true, persRepay:950, persBal:42000,
      newPropCosts:900,
      price:1350000, savings:550000, dutyMode:'pct', dutyPct:'4.24', otherCosts:4000
    }
  },

  /* Melbourne couple, two school-age children, one income each. $185k combined
     is roughly a teacher plus a mid-level public servant. Two applicants means
     two taxpayers, so the income split matters here more than anywhere else.
     $300k is savings plus the equity from selling a first apartment, buying a
     family house in the middle-ring suburbs.
     VIC duty on $920k = $50,270, which is 5.46%. */
  'couple': {
    modes: { incWho:'employee', incMode:'simple', debtsMode:'simple',
             loanMode:'simple', capsMode:'simple' },
    vals: {
      city:'Melbourne', adults:'2', incSplit:50, deps:2, declaredExp:4800,
      privHealth:true, taxYear:'2026-27', helpMode:'none',
      incSimple:185000,
      hasCard:true, cardLimit:15000, newPropCosts:450,
      price:920000, savings:300000, dutyMode:'pct', dutyPct:'5.46', otherCosts:4000
    }
  },

  /* The ordinary single Perth buyer. $110k is close to WA full-time average
     ordinary earnings. No dependants, no car loan, one modest card. A $560k
     townhouse or older house in the outer suburbs, after years of saving.
     WA duty on $560k = $20,615, which is 3.68%. */
  'geoff': {
    modes: { incWho:'employee', incMode:'simple', debtsMode:'simple',
             loanMode:'simple', capsMode:'simple' },
    vals: {
      city:'Perth', adults:'1', deps:0, declaredExp:2800, privHealth:true,
      taxYear:'2026-27', helpMode:'none',
      incSimple:110000,
      hasCard:true, cardLimit:8000, newPropCosts:350,
      price:560000, savings:180000, dutyMode:'pct', dutyPct:'3.68', otherCosts:4000
    }
  },

  /* Brisbane first home buyer with a study loan still running, buying a $480k
     unit on $120k. $70k saved is under 15% of the price, so this only works
     because LMI is capitalised: the ceiling sits at 95% and serviceability is
     the binding cap. Turn "LMI capitalised" off on the Purchase tab and the
     lender stops at 80% of the price, the deposit binds instead, and capacity
     falls from $427k to $264k, $150k short of the same unit.

     The deposit has to be genuinely thin for that to be true, and the loan has
     to sit clear of the 95% ceiling, or a small change flips which cap binds.
     B27d and B27g guard both margins.

     QLD first home concession is a full exemption to $700,000, so duty is nil. */
  'first-home': {
    modes: { incWho:'employee', incMode:'simple', debtsMode:'simple',
             loanMode:'simple', capsMode:'simple' },
    vals: {
      city:'Brisbane', adults:'1', deps:0, declaredExp:2600, privHealth:true,
      taxYear:'2026-27', helpMode:'tax', helpThreshold:67000,
      incSimple:120000,
      hasCard:true, cardLimit:5000, newPropCosts:400,
      price:480000, savings:70000, dutyMode:'pct', dutyPct:'0.00', otherCosts:4000,
      lmiCap:true
    }
  },

  /* Adelaide sole trader, one dependant. $165k is two-year average net profit
     after add-backs, which is what a lender assesses for the self-employed, and
     the Employee / Self-employed switch is what puts the form on that side.
     A ute under finance is the commitment that bites. A family house in the
     northern or southern suburbs.
     SA duty on $780k = $36,730, which is 4.71%. */
  'tradie': {
    modes: { incWho:'self', incMode:'simple', debtsMode:'simple',
             loanMode:'simple', capsMode:'simple' },
    vals: {
      city:'Adelaide', adults:'1', deps:1, declaredExp:3200, privHealth:true,
      taxYear:'2026-27', helpMode:'none',
      incSimple:165000,
      hasCard:true, cardLimit:20000, newPropCosts:380,
      hasPersonal:true, persRepay:950, persBal:48000,
      price:780000, savings:300000, dutyMode:'pct', dutyPct:'4.71', otherCosts:4000
    }
  }
};

/* Order matters here more than anywhere else on the page, because four mode
   toggles and six checklists decide which fields readInputs() even looks at.

   1. resetAll() first, so a scenario never inherits what the last one ticked.
   2. Modes BEFORE values. A scenario writing incPayg while incMode is still
      'simple' would have that figure thrown away and incSimple assessed
      instead, and would silently describe the wrong person.
   3. UI is assigned directly rather than by clicking the segmented buttons,
      because a real click fires carryIncome() and carryCaps(), which would copy
      incSimple over the detailed streams the scenario just set.
   4. One render() at the end. syncUI() inside it pushes UI back onto the
      buttons, re-runs visibility, and refreshes every slider readout. */
function applyQuickStart(key){
  const s = QUICK_START_SCENARIOS[key];
  if(!s) return;

  resetAll();
  Object.assign(UI, s.modes);

  Object.entries(s.vals).forEach(([id, v]) => {
    const el = $(id); if(!el) return;
    if(el.type === 'checkbox') el.checked = !!v;
    else if(el.classList.contains('fmt-num') || el.classList.contains('fmt-pct')) setAmount(id, v);
    else el.value = String(v);
  });

  document.querySelectorAll('.quick-start-btn')
    .forEach(b => b.classList.toggle('active', b.dataset.preset === key));

  // save(), not schedule(): resetAll() above has already written the DEFAULTS to
  // storage, so a debounced write would leave the cache showing the defaults.
  if(persist) persist.save();
  render();
}

/* Deposit and stamp duty each take an amount or a percentage of the price.
   Switching one restates its figure rather than keeping it, so the answer
   stays where it was: 4% duty on a $900,000 price becomes $36,000, and back.
   The two deposit questions differ (see compute, step 7): an amount is the
   cash in the bank and the purchase costs come out of it first, a percentage
   is the down payment itself with the costs paid on top. So $200,000 of
   savings with $40,000 of costs is a 17.778% deposit, the same $160,000 down,
   and the way back adds the costs again. A percentage is held to the field's
   three decimals, an amount to the cent; a deposit is kept within 0 to 100%
   of the price. The mode it converts FROM is kept on the select and re-read on
   every render, since a Quick Start or the mini cache sets it silently. */
const UNIT_SWITCHES = {
  dutyMode(to){
    const price = num('price');
    if(to === 'amount') restate('dutyMode', 'dutyPct', 'dutyAmt', price, () => setAmount('dutyAmt', Math.round(price*num('dutyPct'))/100));
    else if(price > 0) restate('dutyMode', 'dutyAmt', 'dutyPct', price, () => setPct('dutyPct', num('dutyAmt')/price*100));
  },
  depositMode(to){
    const price = num('price');
    const duty  = str('dutyMode') === 'pct' ? price*num('dutyPct')/100 : num('dutyAmt');
    const costs = duty + num('otherCosts');
    const basis = price + '|' + costs;
    if(to === 'amount') restate('depositMode', 'depositPct', 'savings', basis, () => setAmount('savings', Math.round((price*num('depositPct')/100 + costs)*100)/100));
    else if(price > 0) restate('depositMode', 'savings', 'depositPct', basis, () => setPct('depositPct', Math.min(100, Math.max(0, (num('savings') - costs)/price*100))));
  }
};
/* A round trip gives back the figure it started from. The percentage is held
   to three decimals, so converting it back would drift ($180,000 coming back
   as $180,002.86). When nothing was touched since the last switch (the field
   still holds what the switch wrote, the field it came from still holds what
   the reader left, and the price and costs are the same), the original is
   still in its own field and is kept as it is. */
const unitWrote = {};
function restate(key, from, to, basis, convert){
  const w = unitWrote[key];
  const untouched = w && w.field === from && $(from).value === w.value
                 && w.keep === $(to).value && w.basis === String(basis);
  const keep = $(from).value;
  if(!untouched) convert();
  unitWrote[key] = { field: to, value: $(to).value, keep, basis: String(basis) };
}
const setPct = (id, v) => { $(id).value = SharedFmt.formatThousands(String(Math.round(v*1000)/1000), { maxDecimals:3 }); };
function syncUnitSwitches(){
  Object.keys(UNIT_SWITCHES).forEach(id => { $(id).dataset.prev = $(id).value; });
}
// Listens on the select itself, so it runs before the panel-wide render.
function wireUnitSwitches(){
  Object.keys(UNIT_SWITCHES).forEach(id => {
    const sel = $(id);
    const sync = () => { sel.dataset.prev = sel.value; };
    sync();
    sel.addEventListener('focus', sync);
    sel.addEventListener('mousedown', sync);
    const onSwitch = () => {
      const from = sel.dataset.prev, to = sel.value;
      sel.dataset.prev = to;
      if(from && from !== to) UNIT_SWITCHES[id](to);
    };
    sel.addEventListener('input', onSwitch);
    sel.addEventListener('change', onSwitch);
  });
}

function wireQuickStart(){
  document.querySelectorAll('.quick-start-btn').forEach(btn =>
    btn.addEventListener('click', () => applyQuickStart(btn.dataset.preset)));
}

function wireSegments(){
  Object.entries(SEG_GROUPS).forEach(([groupId, key]) => {
    const g = $(groupId); if(!g) return;
    g.querySelectorAll('.seg-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const val = btn.dataset.val;
        if(UI[key] === val) return;
        if(key === 'incMode') carryIncome(val, UI.incWho);
        if(key === 'capsMode') carryCaps(val);
        UI[key] = val;
        if(persist) persist.schedule();
        render();
      });
    });
  });
}

function init(){
  captureDefaults();
  SharedSeg.fromSelect($('adults'), { labelOf: o => o.value, ariaLabel: 'Applicants' });
  SharedSeg.fromSelect($('deps'), { labelOf: o => o.value, ariaLabel: 'Dependants' });

  document.querySelectorAll('.fmt-num').forEach(el =>
    SharedFmt.attachCurrencyInput(el, { maxDecimals:2 }));
  document.querySelectorAll('.fmt-pct').forEach(el =>
    SharedFmt.attachCurrencyInput(el, { maxDecimals:3 }));

  document.querySelectorAll('.ctrl-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.ctrl-tab').forEach(t => t.classList.remove('active'));
      document.querySelectorAll('.ctrl-panel').forEach(pnl => pnl.classList.remove('active'));
      tab.classList.add('active');
      $('tab-' + tab.dataset.tab).classList.add('active');
    });
  });

  document.querySelector('.controls').addEventListener('input', render);
  document.querySelector('.controls').addEventListener('change', render);

  $('themeToggle').addEventListener('click', () => {
    document.body.classList.toggle('light');
    $('themeToggle').textContent = document.body.classList.contains('light') ? '🌙 Dark' : '☀️ Light';
    if(last) updateChart(last.sweep, last.sweep.tiny ? -1 : USER_INDEX);
  });

  // There is no Reset button: every Quick Start scenario opens with resetAll(),
  // so any one of them already returns the form to a clean, known state and a
  // separate Reset would only offer a worse version of the same thing.
  $('csvBtn').addEventListener('click', exportCsv);
  $('svgBtn').addEventListener('click', chartSvg);
  $('pngBtn').addEventListener('click', exportPng);
  $('copyBtn').addEventListener('click', copyPng);
  $('resetZoomBtn').addEventListener('click', () => { if(chart) chart.resetZoom(); });
  $('chartCanvas').addEventListener('mouseleave', () => {
    $('hoverBox').textContent = 'Hover the chart to read every cap at a given income.';
  });

  wireSegments();
  wireReport();
  wireUnitSwitches();
  wireQuickStart();

  // Persist stores form controls on its own. The segmented controls are
  // buttons, so their state rides along in the extra slot.
  persist = Persist.init('borrowingcapacity', {
    onRestore: render,
    extra: {
      save: () => ({ ...UI }),
      restore: saved => {
        if(!saved || typeof saved !== 'object') return;
        // Only an AI link carries this (agentPatch below); save() never writes it.
        if(saved.agentCarry && typeof saved.agentCarry === 'object') agentCarry(saved.agentCarry, saved);
        // A value the switch does not know (a hand-edited file, a stray
        // capital) maps to its nearest option, or stays at the default, so a
        // section never ends up with both of its views hidden.
        Object.keys(UI_DEFAULTS).forEach(k => {
          if(saved[k] == null) return;
          const s = String(saved[k]).trim().toLowerCase(), words = AGENT_MODES[k].words;
          const v = Object.keys(words).find(w => w === s || words[w].toLowerCase() === s);
          if(v) UI[k] = v;
        });
      }
    }
  });
  SharedScenario.mount('.quick-start-row', { tool: 'borrowingcapacity', persist });
  /* The four caps carry the answer, so they stay open. The tables under them
     are the working, so each waits closed behind its chevron. */
  ['buildSection', 'incomeSection', 'commSection'].forEach(id => {
    SharedFold.attach($(id), { key: 'borrowingcapacity-' + id.replace('Section', ''), bodies: ['.table-wrap'] });
  });
  render();

  /* The guided tour seeds a scenario over the form, so it needs a way to hand
     the user their own figures back when it finishes, skips or is escaped.
     saveState returns null on a page nobody has touched, which leaves the demo
     in place rather than dumping a first-time visitor back on the generic
     default. The active tab is saved and restored by the engine itself. */
  window.__BC_TOUR = {
    seedMan: function(){ applyQuickStart('geoff'); },

    saveState: function(){
      const fieldsMatch = Object.keys(DEFAULTS).every(id => {
        const el = $(id); if(!el) return true;
        return (el.type === 'checkbox' ? el.checked : el.value) === DEFAULTS[id];
      });
      const modesMatch = Object.keys(UI_DEFAULTS).every(k => UI[k] === UI_DEFAULTS[k]);
      if(fieldsMatch && modesMatch) return null;

      const fields = {};
      Object.keys(DEFAULTS).forEach(id => {
        const el = $(id); if(el) fields[id] = el.type === 'checkbox' ? el.checked : el.value;
      });
      return { fields, ui: { ...UI } };
    },

    restoreState: function(snap){
      if(!snap || !snap.fields) return;
      Object.entries(snap.fields).forEach(([id, v]) => {
        const el = $(id); if(!el) return;
        if(el.type === 'checkbox') el.checked = v; else el.value = v;
      });
      Object.assign(UI, snap.ui);
      document.querySelectorAll('.quick-start-btn').forEach(b => b.classList.remove('active'));
      if(persist) persist.schedule();
      render();   // syncUI() inside render() pushes UI back onto the segmented buttons
    }
  };

  // Exposed so the audit harness can drive the engine directly as well as
  // through the DOM.
  window.__BC = { UI, compute, readInputs, resetAll, buildSweep, hemMonthly, incomeTax, litoAmount, marginalTaxRate,
                  medicareLevy, mlsRate, helpRepayment, amortPayment, loanFromPayment,
                  CITY_INDEX, TAX_SCALES, USER_INDEX };
}

/* ═════════════════════ AI links ═════════════════════
   A #load link (SharedAgent, shared.js) names fields by their ids and starts
   from a Quick Start key. What the fields cannot say is which view a section
   is in: the five switches ride in extra (UI). So a link may name them
   (incMode, incWho, debtsMode, loanMode, capsMode), and when it names a figure
   that only counts in one view, or only under a ticked box, this switches the
   view on for it, as a person would before typing the figure.

   The hand-over the buttons make when Detailed opens (carryIncome, carryCaps)
   and the ticks are written into the form after the link's fields have loaded,
   so patch() leaves a note in extra.agentCarry and restore() (see init) acts
   on it. save() never writes the note, so a saved scenario never has one. */
const AGENT_MODES = {
  incMode:   { label:'Income detail',   el:'incModeGroup',   words:{ simple:'Simple', detailed:'Detailed' } },
  incWho:    { label:'I earn as',       el:'incWhoGroup',    words:{ employee:'Employee', self:'Self-employed' } },
  debtsMode: { label:'Debts detail',    el:'debtsModeGroup', words:{ simple:'Simple', detailed:'Detailed' } },
  loanMode:  { label:'Loan detail',     el:'loanModeGroup',  words:{ simple:'Simple', detailed:'Detailed' } },
  capsMode:  { label:'Purchase detail', el:'capsModeGroup',  words:{ simple:'Simple', detailed:'Detailed' } }
};

function agentMode(key){
  const m = AGENT_MODES[key];
  return (raw, extra, api) => {
    let s = String(raw);
    try { s = decodeURIComponent(s); } catch(e){}
    s = s.trim().toLowerCase();
    const v = Object.keys(m.words).find(k => k === s || m.words[k].toLowerCase() === s);
    if(!v){ api.error(key + ' "' + s.slice(0, 30) + '": not one of ' + Object.keys(m.words).join(', ')); return false; }
    extra[key] = v;
    return { value: m.words[v] };
  };
}

function agentPatch(extra, api){
  const was = { ...UI };            // the page as the Quick Start left it
  const detailed = {}, who = {}, tick = [];
  document.querySelectorAll('[data-adv] input, [data-adv] select').forEach(el => {
    if(!el.id || !api.given(el.id)) return;
    detailed[el.closest('[data-adv]').dataset.adv] = true;
    const w = el.closest('[data-who]');
    if(w) who[w.dataset.who] = true;
  });
  ['inc', 'debts', 'loan', 'caps'].forEach(sec => {
    const key = sec + 'Mode';
    if(api.given(key)) return;      // said outright
    if(detailed[sec]) extra[key] = 'detailed';
    else if(sec === 'inc' && api.given('incSimple')) extra[key] = 'simple';
  });
  if(!api.given('incWho')){
    if(who.self && !who.employee) extra.incWho = 'self';
    else if(who.employee && !who.self) extra.incWho = 'employee';
    else if(who.employee && who.self) api.error('income: Employee and Self-employed streams cannot both count, so only the '
      + AGENT_MODES.incWho.words[extra.incWho || was.incWho] + ' ones are used');
  }
  // A figure under a ticked box ticks the box, unless the link names the box.
  document.querySelectorAll('[data-when] input:not([type="checkbox"]), [data-when] select').forEach(el => {
    if(!el.id || !api.given(el.id)) return;
    const n = api.number(api.field(el.id));
    if(isFinite(n) && n === 0) return;
    for(let n = el.closest('[data-when]'); n; n = n.parentElement && n.parentElement.closest('[data-when]')){
      n.dataset.when.split(/\s+/).forEach(box => {
        if(box && !api.given(box) && api.field(box) !== true && !tick.includes(box)) tick.push(box);
      });
    }
  });
  const carry = {};
  if(extra.incMode === 'detailed' && was.incMode === 'simple'
     && !api.given((extra.incWho || was.incWho) === 'self' ? 'incSeNpat' : 'incPayg')) carry.inc = 1;
  if(extra.capsMode === 'detailed' && was.capsMode !== 'detailed'){
    if(!api.given('valuation')) carry.valuation = 1;
    if(!api.given('lvrMax')) carry.lvrMax = 1;
  }
  if(tick.length) carry.tick = tick;
  if(Object.keys(carry).length) extra.agentCarry = carry;
}

// Runs inside restore(), after the link's fields are in the form and before the
// switches move, so UI still holds the view the Quick Start left.
function agentCarry(c, saved){
  if(c.inc && UI.incMode === 'simple') carryIncome('detailed', saved.incWho || UI.incWho);
  if(c.lvrMax) $('lvrMax').value = bool('lmiCap') ? 95 : 80;
  if(c.valuation) setAmount('valuation', num('price'));
  (Array.isArray(c.tick) ? c.tick : []).forEach(id => {
    const el = Object.prototype.hasOwnProperty.call(DEFAULTS, id) ? $(id) : null;
    if(el && el.type === 'checkbox') el.checked = true;
  });
}

if(window.SharedAgent) SharedAgent.register({
  tool: 'borrowingcapacity',
  compact: Object.fromEntries(Object.keys(AGENT_MODES).map(k => [k, agentMode(k)])),
  patch: agentPatch,
  describe: key => {
    const m = Object.prototype.hasOwnProperty.call(AGENT_MODES, key) ? AGENT_MODES[key] : null;
    return m ? { label: m.label, el: $(m.el) } : null;
  }
});

if(document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();

})();
