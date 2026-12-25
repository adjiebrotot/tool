/* The words on the drawings in each language the Drawing style offers. The sheets are written in
   Australian English (sheet.js, sld.js); words(text, lang) gives a text in British English,
   American English or Bahasa Indonesia. Only the words printed on the sheets change: the app
   itself stays in English.

   A text is looked up whole first, then against the patterns of the texts the sheets put
   together (a section's title, a note with a figure in it), then word by word for the terms
   that differ (American English). What a reader typed (a bay's name, the title block) is not in
   any table and prints as typed, except where a whole name is one the tool gives by default
   (Transformer 1, Main bus), which follows the language. */

import { FOUND } from './findwords.js';

const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/* ---- English ----------------------------------------------------------------------------- */
// Terms that differ in the US, as substation drawings there write them. Longest first.
const US = [
  ['earthing switches', 'grounding switches'], ['earthing switch', 'grounding switch'], ['earthing resistor', 'grounding resistor'],
  ['earth fault', 'ground fault'], ['earth grid', 'ground grid'], ['earthwires', 'shield wires'], ['earthwire', 'shield wire'],
  ['earth wires', 'shield wires'], ['earth wire', 'shield wire'], ['earthed', 'grounded'], ['earthing', 'grounding'], ['earth', 'ground'],
  ['busbars', 'buses'], ['busbar', 'bus'], ['disconnectors', 'disconnect switches'], ['disconnector', 'disconnect switch'],
  ['centre lines', 'center lines'], ['centre line', 'center line'], ['centre break', 'center break'], ['centres', 'centers'], ['centre', 'center'],
  ['metres', 'meters'], ['metre', 'meter'], ['millimetres', 'millimeters'], ['aluminium', 'aluminum'], ['kerbs', 'curbs'], ['kerb', 'curb'],
  ['colour', 'color'], ['gantries', 'dead-end structures'], ['gantry', 'dead-end structure'], ['marshalling kiosk', 'marshalling cabinet'],
  ['bund', 'oil containment'], ['switchroom', 'switchgear room'], ['crushed rock', 'crushed stone'], ['programme', 'program'],
];
// UK site terms where they differ from Australian ones
const GB = [
  ['crushed rock', 'crushed stone'], ['switchroom', 'switch room'], ['cable trenches', 'cable troughs'], ['cable trench', 'cable trough'],
];
const compile = list => list.map(([a, b]) => [new RegExp('\\b' + esc(a) + '\\b', 'gi'), b]);
const US_RE = compile(US), GB_RE = compile(GB);
// The case of the word replaced: Busbar → Bus, BUSBAR → BUS
const like = (m, b) => m === m.toUpperCase() && /[A-Z]/.test(m) ? b.toUpperCase() : m[0] === m[0].toUpperCase() ? b[0].toUpperCase() + b.slice(1) : b;
const terms = (s, list) => { for (const [re, b] of list) s = s.replace(re, m => like(m, b)); return s; };

/* ---- Bahasa Indonesia ---------------------------------------------------------------------- */
/* The words of Indonesian substation drawings as PLN and its contractors write them: the field's
   own terms where it uses them (switchyard, busbar, bay, gantry, PMT, PT, CT, incoming, single
   line diagram), Indonesian everywhere else. Looked up without regard to case: a label the sheet
   writes in capitals is given back in capitals (say(), drawstyle.js). */

// Whole texts: headings, the title block, the legend, the tables and the equipment's names
const ID = new Map([
  // Headings and views
  ['notes', 'Catatan'], ['legend', 'Legenda'], ['electrical clearances', 'Jarak bebas listrik'], ['equipment', 'Peralatan'],
  ['equipment in this bay', 'Peralatan di bay ini'], ['key plan', 'Denah kunci'], ['reference drawings', 'Gambar referensi'],
  ['symbols', 'Simbol'], ['plan', 'Denah'], ['side elevation', 'Tampak samping'], ['general arrangement plan', 'Denah tata letak umum'],
  ['general arrangement, plan', 'Denah tata letak umum'], ['single line diagram', 'Single line diagram'], ['nts', 'Tanpa skala'],
  // The title block and the revisions
  ['owner logo', 'Logo pemilik'], ['owner / client', 'Pemilik / pemberi tugas'], ['project', 'Proyek'], ['site / location', 'Lokasi'],
  ['drawing title', 'Judul gambar'], ['designed', 'Dirancang'], ['drawn', 'Digambar'], ['checked', 'Diperiksa'], ['approved', 'Disetujui'],
  ['status', 'Status'], ['size', 'Ukuran'], ['projection', 'Proyeksi'], ['drawing no.', 'No. gambar'], ['sheet', 'Lembar'], ['rev', 'Rev'],
  ['date', 'Tanggal'], ['description', 'Uraian'], ['drn', 'Gbr'], ['chk', 'Prs'], ['app', 'Stj'],
  ['document type', 'Jenis dokumen'], ['date of issue', 'Tanggal terbit'], ['language', 'Bahasa'], ['cage code', 'Kode CAGE'],
  ['general arrangement', 'Tata letak umum'], ['section', 'Potongan'], ['elevation', 'Tampak'], ['revisions', 'Revisi'], ['zone', 'Zona'],
  ['concept, not for construction', 'Konsep, tidak untuk konstruksi'], ['new substation', 'Gardu induk baru'],
  ['do not scale. use figured dimensions.', 'Jangan mengukur langsung dari gambar. Gunakan ukuran yang tertulis.'],
  ['drawn with adjie brotools substation designer', 'Digambar dengan Adjie Brotools Substation Designer'],
  // The tables
  ['item', 'Kode'], ['rating', 'Rating'], ['qty', 'Jml'], ['switchyard', 'Switchyard'],
  // The legend
  ['site boundary', 'Batas lahan'], ['perimeter fence', 'Pagar keliling'], ['bay centre line', 'Garis sumbu bay'], ['section mark', 'Tanda potongan'],
  ['structure grid', 'Grid struktur'], ['busbar', 'Busbar'], ['busbars', 'Busbar'], ['conductor', 'Konduktor'], ['road', 'Jalan'],
  ['cable trench', 'Trench kabel'], ['cable trench, covered', 'Trench kabel, tertutup'], ['cut or near the plane', 'Terpotong atau dekat bidang potong'],
  ['beyond the plane', 'Di belakang bidang potong'], ['seen beyond it', 'Terlihat di belakangnya'], ['hidden outline', 'Garis tersembunyi'],
  ['busbar cut, its phase', 'Busbar yang terpotong, dengan fasanya'], ['h, least height of live parts', 'H, tinggi terendah bagian bertegangan'],
  ['level above fgl, m', 'Elevasi di atas FGL, m'], ['level above fgl, ft', 'Elevasi di atas FGL, ft'], ['finished ground level', 'Muka tanah jadi'],
  ['lowest live part', 'Titik terendah bagian bertegangan'], ['top of supports', 'Puncak penyangga'], ['top of panels', 'Puncak kubikel'],
  ['ceiling', 'Plafon'], ['roof', 'Atap'], ['oil level', 'Level minyak'], ['trench floor', 'Dasar trench'], ['operating aisle', 'Lorong operasi'],
  ['reached by the sphere', 'Terjangkau bola bergulir'], ['earthwire peak', 'Puncak kawat tanah'], ['gantry beam', 'Balok gantry'], ['span', 'Konduktor gawang'],
  ['overhead line', 'Saluran udara'], ['not connected to a bay', 'Tidak terhubung ke bay'], ['this switchyard', 'Switchyard ini'],
  ['the switchboard', 'Kubikel'], ['entry', 'Lobi'], ['cable entry', 'Jalur masuk kabel'], ['protection or meter (device number)', 'Proteksi atau meter (nomor perangkat)'],
  // Switchgear
  ['circuit breaker', 'Pemutus tenaga (PMT)'], ['circuit breaker (live tank)', 'Pemutus tenaga (live tank)'], ['circuit breaker (dead tank)', 'Pemutus tenaga (dead tank)'],
  ['circuit breaker (live tank), i-type', 'Pemutus tenaga (live tank), tipe I'], ['circuit breaker (live tank), t-type', 'Pemutus tenaga (live tank), tipe T'],
  ['circuit breaker (live tank), vacuum', 'Pemutus tenaga (live tank), vakum'], ['dead tank breaker', 'Pemutus tenaga dead tank'],
  ['sf6 circuit breaker', 'Pemutus tenaga SF6'], ['vacuum circuit breaker', 'Pemutus tenaga vakum'], ['withdrawable vacuum circuit breaker', 'Pemutus tenaga vakum withdrawable'],
  ['hybrid switchgear module', 'Modul switchgear hybrid'],
  ['disconnector', 'Pemisah (PMS)'], ['disconnector, normally open', 'Pemisah, normal terbuka'], ['disconnector, centre break', 'Pemisah tipe center break'],
  ['disconnector, centre break, normally open', 'Pemisah tipe center break, normal terbuka'], ['disconnector, centre break, earthing switch', 'Pemisah tipe center break dengan pemisah tanah'],
  ['disconnector, double break', 'Pemisah tipe double break'], ['disconnector, double break, normally open', 'Pemisah tipe double break, normal terbuka'],
  ['disconnector, double break, earthing switch', 'Pemisah tipe double break dengan pemisah tanah'], ['disconnector, pantograph', 'Pemisah tipe pantograf'],
  ['disconnector, pantograph, normally open', 'Pemisah tipe pantograf, normal terbuka'], ['disconnector, vertical break', 'Pemisah tipe vertical break'],
  ['disconnector and earthing switch', 'Pemisah dan pemisah tanah'], ['three-position disconnector', 'Pemisah tiga posisi'],
  ['earthing switch', 'Pemisah tanah (PMS tanah)'], ['earthing switch, cable side', 'Pemisah tanah sisi kabel'], ['fast-acting earthing switch', 'Pemisah tanah cepat'],
  ['earthing (three-position switch)', 'Pentanahan (pemisah tiga posisi)'], ['isolating truck', 'Truck pemisah'], ['withdrawable, its isolating contacts', 'Withdrawable dan kontak pemisahnya'],
  // Instrument transformers, arresters, lines
  ['current transformer', 'Trafo arus (CT)'], ['current transformers', 'Trafo arus (CT)'], ['voltage transformer', 'Trafo tegangan (PT)'],
  ['voltage transformer (inductive)', 'Trafo tegangan induktif (PT)'], ['capacitor voltage transformer', 'Trafo tegangan kapasitif (CVT)'], ['capacitor vt', 'CVT'],
  ['voltage transformers, plug-in', 'Trafo tegangan (PT), plug-in'], ['voltage transformers, withdrawable', 'Trafo tegangan (PT), withdrawable'],
  ['instrument transformers', 'Trafo instrumen'], ['surge arrester', 'Lightning arrester (LA)'], ['line trap', 'Line trap'], ['line entry gantry', 'Gantry penghantar'],
  ['line gantry', 'Gantry penghantar'], ['transmission tower', 'Tower transmisi'], ['post insulator support', 'Penyangga isolator tumpu'], ['post insulator', 'Isolator tumpu'],
  // Cables
  ['cable sealing end', 'Terminasi kabel'], ['cable sealing end and cable', 'Kabel dan terminasinya'], ['cable terminations', 'Terminasi kabel'],
  ['gas-to-air bushings', 'Bushing gas-udara'], ['busduct and gas-to-air bushing', 'GIB dan bushing gas-udara'], ['busduct module', 'Modul GIB'],
  ['cable end module', 'Modul terminasi kabel'], ['duct crossing', 'Perlintasan saluran kabel'],
  // Transformers, plant and buildings
  ['power transformer', 'Trafo tenaga'], ['three-winding transformer', 'Trafo tiga belitan'], ['auxiliary transformer', 'Trafo pemakaian sendiri (PS)'], ['aux transformer', 'Trafo pemakaian sendiri (PS)'],
  ['phase-shifting transformer', 'Trafo penggeser fasa (PST)'], ['source side', 'Sisi sumber'], ['load side', 'Sisi beban'],
  ['phase-shifting transformer differential (primary)', 'Diferensial primer trafo penggeser fasa'], ['phase-shifting transformer differential (secondary)', 'Diferensial sekunder trafo penggeser fasa'],
  ['neutral earthing resistor', 'Resistor pentanahan netral (NGR)'], ['earthing resistor', 'Resistor pentanahan netral (NGR)'],
  ['shunt reactor', 'Reaktor shunt'], ['capacitor bank', 'Bank kapasitor'], ['marshalling kiosk', 'Marshalling kiosk'], ['kiosk', 'Kiosk'],
  ['synchronous condenser', 'Kondensor sinkron'], ['machine hall', 'Ruang mesin'], ['excitation and starting', 'Eksitasi dan pengasutan'],
  ['harmonic filter bank', 'Filter harmonisa'], ['filter bank', 'Filter harmonisa'],
  ['oil separator', 'Separator minyak'], ['soakaway', 'Sumur resapan'], ['fire wall', 'Firewall'], ['lightning mast', 'Tiang penangkal petir'],
  ['control building', 'Gedung kontrol'], ['control and relay building', 'Gedung kontrol dan rele'], ['control and relay rooms', 'Ruang kontrol dan rele'],
  ['relay and control', 'Rele dan kontrol'], ['lv supplies', 'Suplai tegangan rendah'], ['lvac and dc', 'Suplai AC dan DC'], ['battery', 'Baterai'],
  ['telecom', 'Telekomunikasi'], ['standby diesel generator', 'Genset diesel cadangan'], ['diesel generator', 'Genset diesel'], ['arc gas duct', 'Saluran buang gas busur api'],
  // The STATCOM: the plant and its parts named on the plan
  ['statcom', 'STATCOM'], ['statcom protection', 'Proteksi STATCOM'], ['coupling transformer', 'Trafo kopling'], ['mv yard', 'Switchyard MV'], ['phase reactors', 'Reaktor fasa'],
  ['valve hall', 'Valve hall'], ['converter', 'Konverter'], ['cooling plant', 'Sistem pendingin'], ['dry coolers', 'Dry cooler'], ['control', 'Kontrol'],
  // Bays and panels
  ['future bay', 'Bay rencana'], ['future bay (space kept)', 'Bay rencana (lahan disiapkan)'], ['future diameter', 'Diameter rencana'],
  ['bus coupler', 'Kopel'], ['transfer coupler', 'Kopel transfer'], ['bus riser', 'Bus riser'], ['bus tie', 'Bus tie'], ['main bus', 'Busbar utama'],
  ['transfer bus', 'Busbar transfer'], ['main bus, transfer bus', 'Busbar utama, busbar transfer'], ['line bay', 'Bay penghantar'], ['cable bay', 'Bay kabel'],
  ['overhead line bay', 'Bay penghantar'], ['cable feeder bay', 'Bay kabel'], ['transformer bay', 'Bay trafo'], ['bus coupler bay', 'Bay kopel'],
  ['feeder bay', 'Bay penyulang'], ['incomer bay', 'Bay incoming'], ['bus riser bay', 'Bay bus riser'], ['bus tie bay', 'Bay bus tie'], ['busbar vt bay', 'Bay PT busbar'],
  ['transformer feeder bay', 'Bay trafo'], ['spare bay', 'Bay cadangan'], ['feeder panel', 'Kubikel penyulang'], ['incomer panel', 'Kubikel incoming'],
  ['bus riser panel', 'Kubikel bus riser'], ['bus tie panel', 'Kubikel bus tie'], ['busbar vt panel', 'Kubikel PT busbar'], ['spare panel', 'Kubikel cadangan'],
  // Protection and metering (the single line diagram with its layer on)
  ['line protection', 'Proteksi penghantar'], ['transformer protection', 'Proteksi trafo'], ['feeder protection', 'Proteksi penyulang'],
  ['incomer protection', 'Proteksi incoming'], ['coupler protection', 'Proteksi kopel'], ['circuit protection', 'Proteksi penghantar'], ['metering', 'Pengukuran'],
  ['check zone', 'Check zone'], ['breaker fail', 'Kegagalan PMT'], ['synchro-check', 'Synchro-check'], ['transformer mounted', 'Terpasang di trafo'],
  ['distance protection (phase and earth)', 'Proteksi jarak (fasa dan tanah)'], ['line differential', 'Diferensial penghantar'],
  ['transformer differential', 'Diferensial trafo'], ['busbar differential', 'Diferensial busbar'], ['busbar check zone', 'Check zone busbar'],
  ['breaker failure', 'Kegagalan PMT'], ['auto-reclose', 'Auto-reclose'], ['instantaneous and time overcurrent', 'Arus lebih seketika dan waktu tunda'],
  ['earth fault overcurrent', 'Arus lebih gangguan tanah'], ['directional earth fault', 'Gangguan tanah berarah'], ['restricted earth fault', 'Restricted earth fault'],
  ['standby earth fault (neutral earthing resistor)', 'Standby earth fault (resistor pentanahan netral)'], ['under and overvoltage', 'Tegangan kurang dan tegangan lebih'],
  ['voltage regulation (avr)', 'Pengaturan tegangan (AVR)'], ['buchholz relay', 'Rele Buchholz'], ['pressure relay (sudden pressure, tap changer)', 'Rele sudden pressure dan rele Jansen (tap changer)'],
  ['oil temperature', 'Suhu minyak'], ['winding temperature', 'Suhu belitan'], ['ammeter', 'Amperemeter'], ['voltmeter', 'Voltmeter'], ['wattmeter', 'Wattmeter'],
  ['varmeter', 'Varmeter'], ['revenue meter, watt-hour (0.2s core)', 'Meter transaksi, kWh (inti 0.2S)'], ['revenue meter, var-hour (0.2s core)', 'Meter transaksi, kVArh (inti 0.2S)'],
  ['revenue meter 0.2s', 'Meter transaksi 0.2S'],
  ['machine protection', 'Proteksi mesin'], ['machine differential', 'Diferensial mesin'], ['loss of excitation', 'Kehilangan eksitasi'], ['overexcitation (v/hz)', 'Eksitasi lebih (V/Hz)'],
  ['stator earth fault', 'Gangguan tanah stator'], ['bearing temperature and vibration', 'Suhu dan getaran bantalan'],
  ['protection and metering, device numbers (ansi/ieee c37.2; indicating instruments iec 60617)', 'Proteksi dan pengukuran, nomor perangkat (ANSI/IEEE C37.2; instrumen penunjuk IEC 60617)'],
  ['gas-insulated, fixed breakers, iec 62271-203', 'Berisolasi gas, PMT tetap, IEC 62271-203'],
  ['gas-insulated, fixed breakers, iec 62271-200', 'Berisolasi gas, PMT tetap, IEC 62271-200'],
  ['metal-clad, air-insulated, withdrawable breakers, iec 62271-200', 'Metal-clad, berisolasi udara, PMT withdrawable, IEC 62271-200'],
  // What the plant's status says, and the plant added for it
  ['new', 'Baru'], ['existing', 'Eksisting'], ['future', 'Rencana'], ['to be removed', 'Dibongkar'], ['removed', 'Dibongkar'],
  ['noise wall', 'Dinding peredam bising'],
  ['barrier fence', 'Pagar pengaman'], ['security fence', 'Pagar keliling'], ['gate', 'Pintu gerbang'], ['lighting pole', 'Tiang lampu penerangan'], ['cctv camera', 'Kamera CCTV'],
  ['earthing transformer (zigzag)', 'Trafo pentanahan (zigzag)'], ['earthing transformer, zigzag', 'Trafo pentanahan (zigzag)'],
  ['earthing transformer', 'Trafo pentanahan'], ['highest point cut', 'Titik tertinggi potongan'], ['site', 'Seluruh gardu induk'],
  // The deviations and their register
  ['deviations', 'Deviasi'], ['deviation register', 'Daftar deviasi'], ['register', 'Daftar'], ['finding', 'Temuan'], ['items', 'Peralatan atau bay'],
  ['found', 'Aktual'], ['required', 'Syarat'], ['basis', 'Acuan'], ['reason accepted', 'Alasan diterima'], ['by', 'Disetujui oleh'],
  ['findings of the design checks accepted for this project, each with its reason. the same numbers flag the items on the other sheets.',
    'Lembar ini memuat temuan pemeriksaan desain yang diterima pada proyek ini beserta alasannya. Nomor deviasi juga tertera pada peralatan terkait di lembar lainnya.'],
  ['each finding is as the checks read it on the date of this drawing. a finding that reads differently later has to be accepted again.',
    'Setiap temuan dicatat sesuai hasil pemeriksaan pada tanggal gambar ini. Jika hasilnya berubah, temuan harus disetujui kembali.'],
  ['substation practice', 'Praktik umum gardu induk'], ['makers\' ranges', 'Katalog pabrikan'], ['as 2067 ground clearance', 'AS 2067, jarak ke tanah'],
  // Notes said whole
  ['preliminary layout for planning, not for construction. equipment outlines are typical; replace them with the chosen manufacturer\'s data before detailed design.',
    'Tata letak awal untuk perencanaan, tidak untuk konstruksi. Bentuk peralatan bersifat tipikal dan perlu diganti dengan data pabrikan yang dipilih sebelum desain rinci.'],
  ['section marks, letters a, b and on, refer to the section sheets listed under reference drawings. the structure grid numbers the lines between bays along the busbars.',
    'Tanda potongan (huruf A, B, dan seterusnya) merujuk ke lembar potongan yang tercantum pada gambar referensi. Garis antarbay di sepanjang busbar diberi nomor menurut grid struktur.'],
  ['not to scale. one line stands for the three phases.', 'Tanpa skala. Satu garis mewakili tiga fasa.'],
  ['each bay shows its equipment in the order it stands in the bay. protection, control and metering circuits are not shown.',
    'Peralatan setiap bay digambar menurut urutan pemasangannya di bay. Rangkaian proteksi, kontrol, dan pengukuran tidak digambar.'],
  ['each bay shows its equipment in the order it stands in the bay. protection and metering are shown by device number (ieee c37.2); settings and secondary wiring are not.',
    'Peralatan setiap bay digambar menurut urutan pemasangannya di bay. Proteksi dan pengukuran ditandai dengan nomor perangkat (IEEE C37.2), tanpa setting dan wiring sekunder.'],
  ['section cut on the middle phase of the panel, looking the way the arrows on the plan point. heavy lines are cut or near the plane; thin grey lines lie beyond it. panel outline and compartments are typical of the gear named; the maker\'s drawings govern.',
    'Potongan dibuat pada fasa tengah kubikel dan dilihat ke arah tanda panah pada denah. Garis tebal menandai bagian yang terpotong atau dekat bidang potong, sedangkan garis abu-abu tipis menandai bagian di belakangnya. Bentuk kubikel dan kompartemennya hanya tipikal untuk jenis kubikel yang disebut, sedangkan yang berlaku adalah gambar pabrikan.'],
]);

for (const [en, id] of Object.values(FOUND)) ID.set(en.toLowerCase(), id);

// Names the tool gives (a bay, a busbar, a switchyard), which a reader may have kept
const ID_NAMES = [
  [/^line (\d+)$/i, 'Penghantar $1'], [/^transformer (\d+)$/i, 'Trafo $1'], [/^feeder (\d+)$/i, 'Penyulang $1'], [/^incomer (\d+)$/i, 'Incoming $1'], [/^cable (\d+)$/i, 'Kabel $1'], [/^stand-alone (\d+)$/i, 'Peralatan nonbay $1'],
  [/^statcom (\d+)$/i, 'STATCOM $1'],
  [/^bus section$/i, 'Bus section'], [/^bus section (\d+)$/i, 'Busbar seksi $1'], [/^bus coupler$/i, 'Kopel'], [/^transfer coupler$/i, 'Kopel transfer'],
  [/^busbar vt (\d+)$/i, 'PT busbar $1'], [/^station service (\d+)$/i, 'Pemakaian sendiri $1'], [/^future bay (\d+)$/i, 'Bay rencana $1'], [/^future bay$/i, 'Bay rencana'],
  [/^harmonic filter (\d+)$/i, 'Filter harmonisa $1'],
  [/^PST bay (\d+)$/i, 'Bay PST $1'],
  [/^spare bay (\d+)$/i, 'Bay cadangan $1'], [/^future diameter$/i, 'Diameter rencana'], [/^diameter (\d+)$/i, 'Diameter $1'],
  [/^diameter (\d+) \((.+)\)$/i, m => 'Diameter ' + m[1] + ' (' + m[2].split(', ').map(nameId).join(', ') + ')'],
  [/^condenser (\d+)$/i, 'Kondensor $1'],
  [/^main bus$/i, 'Busbar utama'], [/^transfer bus$/i, 'Busbar transfer'], [/^main (\d+)$/i, 'Utama $1'], [/^bus zone (\d+)$/i, 'Zona busbar $1'], [/^bus (\d+)$/i, 'Busbar $1'],
  [/^(\d[\d.]*) kV switchyard$/i, 'Switchyard $1 kV'], [/^(\d[\d.]*) kV indoor switchgear$/i, 'Kubikel $1 kV'], [/^(\d[\d.]*) kV gas-insulated switchgear$/i, 'GIS $1 kV'],
  [/^(\d[\d.]*) kV main bus$/i, 'Busbar utama $1 kV'], [/^(\d[\d.]*) kV transfer bus$/i, 'Busbar transfer $1 kV'], [/^(\d[\d.]*) kV bus section (\d+)$/i, 'Busbar $1 kV seksi $2'],
  [/^(\d[\d.]*) kV bus (\d+)$/i, 'Busbar $2, $1 kV'], [/^(\d[\d.]*) kV bus$/i, 'Busbar $1 kV'],
  [/^(\d[\d.\/]*) kV (?:zone )?substation$/i, 'Gardu induk $1 kV'], [/^(\d[\d.\/]*) kV distribution substation$/i, 'Gardu distribusi $1 kV'],
  [/^(\d[\d.\/]*) kV indoor substation$/i, 'Gardu induk GIS $1 kV'], [/^(\d[\d.\/]*) kV sectionalised substation$/i, 'Gardu induk $1 kV dengan bus section'],
  [/^renewable connection substation$/i, 'Gardu induk penyambungan pembangkit EBT'],
];
function nameOf(n) {
  for (const [re, f] of ID_NAMES) { const m = re.exec(n); if (m) return typeof f === 'function' ? f(m) : n.replace(re, f); }
  return null;
}
const nameId = n => nameOf(n) ?? n;
// "IEC 61936-1 Table 2 and IEC 61936-1 Table 1" -> "IEC 61936-1 Tabel 1 dan Tabel 2"
const tables = t => { const m = /^(.+?) Table (\d+) and \1 Table (\d+)$/.exec(t); if (m) { const [a, b] = [+m[2], +m[3]].sort((x, y) => x - y); return m[1] + ' Tabel ' + a + ' dan Tabel ' + b; } return t.replace(/ Table /g, ' Tabel ').replace(/ and /g, ' dan '); };
const SCHEME_ID = { 'single busbar': 'busbar tunggal', 'single busbar, sectionalised': 'busbar tunggal dengan bus section', 'double busbar': 'busbar ganda',
  'main and transfer busbar': 'busbar utama dan transfer', 'breaker and a half': '1½ breaker', 'double breaker': 'busbar ganda dengan dua PMT per bay',
  'ring (mesh)': 'ring busbar', 'own arrangement': 'konfigurasi khusus' };
const SCH = '(single busbar, sectionalised|single busbar|double busbar|main and transfer busbar|breaker and a half|double breaker|ring \\(mesh\\)|own arrangement)';
const sch = (x, first) => { const v = SCHEME_ID[x.toLowerCase()] || x; return first ? v[0].toUpperCase() + v.slice(1) : v; };
const word = t => ID.get(t.toLowerCase());
// A name in the middle of a sentence starts in lower case (an abbreviation such as GIS keeps its capitals)
const low = t => /^[A-Z]{2}/.test(t) ? t : t[0].toLowerCase() + t.slice(1);
const typical = t => t ? ', tipikal untuk ' + t : '';

const BASIS_ID = [[/ minimum height H\b/, ', tinggi minimum H'], [/ boundary clearance E\b/, ', jarak ke pagar E'], [/ transformer fire separation\b/, ', jarak pemisahan trafo terhadap bahaya kebakaran'],
  [/ oil containment\b/, ', penampungan minyak'], [/ rolling sphere\b/, ', metode bola bergulir'], [/ internal arc classification\b/, ', klasifikasi busur api internal'],
  [/maker's installation instructions/, 'petunjuk pemasangan dari pabrikan'], [/Australian national difference/, 'ketentuan nasional Australia'], [/, between its rows/, ', diinterpolasi'],
  [/own figures/, 'nilai yang ditetapkan sendiri'], [/, else /, ', selebihnya mengikuti '], [/ clause /g, ' klausul '], [/ Section /g, ' bagian '], [/ Table /g, ' Tabel ']];
const basis = t => BASIS_ID.reduce((s, [re, b]) => s.replace(re, b), t);

// Texts the sheets put together, whole. Each takes the match and gives the Indonesian.
// The 16 points of the compass, as Indonesian drawings shorten them (utara, timur, selatan, barat)
const ID_COMPASS = { N: 'U', NNE: 'UTL', NE: 'TL', ENE: 'TTL', E: 'T', ESE: 'TTg', SE: 'Tg', SSE: 'STg', S: 'S', SSW: 'SBD', SW: 'BD', WSW: 'BBD', W: 'B', WNW: 'BBL', NW: 'BL', NNW: 'UBL' };
const SWITCH_ID = { 'centre break': ' tipe center break', 'double break': ' tipe double break', 'vertical break': ' tipe vertical break', pantograph: ' tipe pantograf', 'knee type': ' tipe knee',
  'i-type': ', tipe I', 't-type': ', tipe T', 'four breaks': ', empat ruang pemutus per fasa', vacuum: ', vakum', 'normally open': ', normal terbuka', 'normally closed': ', normal tertutup',
  'earthing switch': ' dengan pemisah tanah', 'bus earth closed': ', pemisah tanah sisi busbar tertutup', 'line earth closed': ', pemisah tanah sisi penghantar tertutup',
  'bus and line earth closed': ', pemisah tanah sisi busbar dan sisi penghantar tertutup' };
// (the earth grid's sentence, in the notes that name it)
const GRID_ID = m => 'Grid pentanahan (' + m[1] + ') digambar dengan garis strip-titik: tembaga telanjang sedalam ' + m[2] + ' m dengan mesh ' + m[3] + ' m, cincin perata potensial ' + m[4] + ' m di luar pagar dengan batang pentanahan, dan konduktor penghubung dari grid ke setiap struktur, kiosk, dan tiang pagar. ';
const ID_PATTERNS = [
  // A line's route on the plan: its name, where it comes from and its true bearing (sheet.js)
  [/^(.+), (N|NNE|NE|ENE|E|ESE|SE|SSE|S|SSW|SW|WSW|W|WNW|NW|NNW) (\d{3})°$/, m => { const n = nameId(m[1]); return (m[1] === m[1].toUpperCase() ? n.toUpperCase() : n) + ', ' + ID_COMPASS[m[2]] + ' ' + m[3] + '°'; }],
  [/^section ([A-Z]–[A-Z])$/i, m => 'Potongan ' + m[1]],
  [/^section ([A-Z]–[A-Z]), (=\S+) (.+?)( panel)?$/i, m => 'Potongan ' + m[1] + ', ' + (m[4] ? 'kubikel ' : '') + m[2] + ' ' + nameId(m[3])],
  [/^(=\S+) (.+?)(?:, typical of (.+))?\. Bay width (\S+) m, phase spacing (\S+) m$/i, m => m[1] + ' ' + nameId(m[2]) + typical(m[3]) + '. Lebar bay ' + m[4] + ' m, jarak antarfasa ' + m[5] + ' m'],
  [/^(=\S+) (.+?)(?:, typical of (.+))?\. Panel (\S+) m wide, (\S+) m deep$/i, m => m[1] + ' ' + nameId(m[2]) + typical(m[3]) + '. Kubikel selebar ' + m[4] + ' m, sedalam ' + m[5] + ' m'],
  [/^side elevation, (.+)$/i, m => 'Tampak samping, ' + low(nameId(m[1]))],
  [/^(.+), front view of the switchboard from the operating aisle$/i, m => nameId(m[1]) + ', tampak depan dari lorong operasi'],
  [/^scale at (.+)$/i, m => 'Skala pada ' + m[1]], [/^scale (.+)$/i, m => 'Skala ' + m[1]],
  [/^file (.+)$/i, m => 'Berkas ' + m[1]], [/^(\d+) of (\d+)$/i, m => m[1] + ' dari ' + m[2]], [/^\+ (\d+) more$/i, m => '+ ' + m[1] + ' lainnya'], [/^\+ (\d+) more, see the schedule$/i, m => '+ ' + m[1] + ' lainnya, lihat daftar peralatan'],
  [/^(?:\+ (\d+) more\. )?register: (.+)$/i, m => (m[1] ? '+ ' + m[1] + ' lainnya. ' : '') + 'Daftar lengkap: ' + m[2]],
  [/^([≥≤=\w ]*\d[\d.]* \S+) to (\d[\d.]* \S+)$/, m => m[1] + ' sampai ' + m[2]],
  [/^(single|double)-tuned, (h = .+)$/i, m => m[1] + ' tuned, ' + m[2]], [/^high-pass, (h = .+)$/i, m => 'High pass, ' + m[1]], [/^C-type, (h = .+)$/i, m => 'Tipe C, ' + m[1]],
  // (a phase-shifting transformer on the single line diagram: its angle and its tap changer's steps)
  [/^±(\S+)°, (symmetrical|quadrature)$/i, m => '±' + m[1] + '°, ' + (/^s/i.test(m[2]) ? 'simetris' : 'kuadratur')], [/^±(\d+) steps$/i, m => '±' + m[1] + ' tap'],
  [/^extension (.+)$/i, m => 'Perluasan ' + m[1]], [/^to (.+)$/i, m => 'Ke ' + m[1]],
  [/^match line (\S+), see above$/i, m => 'Garis sambung ' + m[1] + ', lihat di atas'], [/^match line (\S+), see below$/i, m => 'Garis sambung ' + m[1] + ', lihat di bawah'],
  [/^shielded to the height marked, sphere R (\S+) m$/i, m => 'Terlindung sampai tinggi yang ditandai, bola R ' + m[1] + ' m'],
  [/^shielded to (\S+) m$/i, m => 'Terlindung sampai ' + m[1] + ' m'], [/^lowest reach of the sphere, R (\S+) m$/i, m => 'Jangkauan terendah bola, R ' + m[1] + ' m'],
  [/^H = (\S+) m, minimum height of live parts \((.+)\)$/i, m => 'H = ' + m[1] + ' m, tinggi minimum bagian bertegangan (' + m[2] + ')'],
  [/^H = (\S+) m, (.+)$/i, m => { const n = nameOf(m[2]); return n != null ? 'H = ' + m[1] + ' m, ' + n : null; }],
  [/^(.+), leg (\d+)$/i, m => { const n = nameOf(m[1]); return n != null ? n + ', ruas ' + m[2] : null; }],
  [/^earth grid, (\S+) m deep$/i, m => 'Grid pentanahan, kedalaman ' + m[1] + ' m'],
  [/^earth grid (\S+) m below FGL\. (\S+) mm crushed rock$/i, m => 'Grid pentanahan ' + m[1] + ' m di bawah FGL. Batu pecah ' + m[2] + ' mm'],
  [/^(\S+) mm crushed rock$/i, m => 'Batu pecah ' + m[1] + ' mm'], [/^trench (\S+), chequer plate$/i, m => 'Trench ' + m[1] + ', pelat bordes'],
  [/^(\+\S+) earthwire peak$/i, m => m[1] + ' Puncak kawat tanah'],
  [/^levels in metres to FGL (.+)\. copyright reserved\.$/i, m => 'Elevasi dalam meter terhadap FGL ' + m[1] + '. Hak cipta dilindungi.'],
  [/^levels in feet to FGL (.+)\. copyright reserved\.$/i, m => 'Elevasi dalam kaki terhadap FGL ' + m[1] + '. Hak cipta dilindungi.'],
  [/^all dimensions in (metres|millimetres|feet and inches) and levels in (metres|feet) above finished ground level \((.+)\), unless noted\.$/i,
    m => 'Semua ukuran dalam ' + { metres: 'meter', millimetres: 'milimeter', 'feet and inches': 'kaki dan inci' }[m[1].toLowerCase()] + ' dan elevasi dalam ' + (m[2].toLowerCase() === 'feet' ? 'kaki' : 'meter') + ' di atas muka tanah jadi (' + m[3] + '), kecuali bila dinyatakan lain.'],
  [/^busbars: (.+)\.$/i, m => 'Busbar: ' + m[1].split('; ').map(p => { const i = p.indexOf(', '); return low(i < 0 ? nameId(p) : nameId(p.slice(0, i)) + ', ' + sch(p.slice(i + 2))); }).join('; ') + '.'],
  [new RegExp('^(.+): ' + SCH + ', (Um .+)$', 'i'), m => nameId(m[1]) + ': ' + sch(m[2]) + ', ' + m[3]],
  [new RegExp('^' + SCH + ', (Um .+)$', 'i'), m => sch(m[1], true) + ', ' + m[2]],
  [/^clearances in the table to (.+): N phase to earth and phase to phase, H the least height of live parts over access ways, E from live parts to the fence\.$/i,
    m => 'Jarak bebas pada tabel mengikuti ' + tables(m[1]) + '. N adalah jarak fasa ke tanah dan fasa ke fasa, H adalah tinggi terendah bagian bertegangan di atas jalur akses, dan E adalah jarak dari bagian bertegangan ke pagar.'],
  [/^tags in the (IEC \S+) form with the older (DIN \S+) letter codes: (=\S+) is a bay, then (-\S+) the circuit breaker, (-\S+) a busbar disconnector, (-\S+) an instrument transformer, (-\S+) an arrester\.(?: (.+))?$/i,
    m => 'Tag disusun menurut ' + m[1] + ' dan memakai kode huruf dari standar lama ' + m[2] + ': ' + m[3] + ' menandai bay, ' + m[4] + ' pemutus tenaga, ' + m[5] + ' pemisah busbar, ' + m[6] + ' trafo instrumen, dan ' + m[7] + ' arrester.' +
      (!m[8] ? '' : /stands on the bay title/i.test(m[8]) ? ' Tag bay tertulis pada judul bay.' : ' Tag bay tertulis di ujung bay, dan nama setiap bay tercantum pada gambar referensi. Pada denah hanya tertera tag, sedangkan jenis dan rating setiap tag ada di tabel peralatan.')],
  [/^(?:earth grid \((IEEE \S+)\), chain-dotted: bare copper (\S+) m deep at (\S+) m mesh, a grading ring (\S+) m outside the fence with rods, a riser to every structure, kiosk and fence post\. )?lightning shielding \((IEEE \S+)\) by masts and earthwires, checked by rolling sphere\. both are concept estimates; verify them with measured soil resistivity and a shielding study before detailed design\.$/i,
    m => (m[1] ? GRID_ID(m) : '') +
      'Proteksi petir (' + m[5] + ') memakai tiang penangkal petir dan kawat tanah, diperiksa dengan metode bola bergulir. ' + (m[1] ? 'Keduanya' : 'Perhitungan ini') + ' masih berupa perkiraan tahap konsep, jadi perlu diverifikasi dengan pengukuran resistivitas tanah dan studi proteksi petir sebelum desain rinci.'],
  [/^(?:earth grid \((IEEE \S+)\), chain-dotted: bare copper (\S+) m deep at (\S+) m mesh, a grading ring (\S+) m outside the fence with rods, a riser to every structure, kiosk and fence post\. )?no lightning masts or shield wires are placed: the lightning shielding \((IEEE \S+)\) is still to be designed\.(?: the grid is a concept estimate; verify it with measured soil resistivity before detailed design\.)?$/i,
    m => (m[1] ? GRID_ID(m) : '') + 'Belum ada tiang penangkal petir maupun kawat tanah dalam desain ini, sehingga proteksi petir (' + m[5] + ') masih perlu dirancang.' +
      (m[1] ? ' Sementara itu, rancangan grid pentanahan masih berupa perkiraan awal pada tahap konseptual dan perlu diverifikasi dengan pengukuran resistivitas tanah sebelum desain rinci.' : '')],
  [/^section cut on the line marked (.+?) on the plan, looking the way the arrows on the plan point\. heavy lines are cut or near the plane; thin grey lines lie beyond it\.(?: busbars cut by the plane are drawn as circles, phases (.+)\.)?$/i,
    m => 'Potongan dibuat menurut garis ' + m[1].split('–')[0] + ' pada denah dan dilihat ke arah tanda panah. Garis tebal menandai bagian yang terpotong atau dekat bidang potong, sedangkan garis abu-abu tipis menandai bagian di belakangnya.' + (m[2] ? ' Busbar yang terpotong digambar sebagai lingkaran yang diberi tanda fasa ' + m[2].replace(/, ([^,]+)$/, ', dan $1') + '.' : '')],
  [/^section cut on the bay centre line, looking the way the arrows on the plan point\. heavy lines are cut or near the plane; thin grey lines lie beyond it\. busbars cut by the plane are drawn as circles, phases (.+)\.$/i,
    m => 'Potongan dibuat menurut garis sumbu bay dan dilihat ke arah tanda panah pada denah. Garis tebal menandai bagian yang terpotong atau dekat bidang potong, sedangkan garis abu-abu tipis menandai bagian di belakangnya. Busbar yang terpotong digambar sebagai lingkaran yang diberi tanda fasa ' + m[1].replace(/, ([^,]+)$/, ', dan $1') + '.'],
  [/^foundations are typical, (\S+) m deep, shown dashed\. (.+)$/i, m => 'Pondasi bersifat tipikal, sedalam ' + m[1] + ' m, digambar putus-putus. ' +
    (/not shown/i.test(m[2]) ? 'Grid pentanahan tidak digambar.' : m[2].replace(/^the earth grid \((IEEE \S+)\) is shown chain-dotted (\S+) m below FGL, under (\S+) mm of crushed rock\.$/i, 'Grid pentanahan ($1) digambar dengan garis strip-titik pada kedalaman $2 m dari FGL, di bawah lapisan batu pecah setebal $3 mm.'))],
  [/^symbols to (.+?)\. designations as on the plan\.$/i, m => 'Simbol mengikuti ' + m[1] + '. Tag sama dengan tag pada denah.'],
  // A breaker or a switch with its make, its normal position and its earthing switches, as the bay's list writes them
  [/^((?:circuit breaker|disconnector|earthing switch)(?: \([a-z ]+\))?)((?:, (?:centre break|double break|vertical break|pantograph|knee type|I-type|T-type|four breaks|vacuum|normally open|normally closed|earthing switch|(?:bus|line|bus and line) earth closed))+)$/i,
    m => m[2].slice(2).split(', ').reduce((t, p) => t + SWITCH_ID[p.toLowerCase()], /^disconnector$/i.test(m[1]) ? 'Pemisah' : /^earthing/i.test(m[1]) ? 'Pemisah tanah' : /^circuit breaker$/i.test(m[1]) ? 'Pemutus tenaga' : word(m[1]))],
  // A synchronous condenser's lines on the diagram
  [/^(\d) poles$/i, m => m[1] + ' kutub'], [/^flywheel (\d+) MWs$/i, m => 'roda gila ' + m[1] + ' MWs'],
  // A hybrid module and the tags of what it holds, as the bay's list writes it
  [/^hybrid switchgear module \((.+?)\)(, normally open|, normally closed)?$/i, m => 'Modul switchgear hybrid (' + m[1] + ')' + (m[2] ? SWITCH_ID[m[2].slice(2).toLowerCase()] : '')],
  // An item and what the project does with it
  [/^(.+), (existing|new|future|to be removed)$/i, m => { const n = idWhole(m[1]); return n != null ? n + ', ' + low(word(m[2])) : null; }],
  // Where a figure comes from: a clause or a table of a standard, or the designer's own
  [/^(?:IEC|IEEE|AS|SPLN|RUS|own figures)\b.*$/, m => basis(m[0])],
  // An item and its voltage, a device and its tag, two switchyards in one title
  [/^(.+) (\d[\d.]*) kV$/i, m => word(m[1]) ? word(m[1]) + ' ' + m[2] + ' kV' : null],
  [/^([A-Z]\d+(?: N\.[OC]\.)?)  (.+)$/, m => word(m[2]) ? m[1] + '  ' + word(m[2]) : null],
  [/^(.+) and (.+)$/i, m => { const a = nameOf(m[1]), b = nameOf(m[2]); return a != null && b != null ? a + ' dan ' + (/\d$/.test(b) ? b : low(b)) : null; }],
  [/^(=\S+) (.+)$/, m => { const n = nameOf(m[2]); return n != null ? m[1] + ' ' + n : null; }],
  [/^(.+), (.+)$/i, m => { const a = nameOf(m[1]), b = nameOf(m[2]); return a != null && b != null ? a + ', ' + b : null; }],
];
// Words left inside a figure (a rating, a tap changer)
const ID_INLINE = [[/\bClass\b/g, 'Kelas'], [/(\d) positions\b/g, '$1 posisi'], [/\+\/-(\d[\d.]*) ?%/g, '±$1%']];

export function words(s, lang) {
  if (!s || lang === 'en-AU' || !lang) return s;
  if (lang === 'en-GB') return terms(s, GB_RE);
  if (lang === 'en-US') return terms(s, US_RE);
  if (lang === 'id') return idWords(s);
  return s;
}

function idWords(s) {
  const t = s.trim();
  const out = idWhole(t);
  return out == null ? s : s.replace(t, out);
}
function idWhole(t) {
  const w = word(t);
  if (w != null) return w;
  const n = nameOf(t);
  if (n != null) return n;
  for (const [re, f] of ID_PATTERNS) { const m = re.exec(t); if (m) { const r = f(m); if (r != null) return r; } }
  let r = t;
  for (const [re, b] of ID_INLINE) r = r.replace(re, b);
  return r !== t ? r : null;
}
// (for the audit of the drawings' words: is a text given in Indonesian?)
export const idKnown = t => idWhole(String(t).trim()) != null;
