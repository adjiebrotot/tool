/* ──────────────────────────────────────────────────────────────────────────
   PPh 21 Pisah vs Gabung: the downloaded report in Indonesian

   Written in Indonesian from the facts in report-facts.js (their meaning is at
   the top of that file), under .claude/skills/bahasa-indonesia: a report's
   register, third person, *a foreign word* in italics. It is no translation of
   report.js and the two need not say the same things.
   How a report is built: _ref/report-guide.md.
   ────────────────────────────────────────────────────────────────────────── */
(function(global){
  'use strict';
  var M = 1e6;
  var NAME = { G: 'Gabung Harta', P: 'Pisah Harta', same: 'Sama' };
  var UNIT = { '': '', M: ' juta', B: ' miliar', T: ' triliun' };

  function write(d, input, R){
    var F = global.PvgReport, x = F.facts(input), W = x.sweep;

    /* ── Figures as a sentence says them ── */
    function trim(s){ return s.indexOf(',') < 0 ? s : s.replace(/,?0+$/, ''); }
    function num(v){ return R.group(Math.round(v)); }
    function off(v){ return v > 0.5 ? '−' + num(v) : '0'; }
    function full(v){ return 'Rp ' + num(v); }
    // Rp 18,6 juta; under a million to the nearest thousand, unless it is round already.
    function small(v){ return v % 100 === 0 ? v : Math.round(v / 1000) * 1000; }
    function short(v){ var s = F.scale(v < M ? small(v) : v); return 'Rp ' + R.group(s.v, s.d) + UNIT[s.unit]; }
    function exact(v){ return v < M ? v % 100 === 0 : F.scale(v).exact; }
    function amt(v){ return (exact(v) ? '' : 'sekitar ') + short(v); }
    // A salary on the scale of the figures: whole millions, or hundredths of a billion.
    function sal(v){ return 'Rp ' + (v >= 999.5 * M ? trim(R.group(v / 1e9, 2)) + ' miliar' : num(v / M) + ' juta'); }
    function pc(r){ return trim(R.group(100 * r, 2)) + '%'; }
    function pc2(r){ return R.group(100 * r, 2) + '%'; }
    function some(v){ return Math.abs(v) >= 1000; }

    var pay = x.pay, G = x.G, P = x.P, K = x.ptkp, n = x.n;
    var both = !pay.only, wifeNet = x.net.w > 0, win = x.way, lose = win === 'G' ? 'P' : 'G';
    var deps = n ? R.count(n) + ' tanggungan' : 'tanpa tanggungan';
    var share = (Math.abs(1000 * pay.share - Math.round(1000 * pay.share)) < 1e-6 ? '' : 'sekitar ') + trim(R.group(100 * pay.share, 1)) + '%';
    var edited = K.edited.any && x.bandsEdited ? 'nilai PTKP dan lapisan tarif' : K.edited.any ? 'nilai PTKP' : x.bandsEdited ? 'lapisan tarif' : '';
    var alike = Math.abs(P.tax - G.tax) < 0.5;
    var ladder = some(x.why.ladder) ? x.why.ladder : 0, allowance = some(x.why.allowance) ? x.why.allowance : 0;
    var usedG = Math.min(K.K, x.net.h) + Math.min(K.TK, x.net.w), usedP = Math.min(K.KI, x.net.all);
    var lo = sal(W.lo), hi = sal(W.hi), turns = W.turns, zones = W.zones;
    // Where a way stops, and where the next one starts, being the cheaper.
    function ends(t){ return t.level ? t.lo : t.at; }
    function starts(t){ return t.level || t.at; }
    var turn = turns.length === 1 ? turns[0] : null, top = turns.length ? turns[turns.length - 1] : null;

    var pics = F.draw(R, x, {
      gabung: 'Gabung Harta', pisah: 'Pisah Harta', cheaperG: 'Gabung Harta lebih hemat', cheaperP: 'Pisah Harta lebih hemat', level: 'Pajak sama', here: 'Rumah tangga ini',
      salaryAxis: 'Gaji kotor rumah tangga (juta rupiah per tahun)', taxAxis: 'Pajak setahun (juta rupiah)', gapAxis: 'Selisih pajak (juta rupiah)', num: function(v, k){ return R.group(v, k); }
    });

    var JDIH = 'https://jdih.kemenkeu.go.id/dok/';
    d.source('pph', 'Undang-Undang Nomor 7 Tahun 1983 tentang Pajak Penghasilan, sebagaimana telah beberapa kali diubah.', JDIH + 'uu-7-tahun-1983');
    d.source('hpp', 'Undang-Undang Nomor 7 Tahun 2021 tentang Harmonisasi Peraturan Perpajakan.', JDIH + 'uu-7-tahun-2021');
    d.source('ptkp', 'Peraturan Menteri Keuangan Nomor 101/PMK.010/2016 tentang Penyesuaian Besarnya Penghasilan Tidak Kena Pajak.', JDIH + '101-pmk-010-2016');
    d.source('bj', 'Peraturan Menteri Keuangan Nomor 168 Tahun 2023 tentang Petunjuk Pelaksanaan Pemotongan Pajak atas Penghasilan Sehubungan dengan Pekerjaan, Jasa, atau Kegiatan Orang Pribadi.', JDIH + 'pmk-168-tahun-2023');

    d.cover({
      title: 'PPh 21 Suami Istri',
      subtitle: 'Gabung Harta dan Pisah Harta untuk gaji kotor ' + amt(pay.all) + ' per tahun',
      of: ['Rumah tangga', (pay.only === 'h' ? 'Suami ' + short(pay.h) + ', istri tidak bergaji' : pay.only === 'w' ? 'Istri ' + short(pay.w) + ', suami tidak bergaji' : 'Suami ' + short(pay.h) + ', istri ' + short(pay.w)) + ', ' + deps]
    });

    /* ── 1 ── */
    d.section('Ringkasan Eksekutif');
    d.p((pay.only ? 'Hanya ' + (pay.only === 'h' ? 'suami' : 'istri') + ' yang bergaji dalam rumah tangga ini, dengan gaji kotor ' + amt(pay.all) + ' per tahun'
        : pay.equal ? 'Suami dan istri dalam rumah tangga ini masing-masing menerima gaji kotor ' + amt(pay.h) + ' per tahun'
        : 'Suami dalam rumah tangga ini menerima gaji kotor ' + amt(pay.h) + ' per tahun dan istri ' + amt(pay.w)) + (n ? pay.only ? ' dan ' + deps : ', dengan ' + deps : ', ' + deps) + '.',
      'Undang-Undang Pajak Penghasilan (UU PPh) mengatur dua cara mengenakan pajak atas penghasilan suami istri, yang lazim disebut Gabung Harta dan Pisah Harta.',
      'Laporan ini menghitung PPh 21, pajak penghasilan atas gaji, menurut kedua cara itu untuk mengetahui mana yang lebih hemat.');
    if(wifeNet) d.p('Nama kedua cara itu mudah disalahartikan. Pada Gabung Harta, suami melapor satu SPT (laporan pajak tahunan) untuk keluarga, tetapi gaji istri dikenai pajak tersendiri dengan PTKP (penghasilan tidak kena pajak) dan lapisan tarifnya sendiri.',
      'Pada Pisah Harta, suami dan istri melapor SPT masing-masing, tetapi pajaknya dihitung dari jumlah penghasilan neto keduanya.');
    else d.p('Kedua cara itu berbeda dalam memperlakukan penghasilan istri. Gabung Harta mengenakan pajak atas gaji istri secara terpisah, sedangkan Pisah Harta menghitung pajak dari jumlah penghasilan neto suami dan istri.');
    d.p(answer());
    d.p(elsewhere());
    d.p(edited && 'Perhitungan ini memakai ' + edited + ' yang berbeda dari ketentuan, sehingga hasilnya bukan pajak menurut aturan yang berlaku.',
      wifeNet && both && 'Angka untuk Gabung Harta berlaku apabila gaji istri berasal dari satu pemberi kerja dan pekerjaan istri tidak berkaitan dengan usaha atau pekerjaan bebas suami atau anggota keluarga lain. Jika syarat itu tidak terpenuhi, gaji istri dijumlahkan dengan penghasilan suami.',
      pay.only === 'w' && 'Angka untuk Gabung Harta berlaku apabila istri hanya memiliki satu pemberi kerja, yang memotong pajaknya dengan PTKP istri sendiri.',
      'Penghasilan selain gaji tidak ikut dihitung. Asumsi selengkapnya ada di {sec:Asumsi}, sedangkan angka dan grafiknya ada di {sec:Hasil}.');

    /* ── 2 ── */
    d.section('Metodologi');
    d.p('Pajak setahun dihitung dua kali dari gaji yang sama, masing-masing menurut satu cara. Selisih kedua hasil itu menunjukkan cara yang lebih hemat.');
    d.h('Pajak menurut kedua cara');
    var split = P.tax > 0.5 && x.net.h > 0 && wifeNet;
    if(wifeNet){
      d.p('Pada Gabung Harta, pajak suami dan pajak istri dihitung terpisah, lalu dijumlahkan. Pemberi kerja istri memotong pajak final atas gaji istri dengan PTKP istri sendiri (Pasal 8 ayat (1) UU PPh) {ref:pph}.');
      d.math('gabung');
      d.p('Pada Pisah Harta, penghasilan neto suami dan istri dijumlahkan lebih dahulu, lalu dikurangi satu PTKP gabungan (Pasal 8 ayat (3) UU PPh) {ref:pph}.');
      d.math('pisah');
      d.p('Penghematan adalah selisih kedua pajak itu. Nilainya positif apabila Gabung Harta lebih hemat dan negatif apabila Pisah Harta lebih hemat.');
      d.math('saving');
      d.where([['TG', 'pajak setahun pada Gabung Harta'], ['TP', 'pajak setahun pada Pisah Harta'], ['S', 'penghematan dengan Gabung Harta'], ['T', 'pajak menurut lapisan tarif'], ['NH', 'penghasilan neto suami'], ['NW', 'penghasilan neto istri'],
        ['PK', 'PTKP suami, ' + x.code.K], ['PTK', 'PTKP istri, TK/0'], ['PKI', 'PTKP gabungan, ' + x.code.KI], ['floor', 'pembulatan ke bawah ke ribuan rupiah, paling rendah nol']]);
      if(split){
        d.p('Pajak pada Pisah Harta dibagi antara suami dan istri menurut penghasilan neto masing-masing. Pembagian itu tidak mengubah jumlah pajaknya.');
        d.math('share');
        d.where([['TPH', 'bagian pajak suami'], ['TPW', 'bagian pajak istri']]);
      }
    } else {
      d.p('Gabung Harta dan Pisah Harta menghasilkan pajak yang berbeda hanya apabila istri memiliki penghasilan neto. Dalam rumah tangga ini penghasilan neto istri nol, sehingga kedua cara memakai rumus dan PTKP (penghasilan tidak kena pajak) yang sama.');
      d.math('single');
      d.where([['TG', 'pajak setahun pada Gabung Harta'], ['TP', 'pajak setahun pada Pisah Harta'], ['T', 'pajak menurut lapisan tarif'], ['NH', 'penghasilan neto suami'], ['PK', 'PTKP suami, ' + x.code.K], ['floor', 'pembulatan ke bawah ke ribuan rupiah, paling rendah nol']]);
    }

    var alone = pay.only === 'h';
    d.h('Penghasilan neto');
    if(x.bj.on || x.ded.any){
      d.p('Penghasilan neto adalah gaji kotor setelah dikurangi ' + (x.bj.on ? 'biaya jabatan' + (x.ded.any ? ' dan pengurang lain, seperti iuran pensiun' : '') : 'pengurang, seperti iuran pensiun') + '. Hasilnya tidak pernah di bawah nol.');
      d.math((x.bj.on ? x.ded.any ? 'net_jd' : 'net_j' : 'net_d') + (alone ? '_h' : ''));
      if(x.bj.on){
        d.p('Biaya jabatan dihitung sebagai persentase tetap dari gaji kotor, dengan batas maksimum untuk tiap orang (Pasal 10 PMK 168 Tahun 2023) {ref:bj}.');
        d.math(alone ? 'jabatan_h' : 'jabatan');
      }
      d.where([['GH', 'gaji kotor suami'], !alone && ['GW', 'gaji kotor istri'], x.bj.on && ['JH', 'biaya jabatan suami'], x.bj.on && !alone && ['JW', 'biaya jabatan istri'], x.ded.any && ['DH', 'pengurang' + (x.bj.on ? ' lain' : '') + ' suami'], x.ded.any && !alone && ['DW', 'pengurang' + (x.bj.on ? ' lain' : '') + ' istri'],
        x.bj.on && ['beta', 'tarif biaya jabatan, ' + pc(x.bj.rate)], x.bj.on && ['Jmax', 'batas biaya jabatan, ' + full(x.bj.cap) + ' per tahun']]);
    } else d.p('Biaya jabatan tidak dihitung dan tidak ada pengurang lain, sehingga penghasilan neto sama dengan gaji kotor.');

    d.h('Penghasilan tidak kena pajak');
    var wed = 'kawin, ' + deps;
    if(wifeNet){
      d.p('PTKP terdiri atas nilai dasar dan beberapa tambahan sesuai dengan status keluarga. Pada Gabung Harta, suami memakai PTKP ' + x.code.K + ' (' + wed + '), sedangkan istri memakai PTKP TK/0 (tidak kawin, tanpa tanggungan).');
      d.math(n ? 'ptkp_g' : 'ptkp_g_none');
      d.p('Pada Pisah Harta hanya ada satu PTKP, yaitu ' + x.code.KI + ', yang mendapat tambahan karena penghasilan istri digabung dengan penghasilan suami.');
      d.math(n ? 'ptkp_p' : 'ptkp_p_none');
    } else {
      d.p('PTKP suami terdiri atas nilai dasar dan tambahan sesuai dengan status keluarga. Status suami adalah ' + x.code.K + ' (' + wed + ').');
      d.math(n ? 'ptkp_h' : 'ptkp_h_none');
    }
    d.where([['B', 'nilai dasar untuk tiap wajib pajak'], ['K', 'tambahan bila kawin'], wifeNet && ['I', 'tambahan bila penghasilan istri digabung'], n && ['C', 'tambahan per tanggungan'], n && ['n', 'jumlah tanggungan']]);

    d.h('Lapisan tarif');
    d.p('Penghasilan neto setelah dikurangi PTKP disebut PKP (penghasilan kena pajak) dan dibulatkan ke bawah ke ribuan rupiah penuh. Tarif dikenakan per lapisan (Pasal 17 UU PPh)' + (x.bandsEdited ? '' : ' {ref:pph}') + ', dan tiap tarif hanya berlaku untuk bagian PKP yang berada di dalam lapisannya.');
    d.math('brackets');
    d.where([['x', 'PKP'], ['r', 'tarif lapisan ke-k'], ['L', 'batas atas lapisan ke-k; lapisan pertama mulai dari nol dan lapisan terakhir tanpa batas atas'], ['m', 'jumlah lapisan, yaitu ' + R.count(x.bands.length)]]);

    d.h('Pajak pada gaji yang berbeda');
    d.p('Perhitungan yang sama diulang untuk setiap gaji kotor rumah tangga dari ' + lo + ' sampai ' + hi + ' per tahun, dengan selang Rp 1 juta. Titik balik (*breakeven*) adalah gaji ketika cara yang lebih hemat berganti. Kedua cara dianggap sama apabila selisih pajaknya kurang dari Rp 1.000 per tahun.');

    /* ── 3 ── */
    d.section('Asumsi');
    d.p('Pajak rumah tangga ini dihitung dengan asumsi berikut. Hasilnya dapat berubah jika salah satunya tidak sesuai dengan keadaan sebenarnya.');
    d.h('Penghasilan');
    var staff = both ? 'Suami dan istri' : pay.only === 'h' ? 'Suami' : 'Istri';
    d.bullets([
      'Hanya gaji yang dihitung. Penghasilan usaha, penghasilan lain, dan penghasilan yang dikenai pajak final di luar gaji tidak termasuk.',
      'Gaji kotor mencakup satu tahun penuh, termasuk THR dan bonus.',
      x.bj.on ? staff + ' bekerja sebagai pegawai' + (both ? ', sehingga masing-masing' : ', sehingga') + ' berhak atas biaya jabatan.'
        : x.ded.any ? 'Biaya jabatan tidak dihitung tersendiri dan dianggap sudah termasuk dalam pengurang.' : 'Biaya jabatan tidak dikurangkan dari gaji.',
      x.ded.any && x.mode === 'total' && both && 'Pengurang ' + full(x.ded.all) + ' dibagi menurut gaji kotor, yaitu ' + full(x.ded.inH) + ' untuk suami dan ' + full(x.ded.inW) + ' untuk istri.'
    ].concat([['suami', x.ded.inH, x.ded.h], ['istri', x.ded.inW, x.ded.w]].map(function(q){
      return x.ded.cut && q[1] - q[2] > 0.5 && 'Pengurang ' + q[0] + ' ' + (q[2] < 0.5 ? 'tidak ikut dihitung karena tidak ada gaji yang dapat dikurangi.' : 'melebihi gajinya' + (x.bj.on ? ' setelah biaya jabatan' : '') + ', sehingga yang dihitung hanya ' + full(q[2]) + ' dari ' + full(q[1]) + '.');
    })));
    d.h('Status pajak');
    d.bullets([
      wifeNet && 'Gaji istri berasal dari satu pemberi kerja' + (both ? ' dan pekerjaan istri tidak berkaitan dengan usaha atau pekerjaan bebas suami atau anggota keluarga lain. Dengan syarat itu, pajaknya' : ', sehingga pajaknya') + ' pada Gabung Harta bersifat final.',
      pay.only === 'w' && 'Pemberi kerja istri memakai PTKP TK/0.' + (K.K > K.TK && G.pkpW > 0 && G.tax > 0.5 ? ' Pemberi kerja boleh memakai PTKP ' + x.code.K + ' jika istri dapat membuktikan bahwa suaminya tidak berpenghasilan, dan pajak pada Gabung Harta akan lebih kecil daripada angka di laporan ini.' : ''),
      'Pisah Harta mencakup status PH (suami istri membuat perjanjian tertulis untuk memisahkan harta dan penghasilan) dan MT (istri memilih melapor SPT sendiri). Keduanya dihitung dengan cara yang sama.' + (wifeNet ? '' : ' SPT adalah laporan pajak tahunan.'),
      n === 3 && 'PTKP memperhitungkan paling banyak tiga tanggungan.'
    ]);
    d.h('Aturan pajak');
    var changed = [['base', 'nilai dasar'], ['married', 'tambahan bila kawin'], wifeNet && ['spouse', 'tambahan bila penghasilan istri digabung'], n && ['each', 'tambahan per tanggungan']].filter(function(q){ return q && K.edited[q[0]]; });
    d.bullets([
      changed.length ? 'PTKP berbeda dari ketentuan: ' + R.list(changed.map(function(q){ return q[1] + ' ' + full(K[q[0]]) + ' (ketentuannya ' + full(K.law[q[0]]) + ')'; })) + '.' : 'PTKP mengikuti ketentuan yang berlaku {ref:ptkp}.',
      x.bandsEdited ? 'Lapisan tarif berbeda dari ketentuan. Lapisan yang dipakai ada di {tab:tarif}.' : 'Lapisan tarif mengikuti Pasal 17 UU PPh, yang terakhir kali diubah melalui UU Nomor 7 Tahun 2021 {ref:hpp}.',
      'Yang dihitung adalah pajak setahun. Potongan bulanan oleh pemberi kerja tidak dihitung, begitu pula kurang bayar atau lebih bayar pada SPT.'
    ]);
    d.h('Gaji rumah tangga yang berbeda');
    d.bullets([pay.only ? 'Hanya ' + (pay.only === 'h' ? 'suami' : 'istri') + ' yang bergaji pada setiap tingkat gaji.' : 'Porsi gaji istri tetap ' + share + ' pada setiap tingkat gaji.',
      x.ded.any && 'Pengurang' + (x.bj.on ? ' lain' : '') + ' tetap ' + full(x.ded.all) + ' per tahun pada setiap tingkat gaji.',
      x.bj.on && 'Biaya jabatan dihitung ulang untuk setiap tingkat gaji.']);

    /* ── 4 ── */
    d.section('Data Input');
    d.p('Perhitungan memakai data berikut. Semua nilai rupiah adalah jumlah untuk satu tahun.');
    d.h('Rumah tangga');
    d.pairs((x.mode === 'total' ? [['Gaji kotor suami dan istri', full(pay.all)], ['Porsi gaji istri', share], x.ded.any && ['Pengurang' + (x.bj.on ? ' lain' : '') + ', suami dan istri', full(x.ded.all)]]
      : [['Gaji kotor suami', full(pay.h)], ['Gaji kotor istri', full(pay.w)], x.ded.inH > 0 && ['Pengurang' + (x.bj.on ? ' lain' : '') + ' suami', full(x.ded.inH)], x.ded.inW > 0 && ['Pengurang' + (x.bj.on ? ' lain' : '') + ' istri', full(x.ded.inW)]])
      .concat([x.bj.on && ['Biaya jabatan', pc(x.bj.rate) + ' dari gaji kotor, paling banyak ' + full(x.bj.cap) + ' per orang'], ['Tanggungan', n ? R.cap(R.count(n)) : 'Tidak ada']]));
    d.h('Penghasilan tidak kena pajak');
    d.pairs([['Nilai dasar, untuk tiap wajib pajak (TK/0)', full(K.base)], ['Tambahan bila kawin (K)', full(K.married)], wifeNet && ['Tambahan bila penghasilan istri digabung (I)', full(K.spouse)], n && ['Tambahan per tanggungan', full(K.each)]]);
    d.h('Lapisan tarif');
    d.table('tarif', { caption: 'Lapisan tarif PPh 21', cols: [{ head: 'Bagian PKP', left: true }, { head: 'Tarif' }], rows: x.bands.map(function(b){ return [band(b), pc(b.rate)]; }) });

    /* ── 5 ── */
    d.section('Hasil');
    d.p('Semua angka di bagian ini adalah jumlah untuk satu tahun. Tarif efektif adalah pajak dibagi gaji kotor.');
    // Eleven digits a figure would run the strip past the margin; the table under it has them in full.
    var big = Math.max(G.tax, P.tax) >= 1e10 || Math.abs(P.tax - G.tax) >= 1e9 ? short : full;
    d.metrics([{ label: 'Gabung Harta', value: big(G.tax), sub: pc2(G.rate) + ' dari gaji kotor' }, { label: 'Pisah Harta', value: big(P.tax), sub: pc2(P.rate) + ' dari gaji kotor' },
      win === 'same' ? { label: 'Selisih', value: big(Math.abs(P.tax - G.tax)), sub: alike ? 'pajak kedua cara sama' : 'pajak kedua cara hampir sama' } : { label: 'Penghematan', value: big(x.save), sub: 'dengan ' + NAME[win] }]);

    d.h('Pajak rumah tangga ini');
    d.p('{tab:hitung} memuat perhitungan dari gaji kotor sampai pajak' + (pay.only === 'h' ? '. Istri tidak bergaji, sehingga perhitungannya sama pada Gabung Harta dan Pisah Harta.' : ' pada kedua cara.'));
    var one = pay.only === 'h', line = function(name, h, w, pair, sum){ return one ? [name, h] : [name, h, w, sum, pair]; };
    d.table('hitung', { caption: 'Perhitungan pajak (rupiah per tahun)', total: 1,
      cols: one ? [{ head: '', left: true }, { head: 'Kedua cara' }] : [{ head: '', left: true }, { head: 'Gabung Harta\nsuami' }, { head: 'Gabung Harta\nistri' }, { head: 'Gabung Harta\njumlah' }, { head: 'Pisah Harta\ngabungan' }],
      rows: [line('Gaji kotor', num(pay.h), num(pay.w), num(pay.all), num(pay.all)),
        x.bj.on && line('Biaya jabatan', off(x.bj.h), off(x.bj.w), off(x.bj.h + x.bj.w), off(x.bj.h + x.bj.w)),
        x.ded.h + x.ded.w > 0.5 && line(x.bj.on ? 'Pengurang lain' : 'Pengurang', off(x.ded.h), off(x.ded.w), off(x.ded.h + x.ded.w), off(x.ded.h + x.ded.w)),
        line('Penghasilan neto', num(x.net.h), num(x.net.w), num(x.net.all), num(x.net.all)),
        line('Status PTKP', x.code.K, 'TK/0', x.code.KI, ''),
        line('PTKP', off(K.K), off(K.TK), off(K.KI), off(K.K + K.TK)),
        line('PKP', num(G.pkpH), num(G.pkpW), num(P.pkp), num(G.pkp)),
        line('Pajak', num(G.taxH), num(G.taxW), num(P.tax), num(G.tax))].filter(Boolean),
      note: 'PKP dibulatkan ke bawah ke ribuan rupiah penuh dan tidak pernah di bawah nol.' });
    d.p(reason());
    if(G.pkp + P.pkp > 0){
      var used = x.bands.filter(function(b){ return b.both > 0 || b.pair > 0; });
      d.p('{tab:lapisan} menunjukkan pembagian PKP menurut lapisan tarif.');
      d.table('lapisan', { caption: 'PKP di setiap lapisan tarif (rupiah per tahun)', total: 1,
        cols: [{ head: 'Bagian PKP', left: true }, { head: 'Tarif' }].concat(one ? [{ head: 'PKP' }, { head: 'Pajak' }] : [{ head: 'Gabung Harta\nsuami' }, { head: 'Gabung Harta\nistri' }, { head: 'Gabung Harta\njumlah' }, { head: 'Pisah Harta\ngabungan' }]),
        rows: used.map(function(b){ return [band(b), pc(b.rate)].concat(one ? [num(b.h), num(b.h * b.rate)] : [num(b.h), num(b.w), num(b.both), num(b.pair)]); })
          .concat([['Jumlah', ''].concat(one ? [num(G.pkpH), num(G.taxH)] : [num(G.pkpH), num(G.pkpW), num(G.pkp), num(P.pkp)])]),
        note: used.length < x.bands.length ? 'Lapisan yang tidak terisi tidak dicantumkan.' : '' });
      d.p(layers());
    }
    if(split){ var mine = Math.round(P.taxH), hers = Math.round(P.tax) - mine; d.p('Pada Pisah Harta, pajak ' + full(P.tax) + ' dibagi menurut penghasilan neto, yaitu ' + (mine === hers ? 'masing-masing ' + full(mine) + ' untuk suami dan istri.' : full(mine) + ' untuk suami dan ' + full(hers) + ' untuk istri.')); }

    var end = W.rows[W.rows.length - 1], widest = Math.max(W.most.G ? W.most.G.max : 0, W.most.P ? W.most.P.max : 0);
    d.h('Pajak pada gaji yang berbeda');
    d.p('{fig:pajak} menunjukkan pajak kedua cara untuk gaji kotor rumah tangga dari ' + lo + ' sampai ' + hi + ' per tahun' + (both ? ', dengan porsi gaji istri tetap ' + share : '') + '.');
    d.fig('pajak', pics.tax, 'Pajak setahun menurut gaji kotor rumah tangga');
    d.p(W.here === 'in' ? 'Garis vertikal menandai gaji rumah tangga ini.' : 'Gaji rumah tangga ini, ' + amt(pay.all) + ', berada di ' + (W.here === 'below' ? 'bawah' : 'atas') + ' rentang tersebut.',
      end.way === 'same' ? 'Pada gaji ' + hi + ', pajak kedua cara sama-sama ' + amt(end.G) + '.' : 'Pada gaji ' + hi + ', pajak menurut Gabung Harta ' + amt(end.G) + ' dan menurut Pisah Harta ' + amt(end.P) + '.',
      !zones.length && 'Garis kedua cara berimpit pada setiap gaji.',
      zones.length && widest < 0.1 * Math.max(end.G, end.P) && 'Kedua garis tampak berdekatan karena selisihnya, paling banyak ' + short(widest) + ', kecil dibandingkan pajak pada gaji tertinggi.');

    if(zones.length){
      d.h(turns.length ? 'Titik balik' : 'Selisih pajak kedua cara');
      d.p('Selisih pada {fig:selisih} adalah pajak Pisah Harta dikurangi pajak Gabung Harta. Gabung Harta lebih hemat di atas garis nol, sedangkan Pisah Harta lebih hemat di bawahnya.');
      d.fig('selisih', pics.gap, 'Selisih pajak Pisah Harta dan Gabung Harta menurut gaji kotor rumah tangga');
      d.p(course());
      d.p(peaks());
      if(pics.near){
        d.p('{fig:dekat} adalah perbesaran {fig:selisih} untuk gaji sampai ' + sal(x.closeup[1]) + ' per tahun.');
        d.fig('dekat', pics.near, 'Selisih pajak di sekitar titik balik');
      }
    }
    d.p('{tab:gaji} memuat pajak kedua cara pada beberapa tingkat gaji.');
    d.table('gaji', { caption: 'Pajak kedua cara menurut gaji kotor rumah tangga (rupiah per tahun)',
      cols: [{ head: 'Gaji kotor\nrumah tangga', left: true }, { head: 'Pajak\nGabung Harta' }, { head: 'Pajak\nPisah Harta' }, { head: 'Selisih' }, { head: 'Tarif efektif\nGabung' }, { head: 'Tarif efektif\nPisah' }, { head: 'Lebih\nhemat' }],
      rows: W.table.map(function(r){ return [num(r.s), num(r.G), num(r.P), num(r.d), pc2(r.rG), pc2(r.rP), r.way === 'same' ? 'Sama' : r.way === 'G' ? 'Gabung' : 'Pisah']; }),
      note: 'Selisih adalah pajak Pisah Harta dikurangi pajak Gabung Harta. Selisih di bawah Rp 1.000 dianggap sama. Grafik memakai PKP yang belum dibulatkan, sehingga angkanya dapat sedikit berbeda.' });

    /* ── The sentences that depend on the run ── */
    function band(b){
      var at = function(v){ return F.scale(v).exact ? short(v) : full(v); };
      return b.to == null ? b.from > 0 ? 'Di atas ' + at(b.from) : 'Seluruh PKP' : b.from > 0 ? 'Di atas ' + at(b.from) + ' sampai ' + at(b.to) : 'Sampai ' + at(b.to);
    }

    // Which way is cheaper for this household, by how much, and why.
    function answer(){
      if(win === 'same') return level();
      var o = NAME[lose];
      return [x.slight ? NAME[win] + ' sedikit lebih hemat untuk rumah tangga ini. Cara ini menghemat pajak ' + amt(x.save) + ' per tahun, kurang dari 1% dari pajak menurut ' + o + '.'
        : x[win].tax < 0.5 ? NAME[win] + ' lebih hemat untuk rumah tangga ini. Pajaknya nol, sedangkan pajak menurut ' + o + ' ' + amt(x.save) + ' per tahun.'
        : NAME[win] + ' lebih hemat untuk rumah tangga ini. Cara ini menghemat pajak ' + amt(x.save) + ' per tahun, atau sekitar ' + R.pct(x.part) + ', dibandingkan dengan ' + o + '.'].concat(cause());
    }
    function idle(){
      var who = x.why.idleH > 0.5 ? 'suami' : 'istri';
      return pay.only === 'w' ? ['Suami tidak bergaji, sehingga PTKP-nya tidak terpakai pada Gabung Harta. Pada Pisah Harta, PTKP itu ikut mengurangi penghasilan istri yang dikenai pajak.']
        : ['Penyebabnya adalah PTKP ' + who + ' yang tidak terpakai seluruhnya.', 'Pada Gabung Harta sisa PTKP itu hangus karena penghasilan neto ' + who + ' terlalu kecil, sedangkan pada Pisah Harta sisa itu ikut mengurangi penghasilan gabungan.'];
    }
    function cause(){
      var isIdle = x.why.idleH > 0.5 || x.why.idleW > 0.5;
      if(win === 'G'){
        if(ladder > 0) return ['Penyebabnya adalah lapisan tarif. Pada Gabung Harta, PKP (penghasilan kena pajak) suami dan PKP istri masing-masing dikenai tarif mulai dari lapisan pertama. Pada Pisah Harta, lapisan tarif hanya dipakai sekali untuk jumlah keduanya' + (x.rising ? ', sehingga sebagian PKP dikenai tarif yang lebih tinggi.' : ', dan pajak atas jumlah itu lebih besar.'),
          allowance > 0 && 'PTKP yang terpakai pada Pisah Harta memang lebih besar, tetapi pengaruhnya lebih kecil daripada pengaruh lapisan tarif.', allowance < 0 && 'PTKP yang terpakai pada Pisah Harta juga lebih kecil.'];
        return ['Penyebabnya adalah PTKP: jumlah yang terpakai pada Pisah Harta lebih kecil daripada yang terpakai pada Gabung Harta.'];
      }
      if(allowance > 0) return (isIdle ? idle() : ['Penyebabnya adalah nilai PTKP: PTKP gabungan pada Pisah Harta lebih besar daripada jumlah PTKP suami dan istri pada Gabung Harta.'])
        .concat(ladder < 0 ? ['Susunan tarif yang tidak selalu naik juga menguntungkan Pisah Harta.'] : ladder > 0 ? ['Pengaruhnya lebih besar daripada penghematan yang diperoleh Gabung Harta karena lapisan tarifnya dipakai dua kali.'] : []);
      return ['Penyebabnya adalah susunan tarif, yang dalam perhitungan ini tidak selalu naik dari satu lapisan ke lapisan berikutnya. Dengan susunan seperti itu, pajak atas jumlah PKP (penghasilan kena pajak) suami dan istri lebih kecil daripada jumlah pajak atas PKP masing-masing.'];
    }
    // No way is cheaper: why the two agree.
    function level(){
      var own = pay.only === 'w' ? 'istri' : wifeNet ? 'suami dan istri masing-masing' : 'suami', sum = ', yaitu ' + amt(G.tax) + ' per tahun';
      if(x.nil) return ['Tidak ada pajak yang terutang pada kedua cara, sehingga tidak ada cara yang lebih hemat untuk rumah tangga ini.', G.pkp + P.pkp > 0 ? 'Seluruh PKP (penghasilan kena pajak) berada di lapisan bertarif 0%.' : 'Penghasilan neto ' + own + ' tidak melebihi PTKP-nya' + (wifeNet ? '.' : ' (penghasilan tidak kena pajak).')];
      if(!pay.w) return ['Tidak ada cara yang lebih hemat untuk rumah tangga ini. Istri tidak bergaji, sehingga tidak ada penghasilan istri yang dipisahkan ataupun dijumlahkan, dan pajak kedua cara sama' + sum + '.'];
      if(!wifeNet) return ['Tidak ada cara yang lebih hemat untuk rumah tangga ini. Gaji istri habis dikurangi ' + (x.bj.w > 0 ? 'biaya jabatan dan pengurang lain' : 'pengurang') + ', sehingga tidak ada penghasilan neto istri yang dipisahkan ataupun dijumlahkan. Pajak kedua cara sama' + sum + '.'];
      var head = alike ? 'Tidak ada cara yang lebih hemat untuk rumah tangga ini: pajak kedua cara sama' + sum + '.' : 'Pajak kedua cara hampir sama untuk rumah tangga ini' + sum + ', dengan selisih kurang dari Rp 1.000.';
      if(ladder && allowance) return [head, 'Penghematan Gabung Harta berkat lapisan tarif tertutup oleh PTKP yang lebih banyak terpakai pada Pisah Harta.'];
      if(x.why.oneRate != null && !ladder && !allowance) return [head, 'Seluruh PKP (penghasilan kena pajak) dikenai tarif yang sama, yaitu ' + pc(x.why.oneRate) + ', sehingga pajaknya tidak berubah, baik dihitung terpisah maupun dijumlahkan.'];
      if(!ladder && !allowance && (!G.pkpH || !G.pkpW)) return [head, 'Hanya ' + (G.pkpH ? 'suami' : 'istri') + ' yang memiliki PKP (penghasilan kena pajak), sehingga lapisan tarif dipakai sekali pada kedua cara.'];
      return [head];
    }

    // The same household at other salaries, for the summary.
    function keep(){ return pay.only === 'w' ? 'Selama hanya istri yang bergaji' : 'Jika porsi gaji istri' + (x.ded.any ? ' dan besar pengurang' : '') + ' tidak berubah'; }
    function grows(w){
      var q = w && W.most[w]; if(!q) return '';
      return q.holds && q.grows ? 'Penghematan dengan ' + NAME[w] + ' bertambah seiring kenaikan gaji sampai mencapai ' + amt(q.max) + ' per tahun, lalu tidak bertambah lagi.'
        : 'Penghematan terbesar dengan ' + NAME[w] + ' adalah ' + amt(q.max) + ' per tahun, pada gaji ' + (q.last ? hi + ', batas atas rentang yang dihitung' : 'sekitar ' + sal(q.at)) + '.';
    }
    // Cheaper at every salary of a stretch, or level at some of them.
    function lead(z){ return z.gaps || z === zones[zones.length - 1] && z.last < W.hi ? ' sama hematnya atau lebih hemat' : ' lebih hemat'; }
    function beside(t){ var gap = Math.abs(t.at - pay.all) / pay.all; return 'Gaji rumah tangga ini hanya ' + (gap < 0.01 ? 'kurang dari 1%' : 'sekitar ' + R.pct(gap)) + ' di ' + (t.at > pay.all ? 'bawah' : 'atas') + ' angka itu, sehingga perubahan gaji yang kecil saja sudah dapat mengubah cara mana yang lebih hemat.'; }
    function elsewhere(){
      if(!pay.w) return ['Kesamaan itu tidak bergantung pada besarnya gaji. Selama istri tidak bergaji, pajak kedua cara sama, berapa pun gaji suami.'];
      if(!zones.length) return [keep() + ', pajak kedua cara sama pada setiap gaji rumah tangga dari ' + lo + ' sampai ' + hi + ' per tahun.'];
      if(!turns.length){
        var z = zones[0], w = NAME[z.way];
        return [keep() + ', ' + (z.last < W.hi ? w + ' lebih hemat hanya pada gaji rumah tangga sekitar ' + sal(z.first) + ' sampai ' + sal(z.last) + ' per tahun' + (z.gaps ? ', dan tidak pada setiap gaji di rentang itu.' : '. Di luar rentang itu pajak kedua cara sama.')
          : W.level ? 'pajak kedua cara sama sampai gaji rumah tangga sekitar ' + sal(W.level.to) + ' per tahun, dan di atasnya ' + w + (z.gaps ? ' sama hematnya atau lebih hemat.' : ' lebih hemat.')
          : w + (z.gaps ? ' sama hematnya atau lebih hemat' : ' lebih hemat') + ' pada setiap gaji rumah tangga dari ' + lo + ' sampai ' + hi + ' per tahun.'), grows(z.way)];
      }
      if(turn){
        var from = NAME[turn.from], minor = W.minor === turn.from, loose = W.level || turn.level || zones[0].gaps;
        return [keep() + ', cara yang lebih hemat berganti pada gaji rumah tangga sekitar ' + sal(starts(turn)) + ' per tahun. Di atas gaji itu ' + NAME[turn.to] + lead(zones[1]) + ', sedangkan di bawahnya ' + (minor ? 'selisih kedua cara paling banyak ' + short(W.most[turn.from].max) + ' per tahun.' : from + (loose ? ' sama hematnya atau lebih hemat.' : ' lebih hemat.')),
          W.near && win !== 'same' ? beside(W.near) : W.here !== 'above' && grows(win === 'same' || minor ? turn.to : win)];
      }
      var i = W.zone ? zones.indexOf(W.zone) : -1, prev = turns[i - 1], next = turns[i], here = i >= 0 && win === zones[i].way;
      return [keep() + ', cara yang lebih hemat berganti ' + R.count(turns.length) + ' kali seiring kenaikan gaji rumah tangga.',
        here && next && NAME[win] + lead(zones[i]) + (prev ? ' pada gaji sekitar ' + sal(starts(prev)) + ' sampai ' : ' sampai gaji sekitar ') + sal(ends(next)) + ' per tahun, rentang yang mencakup gaji rumah tangga ini. '
          + (next.level ? 'Di atas gaji sekitar ' + sal(next.level) + ', ' : 'Di atas rentang itu, ') + NAME[next.to] + ' yang lebih hemat' + (turns[i + 1] ? ' sampai cara yang lebih hemat berganti lagi.' : '.'),
        !(here && next) && 'Pergantian terakhir terjadi pada gaji sekitar ' + sal(starts(top)) + ' per tahun, dan di atasnya ' + NAME[top.to] + lead(zones[zones.length - 1]) + '.'];
    }

    // Section 5: the same reasons, in rupiah.
    function reason(){
      if(win === 'same' && (x.nil || !wifeNet)) return [!pay.w ? '' : x.nil ? G.pkp + P.pkp > 0 ? 'PKP seluruhnya dikenai tarif 0%.' : 'PKP pada kedua cara nol, sehingga tidak ada pajak yang terutang.' : 'Penghasilan neto istri nol, sehingga Pisah Harta memakai PTKP ' + x.code.KI + ' tanpa tambahan untuk penghasilan istri dan pajaknya sama dengan Gabung Harta.'];
      var out = [], extra = usedP - usedG;
      if(!allowance) out.push(G.pkp === P.pkp ? 'Jumlah PKP pada kedua cara sama' + (ladder ? ', sehingga seluruh selisih pajak ' + full(Math.abs(P.tax - G.tax)) + ' berasal dari lapisan tarif.' : x.why.oneRate != null ? ' dan seluruhnya dikenai tarif ' + pc(x.why.oneRate) + ', sehingga pajaknya juga sama.' : '.') : 'Jumlah PKP pada kedua cara hampir sama, dan perbedaannya hanya berasal dari pembulatan.');
      else {
        out.push('PTKP yang terpakai adalah ' + full(usedG) + ' pada Gabung Harta dan ' + full(usedP) + ' pada Pisah Harta.', 'Perbedaan ' + full(Math.abs(extra)) + ' itu mengurangi pajak ' + (allowance > 0 ? 'Pisah Harta' : 'Gabung Harta') + ' sebesar ' + full(Math.abs(allowance)) + '.');
        if(ladder > 0) out.push('Pemakaian lapisan tarif dua kali mengurangi pajak Gabung Harta sebesar ' + full(ladder) + '.');
        if(ladder < 0) out.push('Menjumlahkan kedua PKP mengurangi pajak Pisah Harta sebesar ' + full(-ladder) + ' karena susunan tarifnya tidak selalu naik.');
        if(ladder && win !== 'same') out.push((ladder > 0) === (allowance > 0) ? 'Selisih kedua pengaruh itu adalah penghematan ' + full(x.save) + ' dengan ' + NAME[win] + '.' : 'Jumlah kedua pengaruh itu adalah penghematan ' + full(x.save) + ' dengan ' + NAME[win] + '.');
      }
      return out;
    }
    function layers(){
      var a = x.bands[0], t = x.why;
      return [one ? 'Tarif tertinggi yang dikenakan adalah ' + pc(t.topG) + '.' : t.topG === t.topP ? 'Tarif tertinggi yang dikenakan pada kedua cara sama, yaitu ' + pc(t.topG) + '.' : 'Tarif tertinggi yang dikenakan adalah ' + pc(t.topG) + ' pada Gabung Harta dan ' + pc(t.topP) + ' pada Pisah Harta.',
        !one && ladder > 0 && x.rising && a.both - a.pair > 1000 && 'Lapisan pertama, dengan tarif ' + pc(a.rate) + ', memuat PKP ' + full(a.both) + ' pada Gabung Harta, tetapi hanya ' + full(a.pair) + ' pada Pisah Harta.'];
    }
    // The course of the difference over the salaries, read off its figure.
    function course(){
      var z = zones[0], out = [];
      if(W.level) out.push('Sampai gaji sekitar ' + sal(W.level.to) + ', ' + (W.level.nil ? 'tidak ada pajak yang terutang pada kedua cara.' : 'pajak kedua cara sama.'));
      var up = W.level ? 'Di atasnya, ' : '', last = zones[zones.length - 1];
      if(!turns.length) out.push(z.last < W.hi ? NAME[z.way] + ' lebih hemat pada gaji sekitar ' + sal(z.first) + ' sampai ' + sal(z.last) + (z.gaps ? ', kecuali pada sebagian gaji di antaranya' : '') + '. Pada gaji yang lebih tinggi, pajak kedua cara kembali sama.'
        : up + NAME[z.way] + lead(z) + (W.level ? ' sampai batas atas rentang yang dihitung.' : ' pada setiap gaji yang dihitung, sehingga tidak ada titik balik.'));
      else if(turn) out.push(up + NAME[turn.from] + lead(z) + ' sampai gaji sekitar ' + sal(ends(turn)) + (turn.level ? ', kemudian pajak kedua cara sama sampai gaji sekitar ' + sal(turn.level) : '') + ', dan di atas gaji itu ' + NAME[turn.to] + lead(last) + '.');
      else out.push(up + NAME[z.way] + lead(z) + ', lalu cara yang lebih hemat berganti ' + R.count(turns.length) + ' kali: ' + R.list(turns.map(function(t){ return 'ke ' + NAME[t.to] + (t.level ? ' di atas gaji sekitar ' + sal(t.level) + ' (pajak kedua cara sama sejak gaji sekitar ' + sal(t.lo) + ')' : ' pada gaji sekitar ' + sal(t.at)); })) + '.');
      if(turns.length && last.last < W.hi) out.push('Mulai gaji sekitar ' + sal(last.last) + ', pajak kedua cara kembali sama.');
      return out;
    }
    function peaks(){
      return ['G', 'P'].filter(function(w){ return W.most[w]; }).map(function(w, i){
        var q = W.most[w], s = (W.here === 'above' && !i ? 'Untuk gaji dari ' + lo + ' sampai ' + hi + ', penghematan' : 'Penghematan') + ' terbesar dengan ' + NAME[w] + ' adalah ' + amt(q.max) + ' per tahun';
        return s + (q.holds ? ', yang tercapai pada gaji sekitar ' + sal(q.at) + ' dan bertahan sampai ' + hi + '.' : q.last ? ', pada gaji ' + hi + '.' : ', pada gaji sekitar ' + sal(q.at) + '.') + (W.minor === w ? ' Penghematan sekecil itu tidak terlihat pada grafik.' : '');
      });
    }
  }

  global.ToolReport.define('pisahvsgabung', {
    name: 'PPh 21 Pisah vs Gabung',
    advice: 'pajak',
    disclaimer: 'Aturan pajak dapat berubah setelah laporan ini dibuat. Perkiraan di dalamnya bukan SPT dan tidak menggantikan pendapat konsultan pajak.',
    write: write
  }, 'id');
})(window);
