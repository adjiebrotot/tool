/* ──────────────────────────────────────────────────────────────────────────
   Valuate Everything: what its downloaded report says

   Loaded by ../report/button.js on Download Report, never with the page. It
   reads the answer on screen (script.js, compute()) and the chart's own points
   (modelAcross()) and writes the six sections.

   ── Rules for every sentence here ──
   - Third person. A figure in Results is a point, a sum or a difference of
     what the table or figure beside it shows.
   - The listings can be anything, so no sentence says what kind of thing is
     priced beyond the name the reader gave it, and none gives a cause the
     listings do not hold.
   - A gap is always read against the typical error: a price a little under the
     model is no bargain where the listings scatter by more.
   - An item or a feature carries the reader's own name, up to 80 letters. It
     goes where any name reads well, and a long item name is cut at its first
     comma where that still tells the items apart.
   ────────────────────────────────────────────────────────────────────────── */
(function(global){
  'use strict';

  const DEF = { name: 'Valuate Everything', advice: 'financial, investment or valuation', write: write };
  global.ToolReport.define('valuateeverything', DEF);
  const OWN = {
    priced: 'A fair price in this report is what the listings entered suggest for an item with the same features. It is not a professional valuation, and it does not take the place of an inspection of the item or of a valuer’s judgement.',
    model: 'The price model in this report describes the listings entered and nothing else. It is not a professional valuation, and it does not take the place of a valuer’s judgement.'
  };

  const NB = '\u00a0';

  /* ── The answer, read once ── */
  function facts(input, R){
    const r = input.r, o = r.o, m = r.model, prep = r.prep;
    const x = { r, o, m, prep, n: m.n, k: m.k, what: input.what, hold: input.hold, views: input.views, isLog: m.model === 'log' };
    x.avg = R.sum(prep.priceToday) / m.n;

    // Money: whole units, or cents where the listings are that small.
    const dp = x.avg < 100 ? 2 : 0;
    x.many = R.count(m.n); x.terms = R.count(m.k);
    const zero = v => +Math.abs(v).toFixed(dp) === 0;
    x.zero = zero;
    x.money = v => (v < 0 && !zero(v) ? '−' : '') + o.sym + R.group(Math.abs(v), dp);
    x.signed = v => (v > 0 && !zero(v) ? '+' : '') + x.money(v);
    // As a sentence says it: "about $34,800", "about $1.2 million".
    const bigOf = a => a >= 999.5e9 ? 0 : a >= 999.5e6 ? 1e9 : a >= 999.5e3 ? 1e6 : 0;
    const nearOf = a => { const big = bigOf(a); return dp || a < 1 ? +a.toFixed(dp) : big ? +(a / big).toFixed(a / big < 9.95 ? 2 : a / big < 99.5 ? 1 : 0) * big : R.near(a); };
    // A fair price told beside its gap is never rounded by enough to blur the gap.
    x.fairSaid = q => Math.abs(nearOf(q.fair) - q.fair) > 0.1 * Math.abs(q.gap) ? x.money(q.fair) : x.said(q.fair);
    x.said = v => {
      const a = Math.abs(v);
      if(dp || a < 1){ const s = x.money(a); return (Math.abs(+a.toFixed(dp) - a) > 1e-6 * a ? 'about ' : '') + s; }
      const big = bigOf(a), near = nearOf(a);
      const s = big ? o.sym + String(+(a / big).toFixed(a / big < 9.95 ? 2 : a / big < 99.5 ? 1 : 0)) + (big === 1e9 ? ' billion' : ' million') : o.sym + R.group(near);
      return (Math.abs(near - a) > 1e-6 * a ? 'about ' : '') + s;
    };
    x.pct = v => (+Math.abs(100 * v).toFixed(1) === 0 ? '' : v < 0 ? '−' : '+') + R.group(Math.abs(100 * v), 1) + '%';
    x.part = v => R.group(Math.abs(100 * v), Math.abs(v) < 0.995 ? 1 : 0) + '%';
    // A feature's value or a coefficient, to the figures that matter in it.
    x.num = (v, d) => {
      const a = Math.abs(v), dd = d == null ? 2 : d;
      const p = a === 0 ? 0 : a >= 1000 ? 0 : a >= 100 ? 1 : a >= 1 ? dd : Math.min(8, Math.max(dd, 3 - Math.floor(Math.log10(a))));
      return R.group(v, p).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');
    };

    // Features, by their place in the model.
    const named = prep.features.map((f, j) => f.name.trim() || 'Feature ' + (j + 1)), brief = named.map(s => s.split(/,\s/)[0].trim());
    x.F = prep.features.map((f, j) => {
      const col = prep.X.map(v => v[j]), used = m.terms.some(t => t.j === j), bend = m.terms.some(t => t.j === j && t.pow === 2);
      const worth = col.map(v => m.coef.a[j] * v + m.coef.q[j] * v * v), mid = R.sum(worth) / m.n;
      return { j, full: named[j], name: brief[j] && brief.filter(s => s === brief[j]).length === 1 ? brief[j] : named[j], type: f.type, unit: f.unit.trim(), used, bend, lo: m.min[j], hi: m.max[j], mean: m.mu[j], a: m.coef.a[j], q: m.coef.q[j],
        whole: col.every(v => Math.abs(v - Math.round(v)) < 1e-9),
        // How far this feature alone spreads the model's price over the listings.
        spread: used ? Math.sqrt(R.sum(worth, v => (v - mid) * (v - mid)) / m.n) : 0 };
    });
    x.used = x.F.filter(f => f.used);
    x.dropped = x.F.filter(f => !f.used);
    x.rank = x.used.slice().sort((p, q) => q.spread - p.spread);
    x.val = (f, v, d) => f.type === 'bool' ? (v >= 0.9995 ? 'Yes' : v <= 0.0005 ? 'No' : R.pct(v) + ' Yes') : f.type === 'year' ? x.num(v, 1) + NB + (x.num(v, 1) === '1' ? 'year' : 'years') : x.num(v, d) + (f.unit ? NB + f.unit : '');
    x.span = f => f.type === 'bool' ? (f.lo ? 'Yes' : f.hi ? 'No and Yes' : 'No') : x.num(f.lo, f.type === 'year' ? 1 : undefined) + ' to ' + x.val(f, f.hi);
    x.label = f => f.type === 'year' ? 'Age from ' + f.name : f.name;
    x.head = f => f.type === 'year' ? 'Age from ' + f.full + ' (years)' : f.type === 'bool' ? f.full : f.full + (f.unit ? ' (' + f.unit + ')' : '');

    /* What a feature is worth, in a step a person would use: 10,000 km, one
       year. named leaves the feature's own name out where it was just said. */
    x.step = f => f.type !== 'number' ? 1 : Math.max(f.whole ? 1 : 0, Math.pow(10, Math.floor(Math.log10((f.hi - f.lo) / 3 + 1e-12))));
    x.effect = (f, named, round) => {
      const s = x.step(f), d = f.a * s, amt = x.isLog ? Math.expm1(d) : d, nil = x.isLog ? Math.abs(amt) < 5e-4 : zero(amt);
      const who = f.type === 'bool' ? (named ? 'a Yes' : 'a Yes in ' + f.name) : f.type === 'year' ? 'each year of age' + (named || x.F.filter(q => q.type === 'year').length < 2 ? '' : ' (' + f.name + ')')
        : (f.unit ? 'each ' + (s === 1 ? '' : x.num(s) + NB) + f.unit : 'each increase of ' + x.num(s)) + (named ? '' : ' in ' + f.name);
      const how = x.isLog ? x.part(amt) : round ? x.said(amt) : x.money(Math.abs(amt));
      return who + (nil ? ' leaves the price where it is' : amt < 0 ? ' takes ' + how + ' off' : ' adds ' + how);
    };

    // Money and time.
    x.older = prep.dataYear.filter(y => y < o.year).length;
    x.oldest = Math.min.apply(null, prep.dataYear);
    x.newest = Math.max.apply(null, prep.dataYear);
    x.cur = o.cur;
    x.raised = x.older > 0 && o.inflation > 0;   // older prices brought up; at 0% they stay as listed
    x.inMoney = o.dated && (x.raised || !x.older) ? o.year + ' money' : '';
    x.unit = [x.cur, x.inMoney].filter(Boolean).join(', ');

    // The typical error, and how a sentence gives it: an amount, or a share either way for Log-linear.
    x.exact = m.rmse < 1e-6 * x.avg;
    x.up = x.isLog ? Math.expm1(m.rmseLog) : 0; x.down = x.isLog ? -Math.expm1(-m.rmseLog) : 0;
    x.even = R.pct(x.up) === R.pct(x.down);
    x.r2 = m.r2;

    // Items, under names short enough for a sentence.
    const full = r.items.map(it => it.name.replace(/[\s.,;:]+$/, '') || 'Item ' + (it.k + 1)), cut = full.map(s => s.split(/,\s/)[0].trim());
    const once = (a, i) => a.filter(q => q.toLowerCase() === a[i].toLowerCase()).length === 1;
    x.items = r.items.map((it, i) => {
      // Two names alike up to the comma keep the rest of theirs, in brackets.
      const uniq = once(full, i), s = once(cut, i) ? cut[i] : uniq ? full[i].replace(/^([^(),]+), ([^()]+)$/, '$1 ($2)') : full[i] + ' (item ' + (it.k + 1) + ')';
      const y = !it.incomplete && /^(19|20)\d\d\s/.test(s) && x.F.some(f => f.type === 'year' && o.year - it.vec[f.j] === +s.slice(0, 4));
      const q = { it, k: it.k, full: uniq ? full[i] : full[i] + ' (item ' + (it.k + 1) + ')', name: (y ? 'the ' : '') + s, ok: !it.incomplete && !it.bad, asked: false };
      q.raw = input.items[i] || { vals: {} };
      q.wants = it.incomplete ? parseFloat(String(q.raw.asking || '').replace(/,/g, '')) : it.asking;       // what is asked for it, priced or not
      if(q.ok){
        q.asked = it.asking !== null;
        q.fair = it.fair; q.lo = it.range[0]; q.hi = it.range[1];
        q.out = x.used.filter(f => it.vec[f.j] < f.lo - 1e-9 || it.vec[f.j] > f.hi + 1e-9);
        q.neg = x.F.some(f => f.type === 'year' && it.vec[f.j] < 0);
        if(q.asked){
          q.ask = it.asking; q.gap = it.gap; q.g = it.gapPct;
          q.side = Math.abs(q.g) < 0.01 ? 0 : q.g < 0 ? -1 : 1;                // within 1% is at the fair price, as the tool's answer has it
          q.errs = x.exact ? null : x.isLog ? Math.abs(Math.log(q.ask / q.fair)) / m.rmseLog : Math.abs(q.gap) / m.rmse;
          q.where = q.ask < q.lo ? -1 : q.ask > q.hi ? 1 : 0;
        }
      }
      return q;
    });
    x.good = x.items.filter(q => q.ok);
    x.lost = x.items.filter(q => q.it.incomplete);
    x.bad = x.items.filter(q => q.it.bad);
    x.asked = x.good.filter(q => q.asked).sort((p, q) => p.g - q.g || p.k - q.k);
    x.names = a => R.list(a.map(q => q.name));
    x.brief = s => (x.F.filter(f => f.full === s)[0] || { name: s }).name;

    // Listings, the largest misses first.
    x.rows = prep.row.map((row, i) => ({ row, i, year: prep.dataYear[i], price: prep.price[i], today: prep.priceToday[i], fit: m.fitted[i], miss: m.resid[i], share: m.resid[i] / m.fitted[i],
      near: x.isLog ? Math.abs(Math.log(prep.priceToday[i] / m.fitted[i])) <= m.rmseLog + 1e-12 : Math.abs(m.resid[i]) <= m.rmse * (1 + 1e-12) }));
    x.far = x.rows.slice().sort((p, q) => Math.abs(q.miss) - Math.abs(p.miss) || p.i - q.i);
    x.thin = m.n - m.k - 1 <= 0;     // no listing to spare: the error is averaged over the listings alone
    x.few = m.model !== 'ridge' && m.n < m.k * 3 + 3;
    return x;
  }

  /* ── The pieces the sections share ── */
  const lc = s => s.charAt(0).toLowerCase() + s.slice(1);
  const MODELS = { linear: 'Linear regression', log: 'Log-linear regression', ridge: 'Ridge regression', quadratic: 'Linear regression with quadratic terms' };
  // "18 listings", and the same to open a sentence with.
  const many = (n, one, more) => n + ' ' + (n === 1 ? one : more || one + 's');
  function features(x, R){
    const a = x.used;
    return a.length === 1 ? 'its ' + a[0].name : a.length <= 4 ? 'its ' + R.list(a.map(f => f.name)) : 'the ' + R.count(a.length) + ' features recorded for it';
  }
  function off(x, q, R){ return x.said(q.gap) + ' (' + (Math.abs(q.g) < 0.0995 && Math.abs(q.g) >= 0.0095 ? x.part(q.g) : R.pct(Math.abs(q.g))) + ')'; }
  // The size of a gap beside the typical error, for the end of a sentence.
  function against(q, R){
    const e = q.errs;
    return e < 0.05 ? 'a very small part of that error, far too little to tell from the ordinary spread of the listings'
      : e < 0.95 ? R.part(e) + ' of that error, too little to tell from the ordinary spread of the listings'
      : e <= 1.05 ? 'about the size of that error, which leaves it hard to tell from the ordinary spread of the listings'
      : e < 1.5 ? R.group(e, 1) + ' times that error, only a little beyond the usual spread of the listings'
      : e < 2.5 ? R.group(e, 1) + ' times that error, beyond the usual spread of the listings'
      : R.group(e, 1) + ' times that error, well beyond the usual spread of the listings';
  }

  /* ── 1. Executive Summary ── */
  function summary(d, x, R){
    d.section('Executive Summary');
    const I = x.items, A = x.asked, P = I.filter(q => q.wants > 0), kind = x.what ? ' (' + x.what + ')' : '', given = features(x, R), two = A.length === 2;
    const isare = I.length === 1 ? 'is' : 'are';

    // The situation and the question.
    const allAsk = I.length && A.length === I.length, short = I.length <= 3;
    const listed = 'The ' + x.many + ' listings collected' + kind + ' give the prices of similar items.';
    if(!I.length) d.p('This study asks what ' + x.many + ' listings' + kind + ' say about price: how much each feature adds to it or takes from it. No item is put forward to be priced, so its answer is the price model itself.');
    else {
      // A name may open with a number (an address), so it never opens the sentence.
      const open = allAsk && short ? (I.length === 1 ? 'The item on offer is ' + I[0].name + ', at ' + x.money(I[0].ask) + '.' : R.cap(R.count(I.length)) + ' items are on offer: ' + R.list(I.map(q => q.name + ' for ' + x.money(q.ask))) + '.')
        : allAsk ? 'On offer are ' + R.count(I.length) + ' items, at asking prices from ' + x.money(Math.min.apply(null, A.map(q => q.ask))) + ' to ' + x.money(Math.max.apply(null, A.map(q => q.ask))) + '.'
        : 'The study sets out to price ' + R.count(I.length) + (I.length === 1 ? ' item' : ' items') + (short ? ': ' + x.names(I) : '') + '.' +
          (!P.length ? '' : I.length > 1 && P.length === I.length ? ' Each has an asking price.' : P.length === 1 ? (I.length === 1 ? ' Its asking price is ' + x.money(P[0].wants) : ' One has an asking price' + (short ? ', ' + x.money(P[0].wants) + ' for ' + P[0].name : '')) + '.' : ' ' + R.cap(R.count(P.length)) + ' of them have an asking price.');
      const each = I.length === 1 ? 'it' : 'each item';
      d.p(open, listed, 'They are used to work out what ' + each + ' should cost, given ' + given + (A.length > 1 ? ', and which is the ' + (P.length === 2 ? 'better' : 'best') + ' buy.' : A.length ? ', and whether the asking price is fair.' : '.'));
    }

    // The answer.
    if(A.length){
      const b = A[0], s = A[1], out = [];
      const field = A.length < P.length ? 'of the ' + R.count(A.length) + ' that could be priced' : two ? 'of the two' : 'of the ' + R.count(A.length) + (A.length < I.length ? ' with an asking price' : '');
      const suggest = ', which the listings put at ' + x.fairSaid(b), around = () => { const s = x.fairSaid(b); return s.indexOf('about ') ? 'the ' + s + ' that the listings suggest' : 'what the listings suggest, ' + s; };
      // Within 1%: equal to the figure, or near it.
      const atFair = name => 'The asking price of ' + name + (x.zero(b.gap) ? ' is fair: it equals the fair price of ' + x.money(b.fair) + ' that the listings suggest.' : ' is fair: it is within 1% of ' + around() + '.');
      if(A.length === 1){
        out.push(b.side ? 'At ' + x.money(b.ask) + ', ' + b.name + ' costs ' + off(x, b, R) + (b.side < 0 ? ' less' : ' more') + ' than its fair price' + suggest + '.'
          : atFair(b.name));
      } else {
        const tied = s.g - b.g < 0.005, tie = A.filter(q => q.g - b.g < 0.005);
        const over = 'None of the ' + R.count(A.length) + ' items' + (A.length < I.length ? ' with an asking price' : '') + ' is offered at or below its fair price';
        if(tied) out.push((tie.length === A.length ? 'Little separates ' + (two ? 'the two' : 'the ' + R.count(A.length) + ' items') : b.side > 0 ? over + ', and little separates the ' + R.count(tie.length) + ' that come closest, ' + x.names(tie) : 'Little separates the ' + R.count(tie.length) + ' best buys, ' + x.names(tie)) + ': measured against their fair prices, their asking prices are within half a percentage point of each other.',
          b.side ? 'The asking price of ' + b.name + ' is ' + off(x, b, R) + (b.side < 0 ? ' below' : ' above') + ' its fair price' + suggest + '.' : 'They ask about what the listings suggest, give or take 1%.');
        else if(b.side < 0) out.push('The ' + (two ? 'better' : 'best') + ' buy ' + field + ' is ' + b.name + '. Its asking price is ' + off(x, b, R) + ' below its fair price' + suggest + '.');
        else if(!b.side) out.push('The ' + (two ? 'better' : 'best') + ' buy ' + field + ' is ' + b.name + ', although it is no bargain: its asking price ' + (x.zero(b.gap) ? 'equals the fair price of ' + x.money(b.fair) + ' that the listings suggest.' : 'is within 1% of ' + around() + '.'));
        else out.push((two ? 'Neither item is offered at or below its fair price' : over) + '. The closest is ' + b.name + ', whose asking price is ' + off(x, b, R) + ' above its fair price' + suggest + '.');
        const rest = A.slice(tied ? tie.length : 1), num = k => rest.filter(q => q.side === k).length;
        if(rest.length === 1) out.push(rest[0].side ? 'The asking price of ' + rest[0].name + ' is ' + (rest[0].side === b.side ? 'also ' : '') + (rest[0].side < 0 ? 'below' : 'above') + ' its fair price, by ' + x.part(rest[0].g) + '.' : 'The asking price of ' + rest[0].name + ' is within 1% of its fair price.');
        else if(rest.length){
          const say = [-1, 0, 1].filter(num).map(k => ({ n: num(k), k })), its = n => n === 1 ? 'its fair price' : 'their fair prices';
          const tell = q => q.k ? (q.n === 1 ? 'asks ' : 'ask ') + (q.k < 0 ? 'less' : 'more') + ' than ' + its(q.n) : (q.n === 1 ? 'is' : 'are') + ' within 1% of ' + its(q.n);
          out.push(say.length === 1 ? 'The other ' + R.count(rest.length) + (rest.length === 2 ? ' both ' : ' all ') + (say[0].k ? tell(say[0]) : 'ask within 1% of their fair prices') + '.'
            : 'Of the other ' + R.count(rest.length) + ', ' + R.list(say.map(q => R.count(q.n) + ' ' + tell(q))) + '.');
        }
      }
      const none = x.good.filter(q => !q.asked);
      if(none.length === 1) out.push('For ' + none[0].name + ', which has no asking price, the listings suggest ' + x.said(none[0].fair) + '.');
      if(x.lost.length) out.push(lostsay(x, R));
      if(x.bad.length) out.push(badsay(x, R));
      d.p(out);
    } else if(x.good.length){
      const g = x.good.slice().sort((p, q) => q.fair - p.fair);
      d.p(g.length === 1 ? 'The listings suggest a fair price of ' + x.said(g[0].fair) + ' for ' + g[0].name + '.'
        : 'The listings suggest fair prices from ' + x.said(g[g.length - 1].fair) + ' for ' + g[g.length - 1].name + ' to ' + x.said(g[0].fair) + ' for ' + g[0].name + '.', 'With no asking price to compare, the study cannot say whether ' + (g.length === 1 ? 'it is' : g.length === 2 ? 'either of them is' : 'any of them is') + ' offered at a good price.');
    } else if(I.length) d.p(x.lost.length && lostsay(x, R), x.bad.length && badsay(x, R));

    // How far to trust it.
    d.p(trust(x, R));

    // What sets the price.
    d.p(x.r2 !== null && drivers(x, R));

    // How to read it.
    const extra = x.good.filter(q => q.out.length);
    d.p((I.length ? 'These prices rest on ' : 'The price model rests on ') + (x.used.length === 1 ? 'one feature' : R.count(x.used.length) + ' features') + ' and nothing else' + (A.length && A[0].side < 0 ? ', so a low asking price may have a reason that the listings do not record.' : I.length ? ', so anything else that sets one item apart from another is not in them.' : ', so anything else that moves a price is not in it.'),
      x.few && (x.k === 1 ? 'With only ' + x.many + ' listings to fit the model, ' : 'With ' + x.many + ' listings for the ' + x.terms + ' terms of the model, ') + (I.length ? 'the prices themselves are uncertain.' : 'its effects are uncertain.'),
      extra.length > 2 ? 'The listings do not cover the features of ' + R.count(extra.length) + ' of the items, so those fair prices are extrapolations.'
        : extra.length && 'The ' + R.list(extra.map(q => (q.out.length > 2 ? R.count(q.out.length) + ' features' : R.list(q.out.map(f => f.name))) + ' of ' + q.name)) + (extra.length === 1 && extra[0].out.length === 1 ? ' lies' : ' lie') + ' outside what the listings cover, so ' + (extra.length === 1 ? 'that fair price is an extrapolation.' : 'those fair prices are extrapolations.'),
      '{sec:Assumptions} lists the assumptions, and {sec:Results} gives ' + (x.good.length ? 'every price' : 'the model') + ' in full.');
  }

  function trust(x, R){
    const b = x.asked[0], r2 = x.r2, out = [];
    if(r2 === null) return ['Every listing has the same price once it is in the same year’s money, so there is no difference between them for the features to explain, and every item gets that price.'];
    if(x.exact) return ['The model passes through every one of the listings, so it leaves no error to judge a gap by. That is common when listings are few or follow a rule, and it does not make the next price certain.'];
    const how = r2 < 0.005 ? 'almost none' : r2 < 0.2 ? 'only ' + R.pct(r2) : R.part(r2);
    out.push('A price model is never exact. This one explains ' + how + ' of the differences in price between the listings, and a listing typically sits ' +
      (x.isLog ? (x.even ? 'about ' + R.pct(x.up) + ' from the price' : 'between ' + R.pct(x.down) + ' below and ' + R.pct(x.up) + ' above the price') : x.said(x.m.rmse) + ' from the price') + ' the model gives it.');
    if(b && b.side){
      const long = b.name.length > 30 && !(x.asked[1] && x.asked[1].g - b.g < 0.005);
      const on = !long ? b.name : x.asked.length === 1 ? 'that item' : b.side < 0 ? 'the best buy' : 'the closest item';
      out.push((x.isLog ? 'In proportion to the price, the ' : 'The ') + (b.side < 0 ? 'saving on ' : 'excess on ') + on + ' is ' + against(b, R) + '.');
    }
    if(x.thin) out.push('With ' + x.many + ' listings for ' + x.terms + (x.k === 1 ? ' term' : ' terms') + ', that error is understated' + (b && b.side ? ', and the comparison is only a rough guide.' : '.'));
    return out;
  }

  function drivers(x, R){
    const f = x.rank[0], g = x.rank[1], base = x.isLog ? 1 : x.avg;
    if(f.spread < 0.003 * base) return [x.used.length === 1 ? f.name + ' hardly moves the price: the listings show almost no difference in price across it.' : 'None of the ' + R.count(x.used.length) + ' features moves the price by much across these listings.'];
    const tell = (q, named) => q.bend ? 'the price ' + bendsay(x, q, R) : x.effect(q, named, true);
    if(x.used.length === 1) return ['The price rests on ' + f.name + ' alone: ' + tell(f, true) + '.'];
    if(g.spread > 0.95 * f.spread) return ['Two of the features set the prices of these listings apart the most, and in nearly equal measure: ' + f.name + ', where ' + tell(f, true) + ', and ' + g.name + ', where ' + tell(g, true) + '.'];
    return ['Of the ' + R.count(x.used.length) + ' features, ' + f.name + ' sets the prices of these listings apart the most: ' + tell(f, true) + (f.bend ? '.' : ', with the ' + (x.used.length === 2 ? 'other feature' : 'other features') + ' unchanged.')];
  }
  /* A line over a feature in words: where it starts and ends, and its high or
     low where it turns on the way. at(value) and money(price) say the two. */
  function course(xs, L, f, at, money, R){
    const n = L.length - 1, span = Math.max.apply(null, L) - Math.min.apply(null, L);
    const turn = f.bend ? [R.argmax(L), R.argmin(L)].filter(k => k > 0 && k < n && Math.min(Math.abs(L[k] - L[0]), Math.abs(L[k] - L[n])) > 0.02 * span)[0] : undefined;
    const up = turn === undefined ? L[n] > L[0] : L[turn] > L[0];
    return (up ? 'rises' : 'falls') + ' from ' + money(L[0]) + ' at ' + at(xs[0]) + ' to ' + (turn === undefined ? '' : (up ? 'a high' : 'a low') + ' of ' + money(L[turn]) + ' near ' + at(+(-f.a / (2 * f.q)).toPrecision(2)) + ', then ' + (up ? 'falls' : 'rises') + ' to ') + money(L[n]) + ' at ' + at(xs[n]);
  }
  // A feature with a squared term has no single worth: its course over the listings, the others at their average.
  function bendsay(x, f, R, full){
    const xs = Array.from({ length: 81 }, (_, i) => f.lo + (f.hi - f.lo) * i / 80);
    return course(xs, xs.map(v => { const q = x.m.mu.slice(); q[f.j] = v; return x.m.predict(q); }), f, v => x.val(f, v), full ? x.money : x.said, R);
  }

  /* ── 2. Methodology ── */
  function methodology(d, x, R){
    const m = x.m, o = x.o, years = x.F.filter(f => f.type === 'year'), bools = x.F.filter(f => f.type === 'bool');
    d.section('Methodology');
    d.p('The study explains the price of each listing by its features with a regression, the way an appraiser prices a house by its rooms and its land.',
      x.asked.length ? 'It then prices each item with the fitted model and compares the asking price with the result.'
        : x.good.length ? 'It then prices each item with the fitted model.' : 'The fitted model then says what each feature adds to the price or takes from it.');
    if(x.raised){
      d.h('Prices in One Year’s Money');
      d.p('A price seen in an earlier year is raised to ' + o.year + ' money at one rate of inflation, so that listings from different years can be compared.');
      d.math('money');
      d.where([['P', 'price of listing i, as listed'], ['Ps', 'the same price in ' + o.year + ' money'], ['Y', 'year the price was seen'], ['C', 'current year, ' + o.year], ['pi', 'inflation a year']]);
    }
    const plain = !x.raised;
    d.h('Features on One Scale');
    if(years.length){
      d.p('Buyers pay for how old an item is, so ' + (years.length === 1 ? 'a year becomes an age' : 'years become ages') + ': for a listing, the age when its price was seen; for an item to buy, the age in ' + o.year + '.', bools.length && 'A Yes counts as 1 and a No as 0.');
      d.math('age');
      d.where([['x', 'feature j of listing i, here an age'], plain && ['Y', o.dated ? 'year the price was seen' : 'year the price was seen, ' + o.year], ['M', 'the year entered for it']]);
    } else if(bools.length) d.p('Numbers are used as entered. A Yes counts as 1 and a No as 0.');
    d.p('Each feature is then put on one scale, by its average and its spread over the listings, so that features in different units can be fitted and compared together.');
    d.math('scale');
    d.where([['z', 'feature j of listing i on the common scale'], !years.length && ['x', 'feature j of listing i'], ['mu', 'average of feature j over the listings'], ['sig', 'its standard deviation over the listings']]);

    d.h('The Price Model');
    const M = m.model;
    d.p({ linear: 'The price is a constant plus a fixed amount for each unit of each feature.', ridge: 'The price is a constant plus a fixed amount for each unit of each feature.',
      log: 'The natural logarithm of the price is a constant plus a fixed amount for each unit of each feature. Each unit therefore changes the price by a fixed percentage, and the price never falls below zero.',
      quadratic: 'The price is a constant plus an amount for each unit of each feature and, for a number or an age, a second amount for its square, so that the line can bend.' }[M]);
    d.math(M === 'log' ? 'log' : M === 'quadratic' ? 'quadratic' : 'linear');
    d.where([['Ph', 'price from the model'], ['xj', 'feature j of a listing or an item'], ['a', 'the constant: the ' + (M === 'log' ? 'log price' : 'price') + ' with every feature at zero'], ['aj', 'effect of one unit of feature j' + (M === 'log' ? ', on the log of the price' : '')], M === 'quadratic' && ['ajj', 'the bend of feature j, per unit squared']]);
    d.p(M === 'ridge' ? 'The constant and the effects are the ones that keep the squared differences between the listings and the model small while a penalty pulls every effect toward zero. The penalty steadies the effects when listings are few or features move together, at the price of a slightly looser fit.'
      : 'The constant and the effects are the ones that make the sum of squared differences between the listings and the model ' + (M === 'log' ? '(both as logarithms) ' : '') + 'as small as it can be.');
    d.math(M === 'ridge' ? 'fit_ridge' : M === 'log' ? 'fit_log' : 'fit');
    d.where([plain && ['Ps', 'price of listing i'], ['Phi', 'price the model gives listing i'], ['n', 'number of listings, ' + x.n], M === 'ridge' && ['b', 'effect of feature j on the common scale'], M === 'ridge' && ['lam', 'ridge penalty, ' + R.group(m.lambda, 2)]]);

    d.h('How Well the Model Fits');
    d.p('R² is the share of the differences in price between the listings that the features explain: 1 is a perfect fit, 0 explains nothing.' + (M === 'log' ? ' It is worked out on prices, not on their logarithms.' : ''));
    d.math('r2');
    d.where([['m', 'average price of the listings' + (x.inMoney ? ', in ' + x.inMoney : '')]]);
    const dof = m.n - m.k - 1;
    d.p('The typical error is how far a listing usually sits from the model.' + (dof > 0 ? ' It pays for every term fitted, so a model with more terms has to earn them.' : ' With so few listings for the terms fitted, it is averaged over the listings alone, which makes it look smaller than it is.'));
    d.math(dof > 0 ? 'rmse' : 'rmse_n');
    d.where([['RMSE', 'typical error, as a root mean square'], dof > 0 && ['k', 'number of terms fitted, ' + m.k]]);

    if(x.good.length){
      const ask = x.asked.length;
      d.h(ask ? 'Fair Price, Gap and Range' : 'Fair Price and Range');
      d.p('The fair price of an item is the price the model gives for its features.', ask && 'The gap is the asking price less the fair price. Below zero, the item asks less than the listings suggest.', ask > 1 && 'Items are ranked by the gap as a share of the fair price, so that a dear item is not favoured for a large gap in money.');
      if(ask){ d.math('gap'); d.where([['F', 'fair price of an item'], ['A', 'its asking price'], ['G', 'gap'], ['Gp', 'gap as a share of the fair price']]); }
      if(M === 'log'){
        d.p('The range is the fair price give or take one typical error, taken here as a percentage because the model is fitted to logarithms.');
        d.math('range_log'); d.where([!ask && ['F', 'fair price of an item'], ['s', 'typical error of the logarithms of the prices' + (dof > 0 ? ', found by the same formula as RMSE' : '')]]);
      } else {
        d.p('The range is the fair price give or take one typical error. It shows how widely real listings scatter around the model. It is not a confidence interval, and it leaves out the uncertainty of the model itself.');
        d.math('range'); if(!ask) d.where([['F', 'fair price of an item']]);
      }
    }
    if(x.used.length > 1 || x.F.length > 1){
      d.h('Listings beside the Line');
      d.p('A figure can show one feature at a time. Every other feature is held at one value, and each listing is moved from its own values to the held ones by the model, keeping its own miss. A listing then sits off the line by ' + (M === 'log' ? 'the same percentage' : 'the same amount') + ' as it misses the model.',
        x.good.length && x.used.length > 1 && 'An item to buy is moved in the same way: its asking price keeps its gap to the model, ' + (M === 'log' ? 'as a percentage.' : 'as an amount.'));
      d.math(M === 'log' ? 'dot_log' : 'dot');
      d.where([['D', 'price at which listing i is drawn'], ['xi', 'its features'], ['xh', 'the same with every other feature held']]);
    }
  }

  /* ── 3. Assumptions ── */
  function assumptions(d, x, R){
    const m = x.m, o = x.o, sk = x.prep.skipped, bent = x.used.filter(f => f.bend), years = x.used.filter(f => f.type === 'year'), named = R.list(x.used.map(f => f.name));
    d.section('Assumptions');
    d.p('The prices in this study rest on the ' + x.many + ' listings, and on the following choices about what they stand for and how a price is made up.');
    d.h('The Listings');
    const why = {}; sk.forEach(q => { (why[q.why] = why[q.why] || []).push(q.row); });
    d.bullets([
      'The ' + x.many + ' listings are taken as a fair sample of the market. The model knows no other price' + (x.n < 15 ? ', and with so few of them a single odd listing moves the answer.' : '.'),
      'A listing far from the others is kept, and pulls the model toward it.',
      sk.length && 'For a blank or unreadable value, ' + R.count(sk.length) + (sk.length === 1 ? ' row is' : ' rows are') + ' left out: ' + R.list(Object.keys(why).map(k => x.brief(k) + ' in ' + (why[k].length === 1 ? 'row ' : 'rows ') + (why[k].length > 6 ? why[k].slice(0, 6).join(', ') + ' and ' + (why[k].length - 6) + ' more' : R.list(why[k].map(String))))) + '.'
    ]);
    d.h('The Model');
    d.bullets([
      { linear: 'Each feature adds a fixed amount to the price (' + named + '), whatever the price is.', ridge: 'Each feature adds a fixed amount to the price (' + named + '), pulled toward zero by a ridge penalty of ' + R.group(m.lambda, 2) + '.' + (m.lambda === 0 ? ' At zero the penalty has no effect, and the model is a plain linear regression.' : ''),
        log: 'Each feature changes the price by a fixed percentage (' + named + '), so an effect is larger in money on a dearer item.', quadratic: 'Each feature adds an amount to the price (' + named + '). ' + (bent.length ? (bent.length === x.used.length ? 'That amount can bend as the feature grows' : 'The amount for ' + R.list(bent.map(f => f.name)) + ' can bend as the feature grows') + ', through a squared term.' : 'No feature here has a squared term, so none of them bends.') }[m.model],
      x.used.length > 1 && 'Effects add up and do not depend on each other: the ' + (x.isLog ? 'percentage' : 'amount') + ' for ' + x.used[0].name + ' is the same at any value of ' + x.used[1].name + '.',
      x.dropped.length && R.list(x.dropped.map(f => f.name)) + (x.dropped.length === 1 ? ' is the same in every listing, so it is' : ' are the same in every listing, so they are') + ' left out of the model.',
      x.few && 'There are ' + x.many + ' listings for ' + x.terms + (x.k === 1 ? ' term' : ' terms') + '. A model with so few listings for each term can follow chance differences between them.'
    ]);
    d.h('Money and Time');
    const negRows = x.prep.X.filter(v => x.F.some(f => f.type === 'year' && v[f.j] < 0)).length;
    d.bullets([
      !o.dated ? 'Every listing is taken as seen in ' + o.year + ', so its price is used as listed.'
        : !x.older ? 'Every listing was seen in ' + o.year + ', so its price is used as listed.'
        : o.inflation > 0 ? 'Older prices are raised to ' + o.year + ' money at ' + R.group(o.inflation * 100, 1) + '% a year from the year each was seen, ' + x.oldest + ' at the earliest. One rate stands for every year and every listing, so a market that moved faster or slower than that is not followed.'
        : 'Prices from ' + x.oldest + ' on are used as listed, with no inflation to raise them to ' + o.year + ' money.',
      years.length && 'Ages are in whole years: the year ' + (o.dated && x.older ? 'a price was seen' : o.year) + ' less the ' + R.list(years.map(f => f.name)) + ' entered. The month is not counted.',
      negRows && many(negRows, 'listing') + (negRows === 1 ? ' carries' : ' carry') + ' a year later than the year ' + (negRows === 1 ? 'its' : 'their') + ' price was seen, which the model reads as an age below zero.'
    ]);
    if(x.items.length){
      const ext = x.good.filter(q => q.out.length), neg = x.good.filter(q => q.neg), floor = x.good.filter(q => !x.isLog && q.fair < m.rmse);
      d.h('The Items to Buy');
      d.bullets([
        x.good.length && !x.exact && (x.isLog ? 'The range around a fair price is one typical error either side, from ' + x.part(x.down) + ' below to ' + x.part(x.up) + ' above.' : 'The range around a fair price is one typical error either side, ' + x.money(m.rmse) + '.' + (floor.length ? ' It stops at zero, which it reaches for ' + (floor.length <= 3 ? x.names(floor) : R.count(floor.length) + ' items') + '.' : '')),
        x.asked.length && 'Asking prices are compared with the model and are not part of it.'
      ].concat(ext.slice(0, 8).map(q => R.cap(q.name) + ' lies outside the listings in ' + R.list(q.out.map(f => f.name + ' (' + x.val(f, q.it.vec[f.j]) + ' against ' + x.span(f) + ')')) + ', so its fair price is an extrapolation.'),
        ext.length > 8 && 'The same holds for ' + many(ext.length - 8, 'more item') + '.',
        neg.length && R.cap(x.names(neg.slice(0, 5))) + (neg.length === 1 ? ' carries' : ' carry') + ' a year after ' + o.year + ', which the model reads as an age below zero.',
        x.lost.length && lostsay(x, R), x.bad.length && badsay(x, R)));
    }
  }
  function lostsay(x, R){ return R.list(x.lost.slice(0, 5).map(q => R.cap(q.name) + ' has no ' + q.it.missing.map(x.brief).join(', ').replace(/, ([^,]*)$/, ' or $1'))) + (x.lost.length > 5 ? ', and ' + many(x.lost.length - 5, 'more item') + ' lack a feature' : '') + ', so ' + (x.lost.length === 1 ? 'it is' : 'they are') + ' not priced.'; }
  function badsay(x, R){ return 'The model gives a price of zero or less for ' + (x.bad.length <= 5 ? x.names(x.bad) : R.count(x.bad.length) + ' items') + ', so ' + (x.bad.length === 1 ? 'it has' : 'they have') + ' no fair price.'; }

  /* ── 4. Input Data ── */
  // A heading's words on lines short enough for a column; a word longer than a line is broken.
  function lines(s, max){
    const out = [''];
    s.split(/\s+/).forEach(w => {
      while(w.length > max + 3){ if(out[out.length - 1]) out.push(''); out[out.length - 1] = w.slice(0, max); w = w.slice(max); out.push(''); }
      const at = out.length - 1;
      if(!out[at]) out[at] = w; else if((out[at] + ' ' + w).length <= max) out[at] += ' ' + w; else out.push(w);
    });
    const kept = out.filter(Boolean);
    return (kept.length > 5 ? kept.slice(0, 4).concat(kept[4].slice(0, max - 1) + '…') : kept).join('\n');
  }
  // How wide a cell's text prints, in points at a table's size.
  function measure(t){ return Math.max.apply(null, String(t).split('\n').map(l => { let s = 0; for(const c of l) s += /[.,:;|'’!il ()\u00a0]/.test(c) ? 0.29 : /[A-Z%MWmw]/.test(c) ? 0.72 : /\d/.test(c) ? 0.64 : 0.57; return s; })) * 8.2; }
  /* A table of as many columns as the reader has features: where they do not
     fit side by side it goes on under the same number, the first column again. */
  const PAGE = 479;
  function sheets(o){
    const w0 = o.cols[0].w, need = o.cols.map((c, j) => j ? Math.max(42, Math.ceil(measure(c.head)), ...o.rows.map(r => Math.ceil(measure(r[j])))) + 2 : w0);
    const parts = []; let part = [], used = w0;
    need.forEach((w, j) => { if(!j) return; if(part.length && used + w + 10 > PAGE){ parts.push(part); part = []; used = w0; } part.push(j); used += w + 10; });
    parts.push(part);
    return { need, parts };
  }
  function spread(d, key, o){
    const { need, parts } = sheets(o), first = o.cols[0], w0 = first.w;
    // Split across, a long table is cut in blocks too: one short enough stays on a page with its caption.
    const rows = [], block = parts.length > 1 ? 22 : o.rows.length;
    for(let k = 0; k < o.rows.length; k += block) rows.push(o.rows.slice(k, k + block));
    rows.forEach((group, g) => parts.forEach((p, i) => {
      const spare = PAGE - w0 - R0(p, j => need[j] + 10), more = Math.min(34, spare / p.length);
      d.table(key, { caption: o.caption, more: i + g > 0, note: i === parts.length - 1 && g === rows.length - 1 ? o.note : '', cols: [first].concat(p.map(j => Object.assign({}, o.cols[j], { w: need[j] + more }))), rows: group.map(r => [r[0]].concat(p.map(j => r[j]))) });
    }));
  }
  const R0 = (a, f) => a.reduce((s, v) => s + f(v), 0);

  function inputs(d, x, R){
    const o = x.o, prep = x.prep, m = x.m;
    d.section('Input Data');
    const heads = x.F.map(f => lines(f.full + (f.type === 'number' && f.unit ? ' (' + f.unit + ')' : ''), 13));
    // A year is given as it was entered; the model's age is that year taken from the year the price was seen.
    const cell = (f, v, year) => f.type === 'bool' ? (v ? 'Yes' : 'No') : f.type === 'year' ? String(+(year - v).toFixed(2)) : x.num(v, 4);
    d.p('The study was run on the inputs below' + (x.cur ? ', with prices in ' + x.cur : '') + '.' + (x.dropped.length ? ' ' + R.list(x.dropped.map(f => f.name)) + (x.dropped.length === 1 ? ' is' : ' are') + ' listed although the model leaves ' + (x.dropped.length === 1 ? 'it' : 'them') + ' out.' : ''));
    d.h('Settings');
    d.pairs([x.what && ['Subject', x.what], ['Modelling approach', MODELS[m.model]], m.model === 'ridge' && ['Ridge penalty (λ)', R.group(m.lambda, 2)],
      [o.dated ? 'Current year' : 'Year of the listings and the items', String(o.year)], x.older && ['Inflation', R.group(o.inflation * 100, 1) + '% a year'], ['Listings used', String(x.n)]]);
    if(x.items.length){
      d.h('Items to Buy');
      d.p('{tab:want} gives each item as it was entered.');
      const get = (q, f) => {
        if(!q.it.incomplete) return cell(f, q.it.vec[f.j], o.year);
        const v = (q.raw.vals || {})[prep.features[f.j].id], s = String(v == null ? '' : v).replace(/,/g, '').trim();
        return f.type === 'bool' ? (v ? 'Yes' : 'No') : s === '' || !isFinite(+s) ? 'missing' : f.type === 'year' ? s : x.num(+s, 4);
      };
      const want = x.items.slice(0, 40);
      spread(d, 'want', { caption: 'Items to buy', cols: [{ head: 'Item', left: true, w: 128 }, { head: 'Asking price' }].concat(heads.map(h => ({ head: h }))),
        rows: want.map(q => [q.full, q.wants > 0 ? x.money(q.wants) : 'none'].concat(x.F.map(f => get(q, f)))),
        note: x.items.length > want.length ? many(x.items.length - want.length, 'more item') + ' entered.' : '' });
    }
    d.h('Listings');
    const page = n => ({ caption: 'Listings', cols: [{ head: 'Row', left: true, w: 28 }, { head: 'Price' }].concat(heads.map(h => ({ head: h })), o.dated ? [{ head: 'Year seen' }] : []),
      rows: x.rows.slice(0, n).map(q => [String(q.row), x.money(q.price)].concat(x.F.map(f => cell(f, prep.X[q.i][f.j], q.year)), o.dated ? [String(q.year)] : [])) });
    let shown = page(30);
    if(sheets(shown).parts.length > 1) shown = page(22);
    const left = x.n - shown.rows.length;
    d.p('{tab:list} gives the ' + (left ? 'first ' + shown.rows.length + ' of the ' + x.n + ' listings' : x.many + ' listings') + ' the model is fitted to, at the prices listed.');
    spread(d, 'list', Object.assign(shown, {
      note: left ? 'The other ' + (left === 1 ? 'listing is' : left + ' listings are') + ' not shown, and ' + (left === 1 ? 'is' : 'are') + ' used in the same way.' : '' }));
    const nums = x.F.filter(f => f.type !== 'bool');
    d.p('{tab:cover} shows what those listings cover. A fair price is best supported for an item inside these limits.');
    d.table('cover', { caption: 'What the listings cover', cols: [{ head: 'Feature', left: true }, { head: 'Lowest' }, { head: 'Average' }, { head: 'Highest' }],
      rows: nums.map(f => [x.head(f), x.num(f.lo), x.num(f.mean, 1), x.num(f.hi)]).concat(x.F.filter(f => f.type === 'bool').map(f => { const n = Math.round(f.mean * x.n); return [f.full, n === x.n ? 'Yes' : 'No', n + ' of ' + x.n + ' Yes', n ? 'Yes' : 'No']; }))
        .concat([['Price' + (x.unit ? ' (' + x.unit + ')' : ''), x.money(Math.min.apply(null, prep.priceToday)), x.money(x.avg), x.money(Math.max.apply(null, prep.priceToday))]]) });
  }

  /* ── 5. Results ── */
  function results(d, x, R, pics){
    const m = x.m, o = x.o, A = x.asked, b = A[0], G = x.good, prices = x.unit ? 'Prices in ' + x.unit + '.' : '';
    d.section('Results');
    d.p('This section gives ' + R.list([G.length && 'the price of each item', 'what each feature is worth', 'the model beside the listings'].filter(Boolean)) + '.' + (x.inMoney ? ' Prices are in ' + x.inMoney + '.' : ''));
    const lead = b || G[0];
    d.metrics([
      b && { label: A.length === 1 ? 'Gap to the fair price' : b.side > 0 ? 'Closest to its fair price' : 'Best value', value: x.pct(b.g), sub: R.cap(b.name.replace(/^the /, '')) + (A.length === 1 || b.side > 0 ? '' : ', against its fair price') },
      lead && { label: 'Fair price', value: tight(x, lead.fair, R), sub: (b ? '' : R.cap(lead.name.replace(/^the /, '')) + ', ') + (x.exact ? 'the model leaves no error' : 'between ' + tight(x, lead.lo, R) + ' and ' + tight(x, lead.hi, R)) },
      !lead && { label: 'Average listing', value: tight(x, x.avg, R), sub: x.inMoney ? 'in ' + x.inMoney : 'as listed' },
      { label: 'Model fit (R²)', value: x.r2 === null ? 'none' : R.group(x.r2, 2), sub: many(x.n, 'listing') + ', ' + many(x.k, 'term') },
      { label: 'Typical error', value: tight(x, m.rmse, R), sub: x.exact ? 'every listing on the model' : x.isLog ? '−' + x.part(x.down) + ' to +' + x.part(x.up) + ' on a typical listing' : x.part(m.rmse / x.avg) + ' of the average listing' }
    ].filter(Boolean));

    if(x.items.length) itemsPart(d, x, R, prices);
    modelPart(d, x, R);
    x.views.forEach((v, i) => figPart(d, x, R, v, i, pics['v' + i]));
    listPart(d, x, R, prices);
  }
  // A key figure has a quarter of the page: a price in the millions goes in short.
  function tight(x, v, R){ return Math.abs(v) >= 1e7 ? x.said(v).replace(/^about /, '') : x.money(v); }

  function itemsPart(d, x, R, prices){
    const A = x.asked, G = x.good;
    d.h('Items to Buy');
    if(!G.length){ d.p(x.lost.length && lostsay(x, R), x.bad.length && badsay(x, R)); return; }
    d.p('{tab:items} sets ' + (A.length ? (A.length === 1 ? 'the asking price' : 'each asking price') + ' beside the fair price' + (x.exact ? '.' : ' and its range.') : 'out the fair price of each item' + (x.exact ? '.' : ' and its range.')));
    const rows = A.concat(G.filter(q => !q.asked)), top = rows.slice(0, 40);
    d.table('items', { caption: 'Asking price and fair price' + (A.length > 1 ? ', the best value first' : ''),
      cols: [{ head: 'Item', left: true }].concat(A.length ? [{ head: 'Asking' }] : [], [{ head: 'Fair price' }], x.exact ? [] : [{ head: 'Range\nfrom' }, { head: 'Range\nto' }], A.length ? [{ head: 'Gap' }, { head: 'Gap\n(%)' }] : []),
      rows: top.map(q => [q.full].concat(A.length ? [q.asked ? x.money(q.ask) : 'none'] : [], [x.money(q.fair)], x.exact ? [] : [x.money(q.lo), x.money(q.hi)], A.length ? (q.asked ? [x.signed(q.gap), x.pct(q.g)] : ['none', 'none']) : [])),
      note: [prices, !x.exact && 'The range is the fair price give or take one typical error.', rows.length > top.length && many(rows.length - top.length, 'more item') + ' priced.'].filter(Boolean).join(' ') });
    const out = [], by = k => A.filter(q => q.where === k), who = a => a.length <= 3 ? x.names(a) : R.count(a.length) + ' items';
    if(A.length && !x.exact){
      const s = [[0, 'inside'], [-1, 'below'], [1, 'above']].map(q => ({ a: by(q[0]), t: q[1] })).filter(q => q.a.length);
      if(A.length === 1) out.push('The asking price is ' + s[0].t + ' the range' + (s[0].t === 'inside' ? ', so the gap is smaller than the typical error.' : '.'));
      else if(s.length === 1) out.push((A.length === 2 ? 'Both asking prices are ' : 'All ' + R.count(A.length) + ' asking prices are ') + s[0].t + ' their ranges' + (s[0].t === 'inside' ? ', so ' + (A.length === 2 ? 'neither' : 'no') + ' gap is as large as the typical error.' : '.'));
      else out.push(R.list(s.map((q, i) => { const one = q.a.length === 1; return (i ? (one ? 'that of ' : 'those of ') : one ? 'The asking price of ' : 'The asking prices of ') + who(q.a) + (one ? ' is ' : ' are ') + q.t + (one ? ' its' : ' their') + (i ? ' own' : one ? ' range' : ' ranges'); })) + '.');
      const e = A.map(q => R.group(q.errs, 1));
      // A gap just short of one error, or just past it, must not read as sitting on it.
      A.forEach((q, i) => { if(Math.abs(q.errs - 1) < 0.05 && Math.abs(q.errs - 1) > 1e-9) e[i] = (q.errs < 1 ? 'just under ' : 'just over ') + '1'; });
      const unit = x.isLog ? 'Counted in typical errors as a share of the price, not in the ' + x.money(x.m.rmse) + ' of money, ' : 'Counted in typical errors, ';
      if(A.length > 1 && A.length <= 4) out.push(unit + 'the gap is ' + (e.every(q => q === e[0]) ? e[0] + ' for each of them.' : R.list(A.map((q, i) => e[i] + ' for ' + q.name)) + '.'));
    }
    const none = G.filter(q => !q.asked);
    if(A.length && none.length) out.push('No asking price is given for ' + who(none) + '.');
    if(!A.length && G.length > 1){ const s = G.slice().sort((p, q) => q.fair - p.fair), a = s[0], z = s[s.length - 1]; if(!x.zero(a.fair - z.fair)) out.push('The highest fair price, that of ' + a.name + ', is ' + x.money(a.fair - z.fair) + ' above the lowest, that of ' + z.name + '.'); }
    d.p(out, x.lost.length && lostsay(x, R), x.bad.length && badsay(x, R));
  }

  function modelPart(d, x, R){
    const m = x.m, isLog = x.isLog, rows = [['Constant', x.num(Math.abs(m.coef.c0) < 1e-6 * (isLog ? 1 : x.avg) ? 0 : m.coef.c0, 4)].concat(isLog ? [''] : [], [''])];
    const w = v => isLog ? x.num(v, 4) : x.signed(v);
    d.h('What Each Feature Is Worth');
    x.used.forEach(f => {
      const t1 = m.terms.findIndex(t => t.j === f.j && t.pow === 1), t2 = m.terms.findIndex(t => t.j === f.j && t.pow === 2);
      rows.push([x.head(f), x.num(f.a, 4)].concat(isLog ? [x.pct2(Math.expm1(f.a))] : [], [w(m.beta[t1 + 1])]));
      if(t2 >= 0) rows.push([x.head(f) + ', squared', x.num(f.q, 4)].concat(isLog ? [''] : [], [w(m.beta[t2 + 1])]));
    });
    d.p('{tab:terms} gives the terms of the model.', m.terms.some(t => t.pow === 2)
      ? 'A weight is the effect of one standard deviation of the column fitted, so weights can be compared across units. For a squared term that column is the square of the feature’s distance from its average. A feature with one therefore has two weights, and neither alone says what the feature is worth.'
      : 'The weight is the effect of one standard deviation of a feature over the listings, so weights can be compared across units.');
    d.table('terms', { caption: 'Terms of the price model', cols: [{ head: 'Term', left: true }, { head: 'Coefficient\n(a unit)' }].concat(isLog ? [{ head: 'Change in price\n(a unit)' }] : [], [{ head: 'Weight' }]), rows,
      note: [isLog ? 'Coefficients and weights are on the natural logarithm of the price' + (x.inMoney ? ', in ' + x.inMoney : '') + '.' : (x.unit ? 'Coefficients and weights in ' + x.unit + '.' : ''), x.dropped.length && R.list(x.dropped.map(f => f.name)) + (x.dropped.length === 1 ? ' is' : ' are') + ' the same in every listing and not in the model.'].filter(Boolean).join(' ') });
    const top = x.rank.slice(0, 4), flat = top.filter(f => !f.bend), bent = top.filter(f => f.bend), out = [];
    if(x.r2 === null) out.push('None of the features changes the price.');
    else if(flat.length) out.push((x.used.length > 1 ? 'With the other features unchanged, ' + R.list(flat.map(f => x.effect(f))) : R.cap(x.effect(flat[0]))) + '.');
    // A bend drawn in a figure below is told there.
    const told = x.hold.label === 'the data average' ? x.views.map(v => v.j) : [];
    bent.filter(f => told.indexOf(f.j) < 0).slice(0, 3).forEach((f, i) => out.push((i ? 'Across ' : x.used.length > 1 ? 'With the other features at the average of the listings, across ' : 'Across ') + f.name + ' the price ' + bendsay(x, f, R, true) + '.'));
    if(x.used.length > 4 && !bent.length) out.push('The other ' + (x.used.length === 5 ? 'feature weighs' : R.count(x.used.length - 4) + ' features weigh') + ' less.');
    d.p(out);
  }

  // Whether the figure moves an item: one of its other features differs from the held value.
  function moved(x, v){ return v.items.some(q => x.used.some(f => f.j !== v.j && Math.abs(q.it.vec[f.j] - x.hold.vec[f.j]) > 1e-9)); }
  function marks(x, v){
    const asks = v.items.some(q => q.ask !== null);
    if(!moved(x, v)) return 'A circle marks the fair price of an item' + (asks ? ', and a diamond its asking price.' : '.');
    return 'Each item is brought to the held values too: its circle is the price the model gives it there, not its fair price' + (asks ? ', and its diamond is the asking price moved with it, keeping the same ' + (x.isLog ? 'percentage gap.' : 'gap.') : '.');
  }
  function figPart(d, x, R, v, i, pic){
    const f = x.F[v.j], others = x.F.filter(q => q.j !== v.j && q.used), held = R.list(others.map(q => x.label(q) + ' ' + x.val(q, x.hold.vec[q.j], 1))), avg = x.hold.label === 'the data average';
    const heldAt = avg ? 'the average of the listings' : 'the values of ' + (x.items.filter(q => q.it.name === x.hold.label)[0] || { name: x.hold.label }).name;
    d.h('Price across ' + x.label(f));
    d.p('{fig:v' + i + '} draws the model across ' + x.label(f) + (others.length ? ', with the other ' + (others.length === 1 ? 'feature' : 'features') + ' held at ' + heldAt : '') + '.',
      !i && (others.length ? 'Each grey dot is a listing brought to the same held values, ' + (x.isLog ? 'so it lies off the line by the same percentage as it misses the model.' : 'so its distance from the line is its miss.') : 'Each grey dot is a listing.'), !i && v.items.length && marks(x, v), !i && !x.exact && 'The shaded band is one typical error either side of the line.');
    d.fig('v' + i, pic, 'Price model across ' + x.head(f) + (held ? '. Held: ' + held : ''));

    // The line, told from the very points drawn.
    const xs = v.xs, L = v.line, n = L.length - 1, at = p => x.val(f, p), out = [], span = Math.max.apply(null, L) - Math.min.apply(null, L);
    if(!f.used) out.push('The line is level, because ' + f.name + ' is the same in every listing and has no part in the model.');
    else if(x.money(L[0]) === x.money(L[n]) && x.zero(span)) out.push('The line is level at ' + x.money(L[0]) + '.');
    else if(span < 0.004 * x.avg) out.push('The line is all but level, at ' + x.money(L[0]) + ' at one end and ' + x.money(L[n]) + ' at the other.');
    else if(f.type === 'bool') out.push('The model gives ' + x.money(L[0]) + ' for a No in ' + f.name + ' and ' + x.money(L[n]) + ' for a Yes.');
    else out.push('The line ' + course(xs, L, f, at, x.money, R) + '.');
    if(f.used && f.type !== 'bool' && (xs[0] < f.lo - 1e-9 || xs[n] > f.hi + 1e-9)) out.push((xs[0] < f.lo - 1e-9 && xs[n] > f.hi + 1e-9 ? 'Below ' + at(f.lo) + ' and above ' + at(f.hi) : xs[n] > f.hi + 1e-9 ? 'Above ' + at(f.hi) : 'Below ' + at(f.lo)) + ' there is no listing, so the line there is an extrapolation.');
    // Where the items sit, from the drawn diamonds; within 1% is on the line.
    const it = v.items.filter(q => q.ask !== null).map(q => ({ name: x.items[q.it.k].name, s: Math.abs(q.ask / q.fair - 1) < 0.01 && Math.abs(q.it.gapPct) < 0.01 ? 0 : q.ask < q.fair ? -1 : 1 })), side = k => it.filter(q => q.s === k);
    if(!i && it.length){
      const s = [[-1, 'below'], [0, 'on'], [1, 'above']].map(q => ({ a: side(q[0]), t: q[1] })).filter(q => q.a.length);
      if(s.length === 1) out.push((it.length === 1 ? 'The diamond lies ' : it.length === 2 ? 'Both diamonds lie ' : 'All ' + R.count(it.length) + ' diamonds lie ') + s[0].t + ' it.');
      else out.push((it.length <= 4 ? R.list(s.map((q, k) => (k ? '' : q.a.length > 1 ? 'The diamonds of ' : 'The diamond of ') + (k ? (q.a.length > 1 ? 'those of ' : 'that of ') : '') + x.names(q.a) + (k ? ' ' : q.a.length > 1 ? ' lie ' : ' lies ') + q.t + ' it')) : 'Of the ' + R.count(it.length) + ' diamonds, ' + R.list(s.map((q, k) => R.count(q.a.length) + (k ? ' ' : q.a.length > 1 ? ' lie ' : ' lies ') + q.t + ' it'))) + '.');
    }
    // The dot furthest off the line, as drawn.
    if(!i && !x.exact){
      const off = v.dots.map((p, k) => { const on = lineAt(v, p.x, x); return { k, y: x.isLog ? p.y / on - 1 : p.y - on }; }), far = off.sort((p, q) => Math.abs(q.y) - Math.abs(p.y))[0];
      out.push('The listing furthest from the line is row ' + x.rows[far.k].row + ', ' + (x.isLog ? x.part(far.y) : x.money(Math.abs(far.y))) + (far.y > 0 ? ' above it' : ' below it') + (f.type === 'bool' ? '.' : ' at ' + at(v.dots[far.k].x) + '.'));
    }
    d.p(out);
  }
  function lineAt(v, q, x){ const h = x.hold.vec.slice(); h[v.j] = q; return x.m.predict(h); }

  function listPart(d, x, R, prices){
    const keep = 20, all = x.n <= 22, top = all ? x.far : x.far.slice(0, keep), dated = x.o.dated && x.older;
    d.h('Listings against the Model');
    d.p('{tab:miss} lists ' + (all ? 'every listing' : 'the ' + keep + ' listings furthest from the model') + ', the largest miss first. A miss above zero is a listing dearer than the model’s price for it.');
    d.table('miss', { caption: 'Listings against the model', cols: [{ head: 'Row', left: true }].concat(dated ? [{ head: 'Year\nseen' }] : [], [{ head: 'Listed' }], x.raised ? [{ head: 'In ' + x.o.year + '\nmoney' }] : [], [{ head: 'Model' }, { head: 'Miss' }, { head: 'Miss\n(%)' }]),
      rows: top.map(q => [String(q.row)].concat(dated ? [String(q.year)] : [], [x.money(q.price)], x.raised ? [x.money(q.today)] : [], [x.money(q.fit), x.signed(q.miss), x.pct(q.share)])),
      note: [prices, !all && 'The other ' + (x.n - keep) + ' listings lie closer to the model.'].filter(Boolean).join(' ') });
    if(x.exact){ d.p('Every listing lies on the model.'); return; }
    const near = x.rows.filter(q => q.near).length, above = x.rows.filter(q => q.miss > 0 && !x.zero(q.miss)).length, below = x.rows.filter(q => q.miss < 0 && !x.zero(q.miss)).length;
    const out = [near === x.n ? 'All ' + x.many + ' listings lie within one typical error of the model.' : 'Of the ' + x.many + ' listings, ' + R.count(near) + (near === 1 ? ' lies' : ' lie') + ' within one typical error of the model.'];
    const level = x.n - above - below;
    out.push('The model’s price is ' + R.list([above && 'below that of ' + R.count(above), below && 'above that of ' + R.count(below), level && 'equal to that of ' + R.count(level)].filter(Boolean)) + '.');
    // Listings of the first and the last year side by side: a market that moved apart from the inflation rate shows there.
    if(dated){
      const of = y => x.rows.filter(q => q.year === y), a = of(x.oldest), z = of(x.newest);
      if(x.newest > x.oldest && a.length > 2 && z.length > 2){
        const mean = g => R.sum(g, q => q.miss) / g.length, p = mean(a), q = mean(z), tell = v => x.money(Math.abs(v)) + (v < 0 ? ' below' : ' above');
        if(Math.max(Math.abs(p), Math.abs(q)) > 0.25 * Math.sqrt(R.sum(x.rows, r => r.miss * r.miss) / x.n) && !x.zero(p) && !x.zero(q)) out.push('On average, the ' + R.count(a.length) + ' listings from ' + x.oldest + ' lie ' + tell(p) + ' the model and the ' + R.count(z.length) + ' from ' + x.newest + ' lie ' + tell(q) + ' it.');
      }
    }
    d.p(out);
  }

  /* ── The figure ──
     The chart on screen, set for paper: the same points (modelAcross), drawn as
     an SVG so its lines and letters stay sharp. Every item is numbered, so it
     can be told apart without its colour. */
  function draw(x, v, R, C){
    const W = 700, f = x.F[v.j], T = 12, txt = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;'), wide = s => measure(s) * T / 8.2;
    const ys = v.line.concat(v.dots.map(p => p.y), ...v.items.map(q => q.ask === null ? [q.fair] : [q.fair, q.ask])), xs = v.xs.concat(v.dots.map(p => p.x));
    const pad = (a, k) => { let lo = Math.min.apply(null, a), hi = Math.max.apply(null, a); const p = (hi - lo) * k || Math.abs(hi) * 0.1 || 1; return [lo - p, hi + p]; };
    const X = f.type === 'bool' ? [-0.35, 1.35] : pad(xs, 0.03), Y = pad(ys, 0.08);
    const steps = (r, n) => { const raw = (r[1] - r[0]) / n, e = Math.pow(10, Math.floor(Math.log10(raw))), s = [1, 2, 2.5, 5, 10].map(k => k * e).find(k => k >= raw), out = []; for(let k = Math.ceil(r[0] / s - 1e-9); k * s <= r[1] + 1e-9 * s; k++) out.push(+(k * s).toPrecision(12)); return { out, s }; };
    // Prices in the tens of millions are drawn in millions or billions.
    const big = Math.max(Math.abs(Y[0]), Math.abs(Y[1])), unit = big >= 1e10 ? [1e9, 'billion'] : big >= 1e7 ? [1e6, 'million'] : [1, ''];
    const yt = steps(Y, 6), xt = f.type === 'bool' ? { out: [0, 1] } : steps(X, 7), dec = s => Math.max(0, Math.min(6, -Math.floor(Math.log10(s) + 1e-9) + (/^2\.?5/.test(String(+(s / Math.pow(10, Math.floor(Math.log10(s)))).toFixed(3))) ? 1 : 0)));
    const ylab = yt.out.map(q => (q < 0 ? '−' : '') + x.o.sym + R.group(Math.abs(q) / unit[0], dec(yt.s / unit[0]))), xlab = xt.out.map(q => f.type === 'bool' ? (q ? 'Yes' : 'No') : R.group(q, dec(xt.s)));
    const left = 34 + Math.max.apply(null, ylab.map(wide)), right = W - 14, topY = 12, H = 330, px = q => left + (q - X[0]) / (X[1] - X[0]) * (right - left), py = q => topY + (Y[1] - q) / (Y[1] - Y[0]) * (H - topY);
    const n1 = q => q.toFixed(1), out = [];
    const line = (a, b, c, e, col, w, more) => '<line x1="' + n1(a) + '" y1="' + n1(b) + '" x2="' + n1(c) + '" y2="' + n1(e) + '" stroke="' + col + '" stroke-width="' + w + '"' + (more || '') + '/>';
    const text = (a, b, s, col, more) => '<text x="' + n1(a) + '" y="' + n1(b) + '" font-size="' + T + '" fill="' + col + '"' + (more || '') + '>' + txt(s) + '</text>';
    yt.out.forEach((q, i) => out.push(line(left, py(q), right, py(q), C.grid, 1), text(left - 7, py(q) + 4, ylab[i], C.text, ' text-anchor="end"')));
    xt.out.forEach((q, i) => out.push(line(px(q), topY, px(q), H, C.grid, 1), text(px(q), H + 18, xlab[i], C.text, ' text-anchor="middle"')));
    const money = [x.o.cur, unit[1], x.inMoney].filter(Boolean).join(', ');
    out.push(text((left + right) / 2, H + 40, trim(x.head(f), 80), C.text, ' text-anchor="middle"'),
      '<text x="0" y="0" transform="translate(13 ' + n1((topY + H) / 2) + ') rotate(-90)" font-size="' + T + '" fill="' + C.text + '" text-anchor="middle">' + txt('Price' + (money ? ' (' + money + ')' : '')) + '</text>');
    v.dots.forEach(p => out.push('<circle cx="' + n1(px(p.x)) + '" cy="' + n1(py(p.y)) + '" r="4.5" fill="' + C.grey + '" fill-opacity="0.6"/>'));
    out.push(line(left, H, right, H, C.axis, 1.4), line(left, topY, left, H, C.axis, 1.4));
    if(!x.exact){
      const cut = q => Math.max(Y[0], Math.min(Y[1], q)), hi = v.line.map(q => cut(x.isLog ? q * (1 + x.up) : q + x.m.rmse)), lo = v.line.map(q => cut(x.isLog ? q * (1 - x.down) : q - x.m.rmse)), pt = (q, i) => n1(px(v.xs[i])) + ',' + n1(py(q));
      out.unshift('<polygon fill="' + C.band + '" points="' + hi.map(pt).concat(lo.map(pt).reverse()).join(' ') + '"/>');
    }
    out.push('<polyline fill="none" stroke="' + C.line + '" stroke-width="3" stroke-linejoin="round" points="' + v.xs.map((q, i) => n1(px(q)) + ',' + n1(py(v.line[i]))).join(' ') + '"/>');
    const put = [], dia = (a, b, s, col) => '<path d="M' + n1(a) + ' ' + n1(b - s) + 'L' + n1(a + s) + ' ' + n1(b) + 'L' + n1(a) + ' ' + n1(b + s) + 'L' + n1(a - s) + ' ' + n1(b) + 'Z" fill="' + col + '" stroke="#ffffff" stroke-width="1.2"/>';
    const dot = (a, b, s, col) => '<circle cx="' + n1(a) + '" cy="' + n1(b) + '" r="' + s + '" fill="' + col + '" stroke="#ffffff" stroke-width="1.2"/>';
    v.items.forEach(q => {
      const c = C.item(q.it.k), a = px(q.x), b = py(q.fair), e = q.ask === null ? null : py(q.ask);
      if(e !== null) out.push(line(a, b, a, e, c, 2, ' stroke-dasharray="3 3"'));
      out.push(dot(a, b, 6, c)); if(e !== null) out.push(dia(a, e, 7.5, c));
      // Its number goes off the far end of its pair, and aside where another number is.
      const down = e !== null && e > b, end = e === null ? b : down ? Math.max(b, e) : Math.min(b, e); let ly = Math.max(topY + 10, Math.min(H - 5, end + (down ? 21 : -12))), lx = a, k = 0;
      while(put.some(p => Math.abs(p[0] - lx) < 13 && Math.abs(p[1] - ly) < 13) && k < 12) { k++; lx = a + (k % 2 ? 1 : -1) * 14 * Math.ceil(k / 2); }
      put.push([lx, ly]);
      out.push('<text x="' + n1(lx) + '" y="' + n1(ly) + '" font-size="12.5" font-weight="bold" fill="' + c + '" text-anchor="middle">' + (q.it.k + 1) + '</text>');
    });
    // The key: entries side by side while they fit.
    const keys = [{ w: 34 + wide('Price model'), g: (a, b) => line(a, b - 4, a + 24, b - 4, C.line, 2.6) + text(a + 31, b, 'Price model', C.text) },
      { w: 18 + wide('Listings'), g: (a, b) => '<circle cx="' + n1(a + 5) + '" cy="' + n1(b - 4) + '" r="4.5" fill="' + C.grey + '" fill-opacity="0.6"/>' + text(a + 15, b, 'Listings', C.text) }];
    if(!x.exact) keys.push({ w: 28 + wide('One typical error'), g: (a, b) => '<rect x="' + n1(a) + '" y="' + n1(b - 10) + '" width="20" height="12" fill="' + C.band + '"/>' + text(a + 27, b, 'One typical error', C.text) });
    const there = moved(x, v), dotIs = there ? 'Item at held values' : 'Fair price', diaIs = there ? 'Its asking price, moved' : 'Asking price';
    if(v.items.length) keys.push({ w: 18 + wide(dotIs), g: (a, b) => dot(a + 6, b - 4, 5, C.grey) + text(a + 16, b, dotIs, C.text) });
    if(v.items.some(q => q.ask !== null)) keys.push({ w: 18 + wide(diaIs), g: (a, b) => dia(a + 6, b - 4, 6, C.grey) + text(a + 16, b, diaIs, C.text) });
    const shown = v.items.slice(0, 14);
    shown.forEach((q, i) => { const s = (q.it.k + 1) + '  ' + trim(x.items[q.it.k].full, 90); keys.push({ br: !i, w: wide(s) + 6, g: (a, b) => '<text x="' + n1(a) + '" y="' + n1(b) + '" font-size="' + T + '" font-weight="bold" fill="' + C.item(q.it.k) + '">' + (q.it.k + 1) + '</text>' + text(a + (q.it.k > 8 ? 20 : 13), b, trim(x.items[q.it.k].full, 90), C.text) }); });
    if(v.items.length > shown.length) keys.push({ w: 200, g: (a, b) => text(a, b, 'and ' + (v.items.length - shown.length) + ' more items', C.text) });
    let kx = left, ky = H + 66;
    keys.forEach(q => { if(kx > left && (q.br || kx + q.w > W)){ kx = left; ky += 19; } out.push(q.g(kx, ky)); kx += q.w + 20; });
    const pic = R.vector('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + W + ' ' + (ky + 10) + '">' + out.join('') + '</svg>');
    pic.svg = pic.svg.replace(/<svg /, '<svg width="' + pic.w + '" height="' + pic.h + '" ');   // its own size, for whoever draws it alone
    return pic;
  }
  function trim(s, n){ return s.length > n ? s.slice(0, n - 1).trim() + '…' : s; }

  function pictures(x, R){
    return R.stage(700, { any: 10 }, () => {
      const css = getComputedStyle(document.body), get = k => css.getPropertyValue(k).trim();
      const C = { text: '#44506A', grid: '#E3E8F1', axis: '#5C6B8A', band: '#D9E6FA', grey: get('--muted') || '#5C6B8A', line: get('--accent-strong') || '#0052CC', item: k => global.SharedPalette.at(k) };
      const out = {}; x.views.forEach((v, i) => { out['v' + i] = draw(x, v, R, C); });
      return out;
    });
  }

  function write(d, input, R){
    const x = facts(input, R), G = x.good;
    DEF.disclaimer = G.length ? OWN.priced : OWN.model;
    x.pct2 = v => (v < 0 ? '−' : '+') + R.group(Math.abs(100 * v), Math.abs(100 * v) < 0.1 ? 4 : 2) + '%';
    d.cover({ title: 'Fair Price Study', subtitle: (x.what ? x.what + ': ' : '') + (G.length ? (G.length === 1 ? 'one item' : R.count(G.length) + ' items') + ' priced from ' : 'a price model from ') + x.many + ' listings', of: ['Model', MODELS[x.m.model]] });
    summary(d, x, R);
    methodology(d, x, R);
    assumptions(d, x, R);
    inputs(d, x, R);
    results(d, x, R, pictures(x, R));
  }
})(window);
