/* ──────────────────────────────────────────────────────────────────────────
   Financial Freedom Calculator: what its downloaded report says

   Loaded by ../report/button.js on Download Report, never with the page. It
   reads the answer on screen (script.js, compute()) and draws the two charts
   again with the page's own renderCharts().

   ── Rules for every sentence here ──
   - Third person. A figure in Results is a point, a sum or a difference of
     what the figure or table beside it shows.
   - A plan can be free today or never free, need no pot or no finite one, run
     out, stop today or never stop, so each sentence is written for the cases
     that would make it false.
   - Money is the reader's choice, today's or each year's own, and one report
     keeps to one of them.
   ────────────────────────────────────────────────────────────────────────── */
(function(global){
  'use strict';

  global.ToolReport.define('financialfreedom', {
    name: 'Financial Freedom Calculator',
    advice: 'financial, investment or tax',
    disclaimer: 'The results are an estimate under the assumptions in {sec:Assumptions}. A projection is not a prediction: markets, prices, pay, spending and the rules on pensions and tax can all turn out otherwise.',
    write: write
  });

  const MONTHS = { Jan: 'January', Feb: 'February', Mar: 'March', Apr: 'April', May: 'May', Jun: 'June', Jul: 'July', Aug: 'August', Sep: 'September', Oct: 'October', Nov: 'November', Dec: 'December' };
  const PER = { weekly: 'a week', monthly: 'a month', yearly: 'a year' };

  /* ── The answer, read once ── */
  function facts(input, R){
    const r = input.r, P = r.P, ui = r.ui, F = input.engine;
    const x = { r, P, ui, F, years: r.years, now: P.ageNow, die: P.ageDie, stop: P.ageRetire, mode: P.mode,
      real: ui.showReal, income: ui.savingsMode === 'income', sigma: P.sigma > 0, chance: P.chance > 50 && P.sigma > 0 };
    const sym = global.SharedCurrency.toSymbol(ui.currency);
    x.sym = sym;
    // Money of year y as the page shows it.
    x.at = (v, y) => x.real || !isFinite(v) ? v : v * Math.pow(1 + P.inflation, y);
    x.money = v => (v < 0 && Math.round(Math.abs(v)) > 0 ? '−' : '') + sym + R.group(Math.round(Math.abs(v)));
    // As a sentence says it: "about $34,800", "about $1.06 million".
    x.short = v => {
      const a = Math.abs(v), sign = v < 0 && Math.round(a) > 0 ? '−' : '';
      const big = a >= 999.5e9 ? [1e12, ' trillion'] : a >= 999.5e6 ? [1e9, ' billion'] : a >= 999500 ? [1e6, ' million'] : null;
      if(big){ const q = a / big[0]; return sign + sym + R.group(q, q >= 99.95 ? 0 : q >= 9.995 ? 1 : 2).replace(/\.0+$|(\.\d*?)0+$/, '$1') + big[1]; }
      return sign + sym + R.group(a >= 100 ? R.near(a) : a);
    };
    x.said = v => {
      const s = x.short(v), a = Math.abs(v), num = parseFloat(s.replace(/[^\d.]/g, '')) * (/trillion/.test(s) ? 1e12 : /billion/.test(s) ? 1e9 : /million/.test(s) ? 1e6 : 1);
      return (Math.abs(num - a) >= 1 ? 'about ' : '') + s;
    };
    x.pc = v => String(+(+v).toFixed(2)).replace('-', '−') + '%';
    x.age = a => {
      let w = Math.floor(a + 1e-9), m = Math.round((a - w) * 12);
      if(m >= 12){ w++; m = 0; }
      return w + (m ? ' and ' + m + (m === 1 ? ' month' : ' months') : '');
    };
    x.span = v => { const n = +v.toFixed(1); return (Number.isInteger(n) ? R.count(n) : n.toFixed(1)) + (n === 1 ? ' year' : ' years'); };
    x.inMoney = x.real ? 'in today’s money' : 'in the money of each year';
    x.then = x.real ? 'in today’s money' : 'in the money of that year';

    x.yNow = 0;
    x.off = r.ffAge == null ? null : r.ffAge - P.ageNow;
    x.stopIdx = Math.max(0, Math.round(P.ageRetire - P.ageNow));
    x.dieIdx = Math.max(0, Math.round(P.ageDie - P.ageNow));
    x.total = r.det.length - 1;
    x.accM = F.accMonths(P);
    x.retired = x.accM < x.total;                        // any month without work before the life expectancy
    x.never = r.ffAge == null;
    x.noPot = !isFinite(r.needAtRetire);
    x.free = !x.never && x.off <= 1e-9;
    x.need = r.needAtRetire; x.have = r.potAtRetire;
    x.needShown = x.at(x.need, x.stopIdx); x.haveShown = x.at(x.have, x.stopIdx);
    x.works = !x.noPot && x.have >= x.need - 1e-6;
    x.gapShown = x.at(x.have - x.need, x.stopIdx);
    x.thin = x.works && x.need > 0 && x.have - x.need < 0.005 * x.need;
    x.left = x.at(r.leftAtDeath, x.dieIdx);
    x.legacy = x.at(P.legacy, x.dieIdx);
    // The first month the balance is below zero, at expected returns.
    let out = -1;
    for(let t = 0; t <= x.total; t++) if(r.det[t] < -0.5){ out = t; break; }
    x.outAge = out < 0 ? null : P.ageNow + out / 12;
    if(!x.never){
      x.potF = F.requiredPot(P, r.ffAge);
      x.potFShown = x.at(x.potF, x.off);
      x.when = input.when(r, r.thisYear + x.off).replace(/^\w{3}/, m => MONTHS[m] || m);
      // A later whole year in which the investment is short of the pot again.
      for(let y = Math.ceil(x.off + 1e-9); y < x.dieIdx && y <= x.years; y++){
        if(r.needCurve[y] != null && r.acc[Math.min(y * 12, x.total)] < r.needCurve[y] - 1){ x.again = P.ageNow + y; break; }
      }
    } else if(!x.noPot){
      // The year the investment comes closest to the pot.
      let best = null;
      for(let y = 0; y < x.dieIdx && y <= x.years; y++){
        if(r.needCurve[y] == null) continue;
        const gap = r.needCurve[y] - r.acc[Math.min(y * 12, x.total)];
        if(best === null || gap < best.gap) best = { y, gap };
      }
      x.near = best;
    }
    x.chanceAt = x.retired && !x.noPot && x.need > 0 && x.sigma;
    x.sr = r.successAtPlan;
    x.srText = x.sr > 0.995 ? 'more than 99%' : x.sr < 0.005 ? 'fewer than 1%' : Math.round(100 * x.sr) + '%';
    x.conf = ui.confidence;
    x.confShown = x.at(r.confPot, x.stopIdx);

    // Spending and pay.
    x.living = P.X * 12;
    x.spendStop = F.retireSpendAt(P, P.ageRetire) * 12;
    x.spendNow = F.workSpendAt(P, P.ageNow) * 12;
    x.outNow = F.stageAt(P, P.ageNow);
    const inNow = P.inStages.length ? F.inStageAt(P, P.ageNow) : null;
    x.inNow = !!inNow;
    x.pay = inNow ? ui.inStages[inNow.index] : { amount: ui.savings, period: ui.savingsPeriod, growth: ui.growth };
    // A working month no stage covers falls back on the figure entered apart from them.
    x.inGap = false;
    if(inNow) for(let t = 0; t < F.accMonths(P); t++) if(!F.inStageAt(P, P.ageNow + t / 12)){ x.inGap = true; break; }
    x.stagesOut = P.stages.length;
    x.stagesIn = P.inStages.length;
    x.stageAtStop = !!F.stageAt(P, P.ageRetire);
    const n = (list, i, raw) => String((raw[i] && raw[i].name) || '').trim() || 'Stage ' + (i + 1);
    x.nameOut = s => n(P.stages, s.index, ui.stages);
    x.nameIn = s => n(P.inStages, s.index, ui.inStages);
    x.goal = x.mode === 'rich' ? 'the money lasting for ever' : x.mode === 'legacy' && P.legacy > 0 ? 'leaving ' + x.said(P.legacy) + ' in today’s money at age ' + x.age(x.die) : 'the money lasting to age ' + x.age(x.die);
    x.per = p => PER[p] || 'a year';
    // The ticker and the asset are named only while the return and the volatility are still theirs, not typed over.
    const still = (ret, std) => Math.abs(ui.ret - ret) < 1e-9 && Math.abs(ui.std - std) < 1e-9, t = input.ticker;
    x.tickerInfo = t && still(+t.stats.cagr.toFixed(1), +t.stats.std.toFixed(1)) ? t : null;
    x.preset = !t && ui.assetPreset !== 'custom' && input.preset && still(input.preset.ret, input.preset.std) ? input.preset : null;
    x.richAge = input.richAge;
    return x;
  }

  /* ── 1. Executive Summary ── */
  function summary(d, x, R){
    d.section('Executive Summary');
    const ui = x.ui, P = x.P, pay = x.pay.amount, per = x.per(x.pay.period), v = x.said(Math.abs(pay));
    let money;
    if(x.income) money = pay > 0 ? 'takes home ' + v + ' ' + per : 'has no pay today';
    else money = pay > 0 ? 'saves ' + v + ' ' + per : pay < 0 ? 'draws ' + v + ' ' + per + ' out of savings' : 'saves nothing at present';
    const kind = x.income ? 'income' : 'saving', many = x.stagesIn === 1 ? 'one stage' : R.count(x.stagesIn) + ' stages';
    if(x.stagesIn) money += x.inNow ? ', with ' + kind + ' set out by age in ' + many : ', with ' + (x.stagesIn === 1 ? 'one later stage' : many) + ' of ' + kind + ' set out by age';
    const lives = x.outNow ? (x.spendNow > 0 ? 'spends ' + x.said(x.spendNow) + ' a year' : 'spends nothing at present')
      : x.living > 0 ? 'spends ' + x.said(ui.expense) + ' ' + x.per(ui.expensePeriod) : 'has no living expenses entered';
    const plans = x.stagesOut ? 'Spending is also set by age in ' + (x.stagesOut === 1 ? 'one life stage' : R.count(x.stagesOut) + ' life stages') + ', and at age ' + x.age(x.stop) + ' it is ' + x.said(x.spendStop) + ' a year.'
      : Math.abs(x.spendStop - x.living) >= 1 ? 'Once work stops the plan is to spend ' + x.said(x.spendStop) + ' a year.' : 'The plan is to spend the same once work stops.';
    d.p('A person of ' + x.age(x.now) + ' ' + money + ', ' + lives + ' and has ' + (P.A0 > 0 ? x.said(P.A0) + ' already invested' : 'nothing invested yet') + '.',
      x.living > 0 || x.stagesOut || x.spendStop > 0 ? plans : '',
      P.pensionOn && P.pensionMonthly > 0 && 'A pension of ' + x.said(ui.pensionAmount) + ' ' + x.per(ui.pensionPeriod) + ' starts at age ' + x.age(P.pensionStartAge) + '.',
      'This study asks at what age work becomes optional, with the goal of ' + x.goal + '.');

    // The answer.
    if(x.noPot) d.p('It does not: no pot of any size lasts for ever on these figures. The return after inflation is ' + x.pc(P.rr * 100) + ' a year, so what retirement draws has to come out of the capital itself.');
    else if(x.never) d.p('On these figures it does not at any age before ' + x.age(x.die) + ': the investment never reaches the pot needed to stop.', x.near && 'It comes closest at age ' + x.age(x.now + x.near.y) + ', still short by ' + x.said(x.at(x.near.gap, x.near.y)) + '.');
    else if(x.free) d.p(x.potF <= 0.5 ? 'It is optional already: on these figures nothing has to be drawn from an investment, so no pot is needed.' : 'It is optional already: the ' + x.said(P.A0) + ' invested today is at least the pot of ' + x.said(x.potF) + ' that the goal needs.');
    else d.p('It becomes optional at age ' + x.age(x.r.ffAge) + ', in ' + x.when + ', when the investment reaches the pot needed, ' + (x.potF > 0.5 ? x.said(x.potFShown) + ' ' + x.then : 'which by then is nothing') + '.',
      x.chance && 'The age is a cautious one: the investment does at least that well in ' + x.pc(P.chance) + ' of market paths.',
      x.again && 'It does not stay that way, since at age ' + x.age(x.again) + ' the investment is below the pot needed again.');

    // Free today and tested today: the answer above has said it all.
    if(!(x.free && x.works && x.stop <= x.now + 1e-9)) atStop(d, x, R);

    if(x.chanceAt){
      const meets = x.mode === 'die' ? 'the money lasts' : 'the goal is met';
      d.p((x.chance ? 'Returns in retirement vary too, and from that balance ' : 'These figures assume the same return every year. When returns vary, ') + meets + ' in ' + x.srText + ' of market paths' + (x.chance ? '.' : ' from the same balance.'),
        isFinite(x.confShown) && (x.confShown > x.haveShown ? 'Meeting it in ' + x.pc(x.conf) + ' of them would take a pot of ' + x.said(x.confShown) + ' at age ' + x.age(x.stop) + '.' : 'The balance already covers the pot that ' + x.pc(x.conf) + ' of paths call for, ' + x.said(x.confShown) + '.'));
    }

    d.p('The study holds one average return of ' + x.pc(ui.ret) + ' a year and inflation of ' + x.pc(ui.inflation) + ' for the whole plan, and it takes no tax into account.',
      'Amounts that follow from the plan are ' + x.inMoney + '.', '{sec:Methodology} sets out the method and {sec:Results} the figures year by year.');
  }

  // What stopping at the retirement age of this run does.
  function atStop(d, x, R){
    const age = x.age(x.stop), atD = x.stop >= x.die - 1e-9, today = x.stop <= x.now + 1e-9;
    if(atD && !x.retired && x.mode !== 'rich'){
      d.p('The retirement age tested is ' + age + ', the life expectancy itself, so work goes on to the end of the plan and the balance then stands at ' + x.said(x.left) + '.',
        x.mode === 'legacy' && x.P.legacy > 0 && against(x));
      return;
    }
    const lead = today ? 'Stopping today' : 'Stopping at ' + age;
    if(x.noPot){ d.p(lead + ' leaves ' + x.said(x.haveShown) + ' to live on, and the balance at age ' + x.age(x.die) + ' is ' + x.said(x.left) + '.', remedies(x, R)); return; }
    if(x.need <= 0.5){
      // Free with no pot: the answer above has said so already.
      const spare = x.have > 0.5 ? 'all of the balance held by then, ' + x.said(x.haveShown) + ', is spare.' : '';
      if(x.free && x.potF <= 0.5) d.p(spare && lead + ', ' + spare);
      else d.p(lead + ' needs no pot at all.', spare && R.cap(spare));
      return;
    }
    if(x.works){
      const wait = x.never ? 0 : x.stop - x.r.ffAge;
      d.p(lead + (!x.free && wait >= 1 / 12 - 1e-9 ? ', ' + (wait >= 1 ? x.span(wait) : R.count(Math.round(wait * 12)) + (Math.round(wait * 12) === 1 ? ' month' : ' months')) + ' after that age,' : '') +
        (x.thin ? ' leaves almost no margin: a balance of ' + x.said(x.haveShown) + ' against a pot needed of ' + x.said(x.needShown) + '.'
          : ' means starting with ' + x.said(x.haveShown) + ' where ' + x.said(x.needShown) + ' is needed, a margin of ' + x.said(x.gapShown) + '.'));
      return;
    }
    // With an outcome chance the balance held on stopping is the cautious one, and only what follows is at expected returns.
    const drawn = x.chance ? 'Drawn from that balance at the expected return' : 'At expected returns';
    d.p(lead + ' is too early for this goal: the balance of ' + x.said(x.haveShown) + ' is ' + x.said(-x.gapShown) + ' short of the pot needed.',
      x.outAge != null ? drawn + ', the money runs out at age ' + x.age(x.outAge) + '.'
        : x.mode === 'legacy' && x.left < x.legacy ? drawn + ', the money does not run out, but ' + x.said(x.left) + ' is left at age ' + x.age(x.die) + ' against the ' + x.said(x.legacy) + ' to be left.'
        : x.mode === 'rich' ? 'The money is not gone by age ' + x.age(x.die) + ', but the pot is too small to last for ever.' : '',
      remedies(x, R));
  }

  // What is left at the life expectancy against what is to be left.
  function against(x){
    const l = x.said(x.legacy);
    return x.left > x.legacy * 1.005 ? 'That is above the ' + l + ' to be left.' : x.left >= x.legacy - 1 ? 'That meets the ' + l + ' to be left.' : 'That is short of the ' + l + ' to be left.';
  }

  // The one-thing changes the tool offers, in the third person, as sentences.
  function remedies(x, R){
    const amount = t => Number(t.match(/\d[\d,]*(\.\d+)?/)[0].replace(/,/g, ''));
    const m = (x.r.diag.remedies || []).map(q => {
      const t = q.text;
      if(q.key === 'save') return (x.income ? 'earning ' : 'saving ') + x.said(amount(t)) + ' more a month ' + (/every month you work/.test(t) ? 'in every month of work from today' : 'from today');
      if(q.key === 'spend'){
        // The share is of today's spending, which a life stage may set.
        const share = amount(t), now = x.spendNow / 12 * share / 100;
        return (/every expense/.test(t) ? 'cutting every expense in the plan to ' + share + '% of it' : 'cutting spending to ' + share + '% of today’s level') +
          (now >= 0.5 ? ' (' + x.said(now) + ' a month)' : '');
      }
      if(q.key === 'return'){ const r = t.match(/^(\S+) a year instead of (\S+?),/); return 'raising the return to ' + r[1] + ' a year from ' + r[2] + ', at more risk'; }
      return 'stopping at age ' + x.age(x.r.ffAge) + ' instead of ' + x.age(x.stop);
    });
    if(!m.length) return '';
    if(m.length === 1) return 'The gap would close by ' + m[0] + '.';
    if(m.length === 2) return 'Either of two changes would close the gap: ' + m[0] + ', or ' + m[1] + '.';
    return 'Any one change would close the gap. One is ' + m[0] + ', another ' + m[1] + '. ' + R.cap(m[2]) + ', would also do it' + (m[3] ? ', as would ' + m[3] : '') + '.';
  }

  /* ── 2. Methodology ── */
  function methodology(d, x, R){
    const P = x.P, ui = x.ui;
    d.section('Methodology');
    d.p('The study follows two amounts by age: what the investment grows to if paying in never stops, and the pot needed to stop at that age. Both are worked month by month in today’s money, with spending held at the same real value.');
    d.h('The age work becomes optional');
    d.p('The answer is the first month in which the investment reaches the pot.');
    d.math('freedom');
    d.where([['a', 'an age, tried month by month from today'], ['W_c', x.chance ? 'the investment at that age, reached or beaten in at least c percent of market paths' : 'the investment at that age, never drawn on'],
      ['Pot', 'the pot that funds the rest of the plan from that age'], x.chance && ['c', 'the outcome chance, ' + x.pc(P.chance)]]);
    d.h('Real return');
    d.p('The return is turned into a return after inflation by division, not subtraction, and then into a monthly rate.');
    d.math('real');
    d.where([['r', 'the expected return a year'], ['i', 'inflation a year'], ['r_r', 'the real return a year'], ['r_m', 'the real return a month']]);
    d.h('Money added while working');
    d.p(x.income ? 'Each month adds take-home pay less what that month spends, then the balance earns its return.' : 'Each month the balance earns its return and then takes in the amount saved.',
      x.stagesIn > 0 && 'The amount follows the stage in force at each age, each growing from its own start.');
    d.math(x.income ? 'income' : 'save');
    d.math('accum');
    d.where([['S', 'what a month adds, t months from today'], x.income ? ['I_0', 'take-home pay a month today'] : ['S_0', 'savings a month today'], ['g_m', 'the real monthly growth of that amount'], x.income && ['E', 'what a working month spends'], ['W', 'the balance after t months']]);

    d.h('The pot needed');
    const plain = !x.stagesOut && !P.pensionOn && !(x.stagesIn && P.inStages.some(s => s.keeps));
    d.p('Once work stops, each month’s spending comes out at the start of the month and the rest earns the return. The pot needed is the smallest that never falls below zero and meets the goal.',
      x.mode === 'rich' ? 'For money that lasts for ever, the pot has to be able to go on paying at age ' + x.richAge + ', the age it is tested to.' : '');
    if(plain && x.mode === 'rich'){ d.math('rich'); d.where([['X', 'retirement spending a month'], ['r_m', 'the real return a month']]); }
    else if(plain && P.rm !== 0){
      d.math(x.mode === 'legacy' && P.legacy > 0 ? 'legacy' : 'die');
      d.where([['X', 'retirement spending a month'], ['n', 'months from stopping to the life expectancy'], x.mode === 'legacy' && P.legacy > 0 && ['L', 'the amount to leave behind, in today’s money']]);
    } else d.p('Because the amount drawn changes from age to age, the pot is found month by month: each month sets a smallest starting balance that keeps the money from running out by then, and the pot is the largest of these.');
    d.h('Stopping at one age');
    d.p('For one retirement age, the plan saves until that month and then draws.');
    d.math('draw');
    d.where([['W', 'the balance after t months'], ['Xt', 'that month’s spending'], ['Pt', 'a pension or income still paid, if any'], ['r_m', 'the real return a month']]);

    if(x.sigma){
      d.h('Range of outcomes');
      d.p('Returns differ from month to month around the average, as independent lognormal draws. The spread is worked out directly, not by drawing random paths, and a month’s return counts for more when more money is invested.');
      d.math('spread');
      d.where([['G', 'what one month multiplies the balance by'], ['z', 'a standard normal draw'], ['sigma', 'the volatility a year, ' + x.pc(ui.std)]]);
      if(x.chance){
        d.p('With an outcome chance above 50%, the investment line is the lower of the expected balance and the balance that share of paths reach.');
        d.math('line');
        d.where([['Wq', 'the balance at the percentile 1 less c of the paths'], ['c', 'the outcome chance']]);
      }
      d.p('The chance that the plan works is the share of paths in which the balance held on stopping is enough for the goal.');
      d.math('works');
      d.where([['Phi', 'the standard normal distribution'], ['zs', 'the score at which the pot needed equals that balance']]);
    }
    if(!x.real){
      d.h('Money of each year');
      d.p('Amounts that follow from the plan are turned into the money of each year for display.');
      d.math('nominal');
      d.where([['V', 'an amount in today’s money'], ['i', 'inflation a year'], ['y', 'years from today']]);
    }
  }

  /* ── 3. Assumptions ── */
  function assumptions(d, x, R){
    const P = x.P, ui = x.ui, age = x.age(x.stop);
    d.section('Assumptions');
    d.p('The answer rests on the points below, with the figures of this plan.');
    d.h('Returns and prices');
    d.bullets([
      'Investments return ' + x.pc(ui.ret) + ' a year' + (x.sigma ? '' : ', the same every year') + ', which is ' + x.pc(P.rr * 100) + ' after inflation' + (x.sigma ? ', with a volatility of ' + x.pc(ui.std) + ' (one standard deviation)' : '') + '.' + (x.preset ? ' These are the figures of the ' + x.preset.label + ' preset.' : ''),
      x.tickerInfo && 'The return and volatility were measured from ' + x.tickerInfo.ticker + ' {ref:prices}, ' + x.tickerInfo.stats.from + ' to ' + x.tickerInfo.stats.to + '.' + (x.tickerInfo.source === 'stooq' ? ' That price series leaves dividends out, so the return is understated.' : ' The prices include dividends.'),
      x.chance && 'Until work stops, the investment follows a level that ' + x.pc(P.chance) + ' of market paths reach or beat, never above the expected return. From then on the pot is drawn at the expected return.',
      !x.chance && x.sigma && 'The balance line follows the expected return' + (x.chanceAt ? '. The spread of returns shows in the range around it and in the chance that the plan works.' : ', without the swings a real market would bring.'),
      'Inflation is ' + x.pc(ui.inflation) + ' a year for the whole plan' + (x.spendNow > 0 && P.inflation > 0 && x.stop > x.now ? ', so ' + x.money(x.spendNow) + ' of spending a year today is ' + x.money(x.spendNow * Math.pow(1 + P.inflation, x.stop - x.now)) + ' a year by age ' + age + ' in the money of that year' : '') + '.'
    ]);
    d.h('Money coming in');
    d.bullets([
      x.stagesIn ? (x.income ? 'Pay is what was entered, stage by stage, and what is saved is what spending leaves.' : 'Savings are what was entered, stage by stage.') + ' Once work stops, only stages marked as still paid come in.'
        : x.income ? 'Take-home pay of ' + x.money(ui.savings) + ' ' + x.per(ui.savingsPeriod) + (ui.growth > 0 ? ' rises ' + x.pc(ui.growth) + ' a year' : ui.growth < 0 ? ' falls ' + x.pc(-ui.growth) + ' a year' : ' stays at that figure') + ' until work stops, and what is saved is what spending leaves.'
        : !ui.savings ? 'Nothing is saved at present.' : 'Savings of ' + x.money(ui.savings) + ' ' + x.per(ui.savingsPeriod) + (ui.growth > 0 ? ' rise ' + x.pc(ui.growth) + ' a year' : ui.growth < 0 ? ' fall ' + x.pc(-ui.growth) + ' a year' : ' stay at that figure') + ' until work stops.',
      P.pensionOn && 'A pension of ' + x.money(ui.pensionAmount) + ' ' + x.per(ui.pensionPeriod) + ' is paid from age ' + x.age(P.pensionStartAge) + (P.pensionIndexed ? ' and rises with inflation.' : ' and never rises, so it buys less each year, counted from today.'),
      'No tax is worked out: the return and the ' + (x.income ? 'pay' : 'savings') + ' entered are taken as after tax.'
    ]);
    d.h('Spending and the goal');
    d.bullets([
      x.stagesOut > 0 && 'A life stage replaces spending between its two ages and does not add to it.',
      P.Xr <= 0 ? 'No retirement spending is entered' + (x.stagesOut ? ' outside the stages.' : '.')
        : (x.stagesOut ? 'Outside the stages, retirement spending is ' : 'Retirement spending is ') + x.money(P.Xr * 12) + ' a year in today’s money' + (ui.retireExpensePeriod === 'pct' ? ', ' + x.pc(ui.retireExpense) + ' of living expenses' : '') + ', and stays at that real value.',
      x.mode === 'rich' ? 'The goal is money that lasts for ever. It is tested to age ' + x.richAge + '.' : x.mode === 'legacy' && P.legacy > 0 ? 'The goal is to leave ' + x.money(P.legacy) + ', in today’s money, at age ' + x.age(x.die) + '.' : 'The goal is to draw the pot down by age ' + x.age(x.die) + ', with nothing kept for living longer.',
      'No single large purchase, no home and no fees beyond the return entered are counted.'
    ]);
  }

  /* ── 4. Input Data ── */
  function inputs(d, x, R){
    const P = x.P, ui = x.ui;
    d.section('Input Data');
    d.p('These are the figures the study was run on. Amounts of money are in ' + x.sym + ' and, unless a row says otherwise, in today’s money.');
    d.h('Ages');
    d.pairs([['Age now', x.age(x.now)], ['Retirement age tested', x.age(x.stop)], ['Life expectancy', x.age(x.die)]]);
    d.h('Money in');
    d.pairs([['Entered as', x.income ? 'Take-home pay' : 'Savings'],
      [x.stagesIn ? 'Today' : 'Amount', x.money(x.pay.amount) + ' ' + x.per(x.pay.period)], ['Growth a year', x.pc(x.pay.growth)],
      x.inGap && ['Outside the stages', x.money(ui.savings) + ' ' + x.per(ui.savingsPeriod) + ', growth ' + x.pc(ui.growth) + ' a year']]);
    if(x.stagesIn) d.table('in', { caption: 'Stages of money in', cols: [{ head: 'Stage', left: true }, { head: 'From\nage' }, { head: 'To\nage' }, { head: 'Amount', left: true }, { head: 'Growth\na year' }, { head: 'Paid after\nwork stops' }],
      rows: P.inStages.map(s => { const u = ui.inStages[s.index]; return [x.nameIn(s), x.age(s.from), s.open ? 'for life' : x.age(s.to), x.money(u.amount) + ' ' + x.per(u.period), x.pc(u.growth), u.keeps ? 'Yes' : 'No']; }) });
    d.h('Money out');
    d.pairs([['Living expenses', x.money(ui.expense) + ' ' + x.per(ui.expensePeriod)],
      ['Retirement expenses', ui.retireExpensePeriod === 'pct' ? x.pc(ui.retireExpense) + ' of living expenses' : x.money(ui.retireExpense) + ' ' + x.per(ui.retireExpensePeriod)]]);
    if(x.stagesOut) d.table('out', { caption: 'Stages of spending', cols: [{ head: 'Stage', left: true }, { head: 'From\nage' }, { head: 'To\nage' }, { head: 'Spending', left: true }],
      rows: P.stages.map(s => { const u = ui.stages[s.index]; return [x.nameOut(s), x.age(s.from), x.age(s.to), u.period === 'pct' ? x.pc(u.amount) + ' of living expenses' : x.money(u.amount) + ' ' + x.per(u.period)]; }) });
    if(P.pensionOn){
      d.h('Pension');
      d.pairs([['Amount', x.money(ui.pensionAmount) + ' ' + x.per(ui.pensionPeriod)], ['Starts at age', x.age(P.pensionStartAge)], ['Rises with inflation', P.pensionIndexed ? 'Yes' : 'No']]);
    }
    d.h('Investment and goal');
    d.pairs([['Invested today', x.money(P.A0)], x.tickerInfo && ['Figures measured from', x.tickerInfo.ticker], x.preset && ['Asset', x.preset.label],
      ['Expected return a year', x.pc(ui.ret)], ['Volatility', x.pc(ui.std)], ['Inflation a year', x.pc(ui.inflation)],
      ['Goal', x.mode === 'rich' ? 'Money that lasts for ever' : x.mode === 'legacy' ? 'Leave a legacy' : 'Spend it all'],
      x.mode === 'legacy' && ['Amount to leave behind', x.money(P.legacy)],
      x.sigma && ['Outcome chance', x.pc(P.chance)], x.sigma && ['Confidence level', x.pc(x.conf)],
      ['Results shown in', x.real ? 'today’s money' : 'the money of each year']]);
  }

  /* ── 5. Results ── */
  function results(d, x, R, pics){
    const r = x.r, P = x.P, Y = x.years;
    const age = i => x.age(x.now + i);
    d.section('Results');
    d.p('The key figures come first, then the path to freedom and the cashflows of stopping at age ' + x.age(x.stop) + '. Amounts are ' + x.inMoney + '.');
    const atD = !x.retired && x.mode !== 'rich';
    // Four cards share the width of the text: large money takes the short units so the panel stays inside it.
    const cards = [x.never ? '' : x.short(x.potFShown), x.short(x.haveShown), x.chanceAt ? '' : x.short(x.left)];
    const tight = cards.some(v => v.length > 13);
    const card = v => tight ? x.short(v).replace(' trillion', 'tn').replace(' billion', 'bn').replace(' million', 'm') : x.short(v);
    const gapY = x.never && !x.noPot && x.near;
    d.metrics([
      { label: 'Freedom age', value: x.never ? 'Not reached' : x.age(r.ffAge), sub: x.never ? 'before age ' + x.age(x.die) : x.free ? 'today' : x.when },
      gapY ? { label: 'Closest shortfall', value: card(x.at(x.near.gap, x.near.y)), sub: 'at age ' + age(x.near.y) }
        : x.never ? { label: 'Pot needed', value: x.noPot ? 'No finite pot' : 'Not reached', sub: 'at any age' }
        : { label: 'Pot needed then', value: card(x.potFShown), sub: 'at age ' + x.age(r.ffAge) },
      { label: 'Balance at ' + x.age(x.stop), value: card(x.haveShown), sub: x.noPot ? 'no pot is enough' : 'pot needed ' + x.short(x.needShown) },
      x.chanceAt ? { label: 'Chance it works', value: x.sr > 0.995 ? 'Over 99%' : x.sr < 0.005 ? 'Under 1%' : Math.round(100 * x.sr) + '%', sub: 'stopping at ' + x.age(x.stop) }
        : { label: 'Left at ' + x.age(x.die), value: card(x.left), sub: x.outAge != null ? 'money runs out' : 'at expected returns' }
    ]);

    // Path to freedom.
    const path = pics.path, yEnd = Math.min(Y, Math.round(path.age - x.now));
    const shown = (a, i) => x.at(a[Math.min(i * 12, x.total)], i);
    const acc = i => Math.max(0, shown(r.acc, i)), need = i => x.at(r.needCurve[i], i);
    d.h('Path to Freedom');
    // Nothing held, nothing added and nothing to fund draws no chart.
    let flat = true;
    for(let i = 0; i <= yEnd; i++) if(acc(i) > 0.5 || need(i) > 0.5) flat = false;
    if(flat) d.p('The investment and the pot needed are both zero at every age shown, so there is no path to draw.');
    else {
    d.p((x.noPot ? '{fig:path} shows the investment, never drawn on, at each age' : '{fig:path} sets the investment, never drawn on, beside the pot needed to stop at each age') + (yEnd < Y ? ', as far as age ' + age(yEnd) : '') + '.',
      path.clipped && 'The best market paths run off the top of it.');
    d.fig('path', path.pic, (x.noPot ? 'Investment' : 'Investment and pot needed') + ' by year and age, ' + x.inMoney);
    const out = [];
    if(x.noPot) out.push('No line is drawn for the pot needed, because no finite pot meets the goal.');
    else if(x.never) x.near && out.push('The two lines do not meet. They come closest at age ' + age(x.near.y) + ', where the investment is ' + x.said(x.at(x.near.gap, x.near.y)) + ' short of the pot.');
    else if(x.free) out.push('The investment is at or above the pot needed from today.');
    else {
      out.push('The two lines meet at age ' + x.age(r.ffAge) + ', in ' + x.when + ', at ' + x.said(x.potFShown) + '.');
      const k = Math.round(x.off) - 10, i = k >= 1 ? k : 0;
      const gap = need(i) - acc(i);
      if(gap > 0.5 && x.off > 1) out.push((i ? 'Ten years or so before, at age ' + age(i) + ', the' : 'Today the') + ' investment is ' + x.said(gap) + ' short of the pot.');
    }
    // How the pot moves, up to the last age with something left to fund.
    const last = Math.min(yEnd, x.dieIdx - 1), pot = [];
    for(let i = 0; i <= last; i++) if(r.needCurve[i] != null) pot.push(need(i));
    if(pot.length > 2 && Math.max.apply(null, pot) <= 0.5) out.push('No pot is needed at any age shown.');
    else if(pot.length > 2){
      const s = R.shape(pot, 0.005), a = x.said(pot[0]), b = x.said(pot[pot.length - 1]), to = ' at age ' + age(pot.length - 1);
      if(s.is === 'flat') out.push('The pot needed stays near ' + x.short(pot[0]) + '.');
      else if(s.is === 'up' || s.is === 'down') out.push('The pot needed ' + (s.is === 'up' ? 'rises' : 'falls') + ' from ' + a + ' today to ' + b + to + '.');
      else if(s.is === 'hump' || s.is === 'dip') out.push('The pot needed starts at ' + a + ', ' + (s.is === 'hump' ? 'is highest at ' : 'is lowest at ') + x.said(pot[s.at]) + ' at age ' + age(s.at) + ' and stands at ' + b + to + '.');
      else out.push('The pot needed moves both ways, from ' + a + ' today to ' + b + to + '.');
    }
    if(x.sigma){
      const i = x.never ? yEnd : Math.max(1, Math.min(yEnd, Math.round(x.off)));
      const lo = Math.max(0, x.at(r.mc.bands.p10[i], i)), hi = x.at(r.mc.bands.p90[i], i);
      if(hi - lo > 1) out.push('At age ' + age(i) + (x.never ? '' : x.free ? '' : ', the nearest whole year') + ', one market path in ten leaves the investment below ' + x.said(lo) + ' and one in ten above ' + x.said(hi) + '.');
    }
    d.p(out);
    }

    // Cashflows.
    const cash = pics.cash;
    d.h('Cashflows');
    let empty = true;
    for(let i = 0; i <= Y; i++) if(Math.abs(r.incomeCurve[i]) > 0.5 || Math.abs(r.expenseCurve[i]) > 0.5 || Math.abs(shown(r.det, i)) > 0.5) empty = false;
    d.p('{fig:cash} shows the plan with work ' + (x.retired ? 'stopping at age ' : 'going on to age ') + x.age(x.stop) + ': income and spending a year above, and the balance they leave below.',
      cash.stages && 'The bands across the top mark the ' + (cash.stages === 'in' ? 'income' : 'spending') + ' stages.');
    d.fig('cash', cash.pic, 'Cashflows and balance by year and age, ' + x.inMoney);
    const flow = [];
    const f = r.flowCurve.slice(0, Y), neg = f.findIndex(v => v < -0.5), stopY = x.stopIdx;
    if(empty) flow.push('Income, spending and the balance are zero in every year of the plan.');
    else if(neg < 0) flow.push('Income covers spending in every year of the plan.');
    else if(x.retired && neg < stopY - 0.5) flow.push('Spending first passes income in the year from age ' + age(neg) + ', while still working.');
    else if(neg === 0) flow.push('Spending is above income from the first year.');
    else flow.push('From the year that starts at age ' + age(neg) + ', spending is more than income' + (shown(r.det, neg) > 0.5 ? ' and the balance pays the difference.' : ', with nothing held to pay the difference.'));
    if(neg >= 0){
      // Income back above spending, and staying there.
      let back = -1;
      for(let i = f.length - 1; i > neg && f[i] >= -0.5; i--) back = i;
      if(back > 0) flow.push('From age ' + age(back) + ' income covers spending again.');
    }
    const bal = []; for(let i = 0; i <= Y; i++) bal.push(shown(r.det, i));
    const peak = R.argmax(bal);
    if(bal[peak] > 0.5){
      if(peak === Y) flow.push('The balance is highest at the end, ' + x.said(bal[Y]) + ' at age ' + age(Y) + '.');
      else flow.push('The balance is highest ' + (peak === 0 ? 'today, at ' : 'at age ' + age(peak) + ', at ') + x.said(bal[peak]) + '.');
    }
    if(x.outAge != null) flow.push('The money runs out at age ' + x.age(x.outAge) + ', and by age ' + x.age(x.die) + ' the balance is ' + x.said(x.left) +
      (x.mode === 'legacy' && P.legacy > 0 ? ', so the plan is ' + x.said(x.legacy - x.left) + ' short of the ' + x.said(x.legacy) + ' to be left.' : ', the size of the shortfall.'));
    else if(peak === Y && x.mode === 'legacy' && P.legacy > 0) flow.push(against(x));
    else if(peak !== Y && !empty) flow.push(Math.abs(x.left) < 1 ? 'It is used up at age ' + x.age(x.die) + '.' : 'At age ' + x.age(x.die) + ' ' + x.said(x.left) + ' is left' + (x.mode === 'legacy' && P.legacy > 0 ? ', against the ' + x.said(x.legacy) + ' to be left.' : '.'));
    if(r.dd && x.sigma){
      const i = r.dd.bands.p10.length - 1, k = r.dd.startYear + i, lo = x.at(r.dd.bands.p10[i], k), hi = x.at(r.dd.bands.p90[i], k);
      // A balance below nothing is a sum still owed to the plan's spending.
      if(hi - lo > 1) flow.push('At the end of the figure, one market path in ten finishes below ' + x.said(lo) + ' and one in ten above ' + x.said(hi) +
        (lo < -0.5 ? ', a balance below zero being a shortfall.' : '.'));
    }
    d.p(flow);

    table(d, x, R);
  }

  function table(d, x, R){
    const rows = x.F.tableRows(x.r), Y = rows.length - 1, stopY = x.stopIdx, freeY = x.never ? -1 : Math.floor(x.off + 1e-9);
    const keep = rows.map((q, i) => i).filter(i => i % 5 === 0 || i === Y || i === stopY || i === freeY);
    const big = Math.max.apply(null, rows.map(q => Math.abs(q.balance))) >= 1e9;
    // Under a heading in millions a cell is the number alone, or it reads as that many of the currency.
    const m = v => v == null ? '' : big ? (v < 0 && Math.round(Math.abs(v) / 1e6) > 0 ? '−' : '') + R.group(Math.round(Math.abs(v) / 1e6)) : x.money(v);
    const why = [freeY >= 0 && freeY !== stopY && 'the year of the freedom age', 'the retirement year'].filter(Boolean);
    d.p('{tab:years} gives every fifth year, with ' + R.list(why) + '. The balance is the one at that age, and the other amounts are those of the twelve months after it.');
    d.table('years', { caption: 'Year by year, ' + x.inMoney + (big ? ', in millions of ' + x.sym : ''), cols: [{ head: 'Year', left: true }, { head: 'Age' }, { head: 'Balance' }, { head: 'Income' }, { head: 'Expense' }, { head: 'Saved or\ndrawn' }, { head: 'Growth' }],
      rows: keep.map(i => { const q = rows[i]; return [String(q.year), String(+q.age.toFixed(1)), m(q.balance), i < Y ? m(q.income) : '', i < Y ? m(q.expense) : '', m(q.flow), m(q.growth)]; }),
      note: 'The last row is the balance at the end of the plan, with no year after it.' });
  }

  /* ── The two charts, drawn again for paper ── */
  const css = n => getComputedStyle(document.body).getPropertyValue(n).trim();
  function key(items, canvas, groups){
    const K = canvas.width / canvas.clientWidth || 3, g = document.createElement('canvas').getContext('2d'), font = '500 ' + 11.5 * K + 'px "DM Sans", sans-serif', ink = css('--text'), W = global.SharedLegend.W * K;
    g.font = font;
    const wide = s => g.measureText(s).width, rows = [];
    groups.forEach(name => {
      const head = name ? name + ':' : '', headW = head ? wide(head) + 14 * K : 0;
      global.SharedLegend.layout(items.filter(q => (q.group || '') === name), wide, canvas.width - 24 * K - headW, W, 7 * K, 18 * K)
        .forEach((row, i) => rows.push({ items: row.items, head: i ? '' : head, headW, width: row.width + headW }));
    });
    return { rows, row(c, row, left, y){
      let at = left; c.font = font; c.textBaseline = 'middle'; c.textAlign = 'left'; c.fillStyle = ink;
      if(row.head) c.fillText(row.head, at, y);
      at += row.headW;
      row.items.forEach(it => { global.SharedLegend.paint(c, it.swatch, at, y, K); at += W + 7 * K; c.fillStyle = ink; c.fillText(it.label, at, y); at += c.measureText(it.label).width + 18 * K; });
    } };
  }
  function pictures(input, R){
    return R.stage(700, { ff: 340, dd: 430 }, els => {
      const paper = { ff: els.ff.canvas, dd: els.dd.canvas };
      input.charts(input.r, paper);
      const out = {};
      ['path', 'cash'].forEach(k => {
        const p = paper[k];
        const items = p.items.map(q => ({ label: q.label, group: q.group, swatch: global.SharedLegend.specOf(p.chart.data.datasets[q.mark == null ? q.datasets[0] : q.mark], q.spec) }));
        const groups = items.map(q => q.group || '').filter((g, i, a) => a.indexOf(g) === i);
        out[k] = Object.assign({}, p, { pic: R.picture(p.chart.canvas, key(items, p.chart.canvas, groups)) });
        p.chart.destroy();
      });
      return out;
    });
  }

  function write(d, input, R){
    const x = facts(input, R), t = x.tickerInfo;
    if(t) d.source('prices', (t.source === 'stooq' ? 'Stooq' : 'Yahoo Finance') + ', *Historical data*. ' + (t.source === 'stooq' ? 'Daily' : 'Adjusted daily') + ' closes of ' + t.ticker + '.', t.source === 'stooq' ? 'https://stooq.com/' : 'https://finance.yahoo.com/');
    d.cover({ title: 'Financial Freedom Study', subtitle: 'When work becomes optional for a person of ' + x.age(x.now), of: ['Goal', x.mode === 'rich' ? 'Money that lasts for ever' : x.mode === 'legacy' && x.P.legacy > 0 ? 'A legacy at age ' + x.age(x.die) : 'Money to age ' + x.age(x.die)] });
    summary(d, x, R);
    methodology(d, x, R);
    assumptions(d, x, R);
    inputs(d, x, R);
    results(d, x, R, pictures(input, R));
  }
})(window);
