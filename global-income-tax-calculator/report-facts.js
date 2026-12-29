/* ──────────────────────────────────────────────────────────────────────────
   The facts under the downloaded report, and its figures

   Everything the report says that is not words. Loaded on the click, before
   report.js (English) or report-id.js (Indonesian); neither works anything
   out for itself.

       var F = GitcReport, x = F.facts(input);      // input: what reportData() in script.js returns
       var pic = F.draw(R, x, input, labels);       // the curve, with the labels a report gives it
       var f = F.flow(j, shown, name);              // where a year of one job's pay goes
       var pic = F.sankey(R, f, labels);            // and the diagram of it

   Every name, label, situation, year, note and reason in x is already in the page's
   language (labels-id.js on the Indonesian page). A job's rules and rows are the
   engine's own lines: id is the engine's key, label its text for this page.
   Shares and rates run from 0 to 1. x.money(value, currency) is the page's own format.

   x.lang        'en' or 'id' · x.per: 'year' or 'month' · x.div: 1 or 12
   x.dispCur     'local' or a currency code, as picked · x.cc: the currency jobs are compared in
   x.mixed       the jobs are not all paid in one currency
   x.fx          date (words), live (today's feed, else the bundled rates), source { name, url },
                 rates: [{ cur, perUsd }] for every currency the report converts, needed
   x.jobs        up to four, in the reader's order:
     n, country, name, place (with state or province), cur, year (the rules' year, words), local (the
     one city or canton the rules are of, or ''), dir 'gross' | 'net', period 'annual' | 'monthly',
     amount (as entered), details [[label, { kind: 'yes' | 'no' | 'text' | 'pct' | 'money', v }]],
     situation ['Label: choice'], unsupported (the reason, or ''), ok, paid (ok and gross above 0)
     own         in the job's currency, for the period per: gross, incomeTax, contrib (social), other,
                 benefit (tax-free cash added), net, taken (gross less net), target (net asked for, or null)
     shown       the same in the currency the page shows that job in (curShown)
     cmp         the same in x.cc
     keep        net over gross, or null at no pay · taxShare, contribShare (contributions and other), takenShare
     marginal    share of the next 1% of pay taken, or null
     notes       the engine's notes
     rules       the engine's lines: { id, kind, base (-1 off pay, +1 added, on the way to taxable income),
                 label, amount (a year), status, source, url, rates (bracket rates, or null) }
     rows        the breakdown, a year in the job's currency: { sec (block title), op ('+', '−', '=', ''),
                 label, amount (null: none), cls ('start', 'group', 'part', 'aside', 'band', 'total', ''),
                 id, status (words), statusKey, source, url }; a row with no op is a block's title
   x.ok          the jobs worked out · x.paid: those with pay
   x.one         only one job · x.twins: two or more jobs, all entered alike (same figures)
   x.allNet      every job asks for the same take-home
   x.ranked      x.paid by take-home in cc, most first · x.cheap: by gross pay in cc, least first
   x.best, x.next  the first two of x.ranked (of x.cheap when allNet), or null
   x.gap         take-home of best less next in cc for the period (allNet: gross of next less best)
   x.tie         the two differ by under half a unit a year · x.close: under 1% of the larger
   x.tied        the jobs level with the best
   x.lead        { gross: best's gross less next's, saved: what next loses less what best loses }; gap = gross + saved
   x.has         solved, unsupported, taxable (steps before tax), bands, other, benefit, noTax (jobs with no income tax)
   x.chart       measure 'pct' | 'amount' (take-home a year in cc) · cc · curs (an axis each) · xMax, lo (gross a year in cc)
     .lines      [{ job (index), pts: [{ x, y (share 0..1 or amount; null: rules not loaded), own }],
                   at: { lo, own, hi } (y there, or null), min, max, holes, shape: 'flat' | 'down' | 'up' | 'mixed', ownX }]
     .zones      along the drawn range, who keeps the most: [{ lo, hi, lead: [job indexes level at the top] }]
     .same       every line lies on every other

   labels for draw(): xAxis, xAxisCur(cur), yPct, yAmount(cur), series(job), pctTick(number).

   f = F.flow(j, shown, name), from the take-home block of j.rows, a year in the job's currency.
   shown[i] is rows[i] as the report prints it, name(row) its name there. Null for a job with no pay.
     is          'flow' · 'whole' (nothing is taken and nothing is added) · 'over' (more is taken than the pay)
                 · 'odd' (a line gives money back, which a band cannot show)
     gross, net  { v, shown } · adds: [{ label, v, shown }], cash that joins the pay on the way to take-home
     cuts        what leaves the pay, in the table's order: { kind ('tax', 'social', 'other'), label, v, shown,
                 parts: [{ label, v, shown }] (two or more, or none) }; a cut under half a unit is left out
     leaves      every single tax and contribution, most first
     taken       all of them together
   labels for sankey(): gross, net (the two names), money(number), share(0..1).
   ────────────────────────────────────────────────────────────────────────── */
(function(global){
  'use strict';
  var F = global.GitcReport = {};

  /* Lines whose source in the engine does not state the rule the line is about: the page that does
     (.claude/skills/tax-rule-update/references/sources.md). */
  // Each: the name in the breakdown, the address, and the words of the reference.
  var IRS751 = ['IRS, Topic no. 751', 'https://www.irs.gov/taxtopics/tc751', 'Internal Revenue Service, *Topic no. 751, Social Security and Medicare withholding rates*'];
  var BSV = ['BSV, social insurance contribution rates 2026', 'https://sozialversicherungen.admin.ch/de/d/6877', 'Bundesamt für Sozialversicherungen, *Synoptische Tabelle der anwendbaren Beitrags- und Prämiensätze 2026*'];
  var PWC = function(country, slug){ return ['PwC Worldwide Tax Summaries, ' + country, 'https://taxsummaries.pwc.com/' + slug + '/individual/taxes-on-personal-income', 'PwC, *Worldwide Tax Summaries: ' + country + ', taxes on personal income*']; };
  var LAW = function(name, dok, text){ return [name, 'https://jdih.kemenkeu.go.id/dok/' + dok, text]; };
  var PMK168 = LAW('PMK 168/2023', 'pmk-168-tahun-2023', 'Kementerian Keuangan Republik Indonesia, *Peraturan Menteri Keuangan Nomor 168 Tahun 2023*'), UUPPH = LAW('Income Tax Law (UU PPh)', 'uu-7-tahun-1983', 'Republik Indonesia, *Undang-Undang Nomor 7 Tahun 1983 tentang Pajak Penghasilan*');
  var SOURCE = { usMed: IRS751, usAddMed: ['IRS, Additional Medicare Tax questions', 'https://www.irs.gov/businesses/small-businesses-self-employed/questions-and-answers-for-the-additional-medicare-tax', 'Internal Revenue Service, *Questions and answers for the Additional Medicare Tax*'],
    chAhv: BSV, chAlv: BSV, chNbu: BSV, chBvg: BSV, chKvg: ['FOPH, health insurance requirement', 'https://www.bag.admin.ch/en/health-insurance-requirement-to-obtain-insurance-for-persons-resident-in-switzerland', 'Federal Office of Public Health, *Health insurance: Requirement to obtain insurance for persons resident in Switzerland*'],
    idPph26: UUPPH, idRound: UUPPH, idPrem: PMK168, idJab: PMK168, idPtkp: LAW('PMK 101/PMK.010/2016', '101-pmk-010-2016', 'Kementerian Keuangan Republik Indonesia, *Peraturan Menteri Keuangan Nomor 101/PMK.010/2016 tentang Penyesuaian Besarnya Penghasilan Tidak Kena Pajak*'),
    idPph21: LAW('HPP Law (UU 7/2021)', 'uu-7-tahun-2021', 'Republik Indonesia, *Undang-Undang Nomor 7 Tahun 2021 tentang Harmonisasi Peraturan Perpajakan*') };
  var GULF = { AE: PWC('UAE', 'united-arab-emirates'), SA: PWC('Saudi Arabia', 'saudi-arabia'), QA: PWC('Qatar', 'qatar'), BH: PWC('Bahrain', 'bahrain'), KW: PWC('Kuwait', 'kuwait'), OM: PWC('Oman', 'oman') };
  function sourced(l, country){
    var s = l.id === 'gulfTax' ? GULF[country] : SOURCE[l.id];
    // A line with no status shown (a band) names no source of its own.
    if(!s) return l;
    var o = {}; Object.keys(l).forEach(function(k){ o[k] = l[k]; });
    o.source = s[0]; o.url = s[1]; o.cite = s[2];
    return o;
  }
  // A state with no tax on wages is stated by a tax data publisher, not by a government: secondary.
  function graded(l, word, key){
    if(l.id !== 'usStNone') return l;
    var o = {}; Object.keys(l).forEach(function(k){ o[k] = l[k]; });
    o[key] = 'secondary'; if(key === 'statusKey') o.status = word;
    return o;
  }

  /* The page behind each of the engine's sources, as a list of references names it: who, *what*, and its address
     where the engine has only the front page of the site (.claude/skills/tax-rule-update/references/sources.md). */
  var PAGE = {
    ato: ['Australian Taxation Office, *Tax rates: Australian residents*'], iras: ['Inland Revenue Authority of Singapore, *Individual income tax rates*'],
    cpf: ['CPF Board, *How much CPF contributions to pay*'], hmrc: ['GOV.UK, *Income Tax rates and Personal Allowances*'], slc: ['GOV.UK, *Repaying your student loan: what you pay*'],
    bmf: ['Bundesministerium der Justiz, *Einkommensteuergesetz (EStG), § 32a Einkommensteuertarif*'], desv: ['Deutsche Rentenversicherung, *Änderungen in der Rentenversicherung zum 1. Januar 2026*'],
    irs: ['Internal Revenue Service, *Revenue Procedure 2025-32*, Internal Revenue Bulletin 2025-45'], irsnra: ['Internal Revenue Service, *Taxation of nonresident aliens*'], ssa: ['Social Security Administration, *Contribution and Benefit Base*'],
    states: ['Tax Foundation, *State Individual Income Tax Rates and Brackets, 2026*', 'https://taxfoundation.org/data/all/state/state-income-tax-rates-2026/'], il: ['Illinois Department of Revenue, *Income Tax Rates*'],
    ftb: ['California Franchise Tax Board, *2026 California Tax Rate Schedules*'], edd: ['California Employment Development Department, *Payroll tax rates and withholding*'],
    nydtf: ['New York State Department of Taxation and Finance, *Instructions for Form IT-2105, Estimated Tax Payment Voucher for Individuals (IT-2105-I)*, 2026'], nypfl: ['New York State, *Paid Family Leave: 2026 updates*'],
    nysif: ['New York State Workers’ Compensation Board, *Employee disability benefits*'], djp: ['Direktorat Jenderal Pajak, *Individual income tax rates under the HPP Law*'],
    bpjs: ['BPJS Ketenagakerjaan, *Berapa Besaran Iuran JHT, JKK, JKM, JP, dan JKP*'], rdth: ['The Revenue Department of Thailand, *Guide to Personal Income Tax Return (P.N.D. 91)*'], sso: ['Social Security Office of Thailand, contribution rates under the Social Security Act'],
    lhdn: ['Lembaga Hasil Dalam Negeri Malaysia, *Specification for Monthly Tax Deduction (MTD) Calculations Using Computerized Calculation for 2026*', 'https://www.hasil.gov.my/wp-content/uploads/spesifikasi-kaedah-pengiraan-berkomputer-pcb-2026.pdf'], kwsp: ['Kumpulan Wang Simpanan Pekerja (EPF), *Contribution*'], nl: ['Belastingdienst, *Box 1: belastbaar inkomen uit werk en woning*'], no: ['Skatteetaten, *Bracket tax*'],
    se: ['Skatteverket, *Belopp och procent, inkomstår 2026*'], ee: ['Estonian Tax and Customs Board, *Tax rates*'], vero: ['Finnish Tax Administration, *Tax bases for earned income in 2026*'], be: ['FPS Finance, *Tax rates*'],
    onss: ['National Social Security Office of Belgium, *Which contributions*'], it: ['Agenzia delle Entrate, *Aliquote e calcolo dell’Irpef*'],
    inps: ['INPS, *Lavoratori dipendenti: limite minimo di retribuzione giornaliera 2026*', 'https://www.inps.it/it/it/inps-comunica/notizie/dettaglio-news-page.news.2026.02.lavoratori-dipendenti-limite-minimo-di-retribuzione-giornaliera-2026.html'],
    estv: ['Eidgenössische Steuerverwaltung, *Tarife direkte Bundessteuer 2026 (Art. 36 DBG)*'], zh: ['Kanton Zürich, *Steuergesetz (LS 631.1), § 35*', 'https://www.notes.zh.ch/appl/zhlex_r.nsf/WebView/A1B72A220CD6E747C1258DC4002A921E/$File/631.1_8.6.97_132.pdf'],
    frsp: ['Service-Public.gouv.fr, *Barème de l’impôt sur le revenu*'], urssaf: ['Urssaf, *Taux de cotisations du secteur privé*', 'https://www.urssaf.fr/accueil/outils-documentation/taux-baremes/taux-cotisations-secteur-prive.html'],
    cehr: ['Service-Public.gouv.fr, *Contribution exceptionnelle sur les hauts revenus*'], legifr: ['Légifrance, *Code général des impôts, article 155 B*', 'https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000037985788'],
    segsoc: ['Boletín Oficial del Estado, *Orden PJC/297/2026*, cotización a la Seguridad Social 2026'], aeat: ['Agencia Tributaria, *Manual práctico de Renta 2025: gravamen de la base liquidable general*'],
    madrid: ['Boletín Oficial del Estado, *Ley 13/2023 de la Comunidad de Madrid*'], ptat: ['Portal das Finanças, *Código do IRS, artigo 68.º*'], ptded: ['Portal das Finanças, *Código do IRS, artigo 78.º-B*'],
    nta: ['National Tax Agency of Japan, *Tax Answer No. 2260: income tax rates*'], kyokai: ['Kyokai Kenpo, *Health insurance premium table for Tokyo, fiscal year 2026*'], nts: ['National Tax Service of Korea, *Comprehensive income tax rates*'],
    nps: ['National Pension Service of Korea, *Guide to the National Pension for Foreigners*', 'https://www.nps.or.kr/html/download/guide_for_foreigners_3.pdf'], cra: ['Canada Revenue Agency, *Current year tax rates and income brackets for individuals*'],
    ontario: ['Government of Ontario, *2026 Ontario Economic Outlook and Fiscal Review*'], eyon: ['EY Global Tax News, *Ontario Budget 2026*, 30 March 2026'], bc: ['Government of British Columbia, *Basic personal income tax credits*'],
    rq: ['Revenu Québec, *Income tax rates*', 'https://www.revenuquebec.ca/en/citizens/income-tax-return/completing-your-income-tax-return/income-tax-rates/'],
    ird: ['Inland Revenue Department of Hong Kong, *Allowances, Deductions and Tax Rate Table*', 'https://www.ird.gov.hk/eng/pdf/pam61e.pdf'], mpfa: ['Mandatory Provident Fund Schemes Authority, *Contributions*'],
    cn: ['State Taxation Administration of China, *Individual Income Tax Law of the People’s Republic of China*'], shhrss: ['Shanghai Municipal Human Resources and Social Security Bureau, social insurance base limits for 2026'],
    mof: ['Ministry of Finance eTax Portal, Taiwan (China), *Progressive Tax Rate*'], twins: ['Bureau of Labor Insurance, Taiwan (China), labour insurance premiums'], gpssa: ['General Pension and Social Security Authority, main features of *Federal Decree-Law No. 57 of 2023*'],
    grsia: ['Al Meezan, *Qatar Law No. 1 of 2022 on Social Insurance*', 'https://www.almeezan.qa/LawView.aspx?LawID=8932&language=en'], gosi: ['Saudi Press Agency, General Organization for Social Insurance announcement, 30 June 2025'],
    sio: ['Social Insurance Organization of Bahrain, *Law No. 24 of 1976*'], pifss: ['Public Institution for Social Security of Kuwait, monthly contribution ratios'], spf: ['Sultanate of Oman, *Royal Decree 52/2023, Social Protection Law*']
  };
  // The reference for a line's source: { key (one for each page), text, url }, or null for a modelling choice.
  F.reference = function(l){
    if(!l.url || /^Spec /.test(l.source)) return null;
    var S = global.GSCEngine.SRC, k = Object.keys(S).filter(function(q){ return S[q].url === l.url; })[0], p = l.cite ? [l.cite] : PAGE[k];
    return { key: k && p ? k : l.url.replace(/[^\w]/g, ''), text: (p ? p[0] : l.source) + '.', url: p && p[1] || l.url };
  };

  F.facts = function(input){
    var E = global.GSCEngine, div = input.per === 'month' ? 12 : 1, cc = input.common;
    var x = { lang: input.lang, per: input.per, div: div, dispCur: input.dispCur, cc: cc, money: input.money };
    var jobs = input.jobs.map(function(j){
      var o = {}; Object.keys(j).forEach(function(k){ o[k] = j[k]; });
      var word = (j.rows || []).filter(function(r){ return r.statusKey === 'secondary' && r.status; }).map(function(r){ return r.status; })[0] || (input.lang === 'id' ? 'Sekunder' : 'Secondary');
      o.rules = (j.rules || []).map(function(l){ return graded(sourced(l, j.country), word, 'status'); });
      o.rows = (j.rows || []).map(function(r){ return graded(sourced(r, j.country), word, 'statusKey'); });
      o.ok = !j.unsupported;
      o.paid = o.ok && j.gross > 0;
      o.curShown = input.dispCur === 'local' ? j.cur : input.dispCur;
      function inCur(cur){
        if(!o.ok) return null;
        var v = function(a){ return input.convert(a, j.cur, cur) / div; };
        return { gross: v(j.gross), incomeTax: v(j.incomeTax), contrib: v(j.social), other: v(j.other), benefit: v(j.benefit), net: v(j.net), taken: v(j.gross - j.net), target: j.solved ? v(j.target) : null };
      }
      o.own = inCur(j.cur); o.shown = inCur(o.curShown); o.cmp = inCur(cc);
      o.keep = o.paid ? j.net / j.gross : null;
      o.taxShare = o.paid ? j.incomeTax / j.gross : null;
      o.contribShare = o.paid ? (j.social + j.other) / j.gross : null;
      o.takenShare = o.paid ? 1 - o.keep : null;
      o.marginal = o.paid ? j.marginal : null;
      return o;
    });
    x.jobs = jobs; x.ok = jobs.filter(function(j){ return j.ok; }); x.paid = jobs.filter(function(j){ return j.paid; });
    x.one = jobs.length === 1;
    var curs = []; jobs.forEach(function(j){ if(curs.indexOf(j.cur) < 0) curs.push(j.cur); });
    x.mixed = curs.length > 1;
    var used = curs.slice(); if(used.indexOf(cc) < 0) used.push(cc); if(input.dispCur !== 'local' && used.indexOf(input.dispCur) < 0) used.push(input.dispCur);
    x.fx = { date: input.fx.date, live: input.fx.live, source: input.fx.source, needed: x.mixed || (input.dispCur !== 'local' && input.dispCur !== curs[0]),
             rates: used.filter(function(c){ return c !== 'USD'; }).map(function(c){ return { cur: c, perUsd: E.FX[c] }; }) };

    function sig(j){ return JSON.stringify([j.country, j.dir, j.amount, j.period, j.details, j.situation, j.place, j.ok && Math.round(j.net)]); }
    x.twins = jobs.length > 1 && jobs.every(function(j){ return sig(j) === sig(jobs[0]); });
    var yearly = function(v){ return v * div; };
    x.allNet = x.paid.length > 1 && x.paid.length === x.ok.length && x.paid.every(function(j){ return j.solved && Math.abs(yearly(j.cmp.target) - yearly(x.paid[0].cmp.target)) < 1; });
    x.ranked = x.paid.slice().sort(function(a, b){ return b.cmp.net - a.cmp.net; });
    x.cheap = x.paid.slice().sort(function(a, b){ return a.cmp.gross - b.cmp.gross; });
    var order = x.allNet ? x.cheap : x.ranked;
    x.best = order[0] || null; x.next = order[1] || null;
    x.gap = null; x.tie = false; x.close = false; x.tied = x.best ? [x.best] : [];
    if(x.next){
      var key = function(j){ return x.allNet ? j.cmp.gross : j.cmp.net; };
      x.gap = Math.abs(key(x.best) - key(x.next));
      x.tied = order.filter(function(j){ return yearly(Math.abs(key(j) - key(x.best))) < 0.5; });
      x.tie = x.tied.length > 1;
      x.close = !x.tie && x.gap < 0.01 * Math.max(key(x.best), key(x.next));
      x.lead = { gross: x.best.cmp.gross - x.next.cmp.gross, saved: x.next.cmp.taken - x.best.cmp.taken };
    }
    var rules = function(j){ return j.rules || []; };
    x.has = {
      solved: x.ok.some(function(j){ return j.solved; }),
      unsupported: jobs.length > x.ok.length,
      taxable: x.ok.some(function(j){ return j.taxable != null && rules(j).some(function(l){ return l.base; }); }),
      bands: x.ok.some(function(j){ return rules(j).some(function(l){ return l.rates && l.rates.length; }); }),
      other: x.ok.some(function(j){ return j.other > 0; }),
      benefit: x.ok.some(function(j){ return j.benefit > 0; }),
      noTax: x.ok.filter(function(j){ return !rules(j).some(function(l){ return l.kind === 'tax'; }); })
    };
    x.chart = curve(input, x);
    return x;
  };

  /* The page's own sweep, in shares from 0 to 1 or take-home a year, and who leads along it. */
  function curve(input, x){
    var E = global.GSCEngine, sw = input.sweep, amount = input.measure === 'amount';
    var c = { measure: input.measure, cc: sw.cc, curs: sw.curs, xMax: sw.xMax, lo: sw.xMax / 60, lines: [], zones: [], same: false };
    var val = function(y){ return y == null ? null : amount ? y : y / 100; };
    sw.series.forEach(function(s){
      var job = x.jobs[s.i];
      var pts = s.pts.map(function(p){ return { x: p.x, y: val(p.y), own: !!p.own }; });
      var seen = pts.filter(function(p){ return p.y != null; });
      if(!seen.length) return;
      var ys = seen.map(function(p){ return p.y; }), min = Math.min.apply(null, ys), max = Math.max.apply(null, ys), slack = amount ? Math.max(1, max * 0.002) : 0.002;
      var up = 0, down = 0;
      for(var i = 1; i < seen.length; i++){ var d = seen[i].y - seen[i - 1].y; if(d > slack) up++; if(d < -slack) down++; }
      var at = function(px){ var q = pts.filter(function(p){ return !p.own && Math.abs(p.x - px) < px * 1e-9; })[0]; return q ? q.y : null; };
      var own = pts.filter(function(p){ return p.own; })[0];
      c.lines.push({ job: s.i, pts: pts, min: min, max: max, holes: seen.length < pts.length - (job.paid ? 0 : 1),
        shape: max - min <= slack * 2 ? 'flat' : !up ? 'down' : !down ? 'up' : 'mixed',
        at: { lo: at(c.lo), own: own && job.paid ? own.y : null, hi: at(sw.xMax) }, ownX: own ? own.x : null });
    });
    if(c.lines.length > 1){
      var N = 600, tol = amount ? 1 : 0.0005, last = null, same = true;
      for(var k = 0; k <= N; k++){
        var gross = c.lo + (sw.xMax - c.lo) * k / N;
        var ys = c.lines.map(function(l){
          var j = x.jobs[l.job], v = E.compute(j.country, E.convert(gross, sw.cc, j.cur), j.knobs);
          return v.notSupported || !v.gross ? null : amount ? E.convert(v.net, j.cur, sw.cc) : v.net / v.gross;
        });
        var known = ys.filter(function(v){ return v != null; }), top = Math.max.apply(null, known);
        if(known.length && top - Math.min.apply(null, known) > tol) same = false;
        var lead = known.length > 1 ? c.lines.filter(function(l, i){ return ys[i] != null && top - ys[i] <= tol; }).map(function(l){ return l.job; }) : [];
        var key = lead.join();
        if(last && last.key === key) last.hi = gross;
        else { last = { key: key, lead: lead, lo: gross, hi: gross }; c.zones.push(last); }
      }
      c.same = same;
      // A stretch under 1% of the range is a step in one country's rules, not a change of leader.
      var wide = (sw.xMax - c.lo) * 0.01, merged = [];
      c.zones.forEach(function(z){
        if(!z.lead.length || z.hi - z.lo < wide) return;
        var p = merged[merged.length - 1];
        if(p && p.key === z.key) p.hi = z.hi; else merged.push(z);
      });
      c.zones = merged;
    }
    return c;
  }

  F.draw = function(R, x, input, L){
    var c = x.chart, amount = c.measure === 'amount';
    return R.stage(700, { range: 360 }, function(els){
      var css = getComputedStyle(document.body), v = function(k){ return css.getPropertyValue(k).trim(); };
      var grid = v('--chart-grid'), muted = v('--chart-text'), ink = v('--text'), family = css.fontFamily;
      var short = function(n, cur){ return x.money(n, cur, true); };
      var font = { size: 12, family: family };
      var dashes = [[], [8, 4], [2, 3], [12, 3, 2, 3]];
      var sets = c.lines.map(function(l, i){
        var col = input.colour(l.job);
        return { label: L.series(x.jobs[l.job]), data: l.pts.map(function(p){ return { x: p.x, y: p.y == null ? NaN : amount ? p.y : p.y * 100 }; }),
          borderColor: col, backgroundColor: col, borderWidth: 3, borderDash: dashes[i % 4], tension: 0, spanGaps: false,
          pointRadius: l.pts.map(function(p){ return p.own ? 5 : 0; }), pointBackgroundColor: col, pointBorderColor: '#FFFFFF', pointBorderWidth: 1.5 };
      });
      var AX = ['x', 'x2', 'x3', 'x4'], scales = {};
      c.curs.forEach(function(cur, k){
        scales[AX[k]] = { type: 'linear', min: 0, max: input.convert(c.xMax, c.cc, cur), position: k % 2 ? 'top' : 'bottom',
          title: { display: !k, text: c.curs.length > 1 ? L.xAxis : L.xAxisCur(cur), color: muted, font: font },
          ticks: { color: muted, maxTicksLimit: 8, font: font, callback: function(n){ return short(n, cur); } }, grid: k ? { drawOnChartArea: false, color: grid } : { color: grid }, border: { color: muted, width: 2 } };
      });
      scales.y = { title: { display: true, text: amount ? L.yAmount(c.cc) : L.yPct, color: muted, font: font },
        ticks: { color: muted, font: font, callback: function(n){ return amount ? short(n, c.cc) : L.pctTick(n); } }, grid: { color: grid }, border: { color: muted, width: 2 } };
      // A dotted rule up each pay entered, so its dot can be read against the axis.
      var marks = { id: 'gitcReportPay', beforeDatasetsDraw: function(ch){
        var g = ch.ctx, a = ch.chartArea, X = ch.scales.x;
        c.lines.forEach(function(l){
          if(l.at.own == null) return;
          var px = X.getPixelForValue(l.ownX);
          g.save(); g.strokeStyle = ink; g.lineWidth = 1; g.setLineDash([2, 3]);
          g.beginPath(); g.moveTo(px, a.top); g.lineTo(px, a.bottom); g.stroke(); g.restore();
        });
      } };
      var chart = new global.Chart(els.range.canvas, { type: 'line', data: { datasets: sets }, plugins: [marks], options: {
        responsive: true, maintainAspectRatio: false, animation: false, events: [],
        plugins: { tooltip: { enabled: false }, legend: { position: 'bottom', labels: { usePointStyle: true, pointStyleWidth: 34, padding: 16, color: ink, font: font,
          generateLabels: function(ch){ return ch.data.datasets.map(function(o, i){ return { text: o.label, datasetIndex: i, pointStyle: 'line', strokeStyle: o.borderColor, lineWidth: 3, lineDash: o.borderDash, fontColor: ink }; }); } } } },
        scales: scales } });
      var pic = R.picture(els.range.canvas);
      chart.destroy();
      return pic;
    });
  };

  /* Where a year of one job's pay goes, read off the same rows as the table under the diagram. */
  F.flow = function(j, shown, name){
    if(!j.paid) return null;
    var kinds = {}, rows = j.rows, from = 0, to = -1;
    j.rules.forEach(function(l){ kinds[l.id] = l.kind; });
    // The take-home block is the one that ends on two totals, a year and a month.
    rows.forEach(function(r, i){ if(r.op == null && to < 0) from = i; if(to < 0 && r.op === '=' && rows[i + 1] && rows[i + 1].op === '=') to = i; });
    if(to < 0) return null;
    var item = function(i){ return { row: rows[i], v: rows[i].amount, shown: shown[i] }; };
    var f = { gross: null, net: item(to), adds: [], cuts: [], leaves: [], taken: 0 }, odd = false;
    for(var i = from + 1; i < to; i++){
      var r = rows[i];
      if(r.cls === 'start') f.gross = item(i);
      if(r.op !== '−' && r.op !== '+') continue;
      var o = item(i), parts = [];
      if(r.cls === 'group') for(var k = i + 1; k < to && rows[k].op === ''; k++) if(rows[k].cls === 'part'){
        if(rows[k].amount < -0.005) odd = true;
        if(rows[k].amount >= 0.5) parts.push(item(k));
      }
      if(o.v < 0.5){ if(o.v < -0.005) odd = true; continue; }
      if(parts.length === 1) o = parts[0];
      o.kind = kinds[(parts[0] || o).row.id];
      o.parts = parts.length > 1 ? parts : [];
      (r.op === '+' ? f.adds : f.cuts).push(o);
    }
    if(!f.gross) return null;
    f.cuts.forEach(function(c){ f.leaves = f.leaves.concat(c.parts.length ? c.parts : [c]); f.taken += c.v; });
    // The table gives each rate and cap: the diagram names the line without them, where that still tells it from the others.
    var all = f.leaves.concat(f.cuts.filter(function(c){ return c.parts.length; }), f.adds);
    var bare = function(o){ return name(o.row).replace(/ \([^()]*\d[^()]*\)/g, ''); }, short = all.map(bare);
    all.forEach(function(o, n){ o.label = short.indexOf(short[n]) === n && short.lastIndexOf(short[n]) === n ? short[n] : name(o.row); });
    f.leaves = f.leaves.slice().sort(function(a, b){ return b.v - a.v; });
    f.is = odd ? 'odd' : f.taken > f.gross.v + 0.5 || f.net.v < 0 ? 'over' : f.cuts.length || f.adds.length ? 'flow' : 'whole';
    return f;
  };

  /* The diagram of it: gross pay on the left, a group of taxes or contributions in the middle where it has
     several parts, and on the right the take-home pay and each single tax and contribution. A band is as wide as
     its amount. The order is the table's in every column, so no two bands cross. */
  F.sankey = function(R, f, L){
    var W = 700, BAR = 12, FULL = 210, SIZE = 12, LEAD = 14.5, GAP = 9;
    return R.stage(10, {}, function(){
      var css = getComputedStyle(document.body), v = function(k){ return css.getPropertyValue(k).trim(); };
      var ink = v('--text'), muted = v('--chart-text'), kept = v('--line-c'), COL = { tax: v('--gold'), social: v('--line-a'), other: v('--line-d') };
      var pen = document.createElement('canvas').getContext('2d');
      var wide = function(s, bold){ pen.font = (bold ? '600 ' : '400 ') + SIZE + 'px ' + css.fontFamily; return pen.measureText(s).width * 1.03; };
      var wrap = function(s, room){
        var out = [''];
        s.split(' ').forEach(function(w){ var n = out.length - 1, t = out[n] ? out[n] + ' ' + w : w; if(out[n] && wide(t, true) > room) out.push(w); else out[n] = t; });
        return out;
      };
      var k = FULL / (f.gross.v + f.adds.reduce(function(t, a){ return t + a.v; }, 0));
      var figure = function(o){ return L.money(o.shown) + ' · ' + L.share(o.v / f.gross.v); };

      // The column on the left: cash that joins the pay stands over it, since it goes to the take-home pay at the top.
      var starts = f.adds.map(function(a){ return { o: a, say: wrap(a.label, 110), fig: L.money(a.shown) }; }).concat([{ o: f.gross, say: [L.gross], fig: L.money(f.gross.shown) }]);
      var left = Math.max.apply(null, starts.map(function(s){ return Math.max(wide(s.fig), Math.max.apply(null, s.say.map(function(t){ return wide(t, true); }))); })) + 10;
      var top = 0;
      starts.forEach(function(s){ s.h = s.o.v * k; s.slot = Math.max(s.h, (s.say.length + 1) * LEAD); s.y = top + (s.slot - s.h) / 2; top += s.slot + GAP; });
      // The column on the right: a slot for each, as tall as its band or its words, and the take-home pay level with where it leaves the gross pay.
      var pay = starts[starts.length - 1], ROOM = 205, ends = [], mids = f.cuts.some(function(c){ return c.parts.length; });
      var end = function(o, label, colour){
        o.say = wrap(label, ROOM); o.fig = figure(o); o.h = o.v * k; o.colour = colour;
        o.slot = Math.max(o.h, (o.say.length + 1) * LEAD); o.y = y + (o.slot - o.h) / 2; o.mid = y + o.slot / 2;
        y += o.slot + GAP; ends.push(o);
      };
      var y = Math.max(0, pay.y - f.adds.reduce(function(t, a){ return t + a.v * k; }, 0) - Math.max(0, 2 * LEAD - f.net.v * k) / 2);
      if(f.net.v >= 0.5) end(f.net, L.net, kept);
      f.cuts.forEach(function(c){ (c.parts.length ? c.parts : [c]).forEach(function(p){ end(p, p.label, COL[c.kind] || muted); }); });

      var H = Math.max(y, top) - GAP;

      var right = W - 10 - Math.min(ROOM, Math.max.apply(null, ends.map(function(o){ return Math.max(wide(o.fig), Math.max.apply(null, o.say.map(function(t){ return wide(t, true); }))); }))) - BAR;
      var XA = left + BAR, XC = right, XB = XA + (XC - XA) * 0.47, bands = [], bars = [], words = [];
      var n1 = function(q){ return +q.toFixed(2); };
      /* A band from one bar to another, level at both ends; via: its height in the middle column, where it passes groups.
         Every band into that column bends alike, early enough that a group's name over its bar stays clear, so bands that
         leave and arrive in one order never cross on the way. */
      function band(x1, a, x2, b, h, colour, via){
        var leg = function(p, q, m, n, bend){ var t = p + (q - p) * bend; return [[t, m], [t, n], [q, n]]; }, IN = 0.38;
        var line = via == null ? [[x1, a]].concat(leg(x1, x2, a, b, x2 === XB ? IN : 0.5)) : [[x1, a]].concat(leg(x1, XB, a, via, IN), leg(XB, XB + BAR, via, via, 0.5), leg(XB + BAR, x2, via, b, 0.5));
        var edge = function(d, back){ return (back ? line.slice().reverse() : line).map(function(q, i){ return (i ? i % 3 === 1 ? 'C' : ' ' : back ? 'L' : 'M') + n1(q[0]) + ' ' + n1(q[1] + d); }).join(''); };
        bands.push('<path d="' + edge(0) + edge(Math.max(h, 1), true) + 'Z" fill="' + colour + '" fill-opacity="0.36"/>');
      }
      function bar(x, at, h, colour){ bars.push('<rect x="' + n1(x) + '" y="' + n1(at) + '" width="' + BAR + '" height="' + n1(Math.max(h, 1)) + '" fill="' + colour + '"/>'); }
      function text(x, mid, say, fig, anchor){
        var esc = function(s){ return s.replace(/&/g, '&amp;').replace(/</g, '&lt;'); }, first = mid - say.length * LEAD / 2 + SIZE * 0.35;
        say.concat(fig).forEach(function(t, i){
          var last = i === say.length;
          words.push('<text x="' + n1(x) + '" y="' + n1(first + i * LEAD) + '" font-size="' + SIZE + '"' + (last ? '' : ' font-weight="bold"') + ' fill="' + (last ? muted : ink) + '" text-anchor="' + anchor + '" stroke="#FFFFFF" stroke-width="3" stroke-linejoin="round" paint-order="stroke">' + esc(t) + '</text>');
        });
      }

      // Where each cut leaves the gross pay, under the take-home pay.
      var out = pay.y, into = f.net.y;
      starts.slice(0, -1).forEach(function(s){ band(XA, s.y, XC, into, s.h, kept); into += s.h; });
      var own = f.net.h - (into - f.net.y);
      if(f.net.v >= 0.5){ band(XA, out, XC, into, own, kept); out += own; }
      // The groups stand between where they leave the pay and where their parts end, each clear of what is over it.
      var floor = Math.max(f.net.y + f.net.h, out);
      f.cuts.forEach(function(c){
        var p = c.parts, h = c.v * k, colour = COL[c.kind] || muted;
        if(!p.length){
          var via = mids ? Math.max(out + (c.y - out) * 0.47, floor + 5) : null;
          band(XA, out, XC, c.y, h, colour, via);
          if(via != null) floor = via + Math.max(h, 1);
        } else {
          var goal = (p[0].y + p[p.length - 1].y + p[p.length - 1].h - h) / 2, at = Math.max(out + (goal - out) * 0.5, floor + 2 * LEAD + 7), sum = 0;
          band(XA, out, XB, at, h, colour); bar(XB, at, h, colour);
          text(XB + BAR / 2, at - LEAD - 3, [c.label], figure(c), 'middle');
          p.forEach(function(q){ band(XB + BAR, at + sum, XC, q.y, q.h, colour); sum += q.h; });
          floor = at + Math.max(h, 1);
        }
        H = Math.max(H, floor);
        out += h;
      });
      starts.forEach(function(s){ bar(left, s.y, s.h, muted); text(left - 8, s.y + s.h / 2, s.say, s.fig, 'end'); });
      ends.forEach(function(o){ bar(XC, o.y, o.h, o.colour); text(XC + BAR + 8, o.mid, o.say, o.fig, 'start'); });
      return R.vector('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -4 ' + W + ' ' + Math.ceil(H + 8) + '">' + bands.join('') + bars.join('') + words.join('') + '</svg>');
    });
  };
})(window);
