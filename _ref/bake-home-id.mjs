#!/usr/bin/env node
// Writes the Indonesian home page, id/index.html, from the English one (index.html).
//
//   node _ref/bake-home-id.mjs            write id/index.html
//   node _ref/bake-home-id.mjs --check    write nothing; fail if id/index.html is out of date
//
// The Indonesian home lists every tool, not only the ones with an Indonesian page: a reader
// who arrives in Indonesian still sees the whole site. A card whose tool has an Indonesian
// page links there (hreflang="id") and has no language mark; every other card links
// to the English tool (hreflang="en") and gets a small EN beside its open button. The cards' data-*
// values stay English, so the filters and the typewriter read them as on the English home;
// the words the page shows come from LABELS, through window.HOME_I18N.
//
// Re-run after changing index.html. A card added there needs its words in CARDS first: the
// script stops on a card, a tag or a sentence it has no Indonesian for, rather than ship
// English on the Indonesian page. Indonesian copy follows the blog's voice (saya and kamu,
// never Anda; "tool" for the tools). Then run _ref/hreflang.mjs.

import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://tool.adjiebrotots.com/';
const CHECK = process.argv.includes('--check');
const PROBLEMS = [];

// ---- Words for the card data (status, domain, geography, tags): the filters, the
// domain headings, the visible tags and the typewriter.
const LABELS = {
  'Active': 'Aktif', 'Coming soon': 'Segera hadir', 'Deprecated': 'Tidak dilanjutkan',
  'Engineering': 'Teknik', 'Finance': 'Keuangan', 'Project Management': 'Manajemen Proyek', 'Quick Utilities': 'Tool Praktis',
  'Visualisation': 'Visualisasi', 'Others': 'Lainnya',
  'Universal': 'Global', 'Indonesia': 'Indonesia', 'Australia': 'Australia',
  'Converter': 'Konverter', 'Documents': 'Dokumen', 'Power Systems': 'Sistem tenaga listrik',
  'Tax': 'Pajak', 'Financing': 'Pembiayaan', 'Investment': 'Investasi', 'Leveraging': 'Leverage',
  'Property': 'Properti', 'Graphing': 'Grafik', 'Brainstorming Tool': 'Brainstorming', '3D': '3D', 'CAD': 'CAD',
  'Geoarbitrage': 'Geo-arbitrage', 'Randomiser': 'Acak', 'Decision': 'Keputusan',
  'Time Zones': 'Zona waktu', 'Meetings': 'Rapat', 'Groceries': 'Belanja bulanan', 'Pricing': 'Harga',
  'Superannuation': 'Superannuation', 'Video': 'Video', 'Captions': 'Subtitle',
  'Scheduling': 'Penjadwalan', 'Planning': 'Perencanaan', 'Progress Tracking': 'Pemantauan Progres', 'Critical Path': 'Jalur Kritis',
  'Workflow': 'Alur Kerja', 'Organisation': 'Organisasi',
  'Transmission': 'Transmisi', 'Cables': 'Kabel listrik', 'Substations': 'Gardu induk', 'Generation': 'Pembangkitan', 'Simulator': 'Simulator', 'Scripter': 'Pembuat skrip',
};

// ---- Each card, by its data-anim key (the tool's folder). `desc` is written for an
// Indonesian reader, not translated line by line. `id` is the tool's Indonesian page, when it
// has one; `name` replaces the card's title only where the Indonesian page has its own name.
// `menu` gives a split button's entries, by their English href.
const T = 'https://tool.adjiebrotots.com/';
const CARDS = {
  'mdtopdf': { desc: 'Ubah berkas Markdown menjadi PDF yang rapi dan siap cetak, rumus matematikanya pun ikut tampil.' },
  'epub-to-pdf-md': { desc: 'Baca buku EPUB langsung di <em>browser</em>, lalu simpan sebagai PDF atau Markdown.' },
  'powerfactory-scripter': { desc: 'Buat skrip Python untuk DIgSILENT PowerFactory dalam hitungan menit tanpa menulis kode dari nol, karena sebagian besar studi sebenarnya hanya rangkaian <em>input</em>, simulasi, dan <em>output</em>.' },
  'pscad-scripter': { desc: 'Buat skrip Python untuk otomasi PSCAD dalam hitungan menit: rangkai blok <em>build</em>, <em>run</em>, dan pengecekan EMT, lalu unduh hasilnya sebagai satu berkas yang siap dijalankan.' },
  'loadflow-simulator': { desc: 'Gambar <em>single line diagram</em>, lalu jalankan <em>load flow</em> langsung di <em>browser</em>. Tegangan di setiap <em>bus</em> dan animasi aliran dayanya bisa kamu ekspor atau <em>embed</em> di situs lain.' },
  'ed-uc-simulator': { desc: 'Simulasikan <em>economic dispatch</em> dan <em>unit commitment</em> di <em>browser</em>: gambar jaringannya, lihat pembangkit mana yang menyala di setiap jam beserta biayanya, lalu cek harga listrik di setiap <em>node</em>.' },
  'transmission-line-router': { desc: 'Lewat mana sebaiknya saluran transmisi baru dibangun? Di peta OpenStreetMap, hubungkan dua gardu induk dengan rute paling murah yang sebisa mungkin menghindari permukiman, hutan, dan perairan.' },
  'dynamic-line-rating-simulator': { desc: 'Berapa arus yang sebenarnya masih sanggup dihantarkan saluran transmisimu saat angin bertiup dan suhu udara lebih rendah? Hitung kemampuan hantar arus konduktor setiap jam dari data cuaca dengan IEEE 738 dan CIGRE TB 601, lalu bandingkan dengan <em>rating</em> statisnya.' },
  'cable-designer-simulator': { desc: 'Berapa arus yang sanggup dihantarkan sebuah kabel sebelum terlalu panas? Rancang kabelnya lapis demi lapis, tentukan apakah ditanam di tanah, dipasang di udara, atau digelar di laut, lalu hitung kemampuan hantar arus, suhu, dan medan magnetnya dengan metode elemen hingga, lengkap dengan pembanding menurut IEC 60287.' },
  'substation-designer': { desc: 'Rancang gardu induk dengan menyeret <em>bay</em> dan peralatan ke denah. <em>Single line diagram</em>, gambar potongan, dan model 3D-nya ikut terbentuk, sementara jarak amannya langsung diperiksa menurut IEC 61936-1.' },
  'capacity-expansion-planner': { desc: 'Pembangkit apa yang perlu dibangun, dan kapan? Temukan bauran pembangkit surya, angin, gas, dan baterai yang paling murah untuk memenuhi kebutuhan listrik yang terus naik dari tahun ke tahun.' },
  'pisahvsgabung': { id: `${T}pisahvsgabung/id/`, desc: 'Pisah harta atau gabung harta? Bandingkan pajak penghasilan suami istri untuk kedua pilihan itu dan lihat mana yang lebih hemat bagi keluargamu.' },
  'financingvscash': { desc: 'Lebih baik bayar tunai, atau ambil kredit lalu investasikan uangnya? Hitung apakah cicilan itu benar-benar menguntungkanmu atau justru hanya menguntungkan bank.' },
  'rentvsownhouse': {
    id: `${T}rentvsownhouse/id/`, name: 'Sewa vs Beli Rumah',
    desc: 'Benarkah beli rumah selalu lebih baik daripada sewa? Simulasikan keduanya selama bertahun-tahun dan lihat pilihan mana yang membuat kekayaan bersihmu lebih besar.',
    menu: {
      [`${T}rentvsownhouse/`]: { href: `${T}rentvsownhouse/id/`, lang: 'id', main: 'Sewa vs Beli Rumah', sub: 'Hitung satu skenario per tahun' },
      [`${T}rentvsownhouse/sensitivity/`]: { href: `${T}rentvsownhouse/sensitivity/id/`, lang: 'id', main: 'Analisis Sensitivitas', sub: 'Bandingkan beberapa skenario sekaligus' },
    },
  },
  'dcasimulator': {
    desc: 'Pasar yang naik turun tidak lagi terasa menakutkan kalau kamu rutin membeli setiap bulan. Uji strategi <em>dollar-cost averaging</em> dengan data harga historis.',
    menu: {
      [`${T}dcasimulator/`]: { sub: 'Bandingkan aset satu per satu' },
      [`${T}dcasimulator/portfolio/`]: { sub: 'Bandingkan beberapa portofolio' },
    },
  },
  'financialfreedom': { desc: 'Berapa dana yang kamu perlukan untuk berhenti bekerja, dan di usia berapa dana itu terkumpul? Hitung target <em>financial freedom</em>-mu, lalu uji rencanamu dengan ribuan simulasi kondisi pasar.' },
  'graphvisualiser': { desc: 'Ubah berkas CSV atau Excel menjadi grafik interaktif.' },
  'sankeycreator': { desc: 'Buat diagram Sankey dan simpan sebagai SVG atau PNG.' },
  'swimlane-diagram-maker': { desc: 'Siapa mengerjakan setiap langkah? Gambar diagram <em>swimlane</em> atau <em>cross-functional flowchart</em> dengan lajur, fase, dan bentuk BPMN.' },
  'jsonvisualiser': { desc: 'Telusuri isi JSON atau TOON dalam <em>tree view</em> yang tetap lancar meski berisi jutaan <em>key</em>, dan ubah JSON menjadi TOON atau sebaliknya.' },
  'canvasbuilder': { desc: 'Tuangkan ide bisnismu ke dalam Business Model Canvas yang rapi dan siap dipresentasikan.' },
  'online-3d-viewer': { desc: 'Buka berkas STEP, STL, IFC, dan format 3D lainnya tanpa perlu lisensi CAD.' },
  'costofliving-comparator': {
    desc: 'Gaji lebih besar di kota baru belum tentu membuat tabunganmu lebih tebal. Bandingkan daya beli gajimu di kota tujuan dengan kotamu sekarang.',
    menu: {
      [`${T}costofliving-comparator/`]: { sub: 'Bandingkan beberapa kota sekaligus' },
      [`${T}costofliving-comparator/map/`]: { sub: 'Bandingkan kotamu dengan lebih dari 500 kota lewat peta' },
    },
  },
  'global-income-tax-calculator': { id: `${T}global-income-tax-calculator/id/`, name: 'Kalkulator Gaji Bersih dan Pajak Penghasilan', desc: 'Hitung gaji bersih setelah pajak di 31 negara, termasuk 39 negara bagian AS dan Washington DC. Bandingkan beberapa tawaran kerja sekaligus, lengkap dengan penjelasan aturan pajak tiap negara dalam bahasa Indonesia.' },
  'videotogif': { desc: 'Ubah video menjadi GIF langsung di perangkatmu.' },
  'video-trimmer-captioner': { desc: 'Potong, gabungkan, dan tambahkan subtitle ke video tanpa perlu mengunggahnya.' },
  'randompicker': { desc: 'Putar roda untuk tentukan pilihan.' },
  'worldclock': { desc: 'Cek jam di kota mana pun di dunia langsung dari peta.' },
  'eggprice': { desc: 'Telur kemasan mana yang paling murah kalau dihitung per gram?' },
  'borrowingcapacity': { desc: 'Berapa plafon KPR yang bisa kamu dapat dari bank di Australia, dan syarat mana yang membatasinya? Hitung dengan rumus yang dipakai bank-bank di sana.' },
  'gantt-chart-maker': { desc: 'Buat <em>Gantt chart</em> gratis dari satu tabel dan lihat kapan setiap pekerjaan berlangsung, lengkap dengan jalur kritis, <em>float</em>, hari kerja dan hari libur, tenggat waktu, serta progres terhadap rencana. Bisa dibuka dan disimpan sebagai Excel dengan rumus yang tetap hidup.' },
  'network-diagram-maker': { desc: 'Gambar diagram <em>activity on arrow</em> (AOA) dan <em>activity on node</em> (AON) dari daftar aktivitas, lengkap dengan <em>event</em>, <em>dummy</em>, waktu mulai dan selesai paling awal dan paling lambat, serta jalur kritisnya. Dengan realisasi sampai tanggal status, waktu terbarunya tampil di samping rencananya.' },
  'organisation-chart-maker': { desc: 'Siapa atasan siapa, dan siapa mengerjakan apa? Gambar struktur organisasi beserta matriks tim dan peran dari satu daftar nama. Datanya bisa dibuka dan disimpan sebagai Excel.' },
  's-curve-generator': { desc: 'Buat kurva S gratis dari jadwal proyekmu: <em>planned value</em>, <em>earned value</em>, dan biaya aktual dari waktu ke waktu sampai tanggal status, lengkap dengan perkiraan sisa biaya (ETC) dan biaya akhir (EAC).' },
  'valuateeverything': { desc: 'Semua penjual pasti mengaku harganya sudah pas. Kumpulkan data dari iklan-iklan yang kamu temukan, lalu hitung berapa harga wajarnya.' },
  'superdasp': { desc: 'Berencana pulang dari Australia suatu hari nanti? Cek apakah <em>salary sacrifice</em> ke <em>super</em> masih menguntungkan setelah dipotong pajak DASP.' },
};

// ---- What the script on the page writes (read by index.html's own script).
const HOME_I18N = {
  labels: LABELS,
  everydayWork: 'pekerjaan sehari-hari',
  advertisement: 'Iklan',
  showingOne: 'Menampilkan 1 tool.',
  showingMany: 'Menampilkan {n} tool.',
  moreFilters: 'Filter lainnya',
  fewerFilters: 'Sembunyikan filter',
};

const OG_DESC = 'Kumpulan tool yang membantu saya mengambil keputusan sehari-hari, termasuk urusan pekerjaan, dengan perhitungan yang matang. Saya bagikan secara gratis supaya kamu juga bisa memakainya.';

const TITLE_EN = 'Adjie Brotools';
const TITLE_ID = 'Adjie Brotools';

// ---- The directory's groups: the fields, then the Quick Utilities and their subsections.
// `id` is the section's id on the page (and the #fragment of its ItemList in the structured data).
const GROUPS = [
  { id: 'engineering', domain: 'Engineering', en: 'Engineering', idName: 'Teknik',
    enLede: 'Engineering studies, simulations and automation that run in the browser, with nothing to install.',
    idLede: 'Studi, simulasi, dan otomasi teknik yang bisa kamu jalankan langsung di <em>browser</em>, tanpa menginstal apa pun.' },
  { id: 'finance', domain: 'Finance', en: 'Finance', idName: 'Keuangan',
    enLede: 'Money decisions worked through year by year with your own numbers, so you can see where each choice leads.',
    idLede: 'Keputusan keuangan yang dihitung dari tahun ke tahun dengan angkamu sendiri, supaya kamu melihat dampak setiap pilihan dalam jangka panjang.' },
  { id: 'project-management', domain: 'Project Management', en: 'Project Management', idName: 'Manajemen Proyek',
    enLede: 'Plan, schedule and track a project from one task table, and show it in the view each audience needs.',
    idLede: 'Rencanakan, jadwalkan, dan pantau proyek dari satu tabel pekerjaan, lalu tampilkan dalam bentuk yang paling mudah dipahami pembacanya.' },
  { id: 'utilities', domain: 'Quick Utilities', en: 'Quick Utilities', idName: 'Tool Praktis' },
];
const SUBGROUPS = [
  { id: 'utilities-visualisation', subgroup: 'Visualisation', en: 'Visualisation', idName: 'Visualisasi' },
  { id: 'utilities-converters', subgroup: 'Converters &amp; Media', en: 'Converters &amp; Media', idName: 'Konverter &amp; Media' },
  { id: 'utilities-everyday', subgroup: 'Fun &amp; Everyday', en: 'Fun &amp; Everyday', idName: 'Seru &amp; Sehari-hari' },
];
// Project Management's two subsections: the scheduling tools that share one template, and the rest.
// Their cards still list under Project Management in the structured data (by data-domain).
const PM_SUBGROUPS = [
  { id: 'project-management-scheduling', en: 'Project Scheduling', idName: 'Penjadwalan Proyek',
    enNote: 'All three use the same <a href="https://tool.adjiebrotots.com/filling-pm-template/" target="_blank" rel="noopener noreferrer">Project Schedule Template ↗</a>',
    idNote: 'Ketiga <em>tool</em> ini memakai <a href="https://tool.adjiebrotots.com/filling-pm-template/" hreflang="en" target="_blank" rel="noopener noreferrer"><em>template</em> jadwal proyek ↗</a> yang sama (panduan pengisiannya hanya tersedia dalam bahasa Inggris).' },
  { id: 'project-management-other', en: 'Other PM Tools', idName: 'Tool Manajemen Proyek Lainnya' },
];

// ---- Fixed text: [English as it stands in index.html, Indonesian]. Each must occur exactly
// once, so a change to the English page is noticed here.
const GLOBE = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg>';
const TEXT = [
  ['<html lang="en">', '<html lang="id">'],
  [`<title>${TITLE_EN}</title>`, `<title>${TITLE_ID}</title>`],
  ['<meta name="description" content="Free finance and power system engineering tools by Adjie Brotosukmono: income tax, property, loans and investing, load flow, cable ampacity, substation design, and PowerFactory and PSCAD scripts.">',
   '<meta name="description" content="Tool gratis dari Adjie Brotosukmono untuk keuangan dan teknik sistem tenaga listrik: pajak penghasilan, properti, pinjaman, investasi, load flow, kemampuan hantar arus kabel, desain gardu induk, serta skrip PowerFactory dan PSCAD.">'],
  [`<link rel="canonical" href="${SITE}">`, `<link rel="canonical" href="${SITE}id/">`],
  [`<meta property="og:title" content="${TITLE_EN}">`, `<meta property="og:title" content="${TITLE_ID}">`],
  ['<meta property="og:description" content="Tools that actually help adjiebrotot (me) in everyday life to make intelligent, well-calculated decisions (and help with the work too). Shared to the world for you to use it as well, because why not.">',
   `<meta property="og:description" content="${OG_DESC}">`],
  [`<meta property="og:url" content="${SITE}">`, `<meta property="og:url" content="${SITE}id/">`],
  [`<meta property="og:image" content="${SITE}og/home.jpg">`, `<meta property="og:image" content="${SITE}og/home-id.jpg">`],
  ['<meta property="og:image:alt" content="Adjie Brotools, a free tool on Adjie Brotools">', '<meta property="og:image:alt" content="Adjie Brotools, kumpulan tool gratis">'],
  ['<meta property="og:locale" content="en_AU">', '<meta property="og:locale" content="id_ID">'],
  ['<meta property="og:locale:alternate" content="id_ID">', '<meta property="og:locale:alternate" content="en_AU">'],
  [`<meta name="twitter:title" content="${TITLE_EN}">`, `<meta name="twitter:title" content="${TITLE_ID}">`],
  ['<meta name="twitter:description" content="Free browser-based tools for finance, tax, property and power system engineering decisions. All calculations run locally: no uploads, no paywall.">',
   '<meta name="twitter:description" content="Tool gratis berbasis browser untuk keputusan keuangan, pajak, properti, dan teknik sistem tenaga listrik. Semua hitungan berjalan di perangkatmu tanpa ada data yang diunggah.">'],
  [`<meta name="twitter:image" content="${SITE}og/home.jpg">`, `<meta name="twitter:image" content="${SITE}og/home-id.jpg">`],
  ['<a class="skip-link" href="#tool-directory">Skip to tool directory</a>', '<a class="skip-link" href="#tool-directory">Langsung ke daftar tool</a>'],
  ['<nav class="family-nav" aria-label="Adjie\'s sites">', '<nav class="family-nav" aria-label="Situs Adjie">'],
  ['<a href="https://www.adjiebrotots.com/">Home</a>', '<a href="https://www.adjiebrotots.com/">Beranda</a>'],
  ['<a href="https://blog.adjiebrotots.com/">Blog</a>\n', '<a href="https://blog.adjiebrotots.com/id/" hreflang="id">Blog</a>\n'],
  [`<a class="family-lang" href="id/" hreflang="id" lang="id" title="Baca dalam Bahasa Indonesia">${GLOBE}ID</a>`,
   `<a class="family-lang" href="../" hreflang="en" lang="en" title="Read this in English">${GLOBE}EN</a>`],
  ['aria-label="Switch between day and night"', 'aria-label="Ganti tema terang atau gelap"'],
  ['data-note="tools that help me, hope they help you too"', 'data-note="tool yang membantu saya, semoga membantumu juga"'],
  ['<p class="hero-type" aria-hidden="true">They help you with <span class="typewriter">', '<p class="hero-type" aria-hidden="true">Siap membantumu soal <span class="typewriter">'],
  ['        Tools that actually help adjiebrotot (me) in everyday life to make intelligent, well-calculated decisions (and help with the work too). Shared to the world for you to use it as well, because why not.\n',
   `        ${OG_DESC}\n`],
  ['<h2 id="tool-directory-heading">Tool directory</h2>', '<h2 id="tool-directory-heading">Daftar tool</h2>'],
  ...GROUPS.map(g => [`id="${g.id}-heading">${g.en}</h3>`, `id="${g.id}-heading">${g.idName}</h3>`]),
  ...GROUPS.filter(g => g.enLede).map(g => [`<p class="group-lede">${g.enLede}</p>`, `<p class="group-lede">${g.idLede}</p>`]),
  ...SUBGROUPS.map(g => [`id="${g.id}-heading">${g.en}</h4>`, `id="${g.id}-heading">${g.idName}</h4>`]),
  ...PM_SUBGROUPS.map(g => [`id="${g.id}-heading">${g.en}</h4>`, `id="${g.id}-heading">${g.idName}</h4>`]),
  ...PM_SUBGROUPS.filter(g => g.enNote).map(g => [`<p class="subgroup-note">${g.enNote}</p>`, `<p class="subgroup-note">${g.idNote}</p>`]),
  ['<h2 id="filter-heading" class="visually-hidden">Filter tools</h2>', '<h2 id="filter-heading" class="visually-hidden">Saring tool</h2>'],
  ['<label for="searchFilter">Keyword</label>', '<label for="searchFilter">Kata kunci</label>'],
  ['placeholder="Search tools"', 'placeholder="Cari tool"'],
  ['aria-controls="filters" hidden>More filters</button>', 'aria-controls="filters" hidden>Filter lainnya</button>'],
  ['<option value="all">All statuses</option>', '<option value="all">Semua status</option>'],
  ['<label for="domainFilter">Domain</label>', '<label for="domainFilter">Bidang</label>'],
  ['<option value="all">All domains</option>', '<option value="all">Semua bidang</option>'],
  ['<label for="geographyFilter">Geography</label>', '<label for="geographyFilter">Wilayah</label>'],
  ['<option value="all">All geographies</option>', '<option value="all">Semua wilayah</option>'],
  ['type="reset">Reset</button>', 'type="reset">Atur ulang</button>'],
  ['aria-live="polite">Showing 5 tools.</p>', 'aria-live="polite">Menampilkan semua tool.</p>'],
  ['        No tools match your current filters. Try clearing one or more filters.\n', '        Tidak ada tool yang cocok dengan filter yang kamu pilih. Coba kosongkan satu atau beberapa filter.\n'],
  ['<p class="footer-collab">A hobby project by <a href="https://www.adjiebrotots.com/about/">Adjie</a>, open to collaboration. These tools are free to use. If your organisation could use a custom tool or training, <a href="mailto:hi@adjiebrotots.com?subject=Collaboration">let’s talk</a>; I’m based in Perth and occasionally visit Jakarta. Bugs or questions: <a href="mailto:hi@adjiebrotots.com">hi@adjiebrotots.com</a> 🙂</p>',
   '<p class="footer-collab">Ini proyek hobi saya, <a href="https://www.adjiebrotots.com/about/">Adjie</a>, dan terbuka untuk kolaborasi. Kalau organisasimu butuh <em>tool</em> khusus atau pelatihan, <a href="mailto:hi@adjiebrotots.com?subject=Kolaborasi">mari ngobrol</a>; saya tinggal di Perth dan sesekali pulang ke Jakarta. Kalau menemukan <em>bug</em> atau punya pertanyaan, kirim saja ke <a href="mailto:hi@adjiebrotots.com">hi@adjiebrotots.com</a> 🙂</p>'],
  ['<p class="footer-links"><a href="disclaimer/">Disclaimer</a> · <a href="privacy/">Privacy Policy</a> · <a href="https://blog.adjiebrotots.com/">Blog</a></p>',
   '<p class="footer-links"><a href="disclaimer/id/">Penafian</a> · <a href="privacy/id/">Kebijakan Privasi</a> · <a href="https://blog.adjiebrotots.com/id/" hreflang="id">Blog</a></p>'],
  ['alt="Australian flag"', 'alt="Bendera Australia"'],
  ['Licensed under <a href="https://www.gnu.org/licenses/gpl-3.0.html" target="_blank" rel="noopener">GNU GPL</a>, free to use, modify, and share with source code disclosed.',
   'Berlisensi <a href="https://www.gnu.org/licenses/gpl-3.0.html" target="_blank" rel="noopener">GNU GPL</a>: kode sumbernya terbuka dan bebas dipakai, diubah, serta dibagikan.'],
  ['alt="Indonesian badge"', 'alt="Lencana Indonesia"'],
  ['Made in Australia by <a href="https://www.adjiebrotots.com/about/" rel="author">Adjie Brotosukmono</a>, an Indonesian engineer.',
   'Dibuat di Australia oleh <a href="https://www.adjiebrotots.com/about/" rel="author">Adjie Brotosukmono</a>, insinyur asal Indonesia.'],
];

const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const plain = s => s.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&');

function swap(html, from, to, what){
  const n = html.split(from).length - 1;
  if(n !== 1){ PROBLEMS.push(`${what}: expected 1 match, found ${n}: ${from.slice(0, 90)}`); return html; }
  return html.replace(from, () => to);
}

// ---- One card.
const items = [];
function card(html){
  const key = (html.match(/data-anim="([^"]+)"/) || [])[1];
  const c = CARDS[key];
  if(!c){ PROBLEMS.push(`card "${key}": no Indonesian words in CARDS`); return html; }
  const lang = c.id ? 'id' : 'en';
  const enUrl = `${T}${key}/`;

  // Title and its link. A tool with no Indonesian page keeps its English name (lang="en").
  html = html.replace(/<(h[3-6]) itemprop="name">([\s\S]*?)<\/\1>/, (m, h, inner) => {
    const name = c.name || plain(inner).trim();
    if(/<a /.test(inner)){
      const a = inner.replace(/href="([^"]+)"/, (x, u) => `href="${u === enUrl && c.id ? c.id : u}" hreflang="${lang}"`).replace(/>[^<]*<\/a>/, `>${esc(name)}</a>`);
      return `<${h} itemprop="name"${c.name ? '' : ' lang="en"'}>${a}</${h}>`;
    }
    return `<${h} itemprop="name" lang="en">${inner}</${h}>`;
  });
  // The description.
  html = html.replace(/(<p class="tool-description" itemprop="description">)[\s\S]*?(<\/p>)/, (m, a, b) => a + c.desc + b);
  // Status badge.
  html = html.replace(/<span class="status-badge ([^"]+)" title="([^"]+)"><span class="visually-hidden">([^<]+)<\/span><\/span>/, (m, cls, t) => {
    const w = LABELS[t]; if(!w) PROBLEMS.push(`status "${t}": no Indonesian label`);
    return `<span class="status-badge ${cls}" title="${w || t}"><span class="visually-hidden">${w || t}</span></span>`;
  });
  // Tags.
  html = html.replace(/<ul class="tool-tags" aria-label="Categories">([\s\S]*?)(\n\s*)<\/ul>/, (m, lis, end) => {
    const out = lis.replace(/<li>([^<]+)<\/li>/g, (x, t) => {
      if(!LABELS[t]) PROBLEMS.push(`tag "${t}" (card ${key}): no Indonesian label`);
      return `<li>${LABELS[t] || t}</li>`;
    });
    return `<ul class="tool-tags" aria-label="Kategori">${out}${end}</ul>`;
  });
  // The open button (and a split button's own menu).
  html = html.replace(/(<a class="tool-link" href=")([^"]+)("[^>]*>)Open tool<\/a>/, (m, a, h, b) =>
    `${a}${h === enUrl && c.id ? c.id : h}" hreflang="${lang}${b}Buka tool</a>`);
  // A tool with no Indonesian page is marked EN beside its open button, or, on a Quick
  // Utility (no button), beside its status.
  const enMark = '<span class="tool-lang" lang="en" title="Hanya tersedia dalam bahasa Inggris">EN</span>';
  if(lang === 'en' && /class="tool-link"/.test(html))
    html = html.replace(/(\n\s*)<\/div>(\n\s*<\/div>\n\s*<\/article>)/, (m, a, b) => `${a}  ${enMark}${a}</div>${b}`);
  else if(lang === 'en' && /<h[3-6] itemprop="name"[^>]*><a /.test(html))
    html = html.replace(/(<\/h[3-6]>)(\n\s*)(<span class="status-badge)/, (m, h, a, b) => `${h}${a}${enMark}${a}${b}`);
  html = html.replace(/>Coming soon<\/span>/, '>Segera hadir</span>');
  html = html.replace(/aria-label="Choose which (.+?) tool to open"/, (m, n) => `aria-label="Pilih halaman ${esc(c.name || n)} yang ingin dibuka"`);
  html = html.replace(/<a class="combo-opt" role="menuitem" href="([^"]+)"([^>]*)><span class="combo-text"><span class="combo-main">([^<]+)<\/span><span class="combo-sub">([^<]+)<\/span>/g, (m, h, rest, main, sub) => {
    const e = (c.menu || {})[h];
    if(!e){ PROBLEMS.push(`menu entry ${h} (card ${key}): no Indonesian words`); return m; }
    const l = e.lang || 'en';
    return `<a class="combo-opt" role="menuitem" href="${e.href || h}" hreflang="${l}"${rest}><span class="combo-text"><span class="combo-main"${l === 'en' ? ' lang="en"' : ''}>${e.main || main}</span><span class="combo-sub">${e.sub}</span>`;
  });

  const nameNow = plain((html.match(/<(h[3-6]) itemprop="name"[^>]*>([\s\S]*?)<\/\1>/) || ['', '', ''])[2]).trim();
  const url = (html.match(/<a class="tool-link" href="([^"]+)"/) || html.match(/<h[3-6] itemprop="name"[^>]*><a href="([^"]+)"/) || [])[1];
  const domain = (html.match(/data-domain="([^"]+)"/) || [])[1];
  const subgroup = (html.match(/data-subgroup="([^"]+)"/) || [])[1];
  if(url) items.push({ name: nameNow, url, description: plain(c.desc), inLanguage: lang, domain, subgroup });
  return html;
}

function build(){
  let html = readFileSync(join(ROOT, 'index.html'), 'utf8');

  for(const [from, to] of TEXT) html = swap(html, from, to, 'text');

  // The cards. (The grid's comment names "<article class=...>" on one line; the cards break
  // the tag over lines, so the comment is never taken for one.)
  html = html.replace(/<article\s*\n\s*class="tool-card"[\s\S]*?<\/article>/g, card);

  // One group's tools as an ItemList.
  const list = (g, its) => ({
    '@type': 'ItemList', '@id': `${SITE}id/#${g.id}`, name: plain(g.idName.replace(/&amp;/g, '&')), numberOfItems: its.length,
    itemListElement: its.map((it, i) => ({
      '@type': 'ListItem', position: i + 1,
      item: { '@type': 'WebApplication', name: it.name, url: it.url, description: it.description, inLanguage: it.inLanguage, isAccessibleForFree: true },
    })),
  });

  // Structured data: this page as an Indonesian collection of every tool. The site and its
  // maker are described once, on the English home, and named here by their @id.
  const ld = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: 'Adjie Brotools',
    url: `${SITE}id/`,
    description: 'Tool gratis berbasis browser untuk keuangan, teknik sistem tenaga listrik, dan manajemen proyek: pajak penghasilan, properti, pinjaman, dan investasi; studi sistem tenaga listrik, desain kabel dan gardu induk, serta otomasi PowerFactory dan PSCAD; serta jadwal proyek dengan Gantt chart dan jalur kritis, ditemani beberapa utilitas praktis. Semua hitungan berjalan lokal di browser tanpa unggah data.',
    inLanguage: 'id',
    isPartOf: { '@id': `${SITE}#website` },
    publisher: { '@id': 'https://www.adjiebrotots.com/#person' },
    // The fields are the page's subject; the Quick Utilities are named beside them.
    mainEntity: GROUPS.filter(g => g.domain !== 'Quick Utilities').map(g => list(g, items.filter(it => it.domain === g.domain))),
    mentions: (g => ({
      '@type': 'ItemList', '@id': `${SITE}id/#${g.id}`, name: g.idName,
      description: 'Alat bantu kecil di samping tool keuangan dan teknik, untuk grafik, berkas, dan pertanyaan sehari-hari.',
      itemListElement: SUBGROUPS.map((sg, i) => ({ '@type': 'ListItem', position: i + 1,
        item: list(sg, items.filter(it => it.domain === g.domain && it.subgroup === sg.subgroup)) })),
    }))(GROUPS.find(g => g.domain === 'Quick Utilities')),
  };
  const listed = JSON.stringify(ld).match(/"@type":"WebApplication"/g).length;
  if(listed !== items.length) PROBLEMS.push(`structured data lists ${listed} of ${items.length} tools: a card's data-domain or data-subgroup matches no group`);
  let n = 0;
  html = html.replace(/\s*<script type="application\/ld\+json">[\s\S]*?<\/script>/g, () =>
    n++ ? '' : `\n  <script type="application/ld+json">\n${JSON.stringify(ld, null, 2)}\n  </script>`);

  // The words the page's own script writes, set before it runs.
  html = swap(html, '\n  <script>\n    // The words this script writes.',
    `\n  <script>window.HOME_I18N = ${JSON.stringify(HOME_I18N)};</script>\n  <script>\n    // The words this script writes.`, 'script');

  // Paths one level deeper. "./" stays: on this page it is the Indonesian home itself.
  html = html.replace(/\b(href|src)="(?!https?:|#|mailto:|data:|\/|\.\/|\.\.\/)([^"]+)"/g, '$1="../$2"');

  // Anything still English that should not be.
  for(const left of ['>Open tool<', 'aria-label="Categories"', 'Choose which', '>Tool directory<'])
    if(html.includes(left)) PROBLEMS.push(`left in English: ${left}`);

  return html.replace('<head>', '<head>\n  <!-- Generated by _ref/bake-home-id.mjs from index.html: edit that (and the Indonesian words in the script), then run it. -->');
}

const html = build();
if(PROBLEMS.length){ console.error(PROBLEMS.map(s => '  ' + s).join('\n')); process.exit(1); }
const out = join(ROOT, 'id', 'index.html');
const old = existsSync(out) ? readFileSync(out, 'utf8') : '';
if(CHECK){
  if(old !== html){ console.error('out of date: id/index.html (run node _ref/bake-home-id.mjs)'); process.exit(1); }
  console.log('id/index.html is up to date.');
} else {
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, html);
  console.log(`id/index.html ${old === html ? 'unchanged' : 'written'} (${items.length} tools).`);
}
