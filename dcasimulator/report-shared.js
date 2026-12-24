/* What the DCA Scenario Explorer's report and its Portfolio's have in common
   (ToolReport, ../report/). Both compare savings plans priced day by day, so
   both say figures, dates and names the same way, draw the same value and
   price charts, and read a sweep (▶ Optimise) by the same rules.

     const S = DcaReport(input, R, { one: 'plan', many: 'plans' });

   input.runs: [{ name, color(), dates, v, d, final, dep, m }], v and d the
   value and the money put in so far on each day. Each page's own report.js
   makes them from its result and writes what only it knows. */
(function(global){
'use strict';
const DAY = 86400000;
const css = n => getComputedStyle(document.body).getPropertyValue(n).trim();
const at = d => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const lead = s => /^[A-Z]{2}|^Bollinger/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1);

global.DcaReport = function(input, R, W){
  const cur = input.symbol, runs = input.runs, S = { W }, start = 'the first ' + (W.move || 'purchase');
  const top = Math.max(...runs.map(r => Math.max(Math.abs(r.final), r.dep))), dp = top < 1000 ? 2 : 0;

  /* ── Figures ── */
  const F = S.F = {
    // A figure of the results, as the tables print it.
    M(v){ return (v < 0 && +Math.abs(v).toFixed(dp) ? '−' : '') + cur + R.group(Math.abs(v), dp); },
    // An amount as it was entered: cents only where there are any.
    E(v){ return cur + R.group(v, Math.abs(v - Math.round(v)) < 0.005 ? 0 : 2); },
    // A price: enough figures to tell a small one.
    P(v){ return cur + R.group(v, v >= 1000 ? 0 : v >= 1 ? 2 : 4); },
    // A figure as a summary says it: "about $48,900".
    say(v){
      const a = Math.abs(v);
      if(a < 10) return cur + R.group(a, 2).replace(/\.00$/, '');
      if(a >= 999500){ const s = R.money(a, cur); return (Math.abs(a - Math.round(a / 1e5) * 1e5) > 1 ? 'about ' : '') + s; }
      if(a < 999.5) return cur + R.group(a);
      const n = R.near(a);
      return (Math.abs(n - a) >= 0.5 ? 'about ' : '') + cur + R.group(n);
    },
    pc(x, d){ return x == null || !isFinite(x) ? '–' : (x < 0 && +Math.abs(100 * x).toFixed(d == null ? 2 : d) ? '−' : '') + R.group(Math.abs(100 * x), d == null ? 2 : d) + '%'; },
    // A percentage in a sentence: one decimal, none when it is whole.
    p(x){ return F.pc(x, Math.abs(x) >= 10 ? 1 : Math.abs(x) >= 0.0005 || !x ? 1 : 2).replace(/\.0%$/, '%'); },
    ratio(x){ return x == null || !isFinite(x) ? '–' : (x < 0 && +Math.abs(x).toFixed(2) ? '−' : '') + Math.abs(x).toFixed(2); },
    rate(v){ return String(+(+v || 0).toFixed(2)).replace('-', '−') + '%'; },
    many(n, one, many){ return R.count(n) + ' ' + (n === 1 ? one : many || one + 's'); },
    share(x){ return x > 0 && x < 0.01 ? 'under 1%' : x > 0.99 && x < 1 ? 'over 99%' : Math.round(100 * x) + '%'; }
  };
  // A difference between two figures the tables print is the difference of what they print.
  F.diff = (a, b) => +a.toFixed(dp) - +b.toFixed(dp);
  // The same as a summary says it; a gap large enough to be rounded is rounded from the unrounded figures.
  F.sayGap = (a, b) => { const g = Math.abs(a - b), shown = Math.abs(F.diff(a, b)); return F.say(g < 999.5 && shown ? shown : g); };
  // Two figures side by side: more decimals until they no longer read alike.
  F.pair = (a, b, say, more) => { let x = say(a), y = say(b); if(x === y && a !== b){ x = more(a); y = more(b); } return [x, y]; };
  F.pairP = (a, b) => F.pair(a, b, F.p, v => F.pc(v, 2));

  /* ── Dates ── */
  F.date = d => +d.slice(8, 10) + ' ' + MONTHS[+d.slice(5, 7) - 1] + ' ' + d.slice(0, 4);
  F.day = d => +d.slice(8, 10) + ' ' + MONTHS[+d.slice(5, 7) - 1].slice(0, 3) + ' ' + d.slice(0, 4);
  F.month = d => MONTHS[+d.slice(5, 7) - 1] + ' ' + d.slice(0, 4);
  F.dur = (a, b) => {
    const days = (at(b) - at(a)) / DAY + 1, y = days / 365.25, m = days / 30.44;
    if(y >= 1.9){ const n = Math.round(y); return Math.abs(y - n) < 0.06 ? F.many(n, 'year') : 'about ' + (+y.toFixed(1)) + ' years'; }
    if(m >= 1.9){ const n = Math.round(m); return (Math.abs(m - n) < 0.15 ? '' : 'about ') + F.many(n, 'month'); }
    return F.many(Math.round(days), 'day');
  };
  const dates = S.dates = runs[0].dates, n = dates.length;
  S.from = dates[0]; S.to = dates[n - 1]; S.long = F.dur(S.from, S.to);

  /* ── Names ── the reader's own words, in quotes and never longer than a line of a table */
  const clip = (s, k) => s.length > k ? s.slice(0, k - 1).replace(/[\s\-–,(/]+$/, '') + '…' : s;
  S.clip = clip;
  const seen = {};
  runs.forEach((r, i) => {
    let t = String(r.name || '').replace(/[“”"]/g, '’').replace(/\s+/g, ' ').trim() || R.cap(W.one) + ' ' + (i + 1);
    const twice = runs.filter(q => (q.name || '') === (r.name || '')).length > 1;
    r.i = i; r.plain = clip(t, 80) + (twice ? ' (' + W.one + ' ' + (i + 1) + ')' : ''); r.q = '“' + r.plain + '”';
    r.net = r.final - r.dep; r.roi = r.dep > 0 ? r.net / r.dep : 0;
  });
  // A column head broken into lines of about k letters, so a long name is printed whole.
  S.head = (s, k) => s.split(' ').reduce((a, q) => { const l = a[a.length - 1]; if(l && l.length + q.length < k) a[a.length - 1] = l + ' ' + q; else a.push(q); return a; }, []).join('\n');
  S.quote = s => '“' + clip(String(s || '').replace(/[“”"]/g, '’').trim(), 44) + '”';

  /* ── Which came out ahead ── the money it ended with when all put in the same, else the return on what went in */
  const live = S.live = runs.filter(r => r.dep > 0), idle = S.idle = runs.filter(r => !(r.dep > 0));
  const hi = Math.max(0, ...live.map(r => r.dep)), lo = Math.min(hi, ...live.map(r => r.dep));
  S.same = hi - lo <= Math.max(1, hi * 0.005); S.exact = hi - lo < 0.5;
  const mark = r => S.same ? r.final : r.roi, tol = S.same ? 0.5 : 5e-5;
  const order = S.order = live.slice().sort((a, b) => mark(b) - mark(a)), best = S.best = order[0], second = S.second = order[1], last = S.last = order[order.length - 1];
  S.level = order.filter(r => mark(best) - mark(r) < tol); // the winner and all that end level with it
  S.tie = S.level.length > 1; S.allTie = S.level.length === live.length && live.length > 1;
  S.near = !!second && !S.tie && S.same && best.final - second.final < 0.01 * best.final;

  /* ── The way there ── */
  // The last trading day of each month, the days the lead is read on.
  const ends = S.ends = []; dates.forEach((d, i) => { if(i === n - 1 || dates[i + 1].slice(0, 7) !== d.slice(0, 7)) ends.push(i); });
  live.forEach(r => {
    r.first = r.d.findIndex(v => v > 0);
    const under = []; let low = 0, lowAt = -1;
    for(let i = r.first; i < n; i++){ const gap = r.v[i] / r.d[i] - 1; if(gap < -1e-9) under.push(i); if(gap < low){ low = gap; lowAt = i; } }
    r.under = under.length / (n - r.first); r.underDays = under.length; r.lastUnder = under[under.length - 1]; r.low = low; r.lowAt = lowAt;
    r.peakAt = R.argmax(r.v); r.held = n - r.first;
  });
  // Since when the winner has been ahead at every month end, and how it stood before.
  S.lead = (() => {
    if(!second || S.tie || !S.same) return null;
    const from = Math.max(...live.map(r => r.first)), E = ends.filter(i => i >= from), others = live.filter(r => r !== best); if(E.length < 6) return null;
    const ahead = E.map(i => R.argmax(live.map(r => r.v[i]))), won = E.map(i => best.v[i] > Math.max(...others.map(r => r.v[i])));
    let k = E.length - 1; while(k > 0 && won[k - 1]) k--;
    const before = ahead.slice(0, k), who = before.length && before.every(q => q === before[0]) ? live[before[0]] : null;
    return { all: k === 0, since: E[k], late: k >= E.length - 3, before: who && who !== best ? who : null, months: E.length, led: won.filter(Boolean).length };
  })();
  // The first and the last close of a price series, and its extremes, over the days that have one.
  S.span = px => {
    const ok = px.map((p, i) => Number.isFinite(p) && p > 0 ? i : -1).filter(i => i >= 0), v = ok.map(i => px[i]);
    const a = ok[0], b = ok[ok.length - 1], h = ok[R.argmax(v)], l = ok[R.argmin(v)];
    return { a, b, h, l, from: px[a], to: px[b], hi: px[h], lo: px[l], move: px[b] / px[a] - 1 };
  };
  // One row a calendar year: put in, so far, trades, value at its end, and what the market did to it.
  S.years = r => {
    const out = [];
    dates.forEach((d, i) => { const y = d.slice(0, 4); if(!out.length || out[out.length - 1].y !== y) out.push({ y, a: i }); out[out.length - 1].b = i; });
    out.forEach((q, k) => { const b0 = k ? out[k - 1].b : -1, v0 = k ? r.v[b0] : 0, d0 = k ? r.d[b0] : 0; q.v = r.v[q.b]; q.d = r.d[q.b]; q.put = q.d - d0; q.gain = q.v - v0 - q.put; q.roi = q.d > 0 ? q.v / q.d - 1 : null; q.b0 = b0; });
    const F0 = out[0], L0 = out[out.length - 1];
    out.forEach(q => { q.label = q.y; });
    if(dates[0].slice(5) > '01-10') F0.label = F0.y + ', from ' + F.day(dates[0]).replace(/ \d+$/, '');
    if(dates[n - 1].slice(5) < '12-20') L0.label = L0.y + ', to ' + F.day(dates[n - 1]).replace(/ \d+$/, '');
    return out;
  };
  S.gap = (() => { let k = 0; for(let i = 1; i < n; i++) if(at(dates[i]) - at(dates[i - 1]) > at(dates[k + 1] || dates[0]) - at(dates[k])) k = i - 1; return n > 1 && (at(dates[k + 1]) - at(dates[k])) / DAY > 12 ? [dates[k], dates[k + 1]] : null; })();

  /* ── Sentences both reports use ── */
  const P = list => R.list(list);
  // How long each was below the money put in.
  S.underWords = rs => {
    const some = rs.filter(r => r.underDays), none = rs.filter(r => !r.underDays), on = (r, brief) => r.under > 0.9999 ? 'every day' : F.share(r.under) + (brief ? '' : ' of the days'), low = ' worth less than the money put in so far';
    if(!some.length) return rs.length === 1 ? 'It was never worth less at a day’s close than the money put in so far.' : (rs.length === 2 ? 'Neither was' : 'None of them was') + ' ever worth less at a day’s close than the money put in so far.';
    if(rs.length === 1) return 'On ' + on(rs[0]) + ' the ' + (W.thing || 'holding') + ' was' + low + ', by ' + F.p(-rs[0].low) + ' at the worst.';
    const s = some.map(r => r.under), a = Math.min(...s), b = Math.max(...s);
    if(rs.length === 2 && !none.length && F.share(a) === F.share(b)) return 'Both were' + low + ' on ' + on(some[0]) + '.';
    if(rs.length <= 3) return R.list(some.map((r, k) => r.q + (k ? '' : ' was' + low) + ' on ' + on(r, k && some[0].under <= 0.9999))) + (none.length ? ', while ' + R.list(none.map(r => r.q)) + ' never ' + (none.length === 1 ? 'was' : 'were') : '') + '.';
    return (none.length ? R.cap(R.count(some.length)) + ' of them were' : S.idle.length ? 'The other ' + R.count(some.length) + ' were all' : 'All of them were') + ' at times' + low + ', ' + (F.share(a) === F.share(b) ? 'on about ' + F.share(b) : 'on ' + F.share(a) + ' to ' + F.share(b)) + ' of the days.';
  };
  S.lowWords = r => r.lowAt < 0 ? 'Its close was never below the money put in so far.' : r.d[r.lowAt] - r.v[r.lowAt] < (dp ? 0.01 : 1) ? 'It was never ' + cur + (dp ? '0.01' : '1') + ' or more below the money put in so far.' : r.low > -0.001 ? 'It was never more than 0.1% below the money put in so far.' : 'Its deepest shortfall was on ' + F.date(dates[r.lowAt]) + ', ' + F.p(-r.low) + ' (' + F.M(r.d[r.lowAt] - r.v[r.lowAt]) + ') below the money put in so far' +
    (r.lastUnder === n - 1 ? (r.lowAt === n - 1 ? '.' : ', and it was still below it at the end.') : '. It has not been below it since ' + F.date(dates[r.lastUnder]) + '.');
  // The highest a holding stood.
  S.peakWords = r => F.M(r.v[r.peakAt]) === F.M(r.final) ? r.q + ' ended at its highest value, ' + F.M(r.final) + '.' : r.q + ' was worth the most on ' + F.date(dates[r.peakAt]) + ', ' + F.M(r.v[r.peakAt]) + ', and ' + F.M(F.diff(r.v[r.peakAt], r.final)) + ' less at the end.';
  // Return for the swings: the Sharpe ratio. Below zero it ranks nothing, so it is told in words.
  S.sharpeWords = rf => {
    if((at(S.to) - at(S.from)) / DAY < 364) return '';   // too short a stretch for a yearly ratio to say anything
    const ok = live.filter(r => r.m.sharpe != null).sort((a, b) => b.m.sharpe - a.m.sharpe); if(ok.length < 2 || S.tie) return '';
    const a = ok[0], b = ok[1], two = ok.length === 2; if(a.m.sharpe < 0) return rf ? (two ? 'Both Sharpe ratios are negative' : 'Every Sharpe ratio is negative') + ': the average day fell short of ' + rf + '.' : '';
    if(F.ratio(a.m.sharpe) === F.ratio(b.m.sharpe)) return two ? 'For the swings in value on the way, both earned the same: a Sharpe ratio of ' + F.ratio(a.m.sharpe) + '.' : '';
    return a.q + ' gave the ' + (two ? 'better' : 'best') + ' return for the swings in value on the way, with a Sharpe ratio of ' + F.ratio(a.m.sharpe) + ' against ' + F.ratio(b.m.sharpe) + ' for ' + b.q + '.';
  };
  // What the money earned a year, counting the day each top-up went in.
  S.yearWords = () => {
    const ok = live.filter(r => r.m.cagrMwr != null).sort((a, b) => b.m.cagrMwr - a.m.cagrMwr), a = ok[0], b = ok[ok.length - 1], x = a && a.m.cagrMwr, y = b && b.m.cagrMwr, two = ok.length === 2, by = 'Counting the day each top-up went in, the money ', one = v => v < 0 ? 'lost ' + F.p(-v) : 'earned ' + F.p(v);
    if(!ok.length || Math.abs(x) < 5e-5 && Math.abs(y) < 5e-5) return '';
    if(ok.length === 1) return by + (live.length > 1 ? 'in ' + a.q + ' ' : '') + one(x) + ' a year.';
    if(two && Math.abs(x - y) < 0.002 && x * y >= 0){ const [g, h] = [F.p(Math.abs(x)), F.p(Math.abs(y))], did = x < 0 || y < 0 ? 'lost' : 'earned'; return by + did + ' about the same in both' + (g === h ? ', ' + g + ' a year.' : ': ' + g + ' a year in ' + a.q + ' and ' + h + ' in ' + b.q + '.'); }
    const [p, q] = F.pairP(Math.abs(x), Math.abs(y)), same = x * y >= 0, did = x < 0 ? 'lost ' : 'earned ';
    if(p === q && same) return by + did + 'the same in ' + (two ? 'both' : 'all of them') + ', ' + p + ' a year.';
    if(two) return by + 'in ' + a.q + ' ' + did + p + ' a year, and in ' + b.q + (same ? ' ' : ' it lost ') + q + '.';
    return by + (same ? did + 'between ' + (x < 0 ? p + ' and ' + q + ' a year, the least in ' + a.q + ' and the most in ' + b.q : q + ' and ' + p + ' a year, the least in ' + b.q + ' and the most in ' + a.q) : 'earned ' + p + ' a year in ' + a.q + ', the most, and lost ' + q + ' in ' + b.q) + '.';
  };
  S.leadWords = () => { const L = S.lead; if(!L) return ''; return L.all ? best.q + ' was ahead at the end of every month.' : L.before ? L.before.q + ' was ahead at every month end before ' + F.month(dates[L.since]) + ', and ' + best.q + ' at every one from then on.' : 'The lead changed hands on the way, and ' + best.q + ' took it for the last time ' + (L.late ? 'only ' : '') + 'in ' + F.month(dates[L.since]) + '.'; };
  S.moneyOf = input.real ? F.month(S.from) + ' money' : '';

  // The answer: which came out ahead and by how much. did: how the money went in; act: what an idle one never did.
  S.answer = (did, act) => {
    const A = best, C = last, k = live.length; if(!k) return [];
    const end = r => F.say(r.final), putIn = F.say(A.dep), next = S.order[S.level.length];
    if(k === 1) {
      const g = Math.abs(A.net);
      return [(runs.length > 1 ? 'Only ' + A.q + ' ' + act + '. ' : '') + R.cap(putIn) + ' went in, over ' + did + ', and it was worth ' + end(A) + ' at the end.', Math.abs(A.roi) < 0.0005 ? 'So it ended with what was put in, no more and no less.' : 'That is a ' + (A.net > 0 ? 'gain' : 'loss') + ' of ' + F.say(g) + ', or ' + F.p(Math.abs(A.roi)) + ' of the money put in.'];
    } else if(S.allTie) return [(k === 2 ? 'The two' : 'All ' + R.count(k)) + ' ended level.', S.same ? 'Each put in ' + putIn + ' and was worth ' + end(A) + ' at the end, ' + (Math.abs(A.roi) < 0.0005 ? 'with nothing gained or lost.' : 'a ' + (A.net < 0 ? 'loss' : 'gain') + ' of ' + F.p(Math.abs(A.roi)) + '.') : 'Each ' + (A.roi < 0 ? 'lost ' : 'earned ') + F.p(Math.abs(A.roi)) + ' on the money put in.'];
    else if(S.same) {
      const tie = S.tie, gap = A.final - next.final;
      return [(tie ? R.list(S.level.map(r => r.q)) + ' ended level, ahead of ' + (k - S.level.length === 1 ? next.q : 'the others') : A.q + ' came out ahead' + (k > 2 ? ' of the ' + R.count(k) : '')) + '.',
        (S.exact ? 'The same money, ' + putIn + ', was worth ' : R.cap(putIn) + ' put in was worth ') + end(A) + ' at the end, ' + F.sayGap(A.final, next.final) + ' more than in ' + next.q + '.',
        !tie && gap < 0.01 * A.final && 'That is a lead of only ' + F.p(gap / A.final) + '.', live.every(r => r.net < 0) ? (k === 2 ? 'Both' : 'All of them') + ' lost money.' : C.net < 0 && C.q + (C === next ? '' : ' came last, and') + ' ended below the money put in.', C.net >= 0 && C !== next && !tie && C.q + ' came last, ' + F.sayGap(A.final, C.final) + ' behind.'];
    } else {
      const [a, b] = F.pairP(A.roi, next.roi), rich = live.reduce((p, q) => q.final > p.final ? q : p), dep = live.map(r => r.dep), [h, l] = F.pair(Math.max(...dep), Math.min(...dep), F.say, F.M), [d0, d1] = F.pair(live[0].dep, live[1].dep, F.say, F.M), most = ' ended with ' + (k === 2 ? 'more' : 'the most') + ' money, ' + F.say(rich.final) + ', on more put in';
      return ['The ' + W.many + ' did not put in the same money: ' + (k === 2 ? d0 + ' in ' + live[0].q + ' and ' + d1 + ' in ' + live[1].q : (idle.length ? 'among those that put money in, ' : '') + 'the amounts run from ' + l + ' to ' + h) + '. So what counts is the return on what went in.',
        !S.tie && k === 2 && Math.abs(A.roi - next.roi) < 0.01 ? 'The return on the money put in was nearly the same: ' + a + ' in ' + A.q + ' and ' + b + ' in ' + next.q + '.'
          : (S.tie ? R.list(S.level.map(r => r.q)) + ' did best, each with ' : A.q + (A.roi < 0 ? (k === 2 ? ' lost less, with ' : ' lost the least, with ') : ' did best, with ')) + a + ' against ' + b + ' for ' + next.q + '.',
        C !== next && !S.tie && C.q + ' came last with ' + F.p(C.roi) + (rich === C ? ', though it' + most : '') + '.', rich !== A && rich !== C && !S.tie && rich.q + most + '.', rich === C && C === next && rich.q + ' still' + most + '.'];
    }
  };

  // The best year of each, and the years the market took money.
  S.yearGain = (r, t) => {
    const b = t[R.argmax(t.map(q => q.gain))], bad = t.filter(q => q.gain < -0.5);
    if(b.gain <= 0.5) return bad.length === t.length ? 'The market took money from ' + r.q + ' in every year.' : '';
    return r.q + ' gained most in ' + b.y + ' (' + F.M(b.gain) + ')' + (bad.length ? ' and lost money in ' + (bad.length <= 4 ? R.list(bad.map(q => q.y)) : R.count(bad.length) + ' of the ' + R.count(t.length) + ' years') : t.every(q => q.gain > 0.5) ? ', and gained in every year' : '') + '.';
  };
  // One table a calendar year long for each of up to three, else the values side by side.
  // extra: the columns after "Put in so far" ({ head, get(r, q), total(r) }); adj: what else moved the value in a year, not the market.
  S.yearly = (d, extra, less) => {
    const Y = live.map(r => S.years(r)); if(!Y.length || Y[0].length < 2) return;
    d.h('Year by year');
    if(live.length <= 3){
      if(less) live.forEach((r, i) => Y[i].forEach(q => { q.gain -= less(r, q); }));
      d.p(R.list(live.map((_, i) => '{tab:y' + i + '}')) + (live.length === 1 ? ' follows the ' + W.one : ' follow the ' + W.many) + ' one calendar year at a time. The market gain is what the value moved by, less the money put in during the year' + (less ? ', with interest and fees counted apart' : '') + '.');
      live.forEach((r, i) => d.table('y' + i, { caption: 'Year by year: ' + r.plain, cols: [{ head: 'Year', left: true }, { head: 'Put in' }, { head: 'Put in\nso far' }].concat(extra.map(c => ({ head: c.head })), [{ head: 'Market\ngain' }, { head: 'Value at\nthe end' }, { head: 'ROI\nso far' }]),
        rows: Y[i].map(q => [q.label, F.M(q.put), F.M(q.d)].concat(extra.map(c => c.get(r, q)), [F.M(q.gain), F.M(q.v), F.pc(q.roi)])).concat([['Whole period', F.M(r.dep), ''].concat(extra.map(c => c.total(r)), [F.M(r.mktShown != null ? r.mktShown : F.diff(r.final, r.dep)), '', ''])]), total: 1 }));
      const told = live.map((r, i) => S.yearGain(r, Y[i])), rest = told.map((t, i) => t.replace(live[i].q, '').replace(/ \([^)]*\)/, ''));
      if(live.length > 1 && rest.every(t => t && t === rest[0])) d.p((live.length === 2 ? 'Both ' : 'All three ') + W.many + rest[0]); else d.p.apply(d, told);
    } else {
      const some = order.slice(0, 6), t = some.map(r => S.years(r)); d.p('{tab:ym} gives the value of ' + (some.length < live.length ? 'the ' + R.count(some.length) + ' best ' + W.many : 'each ' + W.one) + ' at the end of each calendar year.');
      d.table('ym', { caption: 'Value at the end of each year', cols: [{ head: 'Year', left: true }].concat(some.map(r => ({ head: S.head(r.plain, some.length > 4 ? 19 : 22) }))), rows: t[0].map((q, k) => [q.label].concat(t.map(a => F.M(a[k].v)))), note: some.length < live.length ? 'The other ' + R.count(live.length - some.length) + ' ended lower.' : '' });
    }
  };

  /* ── The signals a plan can wait for, worked out from closes ── */
  S.signals = (d, used) => {
    const has = t => used.includes(t);
    if(has('tech-ma-cross')){ d.p('A crossover signal comes on the day the fast moving average closes above the slow one after being at or below it. A simple average (SMA) weighs its days alike, and an exponential one (EMA) weighs the latest most.'); d.math('ma'); d.where([['Ct', 'close on day t'], ['n', 'length of the average in days']]); }
    if(has('tech-rsi')){ d.p('The relative strength index (RSI) sets the average gain of recent days against the average loss, on a scale from 0 to 100. The signal is an RSI below the chosen level.'); d.math('rsi'); d.where([['Gn', 'smoothed average daily gain and average daily loss over n days'], ['n', 'length of the RSI in days']]); }
    if(has('tech-bollinger')){ d.p('The lower Bollinger band runs a number of standard deviations below a moving average. The signal is ' + (has('bb-reclaim') && has('bb-touch') ? 'a close below it, or a close back above it, as {sec:Input Data} says for each' : has('bb-reclaim') ? 'a close back above it' : 'a close below it') + '.'); d.math('band'); d.where([['k', 'number of standard deviations'], ['st', 'standard deviation of the closes the average is taken over']]); }
    if(has('tech-macd-cross') || has('tech-macd-hist')){
      d.p('The MACD is a fast exponential average of the price less a slow one, and its signal line is an exponential average of the MACD itself.', has('tech-macd-cross') && 'A crossing counts on the day the MACD closes above its signal line after being at or below it.', has('tech-macd-hist') && 'A histogram signal comes on the day the gap between the two rises above the chosen level after being at or below it.');
      d.math('macd'); d.math('ema'); if(has('tech-macd-hist')) d.math('hist'); d.where([['Ct', 'close on day t (the MACD itself for the signal line)'], ['n', 'length of each average in days'], has('tech-macd-hist') && ['ht', 'histogram on day t']]); }
    if(has('tech-adx')){ d.p('The average directional index (ADX) measures how strong a trend is, up or down, on a scale from 0 to 100. It is worked out from closes alone. The signal is an ADX above the chosen level.'); d.math('adx'); d.where([['Dpm', 'smoothed upward and downward daily moves'], ['n', 'length of the ADX in days']]); }
  };
  // The numbers behind a signal, for the inputs.
  S.signalRows = (type, t) => ({ 'tech-ma-cross': () => [['Fast average', t.fastMaLen + ' days, ' + t.fastMaType.toUpperCase()], ['Slow average', t.slowMaLen + ' days, ' + t.slowMaType.toUpperCase()]], 'tech-rsi': () => [['RSI', t.rsiPeriod + ' days, bought below ' + t.rsiOversold]],
    'tech-bollinger': () => [['Bollinger band', t.bbPeriod + ' days, ' + t.bbStd + ' standard deviations'], ['Signal', t.bbTrigger === 'reclaim' ? 'Close back above the lower band' : 'Close below the lower band']], 'tech-macd-cross': () => [['MACD', 'Fast ' + t.macdFast + ', slow ' + t.macdSlow + ', signal ' + t.macdSignal + ' days']],
    'tech-macd-hist': () => [['MACD', 'Fast ' + t.macdFast + ', slow ' + t.macdSlow + ', signal ' + t.macdSignal + ' days'], ['Histogram level', String(t.macdHistThreshold || 0).replace('-', '−')]], 'tech-adx': () => [['ADX', t.adxPeriod + ' days, bought above ' + t.adxThreshold]] }[type] || (() => []))();

  /* ── Charts ── */
  S.legend = (items, canvas) => {
    const K = canvas.width / canvas.clientWidth || 3, g = document.createElement('canvas').getContext('2d'), font = '500 ' + 12 * K + 'px "DM Sans", sans-serif', ink = css('--text'), w = SharedLegend.W * K;
    g.font = font;
    return { rows: SharedLegend.layout(items, s => g.measureText(s).width, canvas.width - 24 * K, w, 7 * K, 20 * K),
      row(c, row, left, y){ let x = left; c.font = font; c.textBaseline = 'middle'; c.textAlign = 'left';
        row.items.forEach(it => { SharedLegend.paint(c, it.swatch, x, y, K); x += w + 7 * K; c.fillStyle = ink; c.fillText(it.label, x, y); x += c.measureText(it.label).width + 20 * K; }); } };
  };
  S.draw = (el, datasets, x, y, more) => {
    const grid = css('--chart-grid'), ink = css('--chart-text'), font = { size: 12, family: '"DM Sans", sans-serif' };
    const c = new Chart(el.canvas, { type: 'line', data: x.labels ? { labels: x.labels, datasets } : { datasets }, options: { responsive: true, maintainAspectRatio: false, animation: false, events: [], layout: { padding: { top: 6, right: 14 } }, plugins: { legend: { display: false }, tooltip: { enabled: false } },
      scales: { x: Object.assign(x.labels ? { type: 'category' } : { type: 'linear', bounds: 'data', min: x.min, max: x.max }, x.at ? { afterBuildTicks: ax => { ax.ticks = x.at.map(q => ({ value: q.i })); } } : {}, { title: { display: !!x.title, text: x.title || '', color: ink, font },
          ticks: Object.assign({ color: ink, font, maxRotation: 0 }, x.at ? { autoSkip: false, callback: v => (x.at.find(q => q.i === v) || {}).t || '' } : { maxTicksLimit: 12 }, !x.at && x.tick ? { callback: x.tick } : {}), grid: { color: grid } }),
        y: Object.assign({ title: { display: true, text: y.title, color: ink, font }, ticks: { color: ink, font, callback: y.tick }, grid: { color: grid } }, y.more || {}) } } });
    const pic = R.picture(el.canvas, S.legend(datasets.filter(q => q.label).map(q => ({ label: q.label, swatch: q.spec || SharedLegend.specOf(q) })), el.canvas));
    c.destroy();
    return pic;
  };
  S.tick = v => { const a = Math.abs(v), s = a >= 1e9 ? [1e9, 'b'] : a >= 1e6 ? [1e6, 'm'] : a >= 1e4 ? [1e3, 'k'] : [1, '']; return (v < 0 ? '−' : '') + cur + String(+(a / s[0]).toFixed(s[1] ? 2 : a < 10 && a % 1 ? 2 : 0)).replace(/\B(?=(\d{3})+(?!\d))/g, s[1] ? '' : ',') + s[1]; };
  // Dates along the foot: years, quarters or months, whichever fit.
  S.timeAxis = () => {
    const firsts = k => dates.map((d, i) => i && d.slice(0, k) !== dates[i - 1].slice(0, k) ? i : -1).filter(i => i > 0), y = firsts(4), short = i => MONTHS[+dates[i].slice(5, 7) - 1].slice(0, 3) + ' ' + dates[i].slice(0, 4);
    const thin = (a, k) => { const step = Math.max(1, Math.ceil(a.length / k)); return a.filter((_, i) => i % step === 0); };
    const at = y.length >= 3 ? thin(y, 12).map(i => ({ i, t: dates[i].slice(0, 4) })) : firsts(7).length >= 3 ? thin(firsts(7), 8).map(i => ({ i, t: short(i) })) : thin(dates.map((_, i) => i), 6).map(i => ({ i, t: F.day(dates[i]) }));
    return { labels: dates, title: '', at };
  };
  S.inMoney = input.real ? ', ' + F.month(S.from) + ' money' : '';
  S.valueFigure = () => R.stage(700, { v: 340 }, els => {
    const w = runs.length > 4 ? 1.5 : 2, ds = runs.map(r => ({ label: clip(r.plain, 40), data: r.v, borderColor: r.color(), backgroundColor: r.color(), borderWidth: w, pointRadius: 0, tension: 0 }));
    const one = runs.every(r => r.d.every((q, i) => Math.abs(q - runs[0].d[i]) < 0.5)), grey = css('--muted');
    (one ? [runs[0]] : runs).forEach((r, k) => ds.push({ label: k ? '' : one ? 'Money put in' : 'Money put in (dashed, same colour)', data: r.d, borderColor: one ? grey : r.color(), borderWidth: 1.4, borderDash: [5, 4], pointRadius: 0, tension: 0, stepped: false, spec: one ? undefined : { type: 'line', color: grey, dash: [5, 4], width: 1.6 } }));
    ds.forEach(q => { if(!q.spec) delete q.spec; });
    return S.draw(els.v, ds, S.timeAxis(), { title: 'Value (' + (cur.trim() || input.base) + S.inMoney + ')', tick: S.tick });
  });
  // Prices: the real one when there is one asset, set to 100 on the first day when there are several.
  S.priceFigure = assets => R.stage(700, { p: 300 }, els => {
    const many = assets.length > 1;
    const ds = assets.map(a => { const s = S.span(a.px); return { label: clip(a.label, 40), data: a.px.map(p => Number.isFinite(p) && p > 0 ? (many ? 100 * p / s.from : p) : null), borderColor: a.color(), backgroundColor: a.color(), borderWidth: assets.length > 4 ? 1.4 : 1.8, pointRadius: 0, tension: 0, spanGaps: true }; });
    return S.draw(els.p, ds, S.timeAxis(), { title: many ? 'Price (first day = 100' + S.inMoney + ')' : 'Price (' + (cur.trim() || input.base) + S.inMoney + ')', tick: many ? v => String(+v.toFixed(2)) : S.tick });
  });
  S.priceWords = assets => {
    const still = a => { const s = S.span(a.px); return s.hi - s.lo < 1e-9 * s.hi; };
    const say = a => { const s = S.span(a.px), flat = Math.abs(s.move) < 5e-4; return { s, t: (flat ? 'ended where it began, at ' + F.P(s.to) : 'went from ' + F.P(s.from) + ' to ' + F.P(s.to) + ', ' + (s.move > 0 ? 'up ' : 'down ') + F.p(Math.abs(s.move))) }; };
    const ext = s => 'Its highest close was ' + F.P(s.hi) + ' on ' + F.date(dates[s.h]) + ' and its lowest ' + F.P(s.lo) + ' on ' + F.date(dates[s.l]) + '.';
    if(assets.length === 1 && still(assets[0])) return [R.cap(assets[0].say) + ' closed at ' + F.P(S.span(assets[0].px).to) + ' on every day.'];
    if(assets.length === 1){ const q = say(assets[0]); return ['Over the period ' + assets[0].say + ' ' + q.t + '. ' + ext(q.s)]; }
    return assets.map(a => { const q = say(a); if(still(a)) return R.cap(a.say) + ' closed at ' + F.P(q.s.to) + ' on every day.'; return R.cap(a.say) + ' ' + q.t + '. ' + ext(q.s); });
  };

  /* ── The method both share ── */
  S.simulated = (d, sims) => {
    d.h('Simulated prices');
    d.p(sims.length === 1 ? 'The price of ' + sims[0].say + ' is not a market price. It is one random path, drawn weekday by weekday from the yearly return and the swings in {sec:Input Data}.' : 'The prices of ' + P(sims.map(a => a.say)) + ' are not market prices. Each is one random path, drawn weekday by weekday from the yearly return and the swings in {sec:Input Data}.');
    d.math('gbm'); d.where([['Pt', 'price on weekday t, starting at ' + cur + '100'], ['dt', 'one weekday in years, 1/252'], ['mu', 'return a year'], ['sigma', 'standard deviation a year'], ['zt', 'a random draw, close to a standard normal']]);
  };
  S.rates = (d, flow) => {
    d.h('Yearly rates');
    d.p('A gain says nothing about how long it took, so two yearly rates go beside it. Both start on the first day money is at work, and neither is given for less than 30 days.', 'The first is time-weighted. It chains the daily returns with each day’s top-up taken out, so it is the growth of ' + flow + ', whatever was put in when.');
    d.math('ret'); d.math('twr'); d.where([['Vt', 'value at the close of day t'], ['Ft', 'money put in on day t'], ['N', 'trading days from ' + start + ' to the last day'], ['Y', 'years from ' + start + ' to the last day']]);
    d.p('The second is money-weighted: the single yearly rate at which the top-ups, each on its own day, grow into the final value. It is the return of the saver’s own money, and a top-up made late has less time to weigh on it.');
    d.math('mwr'); d.where([['ai', 'money in top-up i'], ['ti', 'years from ' + start + ' to top-up i'], ['T', 'years from ' + start + ' to the end'], ['x', 'CAGR (MWR)']]);
  };
  S.risk = (d, whose) => {
    d.h('Return for the risk');
    d.p('The Sharpe ratio sets the average daily return above the risk-free rate against how much the daily returns vary, and scales it to a year. The Sortino ratio counts only the days that fell short of the risk-free rate as risk. Higher is better for both.');
    d.math('sharpe'); d.math('sortino'); d.where([['rt', 'return of day t, top-ups taken out'], ['rf', 'risk-free rate for one day, from ' + whose]]);
  };
  S.realMethod = d => {
    if(!input.real) return;
    d.h('Money of the first month');
    d.p('Every figure is in ' + S.moneyOf + '. What is held is scaled by consumer prices on each day, and what is put in is scaled by those of the day it went in and never revalued after that. The risk-free rate loses the same inflation.');
    d.math('real'); d.where([['It', 'consumer price index on day t, and on the first day where t is 0'], ['Xt', 'an amount in the money of day t']]);
  };

  /* ── Assumptions both share ── */
  // The prices of the tickers in use: tk = [{ ticker, quote, stooq, converted, from, guessed }].
  S.priceNotes = tk => {
    const adj = tk.filter(a => !a.stooq), st = tk.filter(a => a.stooq), conv = tk.filter(a => a.converted), names = a => P(a.map(q => q.ticker));
    const by = {}; conv.forEach(a => { (by[a.from] = by[a.from] || []).push(a); });
    const notes = conv.map(a => input.fx(a.quote)).concat(conv.length ? [input.fx(input.base)] : []);
    return [adj.length && 'The prices of ' + names(adj) + ' are Yahoo Finance’s adjusted closes {ref:yahoo}, so dividends and splits are in the price, as if every dividend were reinvested.',
      st.length && 'The prices of ' + names(st) + ' come from Stooq {ref:stooq} and are not adjusted, so ' + (st.length === 1 ? 'its' : 'their') + ' dividends are missing from the result.',
      conv.length && 'Prices are converted to ' + input.base + ' at each day’s central bank reference rate {ref:fx} (' + Object.keys(by).map(q => names(by[q]) + ' from ' + q).join('; ') + '), so the result carries the moves of the currency too.',
      notes.includes('bundled') && 'Daily exchange rates could not be loaded, so monthly rates stand in for them.', !notes.includes('bundled') && notes.includes('stale') && 'The exchange rates are the last ones that could be loaded, not today’s.'];
  };
  // The datasets the notes above and below cite.
  S.sources = d => {
    const days = F.date(S.from) + ' to ' + F.date(S.to) + '.';
    d.source('yahoo', 'Yahoo Finance, *Historical data*. Adjusted daily closes, ' + days, 'https://finance.yahoo.com/');
    d.source('stooq', 'Stooq, *Historical data*. Daily closes, ' + days, 'https://stooq.com/');
    d.source('fx', 'Frankfurter, reference exchange rates of the European Central Bank and other central banks.', 'https://frankfurter.dev/');
    d.source('cpi', 'International Monetary Fund, *Consumer Price Index (CPI)*, dataset IMF.STA:CPI.', 'https://data.imf.org/en/datasets/IMF.STA:CPI');
    d.source('hicp', 'Eurostat, *Harmonised index of consumer prices*, monthly data, dataset prc_hicp_minr.', 'https://ec.europa.eu/eurostat/databrowser/view/prc_hicp_minr/default/table');
  };
  S.dayNotes = (assets, asked) => {
    const late = (at(S.from) - at(asked[0])) / DAY > 7, early = (at(asked[1]) - at(S.to)) / DAY > 7;
    return [assets > 1 ? 'Only days on which all the assets have a price are used: ' + R.group(n) + ' trading days, from ' + F.date(S.from) + ' to ' + F.date(S.to) + '.' : 'The study covers ' + R.group(n) + ' trading days, from ' + F.date(S.from) + ' to ' + F.date(S.to) + '.',
      (late || early) && 'The dates asked for were ' + F.date(asked[0]) + ' to ' + F.date(asked[1]) + ', but the prices ' + (late && early ? 'cover less at both ends' : late ? 'begin later' : 'end sooner') + '.',
      S.gap && 'There are no prices between ' + F.date(S.gap[0]) + ' and ' + F.date(S.gap[1]) + ', so nothing is bought or valued in between.'];
  };
  S.realNotes = () => {
    const q = input.real; if(!q) return [];
    const who = q.src === 'Eurostat' ? 'Eurostat’s harmonised index' : q.src === 'bundled' ? 'a stored copy of the official index' : 'the index published by the IMF', past = q.last && S.to.slice(0, 7) > q.last;
    return ['Amounts are in ' + S.moneyOf + ', using consumer prices in ' + q.area + ' {ref:' + (/euro area/.test(q.area) ? 'hicp' : 'cpi') + '} (' + who + (q.last ? ', to ' + F.month(q.last + '-01') : '') + '), which ' + (Math.abs(q.rise) < 5e-4 ? 'did not change' : (q.rise > 0 ? 'rose ' : 'fell ') + F.p(Math.abs(q.rise))) + ' over the period.' + (past ? ' After its last month the index is carried on at the pace of the 12 months before.' : '')];
  };
  // The last paragraph of a summary: what the result rests on.
  S.trust = (tk, sims, more) => [!sims.length ? 'These are past prices, from one stretch of ' + S.long + ', and another stretch ' + (live.length < 2 ? 'would give another result.' : S.allTie ? 'may not end level.' : 'can turn the answer round.') : !tk.length ? 'The prices are simulated: ' + (sims.length === 1 ? 'one random path' : 'one random path for each asset') + ' with the yearly return and swings in {sec:Input Data}. Another path ' + (live.length > 1 ? (S.allTie ? 'may not end level' : 'can turn the answer round') + ', so this shows how such ' + (W.many === 'portfolios' ? 'portfolios' : 'plans') : 'would give another result, so this shows how such a plan') + ' can go, not what to expect.' : 'The prices of ' + P(sims.map(a => a.say)) + ' are simulated, one random path' + (sims.length > 1 ? ' each' : '') + ', while those of ' + P(tk.map(a => a.ticker)) + ' are real and past. So this shows how such ' + (live.length < 2 ? 'a ' + W.one : W.many) + ' can go, not what to expect.'].concat(more || []);
  S.disclaimer = (tk, sims) => [tk.length && 'Past performance is not a reliable indicator of future performance. Prices come from Yahoo Finance, or Stooq as a fallback, and may be delayed, incomplete or wrong.', sims.length && 'A simulated asset is one random path, not a forecast.'].filter(Boolean).join(' ');

  S.noun = W.one;
  /* A table of words. pdf.js gives every column but the first the whole width of what it holds, so one long
     entry pushes the names off the page: where a table would not fit, each column's width is set here and its words wrap. */
  S.table = (d, key, t) => {
    const size = 8.2, n = t.cols.length, room = 479 - 10 * (n - 1), wide = q => { let w = 0; for(const c of q) w += /[.,:;|'’!il ()\u00a0]/.test(c) ? 0.29 : /[A-Z%MWmw]/.test(c) ? 0.72 : /\d/.test(c) ? 0.64 : 0.57; return w * size; };
    const cells = t.cols.map((c, j) => c.head.split('\n').concat(t.rows.map(r => String(r[j])))), need = cells.map(q => Math.ceil(Math.max(...q.map(wide))) + 2), sum = a => a.reduce((x, y) => x + y, 0);
    if(Math.max(need[0], n > 4 ? 150 : 170) + sum(need.slice(1).map(v => n > 4 ? v : Math.max(v, 66))) > room){
      const min = cells.map((q, j) => t.cols[j].left ? Math.min(need[j], Math.ceil(Math.max(...q.join(' ').split(' ').map(wide))) + 2) : need[j]), want = need.map((v, j) => v - min[j]), f = Math.min(1, Math.max(0, room - sum(min)) / (sum(want) || 1));
      t = Object.assign({}, t, { cols: t.cols.map((c, j) => Object.assign({}, c, { w: Math.floor(min[j] + want[j] * f) })) });
    }
    return d.table(key, t);
  };
  if(input.sweep) S.sweep = sweep(S, input, R);
  return S;
};

// What a rule that reads an indicator waits for, in words.
global.DcaReport.signalWords = (type, t) => { const ma = (ty, n) => n + '-day ' + (ty === 'ema' ? 'EMA' : 'SMA'); return { 'tech-ma-cross': () => 'once its ' + ma(t.fastMaType, t.fastMaLen) + ' crosses above its ' + ma(t.slowMaType, t.slowMaLen), 'tech-rsi': () => 'once its ' + t.rsiPeriod + '-day RSI is below ' + t.rsiOversold,
    'tech-bollinger': () => t.bbTrigger === 'reclaim' ? 'once it closes back above its lower Bollinger band' : 'once it closes below its lower Bollinger band', 'tech-macd-cross': () => 'once its MACD crosses above its signal line',
    'tech-macd-hist': () => 'once its MACD histogram rises above ' + String(t.macdHistThreshold || 0).replace('-', '−'), 'tech-adx': () => 'once its ' + t.adxPeriod + '-day ADX is above ' + t.adxThreshold }[type](); };

/* ── A sweep: one plan run at many settings ── */
const GOAL = { roi: 'return on the money put in', final: 'final value', net: 'gain', sharpe: 'Sharpe ratio', sortino: 'Sortino ratio', twr: 'time-weighted yearly growth', mwr: 'yearly return on the money put in' };
const SHORT = { roi: 'ROI', final: 'Final value', net: 'Gain', sharpe: 'Sharpe ratio', sortino: 'Sortino ratio', twr: 'CAGR (TWR)', mwr: 'CAGR (MWR)' };
function sweep(S, input, R){
  const w = input.sweep, F = S.F, kind = w.kind, k = w.metric, ok = w.v.map((v, i) => v == null || !isFinite(v) ? -1 : i).filter(i => i >= 0), n0 = w.values[0].length, two = w.specs.length === 2;
  const set = w.specs.map(sp => Object.assign({ the: 'the ' + lead(sp.label), at: v => R.an(lead(sp.label)).replace(/^a (?=[aeiou])/, 'an ') + ' of ' + sp.fmt(v), short: sp.label }, (input.phrase && input.phrase(sp)) || {}));
  const z = { w, set, two, ok, n0, k, kind, goal: GOAL[k], short: SHORT[k] };
  z.val = v => v == null ? '–' : kind === 'money' ? F.M(v) : kind === 'pct' ? F.pc(v) : F.ratio(v);
  const one = () => z.word.slice(0, -1);
  z.say = v => kind === 'money' ? (v < -0.005 ? '−' : '') + F.say(v) : kind === 'pct' ? F.p(v) : F.ratio(v);
  z.at = vals => R.list(w.specs.map((_, i) => set[i].at(vals[i])));
  z.best = w.v[w.bestAt]; z.worst = w.v[w.worstAt]; z.now = w.baseV;
  const tol = Math.max(1e-12, 1e-9 * Math.max(...ok.map(i => Math.abs(w.v[i]))));
  z.flat = Math.abs(z.best - z.worst) <= tol; z.ties = ok.filter(i => Math.abs(w.v[i] - z.best) <= tol).length;
  const is = vals => w.specs.every((_, i) => String(vals[i]) === String(w.baseVals[i]));
  z.isBase = is(w.best.vals); z.isWorst = !z.flat && is(w.worst.vals); z.same = z.now != null && Math.abs(z.best - z.now) <= Math.max(tol, 1e-9);
  // The distance between two results, in words.
  z.gap = (a, b) => {
    const g = Math.abs(a - b), apart = (d, s) => Math.abs(+(s * a).toFixed(d) - +(s * b).toFixed(d)); // between the figures as they are printed
    if(kind === 'money') return F.sayGap(a, b);
    if(kind !== 'pct') return F.ratio(apart(2, 1) || g);
    const pp = g < 0.0005 ? 100 * g : apart(1, 100), s = R.group(pp, g < 0.0005 ? 2 : 1).replace(/\.0$/, '');
    return s + ' percentage point' + (s === '1' ? '' : 's');
  };
  const scale = kind === 'money' ? 0.01 * Math.max(1, Math.abs(w.best.dep)) : kind === 'pct' ? (k === 'roi' ? 0.02 : 0.003) : 0.05;
  z.small = !z.flat && Math.abs(z.best - z.worst) < scale;
  z.range = i => { const v = w.values[i], sp = w.specs[i]; return sp.kind === 'list' ? (v.length <= 5 ? R.list(v.map(q => set[i].fmt ? set[i].fmt(q) : sp.fmt(q))) : R.count(v.length) + ' choices') : 'from ' + sp.fmt(v[0]) + ' to ' + sp.fmt(v[v.length - 1]); };
  z.every = i => { const v = w.values[i].map(Number), sp = w.specs[i]; if(sp.kind === 'list' || v.length < 3) return ''; const st = v[1] - v[0]; return v.every((q, j) => !j || Math.abs(q - v[j - 1] - st) < 0.011) ? ' in steps of ' + (sp.unit === 'days' || sp.unit === 'bars' ? String(+st.toFixed(2)) : sp.fmt(+st.toFixed(2))) : ''; };
  z.word = two ? 'combinations' : w.specs[0].kind === 'list' ? 'choices' : 'settings';

  /* The summary's paragraphs, after the one that says what the plan is. */
  z.answer = () => z.flat ? ['Every one of the ' + F.many(ok.length, z.word.slice(0, -1), z.word) + ' tested gives the same ' + z.goal + ', ' + z.say(z.best) + '.'] : [
    'The highest ' + z.goal + ', ' + z.say(z.best) + ', comes with ' + z.at(w.best.vals) + '.',
    z.ties > 1 && R.cap(F.many(z.ties - 1, 'other ' + z.word.slice(0, -1), 'other ' + z.word)) + ' gave the same.',
    z.isBase ? 'That is the ' + S.noun + ' as it was entered.' : z.now == null ? '' : z.same ? 'The ' + S.noun + ' as it was entered does just as well.' : (() => { const [a, b] = F.pair(z.best, z.now, z.say, z.val); return 'As entered, with ' + z.at(w.baseVals) + ', it is ' + b + (a === b ? '' : z.isWorst ? ', the lowest of all the ' + z.word + ' tested' : '') + '.'; })()];
  z.shape = brief => {
    if(two || w.specs[0].kind === 'list' || z.flat || ok.length < 3) return '';
    const p = ok.map(i => ({ x: w.values[0][i], v: w.v[i] })), t = 1e-6 * Math.abs(z.best - z.worst), up = p.every((q, i) => !i || q.v >= p[i - 1].v - t), down = p.every((q, i) => !i || q.v <= p[i - 1].v + t), f = p[0], l = p[p.length - 1], G = 'The ' + z.goal, N = q => w.specs[0].fmt(q.x);
    const hi = { x: w.values[0][w.bestAt], v: z.best }, lo = { x: w.values[0][w.worstAt], v: z.worst };
    // One end setting far from all the others makes the whole rise or fall: say that, not a trend.
    if(!up && !down && p.length >= 4) for(const e of [0, p.length - 1]){
      const rest = p.filter((_, i) => i !== e), v = rest.map(q => q.v), mn = Math.min(...v), mx = Math.max(...v), far = p[e].v - mx > Math.abs(z.best - z.worst) / 2 ? 'highest' : mn - p[e].v > Math.abs(z.best - z.worst) / 2 ? 'lowest' : '';
      if(!far) continue;
      const span = 'from ' + N(rest[0]) + ' to ' + N(rest[rest.length - 1]), still = z.val(mn) === z.val(mx);
      return brief ? 'Most of that distance comes from one end, ' + set[0].at(p[e].x) + ': ' + span + (still ? ' the ' + z.goal + ' does not move.' : ' the ' + z.goal + ' moves by only ' + z.gap(mx, mn) + '.')
        : G + ' is ' + far + ' at ' + N(p[e]) + ', ' + z.val(p[e].v) + ', well apart from the rest: ' + span + (still ? ' it stays at ' + z.val(mn) + '.' : ' it stays between ' + z.val(mn) + ' and ' + z.val(mx) + '.');
    }
    const ends = up || down || hi.x === f.x && lo.x === l.x || hi.x === l.x && lo.x === f.x, how = up || down ? ' all the way' : '', but = up || down ? '.' : ', though not at every step.';
    if(ends) return G + (l.v > f.v ? ' rises' : ' falls') + how + ' as ' + set[0].the + ' goes up' + (brief ? but : ', from ' + z.val(f.v) + ' at ' + N(f) + ' to ' + z.val(l.v) + ' at ' + N(l) + but);
    return brief ? G + ' does not move in one direction: it is highest at ' + N(hi) + ' and lowest at ' + N(lo) + '.' : G + ' goes from ' + z.val(f.v) + ' at ' + N(f) + ' to ' + z.val(l.v) + ' at ' + N(l) + ', but not in one direction: it is highest at ' + N(hi) + ', ' + z.val(hi.v) + ', and lowest at ' + N(lo) + ', ' + z.val(lo.v) + '.';
  };
  // Settings at which the plan never bought: they count as a return of nothing.
  z.none = w.rows.filter(m => m && !(m.dep > 0)).length;
  z.spread = () => z.flat ? '' : !(w.worst.dep > 0) ? 'At the other end, ' + R.count(z.none) + ' of the ' + R.count(ok.length) + ' ' + z.word + ' tested never bought anything.' : z.small ? 'The setting matters little here: from the worst of the ' + z.word + ' tested to the best is only ' + z.gap(z.best, z.worst) + '.' : 'From the worst of the ' + z.word + ' tested to the best is ' + z.gap(z.best, z.worst) + '.';
  // A setting can win a rate by putting less money in.
  z.money = () => {
    const a = w.best, b = input.runs[0], m = a.dep - b.dep, v = a.final - b.final; if(z.isBase || z.flat || Math.abs(m) <= Math.max(1, 0.005 * b.dep)) return '';
    const [p, q] = F.pair(a.dep, b.dep, F.say, F.M), [f, g] = F.pair(a.final, b.final, F.say, F.M);
    return 'The best ' + one() + ' also changes how much goes in: ' + p + ', against ' + q + ' as entered' + (k === 'final' ? (m * v > 0 && Math.abs(m) < Math.abs(v) ? '. So ' + F.sayGap(a.dep, b.dep) + ' of its lead of ' + F.sayGap(a.final, b.final) + ' over the ' + S.noun + ' as entered is money put in, not return.' : '.') : v < 0 ? '. So it ends with less money, ' + f + ' against ' + g + '.' : '.');
  };

  z.figure = () => {
    const title = z.short + (kind === 'money' ? ' (' + (input.symbol.trim() || input.base) + S.inMoney + ')' : k === 'twr' || k === 'mwr' ? ' (% a year)' : kind === 'pct' ? ' (%)' : ''), tick = kind === 'money' ? S.tick : kind === 'pct' ? v => String(+v.toFixed(2)).replace('-', '−') + '%' : v => String(+v.toFixed(3)).replace('-', '−');
    const Y = v => v == null ? null : kind === 'pct' ? 100 * v : v, colour = () => input.runs[0].color(), axis = i => { const u = w.specs[i].unit; return set[i].short + (u === 'money' ? ' (' + (input.symbol.trim() || input.base) + ')' : u === '%/yr' ? ' (% a year)' : u && u !== '×' ? ' (' + u + ')' : ''); };
    if(!two) return R.stage(700, { run: 330 }, els => {
      const sp = w.specs[0], X = w.values[0], ink = css('--text'), mark = css('--muted'), c = colour();
      if(sp.kind === 'list') return S.draw(els.run, [{ type: 'bar', label: z.short, data: w.v.map(Y), backgroundColor: c, maxBarThickness: 90, spec: { type: 'area', fill: c } }], { labels: X.map(v => S.clip(sp.fmt(v), 24)), title: axis(0) }, { title, tick, more: z.small && ok.length ? { beginAtZero: false, grace: '20%' } : {} });
      const pt = (x, y) => ({ x, y }), xs = X.map(Number).concat(z.now == null ? [] : [+w.baseVals[0]]), lo = Math.min(...xs), hi = Math.max(...xs);
      const ds = [{ label: z.short, data: X.map((x, i) => pt(+x, Y(w.v[i]))), borderColor: c, backgroundColor: c, borderWidth: 3, clip: false, pointRadius: X.length > 30 ? 0 : 5, tension: 0, spanGaps: false },
        { label: 'Best tested', data: [pt(+X[w.bestAt], Y(z.best))], showLine: false, clip: false, pointStyle: 'circle', pointRadius: 8, borderColor: ink, backgroundColor: 'transparent', borderWidth: 2, spec: { type: 'point', color: ink, point: { shape: 'ring', stroke: ink, radius: 4.5, width: 2 } } }];
      if(z.now != null) ds.push({ label: 'As entered', data: [pt(+w.baseVals[0], Y(z.now))], showLine: false, clip: false, pointStyle: 'rect', pointRadius: 6, borderColor: mark, backgroundColor: mark, spec: { type: 'point', color: mark, point: { shape: 'rect', fill: mark, radius: 4 } } });
      return S.draw(els.run, ds, { min: lo, max: hi, title: axis(0), tick: v => sp.unit === 'money' ? S.tick(v) : String(+(+v).toFixed(2)).replace('-', '−') }, { title, tick });
    });
    return R.stage(700, {}, () => { // two settings: a map of the combinations, a colour for each result
      const mix = (a, b, t) => { const h = s => [1, 3, 5].map(i => parseInt(s.slice(i, i + 2), 16)), p = h(a), q = h(b); return 'rgb(' + p.map((v, i) => Math.round(v + (q[i] - v) * t)).join(',') + ')'; };
      const bad = css('--gold'), mid = '#E6EBF3', good = css('--line-a'), ink = css('--text'), soft = css('--chart-text'), A = w.values[0], B = w.values[1], lists = w.specs.map(q => q.kind === 'list'), L = lists[1] ? 150 : 96, T = 12, wide = 700 - L - 14, cw = wide / A.length, ch = Math.max(9, Math.min(34, 380 / B.length)), H = ch * B.length;
      const lo = z.worst, hi = z.best, shade = v => { const t = hi > lo ? (v - lo) / (hi - lo) : 0.5; return t < 0.5 ? mix(bad, mid, t * 2) : mix(mid, good, t * 2 - 1); }, esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
      const text = (x, y, s, o) => '<text x="' + x.toFixed(1) + '" y="' + y.toFixed(1) + '" font-size="' + (o.size || 11.5) + '" fill="' + (o.fill || soft) + '" text-anchor="' + (o.anchor || 'middle') + '"' + (o.turn ? ' transform="rotate(-90 ' + x + ' ' + y + ')"' : '') + '>' + esc(s) + '</text>';
      const short = i => v => S.clip(w.specs[i].unit === 'money' ? S.tick(+v) : w.specs[i].kind === 'list' || /^%/.test(w.specs[i].unit || '') ? w.specs[i].fmt(v) : String(+(+v).toFixed(2)).replace('-', '−'), 22), y = j => T + H - (j + 1) * ch, cells = cw >= 52 && ch >= 16, every = (n, room, need) => Math.max(1, Math.ceil(need / (room / n))), sx = every(A.length, wide, lists[0] ? 110 : 46), sy = every(B.length, H, 15); let out = '';
      B.forEach((_, j) => A.forEach((_, i) => { const v = w.v[i + j * n0], x = L + i * cw; out += '<rect x="' + x.toFixed(2) + '" y="' + y(j).toFixed(2) + '" width="' + cw.toFixed(2) + '" height="' + ch.toFixed(2) + '" fill="' + (v == null ? '#FFFFFF' : shade(v)) + '" stroke="#FFFFFF" stroke-width="' + (cells ? 1 : 0.3) + '"/>'; if(cells) out += text(x + cw / 2, y(j) + ch / 2 + 3.6, v == null ? '–' : tick(Y(v)), { size: 10, fill: ink }); }));
      A.forEach((v, i) => { if(i % sx === 0) out += text(L + (i + 0.5) * cw, T + H + 16, short(0)(v), {}); }); B.forEach((v, j) => { if(j % sy === 0) out += text(L - 7, y(j) + ch / 2 + 4, short(1)(v), { anchor: 'end' }); });
      const ring = (i, j, dash) => '<rect x="' + (L + i * cw + 1).toFixed(2) + '" y="' + (y(j) + 1).toFixed(2) + '" width="' + (cw - 2).toFixed(2) + '" height="' + (ch - 2).toFixed(2) + '" fill="none" stroke="' + ink + '" stroke-width="2"' + (dash ? ' stroke-dasharray="4 3"' : '') + '/>', where = i => w.values[i].findIndex(q => String(q) === String(w.baseVals[i])), b0 = where(0), b1 = where(1), own = b0 >= 0 && b1 >= 0 && !z.isBase;
      out += ring(w.bestAt % n0, Math.floor(w.bestAt / n0)) + (own ? ring(b0, b1, true) : '') + text(L + wide / 2, T + H + 38, axis(0), { size: 12 }) + text(14, T + H / 2, axis(1), { size: 12, turn: 1 });
      const ky = T + H + 62, steps = 24, bw = 170, bx = L + 70; for(let q = 0; q < steps; q++) out += '<rect x="' + (bx + q * bw / steps).toFixed(2) + '" y="' + (ky - 9) + '" width="' + (bw / steps + 0.4).toFixed(2) + '" height="10" fill="' + shade(lo + (hi - lo) * (q + 0.5) / steps) + '"/>';
      out += text(bx - 7, ky, tick(Y(lo)), { anchor: 'end' }) + text(bx + bw + 7, ky, tick(Y(hi)), { anchor: 'start' }); let kx = bx + bw + 80;
      out += '<rect x="' + kx + '" y="' + (ky - 10) + '" width="16" height="12" fill="none" stroke="' + ink + '" stroke-width="2"/>' + text(kx + 23, ky, 'Best tested', { anchor: 'start' }); if(own){ kx += 108; out += '<rect x="' + kx + '" y="' + (ky - 10) + '" width="16" height="12" fill="none" stroke="' + ink + '" stroke-width="2" stroke-dasharray="4 3"/>' + text(kx + 23, ky, 'As entered', { anchor: 'start' }); }
      const pic = R.vector('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 700 ' + (ky + 10).toFixed(0) + '">' + out + '</svg>'); pic.svg = pic.svg.replace('<svg ', '<svg width="' + pic.w + '" height="' + pic.h + '" '); // a size of its own, for whatever opens it as a picture
      return pic;
    });
  };
  /* The tables: best, as entered and worst in full, then every tested setting (or the ten best pairs). cols: [{ head, get(m) }]. */
  z.tables = (d, cols, own) => {
    const row = (t, vals, m) => [t].concat(w.specs.map((sp, i) => sp.fmt(vals[i])), cols.map(c => m ? c.get(m) : '–')), heads = [{ head: '', left: true }].concat(set.map(q => ({ head: q.short, left: true })), cols.map(c => ({ head: c.head })));
    d.table('three', { caption: z.flat ? 'The ' + S.noun + ' as entered' : z.isBase || z.isWorst ? 'The best and the worst setting tested' : 'The best setting, the ' + S.noun + ' as entered and the worst setting', cols: heads, rows: [!z.flat && row(z.isBase ? 'Best, as entered' : 'Best', w.best.vals, w.rows[w.bestAt]), (z.flat || !z.isBase && !z.isWorst) && row('As entered', w.baseVals, own), !z.flat && row(z.isWorst ? 'Worst, as entered' : 'Worst', w.worst.vals, w.rows[w.worstAt])].filter(Boolean) });
  };
  z.allTable = (d, cols) => {
    const idx = two ? ok.slice().sort((a, b) => w.v[b] - w.v[a]).slice(0, 10) : w.v.map((_, i) => i), left = ok.length - idx.length;
    d.table('all', { caption: two ? (left ? 'The ten best combinations by ' + z.short : 'Every combination tested, best first') : 'Every ' + z.word.slice(0, -1) + ' tested', cols: set.map(q => ({ head: q.short, left: true })).concat(cols.map(c => ({ head: c.head }))), rows: idx.map(i => w.specs.map((sp, q) => sp.fmt(w.values[q][q ? Math.floor(i / n0) : i % n0])).concat(cols.map(c => w.rows[i] ? c.get(w.rows[i]) : '–'))), note: two && left ? 'The other ' + R.count(left) + (left === 1 ? ' is' : ' are') + ' in the figure above.' : z.none ? 'A dash marks a figure that cannot be worked out, such as a rate on no purchases.' : '' });
  };
  /* ── The report of a sweep: its summary and its results ── */
  // open: what the plan is; trade: what is taken off; after: what else moves with the setting.
  z.summary = (d, open, trade, after) => {
    const m = input.real ? ' Amounts are in ' + S.moneyOf + '.' : '', real = S.tk.length > 0;
    d.p(open, 'This study keeps everything else about it and changes ' + (two ? 'two things, ' + R.list(set.map((s, i) => s.the + ' (' + z.range(i) + ')')) : 'only ' + set[0].the + ' (' + z.range(0) + ')') + ', to see what that does to its ' + z.goal + '.' + m, after);
    d.p.apply(d, z.answer());
    d.p(z.spread(), z.shape(true));
    d.p(z.money());
    if(z.flat) d.p((real ? 'These are past prices, from one stretch of ' + S.long + '.' : 'The prices are one simulated path.') + ' ' + trade + ' {sec:Assumptions} gives the rest.');
    else d.p('The best setting is the best for ' + (real ? 'these past prices' : 'this one simulated path') + ', and another ' + (real ? 'stretch' : 'path') + ' can favour another.', w.specs.some(q => q.kind !== 'list') && 'Only the ' + z.word + ' in {sec:Input Data} were tested, so there may be a better one between or beyond them.', trade + ' {sec:Assumptions} gives the rest.');
  };
  // cols: the columns of its tables; own(r): the figures of the run as entered; gap: why a run may give no figure.
  z.report = (d, cols, own, gap) => {
    const r = input.runs[0], sub = vals => S.clip(w.specs.map((s, i) => s.fmt(vals[i])).join(', '), 34), one = z.word.slice(0, -1), lost = w.v.length - ok.length;
    d.metrics(z.flat ? [{ label: R.cap(z.short) + ' at every ' + one, value: z.val(z.best) }] : [{ label: 'Best tested', value: z.val(z.best), sub: sub(w.best.vals) }, z.now != null && !z.isBase && !z.isWorst && { label: 'As entered', value: z.val(z.now), sub: sub(w.baseVals) }, { label: 'Worst tested', value: z.val(z.worst), sub: sub(w.worst.vals) }].filter(Boolean));
    d.h('How the result moves');
    d.p('{fig:sweep} shows the ' + z.goal + ' ' + (two ? 'of every combination tested.' : 'at every ' + one + ' tested.'));
    d.fig('sweep', z.figure(), z.short + ' against ' + set.map(s => s.the).join(' and '));
    d.p(z.shape(false) || (z.flat ? 'Every result is the same.' : 'The highest is ' + z.val(z.best) + ', with ' + z.at(w.best.vals) + ', and the lowest ' + z.val(z.worst) + ', with ' + z.at(w.worst.vals) + '.'), lost && (gap || R.cap(F.many(lost, 'run')) + ' gave no figure to rank.'),
      z.none && (z.none === 1 ? 'One ' + one : R.cap(R.count(z.none)) + ' ' + z.word) + ' never bought anything' + (k === 'roi' || k === 'final' || k === 'net' ? '. With no money put in, ' + (z.none === 1 ? 'it is' : 'they are') + ' given a ' + z.goal + ' of ' + z.val(0) + '.' : '.'));
    d.h(z.flat ? 'The ' + S.W.one + ' as entered' : 'Best, worst and as entered');
    d.p('{tab:three} sets the other figures beside it' + (input.real ? ', in ' + S.moneyOf : '') + '.');
    z.tables(d, cols, own(r));
    if(!z.isBase && !z.flat){ const a = w.best, m = [a.final - r.final, a.dep - r.dep]; if(Math.abs(m[0]) > 0.5) d.p('In money, the ' + (k === 'final' || k === 'net' ? 'best ' + one : one + ' with the highest ' + z.goal) + ' ends ' + F.M(Math.abs(F.diff(a.final, r.final))) + (m[0] > 0 ? ' above' : ' below') + ' the ' + S.W.one + ' as entered, on ' + (Math.abs(m[1]) < 0.5 ? 'the same money put in' : F.M(Math.abs(m[1])) + (m[1] > 0 ? ' more' : ' less') + ' put in') + '.'); }
    d.h(two ? 'The combinations' : 'Every value');
    d.p('{tab:all} lists ' + (two && ok.length > 10 ? 'the ten best' : 'all of them') + '.');
    z.allTable(d, cols);
  };
  return z;
}
})(window);
