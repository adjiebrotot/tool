// Financial Freedom Calculator — end-to-end audit harness.
//
// Drives the REAL page headless (CDN libs stubbed, so it runs offline; the
// Chart.js stub records every chart config so the plotted datasets can be
// inspected) and checks the engine against an INDEPENDENT replay of the
// documented mathematics in script.js.
//
// The replay is deliberately a different formulation. The page solves the pot
// by a single affine forward pass, carrying the balance as a*W + d and reading
// every constraint off it. The replay instead walks the requirement BACKWARDS
// from the terminal condition, one month at a time, flooring at zero:
//     W(t) = max(0, W(t+1) / (1 + rm) + expense - pension)
// and gets Die Rich from the closed-form perpetuity plus a backward bridge.
// Anything that agrees under both is agreeing on the maths, not on a shared
// implementation.
//
// Run: node run.mjs
import pw from '/opt/node22/lib/node_modules/playwright/index.js';
const { chromium } = pw;
import { pathToFileURL, fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const HERE = dirname(fileURLToPath(import.meta.url));
const PAGE = pathToFileURL(join(HERE, '..', 'index.html')).href;

const CHART_STUB = `
window.__charts = [];
class Chart {
  constructor(ctx, cfg){
    this.config = cfg;
    this.data = (cfg && cfg.data) || {datasets: []};
    this.options = (cfg && cfg.options) || {};
    // The page reads chart.scales to decide which axes exist before moving them.
    this.scales = this.options.scales || {};
    this._hidden = {};
    window.__charts.push(this);
  }
  update(){}
  destroy(){ const i = window.__charts.indexOf(this); if(i >= 0) window.__charts.splice(i, 1); }
  resetZoom(){}
  zoomScale(id, range){
    const s = this.options.scales && this.options.scales[id];
    if(s){ s.min = range.min; s.max = range.max; }
  }
  isDatasetVisible(i){ return !this._hidden[i]; }
  setDatasetVisibility(i, v){ this._hidden[i] = !v; }
}
Chart.register = function(){};
// Enough of the real interaction surface for the page's own x-value tooltip
// mode to register and be driven against hand-built metas.
Chart.Interaction = {modes: {}};
Chart.helpers = {getRelativePosition: function(e){ return e; }};
window.Chart = Chart;`;

let pass = 0, fail = 0;
const check = (name, ok, detail) => {
  console.log((ok ? '  PASS  ' : '✗ FAIL  ') + name + (detail ? '  — ' + detail : ''));
  ok ? pass++ : fail++;
};
const close = (a, b, tol) => Math.abs(a - b) <= (tol == null ? 1 : tol);

/* ── INDEPENDENT REPLAY ────────────────────────────────────────────────── */

const mo = (a, b) => Math.round((b - a) * 12);
const perMo = (amt, period) =>
  period === 'weekly' ? amt * 52 / 12 : (period === 'yearly' ? amt / 12 : amt);

/* Step 3c, the life stages. The ordering rule is written here as a fold over
   the list carrying the previous END, the page writes it as a map carrying a
   running variable (orderStages); then the replay looks a stage up by scanning
   the ordered spans with find(), the page by keeping the best one it meets.

     start  = typed start, or the previous end when blank; never before the
              previous end (0 for the first)
     end    = typed end, or the life expectancy when blank; at least a year
              after the start; never past 120
     a start at or past 120 has no room: an empty span, which covers nothing

   Only Detailed mode runs stages. A share of living is that share of today's
   living expenses, an amount is its own period converted to a month. */
const refLevel = (amount, basis, X0) =>
  basis === 'pct' ? X0 * (Math.max(0, amount || 0) / 100) : perMo(Math.max(0, amount || 0), basis);
const REF_CAP = 120;
function refOrder(list, ageDie){
  const blank = v => v === '' || v == null || !isFinite(Number(v));
  return list.reduce((acc, s, idx) => {
    const prevEnd = acc.length ? acc[acc.length - 1].to : 0;
    const start = Math.max(blank(s && s.from) ? prevEnd : Number(s.from), prevEnd, 0);
    const want = blank(s && s.to) ? ageDie : Number(s.to);
    const span = start >= REF_CAP ? {from: REF_CAP, to: REF_CAP}
      : {from: start, to: Math.min(REF_CAP, Math.max(want, start + 1))};
    acc.push(Object.assign({idx}, s || {}, span));
    return acc;
  }, []);
}
function refStages(ui, X0){
  if(ui.expenseMode !== 'detailed' || !Array.isArray(ui.stages)) return [];
  return refOrder(ui.stages, ui.ageDie)
    .filter(st => st.to > st.from)
    .map(st => ({idx: st.idx, from: st.from, to: st.to, name: st.name,
                 level: refLevel(Number(st.amount), st.period, X0)}));
}
const refStageAt = (p, age) =>
  p.stages.find(st => age >= st.from - 1e-9 && age < st.to - 1e-9) || null;
const refWork = (p, age) => { const st = refStageAt(p, age); return st ? st.level : p.X; };
const refRetired = (p, age) => { const st = refStageAt(p, age); return st ? st.level : p.Xr; };

/* Step 3d, the income stages, on the same ordering fold. Growth is written as
   a yearly real factor raised to the years elapsed, ((1 + g) / (1 + i))^y,
   where the page compounds a real MONTHLY rate month by month; the two agree
   only if both the Fisher step and the "from its own start" rule do. A stage
   that ends at the cap has no end, so it is found at 120 itself too. */
function refInStages(ui){
  if(ui.incomeMode !== 'detailed' || !Array.isArray(ui.inStages)) return [];
  const i = ui.inflation / 100;
  return refOrder(ui.inStages, ui.ageDie)
    .filter(st => st.to > st.from)
    .map(st => ({idx: st.idx, from: st.from, to: st.to, name: st.name, keeps: !!st.keeps,
                 monthly: perMo(Number(st.amount) || 0, st.period),
                 real: (1 + Number(st.growth) / 100) / (1 + i),
                 start: Math.max(st.from, ui.ageNow)}));
}
const refInStageAt = (p, age) =>
  p.inStages.find(st => age >= st.from - 1e-9 && (st.to >= REF_CAP || age < st.to - 1e-9)) || null;
const refInMoney = (st, age) => st.monthly * Math.pow(st.real, Math.max(0, age - st.start));
// Detailed Money in, a working month: the stage on that age, else today's figure.
function refWorkIn(p, t){
  const age = p.ageNow + t / 12, st = refInStageAt(p, age);
  return st ? refInMoney(st, age) : p.entered * Math.pow(1 + p.gm, t);
}

// Same normalisation as step 1-3 of the documented maths, written out longhand.
function refParams(ui){
  const i = ui.inflation / 100;
  const rr = (1 + ui.ret / 100) / (1 + i) - 1;
  const gr = (1 + ui.growth / 100) / (1 + i) - 1;
  const X = perMo(ui.expense, ui.expensePeriod);
  const entered = perMo(ui.savings, ui.savingsPeriod);
  const basis = ui.retireExpensePeriod || 'pct';
  return {
    mode: ui.mode, ageNow: ui.ageNow, ageRetire: ui.ageRetire, ageDie: ui.ageDie,
    infl: i, rr,
    rm: Math.pow(1 + rr, 1 / 12) - 1,
    gm: Math.pow(1 + gr, 1 / 12) - 1,
    sigma: ui.std / 100,
    X, Xr: refLevel(ui.retireExpense, basis, X),
    stages: refStages(ui, X),
    savingsMode: ui.savingsMode || 'savings',
    entered, A0: ui.assets, legacy: ui.legacy,
    inDetailed: ui.incomeMode === 'detailed', inStages: refInStages(ui),
    // Detailed Money in carries its pension as a stage, never as the rows.
    pensionOn: !!ui.pensionOn && ui.incomeMode !== 'detailed', pStart: ui.pensionStartAge,
    pIndexed: ui.pensionIndexed !== false,
    pMonthly: ui.pensionOn && ui.incomeMode !== 'detailed' ? perMo(ui.pensionAmount, ui.pensionPeriod || 'yearly') : 0
  };
}
/* Step 3b, written as a discount factor rather than as the page's branch. An
   unindexed pension is a fixed figure in the money of the day, so its real
   value is deflated from TODAY — the amount entered is what it pays now, and
   the years before it starts erode it just as the years after do. */
const refPension = (p, age) => {
  // Detailed: whatever stage is still paid once you stop work stands here.
  if(p.inDetailed){
    const st = refInStageAt(p, age);
    return st && st.keeps ? refInMoney(st, age) : 0;
  }
  if(!(p.pensionOn && age >= p.pStart - 1e-9)) return 0;
  return p.pIndexed ? p.pMonthly : p.pMonthly * Math.pow(1 + p.infl, -(age - p.ageNow));
};
const refHorizon = p => p.mode === 'rich' ? Math.max(120, p.ageDie) : p.ageDie;

// BACKWARD recursion, floored at zero. Different formulation from the page.
function refRequired(p, ra){
  const rm = p.rm;
  if(p.mode === 'rich' && (p.stages.length || p.inDetailed || (p.pensionOn && !p.pIndexed))){
    /* With life stages, or a pension that is never indexed and so keeps
       eroding, the flows do not settle when the pension starts, and the bridge
       shortcut below would overstate the pot. The perpetuity is taken on the
       net draw at the horizon and walked back over EVERY month to the
       retirement age; at a steady draw that is a fixed point, so it agrees
       with the shortcut wherever both apply. */
    const ha = refHorizon(p);
    const net = refRetired(p, ha) - refPension(p, ha);
    let W;
    if(net <= 0) W = 0;
    else if(rm <= 0) return Infinity;
    else W = net * (1 + rm) / rm;
    for(let t = Math.max(0, mo(ra, ha)) - 1; t >= 0; t--){
      W = W / (1 + rm) + refRetired(p, ra + t / 12) - refPension(p, ra + t / 12);
      if(W < 0) W = 0;
    }
    return W;
  }
  if(p.mode === 'rich'){
    // Closed-form perpetuity once the cash flows settle, then walk the bridge
    // years back to the retirement age.
    const ha = refHorizon(p);
    const net = p.Xr - refPension(p, ha);
    let Wss;
    if(net <= 0) Wss = 0;
    else if(rm <= 0) return Infinity;
    else Wss = net * (1 + rm) / rm;
    const pStart = p.pensionOn ? Math.max(ra, p.pStart) : ra;
    const k = Math.max(0, mo(ra, pStart));
    let W = Wss;
    for(let t = k - 1; t >= 0; t--){
      W = W / (1 + rm) + p.Xr - refPension(p, ra + t / 12);
      if(W < 0) W = 0;
    }
    return W;
  }
  const n = mo(ra, p.ageDie);
  if(n <= 0) return p.mode === 'legacy' ? p.legacy : 0;
  let W = p.mode === 'legacy' ? p.legacy : 0;
  for(let t = n - 1; t >= 0; t--){
    W = W / (1 + rm) + refRetired(p, ra + t / 12) - refPension(p, ra + t / 12);
    if(W < 0) W = 0;
  }
  return W;
}

/* Forward drawdown from an arbitrary pot, written straight from step 5:
   expenses out and any pension in at the START of the month, return over the
   month. The page solves the pot BACKWARDS through an affine pass, so walking a
   page-solved pot forwards through the replay's own arithmetic is what closes
   the loop — page against replay, not page against itself. */
function refForward(p, W, ra, ha){
  const n = Math.max(0, mo(ra, ha));
  const path = [W];
  let bal = W, min = W;
  for(let t = 0; t < n; t++){
    bal -= refRetired(p, ra + t / 12) - refPension(p, ra + t / 12);
    if(bal < min) min = bal;
    bal *= (1 + p.rm);
    path.push(bal);
  }
  return {path, min, terminal: bal};
}

function refSavings(p, t){
  if(p.inDetailed){
    const m = refWorkIn(p, t);
    return p.savingsMode === 'income' ? m - refWork(p, p.ageNow + t / 12) : m;
  }
  const f = Math.pow(1 + p.gm, t);
  return p.savingsMode === 'income' ? (p.entered * f - refWork(p, p.ageNow + t / 12)) : (p.entered * f);
}

// Closed-form future value of the growing savings stream plus the starting pot,
// instead of the page's month-by-month loop. A stage breaks the level expense
// the closed form needs, so then it is the discounted SUM of every month's
// saving, compounded to month n, rather than a recurrence.
function refAccum(p, n){
  const R = 1 + p.rm, G = 1 + p.gm;
  let fv = p.A0 * Math.pow(R, n);
  if(p.stages.length || p.inDetailed){
    for(let t = 0; t < n; t++) fv += refSavings(p, t) * Math.pow(R, n - 1 - t);
    return fv;
  }
  if(p.savingsMode === 'income'){
    // income leg grows at G, the expense leg is level
    const incFv = Math.abs(R - G) < 1e-12
      ? p.entered * n * Math.pow(R, n - 1)
      : p.entered * (Math.pow(R, n) - Math.pow(G, n)) / (R - G);
    const expFv = p.rm === 0 ? p.X * n : p.X * (Math.pow(R, n) - 1) / p.rm;
    fv += incFv - expFv;
  } else {
    fv += Math.abs(R - G) < 1e-12
      ? p.entered * n * Math.pow(R, n - 1)
      : p.entered * (Math.pow(R, n) - Math.pow(G, n)) / (R - G);
  }
  return fv;
}

/* Income and spending, replayed from the two models rather than from the
   page's own helpers, so agreement means the definition agrees. */
const refAccMonths = p => Math.max(0, mo(p.ageNow, p.ageRetire));
function refIncome(p, t){
  if(t < refAccMonths(p)){
    return p.savingsMode === 'income'
      ? (p.inDetailed ? refWorkIn(p, t) : p.entered * Math.pow(1 + p.gm, t))
      : refSavings(p, t) + refWork(p, p.ageNow + t / 12);   // savings plus spending
  }
  return refPension(p, p.ageNow + t / 12);
}
const refSpend = (p, t) => t < refAccMonths(p)
  ? refWork(p, p.ageNow + t / 12) : refRetired(p, p.ageNow + t / 12);

/* The deposited line of step 10, written the OTHER way round. The page walks it
   forward as a running clamp; this reads it off a closed identity instead:

     D(T) = max(0, min over k <= T of [ W(k) + (C(T) - C(k)) ])

   where W(k) is the balance just after month k's flow and C is the cumulative
   money paid IN. It falls straight out of D(t+1) = min(D(t) + p, W): a running
   minimum with additions is the minimum of the shifted history, and the two
   agree only if both the clamp and the deposit accounting are right.
   The forward balance is rebuilt here too, from the replay's own savings. It
   is the SECTION 1 line, so nothing is ever withdrawn from it: the clamp bites
   only when the market has the pot below what was paid into it, or when an
   income smaller than the spending is draining it. */
function refDeposited(p){
  const total = Math.max(1, mo(p.ageNow, p.ageDie));
  const out = [Math.max(0, p.A0)];
  let W = p.A0, C = 0, best = p.A0;             // best = min over k of W(k) - C(k)
  for(let t = 0; t < total; t++){
    const f = refSavings(p, t);
    W = W * (1 + p.rm) + f;
    C += Math.max(0, f);
    if(W - C < best) best = W - C;
    out.push(Math.max(0, best + C));
  }
  return out;
}

/* The section 2 balance: accumulate to the retirement age, then draw down.
   Written from step 4 and step 5 directly, so the page's own lifetimeSeries is
   never consulted. */
function refLifetime(p){
  const accM = refAccMonths(p), total = Math.max(1, mo(p.ageNow, p.ageDie));
  const out = [p.A0];
  let W = p.A0;
  for(let t = 0; t < total; t++){
    const f = refIncome(p, t) - refSpend(p, t);
    if(t < accM) W = W * (1 + p.rm) + f;
    else { W += f; W *= (1 + p.rm); }
    out.push(W);
  }
  return out;
}

// Textbook annuity-due / perpetuity-due, the third formulation. Used on plans
// with no pension, so the net draw is the full retirement expense throughout.
function refClosedForm(p){
  const n = mo(p.ageRetire, p.ageDie), rm = p.rm;
  if(p.mode === 'rich') return rm > 0 ? p.Xr * (1 + rm) / rm : Infinity;
  const annuity = rm === 0 ? p.Xr * n : p.Xr * (1 - Math.pow(1 + rm, -n)) / rm * (1 + rm);
  return p.mode === 'legacy' ? annuity + p.legacy / Math.pow(1 + rm, n) : annuity;
}

/* ── Steps 8, 9 and 12: the spread of outcomes ──────────────────────────────
   The page reads every percentile off ONE standard normal factor per horizon
   and writes each term's conditional mean in closed form from running sums.
   The replay writes the same thing as textbook Gaussian conditioning: for each
   term, the covariance of its log with the factor, over the factor's
   variance, is the regression slope, and what that slope leaves unexplained is
   the residual variance, half of which a lognormal's mean adds back:

     E[e^X | L = l] = exp(E X + Cov(X, L) / Var L * l + (Var X - Cov(X, L)^2 / Var L) / 2)

   The weights are written differently too. The page carries the expected
   balance forward and discounts it month by month; the replay takes the money
   at stake over month j, in today's value, as the present value of every
   amount landed by then, u(j) = sum over k <= j of a(k) / (1 + rm)^k, which
   is the same number only if both readings of step 8 are right. The normal
   distribution is the replay's own: the density integrated by Simpson's rule
   and inverted by bisection, where the page uses rational approximations. */
function refPhi(x){
  if(x < 0) return 1 - refPhi(-x);
  if(x > 12) return 1;
  const n = 2000, h = x / n, f = t => Math.exp(-t * t / 2);
  let s = f(0) + f(x);
  for(let k = 1; k < n; k++) s += (k % 2 ? 4 : 2) * f(k * h);
  return 0.5 + s * h / 3 / Math.sqrt(2 * Math.PI);
}
function refPhiInv(q){
  let lo = -12, hi = 12;
  for(let k = 0; k < 80; k++){ const m = (lo + hi) / 2; if(refPhi(m) < q) lo = m; else hi = m; }
  return (lo + hi) / 2;
}
const REF_BAND_Z = refPhiInv(0.9);

// u(j) for j < n: the present value of every amount landed by month j.
function refExposure(p, amounts, n){
  const u = [];
  let pv = 0;
  for(let j = 0; j < n; j++){ pv += (amounts[j] || 0) / Math.pow(1 + p.rm, j); u.push(pv); }
  return u;
}

/* The stream's value at month T when its own factor is at z standard
   deviations: each amount a(k), grown over months k..T-1, conditioned on
   L = sum over j < T of u(j) * eps(j), eps(j) the month's log return. */
function refStream(p, amounts, T, z){
  const mu = Math.log(1 + p.rr) / 12, v = p.sigma * p.sigma / 12;
  if(v === 0){
    let W = 0;
    for(let k = 0; k <= T; k++) W += (amounts[k] || 0) * Math.pow(1 + p.rm, T - k);
    return W;
  }
  const u = refExposure(p, amounts, T);
  const varL = v * u.reduce((s, x) => s + x * x, 0), l = z * Math.sqrt(varL);
  // cov(k) = v * (u(k) + ... + u(T-1)), built from the end backwards.
  const covFrom = new Array(T + 1).fill(0);
  for(let j = T - 1; j >= 0; j--) covFrom[j] = covFrom[j + 1] + v * u[j];
  let W = 0;
  for(let k = 0; k <= T; k++){
    const a = amounts[k] || 0;
    if(!a) continue;
    const cov = covFrom[k], m = T - k, slope = varL > 0 ? cov / varL : 0;
    W += a * Math.exp(mu * m + slope * l + (v * m - slope * cov) / 2);
  }
  return W;
}

// Section 1's stream, from the replay's own savings.
function refAccAmounts(p, n){
  const a = [p.A0];
  for(let t = 0; t < n; t++) a.push(refSavings(p, t));
  return a;
}
const refBandAt = (p, T, z) => refStream(p, refAccAmounts(p, T), T, z);

/* Step 12: the chance line at month T, the expected balance capped. */
function refChanceAt(p, T, chance){
  const det = refAccum(p, T);
  if(!(chance > 50 && p.sigma > 0) || T === 0) return det;
  return Math.min(det, refBandAt(p, T, -refPhiInv(chance / 100)));
}

/* Step 9, the requirement at factor score z, by the replay's BACKWARD walk on
   the conditional discount factors. The goal's terminal condition comes from
   the goal itself, as in refFan; the walk floors at zero, as refRequired does. */
function refRequiredAt(p, z){
  const ra = p.ageRetire, n = Math.max(1, mo(ra, refHorizon(p)));
  const draw = t => refRetired(p, ra + t / 12) - refPension(p, ra + t / 12);
  let target = p.mode === 'legacy' ? Math.max(0, p.legacy) : 0;
  if(p.mode === 'rich'){
    const net = refRetired(p, refHorizon(p)) - refPension(p, refHorizon(p));
    target = net <= 0 ? 0 : (p.rm > 0 ? net * (1 + p.rm) / p.rm : Infinity);
  }
  if(!isFinite(target)) return Infinity;
  const expected = refRequired(p, ra);
  const mu = Math.log(1 + p.rr) / 12, v = p.sigma * p.sigma / 12;
  const amounts = [];
  for(let t = 0; t < n; t++) amounts.push(-draw(t));
  amounts[0] += expected;
  const u = refExposure(p, amounts, n);
  const varL = v * u.reduce((s, x) => s + x * x, 0), l = z * Math.sqrt(varL);
  // D(t) = E[1 / G(0, t) | L = l], the log of 1 / G(0, t) being -sum eps(j).
  const D = [1];
  let cov = 0;
  for(let t = 1; t <= n; t++){
    cov += v * u[t - 1];
    const slope = varL > 0 ? cov / varL : 0;
    D.push(Math.exp(-mu * t - slope * l + (v * t - slope * cov) / 2));
  }
  let W = target * D[n];
  for(let t = n - 1; t >= 0; t--){
    W += draw(t) * D[t];
    if(W < 0) W = 0;
  }
  return W;
}

/* The cashflow band: the pot the plan reaches by the slider age (the
   expected line's, or the chance line's), then the replay's own flows. */
function refFanEdges(p, chance){
  const accM = refAccMonths(p), total = Math.max(1, mo(p.ageNow, p.ageDie));
  if(accM >= total) return null;
  const line = refLifetime(p);
  const pot = refChanceAt(p, accM, chance);
  const amounts = [];
  for(let t = accM; t < total; t++) amounts.push(refIncome(p, t) - refSpend(p, t));
  amounts[0] += pot;
  const years = Math.max(1, Math.round(total / 12)), start = Math.floor(accM / 12);
  const edges = {p10: [], p90: []};
  for(let y = start; y <= years; y++){
    const at = Math.min(y * 12, total);
    if(at <= accM){ const v = refChanceAt(p, at, chance); edges.p10.push(v); edges.p90.push(v); continue; }
    // The balance at T is read before that month's draw comes out.
    const before = amounts.slice(0, at - accM);
    edges.p10.push(refStream(p, before, at - accM, -REF_BAND_Z));
    edges.p90.push(refStream(p, before, at - accM, REF_BAND_Z));
  }
  return {edges, start, years, line, pot};
}

/* The card, from the replay's requirement: the chance a pot W lasts is the
   probability the factor lands where the requirement is at or below W. */
function refSuccess(p, W){
  if(p.sigma === 0) return W >= refRequired(p, p.ageRetire) - 1e-6 ? 1 : 0;
  if(!(W >= refRequiredAt(p, 8))) return 0;
  if(W >= refRequiredAt(p, -8)) return 1;
  let lo = -8, hi = 8;
  for(let k = 0; k < 70; k++){ const m = (lo + hi) / 2; if(refRequiredAt(p, m) <= W) hi = m; else lo = m; }
  return 1 - refPhi(hi);
}

/* An honest Monte Carlo, the replay's own: a seeded LCG feeding Box-Muller,
   nothing borrowed from the page. Step 8 is an approximation, and this is
   what says how good: the percentiles it reads off one factor against the
   ones thousands of real futures give. */
function refSimulate(p, nPaths, seed){
  let s = seed >>> 0;
  const unif = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return (s + 0.5) / 4294967296; };
  const normal = () => Math.sqrt(-2 * Math.log(unif())) * Math.cos(2 * Math.PI * unif());
  const mu = Math.log(1 + p.rr) / 12, sd = p.sigma * Math.sqrt(1 / 12);
  const total = Math.max(1, mo(p.ageNow, p.ageDie)), years = Math.max(1, Math.round(total / 12));
  const ra = p.ageRetire, n = Math.max(1, mo(ra, refHorizon(p)));
  const draw = t => refRetired(p, ra + t / 12) - refPension(p, ra + t / 12);
  let target = p.mode === 'legacy' ? Math.max(0, p.legacy) : 0;
  if(p.mode === 'rich'){
    const net = refRetired(p, refHorizon(p)) - refPension(p, refHorizon(p));
    target = net <= 0 ? 0 : net * (1 + p.rm) / p.rm;
  }
  const sav = [];
  for(let t = 0; t < years * 12; t++) sav.push(refSavings(p, t));
  const acc = Array.from({length: years + 1}, () => []), pots = [];
  for(let k = 0; k < nPaths; k++){
    let W = p.A0;
    acc[0].push(W);
    for(let t = 0; t < years * 12; t++){
      W = W * Math.exp(mu + sd * normal()) + sav[t];
      if((t + 1) % 12 === 0) acc[(t + 1) / 12].push(W);
    }
    // The requirement on a fresh future, by the backward walk.
    const g = [];
    for(let t = 0; t < n; t++) g.push(Math.exp(mu + sd * normal()));
    let R = target;
    for(let t = n - 1; t >= 0; t--){ R = R / g[t] + draw(t); if(R < 0) R = 0; }
    pots.push(R);
  }
  acc.forEach(c => c.sort((a, b) => a - b));
  pots.sort((a, b) => a - b);
  const at = (c, q) => c[Math.min(c.length - 1, Math.max(0, Math.ceil(q * c.length) - 1))];
  return {
    years,
    band: q => acc.map(c => at(c, q)),
    potAt: q => at(pots, q),
    success: W => pots.filter(x => x <= W).length / pots.length
  };
}

/* ── DRIVE THE PAGE ────────────────────────────────────────────────────── */

const browser = await chromium.launch({args: ['--allow-file-access-from-files']});
const page = await browser.newPage();
const pageErrors = [];
page.on('pageerror', e => { pageErrors.push(e.message); console.log('PAGEERROR:', e.message); });
page.on('console', m => { if(m.type() === 'error') pageErrors.push(m.text()); });
await page.route('**/*', route => {
  const url = route.request().url();
  if(url.startsWith('file://')) return route.continue();
  if(/chart\.umd/.test(url)) return route.fulfill({contentType: 'application/javascript', body: CHART_STUB});
  if(/fonts\.googleapis|fonts\.gstatic/.test(url)) return route.fulfill({contentType: 'text/css', body: '/* stub */'});
  return route.fulfill({contentType: 'application/javascript', body: '/* stub */'});
});
// The guided tour opens itself on a first visit and its backdrop intercepts
// every click, so mark it seen before anything loads.
await page.addInitScript(() => {
  try { localStorage.setItem('ff-tour-v4-seen', '1'); localStorage.setItem('ff-tour-v6-seen', '1'); } catch(_e){}
});
await page.goto(PAGE, {waitUntil: 'load'});
await page.waitForFunction(() => !!window.__FF, null, {timeout: 10000});
await page.waitForTimeout(250);

// Run the page engine with an arbitrary UI object, without touching the DOM.
const engine = (ui, expr) => page.evaluate(
  ({u, e}) => {
    const F = window.__FF;
    const full = Object.assign({}, F.UI_DEFAULTS, u);
    const P = F.buildParams(full);
    // eslint-disable-next-line no-new-func
    return Function('F', 'P', 'ui', 'return (' + e + ');')(F, P, full);
  },
  {u: ui, e: expr}
);

const DEFAULTS = await page.evaluate(() => window.__FF.UI_DEFAULTS);
const base = Object.assign({}, DEFAULTS, {savingsMode: 'savings'});

console.log('\n── Required pot ──');

// F1: Just Die, against the backward recursion AND the closed form.
{
  const ui = Object.assign({}, base, {mode: 'die'});
  const p = refParams(ui);
  const got = await engine(ui, 'F.requiredPot(P, P.ageRetire)');
  check('F1 Just Die pot matches the backward recursion',
    close(got, refRequired(p, p.ageRetire), 0.01),
    `page ${got.toFixed(2)} vs replay ${refRequired(p, p.ageRetire).toFixed(2)}`);
  check('F1b Just Die pot matches the closed-form annuity-due',
    close(got, refClosedForm(p), 0.01),
    `closed form ${refClosedForm(p).toFixed(2)}`);
}

// F2: Die Rich, against the closed-form perpetuity-due.
{
  const ui = Object.assign({}, base, {mode: 'rich'});
  const p = refParams(ui);
  const got = await engine(ui, 'F.requiredPot(P, P.ageRetire)');
  check('F2 Die Rich pot matches the perpetuity-due closed form',
    close(got, refClosedForm(p), 0.01),
    `page ${got.toFixed(2)} vs closed form ${refClosedForm(p).toFixed(2)}`);
  // At exactly that pot the real balance must be flat for ever.
  const flat = refForward(p, got, p.ageRetire, 120).terminal;
  check('F2b at the Die Rich pot the real balance is unchanged at age 120',
    close(flat, got, Math.max(1, got * 1e-6)),
    `start ${got.toFixed(0)}, age 120 ${flat.toFixed(0)}`);
}

// F3: Leave a Legacy decomposes into the Just Die pot plus a discounted bequest.
{
  const ui = Object.assign({}, base, {mode: 'legacy', legacy: 500000});
  const p = refParams(ui);
  const got = await engine(ui, 'F.requiredPot(P, P.ageRetire)');
  const die = refRequired(refParams(Object.assign({}, ui, {mode: 'die'})), p.ageRetire);
  const n = mo(p.ageRetire, p.ageDie);
  check('F3 Legacy pot equals the Just Die pot plus the discounted bequest',
    close(got, die + p.legacy / Math.pow(1 + p.rm, n), 0.01),
    `page ${got.toFixed(2)} vs replay ${(die + p.legacy / Math.pow(1 + p.rm, n)).toFixed(2)}`);
  const term = refForward(p, got, p.ageRetire, p.ageDie).terminal;
  check('F3b the Legacy pot actually leaves the bequest behind', close(term, 500000, 1),
    `terminal ${term.toFixed(2)}`);
}

// F4: the zero-real-return edge case has to hit the exact limit, not a NaN.
{
  const ui = Object.assign({}, base, {mode: 'die', ret: 2.5, inflation: 2.5});
  const p = refParams(ui);
  const got = await engine(ui, 'F.requiredPot(P, P.ageRetire)');
  const n = mo(p.ageRetire, p.ageDie);
  check('F4 at a zero real return the pot is exactly spending times months',
    close(got, p.Xr * n, 0.01), `page ${got.toFixed(2)} vs Xr*n ${(p.Xr * n).toFixed(2)}`);
}

// F5: a negative real return is fatal for Die Rich and fine for Just Die.
{
  const ui = Object.assign({}, base, {mode: 'rich', ret: 2, inflation: 4});
  const got = await engine(ui, 'F.requiredPot(P, P.ageRetire)');
  check('F5 Die Rich is impossible below inflation', got === Infinity || got === null,
    `got ${got}`);
  const die = await engine(Object.assign({}, ui, {mode: 'die'}), 'F.requiredPot(P, P.ageRetire)');
  const p = refParams(Object.assign({}, ui, {mode: 'die'}));
  check('F5b Just Die still has a finite answer below inflation',
    isFinite(die) && close(die, refRequired(p, p.ageRetire), 0.01),
    `page ${Number(die).toFixed(2)} vs replay ${refRequired(p, p.ageRetire).toFixed(2)}`);
}

// F6: forward simulation from the solved pot must never dip below zero and must
//     land on the terminal condition. This closes the loop on the affine pass.
for(const mode of ['die', 'legacy', 'rich']){
  const ui = Object.assign({}, base, {mode});
  const p6 = refParams(ui);
  const W6 = await engine(ui, 'F.requiredPot(P, P.ageRetire)');
  const res = Object.assign({W: W6},
    refForward(p6, W6, p6.ageRetire, refHorizon(p6)));
  check(`F6 ${mode}: the solved pot never dips below zero`, res.min >= -1e-6,
    `min ${res.min.toFixed(4)}`);
}

console.log('\n── Pension bridge ──');

// F7: a pension bigger than the spending means the pot only has to cover the
//     BRIDGE years. The terminal condition goes slack and the never-negative
//     constraint binds instead, which is the case closed forms get wrong.
{
  const ui = Object.assign({}, base, {
    mode: 'die', pensionOn: true, pensionStartAge: 70, pensionAmount: 90000
  });
  const p = refParams(ui);
  const got = await engine(ui, 'F.requiredPot(P, P.ageRetire)');
  check('F7 pension bridge pot matches the backward recursion',
    close(got, refRequired(p, p.ageRetire), 0.01),
    `page ${got.toFixed(2)} vs replay ${refRequired(p, p.ageRetire).toFixed(2)}`);
  const term = refForward(p, got, p.ageRetire, p.ageDie).terminal;
  check('F7b with a surplus pension the plan ends with money left over, not at zero',
    term > 1000, `terminal ${term.toFixed(0)}`);
  const naive = refClosedForm(p);
  check('F7c and that pot is well below the no-pension annuity', got < naive * 0.6,
    `bridge ${got.toFixed(0)} vs full annuity ${naive.toFixed(0)}`);
}

// F8: Die Rich with a pension that starts AFTER retirement. The pot is meant to
//     fall through the bridge and then hold for ever. The old "horizon balance
//     >= starting pot" rule rejected exactly this, so it is pinned here.
{
  const ui = Object.assign({}, base, {
    mode: 'rich', pensionOn: true, pensionStartAge: 70, pensionAmount: 20000
  });
  const p = refParams(ui);
  const got = await engine(ui, 'F.requiredPot(P, P.ageRetire)');
  check('F8 Die Rich with a pension bridge matches perpetuity plus backward bridge',
    close(got, refRequired(p, p.ageRetire), 0.01),
    `page ${got.toFixed(2)} vs replay ${refRequired(p, p.ageRetire).toFixed(2)}`);
  const fwd8 = refForward(p, got, p.ageRetire, 130);
  const r = {W: got, at120: fwd8.path[Math.round((120 - p.ageRetire) * 12)],
             terminal: fwd8.terminal, min: fwd8.min};
  check('F8b the pot dips through the bridge and is still solvent a decade past 120',
    r.at120 < r.W && r.terminal > 0 && r.min >= -1e-6,
    `start ${r.W.toFixed(0)}, age 120 ${r.at120.toFixed(0)}, age 130 ${r.terminal.toFixed(0)}`);
}

console.log('\n── Accumulation and the crossing ──');

// F9: the month loop against a closed-form growing-annuity future value.
for(const savingsMode of ['savings', 'income']){
  const ui = Object.assign({}, base, {savingsMode, savings: savingsMode === 'income' ? 90000 : 30000});
  const p = refParams(ui);
  const n = mo(p.ageNow, p.ageRetire);
  const got = await engine(ui, `F.accumulate(P, ${n})[${n}]`);
  check(`F9 ${savingsMode} accumulation matches the closed-form future value`,
    close(got, refAccum(p, n), Math.max(1, Math.abs(refAccum(p, n)) * 1e-9)),
    `page ${got.toFixed(2)} vs replay ${refAccum(p, n).toFixed(2)}`);
}

// F10: brute-force the crossing month by month with the replay's own pot.
{
  const ui = Object.assign({}, base, {mode: 'die'});
  const p = refParams(ui);
  const got = await engine(ui, 'F.solveFreedomAge(P)');
  const n = mo(p.ageNow, p.ageDie);
  let refAge = null;
  for(let t = 0; t <= n; t++){
    const age = p.ageNow + t / 12;
    if(refAccum(p, t) >= refRequired(p, age) - 1e-6){ refAge = age; break; }
  }
  check('F10 the freedom age matches a brute-force month-by-month scan',
    refAge !== null && got !== null && close(got, refAge, 1 / 24),
    `page ${got === null ? 'never' : got.toFixed(4)} vs replay ${refAge === null ? 'never' : refAge.toFixed(4)}`);
}

// F11: the two curves really do cross once, in the right directions.
{
  const ui = Object.assign({}, base, {mode: 'die'});
  const shape = await engine(ui, `(function(){
    var accN = [], need = [], y, n = Math.round((P.ageDie - P.ageNow));
    var acc = F.accumulate(P, n * 12);
    for(y = 0; y <= n; y++){ accN.push(acc[y * 12]); need.push(F.requiredPot(P, P.ageNow + y)); }
    var accUp = true, needDown = true;
    for(y = 1; y <= n; y++){
      if(accN[y] < accN[y-1] - 1e-6) accUp = false;
      if(need[y] > need[y-1] + 1e-6) needDown = false;
    }
    return {accUp: accUp, needDown: needDown, firstNeed: need[0], lastNeed: need[n]};
  })()`);
  check('F11 accumulated never falls and the required pot never rises, so the crossing is unique',
    shape.accUp && shape.needDown,
    `accumulated rising: ${shape.accUp}, required falling: ${shape.needDown}`);
}

console.log('\n── The spread of outcomes ──');

// F12: zero volatility has to collapse the whole spread exactly, and the band
//      has to wrap the line it is drawn around: the ACCUMULATION, not the
//      drawdown, because section 1 never withdraws.
{
  const ui = Object.assign({}, base, {std: 0});
  const r = await engine(ui, `(function(){
    var mc = F.accumBands(P);
    var acc = F.accumulationSeries(P).balance;
    var years = mc.years, worst = 0, y;
    for(y = 0; y <= years; y++){
      worst = Math.max(worst,
        Math.abs(mc.bands.p10[y] - acc[y * 12]),
        Math.abs(mc.bands.p90[y] - acc[y * 12]),
        Math.abs(mc.bands.p50[y] - acc[y * 12]));
    }
    var reqs = F.potRequirements(P), need = F.requiredPot(P, P.ageRetire);
    return {worst: worst, conf: reqs.atConfidence(90) - need, conf55: reqs.atConfidence(55) - need,
            above: reqs.successAt(need + 1), below: reqs.successAt(need - 1)};
  })()`);
  check('F12 at zero volatility every percentile equals the deterministic accumulation',
    r.worst < 1e-6, `largest gap ${r.worst.toExponential(2)}`);
  check('F12b and every confidence level needs the expected pot, which either lasts or does not',
    Math.abs(r.conf) < 1e-6 && Math.abs(r.conf55) < 1e-6 && r.above === 1 && r.below === 0,
    `gaps ${r.conf.toExponential(1)} / ${r.conf55.toExponential(1)}, chance ${r.below} below and ${r.above} above`);
}

// F13: the band against the replay's Gaussian conditioning, year by year, on
//      plans that stress the weights: savings that grow, a net income that
//      goes negative, a stage that stops the saving, no assets at all, and a
//      lump sum with nothing added, where the one factor is the whole return
//      and the band is the exact lognormal percentile.
{
  const plans = {
    'defaults': {},
    'net income, a costly stage': {savingsMode: 'income', savings: 70000, expenseMode: 'detailed',
      stages: [{name: 'Kids', from: 35, to: 55, amount: 160, period: 'pct'}]},
    'nothing invested yet': {assets: 0},
    'a volatile portfolio': {std: 30, ret: 11},
    'a lump sum, nothing added': {savings: 0, assets: 250000}
  };
  const bad = [];
  for(const [name, over] of Object.entries(plans)){
    const ui = Object.assign({}, base, over), p = refParams(ui);
    const pg = await engine(ui, 'F.accumBands(P)');
    for(let y = 0; y <= pg.years; y += 1){
      const lo = refBandAt(p, y * 12, -REF_BAND_Z), hi = refBandAt(p, y * 12, REF_BAND_Z);
      const w = Math.max(Math.abs(pg.bands.p10[y] - lo), Math.abs(pg.bands.p90[y] - hi)) / Math.max(1, Math.abs(hi));
      if(!(w < 1e-9)){ bad.push(`${name}, year ${y} (${w.toExponential(1)})`); break; }
    }
  }
  check(`F13 the section 1 band is the replay's, year by year, on ${Object.keys(plans).length} plans`,
    bad.length === 0, bad.join(', ') || 'agrees to 1e-9 everywhere');
  const ui = Object.assign({}, base, plans['a lump sum, nothing added']), p = refParams(ui);
  const pg = await engine(ui, 'F.accumBands(P)');
  const mu = Math.log(1 + p.rr) / 12, s = p.sigma * Math.sqrt(1 / 12);
  let worst = 0;
  for(let y = 1; y <= pg.years; y++){
    const T = y * 12, z = REF_BAND_Z * s * Math.sqrt(T);
    worst = Math.max(worst, Math.abs(pg.bands.p10[y] / (p.A0 * Math.exp(mu * T - z)) - 1),
                            Math.abs(pg.bands.p90[y] / (p.A0 * Math.exp(mu * T + z)) - 1));
  }
  check('F13b a lump sum with nothing added gets the exact lognormal percentiles',
    worst < 1e-9, `worst relative gap ${worst.toExponential(1)}`);
  const again = await engine(Object.assign({}, base), 'JSON.stringify([F.accumBands(P), F.potRequirements(P).atConfidence(90)])');
  const once = await engine(Object.assign({}, base), 'JSON.stringify([F.accumBands(P), F.potRequirements(P).atConfidence(90)])');
  check('F13c nothing is random: every run gives the same band and the same pot', again === once);
}

// F14: the card. Success must never fall as the pot grows, the confidence pot
//      must be exactly the pot that succeeds that often, and both must be the
//      replay's, which walks the requirement BACKWARDS on its own conditional
//      discount factors and inverts its own normal distribution.
{
  const ui = Object.assign({}, base);
  const r = await engine(ui, `(function(){
    var reqs = F.potRequirements(P);
    var need = F.requiredPot(P, P.ageRetire), k, prev = -1, ok = true, rates = [];
    for(k = 0; k <= 20; k++){
      var s = reqs.successAt(need * k / 10);
      rates.push(s);
      if(s < prev - 1e-12) ok = false;
      prev = s;
    }
    var inv = 0;
    [55, 75, 90, 95, 99].forEach(function(c){ inv = Math.max(inv, Math.abs(reqs.successAt(reqs.atConfidence(c)) - c / 100)); });
    return {ok: ok, first: rates[0], last: rates[rates.length - 1], need: need,
            atNeed: reqs.successAt(need), conf: reqs.atConfidence(90), inv: inv,
            at15: reqs.successAt(need * 1.15)};
  })()`);
  check('F14 success probability is monotone in the pot', r.ok,
    `from ${(r.first * 100).toFixed(0)}% to ${(r.last * 100).toFixed(0)}%`);
  check('F14b the confidence pot succeeds exactly as often as asked, at every level',
    r.inv < 1e-6, `worst gap ${r.inv.toExponential(1)}`);
  check('F14c and it is larger than the expected-return pot, which is near a coin flip',
    r.conf > r.need && r.atNeed > 0.35 && r.atNeed < 0.75,
    `confidence pot ${r.conf.toFixed(0)} over ${r.need.toFixed(0)}, success at the amount needed ${(r.atNeed * 100).toFixed(1)}%`);
  const p = refParams(ui);
  const want = refRequiredAt(p, -refPhiInv(0.9));
  const sAt = refSuccess(p, r.need), s15 = refSuccess(p, r.need * 1.15);
  check('F14d the confidence pot and the chance are the replay\'s',
    Math.abs(r.conf / want - 1) < 1e-7 && Math.abs(r.atNeed - sAt) < 1e-6 && Math.abs(r.at15 - s15) < 1e-6,
    `pot ${r.conf.toFixed(2)} vs ${want.toFixed(2)}, chance ${r.atNeed.toFixed(6)} vs ${sAt.toFixed(6)}, ${r.at15.toFixed(6)} vs ${s15.toFixed(6)}`);
}

// F14e: the requirement against the replay on goals and incomes that bend it:
//       a bequest, Die Rich on a frozen pension that starts after you stop, a
//       stage still running at the horizon, and Detailed Money in.
{
  const plans = {
    'Leave a Legacy': {mode: 'legacy', legacy: 750000},
    'Die Rich, frozen pension after the bridge': {mode: 'rich', pensionOn: true, pensionStartAge: 67,
      pensionAmount: 20000, pensionIndexed: false, ret: 8},
    'Just Die, an indexed pension': {pensionOn: true, pensionStartAge: 62, pensionAmount: 25000},
    'a stage in retirement': {expenseMode: 'detailed', stages: [{name: 'Travel', from: 60, to: 70, amount: 140, period: 'pct'}]},
    'Detailed Money in, a part-time stage kept': {incomeMode: 'detailed',
      inStages: [{name: 'Part time', from: 55, to: 65, amount: 20000, period: 'yearly', growth: 2.5, keeps: true}]}
  };
  const bad = [];
  for(const [name, over] of Object.entries(plans)){
    const ui = Object.assign({}, base, {ageRetire: 55}, over), p = refParams(ui);
    const r = await engine(ui, `(function(){
      var q = F.potRequirements(P), need = F.requiredPot(P, P.ageRetire);
      return {c90: q.atConfidence(90), c60: q.atConfidence(60), s: q.successAt(need * 1.1)};
    })()`);
    const c90 = refRequiredAt(p, -refPhiInv(0.9)), c60 = refRequiredAt(p, -refPhiInv(0.6));
    const s = refSuccess(p, refRequired(p, p.ageRetire) * 1.1);
    const w = Math.max(Math.abs(r.c90 / c90 - 1), Math.abs(r.c60 / c60 - 1));
    if(!(w < 1e-7) || !(Math.abs(r.s - s) < 1e-6)) bad.push(`${name}: pot ${w.toExponential(1)}, chance ${r.s.toFixed(5)} vs ${s.toFixed(5)}`);
  }
  check(`F14e the requirement is the replay's on ${Object.keys(plans).length} goals and incomes`,
    bad.length === 0, bad.join('; ') || 'agrees everywhere');
}

// F15: how good the approximation is. Step 8 claims a confidence pot within
//      about 1% and a chance within about a point of what thousands of futures
//      give. The replay simulates 4,000 of its own and holds the page to a
//      little more than that, sampling noise included.
{
  const plans = {
    'defaults at 47': {ageRetire: 47},
    'Leave a Legacy at 50': {mode: 'legacy', legacy: 500000, ageRetire: 50},
    'Die Rich at 55, a volatile portfolio': {mode: 'rich', std: 22, ret: 10, ageRetire: 55},
    'net income with a pension at 60': {savingsMode: 'income', savings: 110000, ageRetire: 60,
      pensionOn: true, pensionStartAge: 67, pensionAmount: 25000}
  };
  const bad = [], seen = [];
  let k = 0;
  for(const [name, over] of Object.entries(plans)){
    const ui = Object.assign({}, base, over), p = refParams(ui);
    const mc = refSimulate(p, 4000, 9001 + k++);
    const r = await engine(ui, `(function(){
      var q = F.potRequirements(P), b = F.accumBands(P), need = F.requiredPot(P, P.ageRetire);
      return {c90: q.atConfidence(90), c75: q.atConfidence(75), s: q.successAt(need), s20: q.successAt(need * 1.2),
              need: need, p10: b.bands.p10, p90: b.bands.p90};
    })()`);
    const potGap = Math.max(Math.abs(r.c90 / mc.potAt(0.9) - 1), Math.abs(r.c75 / mc.potAt(0.75) - 1));
    const chanceGap = Math.max(Math.abs(r.s - mc.success(r.need)), Math.abs(r.s20 - mc.success(r.need * 1.2)));
    let bandGap = 0;
    const lo = mc.band(0.1), hi = mc.band(0.9);
    for(const y of [5, 10, 20, 30]) if(y <= mc.years)
      bandGap = Math.max(bandGap, Math.abs(r.p10[y] / lo[y] - 1), Math.abs(r.p90[y] / hi[y] - 1));
    seen.push(`${name}: pot ${(potGap * 100).toFixed(1)}%, chance ${(chanceGap * 100).toFixed(1)} pts, band ${(bandGap * 100).toFixed(1)}%`);
    if(!(potGap < 0.035 && chanceGap < 0.03 && bandGap < 0.05)) bad.push(seen[seen.length - 1]);
  }
  check('F15 against 4,000 simulated futures: pot within 3.5%, chance within 3 points, band within 5%',
    bad.length === 0, (bad.length ? bad : seen).join('; '));
}

console.log('\n── Ticker statistics ──');

// F17: a synthetic series with a known closed-form answer.
{
  const r = await engine(base, `(function(){
    // 10 years of a perfectly smooth 10% a year, 252 steps a year.
    var dates = [], prices = [], p = 100, i;
    var step = Math.pow(1.10, 1 / 252);
    var d = new Date(Date.UTC(2010, 0, 1));
    for(i = 0; i < 2521; i++){
      dates.push(d.toISOString().slice(0, 10));
      prices.push(p);
      p *= step;
      d = new Date(d.getTime() + 365.25 / 252 * 86400000);
    }
    var smooth = F.tickerStats(dates, prices);
    // Same series with one 30% crash in the middle.
    var crashed = prices.slice();
    for(i = 1260; i < crashed.length; i++) crashed[i] *= 0.70;
    var withCrash = F.tickerStats(dates, crashed);
    return {smooth: smooth, crash: withCrash};
  })()`);
  check('F17 a smooth 10% series measures as 10% a year',
    Math.abs(r.smooth.cagr - 10) < 0.05, `got ${r.smooth.cagr.toFixed(3)}%`);
  check('F17b with no volatility',
    Math.abs(r.smooth.std) < 1e-6, `got ${r.smooth.std.toExponential(2)}%`);
  // A single gap down leaves the compound return over ten years lower and the
  // volatility higher. Those are the only two figures the engine takes now, and
  // the pair of them is what a deleted drawdown field used to sit beside.
  check('F17c one 30% gap down lowers the measured return',
    r.crash.cagr < r.smooth.cagr - 2, `smooth ${r.smooth.cagr.toFixed(2)}% vs crashed ${r.crash.cagr.toFixed(2)}%`);
  check('F17d and raises the measured volatility',
    r.crash.std > r.smooth.std + 1, `smooth ${r.smooth.std.toFixed(2)}% vs crashed ${r.crash.std.toFixed(2)}%`);
  check('F17e no drawdown figure is reported, because no field takes one',
    !('mdd' in r.smooth), Object.keys(r.smooth).join(','));
  const tiny = await engine(base, 'F.tickerStats(["2020-01-01","2020-01-02"], [100, 101])');
  check('F17f a series too short to measure returns null', tiny === null, `got ${JSON.stringify(tiny)}`);
}

console.log('\n── Feasibility ──');

// F18: the wording the tool promises, and the remedies it offers.
{
  const broke = Object.assign({}, base, {savings: 0, assets: 0});
  const d = await page.evaluate(u =>
    window.__FF.diagnose(Object.assign({}, window.__FF.UI_DEFAULTS, u)), broke);
  check('F18 with no savings and no assets the plan is declared impossible',
    d.status === 'impossible', `status ${d.status}`);
  check('F18b and says so in the promised words',
    /never reach financial freedom/i.test(d.message || ''), d.message);
  check('F18c and offers at least one way out', (d.remedies || []).length > 0,
    `${(d.remedies || []).length} remedies`);
}

// F19: every remedy must actually flip the verdict when applied.
{
  const hard = Object.assign({}, base, {savings: 6000, assets: 0});
  const r = await page.evaluate(u => {
    const F = window.__FF;
    const ui = Object.assign({}, F.UI_DEFAULTS, u);
    const out = {before: F.diagnose(ui).status, checks: []};
    // Retire later is the one remedy that is a statement about the plan rather
    // than a change to an input, so it is verified separately below.
    const rem = F.solveRemedies(ui);
    out.remedies = rem.map(x => x.key);
    // Apply each lever slightly past the quoted point and re-diagnose.
    const P = F.buildParams(ui);
    const n = F.months(P.ageNow, P.ageRetire);
    const need = F.requiredPot(P, P.ageRetire);
    const at0 = F.accumulate(F.buildParams(Object.assign({}, ui, {savings: 0})), n)[n];
    const at1 = F.accumulate(F.buildParams(Object.assign({}, ui, {savings: 1})), n)[n];
    const solved = (need - at0) / (at1 - at0);
    out.checks.push({
      key: 'save',
      ok: F.buildParams(Object.assign({}, ui, {savings: solved * 1.0001})) &&
          F.accumulate(F.buildParams(Object.assign({}, ui, {savings: solved * 1.0001})), n)[n] >= need
    });
    return out;
  }, hard);
  check('F19 the solved savings level does reach the amount needed',
    r.checks.every(c => c.ok), JSON.stringify(r.checks));
  check('F19b a struggling plan is offered the levers that exist',
    r.remedies.length > 0, r.remedies.join(', '));
}

// F19c: a remedy has to be advice someone could act on. With no savings at all
//       the spend-less bisection used to land on "cut spending to 0% of today,
//       about $0 a month", which is true and useless.
{
  const r = await page.evaluate(() => {
    const F = window.__FF;
    const mk = u => F.solveRemedies(Object.assign({}, F.UI_DEFAULTS, u));
    return {
      broke: mk({savings: 0, assets: 0}).map(x => ({k: x.key, t: x.text})),
      tight: mk({savings: 6000, assets: 0}).map(x => x.key)
    };
  });
  const zeroSpend = r.broke.find(x => x.k === 'spend');
  check('F19c a spend-less remedy is never offered at an unlivable level',
    !zeroSpend, zeroSpend ? zeroSpend.t : 'not offered when nothing would help');
  check('F19d but a plan that is merely tight still gets the full set of levers',
    r.tight.includes('save') && r.tight.includes('spend') &&
    r.tight.includes('return') && r.tight.includes('later'),
    r.tight.join(', '));
}

// F19e: a crossing inside the final year is real freedom and must not be
//       reported as impossible. The search used to exclude the whole last year
//       rather than the degenerate final month, so a plan funded from 89y3m to
//       90 was declared mathematically impossible and handed remedies.
{
  const r = await page.evaluate(() => {
    const F = window.__FF;
    const ui = Object.assign({}, F.UI_DEFAULTS,
      {ageNow: 88, ageRetire: 89, ageDie: 90, assets: 0, savings: 36000, std: 0});
    const P = F.buildParams(ui);
    const n = F.months(P.ageNow, P.ageDie), acc = F.accumulate(P, n);
    let brute = null;
    for(let t = 0; t < n; t++){
      const a = P.ageNow + t / 12;
      if(acc[t] >= F.requiredPot(P, a) - 1e-6){ brute = a; break; }
    }
    return {brute: brute, got: F.solveFreedomAge(P), status: F.diagnose(ui).status,
            needThere: brute == null ? null : F.requiredPot(P, brute)};
  });
  check('F19e a crossing inside the final year is found, not called impossible',
    r.got !== null && Math.abs(r.got - r.brute) < 1e-9 && r.status !== 'impossible',
    `brute ${r.brute}, page ${r.got}, status ${r.status}`);
  check('F19f and the requirement it clears there is a real one, not a rounding artefact',
    r.needThere > 1000, `required ${Number(r.needThere).toFixed(0)}`);
}

// F19g: both bisected remedies quote a rounded figure, and the rounding has to
//       fall on the safe side of the threshold they solved for. Rounding to
//       nearest put roughly half of them on the wrong side: "spend less" advised
//       a level that does not fund, "earn a higher return" understated the rate.
{
  const r = await page.evaluate(() => {
    const F = window.__FF;
    const fund = (ui, over) => {
      const p = F.buildParams(Object.assign({}, ui, over));
      const n = F.months(p.ageNow, p.ageRetire);
      return F.accumulate(p, n)[n] >= F.requiredPot(p, p.ageRetire) - 1e-6;
    };
    let spendBad = 0, spendN = 0, retBad = 0, retN = 0, firstBad = null;
    for(let sav = 0; sav <= 40000; sav += 500){
      const ui = Object.assign({}, F.UI_DEFAULTS, {savings: sav, assets: 0});
      const rem = F.solveRemedies(ui);
      const sp = rem.find(x => x.key === 'spend'), rt = rem.find(x => x.key === 'return');
      if(sp){
        spendN++;
        const pct = parseFloat(sp.text.match(/to ([\d.]+)%/)[1]);
        if(!fund(ui, {expense: F.UI_DEFAULTS.expense * pct / 100})){
          spendBad++; firstBad = firstBad || ('savings ' + sav + ': ' + sp.text);
        }
      }
      if(rt){
        retN++;
        const v = parseFloat(rt.text.match(/([\d.]+)% a year/)[1]);
        if(!fund(ui, {ret: v})){
          retBad++; firstBad = firstBad || ('savings ' + sav + ': ' + rt.text);
        }
      }
    }
    return {spendBad, spendN, retBad, retN, firstBad};
  });
  check('F19g every spend-less figure quoted actually funds the plan',
    r.spendBad === 0, `${r.spendBad} of ${r.spendN} wrong` + (r.firstBad ? ' e.g. ' + r.firstBad : ''));
  check('F19h every return figure quoted actually funds the plan',
    r.retBad === 0, `${r.retBad} of ${r.retN} wrong`);
}

// F20: Die Rich below inflation gets its own explanation, not the generic one.
{
  const d = await page.evaluate(() =>
    window.__FF.diagnose(Object.assign({}, window.__FF.UI_DEFAULTS,
      {mode: 'rich', ret: 2, inflation: 4})));
  check('F20 Die Rich below inflation is called impossible', d.status === 'impossible',
    `status ${d.status}`);
  check('F20b and the reason names the real return, not the income',
    /real return/i.test(d.detail || ''), (d.detail || '').slice(0, 90));
}

// F21: already free is not a failure.
{
  const d = await page.evaluate(() =>
    window.__FF.diagnose(Object.assign({}, window.__FF.UI_DEFAULTS, {assets: 50000000})));
  check('F21 a large enough pot today reports already free', d.status === 'already',
    `status ${d.status}`);
}

/* F22: the only nonsense age left. The retirement age is a slider pinned
   between the other two, so it can no longer be out of order; a life
   expectancy before today still can be, and is an input error rather than an
   impossible plan. Both ENDS of the slider have to be ordinary answers, not
   errors: stopping today and never stopping are exactly the questions a
   sensitivity control is for. */
{
  const bad = await page.evaluate(() =>
    window.__FF.diagnose(Object.assign({}, window.__FF.UI_DEFAULTS, {ageNow: 60, ageDie: 50, ageRetire: 55})));
  const today = await page.evaluate(() =>
    window.__FF.diagnose(Object.assign({}, window.__FF.UI_DEFAULTS, {ageNow: 30, ageRetire: 30, ageDie: 90})));
  const never = await page.evaluate(() =>
    window.__FF.diagnose(Object.assign({}, window.__FF.UI_DEFAULTS, {ageNow: 30, ageRetire: 90, ageDie: 90})));
  check('F22 a life expectancy before today is an input error', bad.status === 'invalid', bad.message);
  check('F22b retiring at your age now is a real answer, not an error',
    today.status !== 'invalid', today.status + ': ' + (today.message || ''));
  check('F22c and so is never retiring at all',
    never.status !== 'invalid', never.status + ': ' + (never.message || ''));
}

console.log('\n── Page and presentation ──');

/* F47: what the reader sees having touched nothing. Today's money is the
   DEFAULT: the toggle reads Show in today's money and is on as the page loads,
   so the plotted balance is the engine's real figure, unscaled. Future's money
   is the opt-out. This block runs before anything below flips that toggle, so
   it reads the page as it loads. */
{
  const r = await page.evaluate(() => {
    const box = document.getElementById('showReal');
    const row = box && box.closest('.toggle-row');
    const path = window.__charts.find(c => c.data.datasets.some(d => d.label === 'Investment outcome'));
    const plotted = path.data.datasets.find(d => d.label === 'Investment outcome').data.map(p => p.y);
    const res = window.__FF.last;
    return {
      exists: !!box,
      oldGone: !document.getElementById('showNominal'),
      checked: box ? box.checked : null,
      defaulted: window.__FF.UI_DEFAULTS.showReal,
      label: row ? row.querySelector('.toggle-label').textContent.trim() : '',
      plottedLast: plotted[plotted.length - 1],
      realLast: res.acc[Math.min(res.years * 12, res.acc.length - 1)],
      yTitle: path.options.scales.y.title.text
    };
  });
  check('F47 the money toggle reads Show in today\u2019s money',
    r.exists && r.oldGone && /show in today['\u2019]s money/i.test(r.label), r.label);
  check('F47b and it is on arrival, so today\u2019s money is what you see first',
    r.checked === true && r.defaulted === true,
    `checked ${r.checked}, default ${r.defaulted}`);
  check('F47c so the plotted balance is the real figure, with no inflation factor',
    close(r.plottedLast, r.realLast, 0.01),
    `${r.plottedLast.toFixed(0)} plotted vs ${r.realLast.toFixed(0)} real`);
  /* The money mode is named in a currency-agnostic way: the tool draws in
     whatever currency the reader picked, so it cannot call it dollars. */
  check('F47d and the axis names which money that is, without naming a currency',
    /today['\u2019]s money/.test(r.yTitle) && !/dollar/i.test(r.yTitle), r.yTitle);
}

/* F48: the page is two boards now, and each figure has to sit with the
   question it answers. Section 1 never mentions a retirement age; section 2 is
   entirely about the one on the slider, and says which age that is on each of
   its cards. The confidence pot still has no card of its own but still rides
   under the probability it belongs to. */
{
  const r = await page.evaluate(() => {
    const lab = sel => Array.from(document.querySelectorAll(sel)).map(x => x.textContent.trim().replace(/\s*\?$/, ''));
    return {
      boards: Array.from(document.querySelectorAll('.board')).map(b => ({
        id: b.id,
        kicker: (b.querySelector('.board-kicker') || {}).textContent,
        heading: (b.querySelector('h2') || {}).textContent,
        cards: b.querySelectorAll('.metrics .metric').length,
        labels: lab('#' + b.id + ' .metrics .metric .label'),
        charts: b.querySelectorAll('.chart-card').length,
        tables: b.querySelectorAll('.detail-section').length
      })),
      card: !!document.getElementById('mConfPot'),
      succSub: document.getElementById('mSuccessSub').textContent,
      kickers: document.querySelectorAll('.board-kicker').length,
      ledes: document.querySelectorAll('.board-lede').length,
      sub1: document.getElementById('chart1Sub').textContent,
      sub2: document.getElementById('chart2Sub'),
      sub3: document.getElementById('chart3Sub'),
      canvases: Array.from(document.querySelectorAll('#boardCash canvas')).map(c => c.id),
      wraps: document.querySelectorAll('#boardCash .canvas-wrap').length
    };
  });
  const path = r.boards.find(b => b.id === 'boardPath') || {labels: []};
  const cash = r.boards.find(b => b.id === 'boardCash') || {labels: []};
  check('F48 the page is split into a Path to freedom board and a Cashflows board',
    r.boards.length === 2 && /path to freedom/i.test(path.heading || '') && /cashflows/i.test(cash.heading || ''),
    r.boards.map(b => b.id + ': ' + b.heading).join(' | '));
  check('F48b each board owns its own cards, and only one owns the table',
    path.cards === 3 && cash.cards === 4 && path.charts === 1 && cash.charts === 1 &&
    path.tables === 0 && cash.tables === 1,
    `path ${path.cards} cards / ${path.charts} charts / ${path.tables} tables, ` +
    `cash ${cash.cards} cards / ${cash.charts} charts / ${cash.tables} tables`);
  /* The flows and the balance they leave behind are ONE picture in one card,
     on one canvas: a separate balance card, with a second canvas and a second
     set of export buttons, is what used to let a year drift out of line
     between them. */
  check('F48b2 the cashflow flows and balance share one card, one wrap and one canvas',
    cash.charts === 1 && r.wraps === 1 && r.canvases.length === 1 && r.canvases[0] === 'ddChart' &&
    r.sub3 === null,
    `${r.wraps} wraps, canvases: ${r.canvases.join(', ') || 'none'}, old balance subtitle ${r.sub3 === null ? 'gone' : 'still there'}`);
  // The retirement age is seeded from the plan's freedom age, so read what the
  // slider actually holds rather than pinning the figure it used to default to.
  const ra = await page.evaluate(() => Math.round(window.__FF.UI.ageRetire));
  const namesAge = new RegExp('\\bat ' + ra + '\\b');
  check('F48c section 1 never names a retirement age, section 2 names it on every card that has one',
    !path.labels.some(l => namesAge.test(l)) && cash.labels.filter(l => namesAge.test(l)).length === 2,
    `age ${ra} — path: ${path.labels.join(' | ')}  ||  cash: ${cash.labels.join(' | ')}`);
  check('F48d the "Pot for that confidence" card is still gone, but not the figure',
    !r.card && /confidence (needs|is out of reach)/.test(r.succSub), r.succSub);
  /* The standing explanations are gone: the kicker that numbered each board,
     the lede under each heading, and the subtitle sentence that repeated what
     the legend and the cards already say. A subtitle now only carries what
     changes with the plan. */
  check('F48e the board kickers and ledes are gone',
    r.kickers === 0 && r.ledes === 0, `${r.kickers} kickers, ${r.ledes} ledes`);
  /* A subtitle now carries ONLY what the picture cannot show for itself: the
     retirement rule, the two shaded sides and the balance pane are all in the
     legend already, and "you can pinch out for the rest" is something a chart
     teaches by being draggable. The cashflow chart has no subtitle left at
     all — every sentence it carried restated the slider's own labels or the
     "Left at" card — so the element is gone rather than left empty, and the
     path chart keeps the one note the picture cannot show: a band running off
     an axis sized to the expected outcome. */
  check('F48f and no subtitle repeats what the legend or the chart already says',
    !/no withdrawal/i.test(r.sub1) && !/the view opens on/i.test(r.sub1) &&
    !/below zero/i.test(r.sub1) && r.sub2 === null,
    `1: "${r.sub1}" // 2: ${r.sub2 === null ? 'gone' : 'still there'}`);
}

/* F49: a point between two yearly samples is a DATE, not a decimal. The
   crossing lands mid-year, so its x is 2039.1666…, and every place that used
   to print that number now names the month it falls in. */
{
  const r = await page.evaluate(() => {
    const c = window.__charts.find(ch => ch.data.datasets.some(d => d.label === 'Investment outcome'));
    const marker = c.data.datasets.filter(d => d.label === 'Financially free');
    const x = marker.length ? marker[marker.length - 1].data[0].x : null;
    const cb = c.options.plugins.tooltip.callbacks;
    const whole = window.__FF.last.thisYear + 10;
    cb.afterBody([{parsed: {x}, dataset: {label: 'Investment outcome'}}]);
    return {
      x,
      fracTitle: x == null ? null : cb.title([{parsed: {x}}]),
      wholeTitle: cb.title([{parsed: {x: whole}}]),
      hover: document.getElementById('hover1').textContent,
      freeSub: document.querySelector('#verdict h2').textContent,
      tick: c.options.scales.x.ticks.callback(x)
    };
  });
  check('F49 the crossing really does fall between two yearly samples',
    r.x != null && Math.abs(r.x - Math.round(r.x)) > 1e-6, String(r.x));
  check('F49b so the tooltip names the month instead of printing a decimal year',
    /^[A-Z][a-z]{2} \d{4},/.test(r.fracTitle || '') && !/\d\.\d/.test(r.fracTitle || ''),
    r.fracTitle);
  check('F49c while a whole year is still just the year', /^\d{4},/.test(r.wholeTitle || ''),
    r.wholeTitle);
  check('F49d the hover line under the chart says the same thing',
    /^[A-Z][a-z]{2} \d{4},/.test(r.hover) && !/\d\.\d/.test(r.hover.split('|')[0]),
    r.hover.split('|')[0].trim());
  check('F49e and so does the age you reach freedom in',
    /\([A-Z][a-z]{2} \d{4}\)/.test(r.freeSub) && !/\d+\.\d years/.test(r.freeSub), r.freeSub);
  check('F49f the axis tick itself stays a whole year', /^\d{4}$/.test(String(r.tick)), String(r.tick));
}

/* F50: zooming the x axis re-fits the y axis. Without it the window the reader
   asked for is drawn against a scale built for the other fifty years, which is
   a flat line however interesting the slice is. Read in future's money: there
   inflation lifts the late years well clear of the early ones, which is what
   gives F50g a ceiling to drop. The page opens in today's money now, so this
   block asks for future's money itself; the flip back follows F50. */
await page.evaluate(() => { document.getElementById('showReal').checked = false; window.__FF.render(); });
{
  const r = await page.evaluate(() => {
    const path = window.__charts.find(c => c.data.datasets.some(d => d.label === 'Investment outcome'));
    // One cashflow chart now, carrying both panes: the flows on `y` and the
    // balance they leave behind on `yBal`, stacked over one pair of x axes.
    const cash = window.__charts.find(c => c.data.datasets.some(d => d.label === 'Income'));
    const sx = path.options.scales.x;
    const openedAt = {min: sx.min, max: sx.max};
    // Each chart opens on its own window now, so the cashflow fitters are
    // probed against the cashflow chart's x scale, not the path chart's.
    const cxs = cash.options.scales.x;
    // $fitY is a MAP of scale id to fitter: one entry on the path chart, two
    // on the cashflow chart, one per stacked pane.
    const lim = path.options.plugins.zoom.limits.x;
    const full = path.$fitY.y(lim.min, lim.max);      // the whole plan, zoomed out
    const early = path.$fitY.y(sx.min, sx.min + 5);
    const mid = path.$fitY.y(sx.min, sx.min + 25);
    const cashFull = cash.$fitY.y(cxs.min, cxs.max);
    const cashEarly = cash.$fitY.y(cxs.min, cxs.min + 5);
    const balFull = cash.$fitY.yBal(cxs.min, cxs.max);
    const balEarly = cash.$fitY.yBal(cxs.min, cxs.min + 5);
    /* Drive the wiring, not just the arithmetic. The refit is a chart plugin
       rather than a zoom callback, because it has to run inside the update the
       gesture triggers: the zoom plugin writes the window it is about to draw
       into the x scale's options, so replaying that here is the real path.
       `SharedZoom.refit` is that same fitter, driven from outside an update. */
    const plug = (path.config.plugins || []).filter(p => p.id === 'sharedYFit');
    const refit = c => window.SharedZoom.refit(c);
    sx.min = openedAt.min; sx.max = openedAt.min + 5;
    refit(path);
    const zoomed = {min: path.options.scales.y.min, max: path.options.scales.y.max};
    sx.min = openedAt.min; sx.max = openedAt.max;
    refit(path);
    const restored = {min: path.options.scales.y.min, max: path.options.scales.y.max};
    // And pinching all the way out to the whole plan sizes the axis to it.
    sx.min = lim.min; sx.max = lim.max;
    refit(path);
    const widest = {min: path.options.scales.y.min, max: path.options.scales.y.max};
    sx.min = openedAt.min; sx.max = openedAt.max;
    refit(path);
    // BOTH panes of the cashflow chart are refitted in the one pass, so a zoom
    // cannot leave the balance scaled for a window it is no longer showing.
    const cashPlug = (cash.config.plugins || []).filter(p => p.id === 'sharedYFit');
    const cashOpened = {min: cxs.min, max: cxs.max};
    cxs.min = cashOpened.min; cxs.max = cashOpened.min + 5;
    refit(cash);
    const bothMoved = {y: cash.options.scales.y.max, y2: cash.options.scales.yBal.max};
    cxs.min = cashOpened.min; cxs.max = cashOpened.max;
    refit(cash);
    return {
      full, early, mid, cashFull, cashEarly, balFull, balEarly, bothMoved,
      zoomed, restored, widest, opened: path.$fitY.y(openedAt.min, openedAt.max), openedAt,
      plugged: plug.length === 1 && cashPlug.length === 1 &&
               Object.keys(cash.$fitY).sort().join(',') === 'y,yBal',
      /* A second update chasing the first is what leaves the lines drawn on
         the old scale, so the REFIT may not hang off the gesture. Neither
         chart has a zoom callback at all now: there is no second chart left to
         carry an x window across to, and the refit was never the gesture's job
         in the first place. */
      noCallbacks: !path.options.plugins.zoom.zoom.onZoom &&
                   !path.options.plugins.zoom.pan.onPan &&
                   !cash.options.plugins.zoom.zoom.onZoom &&
                   !cash.options.plugins.zoom.pan.onPan
    };
  });
  check('F50 both charts carry the y-axis refit as a plugin, the cashflow one for both its panes',
    r.plugged && r.noCallbacks,
    r.plugged ? 'sharedYFit on both, two panes fitted, nothing chasing the gesture' : 'missing');
  check('F50b a narrower window gets a narrower axis, never a wider one',
    r.early.max < r.mid.max && r.mid.max < r.full.max,
    `5y ${r.early.max.toFixed(0)} < 25y ${r.mid.max.toFixed(0)} < all ${r.full.max.toFixed(0)}`);
  check('F50c and the early years are no longer a smear along the bottom',
    r.early.max < r.full.max / 4,
    `${r.early.max.toFixed(0)} vs ${r.full.max.toFixed(0)}`);
  check('F50d a zoom writes those bounds onto the axis, inside its own update',
    close(r.zoomed.max, r.early.max, 1e-6) && close(r.zoomed.min, r.early.min, 1e-6),
    `${r.zoomed.min.toFixed(0)}..${r.zoomed.max.toFixed(0)}`);
  check('F50e and zooming back out restores the window the chart opened on',
    close(r.restored.max, r.opened.max, 1e-6), `${r.restored.max.toFixed(0)} vs ${r.opened.max.toFixed(0)}`);
  check('F50e2 while pinching all the way out sizes the axis to the whole plan',
    close(r.widest.max, r.full.max, 1e-6) && r.full.max > r.opened.max * 4,
    `${r.widest.max.toFixed(0)} across the whole plan vs ${r.opened.max.toFixed(0)} on the opening view`);
  /* The PATH chart's balance is floored at zero, because going under there
     means the pot is being eaten before retirement and a line compounding into
     the red would flatten everything real. The cashflow balance is not: see
     F44f3, where running out is the answer the chart is being asked for. */
  check('F50f the path balance axis never opens below an empty pot', r.full.min >= 0 && r.early.min >= 0,
    `${r.full.min.toFixed(0)} / ${r.early.min.toFixed(0)}`);
  check('F50g the cash flow axis keeps zero and drops its ceiling to the years shown',
    r.cashEarly.min === 0 && r.cashEarly.max < r.cashFull.max / 2,
    `first five years ${r.cashEarly.max.toFixed(0)} vs whole plan ${r.cashFull.max.toFixed(0)}`);
  check('F50i the balance pane is refitted in the same pass, not left behind',
    close(r.bothMoved.y, r.cashEarly.max, 1e-6) && close(r.bothMoved.y2, r.balEarly.max, 1e-6) &&
    r.balEarly.max < r.balFull.max && r.balEarly.min === 0,
    `flow ${r.bothMoved.y.toFixed(0)}, balance ${r.bothMoved.y2.toFixed(0)} (whole plan ${r.balFull.max.toFixed(0)})`);

  /* The reset button repaints a second time on purpose. resetZoom restores the
     window and the refit sizes y to it, but the tick set Chart.js builds on
     that pass is the zoomed one, and it is left stranded across an axis it no
     longer belongs to. The plain update afterwards is what rebuilds it. */
  const calls = await page.evaluate(() => {
    const spy = (label, btn) => {
      const out = [];
      const c = window.__charts.find(ch => ch.data.datasets.some(d => d.label === label));
      const keep = {reset: c.resetZoom, update: c.update};
      c.resetZoom = t => out.push(label + ' resetZoom(' + t + ')');
      c.update = t => out.push(label + ' update(' + t + ')');
      document.getElementById(btn).click();
      c.resetZoom = keep.reset; c.update = keep.update;
      return out;
    };
    const cash = window.__charts.find(ch => ch.data.datasets.some(d => d.label === 'Income'));
    return {
      path: spy('Investment outcome', 'resetZoom1'),
      cash: spy('Income', 'resetZoom2'),
      // The flows and the balance are datasets of the SAME chart, so one reset
      // is the whole picture: there is no second chart left to leave behind.
      oneChart: cash.data.datasets.some(d => d.label === 'Balance'),
      resets: document.querySelectorAll('#boardCash [id^="resetZoom"]').length
    };
  });
  const repaints = c => c.length === 2 && c.every(x => /\(none\)$/.test(x)) &&
                        /resetZoom/.test(c[0]) && /update/.test(c[1]);
  check('F50h resetting the zoom repaints once more, so the ticks are rebuilt too',
    repaints(calls.path), calls.path.join(', ') || 'nothing called');
  check('F50j the one cashflow reset puts both panes back, because they are one chart',
    repaints(calls.cash) && calls.oneChart && calls.resets === 1,
    `${calls.resets} reset button(s), flows and balance on one chart: ${calls.oneChart}, ` +
    `⟳: ${calls.cash.join(', ') || 'nothing called'}`);
}

/* Everything from here down reads the plan in today's money, because the
   replay is written in real terms. The default is pinned by F47 above, and F50
   switches to future's money for its own check; this puts today's money back. */
await page.evaluate(() => { document.getElementById('showReal').checked = true; window.__FF.render(); });

// F23: real to nominal is exactly the inflation factor, to the cent.
{
  await page.evaluate(() => { document.getElementById('showReal').checked = true; window.__FF.render(); });
  const real = await page.evaluate(() => {
    const c = window.__charts.find(c => c.data.datasets.some(d => d.label === 'Investment outcome'));
    return c.data.datasets.find(d => d.label === 'Investment outcome').data.map(p => p.y);
  });
  await page.evaluate(() => { document.getElementById('showReal').checked = false; window.__FF.render(); });
  const nominal = await page.evaluate(() => {
    const c = window.__charts.find(c => c.data.datasets.some(d => d.label === 'Investment outcome'));
    return c.data.datasets.find(d => d.label === 'Investment outcome').data.map(p => p.y);
  });
  const infl = (await page.evaluate(() => window.__FF.last.P.inflation));
  let worst = 0;
  for(let y = 0; y < real.length; y++){
    worst = Math.max(worst, Math.abs(nominal[y] - real[y] * Math.pow(1 + infl, y)));
  }
  check('F23 future’s money is today’s money times the inflation factor',
    worst < 0.01, `largest gap ${worst.toExponential(2)}`);
  await page.evaluate(() => { document.getElementById('showReal').checked = true; window.__FF.render(); });
}

// F24: the chart starts at the current year and the current age, as promised.
{
  const r = await page.evaluate(() => {
    const c = window.__charts.find(c => c.data.datasets.some(d => d.label === 'Investment outcome'));
    const ds = c.data.datasets.find(d => d.label === 'Investment outcome');
    return {firstX: ds.data[0].x, firstY: ds.data[0].y,
            assets: window.__FF.last.P.A0,
            xTitle: c.options.scales.x.title.text,
            yTitle: c.options.scales.y.title.text};
  });
  check('F24 the projection starts at the current calendar year',
    r.firstX === new Date().getFullYear(), `first x ${r.firstX}`);
  check('F24b and at the assets held today', close(r.firstY, r.assets, 0.01),
    `${r.firstY.toFixed(2)} vs ${r.assets.toFixed(2)}`);
  check('F24c both axes are titled', !!r.xTitle && !!r.yTitle, `${r.xTitle} / ${r.yTitle}`);
}

// F25: no colour may be hardcoded; every one has to come from a CSS variable.
{
  const tokens = await page.evaluate(() => {
    const read = n => getComputedStyle(document.body).getPropertyValue(n).trim().toLowerCase();
    const vars = ['--line-a','--line-b','--line-c','--line-d','--line-e','--chart-grid','--chart-text','--text','--panel']
      .map(read).filter(Boolean);
    const seen = [];
    window.__charts.forEach(c => {
      c.data.datasets.forEach(d => {
        seen.push(d.borderColor, d.backgroundColor);
        if(d.fill && typeof d.fill === 'object') seen.push(d.fill.above, d.fill.below);
      });
      const s = c.options.scales;
      seen.push(s.x.title.color, s.x.ticks.color, s.x.grid.color,
                s.y.title.color, s.y.ticks.color, s.y.grid.color,
                c.options.plugins.tooltip.backgroundColor,
                c.options.plugins.tooltip.titleColor,
                c.options.plugins.tooltip.bodyColor,
                c.options.plugins.tooltip.borderColor);
    });
    const bad = seen.filter(v =>
      typeof v === 'string' && v && v !== 'transparent' &&
      !vars.some(t => t && v.toLowerCase().startsWith(t)));
    return {bad: Array.from(new Set(bad)), vars};
  });
  check('F25 every chart colour is read from a CSS variable', tokens.bad.length === 0,
    tokens.bad.join(', ') || 'none hardcoded');
}

// F26: flipping the theme must rebuild the charts from the new tokens.
{
  const before = await page.evaluate(() => window.__charts[0].data.datasets.find(d => d.label === 'Investment outcome').borderColor);
  await page.click('#themeToggle');
  await page.waitForTimeout(120);
  const after = await page.evaluate(() => window.__charts[0].data.datasets.find(d => d.label === 'Investment outcome').borderColor);
  check('F26 the theme toggle re-reads the colour tokens', before !== after, `${before} -> ${after}`);
  await page.click('#themeToggle');
  await page.waitForTimeout(120);
}

// F27: the currency picker changes the symbol without touching the numbers.
{
  const r = await page.evaluate(() => {
    const need = window.__FF.last.needAtRetire;
    const out = {};
    ['$', 'Rp', '£'].forEach(sym => {
      document.getElementById('currency').value = sym;
      window.__FF.render();
      out[sym] = {text: document.getElementById('mNeed').textContent,
                  value: window.__FF.last.needAtRetire};
    });
    document.getElementById('currency').value = '$';
    window.__FF.render();
    out.base = need;
    return out;
  });
  check('F27 switching currency leaves the underlying number untouched',
    close(r['$'].value, r.base, 0.01) && close(r.Rp.value, r.base, 0.01) && close(r['£'].value, r.base, 0.01),
    `${r['$'].value.toFixed(0)} / ${r.Rp.value.toFixed(0)} / ${r['£'].value.toFixed(0)}`);
  check('F27b but does change what is displayed',
    r['$'].text !== r.Rp.text && r.Rp.text !== r['£'].text,
    `${r['$'].text} | ${r.Rp.text} | ${r['£'].text}`);
  /* F27c: the picker offers symbols, not codes. A code promises a conversion
     this page never makes; codes belong to the Cost of Living Comparator. */
  const opts = await page.evaluate(() =>
    Array.from(document.getElementById('currency').options).map(o => o.value));
  check('F27c the currency picker lists symbols from the shared list, no ISO codes',
    opts.length > 10 && opts[0] === '$' && opts.includes('Rp') && !opts.some(v => /^[A-Z]{3}$/.test(v) && v !== 'CHF'),
    opts.join(' '));
}

// F28: the shared price cache must round-trip every field the DCA tools read
//      back out of the SAME localStorage key, or it corrupts their view. This
//      drives the REAL write path (ensure -> pcStore) with a stubbed Worker and
//      reads back through the module's own accessors, not through localStorage
//      directly: an earlier version of this check built the entry itself and so
//      could not have caught a renamed field.
{
  const ohlc = {
    dates: ['2020-01-01','2020-01-02','2020-01-03'],
    prices: [10, 11, 12], opens: [10, 10.5, 11.5],
    highs: [10.2, 11.2, 12.2], lows: [9.8, 10.4, 11.4],
    source: 'yahoo', kind: 'stock'
  };
  await page.unroute('**/*');
  await page.route('**/*', route => {
    const url = route.request().url();
    if(url.startsWith('file://')) return route.continue();
    if(/chart\.umd/.test(url)) return route.fulfill({contentType:'application/javascript', body: CHART_STUB});
    if(/workers\.dev/.test(url)) return route.fulfill({contentType:'application/json',
      body: JSON.stringify({results: {OHLCTEST: ohlc}, asOf: new Date().toISOString()})});
    return route.fulfill({contentType:'application/javascript', body: '/* stub */'});
  });
  const r = await page.evaluate(async () => {
    const C = window.SharedPriceCache;
    if(!C) return {missing: true};
    C.clear();
    await C.ensure('OHLCTEST', '2020-01-01', '2020-01-03');
    const e = C.entry('OHLCTEST');
    const sl = C.slice('OHLCTEST', '2020-01-01', '2020-01-03');
    const raw = JSON.parse(localStorage.getItem(C.key) || '{}');
    return {
      key: C.key,
      // Exactly the fields dcasimulator/script.js reads back off an entry.
      missingFields: ['dates','prices','opens','highs','lows','cachedStart','cachedEnd',
                      'coverageStart','coverageEnd','source','kind']
                     .filter(f => !e || e[f] === undefined),
      cachedStart: e && e.cachedStart, cachedEnd: e && e.cachedEnd,
      coverageStart: e && e.coverageStart, coverageEnd: e && e.coverageEnd,
      sliceRows: sl ? sl.dates.length : 0,
      sliceHasOhlc: !!(sl && sl.opens && sl.highs && sl.lows),
      persisted: !!(raw.cache && raw.cache.OHLCTEST)
    };
  });
  check('F28 the shared cache uses the DCA simulator\u2019s storage key',
    r.key === 'dca_priceCache_v2', `key ${r.key}`);
  check('F28b a real fetch writes every field those tools read back',
    r.missingFields && r.missingFields.length === 0,
    `missing: ${(r.missingFields || []).join(', ') || 'none'}`);
  check('F28c the data extent and the requested coverage are recorded separately',
    r.cachedStart === '2020-01-01' && r.cachedEnd === '2020-01-03' &&
    r.coverageStart === '2020-01-01' && r.coverageEnd === '2020-01-03',
    `data ${r.cachedStart}..${r.cachedEnd}, coverage ${r.coverageStart}..${r.coverageEnd}`);
  check('F28d and the reader hands back the rows with their OHLC intact',
    r.sliceRows === 3 && r.sliceHasOhlc, `${r.sliceRows} rows, ohlc ${r.sliceHasOhlc}`);
  check('F28e and it survives to the key on disk', r.persisted, `persisted ${r.persisted}`);
}

// F29: nothing may be fetched before the user asks for it.
{
  const r = await page.evaluate(() => ({
    status: document.getElementById('tickerStatus').textContent,
    remaining: window.SharedYF ? window.SharedYF.getDailyRemaining() : null,
    limit: window.SharedYF ? window.SharedYF.getDailyLimit() : null
  }));
  check('F29 no market data is requested on load',
    r.remaining === r.limit, `${r.remaining} of ${r.limit} left`);
  check('F29b and the page says so', /until you press Fetch/i.test(r.status), r.status.slice(0, 70));
}

// F30: every guided-tour step points at something that exists.
{
  const bad = await page.evaluate(() => {
    if(!window.__TOUR) return ['__TOUR missing'];
    return window.__TOUR.steps
      .filter(s => s.target && !document.querySelector(s.target))
      .map(s => s.target);
  });
  check('F30 every tour step target resolves', bad.length === 0, bad.join(', ') || 'all resolve');
}

// F31: the headline numbers on the page agree with the engine behind them.
{
  await page.evaluate(() => window.__FF.resetToDefaults());
  await page.waitForTimeout(300);
  const r = await page.evaluate(() => ({
    ageRetire: window.__FF.UI.ageRetire,
    need: window.__FF.last.needAtRetire,
    shown: document.getElementById('mNeed').textContent,
    freeAge: window.__FF.last.ffAge,
    freeShown: document.querySelector('#verdict h2').textContent,
    rows: document.querySelectorAll('#tableWrap tbody tr').length,
    years: window.__FF.last.years,
    verdict: document.getElementById('verdict').className
  }));
  /* The defaults no longer carry a retirement age: it is seeded from the plan's
     own freedom age. Replay at the age the page landed on, or this would be
     comparing two different questions. */
  const p = refParams(Object.assign({}, base, {ageRetire: r.ageRetire}));
  check('F31 the amount needed on the page matches the replay',
    close(r.need, refRequired(p, p.ageRetire), 0.01),
    `at ${r.ageRetire}: page ${r.need.toFixed(2)} vs replay ${refRequired(p, p.ageRetire).toFixed(2)}`);
  check('F31b the table has one row per year to the life expectancy',
    r.rows === r.years + 1, `${r.rows} rows for ${r.years} years`);
  check('F31c the verdict banner is showing', /visible/.test(r.verdict), r.verdict);
  check('F31d the verdict names the freedom age',
    /^Financially free at \d/.test(r.freeShown), r.freeShown);
}

// F33: the whole ticker path, with the Worker stubbed: fetch, fold into the
//      shared cache, measure the three statistics, fill the fields.
{
  await page.unroute('**/*');
  const series = (() => {
    const dates = [], prices = [];
    let p = 100, d = new Date(Date.UTC(2005, 0, 3));
    const step = Math.pow(1.09, 1 / 252);
    for(let i = 0; i < 5040; i++){
      dates.push(d.toISOString().slice(0, 10));
      prices.push(i === 2500 ? p * 0.55 : p);       // one deep crash
      p *= step;
      d = new Date(d.getTime() + 365.25 / 252 * 86400000);
    }
    return {dates, prices, source: 'yahoo', kind: 'stock'};
  })();
  await page.route('**/*', route => {
    const url = route.request().url();
    if(url.startsWith('file://')) return route.continue();
    if(/chart\.umd/.test(url)) return route.fulfill({contentType: 'application/javascript', body: CHART_STUB});
    if(/workers\.dev/.test(url)){
      return route.fulfill({contentType: 'application/json',
        body: JSON.stringify({results: {FAKE: series}, asOf: new Date().toISOString()})});
    }
    return route.fulfill({contentType: 'application/javascript', body: '/* stub */'});
  });
  await page.evaluate(() => { window.SharedPriceCache.clear(); });
  await page.click('.ctrl-tab[data-tab="invest"]');   // the ticker field lives there
  await page.fill('#ticker', 'FAKE');
  await page.click('#fetchTickerBtn');
  await page.waitForFunction(() => /over/i.test(document.getElementById('tickerStatus').textContent), null, {timeout: 15000});
  const r = await page.evaluate(() => ({
    ret: parseFloat(document.getElementById('ret').value),
    std: parseFloat(document.getElementById('std').value),
    hasMddField: !!document.getElementById('mdd'),
    preset: document.getElementById('assetPreset').value,
    cached: window.SharedPriceCache.tickers(),
    entry: window.SharedPriceCache.entry('FAKE'),
    stored: !!localStorage.getItem('dca_priceCache_v2'),
    status: document.getElementById('tickerStatus').textContent
  }));
  // The crash in this series is a single day that recovers straight away, so it
  // leaves the compound return alone and lands in the volatility instead.
  check('F33 a fetched ticker fills the return field from its own price history',
    Math.abs(r.ret - 9) < 0.3, `got ${r.ret}% a year, want 9%`);
  check('F33b and a volatility that the crash pushes above the smooth case',
    r.std > 5 && isFinite(r.std), `got ${r.std}%`);
  check('F33b2 and there is no drawdown field left for it to fill',
    !r.hasMddField, r.hasMddField ? '#mdd still on the page' : 'gone');
  check('F33c and switches the asset away from a preset', r.preset === 'custom', r.preset);
  check('F33d the series lands in the shared cache under its ticker',
    r.cached.includes('FAKE') && r.entry && r.entry.dates.length === 5040,
    `${r.cached.join(',')} / ${r.entry ? r.entry.dates.length : 0} rows`);
  check('F33e and is written to the key the DCA tools read', r.stored, `stored ${r.stored}`);
  check('F33f a second fetch of the same range costs no further request',
    await page.evaluate(async () => {
      const before = window.SharedYF.getDailyRemaining();
      await window.SharedPriceCache.ensure('FAKE', '1990-01-01', new Date().toISOString().slice(0, 10));
      return window.SharedYF.getDailyRemaining() === before;
    }), 'served from cache');
}

/* ── Axes, zoom bounds and the crossing marker ─────────────────────────────
   The Chart.js stub records configuration rather than drawing, so these read
   the config the page asked for. Bounds and limits ARE the behaviour here:
   the plugin clamps to what `limits` says. ── */
{
  await page.evaluate(() => {
    document.getElementById('showReal').checked = true;
    window.__FF.render();
  });
  const r = await page.evaluate(() => {
    const c = window.__charts.find(c => c.data.datasets.some(d => d.label === 'Investment outcome'));
    const s = c.options.scales, z = c.options.plugins.zoom;
    const pts = c.data.datasets.find(d => d.label === 'Investment outcome').data;
    const marker = c.data.datasets.filter(d => d.label === 'Financially free');
    const need = c.data.datasets.find(d => d.label === 'Pot needed to stop here').data;
    const res = window.__FF.last;
    return {
      xTitle: s.x.title.text, ageTitle: s.xAge && s.xAge.title.text,
      xBounds: [s.x.min, s.x.max], ageBounds: [s.xAge && s.xAge.min, s.xAge && s.xAge.max],
      dataBounds: [pts[0].x, pts[pts.length - 1].x],
      limits: z.limits,
      // The age axis has to READ as an age, not repeat the year.
      ageTickAtStart: s.xAge.ticks.callback(s.x.min),
      markerCount: marker.length,
      markerPoint: marker.length ? marker[marker.length - 1].data[0] : null,
      dropline: marker.length ? marker[0].data.map(p => [p.x, p.y]) : null,
      ffAge: res.ffAge, ageNow: res.P.ageNow, thisYear: res.thisYear,
      needAtMarker: marker.length
        ? window.__FF.requiredPot ? null : null
        : null,
      needSeries: need.map(p => [p.x, p.y])
    };
  });

  check('F34 the x axis is doubled: calendar year and age',
    r.xTitle === 'Calendar year' && r.ageTitle === 'Age', `${r.xTitle} / ${r.ageTitle}`);
  check('F34b and the age axis is labelled in ages, not years',
    String(r.ageTickAtStart) === String(r.ageNow), `${r.ageTickAtStart} at ${r.xBounds[0]}`);
  check('F34c the two x axes are always in step, whatever window they are on',
    r.ageBounds[0] === r.xBounds[0] && r.ageBounds[1] === r.xBounds[1],
    `x ${r.xBounds.join('..')}, age ${r.ageBounds.join('..')}`);
  /* The crossing lands in the first third of most plans while the investment
     keeps compounding for decades after it, so a path chart opened on all
     sixty years puts its own answer a pixel above the axis. It opens on the
     years that decide it instead, with the rest of the plan one pinch away —
     which is what makes the DATA span and the OPENING span two different
     things, and why `limits` is pinned to the data rather than to the view. */
  check('F34d the path chart opens on the years that decide the answer, not on all sixty',
    r.xBounds[0] === r.dataBounds[0] && r.xBounds[1] < r.dataBounds[1] &&
    r.xBounds[1] > r.thisYear + (r.ffAge - r.ageNow),
    `opens ${r.xBounds.join('..')} of ${r.dataBounds.join('..')}, crossing at ${(r.thisYear + r.ffAge - r.ageNow).toFixed(1)}`);
  check('F35 zooming out reaches the whole plan, and stops there, on both axes',
    !!r.limits && r.limits.x.min === r.dataBounds[0] && r.limits.x.max === r.dataBounds[1] &&
    r.limits.xAge.min === r.dataBounds[0] && r.limits.xAge.max === r.dataBounds[1],
    r.limits ? `x ${r.limits.x.min}..${r.limits.x.max}, minRange ${r.limits.x.minRange}` : 'no limits set');
  check('F35b and zooming in stops before the span is meaningless',
    r.limits.x.minRange > 0 && r.limits.x.minRange <= r.dataBounds[1] - r.dataBounds[0],
    `minRange ${r.limits.x.minRange}`);
  /* The cashflow chart has no such problem: income and spending are flows, not
     a compounding stock, so all sixty years of them fit on one scale. It opens
     on the whole plan, and has to, or the retirement would be off the page. */
  {
    const c2 = await page.evaluate(() => {
      const c = window.__charts.find(ch => ch.data.datasets.some(d => d.label === 'Income'));
      const pts = c.data.datasets.find(d => d.label === 'Income').data;
      return {view: [c.options.scales.x.min, c.options.scales.x.max],
              data: [pts[0].x, pts[pts.length - 1].x],
              lim: [c.options.plugins.zoom.limits.x.min, c.options.plugins.zoom.limits.x.max]};
    });
    check('F35c the cashflow chart opens on the whole plan, because a flow does not compound away',
      c2.view[0] === c2.data[0] && c2.view[1] === c2.data[1] &&
      c2.lim[0] === c2.data[0] && c2.lim[1] === c2.data[1],
      `opens ${c2.view.join('..')} of ${c2.data.join('..')}`);
  }

  check('F36 the crossing carries a marker and a dropline', r.markerCount === 2,
    `${r.markerCount} dataset(s)`);
  check('F36b the marker sits at the freedom age',
    r.markerPoint && Math.abs(r.markerPoint.x - (r.thisYear + r.ffAge - r.ageNow)) < 1e-6,
    r.markerPoint ? `x ${r.markerPoint.x.toFixed(3)} for age ${r.ffAge.toFixed(3)}` : 'no marker');
  // The marker has to land ON the pot-needed curve, not merely near it. The
  // curve is sampled yearly and the crossing falls between two samples, so it
  // is checked against a straight line through the two it sits between.
  {
    const x = r.markerPoint.x, i = Math.floor(x - r.needSeries[0][0]);
    const f = x - r.needSeries[0][0] - i;
    const lerp = r.needSeries[i][1] + (r.needSeries[i + 1][1] - r.needSeries[i][1]) * f;
    check('F36c and on the pot-needed curve it marks',
      Math.abs(r.markerPoint.y - lerp) / Math.max(1, lerp) < 0.02,
      `marker ${r.markerPoint.y.toFixed(0)} vs curve ${lerp.toFixed(0)}`);
  }
  check('F36d the dropline runs from the axis to the marker',
    r.dropline && r.dropline[0][0] === r.markerPoint.x && r.dropline[0][1] === 0 &&
    r.dropline[1][1] === r.markerPoint.y,
    r.dropline ? `${r.dropline[0].join(',')} -> ${r.dropline[1].join(',')}` : 'none');
}

/* ── Inflation is visible, not just applied ────────────────────────────────
   The engine runs in real terms, where the living cost is flat. F37 pins that
   the page also SHOWS the cost rising, and that the pot needed rises with it,
   so "freedom later costs more" holds in the money of the day. ── */
{
  const r = await page.evaluate(() => {
    const $ = id => document.getElementById(id);
    const rows = () => window.__FF.tableRows(window.__FF.last);
    $('showReal').checked = true; window.__FF.render();
    const real = rows(), note = $('inflationNote').textContent.trim();
    const heads = Array.from(document.querySelectorAll('#tableWrap thead th')).map(t => t.textContent.trim());
    $('showReal').checked = false; window.__FF.render();
    const nom = rows();
    // The pot needed lost its table column when the table became a pure cash
    // flow statement, so it is read off the curve the page actually plots,
    // which is the same figure in whatever money is on screen.
    const needLine = () => {
      const c = window.__charts.find(ch => ch.data.datasets.some(d => d.label === 'Pot needed to stop here'));
      return c.data.datasets.find(d => d.label === 'Pot needed to stop here').data.map(p => p.y);
    };
    const nomNeed = needLine();
    const csv = window.__FF.last;
    $('showReal').checked = true; window.__FF.render();
    const realNeed = needLine();
    return {
      note, heads, i: window.__FF.last.P.inflation,
      realExpense: real.map(x => x.expense), nomExpense: nom.map(x => x.expense),
      realNeed, nomNeed,
      ageNow: window.__FF.last.P.ageNow, ageRetire: window.__FF.last.P.ageRetire,
      currency: csv.ui.currency
    };
  });

  check('F37 the table carries the spending itself', r.heads.includes('Expense'),
    r.heads.join(' | '));
  check('F37b flat in today’s money, by construction',
    r.realExpense.every(v => Math.abs(v - r.realExpense[0]) < 0.01 ||
                             Math.abs(v - r.realExpense[r.realExpense.length - 1]) < 0.01),
    `${r.realExpense[0].toFixed(0)} .. ${r.realExpense[r.realExpense.length - 1].toFixed(0)}`);
  {
    let worst = 0;
    for(let y = 0; y < r.realExpense.length; y++){
      worst = Math.max(worst, Math.abs(r.nomExpense[y] - r.realExpense[y] * Math.pow(1 + r.i, y)));
    }
    check('F37c and in future’s money it is the real cost times the inflation factor',
      worst < 0.01, `largest gap ${worst.toExponential(2)}`);
  }
  check('F37d so prices genuinely rise before retirement, not only after',
    r.nomExpense[Math.round(r.ageRetire - r.ageNow) - 1] > r.nomExpense[0] * 1.01,
    `${r.nomExpense[0].toFixed(0)} at ${r.ageNow} -> ${r.nomExpense[Math.round(r.ageRetire - r.ageNow) - 1].toFixed(0)} the year before retiring`);
  check('F38 financial freedom later costs MORE in the money of the day',
    r.nomNeed[Math.round(r.ageRetire - r.ageNow)] > r.nomNeed[0],
    `${r.nomNeed[0].toFixed(0)} now vs ${r.nomNeed[Math.round(r.ageRetire - r.ageNow)].toFixed(0)} at ${r.ageRetire}`);
  check('F38b while in today’s money it costs less, because fewer years are left to fund',
    r.realNeed[Math.round(r.ageRetire - r.ageNow)] < r.realNeed[0],
    `${r.realNeed[0].toFixed(0)} vs ${r.realNeed[Math.round(r.ageRetire - r.ageNow)].toFixed(0)}`);
  check('F38c and the inflation field names a future price rather than only a rate',
    /costs/.test(r.note) && /\d/.test(r.note), r.note.slice(0, 90));
}

/* ── The cash flows, and the money you put in ──────────────────────────────
   Three things the page now says out loud: what comes in, what goes out, and
   how much of what you put in is still in the pot. The first two have to
   subtract to the third column of the table in every row; the last is replayed
   from a closed identity rather than from the page's own loop. ── */

console.log('\n── Cash flow and deposits ──');

/* F41: the deposited line against the running-minimum identity. It belongs to
   the SECTION 1 chart now, where nothing is ever withdrawn, so it is every cent
   paid in held down by the balance — and it is read off accumulationSeries,
   not off the drawdown, which no longer carries one at all. */
for(const [name, extra] of [
  ['the target plan', {}],
  ['a plan retiring at the freedom age', {ageRetire: 47}],
  ['a plan with a pension bridge', {ageRetire: 55, pensionOn: true, pensionStartAge: 67, pensionAmount: 29000}],
  ['the net income model', {savingsMode: 'income', savings: 90000}]
]){
  const ui = Object.assign({}, base, extra);
  const p = refParams(ui);
  const r = await engine(ui, `(function(){
    var s = F.accumulationSeries(P);
    return {dep: Array.from(s.deposited), bal: Array.from(s.balance)};
  })()`);
  const want = refDeposited(p);
  let worst = 0, at = -1;
  for(let t = 0; t < want.length; t++){
    const d = Math.abs(r.dep[t] - want[t]);
    if(d > worst){ worst = d; at = t; }
  }
  check(`F41 money deposited matches the replay identity — ${name}`,
    worst < 0.01, `largest gap ${worst.toExponential(2)}${at >= 0 ? ' at month ' + at : ''}`);
}

/* F41b: the line the section 1 chart actually needs. It is what you have put
   in, so it never exceeds the pot and never goes negative, and under the
   savings model it only ever climbs — there is no retirement on that chart to
   turn it down. The gap between it and the balance is the growth, which is the
   one thing the line exists to show. */
{
  const ui = Object.assign({}, base, {ageRetire: 47});
  const r = await engine(ui, `(function(){
    var s = F.accumulationSeries(P), t;
    var everFalls = false, overBalance = false, negative = false;
    for(t = 1; t < s.deposited.length; t++){
      if(s.deposited[t] < s.deposited[t - 1] - 1e-9) everFalls = true;
      if(s.deposited[t] > s.balance[t] + 1e-6) overBalance = true;
      if(s.deposited[t] < -1e-9) negative = true;
    }
    var last = s.deposited.length - 1;
    return {everFalls: everFalls, overBalance: overBalance, negative: negative,
            dep: s.deposited[last], bal: s.balance[last], A0: P.A0};
  })()`);
  check('F41b under the savings model it only ever climbs, because nothing is withdrawn',
    !r.everFalls, `falls somewhere: ${r.everFalls}`);
  check('F41c and never exceeds the pot, nor falls below nothing',
    !r.overBalance && !r.negative, `over balance ${r.overBalance}, negative ${r.negative}`);
  check('F41d the gap to the balance is the growth, and by the end it dwarfs the deposits',
    r.bal > r.dep * 3, `deposited ${r.dep.toFixed(0)} of a ${r.bal.toFixed(0)} balance`);
}

// F41e: at any month it is the starting assets plus everything paid in, as
//       long as the balance never dips below that. Closed form, no loop.
{
  const ui = Object.assign({}, base, {ageRetire: 47});
  const p = refParams(ui);
  for(const n of [0, 120, 360, 719]){
    let paid = 0;
    for(let t = 0; t < n; t++) paid += Math.max(0, refSavings(p, t));
    const got = await engine(ui, `F.accumulationSeries(P).deposited[${n}]`);
    check(`F41e at month ${n} it is the starting assets plus every cent paid in`,
      close(got, p.A0 + paid, 0.01), `page ${got.toFixed(2)} vs replay ${(p.A0 + paid).toFixed(2)}`);
  }
}

/* F41f: the net income model is the one case where the line can be held down,
   because a year that spends more than it earns takes money OUT of the pot.
   The deposits stop climbing there and the clamp against the balance bites. */
{
  // Earning less than you spend, but on a pot big enough to absorb it: not one
  // cent is ever paid IN, so the line is dead flat at the starting assets.
  const ui = Object.assign({}, base, {savingsMode: 'income', savings: 55000, expense: 60000,
                                     growth: 0, assets: 2000000, ret: 6, inflation: 2.5});
  const r = await engine(ui, `(function(){
    var s = F.accumulationSeries(P), t, flat = 0, over = false;
    for(t = 1; t < s.deposited.length; t++){
      if(Math.abs(s.deposited[t] - s.deposited[t - 1]) < 1e-9) flat++;
      if(s.deposited[t] > s.balance[t] + 1e-6) over = true;
    }
    var last = s.deposited.length - 1;
    return {flat: flat, over: over, dep: s.deposited[last], bal: s.balance[last],
            A0: P.A0, months: last, minBal: Math.min.apply(null, Array.from(s.balance))};
  })()`);
  check('F41f an income below the spending never adds a cent, so the line is flat',
    r.flat === r.months && close(r.dep, r.A0, 0.01),
    `${r.flat} of ${r.months} months flat, ending at ${r.dep.toFixed(0)} against ${r.A0.toFixed(0)} paid in`);
  check('F41g and it stays inside the pot it is part of',
    !r.over && r.minBal > 0, `deposited ${r.dep.toFixed(0)}, balance ${r.bal.toFixed(0)}`);
}

// F41i: a pot the spending has eaten takes what you put in with it. The floor
//       at zero is what says "once the pot is spent, so is every cent of it".
{
  const ui = Object.assign({}, base, {savingsMode: 'income', savings: 20000, expense: 60000, assets: 50000, ret: 4});
  const r = await engine(ui, `(function(){
    var s = F.accumulationSeries(P), last = s.deposited.length - 1;
    return {dep: s.deposited[last], bal: s.balance[last]};
  })()`);
  check('F41i a pot eaten to nothing leaves nothing of what you put in',
    r.bal < 0 && Math.abs(r.dep) < 1e-9,
    `balance ${r.bal.toFixed(0)}, deposited ${r.dep.toFixed(0)}`);
}

/* F41h: the drawdown carries NO deposited line any more. It was the one place
   the old single chart mixed the two questions, and the section it belonged to
   does not ask it. */
{
  const r = await engine(base, `(function(){
    var s = F.lifetimeSeries(P);
    return {keys: Object.keys(s), hasDep: s.deposited !== undefined};
  })()`);
  check('F41h the drawdown series carries no deposited line at all',
    !r.hasDep, r.keys.join(', '));
}

// F42: SAVED = INCOME - EXPENSE, in every row of the table, under BOTH models
//      and on both sides of retirement. This is the identity the new columns
//      promise, and the one a reader will check with a calculator.
for(const [name, extra] of [
  ['the savings model', {}],
  ['the net income model', {savingsMode: 'income', savings: 90000}],
  ['a pension bridge', {ageRetire: 55, pensionOn: true, pensionStartAge: 67, pensionAmount: 29000}]
]){
  const r = await page.evaluate(u => {
    const F = window.__FF;
    const $ = id => document.getElementById(id);
    const set = (id, v) => { const el = $(id); if(el) el.value = v; };
    set('ageRetire', u.ageRetire == null ? 60 : u.ageRetire);
    set('savings', String(u.savings == null ? 30000 : u.savings));
    $('pensionOn').checked = !!u.pensionOn;
    set('pensionStartAge', u.pensionStartAge == null ? 67 : u.pensionStartAge);
    set('pensionAmount', String(u.pensionAmount == null ? 29000 : u.pensionAmount));
    document.querySelectorAll('#savingsModeGroup .seg-btn').forEach(b => {
      if(b.dataset.val === (u.savingsMode || 'savings')) b.click();
    });
    F.render();
    const rows = F.tableRows(F.last);
    const retIdx = Math.round(F.last.P.ageRetire - F.last.P.ageNow);
    let worst = 0;
    rows.forEach(row => {
      if(row.flow == null) return;
      worst = Math.max(worst, Math.abs(row.income - row.expense - row.flow));
    });
    return {
      worst: worst,
      working: rows[0],
      retired: rows[retIdx + 1],
      late: rows[rows.length - 2],
      heads: Array.from(document.querySelectorAll('#tableWrap thead th')).map(t => t.textContent.trim())
    };
  }, extra);
  check(`F42 Saved is Income less Expense in every row — ${name}`,
    r.worst < 0.01, `largest gap ${r.worst.toExponential(2)}`);
  check(`F42b and the saving turns negative once you stop — ${name}`,
    r.working.flow > 0 && r.retired.flow < 0,
    `${r.working.flow.toFixed(0)} working, ${r.retired.flow.toFixed(0)} retired`);
}

// F42e: and all three columns against the replay, in a working year and a
//        retired one, under both models and across a pension start.
for(const [name, extra] of [
  ['the savings model', {}],
  ['the net income model', {savingsMode: 'income', savings: 90000}],
  ['a pension bridge', {ageRetire: 55, pensionOn: true, pensionStartAge: 67, pensionAmount: 29000}]
]){
  const ui = Object.assign({}, base, extra);
  const p = refParams(ui);
  const rows = await page.evaluate(u => {
    const F = window.__FF;
    // The replay is written in real terms, so the table is read there too. The
    // page's own default is future’s money; F47 pins that separately.
    return F.tableRows(F.compute(Object.assign({}, F.UI_DEFAULTS, u, {showReal: true})));
  }, ui);
  let worstInc = 0, worstExp = 0, worstSav = 0;
  for(let y = 0; y < rows.length - 1; y++){
    let inc = 0, exp = 0;
    for(let m = y * 12; m < (y + 1) * 12; m++){ inc += refIncome(p, m); exp += refSpend(p, m); }
    worstInc = Math.max(worstInc, Math.abs(rows[y].income - inc));
    worstExp = Math.max(worstExp, Math.abs(rows[y].expense - exp));
    worstSav = Math.max(worstSav, Math.abs(rows[y].flow - (inc - exp)));
  }
  check(`F42e all three columns match the replay's own cash flows — ${name}`,
    worstInc < 0.01 && worstExp < 0.01 && worstSav < 0.01,
    `income ${worstInc.toExponential(2)}, expense ${worstExp.toExponential(2)}, saved ${worstSav.toExponential(2)}`);
}

// F42c: the columns read Income, Expense, Saved, in that order, before the pot.
{
  const heads = await page.evaluate(() => {
    document.getElementById('ageRetire').value = 60;
    document.getElementById('pensionOn').checked = false;
    document.querySelectorAll('#savingsModeGroup .seg-btn').forEach(b => {
      if(b.dataset.val === 'savings') b.click();
    });
    window.__FF.render();
    return Array.from(document.querySelectorAll('#tableWrap thead th')).map(t => t.textContent.trim());
  });
  const idx = re => heads.findIndex(h => re.test(h));
  const bal = idx(/^Balance$/), i = idx(/^Income$/), e = idx(/^Expense$/),
        sv = idx(/^Saved/), g = idx(/^Growth$/);
  check('F42c the row reads as a statement: Balance, then Income, Expense, Saved, Growth',
    bal >= 0 && i === bal + 1 && e === i + 1 && sv === e + 1 && g === sv + 1 &&
    heads.length === 7,
    heads.join(' | '));
  check('F42d and the pot and the gap are gone, because this table is the cash flow',
    !heads.some(h => /pot|gap|or spent/i.test(h)), heads.join(' | '));
}

/* ── The two charts, after the overhaul ──
   Path to freedom is three lines and a band and NEVER withdraws. Cashflows is
   income against spending, and underneath it in the same chart, on a stacked
   scale of its own, the balance they leave behind — both at the age on the
   slider. Everything below is read off the chart configs the page built. */
{
  const r = await page.evaluate(() => {
    const res = window.__FF.last;
    const path = window.__charts.find(c => c.data.datasets.some(d => d.label === 'Investment outcome'));
    const cash = window.__charts.find(c => c.data.datasets.some(d => d.label === 'Income'));
    const label = (c, l) => c.data.datasets.find(d => d.label === l);
    const dep = label(path, 'Money deposited');
    // The balance is a dataset of the cashflow chart now, on a stacked scale
    // under the flows rather than on a chart of its own.
    const inc = label(cash, 'Income'), spend = label(cash, 'Spending'), bal = label(cash, 'Balance');
    const xs = d => d.data.map(p => p.x);
    const acc = label(path, 'Investment outcome');
    const retIdx = Math.round(res.P.ageRetire - res.P.ageNow);
    return {
      years: res.years, thisYear: res.thisYear,
      ageNow: res.P.ageNow, ageDie: res.P.ageDie, ageRetire: res.P.ageRetire, retIdx,
      // Section 1
      pathLabels: path.data.datasets.map(d => d.label),
      pathSpan: [xs(acc)[0], xs(acc).slice(-1)[0]],
      accSeries: acc.data.map(p => p.y),
      hasDeposited: !!dep,
      depSpan: dep ? [dep.data[0].y, dep.data.slice(-1)[0].y] : null,
      depAtRetire: dep ? dep.data[retIdx].y : null,
      pathNeverDips: acc.data.every((p, k) => k === 0 || p.y >= acc.data[k - 1].y - 1e-6),
      pathHasBalanceAxis: !path.options.scales.y2,
      hasMedianLine: !!label(path, 'Median outcome'),
      legend1: Array.from(document.querySelectorAll('#legend1 .legend-item')).map(x => x.textContent.trim()),
      // Section 2
      cashLabels: cash.data.datasets.map(d => d.label),
      cashSpan: [xs(inc)[0], xs(inc).slice(-1)[0]],
      incFirst: inc.data[0].y,
      incAfterRetire: inc.data[retIdx + 1].y,
      spendFlat: spend.data.every(p => Math.abs(p.y - spend.data[0].y) < 0.01),
      fill: inc.fill,
      fillTargetLabel: cash.data.datasets[inc.fill.target] ? cash.data.datasets[inc.fill.target].label : null,
      yTitle: cash.options.scales.y.title.text,
      /* Two stacked panes on ONE chart: the flows on `y`, the balance on
         `yBal` below it. Neither is a second axis on the other's plot area,
         which is what a right-hand axis would be. */
      scaleIds: Object.keys(cash.options.scales),
      cashHasSecondAxis: !!cash.options.scales.y2,
      flowAxisOf: inc.yAxisID, balAxisOf: bal.yAxisID,
      flowStack: {stack: cash.options.scales.y.stack, weight: cash.options.scales.y.stackWeight},
      balStack: {stack: cash.options.scales.yBal.stack, weight: cash.options.scales.yBal.stackWeight},
      gapStack: cash.options.scales.yBalGap ? {
        stack: cash.options.scales.yBalGap.stack,
        weight: cash.options.scales.yBalGap.stackWeight,
        ticks: cash.options.scales.yBalGap.ticks.display,
        grid: cash.options.scales.yBalGap.grid.display,
        border: cash.options.scales.yBalGap.border.display
      } : null,
      balTitle: cash.options.scales.yBal.title.text,
      balSpan: [xs(bal)[0], xs(bal).slice(-1)[0]],
      balSeries: bal ? bal.data.map(p => p.y) : null,
      balPeakIdx: bal ? bal.data.reduce((best, p, k) => p.y > bal.data[best].y ? k : best, 0) : null,
      marker: !!label(cash, 'Retire at 60'),
      // One rule down the whole picture: one keyed dataset, drawn full height
      // by the rules plugin at the retirement year.
      markerCount: cash.data.datasets.filter(d => d.label === 'Retire at 60').length,
      markerRule: (() => {
        const rules = (cash.options.plugins.ffRules || {}).rules || [];
        const k = cash.data.datasets.findIndex(d => d.label === 'Retire at 60');
        const rule = rules.find(x => x.dataset === k);
        return rule ? {x: rule.x, empty: cash.data.datasets[k].data.length === 0} : null;
      })(),
      stillHasPotLines: !!(label(cash, 'Your pot') || label(cash, 'Your pot after a crash')),
      legend2: Array.from(document.querySelectorAll('#legend2 .legend-item')).map(x => x.textContent.trim()),
      legend3: !!document.getElementById('legend3'),
      /* Every entry with the swatch it draws. SharedLegend stashes the spec on
         the element, which is both what the page draws the swatch from and
         what the exporters read back, so reading it here checks all three at
         once. */
      legend2Specs: Array.from(document.querySelectorAll('#legend2 .legend-item')).map(el => {
        const spec = JSON.parse(el.dataset.swatch);
        return {label: el.querySelector('.legend-label').textContent.trim(),
                type: spec.type, color: spec.color, fill: spec.fill, fill2: spec.fill2,
                rects: el.querySelectorAll('svg rect').length};
      })
    };
  });

  // ── Section 1 ──
  check('F43 the path chart runs the whole plan, not just the run-up',
    r.pathSpan[0] === r.thisYear && r.pathSpan[1] === r.thisYear + r.years,
    `${r.pathSpan.join('..')} for ages ${r.ageNow}..${r.ageDie}`);
  check('F43b it plots exactly three lines and a band: pot needed, investment outcome, money deposited',
    r.pathLabels.filter(l => /Worst 10%|Best 10%/.test(l)).length === 2 &&
    r.pathLabels.includes('Pot needed to stop here') &&
    r.pathLabels.includes('Investment outcome') &&
    r.pathLabels.includes('Money deposited') &&
    !r.hasMedianLine,
    r.pathLabels.join(' | '));
  check('F43c and it never withdraws: the investment line only ever climbs, retirement age or not',
    r.pathNeverDips && r.depSpan[1] > r.depAtRetire + 1,
    `deposits ${r.depAtRetire.toFixed(0)} at ${r.ageRetire} still climbing to ${r.depSpan[1].toFixed(0)} at ${r.ageDie}`);
  check('F43d the legend says which line is which, and that nothing is drawn on',
    r.legend1.some(l => /pot needed to stop here/i.test(l)) &&
    r.legend1.some(l => /never drawn on/i.test(l)) &&
    r.legend1.some(l => /money deposited/i.test(l)) &&
    r.legend1.some(l => /range of outcomes/i.test(l)),
    r.legend1.join(' | '));
  check('F43e and it carries one y axis, because everything on it is a balance',
    r.pathHasBalanceAxis, r.pathHasBalanceAxis ? 'single axis' : 'a second axis appeared');

  // ── Section 2 ──
  check('F44 the cashflow chart plots income against spending',
    r.spendFlat === true && r.incFirst > 0,
    `income starts ${r.incFirst.toFixed(0)}, spending flat ${r.spendFlat}`);
  check('F44b over the same years as the first, so the two sections line up',
    r.cashSpan[0] === r.thisYear && r.cashSpan[1] === r.thisYear + r.years,
    r.cashSpan.join('..'));
  check('F44c income falls away once you stop, with no pension to replace it',
    r.incAfterRetire === 0, `${r.incAfterRetire} the year after retiring`);
  check('F44d and the gap between them is filled on both sides, in two colours',
    !!r.fill && r.fillTargetLabel === 'Spending' && !!r.fill.above && !!r.fill.below &&
    r.fill.above !== r.fill.below,
    r.fill ? `to ${r.fillTargetLabel}, ${r.fill.above} / ${r.fill.below}` : 'no fill');
  check('F44e the flow axis says it is a yearly flow, not a balance',
    /a year/i.test(r.yTitle || ''), r.yTitle);
  /* A stock and a flow cannot share a scale: a balance in the millions drawn
     over a spending line in the tens of thousands leaves both against rules
     belonging to neither. They are one picture though, so the balance is a
     STACKED PANE under the flows in the same chart rather than a second axis
     across the same plot area — and rather than a second chart, which is what
     used to let a year drift out of line between them. */
  check('F44f the balance has a pane of its own under the flows, not an axis across them',
    !r.cashHasSecondAxis && r.flowAxisOf === 'y' && r.balAxisOf === 'yBal' &&
    r.flowStack.stack && r.flowStack.stack === r.balStack.stack &&
    r.balStack.weight < r.flowStack.weight && /^Balance/.test(r.balTitle || ''),
    `flows on ${r.flowAxisOf} (weight ${r.flowStack.weight}), balance on ${r.balAxisOf} ` +
    `(weight ${r.balStack.weight}), stack "${r.flowStack.stack}", titled "${r.balTitle}"`);
  /* Chart.js stacks the scales of a group in the order they are DEFINED,
     bottom one first, so the balance pane has to be written onto the options
     before the flow axis or the picture comes out upside down. */
  check('F44f2 and it is defined first, which is what puts it underneath',
    r.scaleIds.indexOf('yBal') < r.scaleIds.indexOf('y') && r.scaleIds.indexOf('yBal') > -1,
    r.scaleIds.join(', '));
  /* A seam between the two panes, so they read as two pictures rather than
     one picture with a line drawn through the middle of it. It is a third
     scale in the same stack, sitting between the two, that plots nothing and
     draws nothing: no ticks, no gridlines, no border, only its share of the
     height — and a small share, or it stops being a seam and starts being
     empty chart. */
  check('F44f4 a gap separates the two panes',
    !!r.gapStack && r.gapStack.stack === r.flowStack.stack &&
    r.gapStack.weight > 0 && r.gapStack.weight < r.balStack.weight / 2,
    r.gapStack ? `weight ${r.gapStack.weight} in stack "${r.gapStack.stack}" ` +
                 `against ${r.balStack.weight} for the balance` : 'no gap scale');
  check('F44f4b and the gap itself draws nothing at all',
    !!r.gapStack && r.gapStack.ticks === false && r.gapStack.grid === false &&
    r.gapStack.border === false,
    r.gapStack ? `ticks ${r.gapStack.ticks}, grid ${r.gapStack.grid}, border ${r.gapStack.border}` : 'no gap scale');
  check('F44f4c and it sits between the two panes, not above or below both',
    r.scaleIds.indexOf('yBal') < r.scaleIds.indexOf('yBalGap') &&
    r.scaleIds.indexOf('yBalGap') < r.scaleIds.indexOf('y'),
    r.scaleIds.join(', '));
  check('F44f2b and it spans exactly the same years, so a year lines up between the two',
    r.balSpan[0] === r.cashSpan[0] && r.balSpan[1] === r.cashSpan[1],
    `${r.balSpan.join('..')} vs ${r.cashSpan.join('..')}`);
  /* The shaded gap is ONE quantity — what income leaves over — and the two
     colours are its sign, so it is one legend entry with a swatch split down
     the middle rather than two entries a reader has to add up. */
  /* ONE ENTRY FOR THE FILL, and the check has to survive a rename. Banning
     the old wording would not: split it back into "Surplus" and "Deficit" and
     a label test passes while the key has two entries again. So the invariant
     is stated structurally instead: exactly one entry carries the colours the
     flows are filled with, it carries BOTH of them, and it is drawn as one
     block split in two. A split into two entries gives each of them one
     colour, and every clause here fails at once.

     The balance pane has a shaded block of its own now, the range of
     balances, so "one filled block in the key" is no longer the invariant:
     that one is pinned by F66 and set aside here by what it carries: the
     balance's hue, never either flow colour. */
  const fills = [r.fill && r.fill.above, r.fill && r.fill.below];
  const carries = c => r.legend2Specs.filter(x => x.fill === c || x.fill2 === c);
  const blocks = r.legend2Specs.filter(x => x.type === 'area' && fills.some(c => x.fill === c || x.fill2 === c));
  const bandBlocks = r.legend2Specs.filter(x => x.type === 'area' && !blocks.includes(x));
  check('F44g the key names each line once, the fill once, and the range of balances',
    r.legend2Specs.length === 6 &&
    r.legend2Specs.some(x => /^income$/i.test(x.label)) &&
    r.legend2Specs.some(x => /^spending$/i.test(x.label)) &&
    r.legend2Specs.some(x => /retire at/i.test(x.label)) &&
    r.legend2Specs.some(x => /^balance/i.test(x.label)) &&
    r.legend2Specs.some(x => /^savings\/withdrawal$/i.test(x.label)) &&
    bandBlocks.length === 1 && bandBlocks.every(x => /range of balances/i.test(x.label)),
    r.legend2Specs.map(x => x.label).join(' | '));
  check('F44g2 exactly one entry stands for the shaded gap, whatever it is called',
    blocks.length === 1 && blocks[0].rects === 2,
    blocks.length === 1
      ? `"${blocks[0].label}", drawn as ${blocks[0].rects} halves`
      : `${blocks.length} blocks carry the flow colours: ${blocks.map(x => x.label).join(', ')}`);
  /* And it is the chart's own two colours, read off the dataset's fill rather
     than restated, so recolouring the chart cannot leave a stale key behind —
     nor can either colour wander off into an entry of its own. */
  check('F44g2b and it carries both of the colours the chart actually fills with',
    blocks.length === 1 && fills.every(c => !!c) && fills[0] !== fills[1] &&
    fills.every(c => carries(c).length === 1 && carries(c)[0] === blocks[0]),
    `chart fills ${fills.join(' / ')}; key block has ${blocks.length === 1 ? blocks[0].fill + ' / ' + blocks[0].fill2 : 'n/a'}`);
  /* One card, one key: the balance rides in the same legend as the flows, and
     the retirement rule — drawn once in each pane — is ONE entry, so hiding it
     takes the whole rule down the picture rather than half of it. */
  check('F44g3 one key covers both panes, and the retirement rule is one entry drawn the full height',
    !r.legend3 && r.legend2.some(l => /^balance/i.test(l)) &&
    r.legend2.filter(l => /retire at 60/i.test(l)).length === 1 &&
    r.markerCount === 1 && !!r.markerRule && r.markerRule.empty &&
    !r.legend2.some(l => /right axis/i.test(l)),
    `${r.legend2.join(' | ')}  ||  rule ${JSON.stringify(r.markerRule)}`);
  /* The key is grouped by pane rather than each label saying where to look:
     an "Upper panel:" row for the flows and the retirement rule, a "Lower
     panel:" row for the balance and everything read against it. The export
     carries the same rows, each led by its name, and a group whose entries
     are all hidden drops out of it whole. */
  {
    const g = await page.evaluate(() => {
      const F = window.__FF;
      const groups = [...document.querySelectorAll('#legend2 .legend-group')].map(el => ({
        head: el.querySelector('.legend-group-label').textContent.trim(),
        items: [...el.querySelectorAll('.legend-item')].map(i => i.textContent.trim())
      }));
      const measure = s => s.length * 6;
      const rows = () => F.legendRowsOf('legend2', measure, 4000, 22, 7, 20)
        .map(r => ({head: r.head, items: r.items.map(i => i.label), width: r.width, headW: r.headW}));
      const all = rows();
      // Hide every lower-panel entry and read the export rows again.
      const lower = [...document.querySelectorAll('#legend2 .legend-group')][1];
      const clicks = [...lower.querySelectorAll('.legend-item')];
      clicks.forEach(el => el.click());
      const upperOnly = rows();
      clicks.forEach(el => el.click());
      return {groups, all, upperOnly, grouped: document.getElementById('legend2').classList.contains('legend-grouped'),
              flat1: document.querySelectorAll('#legend1 .legend-group').length};
    });
    const up = g.groups[0], lo = g.groups[1];
    check('F44g4 the key is grouped by pane: the flows under "Upper panel", the balance under "Lower panel"',
      g.grouped && g.groups.length === 2 && up.head === 'Upper panel:' && lo.head === 'Lower panel:' &&
      ['Income', 'Spending', 'Savings/Withdrawal'].every(l => up.items.includes(l)) && up.items.some(l => /^retire at/i.test(l)) &&
      lo.items[0] === 'Balance' && lo.items.some(l => /^range of balances/i.test(l)) &&
      !g.groups.some(x => x.items.some(l => /panel/i.test(l))) && g.flat1 === 0,
      g.groups.map(x => `${x.head} ${x.items.join(', ')}`).join('  ||  '));
    check('F44g5 and the export carries the same rows, each led by its pane, with a hidden pane left out whole',
      g.all.length === 2 && g.all[0].head === 'Upper panel:' && g.all[1].head === 'Lower panel:' &&
      JSON.stringify(g.all[0].items) === JSON.stringify(up.items) &&
      JSON.stringify(g.all[1].items) === JSON.stringify(lo.items) &&
      g.all.every(r => r.headW > 0 && r.width > r.headW) &&
      g.upperOnly.length === 1 && g.upperOnly[0].head === 'Upper panel:',
      g.all.map(r => `${r.head} ${r.items.length} entries`).join(', ') + `; lower hidden: ${g.upperOnly.length} row`);
  }
  /* The shape the two sections exist for, and the one identity that ties them
     together: the cashflow balance IS the section 1 accumulation right up to
     the retirement month, and is strictly below it from the next month on,
     because one keeps paying in and the other has started taking out. They are
     two answers to two questions, and they agree exactly where they should. */
  {
    const same = await page.evaluate(() => {
      const res = window.__FF.last, accM = window.__FF.accMonths(res.P);
      let worstBefore = 0, minGapAfter = Infinity;
      for(let t = 0; t <= accM; t++) worstBefore = Math.max(worstBefore, Math.abs(res.acc[t] - res.det[t]));
      for(let t = accM + 1; t < res.det.length; t++) minGapAfter = Math.min(minGapAfter, res.acc[t] - res.det[t]);
      return {worstBefore, minGapAfter, accM};
    });
    check('F44h the cashflow balance is the section 1 line up to the retirement month, and below it after',
      same.worstBefore < 0.01 && same.minGapAfter > 0,
      `largest gap before ${same.worstBefore.toExponential(2)}, smallest gap after ${same.minGapAfter.toFixed(0)}`);
  }
  // And on a plan that is not overfunded, the balance really does top out the
  // year you stop, which is the picture the section is for.
  {
    const peak = await page.evaluate(() => {
      const F = window.__FF;
      const res = F.compute(Object.assign({}, F.UI_DEFAULTS, {ageRetire: 50, savings: 20000, assets: 50000, showReal: true}));
      const det = F.tableRows(res).map(x => x.balance);
      let best = 0;
      det.forEach((v, k) => { if(v > det[best]) best = k; });
      return {best, retIdx: Math.round(res.P.ageRetire - res.P.ageNow), last: det[det.length - 1], top: det[best]};
    });
    check('F44h2 and on a plan that is not overfunded it tops out the year you stop',
      peak.best === peak.retIdx && peak.last < peak.top,
      `peak at year ${peak.best}, retirement at ${peak.retIdx}`);
  }
  /* THE BALANCE IS PLOTTED AS IT COMES OUT. A plan that runs out does not stop
     at nothing: the engine keeps compounding the shortfall, which is what the
     table and the "Left at" card report, and the chart used to be the one
     place on the page that flattened it against the axis instead. So the
     plotted series is checked against the engine's own figures, negatives and
     all, and the axis has to open under zero to show it. No caption says so:
     a line drawn below the axis, with a negative "Left at", is the statement. */
  {
    const r2 = await page.evaluate(() => {
      const F = window.__FF;
      const $ = id => document.getElementById(id);
      const before = {sav: $('savings').value, ass: $('assets').value, ret: $('ageRetire').value};
      $('savings').value = '2,000'; $('assets').value = '0'; $('ageRetire').value = '45';
      F.render();
      const cash = window.__charts.find(c => c.data.datasets.some(d => d.label === 'Income'));
      const bal = cash.data.datasets.find(d => d.label === 'Balance');
      const res = F.last;
      const rows = F.tableRows(res).map(x => x.balance);
      const worst = bal.data.reduce((w, p, k) => Math.max(w, Math.abs(p.y - rows[k])), 0);
      const out = {
        lowest: Math.min.apply(null, bal.data.map(p => p.y)),
        tableLowest: Math.min.apply(null, rows),
        worst,
        /* The bound is no longer written into the configuration — a
           configured bound is a USER bound, which Chart.js restores after the
           refit has run. The fitter the chart hands the plugin IS the axis, so
           the opening bound is what it returns for the opening window. */
        axisMin: cash.options.plugins.sharedYFit.fit.yBal(
          cash.options.scales.x.min, cash.options.scales.x.max).min,
        left: $('mLeft').textContent,
        leftSub: $('mLeftSub').textContent
      };
      $('savings').value = before.sav; $('assets').value = before.ass; $('ageRetire').value = before.ret;
      F.render();
      return out;
    });
    check('F44f3 a pot that runs out is drawn below zero, exactly as the table reports it',
      r2.lowest < 0 && r2.worst < 0.01 && close(r2.lowest, r2.tableLowest, 0.01),
      `chart floor ${r2.lowest.toFixed(0)}, table floor ${r2.tableLowest.toFixed(0)}, ` +
      `largest disagreement ${r2.worst.toExponential(2)}`);
    check('F44f3b and the axis opens under zero to show it, with "Left at" reading the shortfall',
      r2.axisMin < 0 && /^−/.test(r2.left) && /ran out/i.test(r2.leftSub),
      `axis opens at ${r2.axisMin.toFixed(0)}, "Left at" reads ${r2.left} — "${r2.leftSub}"`);
  }
  check('F44i and the retirement year is marked, not left to be counted',
    r.marker, r.marker ? 'marked' : 'no marker');
  check('F44j the four-pot drawdown it replaced is still gone', !r.stillHasPotLines,
    r.stillHasPotLines ? 'pot lines still plotted' : 'replaced');
}

console.log('\n── The range of balances ──');

/* F66: the cashflow balance carries a shaded range, from the worst tenth of
   the futures to the best. It is the "Chance it works" card drawn out, so it
   is held to the replay and to the card rather than to itself:

   - the band is REPLAYED here from the replay's own flows, its own pot at
     retirement (refLifetime, or refChanceAt for a chance above 50%) and its
     own Gaussian conditioning (refStream), taking nothing from the page;
   - the card is replayed by walking the requirement backwards on the
     replay's conditional discount factors and inverting its own normal
     distribution (refSuccess);
   - and the shading has to say what the card says: the worst-tenth edge ends
     above zero (above the bequest, for Leave a Legacy) when more than nine
     futures in ten work, and under it when fewer do. The band and the card
     each read their own factor, so this holds away from the 90% line itself,
     which is what F66e measures. */

// The page's own band and card.
const pageFan = ui => page.evaluate(u => {
  const F = window.__FF;
  const full = Object.assign({}, F.UI_DEFAULTS, u);
  const res = F.compute(full);
  return {dd: res.dd, success: res.successAtPlan, pot: res.potAtRetire};
}, ui);

const worstRel = (a, b) => {
  let w = 0;
  for(let k = 0; k < Math.max(a.length, b.length); k++){
    const x = a[k], y = b[k];
    if(typeof x !== 'number' || typeof y !== 'number') return Infinity;
    w = Math.max(w, Math.abs(x - y) / Math.max(1, Math.abs(y)));
  }
  return w;
};

{
  const plans = {
    'defaults, Just Die': {},
    'Leave a Legacy': {mode: 'legacy', legacy: 500000},
    'Die Rich on a frozen pension that starts after retirement':
      {mode: 'rich', pensionOn: true, pensionStartAge: 67, pensionAmount: 20000, pensionIndexed: false, ret: 8},
    'net income model, indexed pension from 60': {savingsMode: 'income', savings: 120000, savingsPeriod: 'yearly',
      pensionOn: true, pensionStartAge: 60, pensionAmount: 15000},
    'stopping today': {ageRetire: 30, assets: 2500000},
    'a volatile portfolio': {std: 30},
    'a plan that runs out': {savings: 2000, assets: 0, ageRetire: 45},
    'at 90% chance, so the pot is the chance line’s': {chance: 90, ageRetire: 50}
  };
  const bandBad = [], cardBad = [], lineBad = [], orderBad = [];
  const cardDetail = [];
  for(const [name, over] of Object.entries(plans)){
    const ui = Object.assign({}, base, over), p = refParams(ui);
    const pg = await pageFan(ui);
    const rf = refFanEdges(p, ui.chance);
    if(!pg.dd || !rf){ bandBad.push(`${name}: no band`); continue; }
    const w = Math.max(...['p10', 'p90'].map(q => worstRel(pg.dd.bands[q], rf.edges[q])));
    if(!(w < 1e-9) || pg.dd.startYear !== rf.start) bandBad.push(`${name} (${w.toExponential(1)})`);
    const want = refSuccess(p, rf.pot);
    if(!(Math.abs(pg.success - want) < 1e-6)) cardBad.push(`${name}: card ${pg.success.toFixed(6)}, replay ${want.toFixed(6)}`);
    cardDetail.push(`${(pg.success * 100).toFixed(1)}%`);
    // The fan opens ON the expected line: every edge equals it at the first year.
    const opens = refChanceAt(p, Math.min(rf.start * 12, rf.line.length - 1), ui.chance);
    if(!['p10', 'p90'].every(q => Math.abs(pg.dd.bands[q][0] - opens) <= 1e-6 * Math.max(1, Math.abs(opens))))
      lineBad.push(name);
    for(let k = 0; k < pg.dd.bands.p10.length; k++){
      const b = pg.dd.bands;
      if(!(b.p10[k] <= b.p90[k] + 1e-6 * Math.max(1, Math.abs(b.p90[k])))){ orderBad.push(`${name} year ${k}`); break; }
    }
  }
  const nPlans = Object.keys(plans).length;
  check(`F66 every edge of the band matches the replay, year by year, on ${nPlans} plans`,
    bandBad.length === 0, bandBad.join(', ') || 'agrees to 1e-9 everywhere');
  check('F66b and the "Chance it works" figure is the replay\'s on every one of them',
    cardBad.length === 0, cardBad.join(', ') || `agrees on every plan: ${cardDetail.join(', ')}`);
  check('F66c the fan opens on the expected balance, the year the draws begin',
    lineBad.length === 0, lineBad.join(', ') || 'every edge starts on the line');
  check('F66d and the edges never cross: the worst 10% always under the best 10%',
    orderBad.length === 0, orderBad.join(', ') || 'ordered every year');
}

// F66e: the shading says what the card says. With no pension a future that
// runs out stays out, so the worst-tenth edge ends above zero when more than
// nine futures in ten work, and under it when fewer do. The band and the card
// read their own factor each, so the two may disagree only near 90% itself:
// within 3 points of it, which the sweep also reports. Swept over the whole
// slider, so the chance runs from nothing to everything. Leave a Legacy is
// the same sweep against the bequest instead of zero.
for(const [mode, over] of [['Just Die', {}], ['Leave a Legacy', {mode: 'legacy', legacy: 500000}]]){
  const bad = [], seen = [], near = [];
  for(let ar = 35; ar <= 75; ar += 1){
    const ui = Object.assign({}, base, {ageRetire: ar}, over);
    const pg = await pageFan(ui);
    if(!pg.dd) continue;
    const p = refParams(ui);
    const floor = p.mode === 'legacy' ? p.legacy : 0;
    const last = pg.dd.bands.p10[pg.dd.bands.p10.length - 1];
    const s = pg.success;
    seen.push(Math.round(s * 100));
    if((last >= floor - 1e-6) !== (s > 0.9)){
      if(Math.abs(s - 0.9) < 0.03) near.push(`${ar} at ${(s * 100).toFixed(1)}%`);
      else bad.push(`retire ${ar}: worst 10% ends at ${last.toFixed(0)} on ${(s * 100).toFixed(1)}%`);
    }
  }
  check(`F66e ${mode}: the band ends short exactly when the card says fewer than 90% work`,
    bad.length === 0 && Math.min(...seen) === 0 && Math.max(...seen) === 100,
    bad.slice(0, 3).join(', ') || `swept ${seen.length} retirement ages, chance ${Math.min(...seen)}%..${Math.max(...seen)}%` +
      (near.length ? `; differ only beside 90%: ${near.join(', ')}` : ', never differ'));
}

// F66f: at zero volatility there is one future, so every edge IS the expected
// balance, to the cent, and so is what the chart plots.
{
  const r = await page.evaluate(() => {
    const F = window.__FF, $ = id => document.getElementById(id);
    const was = {std: $('std').value, real: $('showReal').checked};
    $('std').value = '0'; $('showReal').checked = false;
    F.render();
    const cash = F.charts.cashflows, get = l => cash.data.datasets.find(d => d.label === l);
    const bal = get('Balance');
    const byX = {}; bal.data.forEach(p => { byX[p.x] = p.y; });
    let worst = 0, n = 0;
    ['Balance, best 10%', 'Balance, worst 10%'].forEach(l => {
      get(l).data.forEach(p => { worst = Math.max(worst, Math.abs(p.y - byX[p.x])); n++; });
    });
    $('std').value = was.std; $('showReal').checked = was.real;
    F.render();
    return {worst, n};
  });
  check('F66f at zero volatility every plotted edge is the expected balance, to the cent',
    r.n > 0 && r.worst < 0.01, `${r.n} points, largest gap ${r.worst.toExponential(2)}`);
}

// F66g: what is plotted is the engine's band in the money on screen, in both
// moneys, on the balance pane, over the same years as the balance line.
for(const real of [false, true]){
  await page.evaluate(v => { document.getElementById('showReal').checked = v; window.__FF.render(); }, real);
  const ui = Object.assign({}, DEFAULTS, await page.evaluate(() => window.__FF.readInputs()));
  const rf = refFanEdges(refParams(ui), ui.chance);
  const r = await page.evaluate(() => {
    const F = window.__FF, cash = F.charts.cashflows;
    const get = l => cash.data.datasets.find(d => d.label === l);
    const pick = d => ({axis: d.yAxisID, xs: d.data.map(p => p.x), ys: d.data.map(p => p.y),
                        noAutoFit: !!d.noAutoFit, fill: d.fill, bg: d.backgroundColor, order: d.order});
    const bal = get('Balance');
    return {
      showReal: F.last.ui.showReal, infl: F.last.P.inflation, thisYear: F.last.thisYear,
      balXs: bal.data.map(p => p.x), balOrder: bal.order, balFill: bal.fill,
      b10: pick(get('Balance, best 10%')), w10: pick(get('Balance, worst 10%')),
      idx: ['Balance, best 10%', 'Balance, worst 10%'].map(l => cash.data.datasets.findIndex(d => d.label === l)),
      bands: cash.data.datasets.filter(d => /^Balance, (best|worst)/.test(d.label)).length
    };
  });
  const scaleOf = x => r.showReal ? 1 : Math.pow(1 + r.infl, x - r.thisYear);
  const want = (edges, xs) => xs.map((x, k) => edges[k] * scaleOf(x));
  const err = Math.max(worstRel(r.b10.ys, want(rf.edges.p90, r.b10.xs)), worstRel(r.w10.ys, want(rf.edges.p10, r.w10.xs)));
  check(`F66g the plotted band is the replay in ${real ? 'today\u2019s' : 'future\u2019s'} money`,
    r.showReal === real && err < 1e-9, `largest relative gap ${err.toExponential(2)}`);
  if(real) continue;   // the rest reads the same structure in either money
  const sameYears = [r.b10, r.w10].every(d =>
    d.axis === 'yBal' && d.xs[0] === r.thisYear + rf.start && d.xs[d.xs.length - 1] === r.balXs[r.balXs.length - 1]);
  check('F66h one band, on the balance pane, from the retirement year to the last year the balance is drawn',
    r.bands === 2 && sameYears, `${r.bands} edges, ${r.b10.xs[0]}..${r.b10.xs[r.b10.xs.length - 1]} on ${r.b10.axis}, balance ends ${r.balXs[r.balXs.length - 1]}`);
  /* One fill, from the upper edge down to the lower, and the line drawn over
     it. The shading replaces the line's old fill to zero, which would have
     laid a second shade of the same blue under the band. */
  check('F66i the band is filled from its upper edge to its lower one, under the line',
    r.b10.fill === r.idx[1] && r.w10.fill === false && r.b10.order > r.balOrder && r.w10.order > r.balOrder &&
    r.balFill === false, `best 10% fills to #${r.b10.fill}, line fill ${r.balFill}`);
}

/* F66j: what the balance pane is sized to. The line and zero are what it is
   read against, so the axis always holds both, on the opening view and zoomed;
   the band only earns a margin of BAND_ROOM (30%) of that span on either side
   and is clipped past it, so a band ten times wider than the line cannot
   flatten it. The margin is what shows a failing tail: a band that dips under
   zero has to open the axis under zero even when the line never goes there. */
{
  const r = await page.evaluate(() => {
    const F = window.__FF, $ = id => document.getElementById(id);
    const was = $('ageRetire').value;
    const out = [];
    for(const ar of [40, 47, 55, 65]){
      $('ageRetire').value = String(ar); F.render();
      const cash = F.charts.cashflows, get = l => cash.data.datasets.find(d => d.label === l);
      const bal = get('Balance').data, lo = get('Balance, worst 10%').data, hi = get('Balance, best 10%').data;
      const x0 = cash.options.scales.x.min, x1 = cash.options.scales.x.max;
      for(const [a, b] of [[x0, x1], [x0 + (x1 - x0) / 2, x1]]){
        const fit = cash.$fitY.yBal(a, b);
        const inWin = arr => arr.filter(p => p.x >= a - 1 && p.x <= b + 1).map(p => p.y);
        const lineLo = Math.min(0, ...inWin(bal)), lineHi = Math.max(0, ...inWin(bal));
        out.push({ar, a, fit, lineLo, lineHi, bandLo: Math.min(...inWin(lo)), bandHi: Math.max(...inWin(hi)),
                  noAuto: get('Balance, worst 10%').noAutoFit && get('Balance, best 10%').noAutoFit});
      }
    }
    $('ageRetire').value = was; F.render();
    return out;
  });
  const bad = [];
  let dips = 0, clipped = 0;
  r.forEach(w => {
    const span = w.lineHi - w.lineLo, eps = 1e-6 * Math.max(1, span);
    const tag = `retire ${w.ar} from ${w.a.toFixed(0)}`;
    if(!(w.fit.min <= w.lineLo + eps && w.fit.max >= w.lineHi - eps)) bad.push(`${tag}: line or zero off the axis`);
    // No further than the line's own padded axis plus the band's margin,
    // replayed from the documented padding: a tenth of the span, 0.6 of it
    // below (never under an empty pot), 2.2 of it above.
    const pad = Math.max(span * 0.1, Math.abs(w.lineHi) * 0.02, 1);
    let lMin = w.lineLo - 0.6 * pad;
    if(w.lineLo >= 0 && lMin < 0) lMin = 0;
    const lMax = w.lineHi + 2.2 * pad, room = 0.3 * (lMax - lMin);
    if(w.fit.min < lMin - room - eps) bad.push(`${tag}: opens too far under (${w.fit.min.toFixed(0)} < ${(lMin - room).toFixed(0)})`);
    if(w.fit.max > lMax + room + eps) bad.push(`${tag}: opens too far over (${w.fit.max.toFixed(0)} > ${(lMax + room).toFixed(0)})`);
    if(w.bandLo < -eps){ dips++; if(!(w.fit.min < 0)) bad.push(`${tag}: band dips under zero but the axis does not`); }
    if(w.bandHi > w.fit.max || w.bandLo < w.fit.min) clipped++;
    if(!w.noAuto) bad.push(`${tag}: band edges not marked noAutoFit`);
  });
  check('F66j the balance pane always holds the line and zero, and the band only a clipped margin past them',
    bad.length === 0 && dips > 0 && clipped > 0,
    bad.slice(0, 3).join(', ') || `${r.length} windows, band under zero in ${dips} and shown under zero in all of them, clipped in ${clipped}`);
}

// F66k: the key. One shaded block in the balance's own hue, and it hides the
// pair of datasets it stands for.
{
  const r = await page.evaluate(() => {
    const F = window.__FF, cash = F.charts.cashflows;
    const items = [...document.querySelectorAll('#legend2 .legend-item')];
    const range = items.find(el => /range of balances, worst 10% to best 10%/i.test(el.textContent));
    const bal = cash.data.datasets.find(d => d.label === 'Balance');
    const vis = () => ['Balance, best 10%', 'Balance, worst 10%']
      .map(l => cash.isDatasetVisible(cash.data.datasets.findIndex(d => d.label === l)));
    const out = {range: range && JSON.parse(range.dataset.swatch), balColor: bal.borderColor,
                 middle: items.some(el => /middle half/i.test(el.textContent))};
    if(range){ range.click(); out.off = vis(); range.click(); }
    out.after = vis();
    return out;
  });
  const hue = c => String(c).slice(0, 7).toLowerCase();
  check('F66k the key carries the band as one block in the balance\u2019s hue',
    !!r.range && r.range.type === 'area' && hue(r.range.fill) === hue(r.balColor) && !r.middle,
    r.range ? `range ${r.range.fill}, line ${r.balColor}` : 'missing');
  check('F66l and the entry hides both edges together',
    JSON.stringify(r.off) === '[false,false]' && JSON.stringify(r.after) === '[true,true]',
    `off ${JSON.stringify(r.off)}, back ${JSON.stringify(r.after)}`);
}

// F66m: the two ends of the slider. Never stopping draws nothing, so there is
// no band and no key for one; stopping today opens the fan on today's assets.
{
  const r = await page.evaluate(() => {
    const F = window.__FF, $ = id => document.getElementById(id);
    const was = $('ageRetire').value;
    const bands = () => F.charts.cashflows.data.datasets.filter(d => /^Balance, (best|worst)/.test(d.label));
    const keys = () => [...document.querySelectorAll('#legend2 .legend-item')].filter(el => /balances/i.test(el.textContent)).length;
    $('ageRetire').value = String(F.last.P.ageDie); F.render();
    const never = {bands: bands().length, keys: keys(), dd: F.last.dd};
    $('ageRetire').value = String(F.last.P.ageNow); F.render();
    const b = bands();
    const today = {bands: b.length, keys: keys(), firstX: b.length ? b[0].data[0].x : null,
                   firstYs: b.map(d => d.data[0].y), assets: F.last.P.A0, thisYear: F.last.thisYear};
    $('ageRetire').value = was; F.render();
    return {never, today};
  });
  check('F66m never stopping draws no range, and keys none',
    r.never.bands === 0 && r.never.keys === 0 && r.never.dd === null,
    `${r.never.bands} band datasets, ${r.never.keys} key entries`);
  check('F66n stopping today opens the fan this year, on the assets you hold today',
    r.today.bands === 2 && r.today.keys === 1 && r.today.firstX === r.today.thisYear &&
    r.today.firstYs.every(v => Math.abs(v - r.today.assets) < 0.01),
    `opens ${r.today.firstX} at ${r.today.firstYs.map(v => v.toFixed(0)).join(' / ')}, assets ${r.today.assets}`);
}

// F66o: nothing is random, so the cashflow band is the same on every run.
{
  const band = 'JSON.stringify(F.drawdownBands(P, F.lifetimeSeries(P).balance).bands)';
  const a = await engine(Object.assign({}, base), band), b = await engine(Object.assign({}, base), band);
  check('F66o the cashflow band is the same on every run', a === b);
}

/* F66p: Leave a Legacy is funded only if the balance ends on the bequest, so
   the bequest is drawn across the balance pane as a dashed line: in today's
   money it is flat, in future's money it is the bequest in each year's money,
   the way the table and the "Left at" card state it. It is on the axis, it is
   keyed, and the other two goals, which have no bequest, draw none. */
{
  const r = await page.evaluate(() => {
    const F = window.__FF, $ = id => document.getElementById(id);
    const was = {mode: F.UI.mode, real: $('showReal').checked};
    const out = {};
    const setMode = m => { document.querySelector('input[name="ffmode"][value="' + m + '"]').checked = true; };
    for(const [key, mode, real] of [['legacyNom', 'legacy', false], ['legacyReal', 'legacy', true], ['die', 'die', false], ['rich', 'rich', false]]){
      $('showReal').checked = real; setMode(mode); F.render();
      const cash = F.charts.cashflows, d = cash.data.datasets.find(x => x.label === 'Target legacy');
      const bal = cash.data.datasets.find(x => x.label === 'Balance');
      out[key] = {
        mode: F.last.ui.mode, legacy: F.last.P.legacy, infl: F.last.P.inflation, thisYear: F.last.thisYear,
        present: !!d, keyed: [...document.querySelectorAll('#legend2 .legend-item')].some(el => /target legacy/i.test(el.textContent)),
        axis: d && d.yAxisID, dash: d && d.borderDash, color: d && d.borderColor,
        xs: d ? d.data.map(p => p.x) : [], ys: d ? d.data.map(p => p.y) : [], balXs: bal.data.map(p => p.x),
        onAxis: d ? (function(){
          const f = cash.$fitY.yBal(cash.options.scales.x.min, cash.options.scales.x.max);
          return d.data.every(p => p.y >= f.min && p.y <= f.max);
        })() : null
      };
    }
    $('showReal').checked = was.real; setMode(was.mode); F.render();
    return out;
  });
  const L = r.legacyNom, R = r.legacyReal;
  const nomErr = L.ys.reduce((w, y, k) => Math.max(w, Math.abs(y - L.legacy * Math.pow(1 + L.infl, L.xs[k] - L.thisYear))), 0);
  const realErr = R.ys.reduce((w, y) => Math.max(w, Math.abs(y - R.legacy)), 0);
  check('F66p Leave a Legacy draws the bequest as a dashed line on the balance pane, keyed and on the axis',
    L.mode === 'legacy' && L.present && L.keyed && L.axis === 'yBal' && Array.isArray(L.dash) && L.dash.length === 2 &&
    L.onAxis && JSON.stringify(L.xs) === JSON.stringify(L.balXs),
    `${L.present ? 'drawn' : 'missing'} on ${L.axis}, dash ${JSON.stringify(L.dash)}, ${L.xs[0]}..${L.xs[L.xs.length - 1]}`);
  check('F66q at the bequest in each year\u2019s money, and flat in today\u2019s',
    L.present && R.present && nomErr < 0.01 && realErr < 0.01 && L.ys[L.ys.length - 1] > L.ys[0],
    `future's money off by ${nomErr.toExponential(2)}, today's by ${realErr.toExponential(2)}`);
  check('F66r and Just Die and Die Rich, which leave no bequest, draw none',
    r.die.mode === 'die' && r.rich.mode === 'rich' && !r.die.present && !r.rich.present && !r.die.keyed && !r.rich.keyed,
    `die ${r.die.present}, rich ${r.rich.present}`);
}

/* F66s: zero is the line a balance is read against, so the balance pane draws
   it heavier than its other gridlines, in the axis text colour, and every
   other gridline is left as it was. */
{
  const r = await page.evaluate(() => {
    const cash = window.__FF.charts.cashflows, g = cash.options.scales.yBal.grid;
    const at = v => ({tick: {value: v}});
    const tok = n => getComputedStyle(document.body).getPropertyValue(n).trim();
    return {zeroColor: g.color(at(0)), otherColor: g.color(at(1e6)), zeroWidth: g.lineWidth(at(0)),
            otherWidth: g.lineWidth(at(-5e5)), text: tok('--chart-text'), grid: tok('--chart-grid')};
  });
  check('F66s the balance pane draws its zero line heavier, in the axis text colour',
    r.zeroColor === r.text && r.otherColor === r.grid && r.zeroWidth > r.otherWidth,
    `zero ${r.zeroColor} at ${r.zeroWidth}px, others ${r.otherColor} at ${r.otherWidth}px`);
}

console.log('\n── Two sections, one slider ──');

/* ── What the tooltip is pointing at ──
   Chart.js resolves an `index` tooltip by DATA INDEX: nearest element, then
   read that index out of every other dataset. Every series here is one point
   per year EXCEPT the droplines (two points) and the crossing marker (one), so
   hovering either of those asked for index 0 or 1 of the yearly series and the
   tooltip reported the FIRST YEAR of the plan under the hovered year's
   heading — the crossing dot in 2061 showing "Money deposited: $100k", which
   is the balance today. Matching by x VALUE is the fix. */
{
  const r = await page.evaluate(() => {
    const mode = window.Chart.Interaction.modes.ffXValue;
    const path = window.__charts.find(c => c.data.datasets.some(d => d.label === 'Investment outcome'));
    const opts = path.options;
    /* Hand-built metas in exactly the shape that broke: a yearly series, and a
       one-point marker sitting BETWEEN two of its samples. Indices 0 and 1 of
       the yearly series carry deliberately unmistakable values. */
    const years = [{x: 2026, y: 100}, {x: 2027, y: 200}, {x: 2028, y: 300}];
    const marker = [{x: 2027.3, y: 250}];
    const meta = (index, parsed, px) => ({
      index,
      data: parsed.map((p, i) => ({skip: false, getProps: () => ({x: px[i]})})),
      controller: {getParsed: i => parsed[i]}
    });
    const metas = [meta(0, years, [0, 100, 200]), meta(1, marker, [130])];
    const chart = {getSortedVisibleDatasetMetas: () => metas};
    const at = x => mode(chart, {x, y: 0}, {}, false).map(it => it.datasetIndex + ':' + it.index);
    const filter = opts.plugins.tooltip.filter;
    const drop = path.data.datasets.filter(d => d.label === 'Financially free');
    return {
      onYear: at(101),
      onMarker: at(128),
      mode: opts.interaction.mode,
      tipMode: opts.plugins.tooltip.mode,
      filtersDroplines: filter({dataset: {ffTipHide: true}}) === false &&
                        filter({dataset: {label: 'Investment outcome'}}) === true,
      // Two datasets share the crossing's label: the dot, and the rule that
      // drops from it to the axis. Only the dot is a reading.
      dropFlags: drop.map(d => !!d.ffTipHide)
    };
  });
  check('F58 the tooltip is resolved by x value, not by data index',
    r.mode === 'ffXValue' && r.tipMode === 'ffXValue', `${r.mode} / ${r.tipMode}`);
  check('F58b hovering a year reads that year out of the yearly series, and nothing else',
    r.onYear.length === 1 && r.onYear[0] === '0:1', r.onYear.join(', ') || 'nothing');
  check('F58c and hovering the marker between two samples answers for the marker',
    r.onMarker.length === 1 && r.onMarker[0] === '1:0', r.onMarker.join(', ') || 'nothing');
  check('F58d a dropline is a rule, not a reading, so it is filtered out of the tooltip',
    r.filtersDroplines && r.dropFlags.length === 2 &&
    r.dropFlags.filter(Boolean).length === 1,
    `filter ${r.filtersDroplines}, crossing datasets hidden: ${r.dropFlags.join(',')}`);
}

/* ── The hover card is keyed like the chart ──
   Chart.js paints one coloured square per tooltip row whatever the series is
   drawn with, so a dotted line, a shaded band and a ring marker all answered
   the hover as three identical squares while the key beside them showed three
   different marks. The card is the shared one now, and every row's mark comes
   from the SAME spec the key entry is built from, so the two cannot disagree.
   Both are read here: the spec the hover resolves for a dataset against the
   spec stashed on the legend entry that stands for it. */
{
  const r = await page.evaluate(() => {
    const path = window.__charts.find(c => c.data.datasets.some(d => d.label === 'Investment outcome'));
    const tip = path.options.plugins.tooltip;
    const ds = l => path.data.datasets.filter(d => d.label === l && !d.ffTipHide)[0];
    const rowSpec = l => JSON.stringify(window.SharedChartTip.spec(path, {dataset: ds(l), datasetIndex: 0}));
    const keySpec = l => {
      const el = [...document.querySelectorAll('#legend1 .legend-item')]
        .find(e => e.querySelector('.legend-label').textContent.trim().startsWith(l));
      return el ? el.dataset.swatch : null;
    };
    // Nothing the hover can list may resolve to a mark that draws nothing.
    const blank = path.data.datasets
      .filter(d => !d.ffTipHide)
      .filter(d => !window.SharedLegend.markup(window.SharedChartTip.spec(path, {dataset: d, datasetIndex: 0}), 1))
      .map(d => d.label);
    return {
      shared: tip.enabled === false && typeof tip.external === 'function',
      deposited: rowSpec('Money deposited'), depositedKey: keySpec('Money deposited'),
      worst: rowSpec('Worst 10%'), best: rowSpec('Best 10%'), rangeKey: keySpec('Range of outcomes'),
      free: rowSpec('Financially free'), freeKey: keySpec('Financially free at'),
      blank
    };
  });
  check('F62 the hover card is the shared one, not Chart.js\'s row of squares',
    r.shared, r.shared ? 'enabled:false with an external renderer' : 'still the canvas tooltip');
  check('F62b the deposited row is the dotted line the chart draws, exactly as the key shows it',
    r.deposited === r.depositedKey && /"dash":\[2,3\]/.test(r.deposited || ''), r.deposited);
  check('F62c both edges of the band answer with the band itself, not with nothing',
    r.worst === r.rangeKey && r.best === r.rangeKey, `worst ${r.worst} / best ${r.best}`);
  check('F62d and the crossing answers with its ring',
    r.free === r.freeKey && /"shape":"circle"/.test(r.free || ''), r.free);
  check('F62e no series the hover can list draws an empty mark',
    r.blank.length === 0, r.blank.join(', ') || 'every row carries its mark');
}

/* ── One x window, by construction ──
   The flows and the balance they leave behind are one picture, and now one
   chart: a year sits in the same place on both because there is a single pair
   of x axes underneath them. Nothing is carried across between charts any
   more, so nothing can fall out of step — the callbacks that used to mirror
   the window are gone with the second chart, and the path chart, which answers
   a different question on a different opening view, was never in the link. */
{
  const r = await page.evaluate(() => {
    const cash = window.__charts.find(c => c.data.datasets.some(d => d.label === 'Income'));
    const path = window.__charts.find(c => c.data.datasets.some(d => d.label === 'Investment outcome'));
    const win = c => ({x: [c.options.scales.x.min, c.options.scales.x.max],
                       xAge: [c.options.scales.xAge.min, c.options.scales.xAge.max]});
    const home = win(cash), pathHome = win(path);
    // The axes are sized by the refit, not by a configured bound, so the view
    // the chart opens on is read by driving it over the opening window.
    window.SharedZoom.refit(cash);
    const opened = {y: cash.options.scales.y.max, yBal: cash.options.scales.yBal.max};
    // The reader pinches the cashflow chart down to five years mid-plan. Both
    // panes are sized to that window in the one update the gesture triggers.
    ['x', 'xAge'].forEach(id => {
      cash.options.scales[id].min = home.x[0] + 10;
      cash.options.scales[id].max = home.x[0] + 15;
    });
    // The fitter is driven straight, the way a chart refits outside an update.
    window.SharedZoom.refit(cash);
    return {
      charts: window.__charts.length,
      oneChart: !!cash.data.datasets.find(d => d.label === 'Balance'),
      xScales: Object.keys(cash.options.scales).filter(id => /^x/.test(id)).sort(),
      noCallbacks: !cash.options.plugins.zoom.zoom.onZoom && !cash.options.plugins.zoom.pan.onPan &&
                   !path.options.plugins.zoom.zoom.onZoom && !path.options.plugins.zoom.pan.onPan,
      opened, zoomed: {y: cash.options.scales.y.max, yBal: cash.options.scales.yBal.max},
      pathAfter: win(path), pathHome
    };
  });
  const same = (a, b) => a[0] === b[0] && a[1] === b[1];
  check('F59 the flows and the balance are one chart, so the window is shared by construction',
    r.charts === 2 && r.oneChart && r.noCallbacks,
    `${r.charts} charts, balance on the flow chart ${r.oneChart}, nothing mirroring a window ${r.noCallbacks}`);
  check('F59b and one pair of x axes serves both panes, the calendar year and the age',
    r.xScales.join(',') === 'x,xAge', r.xScales.join(', '));
  check('F59c zooming it sizes BOTH panes to the years shown, in the one update',
    r.zoomed.y < r.opened.y && r.zoomed.yBal < r.opened.yBal,
    `flows ${r.opened.y.toFixed(0)} → ${r.zoomed.y.toFixed(0)}, ` +
    `balance ${r.opened.yBal.toFixed(0)} → ${r.zoomed.yBal.toFixed(0)}`);
  check('F59d while the path chart, which answers the other question, does not move',
    same(r.pathAfter.x, r.pathHome.x), r.pathAfter.x.join('..'));
  // Put the opening window back before anything downstream reads a chart.
  await page.evaluate(() => window.__FF.render());
}

/* ── The marked row in the year-by-year table ──
   The table belongs to Cashflows, where everything is measured at the age on
   the slider, so the row it picks out is the RETIREMENT year. It used to
   highlight the freedom age, which is Path to freedom's answer and cannot be
   read off a table the slider redraws. */
{
  const r = await page.evaluate(() => {
    const res = window.__FF.last;
    const rows = Array.from(document.querySelectorAll('#tableWrap tbody tr'));
    const marked = rows.map((tr, i) => tr.classList.contains('free') ? i : -1).filter(i => i >= 0);
    return {
      marked,
      retIdx: Math.round(res.P.ageRetire - res.P.ageNow),
      freeIdx: res.ffAge == null ? -1 : Math.ceil(res.ffAge - res.P.ageNow),
      markedAge: marked.length === 1 ? rows[marked[0]].children[1].textContent.trim() : null,
      strays: document.querySelectorAll('#tableWrap tr.retire').length,
      sub: document.getElementById('tableSub').textContent,
      // The detail rides in the (i) tip beside the one-line summary.
      subTip: (document.querySelector('#tableSub [data-tip]') || {getAttribute: () => ''})
                .getAttribute('data-tip')
    };
  });
  check('F60 exactly one row is marked, and it is the retirement year',
    r.marked.length === 1 && r.marked[0] === r.retIdx && r.strays === 0,
    `row ${r.marked.join(',')} of retIdx ${r.retIdx}, age ${r.markedAge}`);
  check('F60b which is a different row from the freedom age, so the move is real',
    r.freeIdx >= 0 && r.freeIdx !== r.retIdx,
    `freedom at row ${r.freeIdx}, retirement at row ${r.retIdx}`);
  check('F60c and the note under the table says so',
    /highlighted row is the year you retire/i.test(r.subTip) &&
    !/financially free/i.test(r.subTip), r.subTip.slice(-90));
}

/* ── Nothing on the page explains itself at length ──
   The board kickers, the ledes and the standing subtitle sentences are gone,
   and a tip that runs past a couple of lines is one nobody reads. */
{
  const r = await page.evaluate(() => {
    const tips = Array.from(document.querySelectorAll('[data-tip]'))
      .map(el => el.getAttribute('data-tip'));
    const longest = tips.reduce((a, b) => b.length > a.length ? b : a, '');
    return {count: tips.length, max: longest.length, longest: longest.slice(0, 70),
            over: tips.filter(t => t.length > 300).length};
  });
  check('F61 every tip is short enough to be read where it pops up',
    r.count > 20 && r.over === 0, `${r.count} tips, longest ${r.max} chars: "${r.longest}…"`);
}

/* F51: the two questions are independent, and the page has to prove it. How
   EARLY you could stop cannot depend on when you CHOOSE to stop, so dragging
   the slider from one end of its range to the other must leave section 1
   untouched — the freedom age, the pot-needed curve and the investment line
   alike — while moving every figure in section 2. */
{
  const r = await page.evaluate(() => {
    const F = window.__FF, $ = id => document.getElementById(id);
    const snap = () => {
      const res = F.last;
      const path = window.__charts.find(c => c.data.datasets.some(d => d.label === 'Investment outcome'));
      const line = l => path.data.datasets.find(d => d.label === l).data.map(p => Math.round(p.y));
      return {
        ff: res.ffAge,
        acc: line('Investment outcome').join(','),
        need: line('Pot needed to stop here').join(','),
        dep: line('Money deposited').join(','),
        freePot: $('mFreePot').textContent,
        // section 2
        needAt: res.needAtRetire, have: res.potAtRetire, left: res.leftAtDeath,
        succ: $('mSuccess').textContent,
        balRow30: F.tableRows(res)[40].balance
      };
    };
    const at = age => { $('ageRetire').value = age; F.render(); return snap(); };
    const out = [40, 55, 60, 75, 89].map(at);
    $('ageRetire').value = 60; F.render();
    return out;
  });
  const first = r[0];
  check('F51 the freedom age does not move when the retirement slider does',
    r.every(x => x.ff === first.ff), r.map(x => x.ff.toFixed(3)).join(' '));
  check('F51b nor does one pixel of the section 1 chart',
    r.every(x => x.acc === first.acc && x.need === first.need && x.dep === first.dep),
    r.every(x => x.acc === first.acc) ? 'all three lines identical at every slider position' : 'a line moved');
  check('F51c nor the pot the crossing happens at', r.every(x => x.freePot === first.freePot),
    r.map(x => x.freePot).join(' '));
  check('F51d while every figure in section 2 moves with it',
    new Set(r.map(x => x.needAt)).size === r.length &&
    new Set(r.map(x => x.have)).size === r.length &&
    new Set(r.map(x => x.left)).size === r.length &&
    new Set(r.map(x => x.balRow30)).size > 1,
    r.map(x => Math.round(x.needAt)).join(' / '));
}

/* F52: the retirement age is a SLIDER, capped by the two ages it sits between,
   and the number input it replaced is gone. Both ends have to be reachable and
   meaningful: the left is "stop today", the right is "never stop". */
{
  const r = await page.evaluate(() => {
    const F = window.__FF, $ = id => document.getElementById(id);
    const el = $('ageRetire');
    const inYouTab = !!document.querySelector('#tab-you #ageRetire');
    const before = {type: el.type, min: el.min, max: el.max, val: el.value,
                    readout: $('ageRetireVal').textContent,
                    inSection: !!document.querySelector('#boardCash #ageRetire'),
                    scale: [$('retireScaleMin').textContent, $('retireScaleMax').textContent]};
    // Move both ends and the slider has to follow them.
    $('ageNow').value = 45; $('ageDie').value = 70; F.render();
    const moved = {min: el.min, max: el.max, val: el.value, ui: F.UI.ageRetire};
    // A life expectancy dragged below the handle pulls the handle down with it.
    $('ageDie').value = 55; F.render();
    const squeezed = {max: el.max, val: el.value, ui: F.UI.ageRetire};
    // Both ends of the range are ordinary answers. The bounds are rewritten
    // during a render, so restore the ages first and only then grab the end.
    $('ageNow').value = 30; $('ageDie').value = 90; F.render();
    el.value = el.min; F.render();
    const today = {ui: F.UI.ageRetire, accM: F.accMonths(F.last.P), verdict: $('verdict').className,
                   left: F.last.leftAtDeath, scale: $('retireScaleMin').textContent,
                   note: $('mLeftSub').textContent};
    el.value = el.max; F.render();
    const never = {ui: F.UI.ageRetire, accM: F.accMonths(F.last.P), verdict: $('verdict').className,
                   left: F.last.leftAtDeath, scale: $('retireScaleMax').textContent,
                   note: $('mLeftSub').textContent};
    el.value = 60; F.render();
    return {before, moved, squeezed, today, never, inYouTab};
  });
  check('F52 the retirement age is a range slider, and the number input is gone from the panel',
    r.before.type === 'range' && !r.inYouTab && r.before.inSection,
    `${r.before.type}, in the You tab: ${r.inYouTab}, in the Cashflows board: ${r.before.inSection}`);
  check('F52b capped from age now to the life expectancy',
    r.before.min === '30' && r.before.max === '90', `${r.before.min}..${r.before.max}`);
  check('F52c and the cap follows both ages when they change',
    r.moved.min === '45' && r.moved.max === '70' && Number(r.moved.ui) === 60,
    `${r.moved.min}..${r.moved.max}, handle at ${r.moved.ui}`);
  check('F52d a life expectancy dragged under the handle pulls the handle down with it',
    r.squeezed.max === '55' && Number(r.squeezed.ui) <= 55,
    `max ${r.squeezed.max}, handle at ${r.squeezed.ui}`);
  check('F52e the readout and the two end labels name the ages, not raw numbers',
    /^\d/.test(r.before.readout) && /stop today/i.test(r.before.scale[0]) &&
    /never stop/i.test(r.before.scale[1]), r.before.scale.join(' … '));
  /* Both ends are named by the slider's own scale labels, so neither needs a
     caption under the chart saying the handle is where the reader just put
     it. What the end DOES to the plan is on the "Left at" card. */
  check('F52f the left end means stop today: no accumulation at all, and the page still works',
    r.today.ui === 30 && r.today.accM === 0 && /visible/.test(r.today.verdict) &&
    /stop today/i.test(r.today.scale),
    `accM ${r.today.accM}, left at 90 ${r.today.left.toFixed(0)}`);
  check('F52g the right end means never stop: nothing is ever drawn, and the page says so',
    r.never.ui === 90 && r.never.accM === 720 && /visible/.test(r.never.verdict) &&
    /never stop/i.test(r.never.scale) && /nothing is ever drawn/i.test(r.never.note),
    `accM ${r.never.accM}, left at 90 ${r.never.left.toFixed(0)}, "${r.never.note}"`);
}

/* F63: TWO verdicts, one per question. The banner at the top of the page
   carries what the slider cannot move — a broken pair of ages, a plan no pot
   of any size funds, and the age the crossing happens at. The verdict on the
   SLIDER'S OWN AGE hangs under the slider, because it is an answer about that
   control and it changes on every drag; the remedies that close the gap go
   with it. A slider-age verdict three screens above the hand doing the
   dragging is what this split exists to prevent. */
{
  const r = await page.evaluate(() => {
    const F = window.__FF, $ = id => document.getElementById(id);
    const read = () => ({
      top: {cls: $('verdict').className,
            head: ($('verdict').querySelector('h2') || {textContent: ''}).textContent.trim(),
            body: $('verdict').textContent.trim(),
            remedies: $('verdict').querySelectorAll('.remedies li').length},
      slider: {cls: $('verdictSlider').className,
               head: ($('verdictSlider').querySelector('h2') || {textContent: ''}).textContent.trim(),
               remedies: $('verdictSlider').querySelectorAll('.remedies li').length}
    });
    const set = o => { Object.keys(o).forEach(k => { $(k).value = o[k]; }); F.render(); };
    const el = $('verdictSlider');
    const where = {
      // Directly under the slider, inside the board header it belongs to.
      afterSlider: el.previousElementSibling === $('retireSlider'),
      inCashHead: !!document.querySelector('#boardCash .board-head #verdictSlider'),
      // And the banner is still the first thing in the main column.
      bannerOnTop: document.querySelector('main > .verdict') === $('verdict')
    };
    const out = {where};
    out.ok = read();
    set({savings: '6,000', assets: '0', ageRetire: '45'});
    out.late = read();
    set({savings: '0', assets: '0'});
    out.impossible = read();
    set({savings: '30,000', assets: '100,000', ageRetire: '60'});
    return out;
  });
  check('F63 the slider verdict is drawn directly under the slider, the banner still on top',
    r.where.afterSlider && r.where.inCashHead && r.where.bannerOnTop,
    `after the slider ${r.where.afterSlider}, in the Cashflows header ${r.where.inCashHead}, ` +
    `banner first in the column ${r.where.bannerOnTop}`);
  check('F63b "not by this age" is the slider’s verdict, with the remedies that close it',
    /warn/.test(r.late.slider.cls) && /^Not by 45\./.test(r.late.slider.head) &&
    r.late.slider.remedies > 0 && r.late.top.remedies === 0,
    `slider: "${r.late.slider.head}" (${r.late.slider.remedies} remedies) || banner: "${r.late.top.head}"`);
  check('F63c while the banner keeps the age the crossing happens at, and never names the slider',
    /good/.test(r.late.top.cls) && /financially free at/i.test(r.late.top.head) &&
    !/\b45\b/.test(r.late.top.body) && !/slider/i.test(r.late.top.head) &&
    !/\b60\b/.test(r.ok.top.head),
    `late: "${r.late.top.head}" || default: "${r.ok.top.head}"`);
  /* The one verdict that is NOT about the slider stays where a first-time
     reader meets it: no pot of any size funds this plan, whatever age the
     handle is on. The slider card says nothing at all, because a second red
     card under the handle would read as a second, different failure. */
  check('F63d but universal impossibility stays on top, and the slider card goes quiet',
    /bad/.test(r.impossible.top.cls) &&
    /never reach financial freedom/.test(r.impossible.top.head) &&
    !/visible/.test(r.impossible.slider.cls) && r.impossible.slider.head === '',
    `banner: "${r.impossible.top.head}" || slider card: "${r.impossible.slider.cls}"`);
  check('F63e and when the slider age does clear it, that is what the slider card says',
    /good/.test(r.ok.slider.cls) && /stopping at 60 works/i.test(r.ok.slider.head),
    r.ok.slider.head);
}

/* F64: the money you already hold is an investment figure, so it lives on the
   Investment tab beside the return it earns, not on the Goal tab with what you
   want the money to do. */
{
  const r = await page.evaluate(() => {
    const el = document.getElementById('assets');
    const panel = el.closest('.ctrl-panel');
    const row = el.closest('.field-row');
    const invest = document.getElementById('tab-invest');
    const rows = Array.from(invest.querySelectorAll('.field-row'));
    return {
      panel: panel ? panel.id : null,
      first: rows.indexOf(row) === 0,
      label: (row.querySelector('.field-label') || {textContent: ''}).textContent.trim().replace(/\s*\?$/, ''),
      tip: (row.querySelector('.tip-icon') || {}).dataset.tip || '',
      withReturn: !!invest.querySelector('#ret') && !!invest.querySelector('#std'),
      notInGoal: !document.querySelector('#tab-goal #assets'),
      prefix: !!document.getElementById('assetsPrefix')
    };
  });
  check('F64 invested assets today sits on the Investment tab, first, beside the return it earns',
    r.panel === 'tab-invest' && r.first && r.withReturn && r.notInGoal,
    `panel ${r.panel}, first row ${r.first}, return fields alongside ${r.withReturn}, off the Goal tab ${r.notInGoal}`);
  check('F64b and it kept its label, its currency prefix and a tip that points at the return below',
    /invested assets today/i.test(r.label) && r.prefix && /return below/i.test(r.tip),
    `"${r.label}", tip: "${r.tip}"`);
}

console.log('\n── The pension: rate, and whether it keeps its value ──');

/* F53: the pension can be entered per week, per month or per year, and either
   indexed to inflation or frozen. The period is pure arithmetic and has to be
   exact; the indexation is a real modelling choice and changes the answer. */
{
  const pots = {};
  for(const [amount, pensionPeriod] of [[52000, 'yearly'], [52000 / 12, 'monthly'], [1000, 'weekly']]){
    pots[pensionPeriod] = await engine(
      Object.assign({}, base, {pensionOn: true, amount, pensionAmount: amount, pensionPeriod}),
      'F.requiredPot(P, P.ageRetire)');
  }
  check('F53 the same pension entered per week, per month or per year gives the same pot',
    close(pots.yearly, pots.monthly, 1e-6) && close(pots.yearly, pots.weekly, 1e-6),
    `y ${pots.yearly.toFixed(4)} | m ${pots.monthly.toFixed(4)} | w ${pots.weekly.toFixed(4)}`);

  const peri = await engine(Object.assign({}, base, {pensionOn: true, pensionAmount: 1000, pensionPeriod: 'weekly'}),
    'P.pensionMonthly');
  check('F53b and a weekly figure is 52/12 of a month, not a quarter of one',
    close(peri, 1000 * 52 / 12, 1e-9), `${peri.toFixed(4)} a month`);

  // Indexation, against the replay's own discount-factor formulation.
  const idxUi = Object.assign({}, base, {pensionOn: true, pensionStartAge: 67, pensionAmount: 29000, pensionIndexed: true});
  const froUi = Object.assign({}, idxUi, {pensionIndexed: false});
  const pIdx = refParams(idxUi), pFro = refParams(froUi);
  const ages = [66, 67, 70, 80, 90];
  const gotIdx = await engine(idxUi, `[${ages.join(',')}].map(function(a){ return F.pensionAt(P, a); })`);
  const gotFro = await engine(froUi, `[${ages.join(',')}].map(function(a){ return F.pensionAt(P, a); })`);
  check('F53c an indexed pension is flat in today’s money, and zero before it starts',
    gotIdx[0] === 0 && ages.slice(1).every((a, k) => close(gotIdx[k + 1], refPension(pIdx, a), 1e-9)),
    gotIdx.map(v => v.toFixed(0)).join(' '));
  check('F53d a frozen one decays by exactly the inflation factor, measured from TODAY',
    gotFro[0] === 0 && ages.slice(1).every((a, k) =>
      close(gotFro[k + 1], 29000 / 12 * Math.pow(1.025, -(a - 30)), 1e-9) &&
      close(gotFro[k + 1], refPension(pFro, a), 1e-9)),
    gotFro.map(v => v.toFixed(0)).join(' '));

  const needIdx = await engine(idxUi, 'F.requiredPot(P, P.ageRetire)');
  const needFro = await engine(froUi, 'F.requiredPot(P, P.ageRetire)');
  const needNone = await engine(base, 'F.requiredPot(P, P.ageRetire)');
  check('F53e the page’s pot for a frozen pension matches the replay',
    close(needFro, refRequired(pFro, pFro.ageRetire), 0.01),
    `page ${needFro.toFixed(2)} vs replay ${refRequired(pFro, pFro.ageRetire).toFixed(2)}`);
  check('F53f and an indexed one is worth more than a frozen one, which is worth more than none',
    needIdx < needFro && needFro < needNone,
    `indexed ${needIdx.toFixed(0)} < frozen ${needFro.toFixed(0)} < none ${needNone.toFixed(0)}`);
  check('F53g the page’s pot for an indexed pension matches the replay too',
    close(needIdx, refRequired(pIdx, pIdx.ageRetire), 0.01),
    `page ${needIdx.toFixed(2)} vs replay ${refRequired(pIdx, pIdx.ageRetire).toFixed(2)}`);

  // With no inflation the distinction cannot exist, and must not.
  const z1 = await engine(Object.assign({}, idxUi, {inflation: 0}), 'F.requiredPot(P, P.ageRetire)');
  const z2 = await engine(Object.assign({}, froUi, {inflation: 0}), 'F.requiredPot(P, P.ageRetire)');
  check('F53h at zero inflation the two are the same plan, to the cent',
    close(z1, z2, 1e-9), `${z1.toFixed(4)} vs ${z2.toFixed(4)}`);

  // Die Rich takes its perpetuity on the net draw at the horizon, which a
  // frozen pension has eroded almost entirely by age 120.
  const richFro = await engine(Object.assign({}, froUi, {mode: 'rich'}), `(function(){
    return {pot: F.requiredPot(P, P.ageRetire), atHorizon: F.pensionAt(P, 120),
            atStart: F.pensionAt(P, 67), expense: P.Xr};
  })()`);
  const richIdx = await engine(Object.assign({}, idxUi, {mode: 'rich'}),
    'F.requiredPot(P, P.ageRetire)');
  check('F53i under Die Rich a frozen pension has all but faded by the horizon',
    richFro.atHorizon < richFro.expense * 0.1 && richFro.atHorizon < richFro.atStart / 3,
    `${richFro.atHorizon.toFixed(2)} a month at 120, from ${richFro.atStart.toFixed(2)} at 67, against spending of ${richFro.expense.toFixed(2)}`);
  check('F53i2 so forever costs more with a frozen pension than with an indexed one',
    richFro.pot > richIdx && isFinite(richFro.pot),
    `frozen ${richFro.pot.toFixed(0)} vs indexed ${Number(richIdx).toFixed(0)}`);

  // The page has to say what the switch does, in money, not only in words.
  const ui = await page.evaluate(() => {
    const F = window.__FF, $ = id => document.getElementById(id);
    const set = () => { $('pensionOn').checked = true; $('pensionAmount').value = '29,000';
                        $('pensionPeriod').value = 'yearly'; };
    set(); $('pensionIndexed').checked = true; F.render();
    const on = $('pensionNote').textContent;
    $('pensionIndexed').checked = false; F.render();
    const off = $('pensionNote').textContent;
    $('pensionOn').checked = false; $('pensionIndexed').checked = true; F.render();
    const none = $('pensionNote').textContent;
    return {on, off, none, hasPeriod: !!document.getElementById('pensionPeriod'),
            periods: Array.from(document.querySelectorAll('#pensionPeriod option')).map(o => o.value),
            defaultIndexed: F.UI_DEFAULTS.pensionIndexed, defaultPeriod: F.UI_DEFAULTS.pensionPeriod};
  });
  check('F53j the amount takes a week, a month or a year, and defaults to a year',
    ui.hasPeriod && ui.periods.join(',') === 'weekly,monthly,yearly' && ui.defaultPeriod === 'yearly',
    ui.periods.join(','));
  check('F53k indexation is a checkbox, on by default, and the note names a real figure either way',
    ui.defaultIndexed === true && /keeps buying/.test(ui.on) && /never a cent more/.test(ui.off) &&
    /\d/.test(ui.on) && /\d/.test(ui.off) && ui.none === '',
    ui.off.slice(0, 90));
}

console.log('\n── Accounting integrity: the table adds up ──');

/* F54: the year-by-year table is a cash flow statement, so it has to behave
   like one. Four things, on every plan and in both moneys:
     1. Saved  = Income - Expense                    (the flows agree)
     2. Balance + Saved + Growth = next Balance      (the row closes)
     3. the first Balance is what you hold today     (it starts where you are)
     4. the last Balance is the engine's own terminal (it ends where the engine does)
   The balance column is checked against the REPLAY's forward recurrence, not
   against the page's own series, so agreement means the arithmetic agrees. */
{
  const plans = [
    ['the target plan', {}],
    ['in today’s money', {showReal: true}],
    ['the net income model', {savingsMode: 'income', savings: 95000}],
    ['a frozen weekly pension', {pensionOn: true, pensionAmount: 600, pensionPeriod: 'weekly', pensionIndexed: false}],
    ['an indexed pension bridge', {ageRetire: 55, pensionOn: true, pensionStartAge: 67, pensionAmount: 29000}],
    ['stopping today', {ageRetire: 30}],
    ['never stopping', {ageRetire: 90}],
    ['a plan that runs out', {savings: 2000, assets: 0, ageRetire: 45}],
    ['Leave a Legacy', {mode: 'legacy'}],
    ['Die Rich', {mode: 'rich', ageRetire: 70}],
    ['zero inflation', {inflation: 0}],
    ['zero return', {ret: 2.5}]
  ];
  for(const [name, extra] of plans){
    const ui = Object.assign({}, base, extra);
    const p = refParams(ui);
    const r = await page.evaluate(u => {
      const F = window.__FF;
      const res = F.compute(Object.assign({}, F.UI_DEFAULTS, u));
      const rows = F.tableRows(res);
      return {rows, i: res.P.inflation, showReal: !!u.showReal,
              A0: res.P.A0, terminal: res.leftAtDeath, years: res.years};
    }, ui);
    const rows = r.rows;
    let savedErr = 0, closeErr = 0, worstRow = -1;
    for(let y = 0; y < rows.length; y++){
      if(rows[y].flow == null) continue;
      savedErr = Math.max(savedErr, Math.abs(rows[y].income - rows[y].expense - rows[y].flow));
      const d = Math.abs(rows[y].balance + rows[y].flow + rows[y].growth - rows[y + 1].balance);
      if(d > closeErr){ closeErr = d; worstRow = y; }
    }
    const scale = y => r.showReal ? 1 : Math.pow(1 + r.i, y);
    // The replay's own forward balance, in the money the table is showing.
    const ref = refLifetime(p);
    let balErr = 0;
    for(let y = 0; y < rows.length; y++) balErr = Math.max(balErr, Math.abs(rows[y].balance - ref[y * 12] * scale(y)));
    const tol = Math.max(0.01, Math.abs(rows[rows.length - 1].balance) * 1e-9);
    check(`F54 Saved is Income less Expense in every row — ${name}`,
      savedErr < 0.01, `largest gap ${savedErr.toExponential(2)}`);
    check(`F54b every row closes: Balance + Saved + Growth is next year’s Balance — ${name}`,
      closeErr < tol, `largest gap ${closeErr.toExponential(2)}${worstRow >= 0 ? ' at row ' + worstRow : ''}`);
    check(`F54c and the balance column matches the replay's own forward recurrence — ${name}`,
      balErr < Math.max(0.05, tol), `largest gap ${balErr.toExponential(2)}`);
    check(`F54d it starts at today's assets and ends at the engine's own terminal — ${name}`,
      close(rows[0].balance, r.A0, 0.01) &&
      close(rows[rows.length - 1].balance, r.terminal * scale(r.years), Math.max(0.05, tol)) &&
      rows[rows.length - 1].flow === null && rows[rows.length - 1].growth === null,
      `${rows[0].balance.toFixed(0)} .. ${rows[rows.length - 1].balance.toFixed(0)}`);
  }
}

/* F54e: the whole plan in one line. Telescoping every row has to leave
   A0 + everything saved + everything earned = the final balance, which is the
   same identity the rows carry, stated once for the plan as a whole. */
{
  const r = await page.evaluate(() => {
    const F = window.__FF;
    const res = F.compute(Object.assign({}, F.UI_DEFAULTS, {showReal: true}));
    const rows = F.tableRows(res);
    let saved = 0, grown = 0;
    rows.forEach(x => { if(x.flow != null){ saved += x.flow; grown += x.growth; } });
    return {A0: rows[0].balance, saved, grown, last: rows[rows.length - 1].balance};
  });
  check('F54e the whole plan telescopes: assets today plus all saving plus all growth is the final balance',
    close(r.A0 + r.saved + r.grown, r.last, 0.05),
    `${r.A0.toFixed(0)} + ${r.saved.toFixed(0)} saved + ${r.grown.toFixed(0)} grown = ${(r.A0 + r.saved + r.grown).toFixed(0)} vs ${r.last.toFixed(0)}`);
}

/* F54f: Growth is a residual, so it has to MEAN something in both moneys. In
   today's money it is the real return on the pot. In the money of the day it
   is the nominal return, which is the same earnings plus the inflation uplift
   on the balance and on that year's flows — the decomposition written out. */
{
  const r = await page.evaluate(() => {
    const F = window.__FF;
    const real = F.tableRows(F.compute(Object.assign({}, F.UI_DEFAULTS, {showReal: true})));
    const nom = F.tableRows(F.compute(Object.assign({}, F.UI_DEFAULTS, {showReal: false})));
    const i = F.compute(Object.assign({}, F.UI_DEFAULTS, {})).P.inflation;
    let worst = 0, negatives = 0;
    for(let y = 0; y < real.length - 1; y++){
      // nominal growth = real growth inflated one more year, plus i times the
      // balance and the flows that year, all in that year's money.
      const want = real[y].growth * Math.pow(1 + i, y + 1) +
                   (real[y].balance + real[y].flow) * i * Math.pow(1 + i, y);
      worst = Math.max(worst, Math.abs(nom[y].growth - want));
      if(real[y].growth < 0) negatives++;
    }
    return {worst, negatives, i};
  });
  check('F54f nominal growth decomposes into the real return plus the inflation uplift, exactly',
    r.worst < 0.05, `largest gap ${r.worst.toExponential(2)}`);
  check('F54g and a pot that is still growing never reports a negative real return',
    r.negatives === 0, `${r.negatives} negative years`);
}

/* F54h: the cards over the table have to say the same thing the table does.
   A figure that disagrees with the row it summarises is worse than no figure. */
{
  const r = await page.evaluate(() => {
    const F = window.__FF, $ = id => document.getElementById(id);
    $('ageRetire').value = 55; $('showReal').checked = true; F.render();
    const res = F.last, rows = F.tableRows(res);
    const retIdx = Math.round(res.P.ageRetire - res.P.ageNow);
    const cur = s => Number(String(s).replace(/[^0-9.\-]/g, '')) * (/m$/.test(s) ? 1e6 : (/k$/.test(s) ? 1e3 : 1));
    const out = {
      haveCard: cur($('mHave').textContent), haveRow: rows[retIdx].balance,
      leftCard: cur($('mLeft').textContent), leftRow: rows[rows.length - 1].balance,
      needCard: cur($('mNeed').textContent), needEngine: res.needAtRetire,
      succ: $('mSuccess').textContent,
      succEngine: res.successAtPlan,
      ages: [$('mNeedAge').textContent, $('mHaveAge').textContent, $('mLeftAge').textContent]
    };
    $('ageRetire').value = 60; $('showReal').checked = false; F.render();
    return out;
  });
  const near = (a, b) => Math.abs(a - b) <= Math.max(Math.abs(b) * 0.01, 1);
  check('F54h the "Balance at" card is the table row for that age',
    near(r.haveCard, r.haveRow), `card ${r.haveCard} vs row ${r.haveRow.toFixed(0)}`);
  check('F54i the "Left at" card is the last row of the table',
    near(r.leftCard, r.leftRow), `card ${r.leftCard} vs row ${r.leftRow.toFixed(0)}`);
  check('F54j the "Pot needed at" card is the engine’s own requirement',
    near(r.needCard, r.needEngine), `card ${r.needCard} vs engine ${r.needEngine.toFixed(0)}`);
  check('F54k and the chance shown is the one the pot scores',
    r.succ === Math.round(r.succEngine * 100) + '%', `${r.succ} vs ${(r.succEngine * 100).toFixed(1)}%`);
  check('F54l each card names the age it is measured at',
    r.ages[0] === '55' && r.ages[1] === '55' && r.ages[2] === '90', r.ages.join(' / '));
}

// F45: nothing anywhere still offers a crash stress test.
{
  const r = await page.evaluate(() => ({
    mdd: !!document.getElementById('mdd'),
    toggle: !!document.getElementById('showStress'),
    metric: !!document.getElementById('mStress'),
    fn: typeof window.__FF.stressRequiredPot,
    preset: Object.keys(window.__FF.PRESET_ASSETS).some(k => 'mdd' in window.__FF.PRESET_ASSETS[k]),
    defaults: 'mdd' in window.__FF.UI_DEFAULTS || 'showStress' in window.__FF.UI_DEFAULTS,
    copy: /crash|stress test|drawdown/i.test(document.getElementById('assumptions').textContent)
  }));
  check('F45 the crash stress test is gone, field, toggle, metric and all',
    !r.mdd && !r.toggle && !r.metric && r.fn === 'undefined' && !r.preset && !r.defaults && !r.copy,
    JSON.stringify(r));
}

/* F46: the export buttons sit in the top right of their card, beside the
        heading, the way every other tool on the site places them. They used to
        be pushed onto a line of their own by a long subtitle, which is why the
        subtitle is now a sibling BELOW the row rather than inside it. The
        Path to freedom subtitle is the long one, so it is the real test. */
{
  const r = await page.evaluate(() => {
    const out = [];
    document.querySelectorAll('.chart-head, .detail-head').forEach(head => {
      const card = head.closest('.card');
      const h2 = head.querySelector('h2, h3');
      const cluster = head.querySelector('.btn-cluster');
      if(!h2 || !cluster) return;
      const c = card.getBoundingClientRect();
      const a = h2.getBoundingClientRect(), t = cluster.getBoundingClientRect();
      out.push({
        title: h2.textContent.trim(),
        sameRow: Math.abs(a.top - t.top) < a.height,
        // Flush with the card's content edge, within a border's width.
        flushRight: Math.abs(c.right - parseFloat(getComputedStyle(card).paddingRight) - t.right) <= 2,
        subIsSibling: !head.querySelector('.sub'),
        subLen: (card.querySelector(':scope > .sub') || {textContent: ''}).textContent.length
      });
    });
    return out;
  });
  check('F46 every export cluster sits in the top right, beside its heading',
    r.length === 3 && r.every(x => x.sameRow && x.flushRight),
    r.map(x => `${x.title}: row ${x.sameRow}, right ${x.flushRight}`).join(' | '));
  check('F46b and any subtitle sits below that row, so it cannot push them off it',
    r.every(x => x.subIsSibling),
    `longest subtitle ${Math.max.apply(null, r.map(x => x.subLen))} chars, none inside the row`);
}

/* ── Exports ── */
{
  const r = await page.evaluate(() => {
    /* One cluster per card. The balance has no cluster of its own any more:
       it shares the cashflow card, so the cashflow export carries both panes
       in one image rather than handing the reader half a picture. */
    const ids = ['ffSvgBtn', 'ffPngBtn', 'ffCopyBtn', 'ddSvgBtn', 'ddPngBtn', 'ddCopyBtn', 'csvBtn'];
    const missing = ids.filter(i => !document.getElementById(i));
    const gone = ['balSvgBtn', 'balPngBtn', 'balCopyBtn'].filter(i => !!document.getElementById(i));
    // Intercept the blob the CSV path builds rather than downloading it. The
    // anchor's own click is stubbed too, so headless Chromium is never asked
    // to navigate to the placeholder URL.
    let captured = null;
    const origCreate = URL.createObjectURL, origRevoke = URL.revokeObjectURL;
    const origClick = HTMLAnchorElement.prototype.click;
    URL.createObjectURL = b => { captured = b; return 'blob:stub'; };
    URL.revokeObjectURL = () => {};
    HTMLAnchorElement.prototype.click = function(){};
    document.getElementById('csvBtn').click();
    URL.createObjectURL = origCreate;
    URL.revokeObjectURL = origRevoke;
    HTMLAnchorElement.prototype.click = origClick;
    return captured ? captured.text().then(text => ({missing, gone, text})) : {missing, gone, text: null};
  });
  check('F39 every export control is on the page, and the balance no longer has one of its own',
    r.missing.length === 0 && r.gone.length === 0,
    (r.missing.length ? 'missing ' + r.missing.join(',') : 'SVG, PNG, copy on both charts, CSV on the table') +
    (r.gone.length ? '; stale ' + r.gone.join(',') : ''));
  const lines = (r.text || '').trim().split('\n');
  {
    // Same columns, same order, same meaning as the table on screen. The CSV
    // spells "Saved / drawn" without the spaces, and nothing else differs.
    const heads = await page.evaluate(() =>
      Array.from(document.querySelectorAll('#tableWrap thead th')).map(t => t.textContent.trim()));
    const expect = heads.map(h => h.replace(/\s*\/\s*/g, '_or_').replace(/\s+/g, '_')).join(',');
    check('F39b the CSV carries the same columns as the table, in the same order',
      lines.length > 2 && lines[2] === expect, `${lines[2] || 'no header'}  vs table  ${expect}`);
    check('F39b2 and the pot and the gap are gone from it too',
      !/pot|gap/i.test(lines[2] || ''), lines[2] || '');
  }
  check('F39c one row per year, matching the table',
    lines.length - 3 === (await page.evaluate(() => window.__FF.tableRows(window.__FF.last).length)),
    `${lines.length - 3} rows`);
  check('F39d and says which money and which currency it is in',
    /today's money|future['\u2019]s money/.test(lines[1] || ''), (lines[1] || '').replace('# ', ''));

  /* F39e: an exported legend wraps instead of running off the canvas. It used
     to be laid out on one assumed row, which fitted four entries and silently
     pushed the sixth through the watermark and off the right edge. The packing
     is measured here on labels of a known width, so the check does not depend
     on a font being available in headless Chromium. */
  const packed = await page.evaluate(() => {
    const items = n => Array.from({length: n}, (_, i) => ({label: 'x'.repeat(20) + i}));
    const measure = s => s.length * 10;      // 20 chars -> 200 wide
    const pack = (n, maxW) => window.__FF.layoutLegend(items(n), measure, maxW, 5, 7, 20);
    const wide = pack(6, 900), narrow = pack(6, 320), one = pack(2, 2000);
    const widest = rows => Math.max.apply(null, rows.map(r => r.width));
    return {
      wideRows: wide.length, wideMax: widest(wide),
      narrowRows: narrow.length, narrowMax: widest(narrow),
      oneRow: one.length,
      total: wide.reduce((n, r) => n + r.items.length, 0)
    };
  });
  check('F39e a legend too wide for one row is packed onto several',
    packed.wideRows > 1 && packed.wideMax <= 900,
    `${packed.wideRows} rows, widest ${packed.wideMax}`);
  check('F39f narrower still means more rows, never a wider one',
    packed.narrowRows > packed.wideRows && packed.narrowMax <= 320,
    `${packed.narrowRows} rows, widest ${packed.narrowMax}`);
  check('F39g and nothing is dropped or duplicated on the way',
    packed.total === 6 && packed.oneRow === 1, `${packed.total} of 6 kept`);
}

/* ── The control panel's action row ── */
{
  const r = await page.evaluate(() => {
    const sim = document.getElementById('simBtn');
    const row = sim && sim.parentElement, aside = document.querySelector('.controls');
    return {
      hasSim: !!sim, pinned: !!(aside && aside.lastElementChild === row),
      hasReset: !!document.getElementById('resetBtn'),
      note: !!document.getElementById('staleNote')
    };
  });
  check('F40 Simulate is a pinned action row of its own',
    r.hasSim && r.pinned && r.note, `sim ${r.hasSim}, pinned ${r.pinned}, stale note ${r.note}`);
  check('F40b and there is no Reset button, because every Quick Start is one',
    !r.hasReset, '');
}

// F32: the page must not have thrown anywhere along the way.
console.log('\n── Fuzz: 200 random plans, every invariant at once ──');

/* F56: the checks above each pin one thing on a plan chosen to expose it. This
   one takes 200 plans nobody chose — random ages, rates, periods, goals,
   pensions, both savings models, both moneys — and asserts everything that has
   to hold on all of them at once. It is the net under the rest: a combination
   no hand-written case thought of has to either satisfy every invariant or
   show up here.

   Seeded, so a failure is reproducible and the seed names the plan. */
{
  const rnd = (seed => () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  })(20260921);
  const pick = a => a[Math.floor(rnd() * a.length)];
  const between = (lo, hi) => lo + rnd() * (hi - lo);

  const plans = [];
  for(let k = 0; k < 200; k++){
    const ageNow = Math.round(between(18, 70));
    const ageDie = ageNow + Math.round(between(1, 50));
    plans.push({
      ageNow, ageDie,
      ageRetire: Math.round(between(ageNow, ageDie)),
      expense: Math.round(between(0, 200000)), expensePeriod: pick(['weekly', 'monthly', 'yearly']),
      savingsMode: pick(['savings', 'income']),
      savings: Math.round(between(0, 250000)), savingsPeriod: pick(['weekly', 'monthly', 'yearly']),
      growth: Number(between(-5, 12).toFixed(1)),
      inflation: Number(between(0, 15).toFixed(1)),
      ret: Number(between(-3, 20).toFixed(1)),
      std: Number(between(0, 40).toFixed(1)),
      assets: Math.round(between(0, 3000000)),
      mode: pick(['die', 'legacy', 'rich']),
      legacy: Math.round(between(0, 2000000)),
      retireExpense: Math.round(between(10, 200)), retireExpensePeriod: 'pct',
      pensionOn: rnd() < 0.5,
      pensionStartAge: Math.round(between(40, 90)),
      pensionAmount: Math.round(between(0, 80000)),
      pensionPeriod: pick(['weekly', 'monthly', 'yearly']),
      pensionIndexed: rnd() < 0.5,
      showReal: rnd() < 0.5,
      // `tag` names the plan in a failure; the draw is kept so every plan
      // after it is the plan it always was.
      tag: 1 + Math.floor(rnd() * 1e6), confidence: Math.round(between(50, 99))
    });
  }

  const bad = {finite: [], saved: [], closes: [], replay: [], ff: [], ffTight: [], prob: [], chart: [],
               band: [], card: []};
  let banded = 0;
  for(let k = 0; k < plans.length; k++){
    const ui = Object.assign({}, DEFAULTS, plans[k]);
    const p = refParams(ui);
    const r = await page.evaluate(u => {
      const F = window.__FF;
      const res = F.compute(Object.assign({}, F.UI_DEFAULTS, u));
      const rows = F.tableRows(res);
      const ok = v => v === null || (typeof v === 'number' && isFinite(v));
      let finite = true;
      rows.forEach(x => {
        if(!ok(x.balance) || !ok(x.income) || !ok(x.expense) || !ok(x.flow) || !ok(x.growth)) finite = false;
      });
      let savedErr = 0, closeErr = 0;
      for(let y = 0; y < rows.length; y++){
        if(rows[y].flow == null) continue;
        savedErr = Math.max(savedErr, Math.abs(rows[y].income - rows[y].expense - rows[y].flow));
        closeErr = Math.max(closeErr, Math.abs(rows[y].balance + rows[y].flow + rows[y].growth - rows[y + 1].balance));
      }
      // The crossing has to be a real crossing: funded at it, and NOT funded
      // the month before, or it is not the EARLIEST age and the headline lies.
      const ff = res.ffAge;
      let ffOk = true, ffTight = true;
      if(ff !== null){
        if(!(ff >= res.P.ageNow - 1e-9 && ff <= res.P.ageDie + 1e-9)) ffOk = false;
        const n = F.months(res.P.ageNow, res.P.ageDie);
        const acc = F.accumulate(res.P, n);
        const t = Math.round((ff - res.P.ageNow) * 12);
        if(!(acc[t] >= F.requiredPot(res.P, ff) - 1e-6)) ffOk = false;
        if(t > 0){
          const prev = res.P.ageNow + (t - 1) / 12;
          if(acc[t - 1] >= F.requiredPot(res.P, prev) - 1e-6) ffTight = false;
        }
      }
      // Nothing plotted may be NaN, on either chart.
      let chartOk = true;
      window.__charts.forEach(c => c.data.datasets.forEach(d => d.data.forEach(pt => {
        if(pt && (Number.isNaN(pt.x) || Number.isNaN(pt.y))) chartOk = false;
      })));
      const need = res.needAtRetire, conf = res.confPot, sr = res.successAtPlan;
      return {
        finite, savedErr, closeErr, ffOk, ffTight, chartOk,
        scale: rows.map((x, y) => u.showReal ? 1 : Math.pow(1 + res.P.inflation, y)),
        balances: rows.map(x => x.balance),
        mag: Math.max.apply(null, rows.map(x => Math.abs(x.balance)).concat([1])),
        probOk: sr >= 0 && sr <= 1 && (conf >= 0 || conf === Infinity) &&
                (isFinite(need) || (need === Infinity && u.mode === 'rich'))
      };
    }, ui);

    const tol = Math.max(0.01, r.mag * 1e-9);
    const ref = refLifetime(p);
    let balErr = 0;
    for(let y = 0; y < r.balances.length; y++){
      balErr = Math.max(balErr, Math.abs(r.balances[y] - ref[y * 12] * r.scale[y]));
    }
    const tag = `#${k} plan ${plans[k].tag}`;
    if(!r.finite) bad.finite.push(tag);
    if(!(r.savedErr < 0.01)) bad.saved.push(`${tag} (${r.savedErr.toExponential(1)})`);
    if(!(r.closeErr < tol)) bad.closes.push(`${tag} (${r.closeErr.toExponential(1)})`);
    if(!(balErr < Math.max(0.05, tol))) bad.replay.push(`${tag} (${balErr.toExponential(1)})`);
    if(!r.ffOk) bad.ff.push(tag);
    if(!r.ffTight) bad.ffTight.push(tag);
    if(!r.probOk) bad.prob.push(tag);
    if(!r.chartOk) bad.chart.push(tag);
    // The range of balances, replayed and held to the card on every plan
    // that retires before its life expectancy (F66 on plans nobody chose).
    const pg = await pageFan(ui);
    const rf = refFanEdges(p, ui.chance);
    if(!!pg.dd !== !!rf) bad.band.push(`${tag} (band ${!!pg.dd}, replay ${!!rf})`);
    else if(rf){
      banded++;
      const w = Math.max(...['p10', 'p90'].map(q => worstRel(pg.dd.bands[q], rf.edges[q])));
      const flat = ['p10', 'p90'].every(q => pg.dd.bands[q].every(v => typeof v === 'number' && isFinite(v)));
      if(!(w < 1e-8) || !flat || pg.dd.startYear !== rf.start) bad.band.push(`${tag} (${w.toExponential(1)})`);
      const want = refSuccess(p, rf.pot);
      if(!(Math.abs(pg.success - want) < 1e-6)) bad.card.push(`${tag} (replay ${want.toFixed(6)}, card ${pg.success.toFixed(6)})`);
    }
  }
  const n = plans.length;
  check(`F56 every figure on ${n} random plans is a number, never a NaN or an Infinity`,
    bad.finite.length === 0, bad.finite.slice(0, 3).join(', ') || 'all finite');
  check('F56b Saved is Income less Expense on every one of them',
    bad.saved.length === 0, bad.saved.slice(0, 3).join(', ') || 'exact everywhere');
  check('F56c and every row closes into the next year\u2019s balance',
    bad.closes.length === 0, bad.closes.slice(0, 3).join(', ') || 'exact everywhere');
  check('F56d the balance column matches the replay on every one of them',
    bad.replay.length === 0, bad.replay.slice(0, 3).join(', ') || 'agrees everywhere');
  check('F56e where a freedom age is reported, the plan really is funded at it',
    bad.ff.length === 0, bad.ff.slice(0, 3).join(', ') || 'funded at every crossing');
  check('F56f and it is the EARLIEST such age, not merely one of them',
    bad.ffTight.length === 0, bad.ffTight.slice(0, 3).join(', ') || 'no earlier month qualifies');
  check('F56g probabilities stay in [0,1] and only Die Rich may need an infinite pot',
    bad.prob.length === 0, bad.prob.slice(0, 3).join(', ') || 'all in range');
  check('F56h and nothing NaN is ever handed to a chart',
    bad.chart.length === 0, bad.chart.slice(0, 3).join(', ') || 'clean');
  check('F56i the range of balances matches the replay on every plan that draws one',
    bad.band.length === 0 && banded > 100, bad.band.slice(0, 3).join(', ') || `agrees on all ${banded}`);
  check('F56j and the "Chance it works" figure is the replay\'s on every one',
    bad.card.length === 0, bad.card.slice(0, 3).join(', ') || `agrees on all ${banded}`);
}

console.log('\n── Life stages: Money out, Simple and Detailed ──');

/* F67: Money out in Detailed mode. Living and retirement expenses are the
   locked first and last stages; the reader's own stages sit between them in
   LIST ORDER and never overlap, each a span of ages with a level that REPLACES
   living or retirement expenses for exactly those ages, working or retired.
   A gap falls back to living expenses before the retirement age and to
   retirement expenses after it, so a stage still running when you stop work
   carries on, and retirement expenses wait for it to end. The replay orders
   the list with its own fold (refOrder) and looks stages up with find(); the
   page orders with a map and keeps the best match. The two have to agree month
   for month before anything downstream of them is compared.

   AWKWARD is every shape a typed list can take at once, and what the ordering
   rule has to make of each: an amount on a monthly basis, a gap, a stage typed
   to start inside the one above (pushed to its end), a blank start (begins
   where the one above ended), an end typed before its start (a year after
   it), a blank end (the life expectancy), and a stage with no room left
   (starts past 120: covers nothing). */
const AWKWARD = [
  {name: 'Hustle', from: 30, to: 35, amount: 2000, period: 'monthly'},
  {name: 'Kids', from: 38, to: 60, amount: 130, period: 'pct'},
  {name: 'Sabbatical, typed inside Kids', from: 45, to: 46, amount: 900, period: 'weekly'},
  {name: 'No start', from: null, to: 66, amount: 70, period: 'pct'},
  {name: 'Ends before it starts', from: 70, to: 40, amount: 60, period: 'pct'},
  {name: 'No end', from: 80, to: null, amount: 55000, period: 'yearly'},
  {name: 'No room', from: 130, to: 140, amount: 500, period: 'pct'}
];
const awkward = Object.assign({}, base, {
  showReal: true, ageNow: 30, ageDie: 92, ageRetire: 52,
  savingsMode: 'income', savings: 110000, savingsPeriod: 'yearly',
  expense: 60000, expensePeriod: 'yearly',
  retireExpense: 80, retireExpensePeriod: 'pct',
  expenseMode: 'detailed', stages: AWKWARD
});
// Two kids as the household stands at each age, in order, as Family legacy has them.
const KIDS = [
  {name: '1st kid', from: 34, to: 36, amount: 125, period: 'pct'},
  {name: '2nd kid', from: 36, to: 54, amount: 150, period: 'pct'},
  {name: '1st kid leaves', from: 54, to: 56, amount: 125, period: 'pct'}
];

{
  // Month by month, at retirement ages before, inside and after the stages.
  const bad = [];
  let compared = 0;
  for(const ra of [32, 40, 45.5, 52, 75, 88]){
    const ui = Object.assign({}, awkward, {ageRetire: ra});
    const p = refParams(ui);
    const total = mo(ui.ageNow, ui.ageDie);
    const got = await engine(ui, `Array.from({length: ${total}}, (_, t) => F.spendAt(P, t))`);
    for(let t = 0; t < total; t++){
      compared++;
      const want = refSpend(p, t);
      if(Math.abs(got[t] - want) > 1e-9) { bad.push(`retire ${ra}, month ${t}: page ${got[t]} vs ${want}`); break; }
    }
  }
  check('F67 the spending schedule matches the replay month by month, at six retirement ages',
    bad.length === 0, bad[0] || `${compared} months agree`);

  /* The same rule worked by hand, at the ages where it is easiest to get
     wrong. Living is 60,000 a year (5,000 a month), retirement 80% of it. */
  const at = await engine(Object.assign({}, awkward, {ageRetire: 52}), `({
    a31: F.spendAt(P, 12), a36: F.spendAt(P, 72), a45h: F.spendAt(P, 186), a55: F.spendAt(P, 300),
    a60: F.spendAt(P, 360), a62: F.spendAt(P, 384), a67: F.spendAt(P, 444), a70: F.spendAt(P, 480),
    a71: F.spendAt(P, 492), a86: F.spendAt(P, 672), a91: F.spendAt(P, 732)
  })`);
  const hand = {a31: 2000, a36: 5000, a45h: 6500, a55: 6500, a60: 900 * 52 / 12, a62: 3500,
                a67: 4000, a70: 3000, a71: 4000, a86: 55000 / 12, a91: 55000 / 12};
  const off = Object.keys(hand).filter(k => Math.abs(at[k] - hand[k]) > 1e-9);
  check('F67b worked by hand: a pushed start, a blank start, a backwards end, a blank end and no room resolve as documented',
    off.length === 0,
    off.map(k => `${k} page ${at[k]} want ${hand[k]}`).join(' | ') ||
    'hustle 2,000 · gap 5,000 · kids 6,500, still at 55 after stopping at 52 · sabbatical pushed to 60, 3,900 · ' +
    'no start from 61, 3,500 · gap retired 4,000 · backwards 70 to 71, 3,000 · no end to 92, 4,583');
}

// F67c: the required pot, solved forwards by the page and backwards by the replay.
{
  const bad = [];
  let n = 0;
  for(const mode of ['die', 'legacy', 'rich']){
    for(const pensionOn of [false, true]){
      for(const ra of [35, 40, 46, 52, 70, 79, 86]){
        const ui = Object.assign({}, awkward, {mode, ageRetire: ra, legacy: 400000,
          pensionOn, pensionStartAge: 67, pensionAmount: 26000, pensionPeriod: 'yearly',
          pensionIndexed: true});
        const p = refParams(ui);
        const got = await engine(ui, 'F.requiredPot(P, P.ageRetire)');
        const want = refRequired(p, ra);
        n++;
        if(!(close(got, want, Math.max(0.01, Math.abs(want) * 1e-9)) || (got === Infinity && want === Infinity)))
          bad.push(`${mode} pension ${pensionOn} at ${ra}: page ${got} vs ${want}`);
      }
    }
  }
  check('F67c with life stages the pot matches the backward replay, every goal, with and without a pension',
    bad.length === 0, bad.slice(0, 2).join(' | ') || `${n} pots agree`);
}

// F67d: walk each page-solved pot forwards through the replay's own drawdown.
{
  const bad = [];
  for(const mode of ['die', 'legacy']){
    for(const ra of [40, 46, 52, 70]){
      const ui = Object.assign({}, awkward, {mode, ageRetire: ra, legacy: 400000});
      const p = refParams(ui);
      const pot = await engine(ui, 'F.requiredPot(P, P.ageRetire)');
      const f = refForward(p, pot, ra, p.ageDie);
      const target = mode === 'legacy' ? p.legacy : 0;
      const tol = Math.max(0.01, pot * 1e-9);
      const tight = Math.abs(f.min) < tol || Math.abs(f.terminal - target) < tol;
      if(f.min < -tol || f.terminal < target - tol || !tight)
        bad.push(`${mode} at ${ra}: min ${f.min.toFixed(4)}, end ${f.terminal.toFixed(2)} vs ${target}`);
    }
  }
  check('F67d each pot carries the staged spending to the end and no further: never below zero, on target, and tight',
    bad.length === 0, bad.slice(0, 2).join(' | ') || '8 pots walked forwards');
}

// F67e: accumulation under net income, where a stage that costs more saves less.
{
  const p = refParams(awkward);
  const ns = [12, 60, 90, 186, 300, 500];
  const got = await engine(awkward, `[${ns.join(',')}].map(n => F.accumulate(P, n)[n])`);
  const worst = Math.max(...ns.map((n, k) => Math.abs(got[k] - refAccum(p, n)) / Math.max(1, Math.abs(refAccum(p, n)))));
  check('F67e under net income the pot grows by income less the STAGED spending, against a discounted sum',
    worst < 1e-10, `worst relative gap ${worst.toExponential(2)} over ${ns.length} horizons`);

  // Under the Savings model a stage moves the implied income and nothing else.
  const sv = Object.assign({}, awkward, {savingsMode: 'savings', savings: 30000});
  const r = await engine(sv, `(function(){
    const plain = F.buildParams(Object.assign({}, ui, {stages: []}));
    const a = F.accumulate(P, 300), b = F.accumulate(plain, 300);
    let same = true, ident = 0;
    for(let t = 0; t <= 300; t++) if(a[t] !== b[t]) same = false;
    for(let t = 0; t < 264; t++) ident = Math.max(ident, Math.abs(F.incomeAt(P, t) - F.spendAt(P, t) - F.savingsAt(P, t)));
    return {same, ident, incKids: F.incomeAt(P, 120) * 12, incPlain: F.incomeAt(plain, 120) * 12};
  })()`);
  check('F67f under Savings a stage changes nothing about what is saved, only the income it implies',
    r.same && r.ident < 1e-9 && close(r.incKids - r.incPlain, 0.30 * 60000, 1e-6),
    `accumulation identical ${r.same}, income less spending is saving to ${r.ident.toExponential(1)}, ` +
    `kids lift implied income by ${(r.incKids - r.incPlain).toFixed(2)} a year`);
}

// F67g: the freedom age is still the FIRST funded month, by brute force.
{
  const bad = [];
  for(const [name, ui] of [
    ['awkward', awkward],
    ['awkward, savings', Object.assign({}, awkward, {savingsMode: 'savings', savings: 40000})],
    ['kids, legacy', Object.assign({}, base, {showReal: true, ageNow: 33, ageDie: 90, savingsMode: 'income',
      savings: 150000, expense: 70000, assets: 150000, mode: 'legacy', legacy: 750000,
      retireExpense: 95, retireExpensePeriod: 'pct', expenseMode: 'detailed', stages: KIDS})]
  ]){
    const p = refParams(ui);
    const n = mo(ui.ageNow, ui.ageDie);
    let brute = null;
    for(let t = 0; t < n; t++){
      const age = ui.ageNow + t / 12;
      if(refAccum(p, t) >= refRequired(p, age) - 1e-6){ brute = age; break; }
    }
    const got = await engine(ui, 'F.solveFreedomAge(P)');
    if(!((got === null && brute === null) || (got !== null && brute !== null && Math.abs(got - brute) < 1e-9)))
      bad.push(`${name}: page ${got} vs brute ${brute}`);
  }
  check('F67g with stages the freedom age is the first funded month, found by the replay\'s own brute force',
    bad.length === 0, bad.join(' | ') || 'three plans agree to the month');
}

// F67h-i: the table and the balance line, with stages, in both moneys.
{
  for(const showReal of [true, false]){
    const ui = Object.assign({}, awkward, {showReal});
    const r = await page.evaluate(u => {
      const F = window.__FF;
      const res = F.compute(Object.assign({}, F.UI_DEFAULTS, u));
      const rows = F.tableRows(res);
      let savedErr = 0, closeErr = 0;
      for(let y = 0; y < rows.length - 1; y++){
        savedErr = Math.max(savedErr, Math.abs(rows[y].income - rows[y].expense - rows[y].flow));
        closeErr = Math.max(closeErr, Math.abs(rows[y].balance + rows[y].flow + rows[y].growth - rows[y + 1].balance));
      }
      return {savedErr, closeErr, bal: rows.map(x => x.balance), exp: rows.map(x => x.expense),
              infl: res.P.inflation};
    }, ui);
    const p = refParams(ui), ref = refLifetime(p);
    let balErr = 0, expErr = 0;
    r.bal.forEach((b, y) => {
      const k = showReal ? 1 : Math.pow(1 + r.infl, y);
      balErr = Math.max(balErr, Math.abs(b - ref[Math.min(y * 12, ref.length - 1)] * k) / Math.max(1, Math.abs(b)));
      if(y < r.bal.length - 1){
        let e = 0;
        for(let m = y * 12; m < (y + 1) * 12; m++) e += refSpend(p, m);
        expErr = Math.max(expErr, Math.abs(r.exp[y] - e * k));
      }
    });
    const money = showReal ? "today's money" : "future's money";
    check(`F67h with stages the table still reconciles, row by row — ${money}`,
      r.savedErr < 0.01 && r.closeErr < 0.01, `saved ${r.savedErr.toExponential(1)}, close ${r.closeErr.toExponential(1)}`);
    check(`F67i and its Balance and Expense columns are the replay's, stage for stage — ${money}`,
      balErr < 1e-9 && expErr < 0.01, `balance ${balErr.toExponential(1)} rel, expense ${expErr.toExponential(1)}`);
  }
}

// F67j: Simple mode keeps the rows but never runs them.
{
  const r = await page.evaluate(([u]) => {
    const F = window.__FF;
    const a = F.compute(Object.assign({}, F.UI_DEFAULTS, u, {expenseMode: 'simple'}));
    const b = F.compute(Object.assign({}, F.UI_DEFAULTS, u, {expenseMode: 'simple', stages: []}));
    const c = F.compute(Object.assign({}, F.UI_DEFAULTS, u));
    let same = a.det.length === b.det.length;
    for(let t = 0; same && t < a.det.length; t++) if(a.det[t] !== b.det[t]) same = false;
    return {same, needA: a.needAtRetire, needB: b.needAtRetire, needC: c.needAtRetire,
            ffA: a.ffAge, ffB: b.ffAge, stagesA: a.P.stages.length, stagesC: c.P.stages.length};
  }, [awkward]);
  check('F67j Simple mode ignores a stage list it is still holding, to the cent',
    r.same && r.needA === r.needB && r.ffA === r.ffB && r.stagesA === 0 && r.stagesC === 6 && r.needC !== r.needA,
    `simple ${r.needA.toFixed(2)} = no stages ${r.needB.toFixed(2)}, detailed ${r.needC.toFixed(2)} with ${r.stagesC} live stages of 7`);
}

// F67k: an amount and a percentage that say the same thing are the same plan.
{
  const pots = await page.evaluate(() => {
    const F = window.__FF;
    const pot = over => {
      const P = F.buildParams(Object.assign({}, F.UI_DEFAULTS, {expense: 60000, expensePeriod: 'yearly'}, over));
      return F.requiredPot(P, P.ageRetire);
    };
    return {
      pct: pot({retireExpense: 75, retireExpensePeriod: 'pct'}),
      year: pot({retireExpense: 45000, retireExpensePeriod: 'yearly'}),
      month: pot({retireExpense: 3750, retireExpensePeriod: 'monthly'}),
      week: pot({retireExpense: 45000 / 52, retireExpensePeriod: 'weekly'}),
      quarterWeek: pot({retireExpense: 3750 / 4, retireExpensePeriod: 'weekly'})
    };
  });
  check('F67k retirement expenses as 75% of 60,000, as 45,000 a year, 3,750 a month or 865.38 a week are one plan',
    close(pots.pct, pots.year, 1e-6) && close(pots.pct, pots.month, 1e-6) && close(pots.pct, pots.week, 1e-6),
    `${pots.pct.toFixed(2)} / ${pots.year.toFixed(2)} / ${pots.month.toFixed(2)} / ${pots.week.toFixed(2)}`);
  check('F67k2 and a week is 52/12 of a month, not a quarter of one',
    pots.quarterWeek > pots.pct + 1, `937.50 a week, a quarter of the month, gives ${pots.quarterWeek.toFixed(0)}, over ${pots.pct.toFixed(0)}`);

  // A share of living follows living; an amount holds still.
  const lv = await page.evaluate(([u]) => {
    const F = window.__FF;
    const P1 = F.buildParams(Object.assign({}, F.UI_DEFAULTS, u));
    const P2 = F.buildParams(Object.assign({}, F.UI_DEFAULTS, u, {expense: 72000}));
    const lvl = (P, age) => F.stageAt(P, age).level;
    return {kids: lvl(P2, 40) / lvl(P1, 40), hustle: lvl(P2, 31) / lvl(P1, 31),
            xr: P2.Xr / P1.Xr, late: lvl(P2, 90) / lvl(P1, 90)};
  }, [awkward]);
  check('F67l a stage or retirement figure on a share of living follows it; one entered as an amount does not',
    close(lv.kids, 1.2, 1e-12) && close(lv.xr, 1.2, 1e-12) && lv.hustle === 1 && lv.late === 1,
    `living +20%: kids ×${lv.kids.toFixed(3)}, retirement ×${lv.xr.toFixed(3)}, hustle ×${lv.hustle}, late ×${lv.late}`);
}

// F67m: Die Rich prices the stage still running at the horizon, for ever.
{
  const open = Object.assign({}, base, {showReal: true, mode: 'rich', ageNow: 40, ageDie: 90, ageRetire: 55,
    expense: 60000, retireExpense: 100, retireExpensePeriod: 'pct', expenseMode: 'detailed',
    stages: [{name: 'Slow', from: 50, to: 120, amount: 70, period: 'pct'}]});
  const p = refParams(open);
  const got = await engine(open, 'F.requiredPot(P, P.ageRetire)');
  /* No stage passes 120 and a stage's end age is not part of it, so for ever
     is priced on retirement expenses at the horizon: an annuity-due on the
     stage from 55 to 120, then the perpetuity-due on 5,000 a month from 120,
     discounted back. A closed form, beside the replay. */
  const n = mo(55, 120), R1 = 1 + p.rm;
  const perp = 3500 * (1 - Math.pow(R1, -n)) / p.rm * R1 + 5000 * R1 / p.rm / Math.pow(R1, n);
  // A blank end is the life expectancy, so Die Rich pays retirement expenses after it.
  const blank = Object.assign({}, open, {stages: [{name: 'Slow', from: 50, to: null, amount: 70, period: 'pct'}]});
  const got2 = await engine(blank, 'F.requiredPot(P, P.ageRetire)');
  const want2 = refRequired(refParams(blank), 55);
  check('F67m Die Rich with a stage to 120 pays for it to the horizon, then prices for ever on retirement expenses',
    close(got, perp, 0.01) && close(got, refRequired(p, 55), 0.01),
    `page ${got.toFixed(2)} vs closed form ${perp.toFixed(2)} and replay ${refRequired(p, 55).toFixed(2)}`);
  check('F67m2 and with a blank end, the stage ends at the life expectancy and retirement expenses carry on from there',
    close(got2, want2, 0.01) && got2 > got && got2 < 5000 * (1 + p.rm) / p.rm,
    `page ${got2.toFixed(2)} vs replay ${want2.toFixed(2)}, between the two perpetuities`);
}

// F67n: kids are paid for wherever retirement lands, and only until they leave.
{
  const fam = Object.assign({}, base, {showReal: true, ageNow: 33, ageDie: 90, expense: 70000,
    retireExpense: 95, retireExpensePeriod: 'pct', expenseMode: 'detailed', stages: KIDS});
  const r = await page.evaluate(([u]) => {
    const F = window.__FF;
    const P = r => F.buildParams(Object.assign({}, F.UI_DEFAULTS, u, {ageRetire: r}));
    const at = (r, age) => F.spendAt(P(r), Math.round((age - 33) * 12)) * 12;
    return {early50: at(46, 50), early55: at(46, 55), early57: at(46, 57), late50: at(60, 50),
            late57: at(60, 57), late61: at(60, 61), one: at(46, 35)};
  }, [fam]);
  check('F67n stopping work at 46 does not cut the kids: 150% to 54, 125% to 56, only then retirement expenses',
    close(r.early50, 105000, 1e-6) && close(r.early55, 87500, 1e-6) && close(r.early57, 66500, 1e-6),
    `at 50 ${r.early50.toFixed(0)}, at 55 ${r.early55.toFixed(0)}, at 57 ${r.early57.toFixed(0)}`);
  check('F67n2 working to 60 the kids end at 56 too, then living, then retirement expenses',
    close(r.late50, 105000, 1e-6) && close(r.late57, 70000, 1e-6) && close(r.late61, 66500, 1e-6) &&
    close(r.one, 87500, 1e-6),
    `one kid ${r.one.toFixed(0)}, at 50 ${r.late50.toFixed(0)}, at 57 ${r.late57.toFixed(0)}, at 61 ${r.late61.toFixed(0)}`);
}

// F67o: zero volatility collapses every future onto the staged plan.
{
  const ui = Object.assign({}, awkward, {std: 0});
  const r = await page.evaluate(([u]) => {
    const F = window.__FF;
    const res = F.compute(Object.assign({}, F.UI_DEFAULTS, u));
    let mono = true, prev = -1;
    for(let k = 0; k <= 40; k++){
      const s = res.reqs.successAt(res.needAtRetire * k / 20);
      if(s < prev - 1e-12) mono = false;
      prev = s;
    }
    return {conf: res.confPot, need: res.needAtRetire, mono};
  }, [ui]);
  check('F67o at zero volatility the confidence pot IS the staged pot, and the odds only climb with the pot',
    close(r.conf, r.need, Math.max(0.01, r.need * 1e-9)) && r.mono,
    `confidence ${r.conf.toFixed(2)} vs ${r.need.toFixed(2)}, monotone ${r.mono}`);
}

// F67p: the timeline the panel prints is the spending schedule, run for run.
{
  const r = await engine(awkward, `(function(){
    const runs = F.spendingTimeline(P);
    return runs.map(x => ({from: x.from, to: x.to, level: x.level, stage: x.stage ? x.stage.name : null, retired: x.retired}));
  })()`);
  const p = refParams(awkward);
  let gaps = 0, wrong = [];
  r.forEach((x, k) => {
    if(k && Math.abs(x.from - r[k - 1].to) > 1e-9) gaps++;
    const t0 = Math.round((x.from - awkward.ageNow) * 12), t1 = Math.round((x.to - awkward.ageNow) * 12);
    for(let t = t0; t < t1; t++) if(Math.abs(refSpend(p, t) - x.level) > 1e-9){ wrong.push(`${x.stage || 'base'} month ${t}`); break; }
    if(k && r[k - 1].stage === x.stage && r[k - 1].retired === x.retired && Math.abs(r[k - 1].level - x.level) < 1e-12) wrong.push('two runs where one would do at ' + x.from);
  });
  const names = r.map(x => x.stage || (x.retired ? 'retired' : 'living')).join(' > ');
  check('F67p the printed timeline covers today to the life expectancy in unbroken runs, each at the replay\'s level',
    gaps === 0 && wrong.length === 0 && close(r[0].from, 30, 1e-9) && close(r[r.length - 1].to, 92, 1e-9),
    wrong[0] || names);
  check('F67p2 and the stage with no room left is not in it',
    !/No room/.test(names) && /Ends before it starts/.test(names), names);
}

// F67q: "spend less" cuts every expense, and the share it quotes funds the plan.
{
  const r = await page.evaluate(([u]) => {
    const F = window.__FF;
    const out = [];
    for(const savings of [60000, 75000, 90000]){
      const ui = Object.assign({}, F.UI_DEFAULTS, u, {savings, assets: 20000, ageRetire: 45});
      const sp = F.solveRemedies(ui).find(x => x.key === 'spend');
      if(!sp){ out.push({savings, none: true}); continue; }
      const pct = parseFloat(sp.text.match(/to ([\d.]+)%/)[1]);
      const funds = s => {
        const P = F.buildParams(Object.assign({}, ui, {spendScale: s}));
        const n = F.months(P.ageNow, P.ageRetire);
        return F.accumulate(P, n)[n] >= F.requiredPot(P, P.ageRetire) - 1e-6;
      };
      out.push({savings, text: sp.text, pct, ok: funds(pct / 100), over: funds((pct + 1) / 100),
                livingOnly: (() => {
                  const P = F.buildParams(Object.assign({}, ui, {expense: ui.expense * pct / 100}));
                  const n = F.months(P.ageNow, P.ageRetire);
                  return F.accumulate(P, n)[n] >= F.requiredPot(P, P.ageRetire) - 1e-6;
                })()});
    }
    return out;
  }, [Object.assign({}, awkward, {retireExpense: 45000, retireExpensePeriod: 'yearly'})]);
  const got = r.filter(x => !x.none);
  check('F67q with stages and an amount for retirement, "spend less" quotes a share of EVERY expense that funds the plan',
    got.length >= 2 && got.every(x => x.ok && /every expense/.test(x.text)),
    got.map(x => `${x.savings}: ${x.pct}% funds ${x.ok}`).join(', ') + (got[0] ? ' — "' + got[0].text + '"' : ''));
  check('F67q2 cutting today\'s living alone by that share would not, which is why it says every expense',
    got.some(x => !x.livingOnly), got.map(x => `${x.savings}: living-only funds ${x.livingOnly}`).join(', '));
}

/* F68: the panel. Money in and Money out are two groups now, retirement
   spending moved off the Goal tab into Money out, and Detailed adds the list. */
{
  await page.evaluate(() => { window.__FF.resetToDefaults(); document.querySelector('.ctrl-tab[data-tab="you"]').click(); });
  const r = await page.evaluate(() => {
    const $ = id => document.getElementById(id);
    const groups = Array.from(document.querySelectorAll('#tab-you .field-group'));
    const title = g => g.querySelector('.group-title').textContent.trim();
    const gIn = groups.find(g => title(g) === 'Money in'), gOut = groups.find(g => title(g) === 'Money out');
    const has = (g, sel) => !!(g && g.querySelector(sel));
    const opts = id => Array.from($(id).options).map(o => o.value).join(',');
    return {
      titles: groups.map(title).join(' | '),
      inOrder: !!gIn && !!gOut && groups.indexOf(gIn) + 1 === groups.indexOf(gOut),
      inHolds: has(gIn, '#savings') && has(gIn, '#growth') && !has(gIn, '#expense'),
      outHolds: has(gOut, '#expenseModeGroup') && has(gOut, '#expense') && has(gOut, '#retireExpense') &&
                has(gOut, '#stagesBlock') && !has(gOut, '#savings'),
      oldGone: !$('retireMultiplier') && !/Money in and out|Retirement spending, % of today/.test(document.body.innerHTML),
      goalClean: !document.querySelector('#tab-goal #retireExpense'),
      livingOpts: opts('expensePeriod'), retireOpts: opts('retireExpensePeriod'),
      firstLabel: gOut ? Array.from(gOut.querySelectorAll('.field-label')).map(l => l.textContent.replace(/\s*\?\s*$/, '').trim()).slice(0, 3).join(' | ') : ''
    };
  });
  check('F68 Money in and Money out are two groups on the You tab, in that order',
    r.inOrder && r.inHolds && r.outHolds, r.titles);
  check('F68b retirement spending left the Goal tab for Money out, and the old field is gone everywhere',
    r.oldGone && r.goalClean, `first rows of Money out: ${r.firstLabel}`);
  check('F68c living expenses take an amount only; retirement expenses an amount or a share of living',
    r.livingOpts === 'weekly,monthly,yearly' && r.retireOpts === 'pct,weekly,monthly,yearly',
    `living ${r.livingOpts}; retirement ${r.retireOpts}`);
}

// F68d-e: Simple and Detailed, and the tip that follows the retirement switch.
// The Detail switch itself carries no tip: Simple and Detailed say what they are.
{
  const r = await page.evaluate(() => {
    const $ = id => document.getElementById(id), F = window.__FF;
    const seg = v => document.querySelector('#expenseModeGroup .seg-btn[data-val="' + v + '"]').click();
    const st = () => ({block: $('stagesBlock').style.display, tip: !!$('expenseModeTip'),
                       mode: F.UI.expenseMode});
    const simple = st();
    seg('detailed'); const detailed = st();
    const rtPct = $('retireExpenseTip').getAttribute('data-tip');
    $('retireExpensePeriod').value = 'yearly';
    $('retireExpensePeriod').dispatchEvent(new Event('input', {bubbles: true}));
    $('retireExpensePeriod').dispatchEvent(new Event('change', {bubbles: true}));
    const rtAmt = $('retireExpenseTip').getAttribute('data-tip');
    seg('simple'); const back = st();
    F.resetToDefaults();
    return {simple, detailed, back, rtPct, rtAmt};
  });
  check('F68d Simple hides the stage list, Detailed shows it, and the mode is state the engine reads',
    r.simple.block === 'none' && r.detailed.block === '' && r.back.block === 'none' &&
    r.simple.mode === 'simple' && r.detailed.mode === 'detailed',
    `simple ${r.simple.block || 'shown'}, detailed ${r.detailed.block || 'shown'}`);
  check('F68e the Detail switch has no tip, and the retirement tip names the state it is in',
    !r.simple.tip && !r.detailed.tip &&
    /% of living/.test(r.rtPct) && /fixed amount/i.test(r.rtAmt) && r.rtPct !== r.rtAmt,
    `${r.rtPct.slice(0, 30)}… / ${r.rtAmt.slice(0, 30)}…`);
}

// F68f: a figure follows its basis, through today's living expenses for a share.
{
  const r = await page.evaluate(() => {
    const $ = id => document.getElementById(id), F = window.__FF;
    F.resetToDefaults();
    const sel = $('retireExpensePeriod'), amt = $('retireExpense');
    const to = v => { sel.value = v; sel.dispatchEvent(new Event('input', {bubbles: true}));
                      sel.dispatchEvent(new Event('change', {bubbles: true})); return amt.value; };
    const seen = {};
    seen.start = amt.value;
    seen.yearly = to('yearly');
    seen.prefix = !$('retireExpensePrefix').hidden && $('retireExpenseSuffix').hidden;
    seen.monthly = to('monthly');
    seen.weekly = to('weekly');
    seen.pct = to('pct');
    seen.suffix = $('retireExpensePrefix').hidden && !$('retireExpenseSuffix').hidden;
    to('yearly');
    amt.value = '45,000'; amt.dispatchEvent(new Event('input', {bubbles: true}));
    seen.pct75 = to('pct');
    seen.note = $('retireExpenseNote').textContent;
    // With no living expenses there is no share to convert through.
    $('expense').value = '0'; $('expense').dispatchEvent(new Event('input', {bubbles: true}));
    seen.zero = to('yearly');
    F.resetToDefaults();
    return seen;
  });
  check('F68f retirement expenses follow their basis: 100% of 60,000 → 60,000 a year → 5,000 a month → 1,154 a week',
    r.start === '100' && r.yearly === '60,000' && r.monthly === '5,000' && r.weekly === '1,154' && r.prefix,
    `${r.start}% → ${r.yearly} → ${r.monthly} → ${r.weekly}`);
  check('F68g and back to a share: 1,154 a week is 100%, 45,000 a year is 75%, and the % sits after the number',
    r.pct === '100' && r.pct75 === '75' && r.suffix && /\$45,000 a year/.test(r.note),
    `${r.pct}%, ${r.pct75}%, note "${r.note}"`);
  check('F68h with living expenses at zero a share converts to nothing, so the figure is left as typed',
    r.zero === '75', `75% → ${r.zero} a year`);
}

// F68i-m: the stage list itself.
{
  const r = await page.evaluate(() => {
    const $ = id => document.getElementById(id), F = window.__FF;
    F.resetToDefaults();
    document.querySelector('#expenseModeGroup .seg-btn[data-val="detailed"]').click();
    const out = {};
    out.emptyShown = $('stagesEmpty').style.display !== 'none';
    out.timelineEmpty = $('stageTimeline').style.display === 'none';
    $('addStage').click();
    out.added = F.readStages();
    out.focused = document.activeElement && document.activeElement.classList.contains('stage-name');
    out.emptyHidden = $('stagesEmpty').style.display === 'none';
    // Fill to the cap.
    for(let k = 0; k < 20; k++) $('addStage').click();
    out.capped = document.querySelectorAll('#stageRows .stage-row').length;
    out.disabled = $('addStage').disabled;
    // Name three, then remove the middle one.
    const rows = () => Array.from(document.querySelectorAll('#stageRows .stage-row'));
    const named = ['A', 'B', 'C'];
    rows().slice(0, 3).forEach((row, k) => { row.querySelector('.stage-name').value = named[k];
      row.querySelector('.stage-name').dispatchEvent(new Event('input', {bubbles: true})); });
    rows()[1].querySelector('.stage-del').click();
    out.afterDelete = F.readStages().slice(0, 2).map(s => s.name).join(',');
    out.reEnabled = !$('addStage').disabled;
    // A row's own basis converts its own figure, through today's living.
    const row = rows()[0], sel = row.querySelector('.stage-basis'), amt = row.querySelector('.stage-amount');
    amt.value = '125'; amt.dispatchEvent(new Event('input', {bubbles: true}));
    sel.value = 'yearly'; sel.dispatchEvent(new Event('input', {bubbles: true})); sel.dispatchEvent(new Event('change', {bubbles: true}));
    out.rowYear = amt.value;
    out.rowNote = row.querySelector('.stage-note').textContent;
    out.rowPrefix = !row.querySelector('.prefix').hidden && row.querySelector('.suffix').hidden;
    sel.value = 'monthly'; sel.dispatchEvent(new Event('change', {bubbles: true}));
    out.rowMonth = amt.value;
    sel.value = 'pct'; sel.dispatchEvent(new Event('change', {bubbles: true}));
    out.rowPct = amt.value;
    F.resetToDefaults();
    return out;
  });
  const a = r.added[0] || {};
  check('F68i Detailed opens on an empty list that says how to start, and Add stage gives a working row',
    r.emptyShown && r.timelineEmpty && r.emptyHidden && r.focused &&
    a.from === 35 && a.to === 45 && a.amount === 100 && a.period === 'pct' && a.name === '',
    `new row: from ${a.from} to ${a.to}, ${a.amount}${a.period === 'pct' ? '%' : ' ' + a.period}, name focused ${r.focused}`);
  check('F68j the list stops at its cap, and removing a row removes that row and frees a place',
    r.capped === 12 && r.disabled && r.afterDelete === 'A,C' && r.reEnabled,
    `${r.capped} rows, add disabled ${r.disabled}; after removing B: ${r.afterDelete}`);
  check('F68k a row\'s basis converts its own figure: 125% of 60,000 is 75,000 a year, 6,250 a month, and back',
    r.rowYear === '75,000' && r.rowMonth === '6,250' && r.rowPct === '125' && r.rowPrefix &&
    /125% of your living expenses/.test(r.rowNote),
    `${r.rowYear} a year, ${r.rowMonth} a month, ${r.rowPct}%; note "${r.rowNote}"`);
}

/* F68l: the ordering rule, as the reader meets it. It is applied when an age
   is FINISHED (change), never on a keystroke, or typing 56 would be stopped at
   5; then the fields show exactly the list the engine runs. */
{
  const r = await page.evaluate(() => {
    const $ = id => document.getElementById(id), F = window.__FF;
    F.resetToDefaults();
    document.querySelector('#expenseModeGroup .seg-btn[data-val="detailed"]').click();
    for(let k = 0; k < 4; k++) $('addStage').click();
    const rows = () => Array.from(document.querySelectorAll('#stageRows .stage-row'));
    const ages = () => rows().map(x => x.querySelector('.stage-from').value + '-' + x.querySelector('.stage-to').value).join(' ');
    const type = (i, cls, v, commit) => {
      const el = rows()[i].querySelector(cls);
      el.value = v;
      el.dispatchEvent(new Event('input', {bubbles: true}));
      if(commit) el.dispatchEvent(new Event('change', {bubbles: true}));
    };
    const note = i => rows()[i].querySelector('.stage-note').textContent;
    const out = {added: ages()};
    type(0, '.stage-to', '5', false);  out.midType = ages();
    type(0, '.stage-to', '56', true);  out.pushed = ages();
    out.runsPast = note(0);
    type(2, '.stage-to', '50', true);  out.backwards = ages();
    type(3, '.stage-from', '', true);  out.blankFrom = ages();
    type(3, '.stage-to', '', true);    out.blankTo = ages();
    out.engine = F.UI.stages.map(x => x.from + '-' + x.to).join(' ');
    out.mins = rows().map(x => x.querySelector('.stage-from').min + '/' + x.querySelector('.stage-to').min).join(' ');
    type(0, '.stage-from', '10', true); type(0, '.stage-to', '20', true);
    out.past = note(0); out.pastOff = rows()[0].classList.contains('stage-off');
    type(3, '.stage-from', '95', true);
    out.late = note(3); out.lateOff = rows()[3].classList.contains('stage-off');
    type(3, '.stage-from', '125', true);
    out.noRoom = note(3); out.noRoomAges = ages().split(' ')[3];
    out.slider = F.UI.ageRetire;
    F.resetToDefaults();
    return out;
  });
  check('F68l a stage\'s end is left alone mid-keystroke, and once finished pushes the next stage to start where it ends',
    r.added === '35-45 45-55 55-65 65-75' && r.midType === '35-5 45-55 55-65 65-75' &&
    r.pushed === '35-56 56-57 57-65 65-75',
    `${r.added} → typing ${r.midType} → finished ${r.pushed}`);
  check('F68l2 an end before its start becomes a year after it; a blank start follows the stage above; a blank end is the life expectancy; gaps stay',
    r.backwards === '35-56 56-57 57-58 65-75' && r.blankFrom === '35-56 56-57 57-58 58-75' &&
    r.blankTo === '35-56 56-57 57-58 58-90',
    `${r.backwards} → ${r.blankFrom} → ${r.blankTo}`);
  check('F68l3 the engine runs exactly the list on screen, and each age field carries the bound the rule holds it to',
    r.engine === r.blankTo && r.mins === '0/36 56/57 57/58 58/59',
    `engine ${r.engine}; min from/to ${r.mins}`);
  check('F68l4 a stage running when you stop work says it carries on; one that cannot apply says why',
    new RegExp('Still running when you stop work at ' + r.slider + ', so it carries on to 56').test(r.runsPast) &&
    /ended before your age now/.test(r.past) && r.pastOff &&
    /after your life expectancy, so it never applies/.test(r.late) && r.lateOff &&
    /No room left/.test(r.noRoom) && r.noRoomAges === '120-120',
    `"${r.runsPast.replace(/^About [^.]*\. /, '')}" / "${r.past}" / "${r.late}" / "${r.noRoom}"`);
}

/* F71: the two locked stages. In Detailed mode living and retirement
   expenses are the first and last card of the list, named and locked: the
   same two fields as in Simple, so nothing is copied between modes. */
{
  const r = await page.evaluate(() => {
    const $ = id => document.getElementById(id), F = window.__FF;
    F.applyQuickStart('legacy');
    const out = {}, g = $('moneyOut');
    const shown = el => getComputedStyle(el).display !== 'none';
    out.order = Array.from(g.querySelectorAll('.money-stage, #stageRows .stage-row'))
      .map(c => c.querySelector('.stage-name').value).join(' | ');
    const locked = Array.from(g.querySelectorAll('.stage-name-locked'));
    out.locked = locked.length;
    out.readonly = locked.every(i => i.readOnly && shown(i.closest('.stage-head')));
    out.noDelete = Array.from(g.querySelectorAll('.money-stage'))
      .every(c => !c.querySelector('.stage-del') && !!c.querySelector('.stage-lock'));
    out.ownDelete = Array.from(g.querySelectorAll('#stageRows .stage-row')).every(c => !!c.querySelector('.stage-del'));
    locked[0].value = 'Hacked'; locked[1].value = 'Hacked';
    F.render();
    out.restored = locked.map(i => i.value).join(' | ');
    out.tips = Array.from(g.querySelectorAll('.money-stage .stage-head .tip-icon')).map(t => t.getAttribute('data-tip'));
    const expense = $('expense').value;
    document.querySelector('#expenseModeGroup .seg-btn[data-val="simple"]').click();
    out.simpleFrame = locked.every(i => !shown(i.closest('.stage-head'))) &&
      Array.from(g.querySelectorAll('.money-stage .simple-only')).every(shown) &&
      $('expense').value === expense;
    F.resetToDefaults();
    return out;
  });
  check('F71 Detailed lists living expenses first and retirement expenses last, your own stages between them',
    r.order === 'Living expenses | 1st kid | 2nd kid | 1st kid leaves | Retirement expenses', r.order);
  check('F71b both names are locked: read-only, a lock where the remove button would be, and put back if a script writes to them',
    r.locked === 2 && r.readonly && r.noDelete && r.ownDelete && r.restored === 'Living expenses | Retirement expenses',
    `read-only ${r.readonly}, lock and no remove ${r.noDelete}, after a write: ${r.restored}`);
  const [tl, tr] = r.tips;
  check('F71c their tips say it in a sentence each: living is the baseline a gap comes back to; retirement waits for any stage still running',
    /baseline/.test(tl) && /comes back to this/.test(tl) && /stop work/.test(tr) && /finished/.test(tr) &&
    r.tips.every(t => t.replace(/<[^>]+>/g, '').length <= 150),
    r.tips.map(t => '"' + t.replace(/<[^>]+>/g, '') + '"').join(' / '));
  check('F71f Simple shows the same two fields as plain rows: no lock, the same figures',
    r.simpleFrame, `plain rows ${r.simpleFrame}`);
}

// F71g: Detailed with no stages of its own is the Simple plan, to the last digit.
{
  const diffs = await page.evaluate(() => {
    const F = window.__FF;
    const plans = [{}, {mode: 'legacy'}, {mode: 'rich', pensionOn: true, pensionIndexed: false},
      {savingsMode: 'income', savings: 110000, retireExpense: 45000, retireExpensePeriod: 'yearly'},
      {savings: 6000, assets: 0}];
    const pick = x => JSON.stringify([Array.from(x.det), Array.from(x.acc), Array.from(x.deposited), x.needCurve,
      x.incomeCurve, x.expenseCurve, x.flowCurve, x.needAtRetire, x.potAtRetire, x.leftAtDeath, x.successAtPlan,
      x.confPot, x.ffAge, x.reqs.expected, x.mc.bands, x.dd && x.dd.bands, x.diag.status,
      (x.diag.remedies || []).map(m => m.text), F.tableRows(x)]);
    return plans.map((u, k) => {
      const a = F.compute(Object.assign({}, F.UI_DEFAULTS, u, {expenseMode: 'simple'}));
      const b = F.compute(Object.assign({}, F.UI_DEFAULTS, u, {expenseMode: 'detailed', stages: []}));
      return pick(a) === pick(b) ? null : k;
    }).filter(k => k !== null);
  });
  check('F71g Detailed with no stages of your own gives the Simple plan to the last digit: engine, odds, remedies, table',
    diffs.length === 0, diffs.length ? 'differs on plan ' + diffs.join(', ') : '5 plans identical');
}

// F68m-o: the timeline note, the Simulate gate, and user text kept as text.
{
  const r = await page.evaluate(([stages]) => {
    const $ = id => document.getElementById(id), F = window.__FF;
    F.resetToDefaults();
    document.querySelector('#expenseModeGroup .seg-btn[data-val="detailed"]').click();
    for(let k = 0; k < stages.length; k++) $('addStage').click();
    const rows = Array.from(document.querySelectorAll('#stageRows .stage-row'));
    stages.forEach((s, k) => {
      const q = c => rows[k].querySelector(c);
      q('.stage-name').value = s.name; q('.stage-from').value = s.from; q('.stage-to').value = s.to == null ? '' : s.to;
      q('.stage-basis').value = s.period; q('.stage-basis').dataset.prev = s.period;
      q('.stage-amount').value = String(s.amount);
    });
    rows[0].querySelector('.stage-amount').dispatchEvent(new Event('input', {bubbles: true}));
    const staleAfterEdit = document.body.classList.contains('is-stale');
    $('simBtn').click();
    const staleAfterRun = document.body.classList.contains('is-stale');
    const runs = F.spendingTimeline(F.last.P);
    const items = Array.from(document.querySelectorAll('#stageTimeline .tl-list li')).map(li => li.textContent);
    const head = $('stageTimeline').querySelector('.tl-head').textContent;
    // Renaming changes no figure, so it must not send the answer stale.
    rows[0].querySelector('.stage-name').value = 'Renamed';
    rows[0].querySelector('.stage-name').dispatchEvent(new Event('input', {bubbles: true}));
    const staleAfterName = document.body.classList.contains('is-stale');
    const renamed = $('stageTimeline').textContent.includes('Renamed');
    // Hostile names stay text.
    rows[1].querySelector('.stage-name').value = '<img src=x onerror="window.__pwned=1">';
    rows[1].querySelector('.stage-name').dispatchEvent(new Event('input', {bubbles: true}));
    const imgs = $('stageTimeline').querySelectorAll('img').length + $('stageRows').querySelectorAll('img').length;
    const noAbbr = Array.from($('stageTimeline').querySelectorAll('.tl-name')).filter(n => n.querySelector('[data-no-abbr]')).length;
    // Back to Simple and Detailed again: the rows were kept, and so is the answer.
    const need1 = F.last.needAtRetire;
    document.querySelector('#expenseModeGroup .seg-btn[data-val="simple"]').click(); $('simBtn').click();
    const needSimple = F.last.needAtRetire, rowsKept = document.querySelectorAll('#stageRows .stage-row').length;
    document.querySelector('#expenseModeGroup .seg-btn[data-val="detailed"]').click(); $('simBtn').click();
    const need2 = F.last.needAtRetire;
    const out = {staleAfterEdit, staleAfterRun, staleAfterName, renamed, imgs, pwned: !!window.__pwned, noAbbr,
                 runs: runs.length, items, head, ageRetire: F.UI.ageRetire,
                 runNames: runs.map(x => x.stage ? x.stage.name : (x.retired ? 'Retirement expenses' : 'Living expenses')),
                 need1, needSimple, need2, rowsKept};
    F.resetToDefaults();
    return out;
  }, [KIDS]);
  const allNamed = r.items.length === r.runs && r.items.every((t, k) => t.includes(r.runNames[k]) && /\$[\d,]+$/.test(t)) &&
    / a year, in today/.test(r.head);
  check('F68m the panel prints the plan as runs of ages at the slider\'s age, one line per run of the schedule',
    allNamed && r.head.includes(String(r.ageRetire)), r.items.slice(0, 4).join(' / '));
  check('F68n editing a stage sends the answer stale until Simulate; renaming one does not, and still relabels',
    r.staleAfterEdit && !r.staleAfterRun && !r.staleAfterName && r.renamed,
    `edit ${r.staleAfterEdit}, run ${r.staleAfterRun}, rename ${r.staleAfterName}, relabelled ${r.renamed}`);
  check('F68o a stage name is user text: never markup, and never decorated as jargon',
    r.imgs === 0 && !r.pwned && r.noAbbr >= 2, `${r.imgs} img elements, pwned ${r.pwned}, ${r.noAbbr} names marked data-no-abbr`);
  check('F68p Simple keeps the rows but runs without them; Detailed brings the same answer back',
    r.rowsKept === KIDS.length && r.needSimple !== r.need1 && close(r.need1, r.need2, 1e-9),
    `${r.need1.toFixed(0)} → simple ${r.needSimple.toFixed(0)} → ${r.need2.toFixed(0)}, ${r.rowsKept} rows kept`);
}

/* F69: the list lives in JS rather than in form controls, so it is the thing
   a cache or a scenario file could silently drop. Reload, and open a snapshot
   on a clean page; and a cache from before Money out existed still opens. */
{
  await page.evaluate(([stages]) => {
    const $ = id => document.getElementById(id), F = window.__FF;
    F.applyQuickStart('legacy');
    $('retireExpensePeriod').value = 'monthly';
    $('retireExpensePeriod').dispatchEvent(new Event('input', {bubbles: true}));
    $('retireExpensePeriod').dispatchEvent(new Event('change', {bubbles: true}));
    // A third stage, open-ended, typed by hand.
    $('addStage').click();
    const all = document.querySelectorAll('#stageRows .stage-row'), row = all[all.length - 1];
    row.querySelector('.stage-name').value = 'Slower years';
    row.querySelector('.stage-from').value = '75'; row.querySelector('.stage-to').value = '';
    row.querySelector('.stage-amount').value = '70';
    row.querySelector('.stage-amount').dispatchEvent(new Event('input', {bubbles: true}));
    $('simBtn').click();
  }, [KIDS]);
  const before = await page.evaluate(() => ({ui: JSON.stringify({m: window.__FF.UI.expenseMode, s: window.__FF.UI.stages,
    r: [window.__FF.UI.retireExpense, window.__FF.UI.retireExpensePeriod]}), need: window.__FF.last.needAtRetire,
    ff: window.__FF.last.ffAge}));
  await page.waitForTimeout(700);
  await page.reload({waitUntil: 'load'});
  await page.waitForFunction(() => !!window.__FF, null, {timeout: 10000});
  await page.waitForTimeout(400);
  const after = await page.evaluate(() => ({ui: JSON.stringify({m: window.__FF.UI.expenseMode, s: window.__FF.UI.stages,
    r: [window.__FF.UI.retireExpense, window.__FF.UI.retireExpensePeriod]}), need: window.__FF.last.needAtRetire,
    ff: window.__FF.last.ffAge, block: document.getElementById('stagesBlock').style.display,
    seg: document.querySelector('#expenseModeGroup .seg-btn.active').dataset.val}));
  check('F69 a reload brings back Detailed, every stage row as typed, and retirement expenses on their basis',
    after.ui === before.ui && after.block === '' && after.seg === 'detailed', after.ui.slice(0, 160));
  check('F69b so the plan reloads to the same answer, to the cent',
    close(after.need, before.need, 0.01) && after.ff === before.ff,
    `${before.need.toFixed(2)} → ${after.need.toFixed(2)}, free at ${after.ff}`);

  // A scenario file is the same snapshot: open it on a page holding something else.
  const r = await page.evaluate(() => {
    const F = window.__FF;
    const snap = JSON.parse(localStorage.getItem('abt:save:financialfreedom:v1'));
    F.applyQuickStart('moderate');
    const moved = F.last.needAtRetire;
    const ui0 = JSON.stringify(F.UI.stages);
    return {snap, moved, ui0};
  });
  // The file is opened the way a reader opens it, through the folder button.
  const file = join(HERE, '.stage-scenario.tmp.json');
  await import('node:fs/promises').then(fs => fs.writeFile(file, JSON.stringify(
    {tool: 'financialfreedom', kind: 'scenario', version: 1, savedAt: new Date().toISOString(), state: r.snap})));
  const [fc] = await Promise.all([page.waitForEvent('filechooser'), page.click('.scenario-load')]);
  await fc.setFiles(file);
  await page.waitForTimeout(700);
  await import('node:fs/promises').then(fs => fs.unlink(file));
  const fromFile = await page.evaluate(() => ({ui: JSON.stringify({m: window.__FF.UI.expenseMode, s: window.__FF.UI.stages,
    r: [window.__FF.UI.retireExpense, window.__FF.UI.retireExpensePeriod]}), need: window.__FF.last.needAtRetire}));
  check('F69c a saved scenario file opens to the same stages and the same answer on a page holding another plan',
    r.ui0 === '[]' && fromFile.ui === before.ui && close(fromFile.need, before.need, 0.01) &&
    Math.abs(r.moved - before.need) > 1,
    `moderate ${r.moved.toFixed(0)} → file ${fromFile.need.toFixed(0)}, want ${before.need.toFixed(0)}`);

  /* A cache written before Money out: retirement spending was one percentage,
     `retireMultiplier`, on the Goal tab. It has to open as Retirement expenses
     on the % of living basis, to the same pot it always gave. */
  await page.evaluate(() => window.__FF.resetToDefaults());
  await page.waitForTimeout(700);              // let the defaults land in the cache
  const old = await page.evaluate(() => {
    const F = window.__FF, KEY = 'abt:save:financialfreedom:v1';
    const blob = JSON.parse(localStorage.getItem(KEY));
    const f = blob.__fields;
    delete f['v:retireExpense']; delete f['v:retireExpensePeriod'];
    f['v:retireMultiplier'] = '85';
    blob.__extra = {savingsMode: 'savings'};
    const legacy = JSON.stringify(blob);
    localStorage.setItem(KEY, legacy);
    // Persist flushes its own snapshot on unload; this listener runs after it
    // and puts the old-format cache back, as a returning reader would have it.
    window.addEventListener('beforeunload', () => localStorage.setItem(KEY, legacy));
    const P = F.buildParams(Object.assign({}, F.UI, {retireExpense: 85, retireExpensePeriod: 'pct'}));
    return {want: F.requiredPot(P, P.ageRetire)};
  });
  await page.reload({waitUntil: 'load'});
  await page.waitForFunction(() => !!window.__FF, null, {timeout: 10000});
  await page.waitForTimeout(400);
  const mig = await page.evaluate(() => ({
    amt: document.getElementById('retireExpense').value, basis: document.getElementById('retireExpensePeriod').value,
    mode: window.__FF.UI.expenseMode, stages: window.__FF.UI.stages.length, need: window.__FF.last.needAtRetire
  }));
  check('F69d a cache from before Money out opens with its old retirement percentage as Retirement expenses',
    mig.amt === '85' && mig.basis === 'pct' && mig.mode === 'simple' && mig.stages === 0 && close(mig.need, old.want, 0.01),
    `${mig.amt}${mig.basis === 'pct' ? '%' : ' ' + mig.basis}, ${mig.mode}, pot ${mig.need.toFixed(0)} vs ${old.want.toFixed(0)}`);
  await page.evaluate(() => { try { localStorage.removeItem('abt:save:financialfreedom:v1'); } catch(e){} window.__FF.resetToDefaults(); });
}

/* F70: the stage list on plans nobody chose. 150 random plans, each carrying
   up to five random stages (amounts and shares, open and closed, overlapping,
   tied, backwards), under both savings models, every goal, with and without a
   pension, and both moneys; every invariant asserted at once, against the
   replay rather than against the page. Seeded, so a failure names its plan. */
{
  const rnd = (seed => () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  })(20261001);
  const pick = a => a[Math.floor(rnd() * a.length)];
  const between = (lo, hi) => lo + rnd() * (hi - lo);
  const bad = {finite: [], saved: [], closes: [], replay: [], spend: [], pot: [], ff: [], ffTight: [], band: [], card: []};
  let banded = 0, staged = 0;
  for(let k = 0; k < 150; k++){
    const ageNow = Math.round(between(20, 65));
    const ageDie = ageNow + Math.round(between(5, 50));
    const stages = [];
    const ns = Math.floor(rnd() * 6);
    for(let j = 0; j < ns; j++){
      const from = rnd() < 0.08 ? null : Math.round(between(ageNow - 5, ageDie + 3));
      const to = rnd() < 0.3 ? null : (from == null ? Math.round(between(ageNow, ageDie)) : from + Math.round(between(-3, 25)));
      const period = pick(['pct', 'pct', 'weekly', 'monthly', 'yearly']);
      const amount = period === 'pct' ? Math.round(between(0, 250))
        : Math.round(between(0, 150000) / ({weekly: 52, monthly: 12, yearly: 1})[period]);
      stages.push({name: 'S' + j, from, to, amount, period});
    }
    const rb = pick(['pct', 'pct', 'weekly', 'monthly', 'yearly']);
    const ui = Object.assign({}, DEFAULTS, {
      ageNow, ageDie, ageRetire: Math.round(between(ageNow, ageDie)),
      expense: Math.round(between(1000, 150000)), expensePeriod: pick(['weekly', 'monthly', 'yearly']),
      savingsMode: pick(['savings', 'income']),
      savings: Math.round(between(0, 200000)), savingsPeriod: pick(['weekly', 'monthly', 'yearly']),
      growth: Number(between(-3, 8).toFixed(1)), inflation: Number(between(0, 8).toFixed(1)),
      ret: Number(between(0, 14).toFixed(1)), std: Number(between(0, 30).toFixed(1)),
      assets: Math.round(between(0, 2000000)), mode: pick(['die', 'legacy', 'rich']),
      legacy: Math.round(between(0, 1500000)),
      retireExpense: rb === 'pct' ? Math.round(between(20, 160)) : Math.round(between(5000, 120000) / ({weekly: 52, monthly: 12, yearly: 1})[rb]),
      retireExpensePeriod: rb,
      expenseMode: 'detailed', stages,
      pensionOn: rnd() < 0.4, pensionStartAge: Math.round(between(55, 75)),
      pensionAmount: Math.round(between(0, 40000)), pensionPeriod: 'yearly', pensionIndexed: rnd() < 0.6,
      showReal: rnd() < 0.5, tag: 1 + Math.floor(rnd() * 1e6), confidence: 90
    });
    const p = refParams(ui);
    if(p.stages.length) staged++;
    const tag = `#${k} plan ${ui.tag}`;
    const r = await page.evaluate(u => {
      const F = window.__FF;
      const res = F.compute(u);
      const rows = F.tableRows(res);
      const ok = v => v === null || (typeof v === 'number' && isFinite(v));
      let finite = true, savedErr = 0, closeErr = 0;
      rows.forEach(x => { if(!ok(x.balance) || !ok(x.income) || !ok(x.expense) || !ok(x.flow) || !ok(x.growth)) finite = false; });
      for(let y = 0; y < rows.length - 1; y++){
        savedErr = Math.max(savedErr, Math.abs(rows[y].income - rows[y].expense - rows[y].flow));
        closeErr = Math.max(closeErr, Math.abs(rows[y].balance + rows[y].flow + rows[y].growth - rows[y + 1].balance));
      }
      const total = F.months(res.P.ageNow, res.P.ageDie);
      const spend = [];
      for(let t = 0; t < total; t++) spend.push(F.spendAt(res.P, t));
      const ff = res.ffAge;
      let ffOk = true, ffTight = true;
      if(ff !== null){
        const acc = F.accumulate(res.P, total);
        const t = Math.round((ff - res.P.ageNow) * 12);
        if(!(acc[t] >= F.requiredPot(res.P, ff) - 1e-6)) ffOk = false;
        if(t > 0 && acc[t - 1] >= F.requiredPot(res.P, res.P.ageNow + (t - 1) / 12) - 1e-6) ffTight = false;
      }
      return {finite, savedErr, closeErr, spend, ffOk, ffTight, need: res.needAtRetire,
              balances: rows.map(x => x.balance), infl: res.P.inflation,
              mag: Math.max.apply(null, rows.map(x => Math.abs(x.balance)).concat([1]))};
    }, ui);
    if(!r.finite) bad.finite.push(tag);
    if(!(r.savedErr < 0.01)) bad.saved.push(tag);
    const tol = Math.max(0.01, r.mag * 1e-9);
    if(!(r.closeErr < tol)) bad.closes.push(tag);
    for(let t = 0; t < r.spend.length; t++){
      if(Math.abs(r.spend[t] - refSpend(p, t)) > 1e-9){ bad.spend.push(`${tag} month ${t}`); break; }
    }
    const ref = refLifetime(p);
    let balErr = 0;
    r.balances.forEach((b, y) => {
      const kf = ui.showReal ? 1 : Math.pow(1 + r.infl, y);
      balErr = Math.max(balErr, Math.abs(b - ref[Math.min(y * 12, ref.length - 1)] * kf));
    });
    if(!(balErr < Math.max(0.05, tol))) bad.replay.push(`${tag} (${balErr.toExponential(1)})`);
    const want = refRequired(p, ui.ageRetire);
    if(!((r.need === Infinity && want === Infinity) || close(r.need, want, Math.max(0.01, Math.abs(want) * 1e-9))))
      bad.pot.push(`${tag} (${r.need} vs ${want})`);
    if(!r.ffOk) bad.ff.push(tag);
    if(!r.ffTight) bad.ffTight.push(tag);
    const pg = await pageFan(ui);
    const rf = refFanEdges(p, ui.chance);
    if(!!pg.dd !== !!rf) bad.band.push(`${tag} (band ${!!pg.dd}, replay ${!!rf})`);
    else if(rf){
      banded++;
      const w = Math.max(...['p10', 'p90'].map(q => worstRel(pg.dd.bands[q], rf.edges[q])));
      if(!(w < 1e-8)) bad.band.push(`${tag} (${w.toExponential(1)})`);
      const want = refSuccess(p, rf.pot);
      if(!(Math.abs(pg.success - want) < 1e-6)) bad.card.push(`${tag} (replay ${want.toFixed(6)}, card ${pg.success.toFixed(6)})`);
    }
  }
  check(`F70 150 random plans with random stages: every figure a number`,
    bad.finite.length === 0 && staged > 90, bad.finite.slice(0, 3).join(', ') || `all finite, ${staged} with live stages`);
  check('F70b the spending schedule matches the replay month by month on every one',
    bad.spend.length === 0, bad.spend.slice(0, 3).join(', ') || 'agrees everywhere');
  check('F70c Saved is Income less Expense, and every row closes',
    bad.saved.length === 0 && bad.closes.length === 0, bad.saved.concat(bad.closes).slice(0, 3).join(', ') || 'exact everywhere');
  check('F70d the balance column matches the replay',
    bad.replay.length === 0, bad.replay.slice(0, 3).join(', ') || 'agrees everywhere');
  check('F70e the pot at the slider age matches the backward replay',
    bad.pot.length === 0, bad.pot.slice(0, 3).join(', ') || 'agrees everywhere');
  check('F70f a reported freedom age is funded, and no earlier month is',
    bad.ff.length === 0 && bad.ffTight.length === 0, bad.ff.concat(bad.ffTight).slice(0, 3).join(', ') || 'earliest and funded everywhere');
  check('F70g the range of balances and the "Chance it works" card follow the stages too',
    bad.band.length === 0 && bad.card.length === 0 && banded > 80,
    bad.band.concat(bad.card).slice(0, 3).join(', ') || `replayed on ${banded} plans`);
}

console.log('\n── Life stages: Money in, Simple and Detailed ──');

/* F72: Money in, Detailed (step 3d). Today's figure is the locked first
   stage; the reader's own stages follow it on the same ordering rule as Money
   out's, each with its own figure, its own growth FROM ITS OWN START, and a
   switch for whether it is still paid once you stop work. While working a
   stage replaces today's figure for its ages; once retired only a stage still
   paid comes in, standing where the pension stood, and there are no pension
   rows. The replay orders with refOrder, finds with find(), and grows with a
   yearly real factor to the power of the years elapsed; the page compounds a
   monthly rate. INCOME_AWKWARD is every shape a list can take: a stage that
   began before today (grows from today), a gap back to today's figure, a stage
   typed inside the one above, a blank start, a stage not paid once you stop
   that starts after you stop, a still-paid one across the retirement age, one
   to 120 (no end), and one with no room. */
const INCOME_AWKWARD = [
  {name: 'Began before today', from: 25, to: 33, amount: 7000, period: 'monthly', growth: 5, keeps: false},
  {name: 'Study', from: 36, to: 38, amount: 300, period: 'weekly', growth: 0, keeps: false},
  {name: 'Typed inside Study', from: 37, to: 45, amount: 140000, period: 'yearly', growth: 4, keeps: false},
  {name: 'No start', from: null, to: 50, amount: 90000, period: 'yearly', growth: 1, keeps: false},
  {name: 'Part time', from: 58, to: 66, amount: 30000, period: 'yearly', growth: 2.5, keeps: true},
  {name: 'Consulting, not kept', from: 66, to: 67, amount: 50000, period: 'yearly', growth: 2.5, keeps: false},
  {name: 'Pension', from: 67, to: 120, amount: 29000, period: 'yearly', growth: 2.5, keeps: true},
  {name: 'No room', from: 125, to: 130, amount: 999, period: 'yearly', growth: 0, keeps: true}
];
const inAwk = Object.assign({}, base, {
  ageNow: 30, ageDie: 90, ageRetire: 55, inflation: 2.5, growth: 3,
  savings: 80000, savingsPeriod: 'yearly', expense: 50000, expensePeriod: 'yearly',
  retireExpense: 90, retireExpensePeriod: 'pct', incomeMode: 'detailed', inStages: INCOME_AWKWARD
});

{
  // Month by month, both models, at retirement ages before, inside and after the stages.
  const bad = [];
  let compared = 0;
  for(const savingsMode of ['savings', 'income']){
    for(const ra of [30, 34, 41, 55, 62, 70, 90]){
      const ui = Object.assign({}, inAwk, {savingsMode, ageRetire: ra});
      const p = refParams(ui);
      const total = mo(ui.ageNow, ui.ageDie);
      const got = await engine(ui, `Array.from({length: ${total}}, (_, t) => [F.savingsAt(P, t), F.incomeAt(P, t), F.flowAt(P, t)])`);
      for(let t = 0; t < total; t++){
        compared++;
        const want = [refSavings(p, t), refIncome(p, t), refIncome(p, t) - refSpend(p, t)];
        const off = want.findIndex((w, k) => Math.abs(got[t][k] - w) > 1e-6 * Math.max(1, Math.abs(w)));
        if(off >= 0){ bad.push(`${savingsMode} retire ${ra}, month ${t}, field ${off}: page ${got[t][off]} vs ${want[off]}`); break; }
      }
    }
  }
  check('F72 Detailed Money in matches the replay month by month: saving, income and the net flow, both models, seven retirement ages',
    bad.length === 0, bad[0] || `${compared} months agree`);

  /* The rule worked by hand, at the ages where it is easiest to get wrong.
     Inflation 2.5%, so a 2.5% growth is flat in today's money; savings model,
     so a working month saves the stage's figure, stopping work at 62. */
  const at = await engine(Object.assign({}, inAwk, {ageRetire: 62}), `({
    a30: F.savingsAt(P, 0), a31: F.savingsAt(P, 12), a34: F.savingsAt(P, 48), a36: F.savingsAt(P, 72),
    a38: F.savingsAt(P, 96), a39: F.savingsAt(P, 108), a46: F.savingsAt(P, 192), a52: F.savingsAt(P, 264),
    a60: F.savingsAt(P, 360), a63: F.incomeAt(P, 396), a66: F.incomeAt(P, 432), a70: F.incomeAt(P, 480),
    h120: F.laterInAt(P, 120)
  })`);
  const g = (pct, yrs) => Math.pow((1 + pct / 100) / 1.025, yrs);
  const hand = {
    a30: 7000, a31: 7000 * g(5, 1),                       // began before today: grows from today
    a34: 80000 / 12 * g(3, 4),                             // gap: today's figure, grown from today
    a36: 300 * 52 / 12, a38: 140000 / 12 * g(4, 0),        // Study; the one typed inside it starts at 38
    a39: 140000 / 12 * g(4, 1),
    a46: 90000 / 12 * g(1, 1),                             // blank start: from 45, grows from 45
    a52: 80000 / 12 * g(3, 22),                            // gap again
    a60: 30000 / 12, a63: 30000 / 12,                      // part time, still paid after stopping at 62
    a66: 0,                                                // consulting is not kept: nothing
    a70: 29000 / 12, h120: 29000 / 12                       // the pension, to 120, so for life
  };
  const off = Object.keys(hand).filter(k => Math.abs(at[k] - hand[k]) > 1e-6 * Math.max(1, hand[k]));
  check('F72b worked by hand: a stage begun before today, a gap, a pushed start, a blank start, still paid or not, and 120 for life',
    off.length === 0,
    off.map(k => `${k} page ${at[k]} want ${hand[k]}`).join(' | ') ||
    '7,000 growing from today · gap 6,668 · study 1,300 · pushed to 38 · blank start from 45 · part time on at 63 · consulting off · pension at 120');
}

// F72c: the pot, the accumulation, the balance and the freedom age, against the replay.
{
  const bad = [];
  let n = 0;
  for(const mode of ['die', 'legacy', 'rich']){
    for(const savingsMode of ['savings', 'income']){
      for(const ra of [33, 41, 55, 62, 68]){
        const ui = Object.assign({}, inAwk, {mode, savingsMode, ageRetire: ra, legacy: 300000});
        const p = refParams(ui);
        const nAcc = mo(ui.ageNow, ra);
        const got = await engine(ui, `({need: F.requiredPot(P, P.ageRetire), acc: F.accumulate(P, ${nAcc})[${nAcc}],
          bal: Array.from(F.lifetimeSeries(P).balance)})`);
        n++;
        const want = refRequired(p, ra), wAcc = refAccum(p, nAcc), wBal = refLifetime(p);
        if(!close(got.need, want, Math.max(0.01, 1e-9 * want))) bad.push(`${mode} ${savingsMode} ${ra}: pot ${got.need} vs ${want}`);
        if(!close(got.acc, wAcc, Math.max(0.01, 1e-9 * Math.abs(wAcc)))) bad.push(`${mode} ${savingsMode} ${ra}: accum ${got.acc} vs ${wAcc}`);
        const k = wBal.findIndex((w, t) => !close(got.bal[t], w, Math.max(0.01, 1e-9 * Math.abs(w))));
        if(k >= 0) bad.push(`${mode} ${savingsMode} ${ra}: balance month ${k} ${got.bal[k]} vs ${wBal[k]}`);
      }
    }
  }
  check('F72c the pot, the accumulation and the balance agree with the replay, every goal, both models',
    bad.length === 0, bad.slice(0, 3).join(' | ') || `${n} plans agree`);

  // Freedom: the page's earliest crossing against a brute-force scan of the replay's own curves.
  const offs = [];
  for(const savingsMode of ['savings', 'income']){
    for(const mode of ['die', 'rich']){
      const ui = Object.assign({}, inAwk, {mode, savingsMode, savings: 60000, assets: 50000});
      const p = refParams(ui);
      const got = await engine(ui, 'F.solveFreedomAge(P)');
      let want = null;
      const total = mo(ui.ageNow, ui.ageDie), acc = [p.A0];
      for(let t = 0; t < total; t++) acc.push(acc[t] * (1 + p.rm) + refSavings(p, t));
      for(let t = 0; t < total; t++){
        if(acc[t] >= refRequired(p, ui.ageNow + t / 12) - 1e-6){ want = ui.ageNow + t / 12; break; }
      }
      if(!(got === want || (got != null && want != null && Math.abs(got - want) < 1e-9))) offs.push(`${savingsMode} ${mode}: page ${got} vs ${want}`);
    }
  }
  check('F72d the freedom age is the replay’s own earliest crossing, both models',
    offs.length === 0, offs.join(' | ') || 'same month everywhere');
}

/* F73: what the switch does. Detailed with no stages of its own is Simple with
   no pension, to the last digit; Simple ignores any stages it is carrying; and
   a pension is just a stage: indexed from 67, for life, it gives the pot the
   Simple pension gives, for every retirement age before it, every goal. */
{
  const plain = Object.assign({}, base, {pensionOn: false});
  const r = await engine(plain, `(() => {
    const D = F.buildParams(Object.assign({}, ui, {incomeMode: 'detailed', inStages: []}));
    const S2 = F.buildParams(Object.assign({}, ui, {incomeMode: 'simple', inStages: ${JSON.stringify(INCOME_AWKWARD)}}));
    const n = F.months(P.ageNow, P.ageDie), same = [];
    for(const Q of [D, S2]){
      let ok = true;
      for(let t = 0; t < n; t++) if(!Object.is(F.savingsAt(Q, t), F.savingsAt(P, t)) || !Object.is(F.incomeAt(Q, t), F.incomeAt(P, t))) { ok = false; break; }
      same.push(ok && Object.is(F.requiredPot(Q, 45), F.requiredPot(P, 45)) && Object.is(F.solveFreedomAge(Q), F.solveFreedomAge(P)));
    }
    return same;
  })()`);
  check('F73 Detailed with no stages of its own is Simple, to the last digit, and Simple ignores stages it carries',
    r[0] && r[1], `detailed-empty ${r[0]}, simple-with-stages ${r[1]}`);

  const offs = [];
  for(const mode of ['die', 'legacy', 'rich']){
    for(const ra of [45, 55, 60, 66]){
      const simple = Object.assign({}, base, {mode, ageRetire: ra, legacy: 200000, pensionOn: true, pensionStartAge: 67,
        pensionAmount: 29000, pensionPeriod: 'yearly', pensionIndexed: true});
      const staged = Object.assign({}, simple, {incomeMode: 'detailed',
        inStages: [{name: 'Age pension', from: 67, to: 120, amount: 29000, period: 'yearly', growth: simple.inflation, keeps: true}]});
      const a = await engine(simple, 'F.requiredPot(P, P.ageRetire)');
      const b = await engine(staged, '[F.requiredPot(P, P.ageRetire), P.pensionOn]');
      if(!close(a, b[0], Math.max(1e-6, 1e-12 * a)) || b[1] !== false) offs.push(`${mode} at ${ra}: ${a} vs ${b[0]}, pension rows on ${b[1]}`);
    }
  }
  check('F73b a pension is just a stage: indexed, from 67, to 120, it needs the pot the Simple pension needs',
    offs.length === 0, offs.join(' | ') || 'same pot at 12 plans, and the pension rows are off in Detailed');
}

/* F74: the form. Detailed hides the pension rows and shows the list; today's
   figure is the locked first card, named for the switch above it; a Simple
   pension carries over as a stage on the switch; and each card's note says
   what stopping work does to it. */
{
  await page.evaluate(() => window.__FF.resetToDefaults());
  const r = await page.evaluate(() => {
    const $ = id => document.getElementById(id);
    const shown = el => !!el && el.offsetParent !== null && getComputedStyle(el).display !== 'none';
    const out = {};
    out.simple = {list: shown($('inStagesBlock')), pension: shown($('pensionOn')), name: shown($('incomeNowName'))};
    $('pensionOn').checked = true; $('pensionOn').dispatchEvent(new Event('change', {bubbles: true}));
    $('pensionStartAge').value = '66'; $('pensionIndexed').checked = false;
    document.querySelector('#incomeModeGroup .seg-btn[data-val="detailed"]').click();
    out.detailed = {list: shown($('inStagesBlock')), pension: shown($('pensionOn')), rows: shown($('pensionRows')),
      name: $('incomeNowName').value, nameShown: shown($('incomeNowName')), readOnly: $('incomeNowName').readOnly,
      label: $('savingsLabel').textContent};
    out.carried = window.__FF.UI.inStages.map(s => [s.name, s.from, s.to, s.amount, s.period, s.growth, s.keeps]);
    document.querySelector('#savingsModeGroup .seg-btn[data-val="income"]').click();
    out.renamed = $('incomeNowName').value;
    return out;
  });
  check('F74 Detailed shows the stage list and hides the pension rows; Simple the other way round',
    !r.simple.list && r.simple.pension && !r.simple.name && r.detailed.list && !r.detailed.pension && !r.detailed.rows,
    JSON.stringify({simple: r.simple, detailed: {list: r.detailed.list, pension: r.detailed.pension}}));
  check('F74b today’s figure is the locked first card, named for the model the switch is on',
    r.detailed.nameShown && r.detailed.readOnly && r.detailed.name === 'Savings today' && r.renamed === 'Net income today' &&
    r.detailed.label === 'Each stage is', `"${r.detailed.name}" → "${r.renamed}", switch labelled "${r.detailed.label}"`);
  const c = r.carried[0] || [];
  check('F74c a Simple pension carries over as a stage still paid for life: frozen, so 0% growth',
    r.carried.length === 1 && c[0] === 'Age pension' && c[1] === 66 && c[2] === 120 && c[3] === 29000 &&
    c[4] === 'yearly' && c[5] === 0 && c[6] === true, JSON.stringify(r.carried));

  // The notes: stopping work inside a stage, a stage after it, and the timeline.
  const notes = await page.evaluate(() => {
    const F = window.__FF;
    F.applyQuickStart('frugal');
    const rows = Array.from(document.querySelectorAll('#inStageRows .stage-row'));
    const note = i => rows[i].querySelector('.stage-note').textContent;
    const out = {retire: F.UI.ageRetire, hustle: note(0), relax: note(1), pension: note(2),
      tl: Array.from(document.querySelectorAll('#inTimeline li')).map(li => li.textContent)};
    // Switch the relax age's part-time work off: it starts after you stop, so it is never paid.
    const keep = rows[1].querySelector('.in-keeps');
    keep.checked = false; keep.dispatchEvent(new Event('change', {bubbles: true}));
    out.relaxOff = note(1); out.relaxDashed = rows[1].classList.contains('stage-off');
    document.getElementById('simBtn').click();
    out.potOff = F.last.needAtRetire;
    keep.checked = true; keep.dispatchEvent(new Event('change', {bubbles: true}));
    document.getElementById('simBtn').click();
    out.potOn = F.last.needAtRetire;
    return out;
  });
  check('F74d a stage that is not still paid says it stops when you stop work, inside it',
    /when you stop work and it stops/.test(notes.hustle) && notes.retire < 33, `stop at ${notes.retire}: "${notes.hustle}"`);
  check('F74e and one that starts after you stop says it is never paid, dashed, and the pot has to cover it',
    /never paid/.test(notes.relaxOff) && notes.relaxDashed && notes.potOff > notes.potOn + 1000,
    `"${notes.relaxOff}" pot ${notes.potOn.toFixed(0)} → ${notes.potOff.toFixed(0)}`);
  check('F74f the timeline names each run, with nothing coming in between the still-paid stages',
    notes.tl.length === 5 && /Hustle age/.test(notes.tl[0]) && /→/.test(notes.tl[0]) &&
    /Nothing coming in/.test(notes.tl[1]) && /Relax age/.test(notes.tl[2]) && /Nothing coming in/.test(notes.tl[3]) &&
    /Age pension/.test(notes.tl[4]), notes.tl.join(' | '));
}

/* F75: the "save more" remedy has no single figure to raise in Detailed, so
   it asks for a flat amount in every working month; that amount has to close
   the gap, and a dollar less must not. */
{
  const ui = Object.assign({}, inAwk, {ageRetire: 45, savings: 20000, assets: 20000, expense: 60000,
    inStages: [{name: 'Lean years', from: 35, to: 45, amount: 10000, period: 'yearly', growth: 3, keeps: false}]});
  const r = await engine(ui, `(() => {
    const rem = F.solveRemedies(ui).filter(x => x.key === 'save')[0];
    if(!rem) return null;
    const amt = Number(rem.text.replace(/,/g, '').match(/[0-9.]+/)[0]);
    const n = F.months(P.ageNow, P.ageRetire), need = F.requiredPot(P, P.ageRetire);
    const at = x => F.accumulate(F.buildParams(Object.assign({}, ui, {extraIn: x})), n)[n];
    return {text: rem.text, amt, over: at(amt + 1) >= need, under: at(amt - 1) < need};
  })()`);
  check('F75 Detailed’s "save more" is a flat monthly amount that closes the gap, and a dollar less does not',
    !!r && r.over && r.under && /every month you work/.test(r.text), r ? `"${r.text}"` : 'no remedy offered');
}

/* F76: Frugal Living carries the claim its tip makes, on the Money in side:
   the hustle age frees the saver sooner, and the stages still paid once free
   (the part-time relax age and the age pension) shrink the pot. */
{
  const r = await page.evaluate(() => {
    const F = window.__FF, s = F.QUICK_START_SCENARIOS.frugal.vals;
    const plan = Object.assign({}, F.UI_DEFAULTS, s, {ret: F.PRESET_ASSETS[s.assetPreset].ret, std: F.PRESET_ASSETS[s.assetPreset].std});
    const P = F.buildParams(plan), ff = F.solveFreedomAge(P);
    const without = names => F.buildParams(Object.assign({}, plan, {inStages: plan.inStages.filter(x => names.indexOf(x.name) < 0)}));
    const noHustle = F.solveFreedomAge(without(['Hustle age']));
    const potAt = Q => F.requiredPot(Q, ff);
    return {ff, noHustle, pot: potAt(P), potNoKept: potAt(without(['Relax age', 'Age pension'])),
            simple: F.solveFreedomAge(F.buildParams(Object.assign({}, plan, {incomeMode: 'simple'})))};
  });
  check('F76 Frugal Living: the hustle age frees the saver sooner, and the stages still paid once free shrink the pot',
    r.noHustle > r.ff + 0.05 && r.potNoKept > r.pot * 1.1 && r.simple > r.ff,
    `free at ${r.ff.toFixed(2)}, without the hustle ${r.noHustle.toFixed(2)}, all Simple ${r.simple.toFixed(2)}; ` +
    `pot ${r.pot.toFixed(0)}, without the part time and pension ${r.potNoKept.toFixed(0)}`);
}

// F77: the mini cache brings Detailed Money in back, every stage as typed.
{
  const snap = () => page.evaluate(() => ({ui: JSON.stringify({m: window.__FF.UI.incomeMode, s: window.__FF.UI.inStages}),
    need: window.__FF.last.needAtRetire, seg: document.querySelector('#incomeModeGroup .seg-btn.active').dataset.val}));
  await page.evaluate(() => window.__FF.applyQuickStart('frugal'));
  const before = await snap();
  await page.waitForTimeout(700);
  await page.reload({waitUntil: 'load'});
  await page.waitForFunction(() => !!window.__FF, null, {timeout: 10000});
  await page.waitForTimeout(400);
  const after = await snap();
  check('F77 a reload brings back Detailed Money in and every income stage, to the same answer',
    after.ui === before.ui && after.seg === 'detailed' && close(after.need, before.need, 0.01),
    `${after.ui.slice(0, 120)}… pot ${before.need.toFixed(0)} → ${after.need.toFixed(0)}`);
  await page.evaluate(() => { try { localStorage.removeItem('abt:save:financialfreedom:v1'); } catch(e){} });
}
await page.evaluate(() => window.__FF.resetToDefaults());

console.log('\n── Quick Start scenarios ──');

/* F65: the Quick Start buttons. Each one is a claim that the whole form now
   describes a named saver, so the harness reads the CONTROLS back rather than
   readInputs(): a scenario writing to an id that no longer exists would
   otherwise be papered over by the engine's own defaults and the button would
   quietly load somebody else.

   The lesson each scenario teaches is checked too, because the tooltips promise
   one. A geoarbitrage plan that frees no earlier than the same saver staying
   home, or a late starter the pension does nothing for, is a button that lies. */
{
  const SCEN = await page.evaluate(() => window.__FF.QUICK_START_SCENARIOS);
  const PRESETS = await page.evaluate(() => window.__FF.PRESET_ASSETS);
  const keys = Object.keys(SCEN);

  // The plan a scenario means, derived here rather than read off the page: the
  // named preset owns the return and the volatility, everything else falls back
  // to the shipped defaults.
  const freeAge = async ui => (await engine(ui, 'F.diagnose(ui)')).ffAge;
  /* A scenario no longer carries a retirement age: the page seeds the slider
     from the plan's own freedom age. Resolve it here the same way, or every
     check below would be measuring the generic default instead of the scenario
     the reader is actually looking at. The freedom age does not depend on the
     retirement age, so there is nothing circular in solving for it first. */
  const seedRetire = (plan, ff) => {
    const lo = Math.round(plan.ageNow), hi = Math.max(lo, Math.round(plan.ageDie));
    const want = ff == null ? hi : Math.ceil(ff - 1e-9);
    return Math.min(hi, Math.max(lo, want));
  };
  const planCache = {};
  const planOf = async key => {
    if(planCache[key]) return planCache[key];
    const plan = Object.assign({}, DEFAULTS, SCEN[key].vals);
    const pre = PRESETS[plan.assetPreset];
    if(pre && plan.assetPreset !== 'custom'){ plan.ret = pre.ret; plan.std = pre.std; }
    plan.ageRetire = seedRetire(plan, await freeAge(plan));
    planCache[key] = plan;
    return plan;
  };

  const apply = key => page.evaluate(k => {
    document.querySelector('.quick-start-btn[data-preset="' + k + '"]').click();
  }, key).then(() => page.waitForTimeout(150));

  const btns = await page.evaluate(() => Array.from(document.querySelectorAll('.quick-start-btn'))
    .map(b => ({preset: b.dataset.preset, label: b.textContent.trim(),
                tip: (b.getAttribute('data-tip') || '').length})));
  check('F65 every scenario has a button and every button a scenario, each with its own tip',
    btns.length === keys.length &&
    btns.every(b => SCEN[b.preset] && SCEN[b.preset].label === b.label && b.tip > 40),
    btns.map(b => b.label).join(' | ') || 'no buttons');

  /* Every field the scenario names has to land on its own control. savingsMode,
     expenseMode and the goal are not inputs with ids, so they are read where
     the user reads them: the highlighted segment and the checked radio. The
     life stages are rows with no ids, so each stage is read off its own row,
     field by field, and the row count has to match too. */
  const landed = [], unmarked = [], presetDrift = [];
  for(const key of keys){
    await apply(key);
    const vals = SCEN[key].vals;
    const got = await page.evaluate(ids => {
      const out = {};
      const seg = document.querySelector('#savingsModeGroup .seg-btn.active');
      out.savingsMode = seg ? seg.dataset.val : null;
      const eseg = document.querySelector('#expenseModeGroup .seg-btn.active');
      out.expenseMode = eseg ? eseg.dataset.val : null;
      const iseg = document.querySelector('#incomeModeGroup .seg-btn.active');
      out.incomeMode = iseg ? iseg.dataset.val : null;
      out.inStages = Array.from(document.querySelectorAll('#inStageRows .stage-row')).map(r => ({
        name: r.querySelector('.in-name').value,
        from: r.querySelector('.in-from').value,
        to: r.querySelector('.in-to').value,
        amount: r.querySelector('.in-amount').value,
        period: r.querySelector('.in-period').value,
        growth: r.querySelector('.in-growth').value,
        keeps: r.querySelector('.in-keeps').checked,
        shown: getComputedStyle(document.getElementById('inStagesBlock')).display !== 'none'
      }));
      const radio = document.querySelector('input[name="ffmode"]:checked');
      out.mode = radio ? radio.value : null;
      out.stages = Array.from(document.querySelectorAll('#stageRows .stage-row')).map(r => ({
        name: r.querySelector('.stage-name').value,
        from: r.querySelector('.stage-from').value,
        to: r.querySelector('.stage-to').value,
        amount: r.querySelector('.stage-amount').value,
        period: r.querySelector('.stage-basis').value,
        // Shown with its tab open: the Detailed block is on, whatever tab
        // the harness happens to be looking at.
        shown: document.getElementById('stagesBlock').style.display !== 'none'
      }));
      ids.forEach(id => {
        if(['savingsMode', 'expenseMode', 'mode', 'stages', 'incomeMode', 'inStages'].includes(id)) return;
        const el = document.getElementById(id);
        out[id] = el ? (el.type === 'checkbox' ? el.checked : el.value) : null;
      });
      return out;
    }, Object.keys(vals));

    // A scenario with no stages has to leave the list empty, not inherit one.
    const wantStages = vals.stages || [];
    if(got.stages.length !== wantStages.length)
      landed.push(`${key}.stages: ${got.stages.length} rows want ${wantStages.length}`);
    wantStages.forEach((st, i) => {
      const row = got.stages[i];
      if(!row) return;
      const num = v => v === '' ? null : parseFloat(String(v).replace(/,/g, ''));
      const bad = [];
      if(row.name !== st.name) bad.push(`name ${row.name}`);
      if(num(row.from) !== st.from) bad.push(`from ${row.from}`);
      if(num(row.to) !== (st.to == null ? null : st.to)) bad.push(`to ${row.to}`);
      if(!close(num(row.amount), st.amount, 1e-9)) bad.push(`amount ${row.amount}`);
      if(row.period !== st.period) bad.push(`basis ${row.period}`);
      if(!row.shown) bad.push('row hidden');
      if(bad.length) landed.push(`${key}.stages[${i}]: ${bad.join(', ')}`);
    });
    const wantMode = vals.expenseMode || DEFAULTS.expenseMode;
    if(got.expenseMode !== wantMode) landed.push(`${key}.expenseMode: ${got.expenseMode} want ${wantMode}`);

    // Money in's stages, the same way, with their growth and their switch.
    const wantIn = vals.inStages || [];
    if(got.inStages.length !== wantIn.length)
      landed.push(`${key}.inStages: ${got.inStages.length} rows want ${wantIn.length}`);
    wantIn.forEach((st, i) => {
      const row = got.inStages[i];
      if(!row) return;
      const num = v => v === '' ? null : parseFloat(String(v).replace(/,/g, ''));
      const bad = [];
      if(row.name !== st.name) bad.push(`name ${row.name}`);
      if(num(row.from) !== st.from) bad.push(`from ${row.from}`);
      // A blank end is written back as the life expectancy it stands for.
      if(num(row.to) !== (st.to == null ? vals.ageDie : st.to)) bad.push(`to ${row.to}`);
      if(!close(num(row.amount), st.amount, 1e-9)) bad.push(`amount ${row.amount}`);
      if(row.period !== st.period) bad.push(`period ${row.period}`);
      if(!close(num(row.growth), st.growth, 1e-9)) bad.push(`growth ${row.growth}`);
      if(row.keeps !== !!st.keeps) bad.push(`keeps ${row.keeps}`);
      if(!row.shown) bad.push('row hidden');
      if(bad.length) landed.push(`${key}.inStages[${i}]: ${bad.join(', ')}`);
    });
    const wantIn2 = vals.incomeMode || DEFAULTS.incomeMode;
    if(got.incomeMode !== wantIn2) landed.push(`${key}.incomeMode: ${got.incomeMode} want ${wantIn2}`);

    Object.entries(vals).forEach(([id, want]) => {
      if(['stages', 'expenseMode', 'inStages', 'incomeMode'].includes(id)) return;
      const live = got[id];
      if(live === null){ landed.push(`${key}.${id}: no such control`); return; }
      const ok = typeof want === 'number'
        ? close(parseFloat(String(live).replace(/,/g, '')), want, 1e-9)
        : (typeof want === 'boolean' ? live === want : String(live) === String(want));
      if(!ok) landed.push(`${key}.${id}: ${live} want ${want}`);
    });

    // The return and the volatility are the preset's, not a second copy of it.
    const plan = await planOf(key);
    const shown = await page.evaluate(() => ({
      ret: parseFloat(document.getElementById('ret').value),
      std: parseFloat(document.getElementById('std').value),
      preset: document.getElementById('assetPreset').value
    }));
    if(!(close(shown.ret, plan.ret, 1e-9) && close(shown.std, plan.std, 1e-9)))
      presetDrift.push(`${key}: ${shown.preset} shows ${shown.ret}/${shown.std}, preset says ${plan.ret}/${plan.std}`);

    if(!(await page.evaluate(k => {
      const on = document.querySelectorAll('.quick-start-btn.active');
      return on.length === 1 && on[0].dataset.preset === k;
    }, key))) unmarked.push(key);
  }
  check('F65b every scenario lands every figure it names, on the control the reader sees',
    landed.length === 0, landed.slice(0, 4).join(' | ') || `${keys.length} scenarios, every field landed`);
  check('F65c the chosen scenario is the only one highlighted',
    unmarked.length === 0, unmarked.join(' | ') || 'exactly one active button each time');
  check('F65d the return and volatility shown are the named preset’s, never a second copy',
    presetDrift.length === 0, presetDrift.join(' | ') || 'every scenario agrees with its asset preset');

  /* A scenario nobody can reach teaches nothing, and a slider parked short of
     the crossing opens Cashflows on a shortfall the reader has to fix first.
     Every button therefore has to clear its own goal at its own slider age —
     which, since the slider is seeded from the crossing, means landing ON it. */
  const unreachable = [], unfunded = [];
  const ages = {};
  for(const key of keys){
    const plan = await planOf(key);
    const ff = await freeAge(plan);
    ages[key] = ff;
    if(ff == null || !isFinite(ff)){ unreachable.push(key); continue; }
    if(ff > plan.ageRetire + 1e-9) unfunded.push(`${key}: free at ${ff.toFixed(1)}, slider on ${plan.ageRetire}`);
    const r = await engine(plan, '({need: F.requiredPot(P, P.ageRetire), pot: F.accumulate(P, F.accMonths(P))})');
    if(r.pot < r.need) unfunded.push(`${key}: pot ${r.pot.toFixed(0)} under need ${r.need.toFixed(0)}`);
  }
  check('F65e every scenario reaches financial freedom',
    unreachable.length === 0,
    unreachable.join(' | ') || keys.map(k => `${SCEN[k].label} at ${ages[k].toFixed(1)}`).join(', '));
  check('F65f and the slider opens on that age, so Cashflows starts on a funded plan',
    unfunded.length === 0, unfunded.slice(0, 3).join(' | ') || 'every scenario funded at its own slider age');

  /* Landing exactly on the crossing has a price, and the page has to be honest
     about it rather than hide it. The crossing is solved on the expected return
     alone, so opening on it is close to a coin flip once volatility is allowed
     for — never the near-certainty a slider parked a decade later would imply.
     Two things are pinned: the odds sit where the rule says they should, and
     the margin is one drag to the right, which is the board's whole lesson. */
  const odds = [];
  for(const key of keys){
    const plan = await planOf(key);
    const r = await engine(plan, 'F.compute(ui)');
    const later = await engine(Object.assign({}, plan, {ageRetire: Math.min(plan.ageDie, plan.ageRetire + 5)}),
      'F.compute(ui)');
    odds.push({key, p: r.successAtPlan, later: later.successAtPlan,
               gap: ages[key] == null ? null : plan.ageRetire - ages[key]});
  }
  check('F65g every scenario opens on the crossing, at the coin-flip odds that implies',
    odds.every(o => o.gap >= 0 && o.gap < 1 && o.p >= 0.35 && o.p <= 0.7),
    odds.map(o => `${o.key} ${(o.p * 100).toFixed(0)}% (+${o.gap.toFixed(1)}y)`).join(', '));
  check('F65g2 and five more years of work is what buys the certainty back',
    odds.every(o => o.later > o.p + 0.1),
    odds.map(o => `${o.key} ${(o.p * 100).toFixed(0)}% → ${(o.later * 100).toFixed(0)}%`).join(', '));

  // Frugal Living is the whole argument for spending less: it does both jobs at
  // once, so it must free a saver earlier than the moderate plan does, in years
  // of work and not merely in age.
  const mod = await planOf('moderate'), fru = await planOf('frugal');
  check('F65h Frugal Living frees a saver in fewer years of work than Moderate FIRE',
    (ages.frugal - fru.ageNow) < (ages.moderate - mod.ageNow) && ages.frugal < ages.moderate,
    `frugal ${(ages.frugal - fru.ageNow).toFixed(1)} years to age ${ages.frugal.toFixed(1)}, ` +
    `moderate ${(ages.moderate - mod.ageNow).toFixed(1)} years to age ${ages.moderate.toFixed(1)}`);

  /* Geoarbitrage is the retirement multiplier and nothing else, so the same
     saver told to keep spending Australian money has to wait years longer.
     Everything else about the two plans is identical by construction. */
  const geo = await planOf('geoarbitrage');
  const geoHome = await freeAge(Object.assign({}, geo, {retireExpense: 100, retireExpensePeriod: 'pct'}));
  check('F65i Geoarbitrage is the retirement multiplier: staying home costs the same saver years',
    geoHome != null && geoHome > ages.geoarbitrage + 3,
    `Bali at 40% frees at ${ages.geoarbitrage.toFixed(1)}, home at 100% ` +
    (geoHome == null ? 'never' : `at ${geoHome.toFixed(1)}`));

  // The late starter's tip points at the pension switch. It has to be worth
  // real years, or the tip is pointing at nothing.
  const late = await planOf('latestart');
  const noPension = await freeAge(Object.assign({}, late, {pensionOn: false}));
  check('F65j the late starter’s pension is worth years, which is what its tip claims',
    noPension != null && noPension > ages.latestart + 3,
    `with the pension ${ages.latestart.toFixed(1)}, without it ` +
    (noPension == null ? 'never' : noPension.toFixed(1)));

  // Each scenario is built on the DEFAULTS, not on what the last one left
  // behind. The late starter is the one that ticks the pension, so following it
  // with a scenario that does not is the test.
  await apply('latestart');
  await apply('moderate');
  const carried = await page.evaluate(() => ({
    pensionOn: document.getElementById('pensionOn').checked,
    ret: document.getElementById('ret').value,
    preset: document.getElementById('assetPreset').value,
    legacyShown: document.getElementById('legacyRow').style.display
  }));
  check('F65k a scenario inherits nothing from the one before it',
    carried.pensionOn === false && carried.preset === 'world' && carried.legacyShown === 'none',
    `pension ${carried.pensionOn}, preset ${carried.preset} at ${carried.ret}%`);

  /* A scenario has to land on its own retirement age whatever the reader was
     looking at before. Frugal Living frees a saver at 34.2, so the slider opens
     on 35 — and it has to get there from Late start, whose span (52 to 92) does
     not reach down to it. A range input clamps against the min and max it is
     carrying when you write to it, so this is the check that says the span is
     opened first. */
  await apply('latestart');
  await apply('frugal');
  const fru65l = await planOf('frugal');
  check('F65l a scenario lands on its own seeded age, not inside the last one\'s span',
    await page.evaluate(want => document.getElementById('ageRetire').value === String(want)
      && document.getElementById('ageNow').value === '28', fru65l.ageRetire),
    await page.evaluate(() => 'slider at ' + document.getElementById('ageRetire').value
      + ' with min ' + document.getElementById('ageRetire').min) + `, want ${fru65l.ageRetire}`);

  /* The two scenarios that carry life stages each claim what their stages do,
     so each stage is taken away in turn and the claim has to show up as a
     difference. Frugal Living's hustle age saves harder, so without it the
     same saver frees up later; its relax age is paid for out of the pot, so
     without it the pot at the same slider age is smaller. */
  const noStage = (plan, name) => Object.assign({}, plan, {stages: plan.stages.filter(s => s.name !== name)});
  const potAt = async plan => (await engine(plan, 'F.requiredPot(P, P.ageRetire)'));
  const fruNoHustle = await freeAge(noStage(fru, 'Hustle age'));
  const fruPot = await potAt(fru), fruPotNoRelax = await potAt(noStage(fru, 'Relax age'));
  check('F65m Frugal Living\'s hustle age frees the saver sooner, and its relax age costs a bigger pot',
    fruNoHustle != null && fruNoHustle > ages.frugal + 0.1 && fruPot > fruPotNoRelax * 1.03,
    `free at ${ages.frugal.toFixed(2)}, without the hustle ${fruNoHustle == null ? 'never' : fruNoHustle.toFixed(2)}; ` +
    `pot ${fruPot.toFixed(0)}, without the relax age ${fruPotNoRelax.toFixed(0)}`);

  /* The young family's kids cut what the couple saves while they are at home
     (net income, so every dollar they cost is a dollar not saved), push the
     freedom age later, and are still at home when the plan frees up, so the
     pot it needs pays for them through to 56. */
  const fam = await planOf('legacy');
  const famNoKids = await freeAge(Object.assign({}, fam, {stages: []}));
  const kidsCut = await engine(fam, `(function(){
    const plain = F.buildParams(Object.assign({}, ui, {stages: []}));
    const t = 7 * 12;            // age 40, both kids at home
    return {cut: (F.savingsAt(plain, t) - F.savingsAt(P, t)) * 12,
            kidsAtRetire: F.retireSpendAt(P, P.ageRetire) * 12, plain: F.retireSpendAt(plain, P.ageRetire) * 12};
  })()`);
  check('F65n Family legacy\'s kids cut saving by exactly what they cost, and push freedom later',
    close(kidsCut.cut, 0.5 * fam.expense, 0.01) && famNoKids != null && famNoKids < ages.legacy - 1,
    `saving down ${kidsCut.cut.toFixed(0)} a year at 40; free at ${ages.legacy.toFixed(1)}, ` +
    `without the kids ${famNoKids == null ? 'never' : famNoKids.toFixed(1)}`);
  check('F65n2 and the plan frees up while they are at home, so the pot pays for them to 56',
    fam.ageRetire < 56 && close(kidsCut.kidsAtRetire, 1.5 * fam.expense, 0.01) &&
    close(kidsCut.plain, 0.95 * fam.expense, 0.01),
    `slider on ${fam.ageRetire}: spending ${kidsCut.kidsAtRetire.toFixed(0)} a year, not the ${kidsCut.plain.toFixed(0)} retirement figure`);

  // A staged scenario followed by a simple one leaves no stage behind.
  await apply('frugal');
  await apply('moderate');
  const left = await page.evaluate(() => ({
    rows: document.querySelectorAll('#stageRows .stage-row').length,
    mode: document.querySelector('#expenseModeGroup .seg-btn.active').dataset.val,
    block: document.getElementById('stagesBlock').style.display,
    live: window.__FF.last.P.stages.length
  }));
  check('F65o a simple scenario after a staged one carries no stage over, shown or run',
    left.rows === 0 && left.mode === 'simple' && left.block === 'none' && left.live === 0,
    `${left.rows} rows, ${left.mode}, ${left.live} stages run`);

  /* The cashflow chart has one stage ribbon. With both sides staged a switch
     beside its title picks which list runs along it; with one side staged,
     that side runs along it and the switch is hidden. */
  const ribbon = () => page.evaluate(() => {
    const c = window.__charts.find(ch => ch.options.scales && ch.options.scales.yBal);
    const o = c && c.options.plugins && c.options.plugins.ffStageSections;
    const g = document.getElementById('stageViewGroup');
    const a = g.querySelector('.seg-btn.active');
    return {labels: o && o.sections ? o.sections.map(s => s.label) : [],
            shown: g.style.display !== 'none', active: a ? a.dataset.val : null,
            out: window.__FF.last.P.stages.map(s => s.name),
            inn: window.__FF.last.P.inStages.map(s => s.name)};
  });
  const pickView = v => page.evaluate(v => {
    document.querySelector('#stageViewGroup .seg-btn[data-val="' + v + '"]').click();
  }, v).then(() => page.waitForTimeout(150));
  const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

  await apply('frugal');
  await pickView('out');
  const bothOut = await ribbon();
  await pickView('in');
  const bothIn = await ribbon();
  check('F65p both sides staged: the switch shows, and picks which stages run along the chart',
    bothOut.shown && bothOut.active === 'out' && same(bothOut.labels, bothOut.out) &&
    bothIn.shown && bothIn.active === 'in' && same(bothIn.labels, bothIn.inn) && bothIn.inn.length > 0,
    `out [${bothOut.labels.join(', ')}], in [${bothIn.labels.join(', ')}]`);

  await apply('legacy');
  const outOnly = await ribbon();
  check('F65q only Money out staged: no switch, and its stages run along the chart',
    !outOnly.shown && outOnly.inn.length === 0 && outOnly.out.length > 0 && same(outOnly.labels, outOnly.out),
    `[${outOnly.labels.join(', ')}]`);

  await apply('frugal');
  await page.evaluate(() => {
    document.querySelector('#expenseModeGroup .seg-btn[data-val="simple"]').click();
    document.getElementById('simBtn').click();
  });
  await page.waitForTimeout(300);
  const inOnly = await ribbon();
  check('F65r only Money in staged: no switch, and its stages run along the chart',
    !inOnly.shown && inOnly.out.length === 0 && inOnly.inn.length > 0 && same(inOnly.labels, inOnly.inn),
    `[${inOnly.labels.join(', ')}]`);
  await pickView('out');
}

console.log('\n── The chance line: how sure the Investment outcome is ──');

/* F70: Investment outcome chance (step 12). At 50% the line is the expected
   return line and nothing on the page moves. Above it, the line at each month
   is the lower of the expected balance and the balance that share of the
   futures reach or beat, and the freedom age is where THAT meets the pot
   needed. Replayed here from the replay's own savings and its own Gaussian
   conditioning (refChanceAt), and then held to what it promises by the
   replay's own simulated futures. */
{
  /* The share of `nPaths` simulated futures, the replay's own, that hold at
     least `need` after month T: what the 90% line promises is at least 90%. */
  const refShareHolding = (p, T, need, nPaths, seed) => {
    let s = seed >>> 0;
    const unif = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return (s + 0.5) / 4294967296; };
    const normal = () => Math.sqrt(-2 * Math.log(unif())) * Math.cos(2 * Math.PI * unif());
    const mu = Math.log(1 + p.rr) / 12, sd = p.sigma * Math.sqrt(1 / 12);
    const sav = [];
    for(let t = 0; t < T; t++) sav.push(refSavings(p, t));
    let hold = 0;
    for(let k = 0; k < nPaths; k++){
      let W = p.A0;
      for(let t = 0; t < T; t++) W = W * Math.exp(mu + sd * normal()) + sav[t];
      if(W >= need - 1e-6) hold++;
    }
    return hold / nPaths;
  };
  const pageRun = ui => page.evaluate(u => {
    const F = window.__FF;
    const full = Object.assign({}, F.UI_DEFAULTS, u), res = F.compute(full);
    const accM = F.accMonths(res.P);
    return {acc: Array.from(res.acc), det: Array.from(res.det), ff: res.ffAge, status: res.diag.status,
            pot: res.potAtRetire, accM, p10: res.mc.bands.p10,
            remedies: (res.diag.remedies || []).map(r => ({key: r.key, text: r.text}))};
  }, ui);

  // F70: at the default, the line is the expected return, month for month.
  {
    const ui = Object.assign({}, base);
    const p = refParams(ui), r = await pageRun(ui);
    let worst = 0;
    r.acc.forEach((v, t) => { worst = Math.max(worst, Math.abs(v - refAccum(p, t)) / Math.max(1, Math.abs(v))); });
    check('F70 at the default 50% the Investment outcome is the expected return line',
      DEFAULTS.chance === 50 && worst < 1e-9, `default ${DEFAULTS.chance}%, worst relative gap ${worst.toExponential(1)}`);
  }

  // F70b-d: at 90% the line, the crossing and the guarantee, replayed.
  for(const [name, extra] of [['savings', {}], ['income', {savingsMode: 'income', savings: 110000}],
                              ['a pension', {pensionOn: true, mode: 'legacy'}]]){
    const ui = Object.assign({}, base, {chance: 90}, extra);
    const p = refParams(ui), n = mo(p.ageNow, p.ageDie);
    const r = await pageRun(ui);
    const ref = {line: []};
    for(let t = 0; t <= n; t++) ref.line.push(refChanceAt(p, t, 90));
    let worst = 0;
    ref.line.forEach((v, t) => { worst = Math.max(worst, Math.abs(v - r.acc[t]) / Math.max(1, Math.abs(v))); });
    check(`F70b ${name}: the 90% line matches the replay, month by month`, worst < 1e-9,
      `worst relative gap ${worst.toExponential(1)} over ${n} months`);
    let refAge = null, tAt = null;
    for(let t = 0; t < n; t++){
      const age = p.ageNow + t / 12;
      if(ref.line[t] >= refRequired(p, age) - 1e-6){ refAge = age; tAt = t; break; }
    }
    check(`F70c ${name}: the freedom age is where the 90% line meets the pot needed`,
      (refAge === null) === (r.ff === null) && (refAge === null || close(r.ff, refAge, 1 / 24)),
      `page ${r.ff === null ? 'never' : r.ff.toFixed(4)} vs replay ${refAge === null ? 'never' : refAge.toFixed(4)}`);
    if(tAt !== null){
      // Simulate the futures to that month and count the ones that have the
      // pot. Step 8 is an approximation, read against 4,000 futures, so the
      // promise is held to within a point and a half of 90%.
      const share = refShareHolding(p, tAt, refRequired(p, refAge), 4000, 777);
      check(`F70d ${name}: at that age about 90% of 4,000 simulated futures really do hold the pot needed`,
        share >= 0.885, `${(share * 100).toFixed(1)}%`);
    }
  }

  // F70e: the line never promises more than the expected return, never more as
  //       the chance rises, and lands on the band's lower edge at 90%.
  {
    const runs = {};
    for(const c of [50, 60, 75, 90, 99]) runs[c] = await pageRun(Object.assign({}, base, {chance: c}));
    let below = true, mono = true, ages = [];
    const cs = [50, 60, 75, 90, 99];
    cs.forEach((c, k) => {
      ages.push(runs[c].ff);
      runs[c].acc.forEach((v, t) => {
        if(v > runs[50].acc[t] + 1e-9) below = false;
        if(k && v > runs[cs[k - 1]].acc[t] + 1e-9) mono = false;
      });
    });
    const later = ages.every((a, k) => !k || a === null || (ages[k - 1] !== null && a >= ages[k - 1] - 1e-9));
    check('F70e a higher chance never draws the line higher, nor the freedom age earlier',
      below && mono && later, `ages ${ages.map(a => a === null ? 'never' : a.toFixed(2)).join(', ')}`);
    const r = runs[90];
    let onEdge = true;
    r.p10.forEach((v, y) => {
      const t = y * 12;
      if(t < r.acc.length && Math.abs(r.acc[t] - Math.min(runs[50].acc[t], v)) > 1e-6 * Math.max(1, v)) onEdge = false;
    });
    check('F70f at 90% the line is the band’s worst-10% edge wherever that is under the expected line', onEdge);
  }

  // F70g: section 2 starts where section 1's line is at the slider age.
  {
    const r = await pageRun(Object.assign({}, base, {chance: 90, ageRetire: 50}));
    check('F70g the balance at the slider age is the 90% line’s, and the drawdown starts from it',
      r.pot === r.acc[r.accM] && r.det[r.accM] === r.acc[r.accM] && r.det.slice(0, r.accM + 1).every((v, t) => v === r.acc[t]),
      `pot ${r.pot.toFixed(0)}`);
  }

  // F70h: zero volatility has nothing to be unsure about.
  {
    const a = await pageRun(Object.assign({}, base, {std: 0, chance: 50}));
    const b = await pageRun(Object.assign({}, base, {std: 0, chance: 95}));
    check('F70h with no volatility the chance changes nothing',
      a.ff === b.ff && a.acc.every((v, t) => v === b.acc[t]), `${a.ff} vs ${b.ff}`);
  }

  // F70i: every remedy quoted at 90% really funds the plan, and a little less does not.
  {
    const ui = Object.assign({}, base, {chance: 90, ageRetire: 44});
    const r = await pageRun(ui);
    const st = async u => (await pageRun(Object.assign({}, ui, u))).status;
    const money = text => Number(/\$([\d,]+)/.exec(text)[1].replace(/,/g, ''));
    const save = r.remedies.find(x => x.key === 'save');
    const ret = r.remedies.find(x => x.key === 'return');
    const later = r.remedies.find(x => x.key === 'later');
    const m = save ? money(save.text) : 0, rr = ret ? Number(/([\d.]+)%/.exec(ret.text)[1]) : 0;
    const ok = r.status === 'late' && !!save && !!ret && !!later &&
      await st({savings: ui.savings + (m + 1) * 12}) === 'ok' &&
      await st({savings: ui.savings + m * 0.97 * 12}) === 'late' &&
      await st({ret: rr}) === 'ok' && await st({ret: rr - 0.2}) === 'late' &&
      await st({ageRetire: Math.ceil(r.ff)}) === 'ok';
    check('F70i the remedies at 90% close the gap they name, and no less does',
      ok, r.remedies.map(x => x.key + ': ' + x.text).join(' | '));
  }

  // F70j: the field reaches the page, and the page says which line it drew.
  {
    const out = await page.evaluate(async () => {
      const $ = id => document.getElementById(id);
      $('chance').value = 90; $('chance').dispatchEvent(new Event('input'));
      $('simBtn').click();
      await new Promise(r => setTimeout(r, 50));
      const c = window.__charts.find(ch => ch.data.datasets.some(d => /^Investment outcome/.test(d.label)));
      const res = {ui: window.__FF.UI.chance, verdict: $('verdict').textContent,
                   label: c && c.data.datasets.find(d => /^Investment outcome/.test(d.label)).label,
                   legend: $('legend1').textContent, assumes: $('assumptions').textContent};
      $('chance').value = 50; $('chance').dispatchEvent(new Event('input'));
      $('simBtn').click();
      await new Promise(r => setTimeout(r, 50));
      res.back = $('verdict').textContent;
      return res;
    });
    check('F70j at 90% the verdict, the chart, its key and What this assumes all name the chance',
      out.ui === 90 && /at least 90% of futures/.test(out.verdict) &&
      /90% chance/.test(out.label) && /at 90% chance/.test(out.legend) && /90% of futures/.test(out.assumes),
      out.verdict.slice(0, 80));
    check('F70k and back at 50% it reads as it always did', /On the expected return alone/.test(out.back), out.back.slice(0, 60));
  }
}

console.log('\n── Coming back tomorrow ──');

/* F57: the mini cache has to bring back what it saved, and the slider is the
   awkward one. A range input clamps whatever you assign it to the min and max
   ATTRIBUTES it currently carries, and those are only rewritten by a render —
   so a handle restored before the ages that widen its range would silently
   land on the old ceiling. The static pair in the markup is therefore the
   widest either age can ever be, and this check is what says so. */
{
  await page.evaluate(() => {
    const $ = id => document.getElementById(id);
    $('ageNow').value = 50; $('ageDie').value = 100;
    $('pensionOn').checked = true; $('pensionIndexed').checked = false;
    $('pensionAmount').value = '600'; $('pensionPeriod').value = 'weekly';
    $('pensionStartAge').value = 70;
    window.__FF.render();
    $('ageRetire').value = 95;
    window.__FF.render();
    return null;
  });
  const before = await page.evaluate(() => {
    const u = window.__FF.UI;
    return {ageNow: u.ageNow, ageDie: u.ageDie, ageRetire: u.ageRetire,
            pensionPeriod: u.pensionPeriod, pensionIndexed: u.pensionIndexed,
            pensionAmount: u.pensionAmount, need: window.__FF.last.needAtRetire};
  });
  // Persist debounces, so give it room to land before the reload throws it away.
  await page.waitForTimeout(700);
  await page.reload({waitUntil: 'load'});
  await page.waitForFunction(() => !!window.__FF, null, {timeout: 10000});
  await page.waitForTimeout(400);
  const after = await page.evaluate(() => {
    const u = window.__FF.UI, el = document.getElementById('ageRetire');
    return {ageNow: u.ageNow, ageDie: u.ageDie, ageRetire: u.ageRetire,
            pensionPeriod: u.pensionPeriod, pensionIndexed: u.pensionIndexed,
            pensionAmount: u.pensionAmount, need: window.__FF.last.needAtRetire,
            min: el.min, max: el.max};
  });
  check('F57 a retirement age past the markup\u2019s own ceiling survives a reload',
    after.ageRetire === before.ageRetire && after.ageRetire === 95 &&
    after.min === '50' && after.max === '100',
    `${before.ageRetire} -> ${after.ageRetire}, slider ${after.min}..${after.max}`);
  check('F57b and so do the ages either side of it',
    after.ageNow === before.ageNow && after.ageDie === before.ageDie,
    `${after.ageNow}..${after.ageDie}`);
  check('F57c the pension comes back with its rate and its indexation intact',
    after.pensionPeriod === 'weekly' && after.pensionIndexed === false &&
    after.pensionAmount === before.pensionAmount,
    `${after.pensionAmount} ${after.pensionPeriod}, indexed ${after.pensionIndexed}`);
  check('F57d so the plan reloads to the same answer, to the cent',
    close(after.need, before.need, 0.01),
    `${before.need.toFixed(2)} -> ${after.need.toFixed(2)}`);
  await page.evaluate(() => { try { localStorage.removeItem('abt:save:financialfreedom:v1'); } catch(e){} });
}

check('F32 no uncaught page errors', pageErrors.length === 0, pageErrors.slice(0, 3).join(' | ') || 'clean');

await browser.close();
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
