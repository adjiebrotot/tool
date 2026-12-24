/* ──────────────────────────────────────────────────────────────────────────
   Sewa vs Beli Rumah: the downloaded report in Indonesian

   Written in Indonesian from the facts in report-facts.js (their meaning is at
   the top of that file), under .claude/skills/bahasa-indonesia: a report's
   register, third person, *a foreign word* in italics. It is no translation of
   report.js and the two need not say the same things.
   How a report is built: _ref/report-guide.md.

   One name a thing: skenario Beli, skenario Sewa, skenario Sewa Dulu, Beli
   Kemudian; kekayaan bersih; kas; biaya kumulatif; modal awal; anggaran
   perumahan; jangka waktu perhitungan (the horizon) and tenor KPR (the loan's).
   ────────────────────────────────────────────────────────────────────────── */
(function(global){
  'use strict';
  var RTB = 'Sewa Dulu, Beli Kemudian';
  var PER = { yearly: ' per tahun', monthly: ' per bulan', weekly: ' per minggu' };

  var MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];

  function write(d, input, R){
    var F = global.RvoFacts, x = F.facts(input), CUR = x.cur.trim(), H = x.H, L = x.lead, C = x.costLead, m = x.mort, r = x.rtb, b = x.band;

    /* ── Figures as a sentence says them ── */
    function trim(s){ return s.indexOf(',') < 0 ? s : s.replace(/,?0+$/, ''); }
    function sign(v){ return v <= -0.5 ? '−' : ''; }
    function full(v){ return sign(v) + x.cur + R.group(Math.round(Math.abs(v))); }
    // An amount the reader entered, with its cents where it has them.
    function given(v){ return x.cur + trim(R.group(v, Math.abs(v - Math.round(v)) < 0.005 ? 0 : 2)); }
    // Three figures of it: $1,19 juta, $416.000, $2.820.
    function rounded(v){ var a = Math.abs(v), s = a >= 1 ? Math.pow(10, Math.max(0, Math.floor(Math.log(a) / Math.LN10 + 1e-9) - 2)) : 1; return Math.round(a / s) * s; }
    function short(v){
      var a = rounded(v), u = a >= 1e12 ? [1e12, ' triliun'] : a >= 1e9 ? [1e9, ' miliar'] : a >= 1e6 ? [1e6, ' juta'] : null;
      return sign(v) + x.cur + (u ? trim(R.group(a / u[0], 2)) + u[1] : R.group(a));
    }
    function exact(v){ return Math.abs(rounded(v) - Math.abs(v)) <= 1e-6 * Math.max(1, Math.abs(v)); }
    function amt(v){ return (exact(v) ? '' : 'sekitar ') + short(v); }
    function pc(v){ return trim(R.group(v, 2)) + '%'; }
    function yr(y){ return 'tahun ke-' + y; }
    function clean(s){ return String(s).replace(/\*/g, '').replace(/\{/g, '(').replace(/\}/g, ')').trim(); }
    function grows(v, up, down, flat){ return v > 0 ? up + ' ' + pc(v) + ' per tahun' : v < 0 ? down + ' ' + pc(-v) + ' per tahun' : flat; }

    var diff = x.end.diff, win = L.way, slight = win !== 'tie' && Math.abs(diff) < 0.01 * Math.max(Math.abs(x.end.own), Math.abs(x.end.rent));
    var BUY = 'skenario Beli', RENT = 'skenario Sewa', NAME = { a: BUY, b: RENT }, ACT = { a: 'membeli', b: 'menyewa' };
    var upfront = [x.setup.total > 0.5 && 'biaya awal pembelian', x.selling > 0 && 'biaya penjualan'].filter(Boolean), net = [x.selling > 0 && 'biaya penjualan', x.parts.loanLeft > 0.5 && 'sisa pokok KPR'].filter(Boolean);
    var every = r ? 'semua skenario' : 'kedua skenario', free = x.rent.month < 0.005;
    var real = x.today && x.infl > 0, worth = x.infl > 0 ? x.today ? 'nilai hari ini' : 'nilai masa depan' : '';
    var level = m.periods.filter(function(p){ return p.from <= Math.min(H, m.term); }), one = level.length === 1, first = level[0];
    var paid = m.term <= H, big = Math.max(Math.abs(x.end.own), Math.abs(x.end.rent), Math.abs(diff), r ? Math.abs(r.end) : 0) >= 1e8;
    function rate(p){ return p.max - p.min > 1e-9 ? '*floating* ' + pc(p.min) + ' sampai ' + pc(p.max) : '*fixed* ' + pc(p.max); }

    var pics = F.draw(R, x, {
      x: 'Tahun', wealthY: 'Kekayaan bersih (' + CUR, costY: 'Biaya kumulatif (' + CUR, own: 'Skenario Beli', rent: 'Skenario Sewa', rtb: 'Skenario ' + RTB,
      num: function(v, k){ return R.group(v, k); }, units: ['', ' ribu', ' juta', ' miliar']
    });

    d.cover({
      title: 'Beli atau Sewa Rumah',
      subtitle: 'Perbandingan kekayaan bersih selama ' + H + ' tahun',
      of: ['Rumah', 'Harga ' + given(x.price) + ', ' + (free ? 'tanpa sewa' : 'sewa ' + amt(x.rent.month) + ' per bulan')]
    });

    /* ── 1 ── */
    d.section('Ringkasan Eksekutif');
    d.p('Sebuah rumah seharga ' + amt(x.price) + ' dapat dibeli ' + (x.outright ? 'secara tunai' : (x.down > 0 ? 'dengan DP (uang muka) ' + pc(x.down) + ' dan ' : 'tanpa DP (uang muka), dengan ') + loan()) + ', atau ' + (free ? 'ditempati tanpa membayar sewa' : 'disewa dengan biaya ' + amt(x.rent.month) + ' per bulan') + '.',
      'Laporan ini membandingkan kekayaan yang dihasilkan skenario Beli dan skenario Sewa selama ' + H + ' tahun.',
      r && 'Ada pula skenario ketiga, yaitu menyewa selama ' + r.year + ' tahun, lalu membeli rumah yang sama. Skenario ini disebut ' + RTB + '.',
      'Agar perbandingannya adil, ' + every + ' dimulai dengan modal awal yang sama dan memakai anggaran perumahan yang sama setiap bulan. Uang yang tidak terpakai disimpan sebagai kas' + (x.rfr > 0 ? ' dan memperoleh bunga ' + pc(x.rfr) + ' per tahun.' : x.rfr < 0 ? ', yang nilainya menyusut ' + pc(-x.rfr) + ' per tahun.' : ' tanpa bunga.'));
    d.p(answer(), 'Kekayaan bersih dihitung seolah-olah rumah dijual pada tahun itu: kas ditambah harga jual rumah' + (x.selling > 0 || !x.outright ? ', setelah dikurangi ' + R.list([x.selling > 0 && 'biaya penjualan', !x.outright && 'sisa pokok KPR'].filter(Boolean)) : '') + '. Di skenario Sewa tidak ada pembelian rumah, sehingga kekayaan bersihnya hanya berupa kas.');
    d.p(why());
    d.p(course());
    if(r) d.p(later());
    if(b) d.p(range());
    d.p(worth && 'Hasil perhitungan dinyatakan dalam ' + (x.today ? 'nilai hari ini, yaitu setelah disesuaikan dengan inflasi umum ' + pc(x.infl) + ' per tahun.' : 'nilai masa depan, yaitu nilai uang pada tahun masing-masing tanpa penyesuaian inflasi.'),
      'Hasil ini berlaku jika harga rumah ' + (free ? '' : Math.abs(x.growth - x.rent.growth) < 1e-9 ? 'dan sewa sama-sama ' : grows(x.growth, 'naik', 'turun', 'tidak berubah') + ' dan sewa ') + grows(free ? x.growth : x.rent.growth, 'naik', 'turun', 'tidak berubah') + ' selama jangka waktu perhitungan. Pajak atas bunga kas dan atas keuntungan penjualan rumah tidak dihitung.',
      'Asumsi selengkapnya ada di {sec:Asumsi}, sedangkan angka dan grafiknya ada di {sec:Hasil}.');

    /* ── 2 ── */
    d.section('Metodologi');
    d.p('Kas ' + every + ' dihitung setiap bulan selama ' + H + ' tahun, dan kekayaan bersihnya dihitung pada akhir setiap tahun. Skenario dengan kekayaan bersih lebih besar disebut lebih unggul.');
    d.h('Kekayaan bersih');
    d.p('Kekayaan bersih skenario Beli adalah nilai rumah setelah dikurangi biaya penjualan dan sisa pokok KPR, ditambah kas. Kekayaan bersih skenario Sewa adalah kas.');
    d.math('own'); d.math('rent');
    d.where([['Et', 'kekayaan bersih skenario Beli (*own*) dan skenario Sewa (*rent*) pada akhir tahun ke-t'], ['V', 'nilai rumah pada akhir tahun ke-t'], ['s', 'biaya penjualan, sebagai persentase dari harga jual'], ['B', 'sisa pokok KPR'], ['Ct', 'kas skenario Beli dan skenario Sewa']]);

    d.h('Kas');
    d.p('Pada hari pertama, skenario Beli membayar ' + (x.outright ? 'harga rumah' : 'DP') + ' dan biaya awal pembelian dari modal awal, sedangkan skenario Sewa menyimpan seluruh modal awalnya.');
    d.math('open');
    d.p('Setiap bulan kas memperoleh bunga, lalu bertambah atau berkurang sebesar selisih antara anggaran perumahan dan pengeluaran bulan itu. Pengeluaran skenario Beli adalah ' + (x.outright ? 'biaya rutin kepemilikan' : 'cicilan KPR dan biaya rutin kepemilikan') + '. Pengeluaran skenario Sewa adalah sewa dan biaya rutin menyewa.');
    d.math('cash');
    d.where([['C0', 'modal awal'], ['D', (x.outright ? 'harga rumah' : 'DP') + ' ditambah biaya awal pembelian'], ['Cm', 'kas pada akhir bulan ke-m'], ['i', 'suku bunga tabungan per tahun'], ['Am', 'anggaran perumahan pada bulan ke-m'], ['Om', 'pengeluaran pada bulan ke-m']]);

    d.h('Modal awal dan anggaran perumahan');
    d.p(x.cash.set ? 'Modal awal ditetapkan sebesar ' + given(x.cash.amount) + '.' : 'Modal awal adalah kebutuhan awal terbesar di antara ' + every + ': ' + (x.outright ? 'harga rumah' : 'DP') + ' ditambah biaya awal pembelian untuk skenario Beli' + (r ? ', ' : ', dan ') + 'pengeluaran selama tahun pertama untuk skenario Sewa' + (r ? ', dan kas yang harus tersedia pada hari pertama agar rumah dapat dibeli pada akhir ' + yr(r.year) + ' untuk skenario ' + RTB : '') + '.');
    if(!x.cash.set) d.math(r ? 'start3' : 'start');
    d.p(x.budget.set ? 'Anggaran perumahan ditetapkan sebesar ' + given(x.budget.first / (x.today ? 1 / (1 + x.infl / 100) : 1)) + ' per bulan' + (x.budget.growth > 0 ? ' pada tahun pertama dan naik ' + pc(x.budget.growth) + ' per tahun.' : '.') : 'Anggaran perumahan per bulan pada setiap tahun sama dengan pengeluaran bulanan terbesar di antara ' + every + ' pada tahun itu' + (m.floating ? ', dengan cicilan dihitung pada batas atas rentang bunga *floating*.' : '.'));
    if(!x.budget.set) d.math(r ? 'budget3' : 'budget');
    if(!x.cash.set || !x.budget.set) d.where([!x.cash.set && ['R1', 'sewa per bulan pada tahun pertama'], !x.cash.set && ['h1', 'biaya rutin menyewa selama tahun pertama'], !x.cash.set && r && ['Crtb', 'modal awal yang dibutuhkan skenario ' + RTB],
      !x.budget.set && ['At', 'anggaran perumahan per bulan pada tahun ke-t'], !x.budget.set && ['Ot', 'pengeluaran per bulan skenario Beli dan skenario Sewa'], !x.budget.set && r && ['Ortb', 'pengeluaran per bulan skenario ' + RTB]]);
    d.p('Karena sama di ' + every + ', modal awal dan anggaran perumahan memengaruhi kekayaan bersih masing-masing skenario, tetapi tidak memengaruhi selisihnya.');

    if(!x.outright){
      var zero = level.every(function(p){ return p.max < 1e-9; });
      d.h('KPR');
      d.p('Pokok KPR adalah harga rumah ' + (x.down > 0 ? 'setelah dikurangi DP' : 'seluruhnya karena tidak ada DP') + '. ' + (m.io ? 'Cicilan hanya terdiri atas bunga, dan pokoknya dilunasi sekaligus dari kas pada akhir tenor.' : 'Cicilan setiap bulan sama besar selama bunganya tidak berubah.'));
      d.math('loan'); d.math(m.io ? 'io' : zero ? 'pay0' : 'pay');
      if(!m.io) d.p('Bagian cicilan yang melebihi bunga bulan itu mengurangi pokok.');
      if(!m.io) d.math('bal');
      d.where([['L', 'pokok KPR'], ['P', 'harga rumah'], ['d', 'DP, sebagai persentase dari harga rumah'], ['M', 'cicilan per bulan'], ['r', 'bunga KPR per bulan, yaitu bunga per tahun dibagi 12'], !m.io && ['n', 'tenor KPR dalam bulan'], !m.io && ['Bm', 'sisa pokok KPR pada akhir bulan ke-m']]);
      d.p(!one && (m.io ? 'Setiap kali bunga berganti, cicilan dihitung ulang dengan bunga yang baru.' : 'Setiap kali bunga berganti, cicilan dihitung ulang dari sisa pokok dan sisa tenor.'), m.floating && 'Pada periode *floating*, perhitungan utama memakai titik tengah rentang bunga. Perhitungan yang sama diulang dengan batas bawah dan batas atas rentang itu.');
    }

    d.h(free ? 'Nilai rumah' : 'Nilai rumah dan sewa');
    d.p('Nilai rumah berubah dengan persentase yang sama setiap tahun' + (free ? '.' : ', begitu pula sewa mulai tahun kedua.'));
    d.math('value'); if(!free) d.math('rentm');
    d.where([x.outright && ['P', 'harga rumah'], ['g', 'kenaikan harga rumah per tahun'], !free && ['Rt', 'sewa per bulan pada tahun ke-t'], !free && x.cash.set && ['R1', 'sewa per bulan pada tahun pertama'], !free && ['gR', 'kenaikan sewa per tahun']]);
    if(r){
      d.h(RTB);
      d.p('Skenario ini sama dengan skenario Sewa sampai akhir ' + yr(r.year) + '. Pada saat itu rumah dibeli dengan harga yang sudah berubah mengikuti kenaikan harga rumah.');
      d.math('rtb');
      d.where([['PY', 'harga rumah pada saat dibeli'], ['Y', 'lama menyewa sebelum membeli, yaitu ' + r.year + ' tahun']]);
      d.p((x.outright ? 'Pembeliannya tetap tunai' : 'Persentase DP dan syarat KPR sama seperti di skenario Beli, dan tenor KPR dimulai pada saat pembelian') + '. Biaya awal pembelian disesuaikan dengan harga pada saat itu.');
    }
    d.h(real ? 'Biaya kumulatif dan nilai hari ini' : 'Biaya kumulatif');
    d.p('Biaya kumulatif adalah jumlah biaya sejak hari pertama. Untuk skenario Beli, biaya itu terdiri atas biaya awal pembelian' + (x.outright ? ' dan biaya rutin kepemilikan. Harga rumah tidak termasuk.' : m.costInterestOnly ? ', bunga KPR, dan biaya rutin kepemilikan. DP dan pembayaran pokok KPR tidak termasuk karena keduanya menjadi bagian dari nilai rumah yang dimiliki.' : ', seluruh cicilan KPR' + (m.io ? ', pelunasan pokoknya,' : ',') + ' dan biaya rutin kepemilikan. DP tidak termasuk.'),
      'Untuk skenario Sewa, biaya itu terdiri atas sewa dan biaya rutin menyewa.');
    if(real){
      d.p('Semua jumlah uang kemudian dinyatakan dalam nilai hari ini. Jumlah pada tahun ke-t, yang ditulis sebagai x, dibagi dengan faktor inflasi umum sampai akhir tahun itu. Untuk biaya kumulatif, biaya setiap tahun disesuaikan lebih dahulu, kemudian dijumlahkan.');
      d.math('today');
      d.where([['pi', 'inflasi umum per tahun']]);
    }

    /* ── 3 ── */
    d.section('Asumsi');
    d.p('Perbandingan ini memakai asumsi berikut. Hasilnya dapat berubah jika salah satunya tidak sesuai dengan keadaan sebenarnya.');
    d.h('Rumah');
    d.bullets([
      x.growth ? 'Harga rumah ' + (x.growth > 0 ? 'naik' : 'turun') + ' dengan laju tetap ' + pc(Math.abs(x.growth)) + ' per tahun.' : 'Harga rumah tidak berubah selama ' + H + ' tahun.',
      'Kekayaan bersih setiap tahun dihitung seolah-olah rumah dijual pada akhir tahun itu, ' + (x.selling > 0 ? 'dengan biaya penjualan ' + pc(x.selling) + ' dari harga jual.' : 'tanpa biaya penjualan.'),
      x.setup.total > 0.5 ? 'Biaya awal pembelian ' + full(x.setup.total) + ' dibayar sekali pada hari pertama.' : 'Tidak ada biaya awal pembelian.',
      upkeep('Biaya rutin kepemilikan', x.owning, 'nilai rumah')
    ]);
    if(!x.outright){
      d.h('KPR');
      d.bullets([
        (one ? first.max < 1e-9 ? 'KPR tidak berbunga' : 'KPR berbunga ' + rate(first) + ' per tahun' : 'Bunga KPR per tahun mengikuti jadwal: ' + R.list(level.map(function(p){ return rate(p) + ' pada ' + span(p); }))) + (one && m.term <= H ? ' selama seluruh tenor.' : one ? ' selama jangka waktu perhitungan.' : '.'),
        m.floating && 'Bunga pada periode *floating* dihitung pada titik tengah rentangnya, kecuali jika disebutkan lain.',
        m.io ? m.lumpYear ? 'KPR ini adalah KPR bunga saja. Pokok KPR sebesar ' + full(x.loan) + ' (nilai nominal) dilunasi sekaligus dari kas pada akhir ' + yr(m.lumpYear) + '.' : 'KPR ini adalah KPR bunga saja, sehingga pokoknya belum berkurang pada akhir ' + yr(H) + '.'
          : paid ? 'KPR lunas pada akhir ' + yr(m.term) + (m.term < H ? '. Sesudah itu skenario Beli hanya menanggung biaya rutin kepemilikan.' : '.') : 'KPR belum lunas pada akhir ' + yr(H) + ' karena tenornya ' + m.term + ' tahun.',
        'KPR adalah satu-satunya pinjaman, tanpa pelunasan dipercepat dan tanpa pindah KPR ke bank lain.'
      ]);
    }
    d.h('Sewa');
    d.bullets([
      free ? 'Tidak ada sewa yang harus dibayar di skenario Sewa.' : x.rent.growth ? 'Sewa ' + grows(x.rent.growth, 'naik', 'turun') + ', dan perubahannya diterapkan sekali setahun.' : 'Sewa tidak berubah selama ' + H + ' tahun.',
      'Rumah yang ditempati di skenario Sewa sama dengan rumah yang dibeli di skenario Beli, tanpa biaya pindah selain yang sudah termasuk dalam biaya rutin menyewa.',
      upkeep('Biaya rutin menyewa', x.renting, 'sewa')
    ]);
    if(r){
      d.h('Skenario ' + RTB);
      d.bullets(['Rumah yang sama dibeli pada akhir ' + yr(r.year) + ' seharga ' + full(r.price) + (worth ? ' dalam ' + worth : '') + '.',
        x.outright ? 'Pembelian dilakukan secara tunai, sama seperti di skenario Beli.' : 'Persentase DP, bunga KPR, dan tenornya sama seperti di skenario Beli. Jadwal bunga dimulai pada saat pembelian.']);
    }
    d.h('Kas, anggaran, dan pajak');
    d.bullets([
      x.rfr > 0 ? 'Kas memperoleh bunga ' + pc(x.rfr) + ' per tahun di ' + every + ', tanpa risiko rugi.' : x.rfr < 0 ? 'Kas menyusut ' + pc(-x.rfr) + ' per tahun di ' + every + '.' : 'Kas tidak memperoleh bunga.',
      x.cash.set ? 'Modal awal ' + given(x.cash.amount) + ' tersedia pada hari pertama.' : 'Modal awal ' + full(x.cash.amount) + ' mengikuti kebutuhan ' + (x.cash.from === 'own' ? 'skenario Beli, yaitu ' + (x.outright ? 'harga rumah' : 'DP') + ' ditambah biaya awal pembelian.' : x.cash.from === 'rent' ? 'skenario Sewa, yaitu pengeluaran selama tahun pertama.' : 'skenario ' + RTB + ' agar rumah dapat dibeli pada akhir ' + yr(r.year) + '.'),
      x.budget.set ? 'Anggaran perumahan ' + (x.budget.growth > 0 ? 'naik ' + pc(x.budget.growth) + ' per tahun' : 'tidak naik') + ' dan sama di ' + every + '.' : 'Anggaran perumahan selalu cukup untuk skenario dengan pengeluaran terbesar, dan skenario yang lain menyimpan sisanya sebagai kas.',
      'Bunga kas dan keuntungan penjualan rumah tidak dikenai pajak.', 
      'Pajak properti dan pajak transaksi hanya diperhitungkan sejauh sudah termasuk dalam biaya awal pembelian, biaya rutin kepemilikan, atau biaya penjualan.']);

    /* ── 4 ── */
    d.section('Data Input');
    // A home of the Quick Start as it came: its figures are from public data, which the report cites.
    var set = global.RvoReport.collected(input.S);
    if(set) set.sources.forEach(function(q, i){ d.source('rumah' + i, q.name.replace(/\.$/, '') + '.', q.url); });
    d.p('Perhitungan memakai data berikut. Harga, sewa, dan biaya adalah jumlah pada saat ini, sebelum kenaikan tahunan.', collected());
    d.h('Rumah');
    d.pairs([['Harga rumah', given(x.price)], ['Kenaikan harga rumah', pc(x.growth) + ' per tahun'], ['Biaya penjualan', x.selling > 0 ? pc(x.selling) + ' dari harga jual' : 'Tidak ada']].concat(items('Biaya awal pembelian', x.setup, 'harga rumah'), items('Biaya rutin kepemilikan', x.owning, 'nilai rumah')));
    d.h(x.outright ? 'Pembelian' : 'KPR');
    d.pairs(x.outright ? [['Cara membeli', 'Tunai, tanpa KPR']] : [['DP', x.down > 0 ? pc(x.down) + ' dari harga rumah, ' + full(x.deposit) : 'Tidak ada'], ['Pokok KPR', full(x.loan)], ['Jenis KPR', m.io ? 'Bunga saja' : 'Pokok dan bunga'], ['Tenor KPR', m.term + ' tahun']]
      .concat(m.periods.map(function(p){ return ['Bunga KPR' + (m.periods.length > 1 ? ', ' + span(p) : ''), R.cap(rate(p).replace(/\*/g, '')) + ' per tahun']; }).map(function(q){ return [q[0], q[1].replace(/^(Fixed|Floating)/, '*$1*')]; })));
    d.h('Sewa');
    d.pairs([['Sewa', free ? 'Tidak ada' : given(x.rent.month) + ' per bulan'], !free && ['Kenaikan sewa', pc(x.rent.growth) + ' per tahun']].concat(items('Biaya rutin menyewa', x.renting, 'sewa setahun')));
    d.h('Perhitungan');
    d.pairs([['Jangka waktu perhitungan', H + ' tahun'], ['Suku bunga tabungan', pc(x.rfr) + ' per tahun'], ['Modal awal', x.cash.set ? given(x.cash.amount) : 'Otomatis, ' + full(x.cash.amount)],
      ['Anggaran perumahan', x.budget.set ? given(x.budget.first / (x.today ? 1 / (1 + x.infl / 100) : 1)) + ' per bulan' + (x.budget.growth > 0 ? ', naik ' + pc(x.budget.growth) + ' per tahun' : ', tidak naik') : 'Otomatis, mengikuti pengeluaran terbesar setiap tahun'],
      ['Inflasi umum', pc(x.infl) + ' per tahun' + (x.infl > 0 && !x.today ? ', tidak dipakai dalam laporan ini' : '')], r && ['Lama menyewa sebelum membeli', r.year + ' tahun']]);

    /* ── 5 ── */
    d.section('Hasil');
    d.p('Kekayaan bersih di bagian ini adalah posisi pada akhir tahun.' + (worth ? ' Semua jumlah uang dinyatakan dalam ' + worth + (x.today ? ', dengan inflasi umum ' + pc(x.infl) + ' per tahun.' : ', tanpa penyesuaian inflasi.') : ''));
    var show = big ? short : full, at = 'kekayaan bersih, ' + yr(H);
    d.metrics([{ label: 'Skenario Beli', value: show(x.end.own), sub: at }, { label: 'Skenario Sewa', value: show(x.end.rent), sub: at },
      r ? { label: RTB, value: show(r.end), sub: at } : { label: 'Selisih', value: show(Math.abs(diff)), sub: win === 'tie' ? 'kedua skenario setara' : ACT[win] + ' lebih unggul' },
      { label: 'Tahun *breakeven*', value: x.breakeven ? 'Tahun ke-' + x.breakeven : 'Tidak ada', sub: x.breakeven ? 'membeli lebih unggul' + (win === 'tie' ? ' atau setara' : '') + ' sejak itu' : 'dalam ' + H + ' tahun' }]);

    d.h('Kekayaan bersih');
    d.p('{fig:kekayaan} menunjukkan kekayaan bersih ' + every + ' pada akhir setiap tahun.');
    d.fig('kekayaan', pics.wealth, 'Kekayaan bersih menurut tahun');
    d.p(opening(), turned(), steady());
    d.p('Pada akhir ' + yr(H) + ', kekayaan bersih skenario Beli adalah ' + full(x.end.own) + ' dan kekayaan bersih skenario Sewa ' + full(x.end.rent) + (win === 'tie' ? ', sehingga keduanya setara.' : ', dengan selisih ' + full(Math.abs(diff)) + '.'), widest(),
      b && 'Area berwarna pada gambar menunjukkan hasil skenario Beli pada seluruh rentang bunga *floating*: ' + full(b.high.own) + ' pada batas atas dan ' + full(b.low.own) + ' pada batas bawah.');
    if(r) d.p('Kekayaan bersih skenario ' + RTB + ' sama dengan skenario Sewa sampai rumah dibeli pada akhir ' + yr(r.year) + '. Pembelian itu membutuhkan ' + (x.outright ? full(r.price) + ' untuk harga rumah' : full(r.deposit) + ' untuk DP') + (r.setup > 0.5 ? ' dan ' + full(r.setup) + ' untuk biaya awal' : '') + '.',
      'Pada akhir ' + yr(H) + ', kekayaan bersihnya ' + full(r.end) + ', yaitu ' + apart(r.vsOwn, BUY, full) + ' dan ' + apart(r.vsRent, RENT, full) + '.');

    d.h('Rincian kekayaan bersih');
    d.p('{tab:rincian} menunjukkan komponen kekayaan bersih pada akhir ' + yr(H) + '.');
    d.table('rincian', { caption: 'Kekayaan bersih pada akhir ' + yr(H) + ' (' + CUR + ')', total: 1, cols: [{ head: '', left: true }, { head: 'Skenario\nBeli' }, { head: 'Skenario\nSewa' }],
      rows: [['Nilai rumah', num(x.parts.homeValue), '0'], x.selling > 0 && ['Biaya penjualan', num(-x.parts.selling), '0'], !x.outright && ['Sisa pokok KPR', num(-x.parts.loanLeft), '0'], ['Kas', num(x.parts.ownCash), num(x.parts.rentCash)], ['Kekayaan bersih', num(x.end.own), num(x.end.rent)]].filter(Boolean) });
    d.p(home());

    d.h('Biaya kumulatif');
    d.p('{fig:biaya} menunjukkan jumlah biaya sejak hari pertama.');
    d.fig('biaya', pics.cost, 'Biaya kumulatif menurut tahun');
    d.p('Sampai akhir ' + yr(H) + ', biaya kumulatif skenario Beli mencapai ' + full(x.end.costOwn) + ' dan skenario Sewa ' + full(x.end.costRent) + (r ? ', sedangkan skenario ' + RTB + ' ' + full(x.end.costRtb) + '.' : '.'), costs());
    d.p(monthly());

    d.h('Angka menurut tahun');
    var top = 0; x.table.forEach(function(q){ ['loan', 'home', 'own', 'rent', 'rtb', 'ownCash'].forEach(function(k){ top = Math.max(top, Math.abs(q[k] || 0)); }); });
    var u = top >= 1e9 ? 1e6 : top >= 1e8 ? 1e3 : 1, cell = function(v){ return num(v / u, top >= 1e9 && top < 1e11 ? 1 : 0); };
    d.p('{tab:tahun} memuat angka ' + (H <= 10 ? 'setiap tahun' : H % 5 ? 'setiap lima tahun dan pada tahun terakhir' : 'setiap lima tahun') + '. Kas skenario Sewa sama dengan kekayaan bersihnya.');
    d.table('tahun', { caption: 'Posisi pada akhir tahun (' + CUR + (u === 1e6 ? ' juta' : u === 1e3 ? ' ribu' : '') + ')',
      cols: [{ head: 'Tahun', left: true }, { head: 'Beli:\nnilai rumah' }, !x.outright && { head: 'Beli:\nsisa pokok KPR' }, { head: 'Beli:\nkas' }, { head: 'Beli:\nkekayaan bersih' }, { head: 'Sewa:\nkekayaan bersih' }, r && { head: 'Sewa Dulu,\nBeli Kemudian:\nkekayaan bersih' }].filter(Boolean),
      rows: x.table.map(function(q){ return [String(q.year), cell(q.home), !x.outright && cell(q.loan), cell(q.ownCash), cell(q.own), cell(q.rent), r && cell(q.rtb)].filter(function(v){ return v !== false && v !== null; }); }),
      note: x.selling > 0 ? 'Nilai rumah belum dikurangi biaya penjualan ' + pc(x.selling) + ', sedangkan kekayaan bersih sudah memperhitungkan biaya tersebut.' : '' });

    /* ── The sentences that depend on the run ── */
    function num(v, k){ return v <= -0.5 ? '−' + R.group(-v, k) : R.group(Math.abs(v), k); }
    function span(p){ return p.from === p.to ? yr(p.from) : 'tahun ke-' + p.from + ' sampai ke-' + p.to; }
    function loan(){
      var name = m.io ? 'KPR bunga saja (hanya bunganya yang dicicil)' : 'KPR', long = ' selama ' + m.term + ' tahun';
      if(one && first.max < 1e-9) return name + ' tanpa bunga' + long;
      if(one && m.periods.length === 1 && first.max - first.min < 1e-9) return name + ' berbunga ' + pc(first.max) + long;
      return name + long + (one ? ' yang bunganya ' : ' yang bunga awalnya ') + (first.max - first.min > 1e-9 ? 'antara ' + pc(first.min) + ' dan ' + pc(first.max) : pc(first.max)) + ' per tahun';
    }
    // "$10 lebih kecil daripada skenario Beli", or level with it.
    function apart(v, who, say){ return Math.abs(v) <= 0.5 ? 'setara dengan ' + who : say(Math.abs(v)) + ' lebih ' + (v > 0 ? 'besar' : 'kecil') + ' daripada ' + who; }
    // A cost that is one amount, a share, or a list of them, as an assumption.
    function upkeep(name, c, of){
      if(!c.items.length) return 'Tidak ada ' + name.charAt(0).toLowerCase() + name.slice(1) + '.';
      if(c.items.length > 1) return name + ' terdiri atas ' + R.count(c.items.length) + ' komponen, seluruhnya ' + full(c.year1) + ' pada tahun pertama. Setiap komponen berubah menurut kenaikannya sendiri.';
      var q = c.items[0];
      return q.basis === 'pct' ? name + ' adalah ' + full(c.year1) + ' pada tahun pertama dan selalu ' + pc(q.amount) + ' dari ' + of + (of === 'sewa' ? '.' : ' setiap tahun.') : name + ' adalah ' + full(c.year1) + ' pada tahun pertama dan ' + (q.inflation > 0 ? 'naik ' + pc(q.inflation) + ' per tahun.' : 'tidak naik sesudahnya.');
    }
    // Where a home of the Quick Start took its figures from.
    function collected(){
      if(!set) return '';
      var home = global.RVO_QS.type(set.type).name.id.toLowerCase() + ' di ' + set.city.replace('Singapore', 'Singapura') + ' per ' + MONTHS[set.month.slice(5) - 1] + ' ' + set.month.slice(0, 4), from = 'diambil dari sumber publik {ref:' + set.sources.map(function(q, i){ return 'rumah' + i; }).join(',') + '}';
      return set.whole ? 'Harga, sewa, biaya, ' + (x.outright ? 'dan suku bunga' : 'suku bunga, dan ketentuan KPR') + ' adalah angka yang disediakan *tool* untuk ' + home + '. Angka-angka itu ' + from + ', atau ditaksir jika sumbernya tidak ada.'
        : 'Harga dan sewa adalah angka yang disediakan *tool* untuk ' + home + ', yang ' + from + '.';
    }
    function items(name, c, of){
      if(!c.items.length) return [[name, 'Tidak ada']];
      return c.items.map(function(q, k){
        var label = c.items.length < 2 && !clean(q.name || '') ? name : name + ': ' + (clean(q.name || '') || 'komponen ' + (k + 1));
        return [label, (q.basis === 'pct' ? pc(q.amount) + ' dari ' + of + (of === 'nilai rumah' ? ' per tahun' : '') : given(q.amount) + (PER[q.basis] || '')) + (PER[q.basis] ? q.inflation > 0 ? ', naik ' + pc(q.inflation) + ' per tahun' : ', tidak naik' : '')];
      });
    }

    // Which is ahead at the end, and by how much.
    function answer(){
      var end = 'Pada akhir ' + yr(H) + ', kekayaan bersih ';
      if(win === 'tie') return 'Membeli dan menyewa berakhir setara. ' + end + 'kedua skenario sama, yaitu ' + amt(x.end.own) + '.';
      return R.cap(ACT[win]) + (slight ? ' sedikit' : '') + ' lebih unggul daripada ' + ACT[win === 'a' ? 'b' : 'a'] + '. ' + end + NAME[win] + ' ' + amt(Math.abs(diff)) + ' lebih besar daripada ' + NAME[win === 'a' ? 'b' : 'a'] + (slight ? ', dengan selisih kurang dari 1%.' : '.');
    }
    // What the difference is made of: the home on one side, more cash on the other.
    function why(){
      var h = x.parts.houseEquity, gap = x.parts.rentCash - x.parts.ownCash, left = net.length ? ' setelah dikurangi ' + R.list(net) : '';
      if(win === 'tie') return '';
      if(h <= 0.5) return h < -0.5 ? 'Harga jual rumah tidak cukup untuk menutup ' + R.list(net) + ', dengan kekurangan ' + amt(-h) + '.' + (gap > 0.5 ? ' Kas skenario Beli juga ' + amt(gap) + ' lebih kecil daripada kas skenario Sewa.' : gap < -0.5 ? ' Kas skenario Beli ' + amt(-gap) + ' lebih besar daripada kas skenario Sewa.' : '') : '';
      if(gap < -0.5) return 'Rumah di skenario Beli bernilai ' + amt(h) + left + ', dan kasnya ' + amt(-gap) + ' lebih besar daripada kas skenario Sewa.';
      if(gap <= 0.5) return 'Kas kedua skenario sama, sehingga seluruh selisihnya berasal dari rumah, yang bernilai ' + amt(h) + left + '.';
      return win === 'a' ? 'Kas skenario Beli memang ' + amt(gap) + ' lebih kecil daripada kas skenario Sewa, tetapi kekurangan itu tertutup oleh rumah yang bernilai ' + amt(h) + left + '.'
        : 'Di skenario Beli, rumah bernilai ' + amt(h) + left + ', tetapi kasnya ' + amt(gap) + ' lebih kecil daripada kas skenario Sewa.';
    }
    // When the lead changes, for the summary.
    function course(){
      var n = L.turns.length, last = n && L.turns[n - 1], plain = L.since === (last ? last.year : L.since), behind = -x.start.diff;
      var from = behind > 0.5 && 'Pada awal perhitungan, kekayaan bersih skenario Beli ' + amt(behind) + ' lebih kecil daripada skenario Sewa karena adanya ' + R.list(upfront) + '.', name = ', yang disebut tahun *breakeven*', on = L.since < H ? ' dan tetap unggul sampai ' + yr(H) : '', named = name + (on ? ',' : '') + on + '.';
      if(win === 'tie') return !L.first ? 'Kekayaan bersih keduanya sama pada setiap tahun.' : 'Sebelum itu ' + (n ? 'skenario yang lebih unggul sempat berganti.' : ACT[L.first] + ' lebih unggul.');
      if(win === 'a'){
        if(!n) return (L.since > 0 ? 'Membeli lebih unggul sejak ' + yr(L.since) : 'Membeli lebih unggul sejak awal') + on + '.';
        if(n === 1 && plain) return [from, L.since === 1 ? 'Meski begitu, pada akhir tahun ke-1 membeli sudah lebih unggul' + on + '.' : 'Membeli baru lebih unggul mulai ' + yr(L.since) + named + ' Jika rumah dijual sebelum tahun itu, menyewa lebih unggul.'];
        return 'Skenario yang lebih unggul berganti ' + R.count(n) + ' kali selama jangka waktu perhitungan. Membeli lebih unggul sejak ' + yr(L.since) + named;
      }
      if(L.never.a) return [from, 'Selama ' + H + ' tahun itu, membeli tidak pernah lebih unggul, sehingga tidak ada tahun *breakeven*, yaitu tahun ketika membeli mulai lebih unggul untuk seterusnya.'];
      if(n === 1) return 'Membeli sempat lebih unggul, dengan selisih paling besar ' + amt(L.up.v) + ' pada ' + yr(L.up.at) + ', tetapi menyewa lebih unggul sejak ' + yr(L.since) + '.';
      if(n === 2 && plain) return [from, 'Membeli sempat lebih unggul mulai ' + yr(L.turns[0].year) + ', dengan selisih paling besar ' + amt(L.up.v) + '. Keunggulan itu tidak bertahan: sejak ' + yr(L.since) + ' menyewa kembali lebih unggul.'];
      return 'Skenario yang lebih unggul berganti ' + R.count(n) + ' kali selama jangka waktu perhitungan. Menyewa lebih unggul sejak ' + yr(L.since) + '.';
    }
    function later(){
      var best = Math.max(x.end.own, x.end.rent, r.end), mine = r.end - best > -0.5 && r.vsOwn > 0.5 && r.vsRent > 0.5;
      return ['Pada akhir ' + yr(H) + ', kekayaan bersih skenario ' + RTB + ' ' + amt(r.end) + ', yaitu ' + apart(r.vsOwn, BUY, amt) + ' dan ' + apart(r.vsRent, RENT, amt) + '.', mine && 'Kekayaan bersih itu yang terbesar di antara ketiga skenario.'];
    }
    // What a floating rate does to the answer.
    function range(){
      var lo = b.low.own - x.end.rent, hi = b.high.own - x.end.rent, say = function(v){ return Math.abs(v) <= 0.5 ? 'kedua skenario akan setara' : (v > 0 ? 'membeli' : 'menyewa') + ' akan lebih unggul ' + amt(Math.abs(v)); };
      return ['Bunga *floating* pada KPR ini, yaitu bunga yang dapat berubah selama tenor, dihitung sebagai rentang. Angka-angka di atas memakai titik tengahnya.', b.flips ? 'Dalam rentang itu, skenario yang lebih unggul dapat berganti. Jika bunganya selalu berada di batas bawah, ' + say(lo) + ', sedangkan jika selalu berada di batas atas, ' + say(hi) + '.'
        : 'Jika bunga itu selalu berada di batas bawah rentangnya, ' + say(lo) + '. Jika selalu berada di batas atas, ' + say(hi) + '.'];
    }

    // Section 5: how the two lines run, read off the figure.
    function opening(){
      var v = -x.start.diff;
      return v > 0.5 ? 'Pada tahun ke-0, kekayaan bersih skenario Beli ' + full(v) + ' lebih kecil daripada skenario Sewa. Selisih itu sama dengan ' + (upfront.length > 1 ? 'jumlah ' : '') + R.list(upfront) + ' jika rumah langsung dijual.' : 'Kedua skenario dimulai dengan kekayaan bersih yang sama karena tidak ada biaya awal pembelian dan biaya penjualan.';
    }
    function turned(){
      if(!L.turns.length) return !L.first ? 'Garis kedua skenario berimpit.' : L.first === 'a' ? 'Garis skenario Beli tidak pernah berada di bawah garis skenario Sewa.' : 'Garis skenario Beli tidak pernah berada di atas garis skenario Sewa.';
      return passes('kekayaan bersih', L.turns);
    }
    // The lead passes back and forth, so after the first time only the year is new.
    function passes(what, turns){
      var t = turns[0], more = turns.slice(1).map(function(q, i){ return (i % 2 ? 'melampauinya lagi' : 'terlampaui kembali') + ' pada ' + yr(q.year); });
      return R.cap(what) + ' ' + NAME[t.to] + ' melampaui ' + what + ' ' + NAME[t.to === 'a' ? 'b' : 'a'] + ' pada ' + yr(t.year) + more.map(function(s, i){ return (i === more.length - 1 ? ', lalu ' : ', ') + s; }).join('') + '.';
    }
    function steady(){
      if(win === 'tie' || !L.widens || H - L.since < 2) return '';
      return L.turns.length ? 'Sesudah ' + yr(L.since) + ', selisih keduanya tidak pernah menyempit.' : 'Selisih keduanya tidak pernah menyempit selama jangka waktu perhitungan.';
    }
    // The largest lead of each side. At year 0 it is the buying and selling costs, told already.
    function widest(){
      return [['a', L.up], ['b', L.down]].sort(function(p, q){ return (q[1] && q[1].at === H ? 1 : 0) - (p[1] && p[1].at === H ? 1 : 0); }).map(function(q){
        var g = q[1]; if(!g || q[0] === 'b' && !g.at) return '';
        return g.at === H ? 'Selisih itu adalah keunggulan terbesar ' + NAME[q[0]] + ' selama jangka waktu perhitungan.' : 'Keunggulan terbesar ' + NAME[q[0]] + ', yaitu ' + full(g.v) + ', tercapai pada ' + yr(g.at) + '.';
      }).filter(Boolean).join(' ');
    }
    function home(){
      var g = x.parts.rentCash - x.parts.ownCash, up = 100 * x.parts.homeValue / x.price - 100, out = (x.outright ? x.price : x.deposit) + x.setup.total;
      return [Math.abs(up) >= 0.5 && 'Pada akhir ' + yr(H) + ', nilai rumah ' + pc(Math.round(Math.abs(up))) + (up > 0 ? ' lebih tinggi' : ' lebih rendah') + ' daripada harga belinya' + (real ? ' setelah disesuaikan dengan inflasi umum.' : '.'),
        g > 0.5 && 'Kas skenario Sewa ' + full(g) + ' lebih besar daripada kas skenario Beli.' + (out > 0.5 && x.rfr > 0 ? ' Salah satu penyebabnya, ' + spent() + ' di skenario Beli dibayar pada hari pertama, sehingga uang itu tidak ikut memperoleh bunga.' : ''),
        g < -0.5 && 'Kas skenario Beli ' + full(-g) + ' lebih besar daripada kas skenario Sewa' + (out > 0.5 ? ' meskipun ' + spent() + ' sudah dibayar pada hari pertama' : '') + '. Penyebabnya, pengeluaran bulanan skenario Sewa lebih besar pada sebagian atau seluruh jangka waktu perhitungan.'];
    }
    // What owning pays on the first day.
    function spent(){ return R.list([x.outright ? 'harga rumah' : x.down > 0 && 'DP', x.setup.total > 0.5 && 'biaya awal pembelian'].filter(Boolean)); }
    function costs(){
      var t = C.turns, out = [];
      if(t.length) out.push(passes('biaya kumulatif', t));
      else if(C.first) out.push('Biaya kumulatif ' + NAME[C.first] + ' lebih besar ' + (C.level > 1 ? 'atau sama ' : '') + 'pada setiap tahun.');
      if(win !== 'tie' && C.way === win) out.push('Terlihat bahwa skenario yang lebih unggul justru memiliki biaya kumulatif yang lebih besar. Hal itu dapat terjadi karena biaya kumulatif tidak mencakup kenaikan nilai rumah' + (x.outright ? ', harga belinya, ' : x.down > 0 ? ', DP, ' : ' ') + 'dan bunga kas.');
      return out;
    }
    // A budget the reader set can fall short of what a scenario pays.
    function exceeds(){
      var o = x.over, list = o ? [[BUY, o.own], [RENT, o.rent], ['skenario ' + RTB, o.rtb]].filter(function(q){ return q[1]; }) : [];
      return list.length ? 'Pengeluaran ' + list[0][0] + ' melebihi anggaran itu untuk pertama kali pada ' + yr(list[0][1]) + '.' + (list.length > 1 ? ' Di ' + list.slice(1).map(function(q){ return q[0] + ' hal itu terjadi pada ' + yr(q[1]); }).join(', sedangkan di ') + '.' : '') + ' Kekurangannya diambil dari kas.' : '';
    }
    function monthly(){
      var p = m.pay, q = m.payMid, steady = one && !m.floating && real, between = function(v){ return v.hi - v.lo < 0.5 ? 'adalah ' + full(v.hi) : 'berkisar antara ' + full(v.lo) + ' dan ' + full(v.hi); };
      return [!x.outright && p.hi > 0.5 && (p.hi - p.lo < 0.5 ? 'Cicilan KPR adalah ' + full(p.hi) + ' per bulan' + (m.term < H ? ' sampai ' + yr(m.term) + '.' : '.')
          : steady ? 'Secara nominal, cicilan yang dibayar kepada bank tidak berubah, tetapi jika dinyatakan dalam nilai hari ini, jumlahnya turun dari ' + full(p.hi) + ' per bulan pada tahun ke-1 menjadi ' + full(p.lo) + ' pada ' + yr(Math.min(H, m.term)) + '.'
          : q ? 'Pada titik tengah rentang bunga *floating*, cicilan KPR ' + between(q) + ' per bulan. Jika seluruh rentang itu diperhitungkan, cicilannya ' + between(p) + ' per bulan.'
          : 'Cicilan KPR ' + between(p) + ' per bulan.'),
        !free && 'Sewa pada ' + yr(H) + ' adalah ' + full(x.rent.end) + ' per bulan.',
        'Anggaran perumahan ' + between(x.budget) + ' per bulan' + (x.budget.hi - x.budget.lo < 0.5 ? ' sepanjang jangka waktu perhitungan.' : '.'), exceeds()];
    }
  }

  global.ToolReport.define('rentvsownhouse', {
    name: 'Sewa vs Beli Rumah',
    advice: 'keuangan, properti, atau pajak',
    disclaimer: 'Harga rumah, sewa, dan suku bunga pada masa depan tidak dapat dipastikan. Angka di dalam laporan ini adalah hasil perhitungan dari data yang dimasukkan, bukan taksiran harga rumah dan bukan penawaran KPR.',
    write: write
  }, 'id');
})(window);
