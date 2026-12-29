/* ──────────────────────────────────────────────────────────────────────────
   Global Income Tax Calculator: the downloaded report in Indonesian

   Written in Indonesian from the facts in report-facts.js (their meaning is at
   the top of that file), under .claude/skills/bahasa-indonesia: a report's
   register, third person, *a foreign word* in italics. It is no translation of
   report.js and the two need not say the same things. The names of rules and
   inputs come from labels-id.js and the page; clean() sets for a report the few
   that are worded for the screen.
   How a report is built: _ref/report-guide.md.
   ────────────────────────────────────────────────────────────────────────── */
(function(global){
  'use strict';
  var CUR = { USD: 'dolar AS', EUR: 'euro', GBP: 'pound sterling', AUD: 'dolar Australia', SGD: 'dolar Singapura', IDR: 'rupiah', JPY: 'yen Jepang', CHF: 'franc Swiss', CAD: 'dolar Kanada',
    HKD: 'dolar Hong Kong', AED: 'dirham Uni Emirat Arab', CNY: 'yuan Tiongkok', KRW: 'won Korea', MYR: 'ringgit Malaysia', THB: 'baht Thailand', TWD: 'dolar Taiwan', SEK: 'krona Swedia', NOK: 'krone Norwegia',
    SAR: 'riyal Arab Saudi', QAR: 'riyal Qatar', BHD: 'dinar Bahrain', KWD: 'dinar Kuwait', OMR: 'rial Oman' };
  var MONTH = { Jan: 'Januari', Feb: 'Februari', Mar: 'Maret', Apr: 'April', Mei: 'Mei', Jun: 'Juni', Jul: 'Juli', Agu: 'Agustus', Sep: 'September', Okt: 'Oktober', Nov: 'November', Des: 'Desember' };
  // Rules worked out from a figure the reader gives, not from a published rate.
  var GIVEN = { usLocal: 'Tarif pajak penghasilan lokal', nlPens: 'Tarif iuran pensiun karyawan', frMut: 'Iuran asuransi kesehatan perusahaan' };

  function write(d, input, R){
    var F = global.GitcReport, x = F.facts(input), C = x.chart, eps = 0.5 / x.div;
    var PER = x.per === 'month' ? 'per bulan' : 'per tahun', cc = x.cc;

    /* ── Figures as a sentence says them ── */
    function sym(cur){ var s = x.money(0, cur).replace(/0$/, ''); return s === 'kr' ? cur + ' ' : s; }
    function trim(s){ return s.indexOf(',') < 0 ? s : s.replace(/,?0+$/, ''); }
    function num(v){ return R.group(Math.round(v)); }
    function full(v, cur){ return (Math.round(v) < 0 ? '−' : '') + sym(cur) + num(Math.abs(v)); }
    // US$22.100, Rp686 juta: as near() rounds it.
    function short(v, cur){
      var n = R.near(v), a = Math.abs(n), u = a >= 1e12 ? [1e12, ' triliun'] : a >= 1e9 ? [1e9, ' miliar'] : a >= 1e6 ? [1e6, ' juta'] : null;
      return (n < 0 ? '−' : '') + sym(cur) + (u ? trim(R.group(a / u[0], 2)) + u[1] : num(a));
    }
    // A round figure is said as it is, 7.250 as well as 7.300.
    function amt(v, cur){ var w = Math.round(v), tidy = Math.abs(v - w) < 0.005 && w % 10 === 0 && w < 1e5; return tidy && w % 100 && w < 1e4 ? full(w, cur) : (Math.abs(R.near(v) - v) >= 0.5 ? 'sekitar ' : '') + short(v, cur); }
    function pc(s){ return (s < -0.0005 ? '−' : '') + R.pct(Math.abs(s) < 0.0005 ? 0 : Math.abs(s)); }
    function pc1(s){ return s == null ? '–' : (s < -0.0005 ? '−' : '') + R.group(Math.abs(100 * s) + 1e-9, 1) + '%'; }

    /* ── Names ── */
    var jobs = x.jobs, paid = x.paid, m = paid.length;
    var oneLand = jobs.length > 1 && jobs.every(function(j){ return j.country === jobs[0].country; });
    function place(j){ return oneLand || !/, (AS|Kanada)$/.test(j.place) ? j.place.replace(/, (AS|Kanada|Inggris)$/, '') : j.place.replace(/, (AS|Kanada)$/, ' ($1)'); }
    var uniq = jobs.every(function(j, i){ return jobs.every(function(k, q){ return q === i || place(k) !== place(j); }); });
    // Places named within one country; England and Scotland say it themselves.
    var inLand = oneLand && uniq && jobs[0].country !== 'GB';
    function job(j){ return uniq ? 'pekerjaan di ' + place(j) : 'pekerjaan ' + j.n + ' di ' + place(j); }
    function label(j){ return uniq ? place(j) : R.cap(job(j)); }
    function group(list){ return uniq ? 'pekerjaan di ' + R.list(list.map(place)) : R.list(list.map(job)); }
    function at(idx){ return idx.map(function(i){ return jobs[i]; }); }
    function all(n){ return 'ke' + R.count(n); }
    // Every job whose share reads the same as this one's.
    function like(list, k, j){ return list.filter(function(q){ return q[k] != null && pc1(q[k]) === pc1(j[k]) || q === j; }); }

    // Words written for the screen, set for a report.
    function clean(s, cur){
      return String(s).replace(/ Isi tarifnya di tab Detail\./, '').replace(/, (sudah termasuk|dibagi ke) (di )?(pajak[^,]*?|IRPF|IRPEF)( di atas|nya)?$/, function(_, a, b, tax){ return ', sudah termasuk dalam ' + tax; })
        .replace('dana pensiunmu', 'dana pensiun karyawan').replace(/, bagianmu$/, ', bagian karyawan').replace('rumah tinggalmu', 'tempat tinggal')
        .replace('Pastikan angkanya ke bagian payroll perusahaanmu.', 'Angkanya perlu dipastikan kepada bagian *payroll* pemberi kerja.')
        .replace('yang belum dimuat di sini', 'yang belum tersedia').replace(/belum dimuat/g, 'belum tersedia').replace(/belum bisa dihitung/g, 'belum dapat dihitung').replace('Sumber berbeda soal', 'Sumber yang ada berbeda mengenai').replace('Hitungan ini', 'Perhitungan ini')
        .replace(/bisa terbaca terlalu tinggi/, 'dapat terlalu tinggi').replace(/\bbisa\b/g, 'dapat').replace(/ekspat\b/g, 'ekspatriat')
        .replace(/\b(\d{1,2}) (Jan|Feb|Mar|Apr|Jun|Jul|Agu|Sep|Okt|Nov|Des)\b/g, function(_, day, mon){ return day + ' ' + MONTH[mon]; })
        .replace(/\bkr(?=\d)/g, cur ? cur + ' ' : '')
        .replace(/low income tax offset|foreign resident|Medicare levy surcharge|Medicare levy|personal allowance|CT benefit recapture|taxpayer credit|tax treaty|BC tax reduction|work premium|net chargeable income|standard deduction|basic personal amount|Canada employment|splitting|forfait|cadre|trinnskatt|trygdeavgift|grundavdrag|mínimo de existência|key employee|nonresident alien|salary norm|décote|(?<=\d )part(?=\))|\bruling\b|(?<=\()single(?=\))|\bcounty\b|\bsuper\b/gi, '*$&*')
        .replace(/([฿₩¥$€£]\s?)(\d{1,3}(?:,\d{3})+)(?!\d)/g, function(_, a, b){ return a + b.replace(/,/g, '.'); });
    }
    function plain(s){ return s.replace(/\*/g, ''); }
    // An Indonesian name in the middle of a sentence; Medicare levy and IRPEF keep their capitals.
    function lower(s){ return /^\*?(Pajak|Iuran|Pensiun|Dana|Asuransi|Potongan|Pinjaman|Biaya|Tambahan|Super|Skema|Pemotongan|Pemberi|Perawatan|Pilar|Penghasilan|Gaji|Risiko|Premi|Bagian|Kredit|Pengurang|Kuosien|Keringanan|Tunjangan|Batas)\b/.test(s) ? s.replace(/[A-Z]/, function(c){ return c.toLowerCase(); }) : s; }
    function named(l){ return lower(clean(String(l.label).replace(/ \([^()]*\)$/, '')).replace(/^([^,(]+), ([^()]+)$/, '$1 ($2)')); }
    function year(j){ var y = clean(j.year); return /^\d/.test(y) ? 'aturan tahun pajak ' + y : /^YA/.test(y) ? 'aturan ' + y : 'aturan untuk ' + lower(y); }
    function holiday(j){ return j.ok && Math.abs(j.gross - j.entered) > 0.5; }
    function every(j){ return j.period === 'monthly' ? 'per bulan' : 'per tahun'; }

    // What leaves the pay of these jobs, by name.
    function parts(list){
      var some = function(k){ return list.some(function(j){ return j.own[k] > eps; }); };
      return [some('incomeTax') && 'pajak penghasilan', some('contrib') && 'iuran jaminan sosial', some('other') && 'potongan gaji lainnya'].filter(Boolean);
    }
    var solo = m === 1 || x.twins, me = paid[0], rest = jobs.filter(function(j){ return j.ok && !j.paid; }), out = jobs.filter(function(j){ return !j.ok; });
    var tieAll = x.tie && x.tied.length === m;
    var order = x.allNet ? x.cheap : x.ranked, last = order[order.length - 1];
    var byKeep = paid.slice().sort(function(a, b){ return b.keep - a.keep; }), high = byKeep[0], low = byKeep[m - 1], even = pc(high.keep) === pc(low.keep);
    var lines = C.lines, zones = C.zones, amount = C.measure === 'amount', Lo = amt(C.lo, C.cc), Hi = amt(C.xMax, C.cc);
    var varied = paid.some(function(j){ return j.curShown !== paid[0].curShown; });

    var pics = F.draw(R, x, input, {
      xAxis: 'Gaji kotor per tahun', xAxisCur: function(cur){ return 'Gaji kotor per tahun (' + cur + ')'; }, yPct: 'Porsi gaji bersih dari gaji kotor', yAmount: function(cur){ return 'Gaji bersih per tahun (' + cur + ')'; },
      series: label, pctTick: function(n){ return String(n).replace('.', ',') + '%'; }
    });

    d.cover({
      title: 'Gaji Bersih dan Pajak',
      subtitle: solo ? (me.solved ? 'Gaji kotor untuk gaji bersih ' + mine('target') + ' ' + PER : 'Gaji kotor ' + mine('gross') + ' ' + PER) + ' di ' + place(me)
        : x.allNet ? 'Gaji kotor untuk gaji bersih ' + amt(me.cmp.target, cc) + ' ' + PER : 'Perbandingan gaji bersih ' + R.count(m) + ' pekerjaan',
      of: ['Tempat kerja', R.list(names(jobs)) + (inLand ? ' (' + jobs[0].name + ')' : '')]
    });

    /* ── 1 ── */
    d.section('Ringkasan Eksekutif');
    opening(); answer(); shares(); if(solo) absent(); d.p(level(true)); if(!solo) absent(); reading();

    /* ── 2 ── */
    d.section('Metodologi');
    d.p((x.one ? 'Gaji bersih' : 'Gaji bersih setiap pekerjaan') + ' dihitung untuk satu tahun penuh menurut aturan pajak dan jaminan sosial di tempat kerja, dalam mata uang gaji.' + (x.per === 'month' ? ' Jumlah per bulan adalah jumlah setahun dibagi dua belas.' : ''));
    d.h('Gaji bersih');
    d.p('Gaji bersih adalah gaji kotor setelah dikurangi potongan gaji' + (x.has.benefit ? ', ditambah uang tunai bebas pajak yang diterima karyawan.' : '.'));
    d.math(x.has.benefit ? 'net_b' : 'net');
    d.where([['N', 'gaji bersih'], ['G', 'gaji kotor'], ['T', 'pajak penghasilan, baik pusat maupun daerah'], ['S', 'iuran jaminan sosial yang ditanggung karyawan'],
      ['O', 'potongan gaji lainnya' + (x.has.other ? '' : ', yang nilainya nol dalam perhitungan ini')], x.has.benefit && ['B', 'uang tunai bebas pajak']]);
    if(x.has.taxable){
      var adds = x.ok.some(function(j){ return j.rules.some(function(l){ return l.base > 0; }); });
      d.h('Penghasilan kena pajak');
      d.p('Pajak penghasilan tidak selalu dikenakan atas seluruh gaji kotor. Gaji kotor lebih dahulu dipotong dengan pengurang penghasilan yang berlaku di negara tempat bekerja, dan hasilnya tidak pernah di bawah nol.');
      d.math('taxable');
      d.where([['Y', 'penghasilan kena pajak'], ['G', 'gaji kotor'], ['A', adds ? 'tambahan penghasilan, yaitu premi yang dibayar pemberi kerja dan ikut dikenai pajak' : 'tambahan penghasilan, yang nilainya nol dalam perhitungan ini'], ['D', 'pengurang penghasilan, seperti batas bebas pajak dan iuran yang boleh dikurangkan']]);
    }
    if(x.has.bands){
      var climbs = x.ok.filter(function(j){ return j.rows.some(function(r){ return r.cls === 'band' && / naik ke /.test(r.label); }); });
      var credit = x.ok.some(function(j){ return j.rules.some(function(l){ return l.kind === 'credit' && l.amount > 0; }) || j.rows.some(function(r){ return r.cls === 'band' && /^Dikurangi/.test(r.label); }); });
      d.h('Lapisan tarif');
      d.p('Pajak penghasilan bertingkat dihitung per lapisan. Tiap tarif hanya berlaku untuk bagian penghasilan kena pajak yang berada di dalam lapisannya.' + (x.has.taxable ? '' : ' Dalam perhitungan ini tidak ada pengurang penghasilan, sehingga penghasilan kena pajak sama dengan gaji kotor.'));
      d.math('bands');
      d.where([['t', 'pajak menurut lapisan tarif'], ['Y', 'penghasilan kena pajak'], ['r', 'tarif lapisan ke-k'], ['L', 'batas atas lapisan ke-k; lapisan pertama mulai dari nol'], ['m', 'jumlah lapisan']]);
      d.p(credit && 'Kredit pajak dikurangkan dari pajak yang dihasilkan rumus ini.', climbs.length && 'Di ' + R.list(names(climbs)) + ', tarif pada sebagian lapisan naik secara berangsur, dan pajaknya dihitung dengan rumus resmi untuk lapisan itu.');
    }
    d.h('Tarif marginal');
    d.p('Tarif marginal adalah bagian dari kenaikan gaji yang menjadi potongan gaji. Kenaikan yang dihitung adalah 1% dari gaji kotor.');
    d.math('marginal');
    d.where([['M', 'tarif marginal'], ['NG', 'gaji bersih pada gaji kotor G']]);
    if(x.has.solved){
      d.h('Gaji kotor untuk gaji bersih yang diinginkan');
      d.p('Jika yang diketahui adalah gaji bersih yang diinginkan, gaji kotornya adalah gaji kotor terkecil yang menghasilkan gaji bersih sebesar itu. Pencariannya dilakukan bertahap sampai ketelitian setengah satuan mata uang per tahun.');
      d.math('solve');
      d.where([['Gs', 'gaji kotor yang dibutuhkan'], ['Nw', 'gaji bersih yang diinginkan'], ['NG', 'gaji bersih pada gaji kotor G']]);
    }
    if(x.fx.needed){
      d.h('Konversi mata uang');
      d.p('Pajak dan iuran dihitung dalam mata uang gaji. Kurs hanya dipakai untuk menyajikan hasilnya dalam mata uang yang sama.');
      d.math('fx');
      d.where([['xa', 'jumlah dalam mata uang asal'], ['xb', 'jumlah dalam mata uang tujuan'], ['fa', 'nilai satu dolar AS dalam mata uang asal dan mata uang tujuan']]);
    }
    d.h('Berbagai tingkat gaji kotor');
    d.p('Perhitungan yang sama diulang pada 60 tingkat gaji kotor, dari ' + Lo + ' sampai ' + Hi + ' per tahun. Batas atasnya adalah dua setengah kali gaji kotor ' + (paid.length > 1 && !x.twins ? 'terbesar' : 'yang dihitung') + '. Status dan keadaan karyawan tidak berubah pada setiap tingkat gaji.');

    /* ── 3 ── */
    d.section('Asumsi');
    d.p('Perhitungan ini memakai asumsi berikut. Hasilnya dapat berubah jika salah satunya tidak sesuai dengan keadaan sebenarnya.');
    d.h('Penghasilan');
    d.bullets(['Hanya penghasilan dari satu pekerjaan selama satu tahun penuh yang dihitung. Bonus, saham, tunjangan natura, dan penghasilan lain tidak termasuk.',
      'Keringanan berdasarkan perjanjian penghindaran pajak berganda dan kredit pajak luar negeri tidak dihitung.',
      x.ok.some(function(j){ return j.rules.some(function(l){ return l.kind === 'employer'; }); }) && 'Iuran yang ditanggung pemberi kerja tidak mengurangi gaji bersih.',
      !solo && names(paid).length > 1 && 'Biaya hidup di tiap tempat tidak dihitung.']
      .concat(x.ok.filter(holiday).map(function(j){ return 'Untuk ' + job(j) + ', ada uang liburan 8% di luar gaji pokok. Uang itu termasuk dalam gaji kotor dan ikut dikenai pajak.'; })));
    d.h('Aturan pajak');
    d.bullets(rules());
    if(out.length){
      d.h('Pekerjaan yang tidak dihitung');
      d.bullets(out.map(function(j){ return R.cap(job(j)) + ' tidak dapat dihitung. ' + end(clean(j.unsupported)); }));
    }
    if(x.fx.needed){
      d.h('Kurs');
      d.bullets([x.fx.live ? 'Kurs yang dipakai adalah kurs ' + date() + ' dari ' + x.fx.source.name + ' {ref:fx}.' : 'Kurs yang dipakai adalah kurs bawaan *tool* per ' + date() + ' {ref:fx}.', 'Kurs dianggap sama sepanjang tahun.',
        x.mixed && m > 1 && 'Peringkat pekerjaan dapat berubah jika kurs berubah.']);
    }

    /* ── 4 ── */
    d.section('Data Input');
    d.p(x.twins ? R.cap(all(m)) + ' pekerjaan memakai data yang sama, yaitu data berikut.' : x.one ? 'Perhitungan memakai data berikut.' : 'Setiap pekerjaan dihitung dengan data berikut.');
    (x.twins ? [me] : x.ok).forEach(function(j){
      d.h(x.twins ? 'Data ' + all(m) + ' pekerjaan' : label(j));
      d.pairs([x.twins && ['Tempat kerja', place(j)], [j.dir === 'net' ? 'Gaji bersih yang diinginkan' : 'Gaji kotor', full(j.amount, j.cur) + ' ' + every(j) + (holiday(j) ? ', belum termasuk uang liburan' : '')], ['Aturan yang dipakai', R.cap(year(j).replace(/^aturan (untuk )?/, '')) + (j.local && clean(j.year).toLowerCase().indexOf(j.local.toLowerCase()) < 0 ? ', ' + j.local : '')]]
        .concat(j.details.map(function(q){ return [clean(q[0]), q[1].kind === 'yes' ? 'Ya' : q[1].kind === 'no' ? 'Tidak' : clean(q[1].v, j.cur)]; })));
    });
    if(x.fx.needed){
      d.h('Nilai satu dolar AS');
      d.pairs(x.fx.rates.map(function(r){ return [R.cap(CUR[r.cur] || r.cur) + ' (' + r.cur + ')', R.group(r.perUsd, r.perUsd >= 1000 ? 0 : r.perUsd >= 100 ? 2 : 4)]; }));
    }
    sources();

    /* ── 5 ── */
    d.section('Hasil');
    d.p('Jumlah uang di bagian ini disajikan ' + PER + (varied ? '' : ' dalam ' + CUR[me.curShown]) + (x.per === 'month' ? ', kecuali pada grafik dan rincian perhitungan, yang disajikan per tahun.' : '.'), varied && 'Angka setiap pekerjaan disajikan dalam mata uang gajinya, sedangkan perbandingannya dalam ' + CUR[cc] + '.',
      !varied && paid.some(function(j){ return j.cur !== j.curShown; }) && 'Rincian perhitungan memakai mata uang gaji.', x.fx.needed && 'Kurs yang dipakai adalah kurs ' + date() + '.');
    metrics();
    if(solo) single(); else several();
    curve();
    (x.twins ? [me] : paid).forEach(detail);

    /* ── Section 1 ── */
    function names(list){ return list.map(place).filter(function(p, i, a){ return a.indexOf(p) === i; }); }
    function cuts(){ var p = parts(paid); return 'potongan gaji, yaitu ' + R.list(p.length ? p : ['pajak penghasilan', 'iuran jaminan sosial']); }
    function mine(k){ return amt(me.shown[k], me.curShown); }
    function paidAs(j){ return paid.filter(function(q){ return Math.abs(q.cmp.gross - j.cmp.gross) < eps; }); }
    function opening(){
      var what = 'gaji bersih (*take-home pay*)';
      if(solo){
        var who = x.twins ? R.count(m) + ' pekerjaan di ' + place(me) + ' yang memakai data yang sama' : 'pekerjaan di ' + place(me);
        d.p(me.solved ? 'Laporan ini menghitung gaji kotor yang dibutuhkan agar ' + who + ' menghasilkan ' + what + ' ' + mine('target') + ' ' + PER + '.' : 'Laporan ini menghitung ' + what + ' dari ' + who + (x.twins ? ', yaitu' : ' dengan') + ' gaji kotor ' + mine('gross') + ' ' + PER + (holiday(me) ? ', termasuk uang liburan' : '') + '.',
          'Gaji bersih adalah gaji kotor setelah dikurangi ' + cuts() + '.');
        return;
      }
      var gross = paid.slice().sort(function(a, b){ return a.cmp.gross - b.cmp.gross; }), g0 = gross[0], g1 = gross[m - 1], same = g1.cmp.gross - g0.cmp.gross < eps;
      var spot = names(paid), where = inLand ? ' di ' + me.name + ', masing-masing di ' + R.list(spot) : spot.length === 1 ? ' di ' + spot[0] : uniq ? ', masing-masing di ' + R.list(spot) : ', yaitu ' + group(paid);
      if(x.allNet) d.p('Laporan ini membandingkan gaji kotor yang dibutuhkan agar ' + R.count(m) + ' pekerjaan menghasilkan ' + what + ' yang sama, yaitu ' + amt(me.cmp.target, cc) + ' ' + PER + '. ' + R.cap(all(m)) + ' pekerjaan itu berada' + (inLand ? ' di ' + me.name + ', masing-masing di ' : ' di ') + R.list(spot) + '.',
        'Gaji bersih adalah gaji kotor setelah dikurangi ' + cuts() + '.');
      else d.p('Laporan ini membandingkan ' + what + ' dari ' + R.count(m) + ' pekerjaan' + where + '.', 'Gaji bersih adalah gaji kotor setelah dikurangi ' + cuts() + '.',
        same ? 'Gaji kotornya sama, yaitu ' + amt(g0.cmp.gross, cc) + ' ' + PER + '.' : short(g0.cmp.gross, cc) === short(g1.cmp.gross, cc) ? 'Gaji kotornya hampir sama, yaitu ' + amt(g1.cmp.gross, cc) + ' ' + PER + '.' : 'Gaji kotornya ' + (m > 2 ? 'mulai dari ' : '') + amt(g0.cmp.gross, cc) + ' ' + PER + ' untuk ' + group(paidAs(g0)) + (m > 2 ? ' hingga ' : ' dan ') + amt(g1.cmp.gross, cc) + ' untuk ' + group(paidAs(g1)) + '.');
    }

    // What leaves the reader's first question answered: the figure, and the ranking.
    function answer(){
      if(solo){
        var one = x.twins ? 'Gaji bersih tiap pekerjaan' : 'Gaji bersihnya';
        if(me.solved) d.p('Gaji kotor yang dibutuhkan ' + mine('gross') + ' ' + PER + (x.twins ? ' untuk tiap pekerjaan' : '') + (holiday(me) ? ', termasuk uang liburan' : '') + '.', taken(me));
        else d.p(me.own.taken < eps && me.own.taken > -eps ? one + ' sama, yaitu ' + mine('net') + ' ' + PER + ', karena tidak ada potongan gaji.' : one + ' ' + mine('net') + ' ' + PER + ', atau setara dengan ' + pc(me.keep) + ' dari gaji kotor.', me.own.taken >= eps && taken(me));
        return;
      }
      var b = x.best, n = x.next, cause = why();
      if(tieAll) d.p(x.allNet ? 'Gaji kotor yang dibutuhkan ' + all(m) + ' pekerjaan sama, yaitu ' + amt(b.cmp.gross, cc) + ' ' + PER + '.' : 'Gaji bersih ' + all(m) + ' pekerjaan sama, yaitu ' + amt(b.cmp.net, cc) + ' ' + PER + '.');
      else if(x.tie) d.p((x.allNet ? 'Gaji kotor terkecil, yaitu ' : 'Gaji bersih terbesar, yaitu ') + amt(x.allNet ? b.cmp.gross : b.cmp.net, cc) + ' ' + PER + (x.allNet ? ', sama-sama cukup untuk ' : ', sama-sama dihasilkan oleh ') + group(x.tied) + '.', far());
      else if(x.allNet) d.p(R.cap(job(b)) + ' membutuhkan gaji kotor paling kecil, yaitu ' + amt(b.cmp.gross, cc) + ' ' + PER + '. ' + (m > 2 ? 'Urutan kedua ditempati ' + job(n) + ', yang' : R.cap(job(n))) + ' membutuhkan ' + amt(x.gap, cc) + ' lebih banyak' + (x.close ? ', atau kurang dari 1%.' : '.'), far(), cause);
      else if(short(x.gap, cc) === short(b.cmp.net, cc)) d.p('Gaji bersih terbesar berasal dari ' + job(b) + ', yaitu ' + amt(b.cmp.net, cc) + ' ' + PER + '. Gaji bersih dari ' + job(n) + (m > 2 ? ', yang berada di urutan kedua,' : '') + ' jauh lebih kecil, yaitu ' + amt(n.cmp.net, cc) + '.', cause);
      else d.p('Gaji bersih terbesar berasal dari ' + job(b) + ', yaitu ' + amt(b.cmp.net, cc) + ' ' + PER + '. Jumlah itu ' + (x.close ? 'hanya ' : '') + amt(x.gap, cc) + ' lebih besar daripada gaji bersih dari ' + job(n) + (m > 2 ? ', yang berada di urutan kedua' : '') + (x.close ? ', atau kurang dari 1%.' : '.'), cause);
    }
    function far(){ return m > 2 && last !== x.next && !(x.tied.indexOf(last) >= 0) ? x.allNet ? 'Gaji kotor paling besar dibutuhkan oleh ' + job(last) + ', yaitu ' + amt(last.cmp.gross, cc) + '.' : 'Gaji bersih terkecil berasal dari ' + job(last) + ', yaitu ' + amt(last.cmp.net, cc) + '.' : ''; }
    function taken(j){
      var p = parts([j]);
      return p.length ? 'Selisihnya' + (j.solved ? ' dengan gaji bersih' : '') + ', ' + mine('taken') + ', dipotong untuk ' + R.list(p) + '.' : '';
    }
    // Pay or what is taken from it: what puts the first ahead of the second. The figures are in section 5.
    function why(){
      if(x.allNet || x.tie) return '';
      var g = x.lead.gross, s = x.lead.saved, both = 'kedua pekerjaan teratas';
      if(m === 2) both = 'kedua pekerjaan';
      if(paid.every(function(j){ return Math.abs(j.cmp.gross - x.best.cmp.gross) < eps; })) return 'Karena gaji kotornya sama, selisih itu seluruhnya berasal dari potongan gaji yang lebih kecil.';
      if(Math.abs(g) < eps) return 'Gaji kotor ' + both + ' sama, sehingga selisih itu seluruhnya berasal dari potongan gaji yang lebih kecil.';
      if(Math.abs(s) < eps) return 'Selisih itu seluruhnya berasal dari gaji kotor yang lebih besar, karena ' + (x.best.cmp.taken < eps ? 'tidak ada potongan gaji pada ' + both + '.' : 'potongan gaji ' + both + ' sama besar.');
      if(g > 0) return s > 0 ? R.cap(job(x.best)) + ' memiliki gaji kotor yang lebih besar dan potongan gaji yang lebih kecil.' : 'Potongan gaji ' + job(x.best) + ' memang lebih besar, tetapi tambahan potongan itu lebih kecil daripada kelebihan gaji kotornya.';
      return 'Gaji kotor ' + job(x.best) + ' justru lebih kecil, tetapi kekurangan itu tertutup oleh potongan gaji yang lebih kecil.';
    }
    // The share kept, highest and lowest, and pay that no tax is taken from.
    function shares(){
      if(solo){
        var k = me.marginal, share = me.takenShare;
        if(k == null || !parts([me]).length) return;
        d.p(k > 1.0005 ? 'Jika gaji kotor naik 1%, gaji bersih justru turun karena tambahan potongan gaji lebih besar daripada kenaikan itu.'
          : k < -0.0005 ? 'Jika gaji kotor naik 1%, gaji bersih naik lebih banyak daripada kenaikan itu karena potongan gaji berkurang.'
          : pc(k) === '0%' ? 'Jika gaji kotor naik 1%, seluruh kenaikan itu menjadi tambahan gaji bersih.'
          : 'Jika gaji kotor naik 1%, ' + pc(k) + ' dari kenaikan itu menjadi potongan gaji. ' + (pc(k) === pc(share) ? 'Porsi itu sama dengan porsi potongan dari seluruh gaji.' : 'Porsi itu lebih ' + (k > share ? 'besar' : 'kecil') + ' daripada porsi potongan dari seluruh gaji, yaitu ' + pc(share) + '.'));
        return;
      }
      if(!parts(paid).length){ if(m > 2 || x.tie || x.allNet) d.p('Tidak ada potongan gaji pada ' + all(m) + ' pekerjaan, sehingga gaji bersih sama dengan gaji kotor.'); return; }
      var free = paid.filter(function(j){ return x.has.noTax.indexOf(j) >= 0; }), clear = free.filter(function(j){ return !parts([j]).length; });
      var hi = like(paid, 'keep', high), lo = like(paid, 'keep', low), rank = !x.allNet && !x.tie;
      d.p(even ? 'Gaji bersih setara dengan ' + pc(high.keep) + ' dari gaji kotor pada ' + all(m) + ' pekerjaan.'
          : 'Gaji bersih setara dengan ' + pc(high.keep) + ' dari gaji kotor untuk ' + group(hi) + (high.keep - low.keep < 0.1 ? ' dan ' : ', tetapi hanya ') + pc(low.keep) + ' untuk ' + group(lo) + (rank && lo.length === 1 && low === x.best ? ', yang gaji bersihnya terbesar.' : '.'),
        !even && rank && hi.concat(lo).indexOf(x.best) < 0 && 'Untuk ' + job(x.best) + ', yang gaji bersihnya terbesar, porsinya ' + pc(x.best.keep) + '.',
        free.length > 0 && 'Gaji di ' + R.list(names(free)) + ' tidak dikenai pajak penghasilan' + (clear.length === free.length ? ' maupun iuran jaminan sosial.' : '.'));
    }

    // The same pay in every place, along the drawn range. Pay on it is always a year's.
    function level(brief){
      if(!zones.length || x.twins) return solo && brief ? falling() : '';
      // The axis is in the first job's currency, the summary in the one the jobs are compared in.
      var sum = function(v){ return brief && !solo ? amt(input.convert(v, C.cc, cc), cc) : amt(v, C.cc); };
      var head = 'Jika semua pekerjaan memiliki gaji kotor yang sama, ', many = zones.length;
      var pos = function(z){ return z.lead.length === lines.length ? 'gaji bersih semua pekerjaan sama besar' : z.lead.length > 1 ? group(at(z.lead)) + ' sama-sama menghasilkan gaji bersih terbesar' : 'gaji bersih terbesar berasal dari ' + group(at(z.lead)); };
      if(C.same) return !brief ? '' : head + 'gaji bersihnya juga sama pada setiap tingkat gaji yang dihitung.';
      if(many === 1){
        var z = zones[0], whole = z.lo < C.lo * 1.5 && z.hi > 0.98 * C.xMax;
        return head + pos(z) + (whole ? ' pada setiap tingkat gaji yang dihitung' : '') + ', dari ' + sum(z.lo) + ' sampai ' + sum(z.hi) + ' per tahun.';
      }
      if(many === 2) return head + pos(zones[0]) + ' sampai gaji kotor ' + sum(zones[0].hi) + ' per tahun. Di atas gaji itu, ' + pos(zones[1]) + '.';
      var top = zones[many - 1];
      return head + 'pekerjaan dengan gaji bersih terbesar berganti ' + R.count(many - 1) + ' kali seiring kenaikan gaji. Pergantian terakhir terjadi pada gaji kotor ' + sum(top.lo) + ' per tahun, dan di atasnya ' + pos(top) + '.';
    }
    function falling(){
      var l = lines.filter(function(q){ return jobs[q.job] === me; })[0];
      if(!l || l.at.lo == null || l.at.hi == null || !parts([me]).length) return '';
      var a = amount ? l.at.lo / C.lo : l.at.lo, b = amount ? l.at.hi / C.xMax : l.at.hi;
      return pc(a) === pc(b) ? '' : 'Porsi gaji bersih berubah menurut besarnya gaji, dari ' + pc(a) + ' pada gaji kotor ' + Lo + ' per tahun menjadi ' + pc(b) + ' pada gaji kotor ' + Hi + ' per tahun.';
    }
    // Jobs that have no figure to rank.
    function absent(){
      if(rest.length) d.p('Gaji untuk ' + group(rest) + ' bernilai nol, sehingga ' + (m > 1 ? 'pekerjaan itu tidak ikut dibandingkan.' : 'tidak ada gaji bersih yang dapat dibandingkan.'));
      if(out.length) d.p(R.cap(group(out)) + ' tidak dapat dihitung' + (m > 1 ? ' dan tidak ikut dibandingkan' : '') + '. Penyebabnya dijelaskan di {sec:Asumsi}.');
    }
    function reading(){
      var tight = x.next && !x.allNet && !x.tie && x.best.cur !== x.next.cur ? x.best.cmp.net / x.next.cmp.net - 1 : 1;
      d.p(!solo && names(paid).length > 1 && 'Biaya hidup di tiap tempat tidak dihitung, sehingga gaji bersih ' + (x.allNet || tieAll ? 'yang sama belum tentu memiliki daya beli yang sama.' : 'terbesar belum tentu memiliki daya beli terbesar.'),
        x.fx.needed && (!solo || me.curShown !== me.cur) && 'Jumlah uang ' + (solo ? 'disajikan dalam ' : 'dikonversi ke ') + CUR[solo ? me.curShown : cc] + ' dengan kurs ' + date() + '.',
        tight < 0.15 && 'Penguatan ' + CUR[x.next.cur] + ' sekitar ' + pc(tight) + ' terhadap ' + CUR[x.best.cur] + ' sudah cukup untuk menyamakan gaji bersih kedua pekerjaan' + (m > 2 ? ' teratas.' : '.'),
        'Asumsi selengkapnya ada di {sec:Asumsi}, sedangkan rincian perhitungannya ada di {sec:Hasil}.');
    }
    function date(){ return clean(x.fx.date); }
    d.source('fx', x.fx.source.name + ', kurs harian, ' + date() + '.', x.fx.source.url);
    function end(s){ return /[.!?]$/.test(s) ? s : s + '.'; }

    /* ── Section 3 ── */
    function rules(){
      var by = [], items = [];
      x.ok.forEach(function(j){ var y = year(j), q = by.filter(function(b){ return b.y === y; })[0]; if(q) q.jobs.push(j); else by.push({ y: y, jobs: [j] }); });
      by.forEach(function(b){ items.push((by.length > 1 ? 'Gaji di ' + R.list(names(b.jobs)) : x.one ? 'Gaji' : 'Gaji setiap pekerjaan') + ' dihitung menurut ' + b.y + '.' + (/ YA\d/.test(b.y) ? ' YA adalah singkatan dari *year of assessment*, tahun penetapan pajak.' : '')); });
      var done = {}, add = function(s){ if(s && !done[s]){ done[s] = 1; items.push(s); } };
      x.ok.forEach(function(j){
        if(j.local && clean(j.year).toLowerCase().indexOf(j.local.toLowerCase()) < 0) add('Pajak daerah di ' + place(j) + ' mengikuti aturan ' + j.local + '. Daerah lain dapat memiliki tarif yang berbeda.');
        if(j.country === 'NL') add('Pajak penghasilan di Belanda sudah mencakup iuran jaminan sosial nasional, sehingga iuran itu tidak dicantumkan tersendiri.');
        if(j.country === 'AU' && j.rules.some(function(l){ return l.id === 'auMed' && l.amount > 0; })) add('Pajak penghasilan di Australia mencakup *Medicare levy*, iuran 2% untuk layanan kesehatan publik.');
        (j.notes || []).forEach(function(n){ add(end(clean(n))); });
        j.rules.filter(function(l){ return l.status === 'assumption' && /^(tax|social|credit)$/.test(l.kind); }).forEach(function(l){
          add(GIVEN[l.id] ? GIVEN[l.id] + ' di ' + place(j) + ' mengikuti angka pada {sec:Data Input}, bukan aturan resmi.' : '');
        });
      });
      return items;
    }

    /* ── Section 4 ── */
    function sources(){
      var by = [];
      x.ok.forEach(function(j){
        var q = by.filter(function(b){ return b.name === j.name; })[0];
        if(!q) by.push(q = { name: j.name, sites: [], keys: {}, st: {} });
        j.rules.forEach(function(l){
          if(!l.url) return;
          var site = l.url.replace(/^https?:\/\/(www\.)?/, '').split('/')[0];
          if(q.sites.indexOf(site) < 0){ q.sites.push(site); q.keys[site] = []; }
          var p = F.reference(l);
          if(p){ d.source(p.key, p.text, p.url); if(q.keys[site].indexOf(p.key) < 0) q.keys[site].push(p.key); }
          q.st[l.status] = 1;
        });
      });
      by = by.filter(function(b){ return b.sites.length; });
      if(!by.length) return;
      d.h('Sumber aturan');
      d.p('Status resmi berarti aturannya dikonfirmasi di laman pemerintah. Status sekunder berarti aturannya dikutip dari kantor akuntan, firma hukum, atau penyedia layanan penggajian.');
      d.table('sumber', { caption: 'Sumber aturan pajak dan jaminan sosial', cols: [{ head: 'Negara', left: true, w: 116 }, { head: 'Situs sumber', left: true, w: '*' }, { head: 'Status aturan', left: true, w: 92 }],
        rows: by.map(function(b){ return [b.name, b.sites.map(function(s){ return s + (b.keys[s].length ? ' {ref:' + b.keys[s].join(',') + '}' : ''); }).join(', '), b.st.official && b.st.secondary ? 'Resmi dan sekunder' : b.st.official ? 'Resmi' : 'Sekunder']; }) });
    }

    /* ── Section 5 ── */
    // As the table has it, or in millions where the figure would run past its box.
    function big(v, cur){ var s = full(v, cur); return s.length > (m > 3 ? 11 : m > 2 ? 14 : 18) ? short(v, cur) : s; }
    function metrics(){
      if(solo){
        d.metrics([{ label: me.solved ? 'Gaji kotor yang dibutuhkan' : 'Gaji kotor', value: big(me.shown.gross, me.curShown), sub: PER }, { label: 'Gaji bersih', value: big(me.shown.net, me.curShown), sub: pc1(me.keep) + ' dari gaji kotor' },
          { label: 'Potongan gaji', value: big(me.shown.taken, me.curShown), sub: pc1(me.takenShare) + ' dari gaji kotor' }, me.marginal != null && { label: 'Tarif marginal', value: pc1(me.marginal), sub: 'dari kenaikan gaji 1%' }].filter(Boolean));
      } else d.metrics(paid.map(function(j){ return { label: label(j), value: big(x.allNet ? j.shown.gross : j.shown.net, j.curShown), sub: x.allNet ? 'gaji kotor, ' + pc1(j.keep) + ' jadi gaji bersih' : 'gaji bersih, ' + pc1(j.keep) + ' dari gaji kotor' }; }));
    }
    function off(v){ return v > 0.5 ? '−' + num(v) : num(Math.abs(v) < 0.5 ? 0 : -v); }
    function single(){
      var j = me, v = j.shown, rows = [['Gaji kotor', num(v.gross), '100,0%']], part = function(name, a, sign){ rows.push([name, sign ? num(a) : off(a), pc1(a / v.gross)]); };
      d.h('Gaji bersih dan potongan gaji');
      d.p('{tab:gaji} menunjukkan pembagian gaji kotor' + (x.twins ? ' tiap pekerjaan' : '') + ' menjadi potongan gaji dan gaji bersih.');
      part('Pajak penghasilan', v.incomeTax + v.benefit); part('Iuran jaminan sosial', v.contrib); if(v.other > eps) part('Potongan gaji lainnya', v.other); if(v.benefit > eps) part('Uang tunai bebas pajak', v.benefit, 1);
      rows.push(['Gaji bersih', num(v.net), pc1(j.keep)]);
      d.table('gaji', { caption: 'Dari gaji kotor ke gaji bersih (' + j.curShown + ' ' + PER + ')', total: 1, cols: [{ head: 'Komponen', left: true }, { head: 'Jumlah' }, { head: 'Porsi dari\ngaji kotor' }], rows: rows, note: rounded() });
      d.p(biggest(j));
    }
    function several(){
      var other = paid.some(function(j){ return j.own.other > eps; }), ben = paid.some(function(j){ return j.own.benefit > eps; });
      d.h(x.allNet ? 'Gaji kotor yang dibutuhkan' : 'Perbandingan gaji bersih');
      d.p('{tab:gaji} menunjukkan potongan gaji dan gaji bersih setiap pekerjaan.' + (varied ? ' Kolom terakhir menyajikan gaji bersih dalam ' + CUR[cc] + ' agar dapat dibandingkan.' : ''));
      d.table('gaji', { caption: 'Gaji kotor, potongan gaji, dan gaji bersih (' + (varied ? 'mata uang gaji, ' : paid[0].curShown + ' ') + PER + ')',
        cols: [{ head: 'Pekerjaan', left: true }].concat(varied ? [{ head: 'Mata\nuang', left: true, w: 30 }] : [], [{ head: 'Gaji\nkotor' }, { head: 'Pajak\npenghasilan' }, { head: 'Iuran jaminan\nsosial' }], other ? [{ head: 'Potongan gaji\nlainnya' }] : [], ben ? [{ head: 'Uang tunai\nbebas pajak' }] : [], [{ head: 'Gaji\nbersih' }], varied ? [{ head: 'Gaji bersih\n(' + cc + ')' }] : []),
        rows: paid.map(function(j){ var v = j.shown; return [label(j)].concat(varied ? [j.curShown] : [], [num(v.gross), off(v.incomeTax + v.benefit), off(v.contrib)], other ? [off(v.other)] : [], ben ? [num(v.benefit)] : [], [num(v.net)], varied ? [num(j.cmp.net)] : []); }),
        note: rounded() });
      d.p(ranking());
      d.p('{tab:porsi} menunjukkan pembagian yang sama sebagai porsi dari gaji kotor, beserta tarif marginalnya.');
      d.table('porsi', { caption: 'Pembagian gaji kotor dan tarif marginal', cols: [{ head: 'Pekerjaan', left: true }, { head: 'Pajak\npenghasilan' }, { head: 'Iuran jaminan\nsosial' }].concat(other ? [{ head: 'Potongan gaji\nlainnya' }] : [], ben ? [{ head: 'Uang tunai\nbebas pajak' }] : [], [{ head: 'Gaji\nbersih' }, { head: 'Tarif\nmarginal' }]),
        rows: paid.map(function(j){ var v = j.own; return [label(j), pc1((v.incomeTax + v.benefit) / v.gross), pc1(v.contrib / v.gross)].concat(other ? [pc1(v.other / v.gross)] : [], ben ? [pc1(v.benefit / v.gross)] : [], [pc1(j.keep), pc1(j.marginal)]); }),
        note: 'Tarif marginal adalah bagian dari kenaikan gaji kotor 1% yang menjadi potongan gaji.' });
      var known = paid.filter(function(j){ return j.marginal != null; }).sort(function(a, b){ return b.marginal - a.marginal; }), t0 = known[0], t1 = known[known.length - 1];
      if(known.length > 1 && pc1(t0.marginal) !== pc1(t1.marginal)) d.p('Tarif marginal tertinggi berlaku untuk ' + group(like(paid, 'marginal', t0)) + ', yaitu ' + pc1(t0.marginal) + ', dan yang terendah untuk ' + group(like(paid, 'marginal', t1)) + ', yaitu ' + pc1(t1.marginal) + '.');
    }
    // The ranking in full figures. The two sides are worked from the figures as printed, so they add up to the lead.
    function ranking(){
      var b = x.best, n = x.next, r = Math.round, to = function(v){ return full(Math.abs(v), cc); };
      if(x.tie) return [x.allNet ? 'Gaji kotor yang dibutuhkan ' + group(x.tied) + ' sama, yaitu ' + full(b.cmp.gross, cc) + '.' : 'Gaji bersih dari ' + group(x.tied) + ' sama, yaitu ' + full(b.cmp.net, cc) + '.'];
      if(x.allNet){
        var g = r(n.cmp.gross) - r(b.cmp.gross);
        return [R.cap(job(n)) + ' membutuhkan gaji kotor ' + to(g) + ' lebih banyak daripada ' + job(b) + '. Gaji bersihnya sama, sehingga selisih itu berasal dari potongan gaji.'];
      }
      var gap = r(b.cmp.net) - r(n.cmp.net), dg = r(b.cmp.gross) - r(n.cmp.gross), s = gap - dg, first = 'Gaji bersih dari ' + job(b) + ' ' + to(gap) + ' lebih besar daripada gaji bersih dari ' + job(n) + '.';
      return [first, !dg ? 'Gaji kotor kedua pekerjaan itu sama, sehingga selisih itu seluruhnya berasal dari potongan gaji.' : !s ? 'Selisih itu sama dengan selisih gaji kotor kedua pekerjaan.'
        : dg < 0 ? 'Gaji kotor ' + job(b) + ' ' + to(dg) + ' lebih kecil, tetapi potongan gajinya ' + to(s) + ' lebih kecil.'
        : s > 0 ? 'Gaji kotor ' + job(b) + ' ' + to(dg) + ' lebih besar, dan potongan gajinya ' + to(s) + ' lebih kecil.' : 'Gaji kotor ' + job(b) + ' ' + to(dg) + ' lebih besar, sedangkan potongan gajinya hanya ' + to(s) + ' lebih besar.'];
    }
    // The largest single thing taken from a job's pay.
    function biggest(j){
      var top = j.rules.filter(function(l){ return /^(tax|social|other)$/.test(l.kind) && l.amount > 0.5; }).sort(function(a, b){ return b.amount - a.amount; }), cut = j.gross - j.net + j.benefit;
      if(!top.length) return 'Tidak ada potongan gaji pada pekerjaan ini, sehingga gaji bersih sama dengan gaji kotor.';
      var t = top[0], share = t.amount / j.gross, name = named(t);
      if(top.length > 1 && top[0].amount - top[1].amount < 0.5) return 'Dua potongan gaji terbesar sama besar, yaitu ' + name + ' dan ' + named(top[1]) + ', masing-masing ' + pc1(share) + ' dari gaji kotor.';
      return top.length === 1 ? 'Satu-satunya potongan gaji adalah ' + name + ', yaitu ' + pc1(share) + ' dari gaji kotor.' : 'Potongan gaji terbesar adalah ' + name + ', yaitu ' + pc1(share) + ' dari gaji kotor atau ' + pc(t.amount / cut) + ' dari seluruh potongan.';
    }

    function rounded(){
      return 'Angka dibulatkan, sehingga jumlahnya dapat berbeda satu satuan.' + (paid.some(function(j){ return j.country === 'NL'; }) ? ' Di Belanda, iuran jaminan sosial nasional dipungut bersama pajak penghasilan.' : '');
    }
    function read(y){ return y == null ? '–' : amount ? num(y) : pc1(y); }
    function curve(){
      var one = lines.length === 1 || x.twins;
      d.h('Gaji bersih pada berbagai tingkat gaji kotor');
      d.p('{fig:kurva} menunjukkan ' + (amount ? 'gaji bersih' : 'porsi gaji bersih') + ' pada gaji kotor dari ' + Lo + ' sampai ' + Hi + ' per tahun.', !amount && 'Porsi gaji bersih adalah gaji bersih dibagi gaji kotor.', C.curs.length > 1 && 'Tiap mata uang memiliki sumbu gaji kotor sendiri, dan semua sumbu disejajarkan menurut kurs.',
        lines.filter(function(l){ return l.at.own != null; }).length > 1 && !x.twins ? 'Garis vertikal putus-putus menandai gaji kotor tiap pekerjaan.' : 'Garis vertikal putus-putus menandai gaji kotor yang dihitung.');
      d.fig('kurva', pics, (amount ? 'Gaji bersih' : 'Porsi gaji bersih') + ' menurut gaji kotor per tahun');
      d.p(course(one), gaps(), x.ok.filter(holiday).length > 0 && 'Untuk ' + group(x.ok.filter(holiday)) + ', sumbu gaji kotor memakai gaji sebelum uang liburan.');
      if(!one) d.p(level(false));
      if(!one && zones.length > 3) stretch();
      steps(one);
    }
    function course(one){
      var flat = [], down = [], up = [], mixed = [];
      lines.forEach(function(l){ (l.shape === 'flat' ? flat : l.shape === 'down' ? down : l.shape === 'up' ? up : mixed).push(l); });
      var who = function(ls){ return group(ls.map(function(l){ return jobs[l.job]; })); }, what = amount ? 'Gaji bersih' : 'Porsi gaji bersih', n = lines.length, s = [];
      var say = function(ls, text){ if(ls.length) s.push(what + (one ? '' : ls.length === n ? ' pada semua pekerjaan' : ' dari ' + who(ls)) + ' ' + text); };
      if(x.twins && lines.length > 1) s.push('Garis ' + all(m) + ' pekerjaan berimpit karena datanya sama.');
      else if(C.same && n > 1) s.push('Garis semua pekerjaan berimpit karena potongan gajinya sama pada setiap tingkat gaji.');
      var strict = function(ls, way){ return ls.every(function(l){ var p = l.pts.filter(function(q){ return q.y != null; }), tol = amount ? 0.5 : 0.0005; return p.every(function(q, i){ return !i || way * (q.y - p[i - 1].y) > -tol; }); }); };
      say(down, (strict(down, -1) ? '' : 'secara umum ') + 'turun seiring kenaikan gaji kotor.'); say(up, (strict(up, 1) ? '' : 'secara umum ') + 'naik seiring kenaikan gaji kotor.'); say(mixed, 'naik turun seiring kenaikan gaji kotor: naik pada sebagian tingkat gaji dan turun pada tingkat lainnya.');
      flat.forEach(function(l, i){ if(i && flat.slice(0, i).some(function(q){ return read(q.min) === read(l.min); })) return; var ls = flat.filter(function(q){ return read(q.min) === read(l.min); }); say(ls, 'tetap ' + (l.max - l.min > 0.0005 && !amount ? 'sekitar ' : '') + (amount ? full(l.min, C.cc) : pc(l.max)) + ' pada setiap tingkat gaji.'); });
      var ends = lines.filter(function(l){ return l.at.hi != null; }).sort(function(a, b){ return b.at.hi - a.at.hi; });
      if(ends.length && !(flat.length === n)){
        var a = ends[0], b = ends[ends.length - 1], v = function(l){ return amount ? amt(l.at.hi, C.cc) : pc(l.at.hi); }, near = function(l){ return who(lines.filter(function(q){ return q.at.hi != null && v(q) === v(l); })); };
        if(one || v(a) === v(b)) s.push((amount ? 'Pada gaji kotor ' + Hi + ', gaji bersihnya ' : 'Pada gaji kotor ' + Hi + ', porsinya ') + v(a) + '.');
        else s.push('Pada gaji kotor ' + Hi + ', ' + (amount ? 'gaji bersihnya' : 'porsinya') + ' mulai dari ' + v(b) + ' untuk ' + near(b) + ' hingga ' + v(a) + ' untuk ' + near(a) + '.');
      }
      return s;
    }
    // A line that the rules do not cover from end to end.
    function gaps(){
      return lines.filter(function(l){ return l.holes; }).map(function(l){
        var seen = l.pts.filter(function(p){ return p.y != null; }), a = seen[0].x, b = seen[seen.length - 1].x, from = a > C.lo * 1.01, to = b < C.xMax * 0.99;
        return 'Garis untuk ' + job(jobs[l.job]) + (from ? ' baru dimulai pada gaji kotor ' + amt(a, C.cc) + (to ? ' dan berakhir pada ' + amt(b, C.cc) : '') : to ? ' berakhir pada gaji kotor ' + amt(b, C.cc) : ' terputus') + ' karena aturan untuk gaji ' + (from && to ? 'di luar rentang itu' : from ? 'di bawah jumlah itu' : to ? 'di atas jumlah itu' : 'pada bagian yang terputus') + ' belum tersedia.';
      });
    }
    // Who keeps the most, stretch by stretch, where a sentence would hold too many.
    function stretch(){
      d.p('{tab:rentang} menunjukkan pekerjaan dengan gaji bersih terbesar pada setiap rentang gaji kotor.');
      d.table('rentang', { caption: 'Pekerjaan dengan gaji bersih terbesar pada gaji kotor yang sama', cols: [{ head: 'Gaji kotor (' + C.cc + ' per tahun)', left: true, w: 170 }, { head: 'Gaji bersih terbesar', left: true, w: '*' }],
        rows: zones.map(function(z){ return ['Sekitar ' + num(R.near(z.lo)) + ' sampai ' + num(R.near(z.hi)), R.list(at(z.lead).map(label)) + (z.lead.length > 1 ? ' (sama besar)' : '')]; }),
        note: 'Rentang yang lebarnya kurang dari 1% dari seluruh rentang gaji pada grafik tidak dicantumkan.' });
    }
    function steps(one){
      var shown = one ? lines.slice(0, 1) : lines, at = shown[0].pts.filter(function(p){ return !p.own; }).filter(function(p, i){ return i % 6 === 5; });
      d.p('{tab:tingkat} memuat angka yang dipakai pada grafik untuk sepuluh tingkat gaji kotor.');
      d.table('tingkat', { caption: (amount ? 'Gaji bersih menurut gaji kotor (' + C.cc + ' per tahun)' : 'Porsi gaji bersih menurut gaji kotor'), cols: [{ head: 'Gaji kotor\n(' + C.cc + ' per tahun)', left: true }].concat(shown.map(function(l){ return { head: one ? amount ? 'Gaji bersih' : 'Porsi gaji bersih' : head(jobs[l.job]) }; })),
        rows: at.map(function(p){ return [num(p.x)].concat(shown.map(function(l){ var q = l.pts.filter(function(s){ return !s.own && s.x === p.x; })[0]; return read(q && q.y); })); }) });
    }
    function head(j){ return label(j).replace(/ (\(|di )/g, '\n$1'); }

    // Where a year of the pay goes, drawn over the tables that work it out. Gives what is read off it, for the sentence under it; null where there is no diagram.
    var told = false;
    function flow(j, name, unit){
      var f = F.flow(j, j.rows.map(function(r){ return r.amount == null ? null : Math.round(r.amount); }), function(r){ return R.cap(plain(clean(r.label, j.cur))); });
      if(!f || f.is !== 'flow') return null;
      d.p('{fig:alur' + j.n + '} menunjukkan ke mana gaji setahun mengalir, yaitu dari gaji kotor' + (f.adds.length ? ' dan uang tunai bebas pajak' : '') + ' di sisi kiri ke ' + (f.net.v < 0.5 ? 'setiap potongan gaji' : f.leaves.length ? 'gaji bersih dan setiap potongan gaji' : 'gaji bersih') + ' di sisi kanan.',
        !told && 'Lebar setiap aliran sebanding dengan jumlah uangnya, sedangkan persentase yang tertulis di gambar dihitung dari gaji kotor.');
      told = true;
      d.fig('alur' + j.n, F.sankey(R, f, { gross: 'Gaji kotor', net: 'Gaji bersih', money: function(v){ return full(v, j.cur); }, share: function(v){ return v < 0.0005 ? '<0,1%' : pc1(v); } }), 'Aliran dari gaji kotor ke ' + (f.net.v < 0.5 ? 'setiap potongan gaji' : 'gaji bersih') + name + ' (' + unit + ')');
      // One job's largest deduction is told with its first table.
      return { say: solo ? '' : biggest(j) };
    }

    // One job line by line, a year in its own currency, as the rules read.
    function detail(j){
      var secs = [], unit = j.cur + ' per tahun', name = x.twins || x.one ? '' : ', ' + label(j);
      j.rows.forEach(function(r){ if(r.op == null) secs.push({ rows: [] }); else secs[secs.length - 1].rows.push(r); });
      var take = secs.filter(function(s){ return s.rows.some(function(r){ return r.id === '' && r.cls === 'total' && r.op === '=' && /^Gaji bersih/.test(r.label); }); })[0];
      var i = secs.indexOf(take), base = i > 0 ? secs[0] : null, paidBy = secs[i + 1];
      var key = 'r' + j.n;
      // The steps in columns: what a total is made of stands beside it, never under it to be added twice.
      var sheet = function(rows){
        var depth = function(r){ return r.cls === 'band' ? 2 : r.cls === 'part' ? 1 : r.cls === 'aside' ? -1 : 0; };
        // A credit that the steps of the tax already show is not listed again, and what a tax was worked out from goes under the table, as it adds to nothing in it.
        var held = [], SUFFIX = /, sudah termasuk dalam .*$/;
        rows = rows.filter(function(r){ return depth(r) >= 0 || r.amount == null || !rows.some(function(q){ return depth(q) === 2 && /^Dikurangi/.test(q.label) && Math.round(q.amount) === Math.round(r.amount); }); });
        rows = rows.filter(function(r){ var name = clean(r.label, j.cur); if(depth(r) >= 0 || r.amount == null || !SUFFIX.test(name)) return true; if(r.amount > 0.5) held.push(lower(name.replace(SUFFIX, '')) + ', sebesar ' + full(r.amount, j.cur)); return false; });
        var bands = rows.some(function(r){ return depth(r) === 2; }), split = rows.some(function(r){ return depth(r) === 1; }), aside = rows.some(function(r){ return depth(r) < 0 && r.amount != null; });
        if(aside && !bands) split = true;
        var cols = [bands && 2, split && 1, 0].filter(function(q){ return q !== false; });
        var cells = rows.map(function(r){
          var k = depth(r), sign = k ? '' : r.op === '−' || r.op === '-' ? '−' : r.op === '+' ? '+' : '';
          if(k < 0) k = bands ? 2 : 1;
          return [clean(r.label, j.cur)].concat(cols.map(function(q){ return q !== k || r.amount == null ? '' : (Math.round(r.amount) ? sign : '') + num(r.amount); }), [r.cls === 'band' ? '' : r.status || '']);
        });
        var room = function(i){ return Math.max.apply(null, [56].concat(cells.map(function(c){ return Math.ceil(c[i].replace(/\./g, '').length * 5.4 + (c[i].split('.').length - 1) * 2.5) + 2; }))); };
        return { cols: [{ head: 'Komponen', left: true }].concat(cols.map(function(q, i){ return { head: q === 2 ? 'Perhitungan\npajak' : q ? 'Rincian' : 'Jumlah', w: room(i + 1) }; }), [{ head: 'Status', left: true, w: 46 }]), rows: cells,
          note: (bands && split ? 'Kolom Rincian memuat bagian dari angka di kolom Jumlah, dan kolom Perhitungan pajak memuat langkah untuk memperoleh pajaknya.' : bands ? 'Kolom Perhitungan pajak memuat langkah untuk memperoleh pajak di kolom Jumlah.' : split ? 'Kolom Rincian memuat bagian dari angka di kolom Jumlah.' : '') + (held.length ? ' Sudah diperhitungkan dalam pajak: ' + held.join('; ') + '.' : '') };
      };
      d.h(x.twins || x.one ? 'Rincian perhitungan' : 'Rincian ' + job(j));
      var way = flow(j, name, unit);
      if(base){
        d.p(way && way.say, '{tab:' + key + 'a} menunjukkan langkah dari gaji kotor ke penghasilan kena pajak.');
        var ta = sheet(base.rows);
        d.table(key + 'a', { caption: 'Penghasilan kena pajak' + name + ' (' + unit + ')', cols: ta.cols, total: 1, rows: ta.rows, note: ta.note });
      }
      d.p(way && !base && way.say, '{tab:' + key + 'b} menunjukkan langkah dari gaji kotor ke gaji bersih.', !solo && !way && biggest(j));
      var tb = sheet(take.rows), own = paidBy ? paidBy.rows.filter(function(r){ return r.amount > 0.5; }) : [];
      d.table(key + 'b', { caption: 'Gaji bersih' + name + ' (' + unit + ')', cols: tb.cols, total: 2, rows: tb.rows,
        note: [tb.note, own.length && 'Tidak termasuk dalam gaji bersih: ' + own.map(function(r){ return lower(clean(r.label, j.cur)).replace(/^pemberi kerja/, 'iuran pemberi kerja') + ', sebesar ' + full(r.amount, j.cur); }).join('; ') + '.'].filter(Boolean).join(' ') });
    }
  }

  global.ToolReport.define('global-income-tax-calculator', {
    name: 'Kalkulator Gaji Bersih dan Pajak Penghasilan',
    advice: 'pajak',
    disclaimer: 'Aturan pajak dan jaminan sosial dapat berubah setelah laporan ini dibuat. Perkiraan di dalamnya bukan slip gaji atau laporan pajak dan tidak menggantikan pendapat konsultan pajak di negara tempat bekerja.',
    write: write
  }, 'id');
})(window);
