/* The downloaded report in English: its sentences, headings and table labels. Every figure in it comes from
   report-facts.js, which is loaded first and names each one. How a report is written: _ref/report-guide.md. */
(function(global){
  'use strict';
  var F = global.PvgReport, NAME = { G: 'Gabung Harta', P: 'Pisah Harta' }, EVEN = 1000;
  var UNIT = { '': '', M: ' million', B: ' billion', T: ' trillion' };

  function write(d, input, R){
    var x = F.facts(input), W = x.sweep, why = x.why, P = x.ptkp, only = x.pay.only, JDIH = 'https://jdih.kemenkeu.go.id/dok/';
    d.source('pph', 'Republic of Indonesia, *Undang-Undang Nomor 7 Tahun 1983 tentang Pajak Penghasilan* (Income Tax Law), as amended.', JDIH + 'uu-7-tahun-1983');
    d.source('hpp', 'Republic of Indonesia, *Undang-Undang Nomor 7 Tahun 2021 tentang Harmonisasi Peraturan Perpajakan* (Harmonised Tax Law).', JDIH + 'uu-7-tahun-2021');
    d.source('ptkp', 'Ministry of Finance, *Peraturan Menteri Keuangan Nomor 101/PMK.010/2016 tentang Penyesuaian Besarnya Penghasilan Tidak Kena Pajak* (tax-free allowances).', JDIH + '101-pmk-010-2016');
    d.source('bj', 'Ministry of Finance, *Peraturan Menteri Keuangan Nomor 168 Tahun 2023*, Pasal 10 (income tax withheld from employees, with biaya jabatan).', JDIH + 'pmk-168-tahun-2023');
    var other = { G: 'P', P: 'G' }, both = !only;
    // Money: in full, as a sentence says it, and with "about" where that rounded it.
    function full(v){ return 'Rp ' + R.group(Math.round(v)); }
    function rp(v){ var s = F.scale(v); return 'Rp ' + R.group(s.v, s.d) + UNIT[s.unit]; }
    function ab(v){ return (F.scale(v).exact ? '' : 'about ') + rp(v); }
    function at(t){ return 'about ' + rp(Math.round(t.at / 1e6) * 1e6); }
    // A salary read off the sweep, to the nearest million; a saving under a million to the nearest thousand.
    function sal(v){ return (v === W.lo || v === W.hi ? '' : 'about ') + rp(Math.round(v / 1e6) * 1e6); }
    function big(v){ return v < 1e6 ? 'about ' + rp(Math.round(v / 1e3) * 1e3) : ab(v); }
    function rate(r){ return R.group(100 * r, 2) + '%'; }
    function pc(r){ return R.group(100 * r, 2).replace(/\.?0+$/, '') + '%'; }
    function part(r){ return r > 0 && r < 0.0005 ? 'under 0.1%' : r > 0.9995 && r < 1 ? 'over 99.9%' : R.group(100 * r, 1).replace(/\.0$/, '') + '%'; }
    function share(r){ return r > 0 && r < 0.0005 ? 'under 0.1%' : R.pct(r); }
    var RANGE = 'from ' + rp(W.lo) + ' to ' + rp(W.hi) + ' a year';
    var KIDS = x.n ? 'with ' + R.count(x.n) + (x.n === 1 ? ' dependant' : ' dependants') : 'without dependants';
    var split = both ? 'the wife’s share of it kept at ' + part(x.pay.share) : '';
    var pays = only === 'h' ? 'the husband earns ' + ab(x.pay.h) + ' a year and the wife has no salary'
      : only === 'w' ? 'the wife earns ' + ab(x.pay.w) + ' a year and the husband has no salary'
      : x.pay.equal || rp(x.pay.h) === rp(x.pay.w) ? 'the husband and the wife each earn ' + ab(x.pay.h) + ' a year'
      : 'the husband earns ' + ab(x.pay.h) + ' a year and the wife ' + ab(x.pay.w);
    var idle = why.idleW > 0 ? 'w' : why.idleH > 0 ? 'h' : null;
    var untaxed = { G: x.net.all - x.G.pkp, P: x.net.all - x.P.pkp };
    var one = why.oneRate !== null ? pc(why.oneRate) : '';

    d.cover({ title: 'PPh 21 for a Married Couple', subtitle: 'Gabung Harta or Pisah Harta on ' + rp(x.pay.all) + ' a year',
              of: ['Household', only === 'h' ? 'One salary, the husband’s, ' + KIDS : only === 'w' ? 'One salary, the wife’s, ' + KIDS : 'Husband ' + rp(x.pay.h) + ' a year, wife ' + rp(x.pay.w) + ', ' + KIDS] });

    /* ── 1 ── */
    d.section('Executive Summary');
    d.p('A married couple in Indonesia files its income tax in one of two ways: one return for the family, called Gabung Harta, or a return from each spouse, called Pisah Harta.',
        'This study takes a couple ' + KIDS + ' in which ' + pays + ', and works out which way leaves them with less tax to pay.');
    d.p(answer());
    d.p(reason());
    d.p(across());
    d.p('The figures are for a full year of salary, with no other income.',
        x.net.w > 0 && both && 'Those for Gabung Harta also rest on the wife having one employer, in a job unconnected with any business or practice of her husband or another family member. Otherwise her salary would be added to his.',
        only === 'w' && x.net.w > 0 && 'Those for Gabung Harta take it that the wife’s employer applies her own allowance. It may apply a larger one if she shows that her husband has no income.',
        (P.edited.any || x.bandsEdited) && 'The ' + ownRules() + ' are the ones entered for this study, not those in the law.',
        '{sec:Assumptions} sets out the rest, and {sec:Results} has the full figures.');

    function ownRules(){ return P.edited.any && x.bandsEdited ? 'allowances and tax brackets' : P.edited.any ? 'allowances' : 'tax brackets'; }
    function answer(){
      if(x.nil) return 'Neither does, since no tax is due either way.';
      if(x.way === 'same') return 'Neither does. The tax is ' + ab(x.G.tax) + ' a year both ways.';
      var o = other[x.way], cheap = x[x.way].tax, dear = x[o].tax;
      if(cheap < 0.5) return NAME[x.way] + ' does. It leaves no tax to pay, where ' + NAME[o] + ' takes ' + ab(dear) + ' a year.';
      if(x.slight) return NAME[x.way] + ' does, but the two are almost level: the difference is ' + ab(x.save) + ' a year, or ' + share(x.part) + ' of the tax.';
      return NAME[x.way] + ' does, by ' + ab(x.save) + ' a year. That is ' + share(x.part) + ' less tax than under ' + NAME[o] + '.';
    }
    function reason(){
      var L = why.ladder, A = why.allowance;
      if(x.nil) return x.net.all < 0.5 ? 'Deductions take up the whole of ' + (both ? 'both salaries' : 'the salary') + ', so there is no income left to tax.' : x.net.h <= P.K && x.net.w <= P.TK && x.net.all <= P.KI ? 'The couple’s net income is ' + ab(x.net.all) + ' a year, which the tax-free allowance (PTKP) covers whichever way they file.'
        : why.oneRate === 0 ? 'What is left after the tax-free allowances (PTKP) falls in a bracket taxed at 0%.' : 'The deductions and the tax-free allowances (PTKP) leave nothing to tax.';
      if(x.way === 'same'){
        if(only === 'h') return 'With no salary of the wife’s to combine, both ways tax the husband’s income alone, and with the same tax-free allowance (PTKP) of ' + ab(P.K) + '.';
        if(x.net.w <= 0) return 'Deductions take up the whole of the wife’s salary, so there is no income of hers to combine. Both ways tax the husband’s income alone, with the same tax-free allowance (PTKP) of ' + ab(P.K) + '.';
        if(Math.abs(L) < EVEN && Math.abs(A) < EVEN) return !idle && !why.gap && one ? 'Each spouse uses the whole of their tax-free allowance (PTKP) either way, and everything above it is taxed at ' + one + '. One sum on the combined income then comes to the same as two separate ones.'
          : 'Neither the tax-free allowances (PTKP) nor the brackets favour one way at these salaries.';
        return 'Two effects cancel out. Gabung Harta goes through the lower brackets twice, while Pisah Harta leaves more of the income untaxed, and here the two are worth the same.';
      }
      if(x.way === 'G'){
        if(L >= EVEN) return ['Pisah Harta works its tax out on the couple’s combined income, which climbs a single set of tax brackets. Under Gabung Harta the wife’s salary is taxed on its own, so it starts again from the first bracket.',
          A <= -EVEN && 'Gabung Harta also leaves more of the income untaxed, with the allowances entered here.', A >= EVEN && 'Part of that advantage is lost, since the allowances entered here leave more of the income untaxed under Pisah Harta.'].filter(Boolean).join(' ');
        return 'The difference lies in the tax-free allowances (PTKP) entered here. Gabung Harta leaves ' + ab(untaxed.G) + ' of the couple’s income untaxed, and Pisah Harta ' + ab(untaxed.P) + '.';
      }
      if(idle && !why.gap && A >= EVEN){
        var her = idle === 'w', it = her ? P.TK : P.K, net = her ? x.net.w : x.net.h;
        if(net <= 0) return (her ? 'The wife has no income left to tax, so her' : 'The husband has no income, so his') + ' tax-free allowance (PTKP) of ' + ab(it) + ' goes unused under Gabung Harta, where ' + (her ? 'his income' : 'her salary') + ' is taxed with ' + (her ? 'his' : 'her') + ' own allowance alone. Pisah Harta sets the couple’s whole allowance against ' + (her ? 'his income' : 'her salary') + '.';
        return (her ? 'The wife’s' : 'The husband’s') + ' net income, ' + ab(net) + ' a year, is less than ' + (her ? 'her' : 'his') + ' own tax-free allowance (PTKP) of ' + ab(it) + '. Under Gabung Harta the rest of that allowance goes unused. Pisah Harta works the tax out on the couple’s combined income, where it shelters some of the ' + (her ? 'husband’s' : 'wife’s') + ' salary as well.';
      }
      if(A >= EVEN) return 'The difference lies in the tax-free allowances (PTKP) entered here. Pisah Harta leaves ' + ab(untaxed.P) + ' of the couple’s income untaxed, and Gabung Harta ' + ab(untaxed.G) + '.' +
        (L >= EVEN ? ' That outweighs the lower brackets, which Gabung Harta goes through twice.' : '');
      return 'Some of the brackets entered here have a lower rate than the one before, so one sum on the couple’s combined income comes to less tax than two separate sums do.';
    }
    // What becomes of the answer at other salaries.
    function growth(way){
      var m = way && W.most[way], who = (W.here === 'in' ? 'The' : 'Within that range, the') + ' saving' + (x.way === way && !W.twoWays ? '' : ' with ' + NAME[way]);
      if(!m) return '';
      if(m.holds && W.here === 'in' && x.way === way && x.pay.all >= m.at) return who + ' no longer grows at this salary: it is level at ' + big(m.max) + ' a year from ' + sal(m.at) + ' of household salary to ' + rp(W.hi) + '.';
      if(m.holds) return who + (m.grows ? ' grows to ' : ' settles at ') + big(m.max) + ' a year, which it reaches at a household salary of ' + sal(m.at) + ', and stays there up to ' + rp(W.hi) + '.';
      return who + ' is largest, ' + big(m.max) + ' a year, at ' + (m.last ? 'the top of that range.' : 'a household salary of ' + sal(m.at) + '.');
    }
    function across(){
      var Z = W.zones, kept = both ? 'With the salary split in the same way, ' : '';
      if(!Z.length) return only === 'h' ? 'That holds at every salary ' + RANGE + ': while the wife has no salary, the choice makes no difference to the tax.' : R.cap(kept + 'the two ways stay level at every household salary ' + RANGE + '.');
      var a = Z[0], A = NAME[a.way], main = W.zone && W.zone.way, S = x.pay.all;
      if(Z.length === 1) return [R.cap(kept + (a.gaps ? A + ' is never the dearer way at a household salary ' + RANGE + '.'
          : a.last < W.hi && a.first === W.lo ? A + ' costs less at every household salary from ' + rp(W.lo) + ' to ' + sal(a.last) + ' a year. Above that the two are level.'
          : a.last < W.hi ? A + ' costs less only at ' + (a.last - a.first < 1e6 ? 'a household salary of ' + sal(a.first) : 'household salaries ' + (W.level ? 'above ' + sal(W.level.to) + ' and up to ' : 'from ' + sal(a.first) + ' to ') + sal(a.last)) + ' a year. At every other salary ' + RANGE + ' the two are level.'
          : A + ' costs less at every household salary ' + (W.level ? 'above ' + sal(W.level.to) + ' and up to ' : 'from ' + rp(a.first) + ' to ') + rp(a.last) + ' a year.' + (W.level ? ' Below that ' + (W.level.nil ? 'neither way leaves any tax to pay.' : 'the two are level.') : ''))), growth(a.way)].join(' ');
      if(Z.length === 2){
        // Where the two are level between the turns, below ends at lo and above starts at hi.
        var t = W.turns[0], b = Z[1], B = NAME[b.way], lo = t.level ? t.lo : t.at, hi = t.level || t.at, m6 = function(v){ return 'about ' + rp(Math.round(v / 1e6) * 1e6); }, place, says;
        if(W.minor === a.way){ lo = hi; says = 'the two hardly differ below ' + m6(hi) + ' a year, where ' + A + ' saves ' + big(W.most[a.way].max) + ' at most. Above that, ' + B + ' costs less' + (b.ties ? ' or the same' : '') + '.'; }
        else if(W.minor === b.way){ hi = lo; says = A + ' costs less' + (a.ties ? ' or the same' : '') + ' below ' + m6(lo) + ' a year. Above that the two hardly differ, and ' + B + ' saves ' + big(W.most[b.way].max) + ' at most' + (W.here === 'above' ? ' up to ' + rp(W.hi) : '') + '.'; }
        else says = A + ' costs less' + (a.ties ? ' or the same' : '') + ' below ' + m6(lo) + ' a year, and ' + B + (b.ties ? ' costs less or the same' : '') + ' above ' + (t.level ? m6(hi) + '. In between the two are level.' : 'it.');
        if(W.near){
          var off = Math.abs(t.at - S);
          place = 'This household is close to that point' + (x.way === (S < t.at ? t.from : t.to) && off >= 1e6 ? ', and ' + m6(off) + (t.at < S ? ' less' : ' more') + ' in salary a year would reverse the answer.' : '.');
        } else place = Math.abs(S - hi) < 5e5 ? 'This household is at that point.' : lo !== hi && S >= lo && S <= hi ? 'This household is in between.' : 'This household is ' + (S > 1.5 * hi || S < 0.67 * lo ? 'well ' : '') + (S > hi ? 'above ' : 'below ') + (lo !== hi ? 'both of those points.' : 'that point.');
        return ['The answer depends on how much the couple earns.', R.cap(kept + says), place, main !== W.minor && growth(main)].filter(Boolean).join(' ');
      }
      // One sentence for the first stretch, one for each level spell, and one for each run of changes between them.
      var T = W.turns, told = [], run = [];
      var costs = function(z){ return NAME[z.way] + (z.gaps ? ' costs the same or less' : ' costs less'); };
      var far = function(t){ return t.level ? sal(t.lo) : at(t); };
      function close(){
        if(run.length === 1) told.push(run[0].t ? 'From there ' + costs(run[0].z) + ' up to ' + far(run[0].t) + '.' : 'Above that, ' + costs(run[0].z) + '.');
        else if(run.length) told.push('From there ' + run.map(function(q, i){
          return (i === 0 ? costs(q.z) : (i < run.length - 1 ? ', then ' : run.length > 2 ? ', and ' : ', and then ') + NAME[q.z.way] + (q.z.gaps ? ', the same or less,' : '')) + (q.t ? ' up to ' + far(q.t) : ' above that'); }).join('') + '.');
        run = [];
      }
      told.push(costs(Z[0]) + (W.level ? ' between ' + sal(W.level.to) + ' and ' : ' up to ') + far(T[0]) + '.');
      Z.slice(1).forEach(function(z, i){
        if(T[i].level){ close(); told.push('The two are then level up to ' + sal(T[i].level) + '.'); }
        run.push({ z: z, t: T[i + 1] });
      });
      close();
      if(kept) told[0] = kept + told[0];
      return ['The cheaper way changes ' + (T.length === 2 ? 'twice' : R.count(T.length) + ' times') + ' as the household salary rises ' + RANGE + '.', told.join(' '), growth(main)].filter(Boolean).join(' ');
    }

    /* ── 2 ── */
    d.section('Methodology');
    d.p('The study works out the tax on the same ' + (both ? 'two salaries' : 'salary') + ' twice, once for each way the law allows, and compares the two totals.');
    d.h('Two ways to tax a couple');
    d.p('Article 8 of the Income Tax Law (UU PPh Pasal 8) sets out both {ref:pph}. Each starts from net income, takes off a tax-free allowance (PTKP), rounds what is left down to whole thousands of rupiah, and taxes that amount, the taxable income (PKP), in brackets.');
    if(only === 'h'){
      d.p('Gabung Harta is one return for the family, filed by the husband with the allowance of a married man, K/n. Pisah Harta adds the net income of the two spouses together. The wife has none here, so the same allowance applies and both ways come down to one formula.');
      d.math('single');
      d.where([['TG', 'tax for the year under Gabung Harta'], ['TP', 'tax for the year under Pisah Harta'], ['T', 'the tax brackets, applied to taxable income'], ['NH', 'the husband’s net income'], ['PK', 'the husband’s allowance, K/n'], ['floor', 'rounded down to whole thousands of rupiah, never below nil']]);
    } else {
      d.p('Gabung Harta is one return for the family, filed by the husband. His income is taxed with the allowance of a married man, K/n. The wife’s salary is taxed by her employer with her own allowance, TK/0, and that tax is final (Pasal 8 ayat 1). The two are taxed apart, and each goes through the brackets from the start.');
      d.math('gabung');
      d.p('Pisah Harta is a return from each spouse, but the tax is worked out on their combined net income with the couple’s allowance, K/I/n (Pasal 8 ayat 3). There is one sum, and it goes through the brackets once.');
      d.math('pisah');
      d.p('The names therefore run against intuition: Gabung means joined and Pisah means apart, yet it is Pisah Harta that taxes the two incomes as one.');
      d.p('Under Pisah Harta the one tax is then shared between the spouses by net income. That settles what each of them owes and leaves the total as it is.');
      d.math('share');
      d.where([['TG', 'tax for the year under Gabung Harta'], ['TP', 'tax for the year under Pisah Harta'], ['TPH', 'the husband’s part of it'], ['TPW', 'the wife’s part of it'], ['T', 'the tax brackets, applied to taxable income'], ['floor', 'rounded down to whole thousands of rupiah, never below nil'],
               ['NH', 'the husband’s net income'], ['NW', 'the wife’s net income'], ['PK', 'the husband’s allowance, K/n'], ['PTK', 'the wife’s own allowance, TK/0'], ['PKI', 'the couple’s allowance, K/I/n']]);
    }
    d.h('Net income');
    var h1 = only === 'h' ? '_h' : '', ded = x.ded.any;
    if(!x.bj.on && !ded) d.p('Nothing is deducted in this study, so net income is the gross salary.');
    else {
      d.p('Net income is ' + (both ? 'each spouse’s' : 'the') + ' gross salary less ' + (x.bj.on ? 'biaya jabatan, the deduction for the cost of holding a job {ref:bj}' + (ded ? ', and less any other deductions' : '') : 'the deductions entered') + '. It never goes below nil.');
      d.math('net_' + (x.bj.on ? 'j' : '') + (ded ? 'd' : '') + h1);
      if(x.bj.on){ d.p('Biaya jabatan is a share of gross salary with a ceiling' + (both ? ', worked out for each spouse from their own salary.' : '.')); d.math('jabatan' + h1); }
      d.where([['GH', 'the husband’s gross salary'], !h1 && ['GW', 'the wife’s gross salary'], x.bj.on && ['JH', 'the husband’s biaya jabatan'], x.bj.on && !h1 && ['JW', 'the wife’s biaya jabatan'], ded && ['DH', 'the husband’s other deductions'], ded && !h1 && ['DW', 'the wife’s other deductions'],
               x.bj.on && ['beta', 'the share of gross salary, ' + pc(x.bj.rate)], x.bj.on && ['Jmax', 'the ceiling, ' + full(x.bj.cap) + ' a year for each employee']]);
    }
    d.h('Tax-free allowance (PTKP)');
    var none = x.n ? '' : '_none';
    d.p('The allowance is built from a base amount, an addition for being married' + (x.n ? ' and one for each dependant' : '') + (h1 ? '.' : '. The couple’s allowance under Pisah Harta has a further addition for the wife, which counts only when she has net income.'));
    d.math((h1 ? 'ptkp_h' : 'ptkp_g') + none);
    if(!h1) d.math('ptkp_p' + none);
    d.where([['B', 'the base, ' + full(P.base)], ['K', 'added if married, ' + full(P.married)], !h1 && ['I', 'added when the wife’s income is combined, ' + full(P.spouse)], x.n && ['C', 'added for each dependant, ' + full(P.each)], x.n && ['n', 'dependants, ' + R.count(x.n) + ' here']]);
    d.p(!h1 && P.spouse === P.base && !why.gap && 'The addition for the wife equals the base, so the couple’s allowance under Pisah Harta is the same as the two allowances under Gabung Harta together.');
    d.h('Tax brackets');
    d.p('Each rate applies only to the part of taxable income that lies inside its bracket, so moving into a higher bracket leaves the tax on the income below it unchanged.');
    d.math('brackets');
    d.where([['x', 'taxable income'], ['r', 'the rate of bracket k'], ['L', 'the upper limit of bracket k'], ['m', 'the number of brackets, ' + R.count(x.bands.length)]]);
    d.h('Comparing the two');
    d.p('The saving is the difference between the two totals. Above nil Gabung Harta costs less, below nil Pisah Harta.');
    d.math('saving');
    d.where([['S', 'the saving with Gabung Harta']]);
    d.p('The same sums are done at every million rupiah of household salary ' + RANGE + '. There the taxable income is not rounded.', W.zones.length > 0 && 'The largest saving' + (W.turns.length ? ' and the salary at which the cheaper way changes are' : ' is') + ' read from these.', 'Two totals less than ' + full(EVEN) + ' apart count as the same.');

    /* ── 3 ── */
    d.section('Assumptions');
    d.p('The points below apply to this household and shape its figures.');
    d.h('Income and deductions');
    d.bullets([
      'Only salary is taxed: ' + full(x.pay.all) + ' a year for the household. Other income, and income taxed at a final rate, are left out.',
      'The tax is that of a whole year. What an employer withholds each month, and what is left to pay or refund when a return is filed, are not modelled.',
      x.bj.on && x.pay.all > 0 && (both ? 'Both spouses are employees, so biaya jabatan comes off each salary: ' + (Math.abs(x.bj.h - x.bj.w) < 1 ? full(x.bj.h) + ' each.' : full(x.bj.h) + ' for the husband and ' + full(x.bj.w) + ' for the wife.') : 'The ' + (only === 'h' ? 'husband' : 'wife') + ' is an employee, so biaya jabatan comes off the salary first: ' + full(only === 'h' ? x.bj.h : x.bj.w) + '.'),
      !x.bj.on && ded && 'Biaya jabatan is not worked out separately. The deductions entered are taken to include it.',
      !x.bj.on && !ded && 'Biaya jabatan is left out, and no other deduction was entered.',
      ded && (x.mode === 'total' && both ? 'The ' + (x.bj.on ? 'other ' : '') + 'deductions of ' + full(x.ded.all) + ' are shared in proportion to salary: ' + full(x.ded.inH) + ' for the husband and ' + full(x.ded.inW) + ' for the wife.' : 'The ' + (x.bj.on ? 'other ' : '') + 'deductions are taken as entered, whatever the rules allow for each kind.'),
      x.ded.cut && 'A deduction counts only as far as the salary it comes off. ' + R.list([x.ded.inH - x.ded.h > 0.5 && full(x.ded.inH - x.ded.h) + ' entered for the husband', x.ded.inW - x.ded.w > 0.5 && full(x.ded.inW - x.ded.w) + ' entered for the wife'].filter(Boolean)) + ' had no salary left to come off.'
    ]);
    d.h('Gabung Harta');
    d.bullets([
      only !== 'h' && 'The wife’s salary comes from one employer, and her job is unconnected with any business or practice of her husband or another family member, which is what makes the tax her employer withholds final.',
      only === 'w' && 'Her employer applies her own allowance, TK/0. It may use the allowance for a married taxpayer if she shows that her husband has no income' + (x.G.tax > 0.5 ? ', and the tax under Gabung Harta would then be lower.' : '.'),
      only !== 'w' && 'The husband’s allowance is ' + full(P.K) + ' (' + x.code.K + ')' + (only === 'h' ? '.' : ', and the wife’s ' + full(P.TK) + ' (TK/0).' + (x.n ? ' Dependants count in his alone.' : ''))
    ]);
    d.h('Pisah Harta');
    d.bullets([
      'A couple with a written separation of property (PH) and a wife who chooses to file on her own (MT) are taxed alike. Whether this couple may file either way is not examined.',
      'The couple’s allowance is ' + full(P.KI) + ' (' + x.code.KI + ')' + (x.net.w > 0 ? ', set against ' + full(x.net.all) + ' of combined net income.' : '. It has no addition for the wife, who has no net income.')
    ]);
    d.h('Allowances and rates');
    d.bullets([
      P.edited.any ? 'The allowances are the amounts entered for this study. The law’s own are in {sec:Input Data}.' : 'The allowances are the statutory ones {ref:ptkp}.',
      x.bandsEdited ? 'The tax brackets are the ones entered for this study, not the statutory ones.' : 'The tax brackets are the statutory ones (Pasal 17) {ref:pph,hpp}.',
      x.n === 3 && 'Three dependants is the most the allowance counts.'
    ]);

    /* ── 4 ── */
    d.section('Input Data');
    d.p('These are the figures the study was made with, in rupiah a year.');
    d.h('Household');
    d.pairs([['Dependants', x.n ? String(x.n) : 'None'], ['Household gross salary', full(x.pay.all)], ['Husband’s gross salary', only === 'w' ? 'None' : full(x.pay.h)], ['Wife’s gross salary', only === 'h' ? 'None' : full(x.pay.w) + (both ? ' (' + part(x.pay.share) + ' of the household)' : '')],
             ['Biaya jabatan', x.bj.on ? pc(x.bj.rate) + ' of each gross salary, at most ' + full(x.bj.cap) : 'Not worked out separately'],
             ded && x.mode === 'total' && [x.bj.on ? 'Other deductions, both spouses' : 'Deductions, both spouses', full(x.ded.all)],
             ded && x.mode !== 'total' && x.ded.inH > 0 && [x.bj.on ? 'Husband’s other deductions' : 'Husband’s deductions', full(x.ded.inH)],
             ded && x.mode !== 'total' && x.ded.inW > 0 && [x.bj.on ? 'Wife’s other deductions' : 'Wife’s deductions', full(x.ded.inW)]]);
    d.h('Tax-free allowance (PTKP)');
    function ptkp(k){ return full(P[k]) + (P.edited[k] ? ' (in the law, ' + full(P.law[k]) + ')' : ''); }
    d.pairs([['Base, for each taxpayer', ptkp('base')], ['Added if married', ptkp('married')], !h1 && ['Added when the wife’s income is combined', ptkp('spouse')], x.n && ['Added for each dependant', ptkp('each')]]);
    d.h('Tax brackets');
    d.p('{tab:rates} gives the rate on each part of taxable income' + (x.bandsEdited ? ', as entered for this study.' : '.'));
    function band(b){ return b.to == null ? (b.from ? 'Above ' + full(b.from) : 'All taxable income') : b.from ? full(b.from) + ' to ' + full(b.to) : 'Up to ' + full(b.to); }
    d.table('rates', { caption: 'Tax brackets', cols: [{ head: 'Taxable income (PKP)', left: true }, { head: 'Rate' }], rows: x.bands.map(function(b){ return [band(b), pc(b.rate)]; }) });

    /* ── 5 ── */
    d.section('Results');
    d.h('Tax for this household');
    d.metrics([{ label: 'Gabung Harta', value: full(x.G.tax), sub: rate(x.G.rate) + ' of gross salary' }, { label: 'Pisah Harta', value: full(x.P.tax), sub: rate(x.P.rate) + ' of gross salary' },
               { label: x.way === 'same' ? 'Difference' : NAME[x.way] + ' saves', value: full(x.save), sub: x.way === 'same' ? 'a year' : 'a year, ' + share(x.part) + ' less tax' }]);
    var line = function(name, h, w, all, pair){ return [name].concat(only === 'h' ? [h, pair] : [h, w, all, pair]); }, less = function(v){ return v >= 0.5 ? '−' + R.group(Math.round(v)) : '0'; }, n0 = function(v){ return R.group(Math.round(v)); };
    d.p('{tab:work} works the tax out step by step, once for each way.');
    d.table('work', { caption: 'From gross salary to tax, in rupiah a year', cols: [{ head: '', left: true }].concat(only === 'h' ? [{ head: 'Gabung Harta' }, { head: 'Pisah Harta' }] : [{ head: 'Gabung Harta:\nhusband' }, { head: 'Gabung Harta:\nwife' }, { head: 'Gabung Harta:\nboth' }, { head: 'Pisah Harta:\ncombined' }]), total: 1, rows: [
      line('Gross salary', n0(x.pay.h), n0(x.pay.w), n0(x.pay.all), n0(x.pay.all)),
      x.bj.on && line('Biaya jabatan', less(x.bj.h), less(x.bj.w), less(x.bj.h + x.bj.w), less(x.bj.h + x.bj.w)),
      ded && line(x.bj.on ? 'Other deductions' : 'Deductions', less(x.ded.h), less(x.ded.w), less(x.ded.h + x.ded.w), less(x.ded.h + x.ded.w)),
      line('Net income', n0(x.net.h), n0(x.net.w), n0(x.net.all), n0(x.net.all)),
      line('Tax-free allowance (PTKP)', less(P.K), less(P.TK), less(P.K + P.TK), less(P.KI)),
      line('Taxable income (PKP)', n0(x.G.pkpH), n0(x.G.pkpW), n0(x.G.pkp), n0(x.P.pkp)),
      line('Tax for the year', n0(x.G.taxH), n0(x.G.taxW), n0(x.G.tax), n0(x.P.tax))].filter(Boolean),
      note: 'Taxable income is net income less the allowance, rounded down to whole thousands and never below nil.' });
    if(only === 'h') d.p(x.nil ? 'Nothing is left to tax after the allowance.' : 'The two columns are the same throughout, and the highest rate reached is ' + pc(why.topP) + '.');
    else {
      d.p(!idle && !why.gap && 'The two allowances under Gabung Harta add up to the one under Pisah Harta, so ' + (x.G.pkp === x.P.pkp ? '' : 'almost ') + 'the same amount of income is taxed either way' + (x.nil ? '.' : Math.abs(why.ladder) >= EVEN ? ' and the brackets make the whole difference.' : '.'),
          !idle && why.gap && 'The allowances entered leave ' + full(Math.abs(untaxed.P - untaxed.G)) + ' more of the income untaxed under ' + (untaxed.P > untaxed.G ? 'Pisah Harta.' : 'Gabung Harta.'),
          x.net.w <= 0 && !x.nil && 'The wife has no net income, so her own allowance is not used under Gabung Harta, and Pisah Harta has no addition for her.',
          idle && x.net.w > 0 && !x.nil && (idle === 'w' ? 'The wife’s' : 'The husband’s') + ' allowance is ' + full(idle === 'w' ? why.idleW : why.idleH) + ' more than ' + (idle === 'w' ? 'her' : 'his') + ' net income, and that part is not used under Gabung Harta.' + (x.G.pkp > x.P.pkp ? ' The taxable income under Pisah Harta is ' + full(x.G.pkp - x.P.pkp) + ' lower.' : ''),
          x.nil && 'No income is left to tax under either way.');
      if(!x.nil){
        var b0 = x.bands[0];
        d.p('{tab:bands} shows where the taxable income falls in the brackets.');
        d.table('bands', { caption: 'Taxable income in each bracket, in rupiah a year', cols: [{ head: 'Bracket', left: true }, { head: 'Rate' }, { head: 'Gabung Harta:\nhusband' }, { head: 'Gabung Harta:\nwife' }, { head: 'Gabung Harta:\nboth' }, { head: 'Pisah Harta:\ncombined' }], total: 1,
          rows: x.bands.filter(function(b){ return b.both > 0 || b.pair > 0; }).map(function(b){ return [band(b).replace(/Rp /g, ''), pc(b.rate), n0(b.h), n0(b.w), n0(b.both), n0(b.pair)]; }).concat([['Taxable income (PKP)', '', n0(x.G.pkpH), n0(x.G.pkpW), n0(x.G.pkp), n0(x.P.pkp)]]) });
        d.p(b0.both !== b0.pair ? 'Under Gabung Harta ' + ab(b0.both) + ' falls in the first bracket, taxed at ' + pc(b0.rate) + ', and under Pisah Harta ' + ab(b0.pair) + '.' : '',
            !x.G.pkp || !x.P.pkp ? 'Under ' + (x.G.pkp ? 'Pisah Harta no income is left to tax, and under Gabung Harta' : 'Gabung Harta no income is left to tax, and under Pisah Harta') + ' the highest rate reached is ' + pc(Math.max(why.topG, why.topP)) + '.'
              : why.topG === why.topP ? 'The highest rate reached is ' + pc(why.topP) + ' either way.' : 'The highest rate reached is ' + pc(why.topG) + ' under Gabung Harta and ' + pc(why.topP) + ' under Pisah Harta.',
            both && shares());
      }
    }
    function shares(){
      var h = Math.round(100 * x.P.shareH);
      if(x.P.tax >= 0.5 && Math.abs(x.P.taxH - x.P.taxW) < 1) return 'Shared by net income, half of the tax under Pisah Harta falls to each spouse.';
      return x.P.tax >= 0.5 && h > 0 && h < 100 ? 'Shared by net income, the tax under Pisah Harta falls ' + h + '% to the husband and ' + (100 - h) + '% to the wife.' : '';
    }

    var pics = F.draw(R, x, { gabung: 'Gabung Harta', pisah: 'Pisah Harta', cheaperG: 'Gabung Harta costs less', cheaperP: 'Pisah Harta costs less', level: 'The same', here: 'This household',
      salaryAxis: 'Household gross salary (Rp million a year)', taxAxis: 'Tax (Rp million a year)', gapAxis: 'Difference (Rp million a year)', num: function(v, k){ return R.group(v, k); } });
    var first = W.table[0], end = W.table[W.table.length - 1];
    d.h('Tax at other salaries');
    d.p('{fig:tax} follows the household’s tax as its salary goes ' + RANGE + ', with ' + R.list([split, ded && 'the ' + (x.bj.on ? 'other ' : '') + 'deductions ' + (x.ded.cut ? 'as entered, ' + full(x.ded.all) + ', each counting only as far as the salary it comes off' : 'at ' + full(x.ded.all)), !split && !ded && 'the rest of the household as it is'].filter(Boolean)) + '.', x.bj.on && 'Biaya jabatan is worked out again at each salary.');
    d.fig('tax', pics.tax, 'Tax for the year by household salary');
    d.p(W.here !== 'in' && 'This household’s own salary, ' + ab(x.pay.all) + ', lies ' + W.here + ' the range drawn.', ends(first), ends(end),
        W.here === 'in' && x.way !== 'same' && end.way === x.way && !x.slight && 'The difference is ' + share(x.part) + ' of the dearer tax for this household and ' + share(Math.abs(end.d) / Math.max(end.G, end.P)) + ' at ' + rp(end.s) + '.');
    function ends(r){
      var g = r.G, p = r.P, s = 'At ' + rp(r.s) + ' ';
      if(Math.max(g, p) < EVEN) return s + 'neither way leaves any tax to pay.';
      if(r.way === 'same') return s + 'both take ' + ab(g) + ', or ' + rate(r.rG) + ' of salary.';
      return s + 'Gabung Harta takes ' + (g < EVEN ? 'nothing' : ab(g) + ' (' + rate(r.rG) + ' of salary)') + ' and Pisah Harta ' + (p < EVEN ? 'nothing' : ab(p) + ' (' + rate(r.rP) + ')') + '.';
    }
    if(W.zones.length){
      d.h('Which way costs less');
      d.p('{fig:gap} draws the tax under Pisah Harta less the tax under Gabung Harta. Above nil Gabung Harta costs less, and below nil Pisah Harta.');
      d.fig('gap', pics.gap, 'Difference between the two ways by household salary');
      var flat = !W.turns.length, away = W.here !== 'in' ? 'Within the range drawn, ' : '', g = largest('G', flat, away);
      d.p(crossings(), g, largest('P', flat, g ? '' : away));
      if(pics.near){
        d.p('{fig:near} shows the lower salaries on a wider scale.');
        d.fig('near', pics.near, 'The same difference, up to a household salary of ' + rp(x.closeup[1]));
      }
    }
    function crossings(){
      var T = W.turns, lvl = W.level ? (W.level.nil ? 'No tax is due up to ' + sal(W.level.to) + ' a year.' : 'The two are level up to ' + sal(W.level.to) + ' a year.') : '';
      var above = lvl ? 'Above that, ' : '';
      if(!T.length) return [lvl, above + NAME[W.zones[0].way] + (W.zones[0].ties && !lvl || W.zones[0].gaps ? ' costs the same or less throughout.' : ' costs less throughout.')].join(' ').trim();
      var told = [lvl], next = [];
      function close(){
        if(next.length) told.push('It then changes ' + R.list(next) + '.');
        next = [];
      }
      T.forEach(function(t, i){
        if(t.level){
          close();
          var apart = NAME[t.from] + ' costs less up to ' + sal(t.lo) + ' and ' + NAME[t.to] + ' above ' + sal(t.level) + ', with the two level in between.';
          told.push(i ? 'The cheaper way changes again: ' + apart : above + apart);
        } else if(i) next.push('to ' + NAME[t.to] + ' at ' + at(t));
        else told.push('The cheaper way changes from ' + NAME[t.from] + ' to ' + NAME[t.to] + ' at a household salary of ' + at(t) + ' a year.');
      });
      close();
      return told.filter(Boolean).join(' ');
    }
    function largest(way, it, lead){
      var m = W.most[way];
      if(!m) return '';
      var who = it ? (lead ? 'it' : 'It') : NAME[way];
      return lead + who + ' saves ' + (m.holds ? big(m.max) + ' a year at most, from ' + sal(m.at) + ' to ' + rp(W.hi) + '.' : big(m.max) + ' a year at most, at ' + sal(m.at) + '.') + (!m.holds && !m.last && m.end ? ' By ' + rp(W.hi) + ' that has come down to ' + ab(m.end) + '.' : '');
    }

    d.h('Figures by salary');
    var m2 = function(v){ return R.group(v / 1e6, 2); }, m0 = function(v){ return R.group(v / 1e6); };
    function c2(v){ return Math.round(+(v / 1e6).toFixed(2) * 100); }
    function rounded(test){ return W.table.some(test) ? ' Figures are rounded, so a sum or a difference can be out by 0.01.' : ''; }
    d.p('{tab:compare} gives the figures at a selection of salaries.');
    d.table('compare', { caption: 'Tax both ways by household salary, in Rp million a year', cols: [{ head: 'Household\nsalary', left: true }, { head: 'Gabung Harta:\ntax' }, { head: 'Pisah Harta:\ntax' }, { head: 'Pisah less\nGabung' }, { head: 'Cheaper\nway' }, { head: 'Gabung Harta:\neffective rate' }, { head: 'Pisah Harta:\neffective rate' }],
      rows: W.table.map(function(r){ return [m0(r.s), m2(r.G), m2(r.P), r.way === 'same' ? '0.00' : (r.d > 0 ? '+' : '') + m2(r.d), r.way === 'same' ? 'Same' : r.way === 'G' ? 'Gabung' : 'Pisah', rate(r.rG), rate(r.rP)]; }), note: 'The effective rate is the tax over gross salary.' + rounded(function(r){ return r.way !== 'same' && c2(r.P) - c2(r.G) !== c2(r.d); }) });
    d.p(only === 'h' ? '{tab:gdetail} shows how the tax builds up at the same salaries. It is the same under both ways.' : '{tab:gdetail} and {tab:pdetail} show how the tax builds up at the same salaries.');
    d.table('gdetail', { caption: (only === 'h' ? 'The tax' : 'Gabung Harta') + ' in detail, in Rp million a year', cols: only === 'h' ? [{ head: 'Household\nsalary', left: true }, { head: 'Net\nincome' }, { head: 'Taxable\nincome' }, { head: 'Tax' }]
        : [{ head: 'Household\nsalary', left: true }, { head: 'Net income:\nhusband' }, { head: 'Net income:\nwife' }, { head: 'Taxable:\nhusband' }, { head: 'Taxable:\nwife' }, { head: 'Tax:\nhusband' }, { head: 'Tax:\nwife' }, { head: 'Tax:\nboth' }],
      rows: W.table.map(function(r){ return only === 'h' ? [m0(r.s), m2(r.netH), m2(r.pkpH), m2(r.G)] : [m0(r.s), m2(r.netH), m2(r.netW), m2(r.pkpH), m2(r.pkpW), m2(r.taxH), m2(r.taxW), m2(r.G)]; }),
      note: only === 'h' ? 'The allowance is ' + full(P.K) + ' at every salary.' : 'The allowance is ' + full(P.K) + ' for the husband and ' + full(P.TK) + ' for the wife at every salary.' + rounded(function(r){ return c2(r.taxH) + c2(r.taxW) !== c2(r.G); }) });
    if(only !== 'h') d.table('pdetail', { caption: 'Pisah Harta in detail, in Rp million a year', cols: [{ head: 'Household\nsalary', left: true }, { head: 'Net income:\ncombined' }, { head: 'Allowance\n(PTKP)' }, { head: 'Taxable\nincome' }, { head: 'Tax' }, { head: 'Husband’s\npart' }, { head: 'Wife’s\npart' }],
      rows: W.table.map(function(r){ return [m0(r.s), m2(r.net), m2(r.KI), m2(r.pkp), m2(r.P), m2(r.payH), m2(r.payW)]; }), note: rounded(function(r){ return c2(r.payH) + c2(r.payW) !== c2(r.P); }).trim() });
  }

  global.ToolReport.define('pisahvsgabung', {
    name: 'PPh 21 Pisah vs Gabung', advice: 'tax, financial or legal',
    disclaimer: 'Tax rules change. This estimate is not a tax return and does not replace the advice of a tax consultant.',
    write: write
  });
})(window);
