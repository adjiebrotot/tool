/* ──────────────────────────────────────────────────────────────────────────
   Analisis Sensitivitas Sewa vs Beli Rumah: the downloaded report in Indonesian

   Written in Indonesian from the facts in report-facts.js (their meaning is at
   the top of that file), under .claude/skills/bahasa-indonesia: a report's
   register, third person, *a foreign word* in italics. It is no translation of
   report.js and the two need not say the same things.
   How a report is built: _ref/report-guide.md.

   The names of things are ../report-id.js's: kekayaan bersih, kas, biaya
   kumulatif, modal awal, anggaran perumahan, tahun *breakeven*. Here a skenario
   is one column of the table, and in each of them a home is bought or rented,
   so the two are "jika membeli" and "jika menyewa", never a skenario.
   ────────────────────────────────────────────────────────────────────────── */
(function(global){
  'use strict';
  var PER = { yearly: ' per tahun', monthly: ' per bulan', weekly: ' per minggu' };
  var MONTHS = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  // What each input is called: in a table, in a sentence, and whether it is one figure.
  var KEY = {
    currency: ['Mata uang', 'mata uang'], price: ['Harga rumah', 'harga rumah', 1], deposit: ['DP (uang muka)', 'DP', 1],
    loanType: ['Jenis KPR', 'jenis KPR'], costCounts: ['Biaya KPR yang dihitung', 'cara menghitung biaya KPR'], rate: ['Bunga KPR', 'bunga KPR', 1], periods: ['Jadwal bunga KPR', 'jadwal bunga KPR'], term: ['Tenor KPR', 'tenor KPR', 1],
    growth: ['Kenaikan harga rumah', 'kenaikan harga rumah', 1], selling: ['Biaya penjualan', 'biaya penjualan', 1], setup: ['Biaya awal pembelian', 'biaya awal pembelian'], setupList: ['Biaya awal pembelian', 'biaya awal pembelian'],
    owning: ['Biaya rutin kepemilikan', 'biaya rutin kepemilikan'], owningList: ['Biaya rutin kepemilikan', 'biaya rutin kepemilikan'], rent: ['Sewa', 'sewa'], rentGrowth: ['Kenaikan sewa', 'kenaikan sewa', 1],
    renting: ['Biaya rutin menyewa', 'biaya rutin menyewa'], rentingList: ['Biaya rutin menyewa', 'biaya rutin menyewa']
  };

  function write(d, input, R){
    var F = global.RvosFacts, x = F.facts(input), H = x.H, n = x.n, C = x.cols, top = C[0], one = n === 1, CUR = x.cur.trim();
    var fx = x.multi && x.money.length > 1, base = x.base, loans = C.filter(function(c){ return c.state.downPaymentPct < 100; });
    var every = one ? 'skenario ini' : n === 2 ? 'kedua skenario' : 'semua skenario';
    var EVEN = 0.5;

    /* ── Figures as a sentence says them ── */
    function trim(s){ return s.indexOf(',') < 0 ? s : s.replace(/,?0+$/, ''); }
    function sign(v){ return v <= -0.5 ? '−' : ''; }
    function full(v){ return sign(v) + x.cur + R.group(Math.round(Math.abs(v))); }
    function own(c){ return x.multi ? c.cur + ' ' : x.cur; }
    // An amount the reader entered, with its cents where it has them, in the scenario's own currency.
    function given(v, c){ return own(c) + trim(R.group(v, Math.abs(v - Math.round(v)) < 0.005 ? 0 : 2)); }
    function rounded(v){ var a = Math.abs(v), s = a >= 1 ? Math.pow(10, Math.max(0, Math.floor(Math.log(a) / Math.LN10 + 1e-9) - 2)) : 1; return Math.round(a / s) * s; }
    function short(v){
      var a = rounded(v), u = a >= 1e12 ? [1e12, ' triliun'] : a >= 1e9 ? [1e9, ' miliar'] : a >= 1e6 ? [1e6, ' juta'] : null;
      return sign(v) + x.cur + (u ? trim(R.group(a / u[0], 2)) + u[1] : R.group(a));
    }
    function amt(v){ return (Math.abs(rounded(v) - Math.abs(v)) <= 1e-6 * Math.max(1, Math.abs(v)) ? '' : 'sekitar ') + short(v); }
    function pc(v){ return trim(R.group(v, 2)) + '%'; }
    function yr(y){ return 'tahun ke-' + y; }
    // Units of a currency for one of the base, to five figures.
    function units(v){ var k = v >= 1000 ? 0 : v >= 100 ? 2 : v >= 1 ? 4 : 6; return trim(R.group(v, k)); }
    function num(v, k){ return v <= -0.5 ? '−' + R.group(-v, k) : R.group(Math.abs(v), k); }
    function day(iso){ var q = String(iso || '').split('-'); return q.length === 3 ? +q[2] + ' ' + MONTHS[q[1] - 1] + ' ' + q[0] : ''; }

    /* ── The scenarios by name ── */
    function clean(s){ return String(s).replace(/\*/g, '').replace(/\{/g, '(').replace(/\}/g, ')').trim(); }
    function titled(s){ return /^(skenario|scenario)\b/i.test(s); }
    function called(s){ s = clean(s); return titled(s) ? s : 'skenario “' + s + '”'; }
    function name(c){ return called(c.name); }
    function names(list, or){
      var s = list.map(function(c){ return clean(c.name); }), join = function(p){ var t = R.list(p); return or ? t.replace(/ dan (?=[^ ].*$)/, ' atau ') : t; };
      return s.length > 1 && !s.some(titled) ? 'skenario ' + join(s.map(function(q){ return '“' + q + '”'; })) : join(s.map(called));
    }
    // A few are named, more are counted.
    function some(list){ return list.length === n && n > 1 ? every : list.length > 3 ? R.count(list.length) + ' skenario' : names(list); }
    function cut(s, k){ s = clean(s); if(s.length <= k) return s; var t = s.slice(0, k - 1); return t.replace(/\s+\S*$/, function(m){ return t.length - m.length > k / 2 ? '' : m; }).replace(/[\s,;:]+$/, '') + '…'; }
    // A name as a column's head: lines of so many letters, three at most.
    function head(s){
      var lines = [''], k = 15;
      clean(s).split(/\s+/).forEach(function(w){ var at = lines.length - 1; if(!lines[at]) lines[at] = cut(w, k); else if((lines[at] + ' ' + w).length <= k) lines[at] += ' ' + w; else lines.push(cut(w, k)); });
      return lines.length > 3 ? lines.slice(0, 3).join('\n') + '…' : lines.join('\n');
    }

    /* ── Inputs ── */
    function diffs(k){ return x.inputs.diff.filter(function(q){ return q.key === k; })[0]; }
    function val(k, c){ var s = x.inputs.same.filter(function(q){ return q.key === k; })[0], q = diffs(k); return s ? s.value : q ? q.values[C.indexOf(c)] : null; }
    // The inputs that differ and those that do not. The rates of exchange have a table of their own.
    var varied = x.inputs.diff.filter(function(q){ return q.key !== 'fxRate'; }), shared = x.inputs.same.filter(function(q){ return q.key !== 'fxRate' && (q.key !== 'currency' || base !== q.value); });
    // Those a sentence names: an input no other scenario reads (the loan of a home paid in cash) is no difference of its own.
    var apartOn = varied.filter(function(q){ var v = q.values.filter(function(o){ return o !== null; }).map(function(o){ return JSON.stringify(o); }); return v.some(function(o){ return o !== v[0]; }); });
    function span(p){ return p.from === p.to ? yr(p.from) : 'tahun ke-' + p.from + ' sampai ke-' + p.to; }
    function rate(p){ return p.max - p.min > 1e-9 ? '*floating* ' + pc(p.min) + ' sampai ' + pc(p.max) : '*fixed* ' + pc(p.max); }
    // What a cost is and how it moves: two lines of a cell.
    function cost(q, c, of){
      if(!q.amount) return ['Tidak ada'];
      if(q.basis === 'pct') return [pc(q.amount), 'dari ' + of];
      var up = q.inflation > 0 ? 'naik ' + pc(q.inflation) + ' per tahun' : q.inflation < 0 ? 'turun ' + pc(-q.inflation) + ' per tahun' : 'tidak naik';
      return PER[q.basis] ? [given(q.amount, c), PER[q.basis].trim() + ', ' + up] : [given(q.amount, c)];
    }
    var OF = { setup: 'harga rumah', setupList: 'harga rumah', owning: 'nilai rumah per tahun', owningList: 'nilai rumah per tahun', renting: 'sewa setahun', rentingList: 'sewa setahun' };
    // One input of one scenario: its parts, each in lines.
    function said(k, v, c){ var t = parts(k, v, c); return Array.isArray(t[0]) ? t : [t]; }
    function parts(k, v, c){
      if(v === null) return [/^rentGrowth$/.test(k) ? 'Tanpa sewa' : 'Tanpa KPR'];
      if(k === 'price') return [given(v, c)];
      if(k === 'currency') return [String(v)];
      if(k === 'loanType') return [v === 'io' ? 'Bunga saja' : 'Pokok dan bunga'];
      if(k === 'costCounts') return [v === 'interest' ? 'Bunga saja' : 'Seluruh cicilan'];
      if(k === 'term') return [v + ' tahun'];
      if(k === 'rate' || k === 'growth' || k === 'rentGrowth') return [pc(v) + ' per tahun'];
      if(k === 'deposit') return v > 0 ? [pc(v) + ' dari harga rumah'] : ['Tidak ada'];
      if(k === 'selling') return v > 0 ? [pc(v) + ' dari harga jual'] : ['Tidak ada'];
      if(k === 'rent') return v.amount ? [given(v.amount, c), (PER[v.freq] || PER.monthly).trim()] : ['Tidak ada'];
      if(k === 'periods') return v.map(function(p){ return [pc(p.min) + (p.max - p.min > 1e-9 ? ' sampai ' + pc(p.max) : '') + ' per tahun,', span(p)]; });
      if(Array.isArray(v)) return !v.length ? ['Tidak ada'] : v.map(function(q){ var t = cost(q, c, OF[k]); return q.name ? [clean(q.name) + ':'].concat(t) : t; });
      return cost(v, c, OF[k]);
    }
    function cellOf(k, v, c){ return said(k, v, c).map(function(t){ return t.join('\n'); }).join('\n'); }

    /* ── What the comparison comes to ── */
    var ways = C.map(function(c){ return c.lead.way; }), best = x.bestRent, gap = top.own - best.value;
    var win = x.ownWins.filter(function(c){ return c.since !== null; }).sort(function(a, b){ return a.since - b.since; }), soon = win[0], late = win[win.length - 1];
    var ties = C.slice(0, x.topTies), low = C[n - 1], alone = one && top.lead;
    var pays = { pi: false, pi0: false, io: false }, floating = false, changes = false, lump = false;
    loans.forEach(function(c){
      var s = c.state, p = val('periods', c), r = p ? Math.max.apply(null, p.map(function(q){ return q.max; })) : val('rate', c);
      pays[s.mortgageType === 'io' ? 'io' : r > 1e-9 ? 'pi' : 'pi0'] = true;
      if(p){ if(p.length > 1) changes = true; if(p.some(function(q){ return q.max - q.min > 1e-9; })) floating = true; }
      if(s.mortgageType === 'io' && s.mortgageTerm <= H) lump = true;
    });
    var cash = loans.length === n ? 'DP' : loans.length ? 'DP (atau harga rumah pada pembelian tunai)' : 'harga rumah', costly = C.some(function(c){ return c.state.sellingCostPct > 0; });

    var pics = F.draw(R, x, {
      x: 'Tahun', wealthY: 'Kekayaan bersih (' + CUR, costY: 'Biaya kumulatif (' + CUR, renting: one ? 'Menyewa' : 'Menyewa, ' + every, own: 'Garis penuh: membeli', rent: 'Garis putus-putus: menyewa',
      num: function(v, k){ return R.group(v, k); }, units: ['', ' ribu', ' juta', ' miliar'], short: function(s){ return (one ? 'Membeli, ' : '') + cut(s, n > 4 ? 26 : 34); }
    });

    var listed = x.all.length > 3 ? [cut(x.all[0], 24), cut(x.all[1], 24), 'dan ' + (x.all.length - 2) + ' lainnya'].join(', ') : R.list(x.all.map(function(s){ return cut(s, x.all.length > 2 ? 22 : 34); }));
    d.cover({ title: 'Analisis Sensitivitas Sewa vs Beli Rumah', subtitle: one ? 'Perbandingan membeli dan menyewa selama ' + H + ' tahun' : 'Perbandingan ' + R.count(n) + ' skenario selama ' + H + ' tahun', of: ['Skenario', listed] });

    if(fx) d.source('ias', 'International Accounting Standards Board, *IAS 21 The Effects of Changes in Foreign Exchange Rates*, paragraf 21.', 'https://www.ifrs.org/issued-standards/list-of-standards/ias-21-the-effects-of-changes-in-foreign-exchange-rates/');
    if(fx && x.fxFrom && x.fxFrom.taken.length){
      var live = /^https?:/.test(x.fxFrom.url || '');
      d.source('kurs', live ? clean(x.fxFrom.name) + ', nilai tukar mata uang per ' + day(x.fxFrom.date) + '.' : 'Adjie Brotools, *' + clean(x.fxFrom.name) + '*, nilai tukar mata uang per ' + day(x.fxFrom.date) + '.',
        live ? x.fxFrom.url : 'https://tool.adjiebrotots.com/costofliving-comparator/');
    }

    /* ── 1 ── */
    d.section('Ringkasan Eksekutif');
    d.p(one ? 'Laporan ini membandingkan dua pilihan selama ' + H + ' tahun, yaitu membeli rumah atau menyewanya, dalam satu skenario (' + (titled(clean(top.name)) ? clean(top.name) : '“' + clean(top.name) + '”') + ').'
        : 'Laporan ini membandingkan dua pilihan selama ' + H + ' tahun, yaitu membeli rumah atau menyewanya, dalam ' + R.count(n) + ' skenario. Setiap skenario memuat harga rumah, ketentuan KPR, sewa, dan biaya tersendiri.',
      differ(),
      'Agar perbandingannya adil, ' + (one ? 'kedua' : 'semua') + ' pilihan dimulai dengan modal awal yang sama dan memakai anggaran perumahan yang sama setiap bulan. Uang yang tidak terpakai disimpan sebagai kas' + (fx ? ' dan memperoleh bunga sesuai dengan suku bunga tabungan untuk mata uang yang dipakai di skenario tersebut.' : saving() > 0 ? ' dan memperoleh bunga ' + pc(saving()) + ' per tahun.' : saving() < 0 ? ', yang nilainya menyusut ' + pc(-saving()) + ' per tahun.' : ' tanpa bunga.'));
    d.p(left());
    d.p(answer(), 'Pilihan yang lebih unggul adalah pilihan dengan kekayaan bersih lebih besar. Jika membeli, kekayaan bersih dihitung seolah-olah rumah dijual pada akhir ' + yr(H) + ', yaitu kas ditambah hasil penjualan rumah' + (costly || loans.length ? ' setelah dikurangi ' + R.list([costly && 'biaya penjualan', loans.length && 'sisa pokok KPR'].filter(Boolean)) : '') + '. Jika menyewa, kekayaan bersih hanya berupa kas.');
    d.p(highest());
    d.p(course());
    d.p(driver());
    d.p('Hasil perhitungan dinyatakan dalam nilai nominal, yaitu nilai uang pada tahun yang bersangkutan tanpa penyesuaian inflasi.', fx && 'Jumlah dalam mata uang lain dikonversi ke ' + base + (x.path === 'hold' ? ' dengan kurs hari ini.' : x.path === 'trend' ? ' dengan kurs yang diperkirakan untuk setiap tahun.' : ' dengan kurs yang bergerak mengikuti selisih suku bunga tabungan antarmata uang.'),
      'Pajak atas bunga kas dan atas keuntungan penjualan rumah tidak dihitung.', 'Asumsi selengkapnya ada di {sec:Asumsi}, sedangkan angka dan grafiknya ada di {sec:Hasil}.');

    /* ── 2 ── */
    d.section('Metodologi');
    d.p((one ? 'Kas dari kedua pilihan' : 'Setiap skenario dihitung sendiri dengan rumus yang sama. Kas dari kedua pilihan') + ' dihitung setiap bulan selama ' + H + ' tahun, dan kekayaan bersihnya dihitung pada akhir setiap tahun. Pilihan dengan kekayaan bersih lebih besar disebut lebih unggul.');
    d.h('Kekayaan bersih');
    d.p('Kekayaan bersih jika membeli adalah nilai rumah setelah dikurangi biaya penjualan dan sisa pokok KPR, ditambah kas. Kekayaan bersih jika menyewa adalah kas.');
    d.math('own'); d.math('rent');
    d.where([['Et', 'kekayaan bersih jika membeli (*own*) dan jika menyewa (*rent*) pada akhir tahun ke-t'], ['V', 'nilai rumah pada akhir tahun ke-t'], ['s', 'biaya penjualan, sebagai persentase dari harga jual'], ['B', 'sisa pokok KPR'], ['Ct', 'kas jika membeli dan jika menyewa']]);

    d.h('Kas');
    d.p('Jika membeli, ' + cash + ' dan biaya awal pembelian dibayar dari modal awal pada hari pertama. Jika menyewa, seluruh modal awal disimpan sebagai kas.');
    d.math('open');
    d.p('Setiap bulan kas memperoleh bunga, lalu bertambah atau berkurang sebesar selisih antara anggaran perumahan dan pengeluaran bulan itu. Pengeluaran jika membeli adalah ' + (loans.length ? 'cicilan KPR dan ' : '') + 'biaya rutin kepemilikan. Pengeluaran jika menyewa adalah sewa dan biaya rutin menyewa.');
    d.math('cash');
    d.where([['C0', 'modal awal'], ['D', cash + ' ditambah biaya awal pembelian'], ['Cm', 'kas pada akhir bulan ke-m'], ['i', 'suku bunga tabungan per tahun'], ['Am', 'anggaran perumahan pada bulan ke-m'], ['Om', 'pengeluaran pada bulan ke-m']]);

    d.h('Modal awal dan anggaran perumahan');
    d.p(x.cash.set ? 'Modal awal ditetapkan sebesar ' + full(x.cash.amount) + '.' : 'Modal awal adalah kebutuhan awal terbesar di antara ' + (one ? 'kedua pilihan' : 'semua pilihan di ' + every) + '. Kebutuhan awal untuk membeli adalah ' + cash + ' ditambah biaya awal pembelian, sedangkan kebutuhan awal untuk menyewa adalah pengeluaran selama tahun pertama.');
    if(!x.cash.set) d.math(fx ? 'startfx' : 'start');
    d.p(x.budget.set ? 'Anggaran perumahan ditetapkan sebesar ' + full(x.budget.entered) + ' per bulan' + (x.budget.growth > 0 ? ' pada tahun pertama dan naik ' + pc(x.budget.growth) + ' per tahun.' : '.') : 'Anggaran perumahan setiap bulan sama dengan pengeluaran terbesar di antara ' + (one ? 'kedua pilihan' : 'semua pilihan di ' + every) + ' pada bulan itu' + (floating ? ', dengan cicilan dihitung pada batas atas rentang bunga *floating*.' : '.'));
    if(!x.budget.set) d.math(fx ? 'budgetfx' : 'budget');
    if(!x.cash.set || !x.budget.set) d.where([!x.cash.set && ['Nj', 'kebutuhan awal terbesar di skenario ke-j'], !x.budget.set && ['Ojm', 'pengeluaran terbesar di skenario ke-j pada bulan ke-m'], fx && ['fjm', 'kurs skenario ke-j pada akhir bulan ke-m, dalam satuan mata uangnya per 1 ' + base]]);

    if(loans.length){
      d.h('KPR');
      d.p('Pokok KPR adalah harga rumah setelah dikurangi DP.', pays.io ? (pays.pi || pays.pi0 ? 'Pada KPR dengan cicilan pokok dan bunga, cicilan setiap bulan sama besar selama bunganya tidak berubah. Pada KPR bunga saja, cicilannya hanya terdiri atas bunga, dan pokoknya dilunasi sekaligus dari kas pada akhir tenor.' : 'Cicilan hanya terdiri atas bunga, dan pokoknya dilunasi sekaligus dari kas pada akhir tenor.') : 'Cicilan setiap bulan sama besar selama bunganya tidak berubah.');
      d.math('loan');
      var kinds = [pays.pi && 'pay', pays.pi0 && 'pay0', pays.io && 'io'].filter(Boolean);
      if(kinds.length > 1) d.p('Rumus cicilan pertama berikut berlaku untuk ' + (function(k){ return k.length === 2 ? k.join(', sedangkan rumus kedua untuk ') : k[0] + ', rumus kedua untuk ' + k[1] + ', dan rumus ketiga untuk ' + k[2]; })([pays.pi && 'KPR dengan cicilan pokok dan bunga', pays.pi0 && 'KPR tanpa bunga', pays.io && 'KPR bunga saja'].filter(Boolean)) + '.');
      kinds.forEach(function(k){ d.math(k); });
      if(pays.pi || pays.pi0){ d.p('Bagian cicilan yang melebihi bunga bulan itu mengurangi pokok.'); d.math('bal'); }
      d.where([['L', 'pokok KPR'], ['P', 'harga rumah'], ['d', 'DP, sebagai persentase dari harga rumah'], ['M', 'cicilan per bulan'], ['r', 'bunga KPR per bulan, yaitu bunga per tahun dibagi 12'], (pays.pi || pays.pi0) && ['n', 'tenor KPR dalam bulan'], (pays.pi || pays.pi0) && ['Bm', 'sisa pokok KPR pada akhir bulan ke-m']]);
      d.p(changes && 'Setiap kali bunga berganti, cicilan dihitung ulang dengan bunga yang baru.', floating && 'Bunga *floating*, yaitu bunga yang dapat berubah selama tenor, dihitung pada titik tengah rentangnya.');
    }

    var rents = C.some(function(c){ return c.state.rentAmount > 0; });
    d.h(rents ? 'Nilai rumah dan sewa' : 'Nilai rumah');
    d.p('Nilai rumah berubah dengan persentase yang sama setiap tahun' + (rents ? ', begitu pula sewa mulai tahun kedua.' : '.'));
    d.math('value'); if(rents) d.math('rentm');
    d.where([!loans.length && ['P', 'harga rumah'], ['g', 'kenaikan harga rumah per tahun'], rents && ['Rt', 'sewa per bulan pada tahun ke-t'], rents && ['R1', 'sewa per bulan pada tahun pertama'], rents && ['gR', 'kenaikan sewa per tahun']]);

    d.h('Biaya kumulatif');
    d.p('Biaya kumulatif adalah jumlah biaya sejak hari pertama. ' + counted() + ' Jika menyewa, biaya itu terdiri atas sewa dan biaya rutin menyewa.');

    if(fx){
      d.h('Mata uang');
      d.p('Setiap skenario dihitung dalam mata uangnya sendiri, lalu hasilnya dikonversi ke ' + base + ' dengan kurs pada akhir tahun itu. Untuk biaya kumulatif, setiap biaya dikonversi dengan kurs pada bulan pembayarannya {ref:ias}, kemudian dijumlahkan.');
      d.math('base');
      d.where([['xbase', 'jumlah pada akhir tahun ke-t dalam ' + base], x.cash.set && x.budget.set && ['fjm', 'kurs skenario ke-j pada akhir bulan ke-m, dalam satuan mata uangnya per 1 ' + base]]);
      d.p(x.path === 'hold' ? 'Kurs pada setiap bulan sama dengan kurs hari ini.' : x.path === 'trend' ? 'Kurs berubah dengan laju tetap menurut perkiraan penguatan atau pelemahan setiap mata uang terhadap ' + base + '.' : 'Kurs bergerak mengikuti selisih suku bunga tabungan antara kedua mata uang. Dengan cara ini, kas bernilai sama setelah dikonversi, dalam mata uang mana pun kas itu disimpan.');
      if(x.path === 'trend'){ d.math('trend'); d.where([['aj', 'perubahan nilai mata uang skenario ke-j terhadap ' + base + ' per tahun']]); }
      if(x.path === 'parity'){ d.math('parity'); d.where([['ij', 'suku bunga tabungan dalam mata uang skenario ke-j dan dalam ' + base]]); }
    }

    /* ── 3 ── */
    d.section('Asumsi');
    d.p('Perbandingan ini memakai asumsi berikut. Hasilnya dapat berubah jika salah satunya tidak sesuai dengan keadaan sebenarnya.');
    d.h('Rumah dan sewa');
    d.bullets([
      'Harga rumah ' + reach('growth') + '.',
      'Kekayaan bersih jika membeli dihitung setiap tahun seolah-olah rumah dijual pada akhir tahun itu' + (costly ? ', setelah membayar biaya penjualan.' : ', tanpa biaya penjualan.'),
      'Biaya awal pembelian dibayar sekali pada hari pertama.',
      'Rumah yang disewa sama dengan rumah yang dibeli, tanpa biaya pindah selain yang sudah termasuk dalam biaya rutin menyewa.',
      rents ? 'Sewa ' + reach('rentGrowth') + (/^tidak/.test(reach('rentGrowth')) ? '.' : ', dan perubahannya diterapkan sekali setahun.') : 'Tidak ada sewa yang harus dibayar jika menyewa.'
    ]);
    if(loans.length){
      d.h('KPR');
      d.bullets([
        loans.length < n && names(C.filter(function(c){ return loans.indexOf(c) < 0; })).replace(/^./, function(q){ return q.toUpperCase(); }) + ' tidak memakai KPR karena rumahnya dibeli secara tunai.',
        !changes && !floating && 'Bunga KPR tidak berubah selama tenor.',
        changes && 'Bunga KPR berganti menurut jadwal yang tercantum di {sec:Data Input}.',
        floating && 'Bunga *floating* selalu berada di titik tengah rentangnya, kecuali untuk anggaran perumahan otomatis, yang memakai batas atasnya.',
        lump && 'Pokok KPR bunga saja dilunasi sekaligus dari kas pada akhir tenor.',
        'KPR adalah satu-satunya pinjaman, tanpa pelunasan dipercepat dan tanpa pindah KPR ke bank lain.'
      ]);
    }
    d.h('Kas, anggaran, dan pajak');
    d.bullets([
      fx ? 'Kas memperoleh bunga tetap menurut mata uangnya, tanpa risiko rugi: ' + R.list(x.money.map(function(m){ return m.cur + ' ' + pc(m.rfr); })) + ' per tahun.' : saving() > 0 ? 'Kas memperoleh bunga ' + pc(saving()) + ' per tahun, tanpa risiko rugi.' : saving() < 0 ? 'Kas menyusut ' + pc(-saving()) + ' per tahun.' : 'Kas tidak memperoleh bunga.',
      x.cash.set ? 'Modal awal ' + full(x.cash.amount) + ' tersedia pada hari pertama untuk setiap pilihan.' : one && !x.out.length ? 'Modal awal ' + full(x.cash.amount) + ' tersedia pada hari pertama untuk kedua pilihan.' : 'Modal awal ' + full(x.cash.amount) + ' tersedia pada hari pertama untuk setiap pilihan. Besarnya sama dengan kebutuhan awal ' + called(x.cash.from) + (x.out.some(function(q){ return q.name === x.cash.from; }) ? ', yang tidak ikut dibandingkan.' : '.'),
      x.budget.set ? 'Anggaran perumahan ' + (x.budget.growth > 0 ? 'naik ' + pc(x.budget.growth) + ' per tahun' : 'tidak naik') + ' dan sama untuk setiap pilihan.' : 'Anggaran perumahan selalu cukup untuk pilihan dengan pengeluaran terbesar, dan pilihan yang lain menyimpan sisanya sebagai kas.' + (x.budget.outside ? ' Pada sebagian bulan, pengeluaran terbesar itu berasal dari skenario yang tidak ikut dibandingkan.' : ''),
      'Bunga kas dan keuntungan penjualan rumah tidak dikenai pajak.',
      'Pajak properti dan pajak transaksi hanya diperhitungkan sejauh sudah termasuk dalam biaya awal pembelian, biaya rutin kepemilikan, atau biaya penjualan.'
    ]);
    if(fx){
      d.h('Mata uang');
      d.bullets([
        x.fxFrom.taken.length > 0 && 'Kurs awal untuk ' + R.list(x.fxFrom.taken) + ' memakai data per ' + day(x.fxFrom.date) + ' {ref:kurs}.',
        x.fxFrom.typed.length > 0 && 'Kurs awal untuk ' + R.list(x.fxFrom.typed) + ' dimasukkan sendiri oleh pengguna.',
        x.path === 'hold' ? 'Kurs tidak berubah selama ' + H + ' tahun.' : x.path === 'trend' ? moves() : 'Mata uang dengan suku bunga tabungan lebih tinggi melemah setiap tahun, kira-kira sebesar selisih bunganya.',
        'Uang dapat dikonversi kapan saja tanpa biaya.'
      ]);
    }

    /* ── 4 ── */
    d.section('Data Input');
    d.p('Perhitungan memakai data berikut. Harga, sewa, dan biaya adalah jumlah pada saat ini, sebelum kenaikan tahunan.', fx && 'Semuanya ditulis dalam mata uang skenarionya.', !one && varied.length > 0 && 'Data yang berbeda antarskenario tercantum di {tab:beda}.', collected());
    var row = function(q){ return [KEY[q.key][0], said(q.key, q.value, q.col).map(function(t){ return t.join(' '); }).join('\n')]; };
    if(one){
      d.h('Rumah dan KPR'); d.pairs(shared.filter(function(q){ return !/^rent/.test(q.key); }).map(row));
      d.h('Sewa'); d.pairs(shared.filter(function(q){ return /^rent/.test(q.key); }).map(row));
    } else {
      if(varied.length){ d.h('Data yang berbeda'); unlike(); }
      if(shared.length){ d.h('Data yang sama'); d.pairs(shared.map(row)); }
    }
    d.h('Perhitungan');
    d.pairs([['Jangka waktu perhitungan', H + ' tahun'], !fx && ['Suku bunga tabungan', pc(saving()) + ' per tahun'], ['Modal awal', x.cash.set ? full(x.cash.amount) : 'Otomatis, ' + full(x.cash.amount)],
      ['Anggaran perumahan', x.budget.set ? full(x.budget.entered) + ' per bulan' + (x.budget.growth > 0 ? ', naik ' + pc(x.budget.growth) + ' per tahun' : ', tidak naik') : 'Otomatis, mengikuti pengeluaran terbesar setiap bulan'],
      x.multi && !fx && ['Mata uang', base]]);
    if(fx) d.table('uang', { caption: 'Mata uang yang dipakai' + (x.path === 'hold' ? ', dengan kurs tetap' : x.path === 'trend' ? ' dan perkiraan perubahan kursnya' : ', dengan kurs yang mengikuti selisih suku bunga'), cols: [{ head: 'Mata uang', left: true }, { head: 'Satuan per\n1 ' + base }, { head: 'Suku bunga\ntabungan' }, x.path === 'trend' && { head: 'Perubahan terhadap\n' + base + ' per tahun' }].filter(Boolean),
      rows: x.money.map(function(m){ return [m.cur + (m.base ? ' (mata uang dasar)' : ''), units(m.spot), pc(m.rfr), x.path === 'trend' && (m.base ? '–' : (m.trend > 0 ? '+' : m.trend < 0 ? '−' : '') + pc(Math.abs(m.trend)))].filter(function(v){ return v !== false; }); }) });

    /* ── 5 ── */
    d.section('Hasil');
    d.p('Kekayaan bersih di bagian ini adalah posisi pada akhir tahun. Semua jumlah uang dinyatakan dalam nilai nominal, tanpa penyesuaian inflasi' + (fx ? ', dan sudah dikonversi ke ' + base + '.' : '.'));
    var big = Math.max.apply(null, C.map(function(c){ return Math.max(Math.abs(c.own), Math.abs(c.rent)); })), show = big >= 1e8 || x.cur.length > 3 && big >= 1e7 ? short : full;
    d.metrics(one ? [{ label: 'Kekayaan bersih jika membeli', value: show(top.own), sub: yr(H) }, { label: 'Kekayaan bersih jika menyewa', value: show(top.rent), sub: yr(H) },
        { label: 'Selisih', value: show(Math.abs(top.diff)), sub: ways[0] === 'tie' ? 'kedua pilihan setara' : (ways[0] === 'a' ? 'membeli' : 'menyewa') + ' lebih unggul' },
        { label: 'Tahun *breakeven*', value: soon ? 'Tahun ke-' + soon.since : 'Tidak ada', sub: soon ? 'membeli lebih unggul sejak itu' : 'dalam ' + H + ' tahun' }]
      : [{ label: 'Terbesar jika membeli', value: show(top.own), sub: 'kekayaan bersih, ' + (x.topTies === n ? every : x.topTies > 1 ? R.count(x.topTies) + ' skenario' : cut(top.name, 40)) }, { label: 'Terbesar jika menyewa', value: show(best.value), sub: 'kekayaan bersih, ' + (best.cols.length === n ? every : best.cols.length > 1 ? R.count(best.cols.length) + ' skenario' : cut(best.cols[0].name, 40)) },
        { label: 'Membeli lebih unggul', value: x.ownWins.length + ' dari ' + n, sub: 'skenario, pada ' + yr(H) }, { label: 'Tahun *breakeven* tercepat', value: soon ? 'Tahun ke-' + soon.since : 'Tidak ada', sub: soon ? 'membeli lebih unggul sejak itu' : 'dalam ' + H + ' tahun' }]);

    d.h('Kekayaan bersih');
    d.p('{fig:kekayaan} menunjukkan kekayaan bersih pada akhir setiap tahun. ' + (one ? 'Garis penuh menunjukkan hasil jika membeli, dan garis putus-putus menunjukkan hasil jika menyewa.' : x.rentSame ? 'Garis penuh menunjukkan hasil jika membeli di setiap skenario. Hasil jika menyewa sama di ' + every + ', sehingga hanya ada satu garis putus-putus.' : 'Setiap warna mewakili satu skenario. Garis penuh menunjukkan hasil jika membeli, dan garis putus-putus menunjukkan hasil jika menyewa.'));
    d.fig('kekayaan', pics.wealth, 'Kekayaan bersih menurut tahun');
    if(one){
      d.p(turned(top), 'Pada akhir ' + yr(H) + ', kekayaan bersih jika membeli adalah ' + full(top.own) + ' dan kekayaan bersih jika menyewa ' + full(top.rent) + (ways[0] === 'tie' ? ', sehingga keduanya setara.' : ', dengan selisih ' + full(Math.abs(top.diff)) + '.'));
      var years = [1]; for(var y = H > 40 ? 10 : 5; y < H; y += H > 40 ? 10 : 5) years.push(y); if(H > 1) years.push(H);
      d.p('{tab:hasil} memuat angkanya pada ' + (H < 2 ? 'tahun pertama.' : H <= 5 ? 'tahun pertama dan tahun terakhir.' : 'tahun pertama, setiap ' + (H > 40 ? 'sepuluh' : 'lima') + ' tahun, dan tahun terakhir.'));
      table('Kekayaan bersih menurut tahun', [{ head: 'Akhir tahun ke-', left: true }], years.map(function(y){ return [String(y), top.series.own[y], top.series.rent[y]]; }));
    } else {
      d.p(apart(), twins());
      d.p(crossings());
      d.p('{tab:hasil} mengurutkan ' + every + ' menurut kekayaan bersih jika membeli.');
      table('Kekayaan bersih pada akhir ' + yr(H), [{ head: 'Skenario', left: true }], C.map(function(c){ return [cut(c.name, 60), c.own, c.rent, c.since !== null ? String(c.since) : 'Tidak ada']; }), { head: 'Tahun\nbreakeven' });
      d.p(tally(), widest());
    }

    d.h('Biaya kumulatif');
    d.p('{fig:biaya} menunjukkan jumlah biaya sejak hari pertama' + (one || x.rentSame ? '.' : ', dengan warna dan jenis garis yang sama seperti {fig:kekayaan}.'));
    d.fig('biaya', pics.cost, 'Biaya kumulatif menurut tahun');
    var flat = function(k){ return C.every(function(c){ return Math.round(c[k]) === Math.round(top[k]); }); };
    d.p(flat('costOwn') && flat('costRent') ? 'Sampai akhir ' + yr(H) + ', biaya kumulatif ' + (one ? '' : 'di ' + every + ' ') + 'adalah ' + full(top.costOwn) + ' jika membeli dan ' + full(top.costRent) + ' jika menyewa.' : [costs('costOwn', 'membeli'), costs('costRent', 'menyewa')], onOne(), dear());
    d.p('Anggaran perumahan ' + (x.budget.hi - x.budget.lo < 0.5 ? 'adalah ' + full(x.budget.hi) + ' per bulan sepanjang jangka waktu perhitungan.' : 'berkisar antara ' + full(x.budget.lo) + ' dan ' + full(x.budget.hi) + ' per bulan.'), exceeds());

    /* ── The sentences that depend on the run ── */
    function saving(){ return x.multi ? x.money[0].rfr : x.rfr; }
    // Which inputs set the scenarios apart.
    function differ(){
      if(one) return '';
      if(!apartOn.length) return 'Data di ' + every + ' sama, sehingga hasilnya juga sama.';
      var k = apartOn.map(function(q){ return q.key === 'deposit' ? KEY.deposit[0] : KEY[q.key][1]; });
      return 'Perbedaan antarskenario terletak pada ' + R.list(k.length > 5 ? k.slice(0, 4).concat(R.count(k.length - 4) + ' hal lainnya') : k) + '.';
    }
    // The scenarios left out, and why.
    function left(){
      var dry = x.out.filter(function(q){ return q.why === 'short'; }), blind = x.out.filter(function(q){ return q.why === 'rate'; });
      return [dry.length === 1 && R.cap(called(dry[0].name)) + ' tidak ikut dibandingkan karena ' + (dry[0].year > 0 ? 'kasnya habis pada ' + yr(dry[0].year) : 'modal awalnya tidak cukup') + ' jika ' + (dry[0].path === 'rent' ? 'menyewa.' : 'membeli.'),
        dry.length > 1 && R.cap(dry.length > 3 ? R.count(dry.length) + ' skenario' : names(dry)) + ' tidak ikut dibandingkan karena kasnya tidak cukup untuk ' + H + ' tahun.',
        blind.length && R.cap(blind.length > 3 ? R.count(blind.length) + ' skenario' : names(blind)) + ' tidak ikut dibandingkan karena kurs mata uangnya tidak tersedia.'];
    }
    function answer(){
      var A = x.ownWins, B = x.rentWins, L = x.level, end = 'Pada akhir ' + yr(H) + ', ';
      if(one){
        if(L.length) return 'Membeli dan menyewa berakhir setara. ' + end + 'kekayaan bersih dari kedua pilihan sama, yaitu ' + amt(top.own) + '.';
        var up = A.length ? 'membeli' : 'menyewa', down = A.length ? 'menyewa' : 'membeli';
        return R.cap(up) + ' lebih unggul daripada ' + down + '. ' + end + 'kekayaan bersih jika ' + up + ' ' + amt(Math.abs(top.diff)) + ' lebih besar daripada jika ' + down + '.';
      }
      if(A.length === n) return end + 'membeli lebih unggul daripada menyewa di ' + every + '.';
      if(B.length === n) return end + 'menyewa lebih unggul daripada membeli di ' + every + '.';
      if(L.length === n) return end + 'membeli dan menyewa setara di ' + every + '.';
      var parts = [A.length && 'membeli lebih unggul di ' + some(A), B.length && 'menyewa lebih unggul di ' + some(B), L.length && 'keduanya setara di ' + some(L)].filter(Boolean);
      return end + parts.slice(0, 2).join(', sedangkan ') + (parts[2] ? '. Di ' + some(L) + ', keduanya setara' : '') + '.';
    }
    // The highest net equity of every choice, then the best of the other.
    function highest(){
      if(one) return '';
      var least = C.filter(function(c){ return c.own - low.own <= EVEN; }), where = x.topTies === n ? every : x.topTies > 3 ? R.count(x.topTies) + ' skenario' : names(ties), there = best.cols.length === n ? every : best.cols.length > 3 ? R.count(best.cols.length) + ' skenario' : names(best.cols), next = x.next;
      var buy = 'Jika membeli, kekayaan bersih paling besar ada di ' + where + ', yaitu ' + amt(top.own) + (!next ? '.' : n === 2 ? '. Di ' + name(next) + ', kekayaan bersihnya ' + amt(next.own) + '.' : ', dan paling kecil di ' + some(least) + ', yaitu ' + amt(low.own) + '.');
      if(!next) buy = 'Kekayaan bersih jika membeli sama di ' + every + ', yaitu ' + amt(top.own) + '.';
      var rent = 'Jika menyewa, kekayaan bersih' + (x.rentSame ? 'nya sama di ' + every + ', yaitu ' + amt(best.value) + '.' : ' paling besar ada di ' + there + ', yaitu ' + amt(best.value) + '.');
      var first = gap > EVEN ? 'Di antara semua pilihan, kekayaan bersih tertinggi diperoleh dengan membeli' + (x.topTies === n ? '.' : ' di ' + where + '.') : gap < -EVEN ? 'Di antara semua pilihan, kekayaan bersih tertinggi diperoleh dengan menyewa' + (best.cols.length === n ? '.' : ' di ' + there + '.') : '';
      return [buy, rent, first];
    }
    function course(){
      var def = 'Tahun *breakeven*, yaitu tahun ketika membeli mulai lebih unggul untuk seterusnya, ', miss = C.filter(function(c){ return win.indexOf(c) < 0; });
      if(!win.length) return 'Tahun *breakeven* adalah tahun ketika membeli mulai lebih unggul untuk seterusnya. Dalam ' + H + ' tahun, *breakeven* tidak tercapai' + (one ? '.' : ' di skenario mana pun.');
      if(one) return def + 'adalah ' + yr(soon.since) + '.' + (soon.lead.first === 'b' && soon.lead.turns.length === 1 && soon.since > 1 ? ' Jika rumah dijual sebelum tahun itu, menyewa lebih unggul.' : '');
      var short = miss.length && miss.length < n ? ' ' + (win.length === 1 ? 'Di skenario lain' : 'Di ' + some(miss)) + ', *breakeven* tidak tercapai dalam ' + H + ' tahun.' : '';
      if(soon.since === late.since) return def + 'adalah ' + yr(soon.since) + ' di ' + (win.length === n ? every : some(win)) + '.' + short;
      var a = win.filter(function(c){ return c.since === soon.since; }), b = win.filter(function(c){ return c.since === late.since; });
      return def + 'paling cepat tercapai di ' + some(a) + ' (' + yr(soon.since) + ') dan paling lambat di ' + some(b) + ' (' + yr(late.since) + ').' + short;
    }
    // With one figure changed and nothing else, the comparison shows what that figure does.
    function driver(){
      var q = apartOn[0], label = q && KEY[q.key];
      if(one || apartOn.length !== 1 || !label[2] || q.values.some(function(v){ return v === null; }) || q.key === 'price' && diffs('currency')) return '';
      var P = C.map(function(c, i){ return { v: q.values[i], own: c.own, rent: c.rent }; }).sort(function(a, b){ return a.v - b.v; });
      var way = function(k){ var up = true, down = true; P.forEach(function(p, i){ if(!i) return; var o = P[i - 1], dv = p.v - o.v, dy = p[k] - o[k]; if(dv < 1e-9 ? Math.abs(dy) > 1 : dy <= 1) up = false; if(dv < 1e-9 ? Math.abs(dy) > 1 : dy >= -1) down = false; }); return up ? 'besar' : down ? 'kecil' : ''; };
      var o = way('own'), t = way('rent'), say = [o && 'makin ' + o + ' kekayaan bersih jika membeli', t && 'makin ' + t + ' kekayaan bersih jika menyewa'].filter(Boolean);
      var lead = 'Karena hanya ' + label[1] + ' yang berbeda, seluruh perbedaan hasil antarskenario disebabkan oleh ' + label[1] + '.';
      return say.length ? [lead, (/term/.test(q.key) ? 'Makin panjang ' : /growth|rentGrowth|rate|price/.test(q.key) ? 'Makin tinggi ' : 'Makin besar ') + label[1] + ', ' + say.join(' dan ') + '.'] : lead;
    }
    // What the accumulated cost of owning counts, by the loans compared.
    function counted(){
      var part = loans.filter(function(c){ return c.state.costInterestOnly; }), whole = loans.length - part.length, io = loans.some(function(c){ return !c.state.costInterestOnly && c.state.mortgageType === 'io'; });
      if(!loans.length) return 'Jika membeli, biaya itu terdiri atas biaya awal pembelian dan biaya rutin kepemilikan. Harga rumah tidak termasuk.';
      if(!whole) return 'Jika membeli, biaya itu terdiri atas biaya awal pembelian, bunga KPR, dan biaya rutin kepemilikan. ' + (loans.length < n ? 'Harga rumah, DP,' : 'DP') + ' dan pembayaran pokok KPR tidak termasuk karena menjadi bagian dari nilai rumah yang dimiliki.';
      if(!part.length) return 'Jika membeli, biaya itu terdiri atas biaya awal pembelian, seluruh cicilan KPR' + (io ? ' beserta pelunasan pokoknya' : '') + ', dan biaya rutin kepemilikan. ' + (loans.length < n ? 'Harga rumah dan DP' : 'DP') + ' tidak termasuk.';
      return 'Jika membeli, biaya itu terdiri atas biaya awal pembelian, biaya KPR, dan biaya rutin kepemilikan. Menurut pilihan di setiap skenario, biaya KPR adalah bunganya saja atau seluruh cicilannya.';
    }
    // How an input moves a year, over the scenarios compared.
    function reach(k){
      var v = C.map(function(c){ return val(k, c); }).filter(function(q){ return q !== null; }).sort(function(a, b){ return a - b; }), a = v[0], b = v[v.length - 1], own = ' per tahun, bergantung pada skenarionya';
      if(b - a < 1e-9) return !a ? 'tidak berubah' : (a > 0 ? 'naik' : 'turun') + ' dengan laju tetap ' + pc(Math.abs(a)) + ' per tahun';
      if(a < 0 && b > 0) return 'berubah dengan laju tetap, antara turun ' + pc(-a) + ' dan naik ' + pc(b) + own;
      return a < 0 ? 'turun dengan laju tetap antara ' + pc(-b) + ' dan ' + pc(-a) + own : 'naik dengan laju tetap antara ' + pc(a) + ' dan ' + pc(b) + own;
    }
    function moves(){
      return R.list(x.money.filter(function(m){ return !m.base; }).map(function(m){ return m.cur + (m.trend > 0 ? ' menguat ' + pc(m.trend) + ' per tahun' : m.trend < 0 ? ' melemah ' + pc(-m.trend) + ' per tahun' : ' tidak berubah'); })) + ' terhadap ' + base + '.';
    }
    // The scenarios that still hold a Quick Start home's figures, and where those came from.
    function collected(){
      var found = global.RvoReport.collectedAll(C.map(function(c){ return c.state; })), sets = C.map(function(c, i){ return { c: c, set: found[i] }; }).filter(function(q){ return q.set; }), seen = {}, keys = [], homes = [];
      if(!sets.length) return '';
      sets.forEach(function(q){
        var kind = global.RVO_QS.type(q.set.type).name.id.toLowerCase(), place = q.set.city.replace('Singapore', 'Singapura'), at = homes.filter(function(h){ return h.place === place && h.month === q.set.month; })[0];
        if(!at) homes.push(at = { place: place, month: q.set.month, kinds: [] });
        if(at.kinds.indexOf(kind) < 0) at.kinds.push(kind);
        q.set.sources.forEach(function(o){ if(seen[o.url]) return; seen[o.url] = 1; keys.push('rumah' + keys.length); d.source(keys[keys.length - 1], o.name.replace(/\.$/, '') + '.', o.url); });
      });
      var whole = sets[0].set.whole, from = 'diambil dari sumber publik {ref:' + keys.join(',') + '}';
      var start = (whole ? 'Harga, sewa, biaya, ' + (loans.length ? 'suku bunga, dan ketentuan KPR' : 'dan suku bunga') : 'Harga dan sewa') + (one ? '' : ' di ' + (sets.length === n ? every : names(sets.map(function(q){ return q.c; })))) + ' adalah angka yang disediakan *tool* untuk ' + housed(homes);
      return whole ? start + '. Angka-angka itu ' + from + ', atau ditaksir jika sumbernya tidak ada.' : start + '. Angka-angka itu ' + from + '.';
    }
    // The homes by city, with the bedrooms and the month said once where they are the same.
    function housed(homes){
      var month = function(h){ return ' per ' + MONTHS[h.month.slice(5) - 1] + ' ' + h.month.slice(0, 4); }, same = homes.every(function(h){ return h.month === homes[0].month; });
      return R.list(homes.map(function(h){
        var rooms = h.kinds.map(function(k){ return (k.match(/ \d+ kamar tidur$/) || [''])[0]; }), once = rooms.every(function(r){ return r === rooms[0]; });
        return R.list(h.kinds.map(function(k, i){ return once && i < h.kinds.length - 1 ? k.slice(0, k.length - rooms[i].length) : k; })) + ' di ' + h.place + (same ? '' : month(h));
      })) + (same ? month(homes[0]) : '');
    }
    // The inputs that differ, as many scenarios to a table as its width takes.
    function unlike(){
      // Every amount is written with its currency, so that needs no row of its own beside a price.
      var D = varied.filter(function(q){ return q.key !== 'currency' || varied.length === 1; }), at = 0, first = true, room = 310;
      // The points a column takes, by the widths of report/pdf.js.
      var size = C.map(function(c, i){ return Math.max(66, Math.max.apply(null, [head(c.name)].concat(D.map(function(q){ return cellOf(q.key, q.values[i], c); })).join('\n').split('\n').map(function(l){ var w = 0; l.split('').forEach(function(a){ w += /[.,:;|'’!il ()]/.test(a) ? 0.29 : /[A-Z%mw]/.test(a) ? 0.72 : /\d/.test(a) ? 0.64 : 0.57; }); return w * 8.2; }))) + 11; });
      while(at < n){
        var k = 1, used = size[at];
        while(at + k < n && k < 5 && used + size[at + k] <= room){ used += size[at + k]; k++; }
        // No table of one scenario after a row of many.
        if(n - at - k === 1 && k > 2) k--;
        var part = C.slice(at, at + k);
        d.table('beda', { caption: 'Data yang berbeda antarskenario', more: !first, cols: [{ head: 'Data', left: true }].concat(part.map(function(c){ return { head: head(c.name) }; })),
          rows: D.map(function(q){ return [KEY[q.key][0]].concat(part.map(function(c, i){ return cellOf(q.key, q.values[at + i], c); })); }) });
        at += k; first = false;
      }
    }

    // Section 5
    // Net equity in columns: buying, renting and the one less the other, in thousands or millions where they are long.
    function table(caption, first, rows, last){
      var u = big >= 1e9 ? 1e6 : big >= 1e8 ? 1e3 : 1, cell = function(v){ return num(v / u, big >= 1e9 && big < 1e11 ? 1 : 0); };
      d.table('hasil', { caption: caption + ' (' + CUR + (u === 1e6 ? ' juta' : u === 1e3 ? ' ribu' : '') + ')', cols: first.concat([{ head: 'Membeli' }, { head: 'Menyewa' }, { head: 'Membeli\ndikurangi menyewa' }], last || []),
        rows: rows.map(function(r){ return [r[0], cell(r[1]), cell(r[2]), cell(r[1] - r[2])].concat(r.slice(3)); }) });
    }
    function turned(c){
      var t = c.lead.turns;
      if(!t.length) return !c.lead.first ? 'Kedua garis berimpit.' : c.lead.first === 'a' ? 'Garis membeli tidak pernah berada di bawah garis menyewa.' : 'Garis membeli tidak pernah berada di atas garis menyewa.';
      return 'Garis membeli mulai berada ' + t.map(function(q, i){ return i ? 'berada di ' + (q.to === 'a' ? 'atasnya' : 'bawahnya') + ' mulai ' + yr(q.year) : (q.to === 'a' ? 'di atas' : 'di bawah') + ' garis menyewa pada ' + yr(q.year); }).join(', lalu ') + '.';
    }
    // How far apart the owning lines run.
    function apart(){
      var s = x.spread;
      if(x.ownSame) return 'Garis membeli di ' + every + ' berimpit.';
      if(s.at === H) return 'Selisih antara garis membeli yang tertinggi dan yang terendah paling besar pada ' + yr(H) + ', yaitu ' + full(s.max) + '.';
      return 'Selisih antara garis membeli yang tertinggi dan yang terendah paling besar pada ' + yr(s.at) + ', yaitu ' + full(s.max) + '. Pada ' + yr(H) + ' selisih itu ' + full(s.end) + '.';
    }
    function twins(){
      return x.ownSame ? '' : x.twins.map(function(g){ return 'Garis membeli di ' + names(g) + ' berimpit.'; }).join(' ');
    }
    // When each scenario's lines cross, where there are few enough to tell.
    function crossings(){
      if(n > 4) return '';
      var alike = [];
      C.forEach(function(c){ var t = turned(c), g = alike.filter(function(q){ return q.t === t; })[0]; if(g) g.list.push(c); else alike.push({ t: t, list: [c] }); });
      // Those that cross once and the same way are told together, the earliest first.
      var single = alike.filter(function(g){ return g.list[0].lead.turns.length === 1; }), once = single.filter(function(g){ return g.list[0].lead.turns[0].to === single[0].list[0].lead.turns[0].to; }), year = function(g){ return g.list[0].lead.turns[0].year; };
      if(once.length < 2) once = []; else once.sort(function(p, q){ return year(p) - year(q); });
      return [once.length && once.map(function(g, i){ return i ? (once.length === 2 ? ', sedangkan di ' : i === once.length - 1 ? ', dan di ' : ', di ') + some(g.list) + ' pada ' + yr(year(g)) : 'Di ' + some(g.list) + ', ' + lower(g.t).replace(/\.$/, ''); }).join('') + '.']
        .concat(alike.filter(function(g){ return once.indexOf(g) < 0; }).map(function(g){ return 'Di ' + some(g.list) + ', ' + lower(g.t); }));
    }
    function lower(s){ return s.charAt(0).toLowerCase() + s.slice(1); }
    function tally(){
      var a = x.ownWins.length, b = x.rentWins.length;
      return 'Pada akhir ' + yr(H) + ', ' + (a === n ? 'membeli lebih unggul di ' + every : b === n ? 'menyewa lebih unggul di ' + every : a ? 'membeli lebih unggul di ' + a + ' dari ' + n + ' skenario' : 'membeli tidak lebih unggul di skenario mana pun') + '.';
    }
    function widest(){
      var list = C.slice().sort(function(a, b){ return Math.abs(b.diff) - Math.abs(a.diff); }), g = list[0], s = list[n - 1], mixed = x.ownWins.length && x.rentWins.length;
      if(Math.abs(g.diff) - Math.abs(s.diff) <= 1) return Math.abs(g.diff) > EVEN && !mixed ? 'Selisih antara membeli dan menyewa sama besar di ' + every + ', yaitu ' + full(Math.abs(g.diff)) + '.' : '';
      var tell = function(c){ return name(c) + (mixed && Math.abs(c.diff) > EVEN ? ': ' + (c.diff > 0 ? 'membeli' : 'menyewa') + ' lebih unggul ' : ', yaitu ') + full(Math.abs(c.diff)) + '.'; };
      return 'Selisih terbesar antara membeli dan menyewa ada di ' + tell(g) + ' Selisih terkecil ada di ' + tell(s);
    }
    function costs(k, act){
      var list = C.slice().sort(function(a, b){ return a[k] - b[k]; }), a = list[0], b = list[n - 1], start = k === 'costOwn' ? 'Sampai akhir ' + yr(H) + ', biaya kumulatif jika ' + act : 'Biaya kumulatif jika ' + act;
      if(one) return start + ' mencapai ' + full(a[k]) + '.';
      if(Math.round(a[k]) === Math.round(b[k])) return start + ' sama di ' + every + ', yaitu ' + full(b[k]) + '.';
      return start + ' berkisar antara ' + full(a[k]) + ' di ' + name(a) + ' dan ' + full(b[k]) + ' di ' + name(b) + '.';
    }
    // Scenarios whose homes cost the same draw one line.
    function onOne(){
      return !one && C.every(function(c){ return c.series.costOwn.every(function(v, i){ return Math.abs(v - top.series.costOwn[i]) <= EVEN; }); }) ? 'Garis biaya membeli di ' + every + ' berimpit.' : '';
    }
    // Where the choice that ends ahead is the one that cost more.
    function dear(){
      var odd = C.filter(function(c){ return Math.abs(c.diff) > EVEN && Math.abs(c.costOwn - c.costRent) > EVEN && (c.diff > 0) === (c.costOwn > c.costRent); });
      if(!odd.length) return '';
      return (one ? 'Dengan demikian, pilihan' : 'Di ' + some(odd) + ', pilihan') + ' yang lebih unggul justru memiliki biaya kumulatif yang lebih besar. Biaya kumulatif memang tidak mencakup kenaikan nilai rumah dan bunga kas.';
    }
    function exceeds(){
      var o = x.over; if(!o) return '';
      var say = function(q, act){ return q && 'Pengeluaran jika ' + act + ' melebihi anggaran itu di ' + (one ? every : q.n === n ? every : R.count(q.n) + ' skenario') + ', pertama kali pada ' + yr(q.year) + '.'; }, list = [say(o.own, 'membeli'), say(o.rent, 'menyewa')].filter(Boolean);
      return list.length ? list.join(' ') + ' Kekurangannya diambil dari kas.' : '';
    }
  }

  global.ToolReport.define('rentvsownhouse/sensitivity', {
    name: 'Analisis Sensitivitas Sewa vs Beli Rumah',
    advice: 'keuangan, properti, atau pajak',
    disclaimer: 'Harga rumah, sewa, suku bunga, dan nilai tukar pada masa depan tidak dapat dipastikan. Angka di dalam laporan ini adalah hasil perhitungan dari data yang dimasukkan, bukan taksiran harga rumah dan bukan penawaran KPR.',
    write: write
  }, 'id');
})(window);
