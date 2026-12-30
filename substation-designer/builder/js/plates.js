/* What every sign, label and rating plate in the 3D model says, and its picture. A part puts a
   placard where it hangs (parts/detail.js) and says what kind it is (its pic); the 3D view asks
   picSpec for what that placard says in this design, and drawPic draws it on a canvas of its own
   proportions, so a sign or a plate is never stretched over its face.

   - Rating plates (pic 'np') are each piece's maker's plate, written from the piece itself: a
     transformer's MVA, voltages, currents, vector group, impedance, taps and masses, a breaker's
     Ur, Ir, Isc and operating sequence, a CT's ratio and cores, as the drawings and the equipment
     schedule rate it (sld.js figOf, the yard's figures). Every one carries the maker, Adjiebrotot
     Power Industry Pty Ltd (PT Adjiebrotot Listrikindo Industri on a design drawn in Bahasa
     Indonesia), its circled A with a lightning bolt, and www.adjiebrotots.com. Each piece has a
     serial number of its own, made from the design's title and the piece, so it reads the same
     on every visit (its three phases share it, and so one texture); the year is the design's date.
   - Signs follow the drawing standard (AS 1319 danger signs on an AS 1100 sheet, ANSI Z535 on an
     ASME one, ISO 7010 with its yellow triangle otherwise) and the drawing language.
   - Labels carry the design's own names: a bay's name, a switch's tag (=A01-Q0) and what it is
     (PMT, PMS REL-1 on a sheet to SNI), the site's name and voltages on the board at the gate.
   - Number plates (tag) carry a piece's designation alone, in characters read from the road, and
     phase plates (phase) its three phases, in the letters and colours of the drawing's phase
     naming. Where each hangs is parts/number-plates.js.

   Nothing here touches the page until drawPic is called with a canvas, so the parts and the audits
   that run without a browser never load a font or a canvas. */

import { isCoil, coilMass } from './parts/earthing-resistor.js';
import { styleOf, phaseName } from './drawstyle.js';
import { words } from './drawwords.js';
import { designations, eqTag } from './names.js';
import { figOf, coresOf, SA_UR } from './sld.js';
import { umFor, levelsFor } from './classes.js';
import { DEFS } from './library.js';
import { feedsItem } from './model.js';
import { isTx, mvaOf } from './windings.js';
import { SIGNS } from './parts/signs.js';
import { nerMass } from './parts/earthing-resistor.js';
import { cvtMass } from './parts/capacitor-voltage-transformer.js';
import { auxMass, dryOf } from './parts/small-tank.js';
import { zigMass } from './parts/earthing-transformer.js';
import { kioskMass } from './parts/marshalling-kiosk.js';
import { dgMass } from './parts/diesel-generator.js';
import { machineKv, syRpm } from './parts/synchronous-condenser.js';
import { filterOf, filterDims, orderOf } from './parts/harmonic-filter.js';
import { classOf } from './parts/common.js';
import { hybMass } from './parts/hybrid-module.js';

export const BRAND = { en: 'Adjiebrotot Power Industry Pty Ltd', id: 'PT Adjiebrotot Listrikindo Industri', url: 'www.adjiebrotots.com' };
const FAMILY = { iso: 'iso', bs: 'iso', sni: 'iso', as: 'as', asme: 'ansi' };

/* ---- The design the placards are read from ------------------------------------------------- */
/* app: the builder (its design d and laid out scene S), or what components/cad.js hands the 3D view
   for one piece on its own (S.own.piece: { type, P, c }) */
export function plateCtx(app) {
  const d = (app && app.d) || {}, S = (app && app.S) || {}, st = styleOf(d);
  let names = null;
  try { if (Array.isArray(d.yards)) names = designations(d); } catch (e) { names = null; }
  const m = d.meta || {}, yr = /^\d{4}/.test(m.date || '') ? +m.date.slice(0, 4) : new Date().getFullYear();
  return { d, S, st, lang: st.lang, id: st.lang === 'id', fam: FAMILY[st.std] || 'iso', names, year: yr,
    seed: (m.title || '') + '|' + (m.project || ''), hz: st.std === 'asme' || st.lang === 'en-US' ? 60 : 50 };
}
const ownerOf = (X, o) => (X.S.els && X.S.els[o]) || (X.S.items && X.S.items[o]) || (X.S.own && X.S.own[o]) || null;
const typeOf = R => !R ? null : R.el ? R.el.type : R.item ? R.item.type : R.type;

// A short stable hash of a string
export function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/* ---- Words ---------------------------------------------------------------------------------- */
// English as the sheets write it (Australian), then in the drawing's own English
const en = (X, s) => X.lang === 'en-GB' || X.lang === 'en-US' ? words(s, X.lang) : s;
const up = s => String(s).toUpperCase();

const SIGN_TXT = {
  hv:        { en: ['DANGER', 'HIGH VOLTAGE'], id: ['BAHAYA', 'TEGANGAN TINGGI'] },
  keepout:   { en: ['DANGER', 'HIGH VOLTAGE', 'KEEP OUT', 'Authorised persons only'], id: ['BAHAYA', 'TEGANGAN TINGGI', 'DILARANG MASUK', 'Bagi yang tidak berkepentingan'] },
  climb:     { en: ['DANGER', 'DO NOT CLIMB', 'High voltage above'], id: ['BAHAYA', 'DILARANG MEMANJAT', 'Tegangan tinggi dapat menyebabkan kematian'] },
  cap:       { en: ['DANGER', 'CAPACITORS', 'Stored charge. Wait 10 minutes after isolation before earthing.'], id: ['BAHAYA', 'KAPASITOR', 'Masih ada muatan sisa. Setelah bebas tegangan, tunggu 10 menit sebelum ditanahkan.'] },
  autostart: { en: ['WARNING', 'STARTS AUTOMATICALLY', 'Isolate and lock off before work'], id: ['PERINGATAN', 'GENSET DAPAT HIDUP OTOMATIS', 'Matikan dan pasang LOTO sebelum bekerja'] },
};
const ROOMS = {
  bat:   { en: ['BATTERY ROOM', 'No smoking. No naked flames.'], id: ['RUANG BATERAI', 'Dilarang merokok dan menyalakan api.'], pict: 'nosmoke' },
  lv:    { en: ['LV AC AND DC ROOM'], id: ['RUANG PANEL AC DAN DC'] },
  relay: { en: ['CONTROL AND RELAY ROOM'], id: ['RUANG KONTROL DAN RELE'] },
  swgr:  { en: ['SWITCHROOM', 'Danger: high voltage'], id: ['RUANG KUBIKEL', 'Bahaya tegangan tinggi'], pict: 'hv' },
  valve: { en: ['VALVE HALL', 'Danger: high voltage'], id: ['VALVE HALL', 'Bahaya tegangan tinggi'], pict: 'hv' },
  cool:  { en: ['COOLING PLANT ROOM'], id: ['RUANG SISTEM PENDINGIN'] },
};

// The rows of a rating plate: [English, Bahasa Indonesia]
const LBL = {
  type: ['Type', 'Tipe'], serial: ['Serial No.', 'No. seri'], year: ['Year of manufacture', 'Tahun pembuatan'], std: ['Standard', 'Standar'],
  power: ['Rated power', 'Daya pengenal'], volt: ['Rated voltage', 'Tegangan pengenal'], curr: ['Rated current', 'Arus pengenal'],
  freq: ['Rated frequency', 'Frekuensi pengenal'], phases: ['Phases', 'Jumlah fasa'], vector: ['Vector group', 'Kelompok vektor'],
  cooling: ['Cooling', 'Pendinginan'], imp: ['Short-circuit impedance', 'Impedansi hubung singkat'], taps: ['Tapping range', 'Rentang tap'],
  tapch: ['Tap changer', 'Tap changer'], insHV: ['Insulation level, HV', 'Tingkat isolasi, sisi primer'], insLV: ['Insulation level, LV', 'Tingkat isolasi, sisi sekunder'],
  insMV: ['Insulation level, MV', 'Tingkat isolasi, sisi sekunder'], insLV3: ['Insulation level, LV', 'Tingkat isolasi, sisi tersier'],
  insTV: ['Insulation level, tertiary', 'Tingkat isolasi, sisi tersier'], ins: ['Insulation level Um/AC/LI', 'Tingkat isolasi Um/AC/LI'],
  rise: ['Temperature rise, oil/winding', 'Kenaikan suhu minyak/belitan'], oil: ['Insulating liquid', 'Minyak isolasi'], oilV: ['Oil volume', 'Volume minyak'],
  mCore: ['Mass of core and coils', 'Berat inti dan belitan'], mOil: ['Mass of oil', 'Berat minyak'], mTot: ['Total mass', 'Berat total'],
  mShip: ['Transport mass', 'Berat pengangkutan'], mass: ['Mass', 'Berat'],
  Isc: ['Breaking current, short-circuit', 'Arus pemutusan hubung singkat'], Ik: ['Short-time withstand current', 'Arus ketahanan waktu singkat'],
  Ip: ['Peak withstand current', 'Arus ketahanan puncak'], Ud: ['Power frequency withstand', 'Tegangan ketahanan frekuensi daya'],
  Up: ['Lightning impulse withstand', 'Tegangan ketahanan impuls petir'], seq: ['Operating sequence', 'Urutan operasi'],
  sf6: ['SF6 filling pressure, 20 °C', 'Tekanan pengisian SF6, 20 °C'], sf6m: ['Mass of SF6', 'Berat SF6'], quench: ['Interrupting medium', 'Media pemadam busur api'],
  mech: ['Operating mechanism', 'Mekanisme penggerak'], ctrl: ['Control and motor supply', 'Catu daya kontrol dan motor'], temp: ['Ambient temperature', 'Suhu lingkungan'],
  ratio: ['Ratio', 'Rasio'], Ith: ['Short-time thermal current', 'Arus termal waktu singkat'], Idyn: ['Dynamic current', 'Arus dinamis'],
  ext: ['Extended primary current', 'Arus kontinu maksimum'], vf: ['Voltage factor', 'Faktor tegangan'], cap: ['Capacitance', 'Kapasitansi'],
  Ur: ['Rated voltage Ur', 'Tegangan pengenal Ur'], Uc: ['Continuous operating voltage Uc', 'Tegangan operasi kontinu Uc'],
  In: ['Nominal discharge current', 'Arus pelepasan nominal'], cls: ['Arrester class', 'Kelas arrester'], Ihc: ['High current impulse', 'Arus impuls tinggi'],
  Is: ['Short-circuit rating Is', 'Arus hubung singkat Is'], housing: ['Housing', 'Bahan isolator'], L: ['Rated inductance', 'Induktansi pengenal'],
  band: ['Blocking band', 'Rentang frekuensi yang diblokir'], R: ['Resistance at 20 °C', 'Tahanan pada 20 °C'], time: ['Rated time', 'Durasi pengenal'],
  Uph: ['Rated voltage, phase to earth', 'Tegangan pengenal, fasa ke tanah'], Usys: ['System voltage', 'Tegangan sistem'], In0: ['Rated neutral current', 'Arus netral pengenal'],
  icls: ['Induced current class', 'Kelas arus induksi'],
  gasI: ['Insulating gas', 'Gas isolasi'], creepD: ['Creepage distance', 'Jarak rambat'],
  element: ['Resistor elements', 'Elemen resistor'], IP: ['Degree of protection', 'Tingkat proteksi'], Z0: ['Zero-sequence impedance', 'Impedansi urutan nol'],
  aux: ['Station service winding', 'Belitan pemakaian sendiri'], conn: ['Connection', 'Hubungan belitan'], reg: ['Regulation', 'Jenis pengaturan'],
  out: ['Rated output', 'Daya pengenal'], dis: ['Discharge device', 'Pelepasan muatan'], diel: ['Dielectric', 'Dielektrik'],
  fuse: ['Unit protection', 'Proteksi unit'], tcat: ['Temperature category', 'Kategori suhu'], prp: ['Prime power, PRP', 'Daya prime, PRP'],
  esp: ['Standby power, ESP', 'Daya standby, ESP'], pf: ['Power factor', 'Faktor daya'], speed: ['Speed', 'Putaran'], fuel: ['Fuel tank', 'Tangki bahan bakar'],
  fly: ['Flywheel energy', 'Energi roda gila'],
  ftype: ['Filter type', 'Jenis filter'], order: ['Tuned order', 'Orde tuning'], Q: ['Quality factor', 'Faktor kualitas'], ohm: ['Resistance', 'Tahanan'],
  ang: ['Phase shift at no load', 'Pergeseran fasa tanpa beban'], pkind: ['Design', 'Jenis'], insSL: ['Insulation level, S and L', 'Tingkat isolasi, sisi S dan L'],
  supply: ['Rated voltage', 'Tegangan pengenal'], encl: ['Enclosure', 'Bahan panel'], core: ['Core', 'Inti'], wdg: ['Winding', 'Belitan'],
  uconv: ['Converter bus voltage', 'Tegangan busbar konverter'], cells: ['Cells per branch', 'Jumlah sel per cabang'],
};
const TITLE = {
  tx: ['POWER TRANSFORMER', 'TRANSFORMATOR TENAGA'], tx3: ['THREE-WINDING TRANSFORMER', 'TRANSFORMATOR TENAGA TIGA BELITAN'], reactor: ['SHUNT REACTOR', 'REAKTOR SHUNT'], aux: ['AUXILIARY TRANSFORMER', 'TRAFO PEMAKAIAN SENDIRI'],
  zig: ['EARTHING TRANSFORMER', 'TRAFO PENTANAHAN'], ner: ['NEUTRAL EARTHING RESISTOR', 'NEUTRAL GROUNDING RESISTOR (NGR)'],
  hfilter: ['HARMONIC FILTER BANK', 'FILTER HARMONISA'], fcoil: ['AIR CORE REACTOR', 'REAKTOR INTI UDARA'], fres: ['FILTER RESISTOR', 'RESISTOR FILTER'],
  pst: ['PHASE-SHIFTING TRANSFORMER', 'TRANSFORMATOR PENGGESER FASA (PST)'],
  capbank: ['CAPACITOR UNIT', 'UNIT KAPASITOR'], ct: ['CURRENT TRANSFORMER', 'TRANSFORMATOR ARUS (CT)'], vt: ['VOLTAGE TRANSFORMER', 'TRANSFORMATOR TEGANGAN (PT)'],
  cvt: ['CAPACITOR VOLTAGE TRANSFORMER', 'CAPACITOR VOLTAGE TRANSFORMER (CVT)'], sa: ['SURGE ARRESTER', 'LIGHTNING ARRESTER (LA)'], lt: ['LINE TRAP', 'WAVE TRAP'],
  cb: ['CIRCUIT BREAKER', 'PEMUTUS TENAGA (PMT)'], cbdt: ['CIRCUIT BREAKER, DEAD TANK', 'PEMUTUS TENAGA (PMT), DEAD TANK'],
  hyb: ['HYBRID SWITCHGEAR MODULE', 'MODUL SWITCHGEAR HYBRID'],
  ds: ['DISCONNECTOR', 'PEMISAH (PMS)'], es: ['EARTHING SWITCH', 'PEMISAH TANAH (PMS TANAH)'], kiosk: ['MARSHALLING KIOSK', 'MARSHALLING KIOSK'],
  syncon: ['SYNCHRONOUS CONDENSER', 'KONDENSOR SINKRON'],
  dg: ['DIESEL GENERATING SET', 'GENSET DIESEL'], cse: ['CABLE SEALING END', 'TERMINASI KABEL'],
  gab: ['GAS-TO-AIR BUSHINGS', 'BUSHING GAS-UDARA'],
  statcom: ['STATCOM', 'STATCOM'],
};
const STD = { tx: 'IEC 60076-1', tx3: 'IEC 60076-1', reactor: 'IEC 60076-6', aux: 'IEC 60076-1', zig: 'IEC 60076-6', ner: 'IEEE C57.32', capbank: 'IEC 60871-1',
  ct: 'IEC 61869-2', vt: 'IEC 61869-3', cvt: 'IEC 61869-5', sa: 'IEC 60099-4', lt: 'IEC 60353', cb: 'IEC 62271-100', cbdt: 'IEC 62271-100',
  pst: 'IEC/IEEE 60076-57-1202',
  hyb: 'IEC 62271-205', ds: 'IEC 62271-102', es: 'IEC 62271-102', kiosk: 'IEC 61439-1', dg: 'ISO 8528-1', cse: 'IEC 60840',
  hfilter: 'IEC 61642', fcoil: 'IEC 60076-6',
  gab: 'IEC 60137', syncon: 'IEC 60034-1' };
// The same plates for a US sheet (ASME Y14): the IEEE, ANSI and UL standards the makers rate to there
const STD_US = { tx: 'IEEE C57.12.00', tx3: 'IEEE C57.12.00', reactor: 'IEEE C57.21', aux: 'IEEE C57.12.00', zig: 'IEEE C57.32', ner: 'IEEE C57.32', capbank: 'IEEE 18',
  ct: 'IEEE C57.13', vt: 'IEEE C57.13', cvt: 'IEEE C93.1', sa: 'IEEE C62.11', lt: 'IEEE C93.3', cb: 'IEEE C37.04', cbdt: 'IEEE C37.04',
  pst: 'IEC/IEEE 60076-57-1202',
  ds: 'IEEE C37.30.1', es: 'IEEE C37.30.1', kiosk: 'UL 508A', dg: 'ISO 8528-1', cse: 'IEEE 48',
  hfilter: 'IEEE 1531', fcoil: 'IEEE C57.16',
  gab: 'IEEE C37.017', syncon: 'IEEE C50.12' };
const stdOf = (X, t) => (X.st && X.st.std === 'asme' && STD_US[t]) || STD[t] || '';
const CODE = { tx: 'ATT', tx3: 'ATW', reactor: 'ATR', aux: 'ATD', zig: 'ATZ', ner: 'ANR', capbank: 'ACU', ct: 'AIC', vt: 'AIV', cvt: 'ACV', sa: 'ASA', lt: 'ALT',
  pst: 'APS',
  cb: 'ALB', cbdt: 'ADB', hyb: 'AHM', ds: 'ADS', es: 'AES', kiosk: 'AMK', dg: 'AGS', cse: 'ACS',
  hfilter: 'AHF', fcoil: 'ARC', fres: 'ARF',
  gab: 'AGB', syncon: 'ASC' };
STD.statcom = 'IEC 62927'; STD_US.statcom = 'IEEE 1052'; CODE.statcom = 'ASV';
// The piece of a harmonic filter a plate is on (its prim's part); the cans' plates carry none
const PIECE = { bank: 'hfilter', coil: 'fcoil', coil2: 'fcoil', res: 'fres' };
// Values worded on the plate
const VAL = {
  psym: ['Symmetrical, two cores', 'Simetris, dua inti'], pquad: ['Quadrature booster, two cores', 'Quadrature booster, dua inti'], phex: ['Symmetrical, single core', 'Simetris, satu inti'],
  mineral: ['Mineral oil, IEC 60296', 'Minyak mineral, IEC 60296'], oltc: ['On-load, motor drive', 'OLTC, penggerak motor'],
  detc: ['Off-circuit, hand wheel', 'DETC, manual'], spring: ['Spring, motor charged', 'Pegas, charging dengan motor'], motor: ['Motor and manual', 'Motor dan manual'],
  manual: ['Manual', 'Manual'], sf6: ['SF6 gas', 'Gas SF6'], vac: ['Vacuum', 'Vakum'], poly: ['Silicone rubber', 'Karet silikon'], porc: ['Porcelain', 'Porselen'],
  steelEl: ['Stainless steel grids', 'Grid baja tahan karat'], film: ['All-film, PCB free', 'Film, bebas PCB'], dis: ['To 75 V in 10 min', 'Turun ke 75 V dalam 10 menit'],
  int: ['Internal fuses', 'Fuse internal'], ext: ['External fuse', 'Fuse eksternal'], fuseless: ['Fuseless', 'Tanpa fuse'],
  solid: ['Star, neutral solidly earthed', 'Bintang, netral ditanahkan langsung'], ngr: ['Star, neutral through a reactor', 'Bintang, netral ditanahkan melalui reaktor'],
  fixed: ['Fixed', 'Tetap'], vsr: ['Variable, on-load', 'Dapat diatur saat berbeban'], cont: ['cont.', 'kontinu'], ss: ['Stainless steel', 'Baja tahan karat'],
  single: ['Single-tuned', 'Single tuned'], double: ['Double-tuned', 'Double tuned'], hp: ['High-pass', 'High pass'], c: ['C-type', 'Tipe C'],
  gs: ['Galvanised steel', 'Baja galvanis'], ps: ['Painted steel', 'Baja dicat'], al: ['Aluminium, powder coated', 'Aluminium powder coating'],
  c4: ['Fluoronitrile mixture', 'Campuran fluoronitril'], air: ['Dry air', 'Udara kering'],
  mmc: ['Delta, modular multilevel', 'Delta, modular multilevel'], diw: ['Deionised water, to outdoor air', 'Air deionisasi, panas dibuang ke udara luar'],
};
const L = (X, k) => X.id ? LBL[k][1] : en(X, LBL[k][0]);
const dp = X => X.st.dec === ',' ? ',' : '.';
const V = (X, k) => X.id ? VAL[k][1] : en(X, VAL[k][0]);
// A figure with the drawing's decimal marker; thousands grouped with a thin space
function nf(X, v, n = 0) {
  if (v == null || v === '' || !isFinite(v)) return '–';
  v = +v;
  let s = (Math.round(v * 10 ** n) / 10 ** n).toFixed(n);
  if (n > 0) s = s.replace(/\.?0+$/, '');
  const [i, f] = s.split('.'), g = i.replace(/\B(?=(\d{3})+(?!\d))/g, '\u2009');
  return f ? g + dp(X) + f : g;
}
const kg = (X, v) => nf(X, Math.round(v / (v > 2000 ? 100 : 10)) * (v > 2000 ? 100 : 10)) + ' kg';
// Um and the power frequency withstand (IEC 60071-1, IEC 62271-1 for range II) and lightning impulse level
const AC = [[1.1, 3], [3.6, 10], [7.2, 20], [12, 28], [17.5, 38], [24, 50], [36, 70], [52, 95], [72.5, 140], [100, 185], [123, 230], [145, 275], [170, 325], [245, 460], [300, 380], [362, 450], [420, 520], [550, 620], [800, 830], [1100, 1100]];
function insul(kv, Um, LI) {
  if (kv < 1) return { Um: 1.1, AC: 3, LI: 0 };
  Um = Um || umFor(kv);
  const ac = (AC.find(r => r[0] >= Um - 1e-6) || AC[AC.length - 1])[1];
  return { Um, AC: ac, LI: LI || (levelsFor(Um).slice(-1)[0] || {}).LI || 0 };
}
const insTxt = (X, I) => I.LI ? 'LI ' + I.LI + ' AC ' + I.AC + ' kV' : 'AC ' + I.AC + ' kV';
const insRow = (X, I) => nf(X, I.Um, 1) + ' / ' + I.AC + ' / ' + (I.LI || '–') + ' kV';
const amps = (kva, kv) => kva / (Math.sqrt(3) * kv);
const pos = v => isFinite(+v) && +v > 0 ? +v : 0;
const tstr = (v, d) => typeof v === 'string' && v.trim() ? v.trim() : d;

/* ---- What a placard says -------------------------------------------------------------------- */
/* The picture of placard q (a prim with pic) in design X. Plain data: its JSON is its key. */
export function picSpec(q, X) {
  const k = q.pic, R = q.as || ownerOf(X, q.o), t = typeOf(R);   // (as: a piece another one carries, a STATCOM's transformer)
  const w = Math.round(q.s[0] * 1000) / 1000, h = Math.round(q.s[2] * 1000) / 1000, base = { k, w, h };
  if (SIGN_TXT[k]) return Object.assign(base, { fam: X.fam, txt: SIGN_TXT[k][X.id ? 'id' : 'en'].map(s => X.id ? s : en(X, s)) });
  switch (k) {
    case 'label': return Object.assign(base, opLabel(X, R, t, q));
    case 'bay': {
      const Y = R || (X.S.bays || []).find(v => v.id === q.o), b = Y && Y.bay;
      return Object.assign(base, { l1: up(b ? bayName(X, b) : ''), l2: [b && X.names && X.names.bays[b.id], Y && Y.c && nf(X, Y.c.kv, 1) + ' kV'].filter(Boolean).join('   ') });
    }
    case 'bus': {
      const B = X.S.buses && X.S.buses[q.bus || q.o], y = B && (X.d.yards || []).find(v => v.id === B.yardId);
      return Object.assign(base, { l1: up(B ? words(B.bus.name || '', X.lang) : ''), l2: y ? nf(X, y.kv, 1) + ' kV' : '' });
    }
    // (one picture for each phase, whatever size its plates are)
    case 'phase': {
      const i = phaseOf(X, q), bg = (PHASE_COL[X.st.phases] || PHASE_COL.L)[i];
      return { k, w: 0.3, h: 0.3, l1: phaseName(X.d, i), bg, ink: bg === YEL || bg === '#ffffff' ? BLK : '#ffffff' };
    }
    case 'tag': return { k, w: 0.45, h: 0.15, l1: tagOf(X, R, t) };
    case 'unit': return Object.assign(base, { l1: (R && R.item && R.item.desig) || tagOf(X, R, t) });
    case 'room': {
      const r = ROOMS[q.room];
      if (!r) return Object.assign(base, { l: [up(nameOf(X, R, t))], pict: null });
      return Object.assign(base, { l: (X.id ? r.id : r.en.map(s => en(X, s))), pict: r.pict || null });
    }
    case 'board': return Object.assign(base, { l1: words(String(q.text || ''), X.lang) });   // the name as its reader typed it
    case 'kiosk': return Object.assign(base, { l1: up(X.id ? 'Marshalling kiosk' : en(X, 'Marshalling kiosk')), l2: kioskFor(X, R) });
    case 'access': return Object.assign(base, { l1: X.id ? 'PINTU SERVIS' : 'SERVICE ACCESS' });
    case 'height': return Object.assign(base, { l1: nf(X, q.v, 1) + ' m' });
    case 'tower': return Object.assign(base, { l1: R && R.item && R.item.name ? up(words(R.item.name, X.lang)) : R && R.P && R.P.kv ? nf(X, R.P.kv) + ' kV' : '', l2: (R && R.item && R.item.desig) || 'T1' });
    case 'name': return Object.assign(base, siteBoard(X));
    case 'brand': return Object.assign(base, { brand: X.id ? BRAND.id : BRAND.en, url: BRAND.url, lic: !!q.lic });
    case 'np':
      // (a synchronous condenser's own transformer carries a transformer's plate)
      if (t === 'syncon' && q.unit === 'tx') return Object.assign(base, plate(X, { ...q, o: q.o + ':tx' }, { item: { type: 'tx' }, P: R.out.unit.P, out: { mass: R.out.unit.mass } }, 'tx'));
      return Object.assign(base, plate(X, q, R, t));
  }
  return Object.assign(base, { l1: '' });
}

/* The phase a plate is for: ph, counted as the conductors are. By a transformer's bushing (wdg its
   winding, ph the bushing's place along the tank) it is the phase the bay lands on that bushing, which
   layout.js takes in their order across the bay. A winding no bay feeds follows the one that is fed:
   a phase's windings share a limb, so their bushings face each other across the tank. */
function phaseOf(X, q) {
  const i = q.ph || 0, R = q.wdg && X.S.items && X.S.items[q.o], T = R && R.term;
  if (!T) return i;
  const fed = w => Array.isArray(T[w]) && Array.isArray(T[w][0]) && (X.S.bays || []).find(b => b.F && b.bay && [b.bay.feeds, b.bay.feedA].some(f => f && f.item === q.o && f.w === w));
  const w = [q.wdg, 'hv', 'mv', 'lv'].find(fed);
  if (!w) return i;
  const { F } = fed(w), o = F.toWorld([0, 0, 0]), e = F.toWorld([0, 1, 0]), lat = p => (p[0] - o[0]) * (e[0] - o[0]) + (p[1] - o[1]) * (e[1] - o[1]);
  const place = T[w].map((p, j) => [lat(p), j]).sort((a, b) => a[0] - b[0]).findIndex(v => v[1] === i);
  return F.ph.map((y, k) => [y, k]).sort((a, b) => a[0] - b[0])[place][1];
}
const bayName = (X, b) => words(b.name || '', X.lang) || '';
// A kiosk's label: the bays it serves, or its own tag
function kioskFor(X, R) {
  const ids = R && R.item && Array.isArray(R.item.bays) ? R.item.bays : [], names = [];
  for (const y of X.d.yards || []) for (const b of y.bays || []) if (ids.includes(b.id)) names.push(bayName(X, b));
  return up(names.length ? names.join(', ') : (R && R.item && R.item.desig) || '');
}
function nameOf(X, R, t) {
  if (!R) return '';
  if (R.item) {
    const nm = R.item.name || (DEFS[t] && DEFS[t].short) || t;
    const n = /\d+$/.exec(R.item.desig || '');
    return words(R.item.name ? nm : nm + (n ? ' ' + n[0] : ''), X.lang);
  }
  return R.bay ? bayName(X, R.bay) : '';
}
function tagOf(X, R, t) {
  if (!R) return '';
  if (R.el) return X.names && R.bay ? eqTag(X.names, R.bay.id, R.el.desig || (R.defn || DEFS[t] || {}).desig) : R.el.desig || '';
  if (R.item) {
    // A piece of plant takes the tag of the bay that feeds it, as the equipment schedule does
    const fb = X.names && (X.S.bays || []).find(b => b.bay && feedsItem(b.bay, R.item.id));
    return fb ? eqTag(X.names, fb.bay.id, R.item.desig) : R.item.desig || '';
  }
  return (DEFS[t] && DEFS[t].desig) || '';   // a piece on its own (a component page): its kind's letter code
}
// What a switch is called on its operating label: the PLN name on a sheet in Bahasa Indonesia
function devName(X, R, t) {
  const dg = String((R && R.el && R.el.desig) || '').toUpperCase(), kind = R && R.bay ? R.bay.kind : '';
  if (X.id) {
    if (t === 'cb' || t === 'cbdt' || t === 'hyb') return kind === 'coupler' ? 'PMT KOPEL' : 'PMT';
    if (t === 'ds') return /^Q1\b/.test(dg) ? 'PMS REL-1' : /^Q2\b/.test(dg) ? 'PMS REL-2' : /^Q9/.test(dg) ? 'PMS LINE' : 'PMS';
    if (t === 'es') return 'PMS TANAH';
    if (isTx(t)) return 'TRAFO';
    return up(t);
  }
  const s = t === 'cb' || t === 'cbdt' || t === 'hyb' ? 'Circuit breaker' : t === 'ds' ? (/^Q1\b/.test(dg) ? 'Bus 1 disconnector' : /^Q2\b/.test(dg) ? 'Bus 2 disconnector' : /^Q9/.test(dg) ? 'Line disconnector' : 'Disconnector')
    : t === 'es' ? 'Earth switch' : isTx(t) ? 'Transformer' : (DEFS[t] && DEFS[t].short) || '';
  return up(en(X, s));
}
function opLabel(X, R, t, q) {
  if (!R) return { l1: '', l2: '', l3: '' };
  if (q.es) {
    // A disconnector's own earthing switch: its name and tag as the single line diagram gives
    // them (sld.js esOf), Q51 on the busbar side, Q8 or Q52 on the line side
    const dg = R.el && R.el.desig, d2 = q.es === 'a' ? 'Q51' : dg === 'Q9' ? 'Q8' : 'Q52';
    return { l1: up(R.bay ? bayName(X, R.bay) : ''), l2: devName(X, R, 'es'), l3: X.names && R.bay ? eqTag(X.names, R.bay.id, d2) : d2 };
  }
  // A piece of plant: its own name over its tag (TRANSFORMER 1, =E01-T1)
  if (R.item) return { l1: '', l2: up(nameOf(X, R, t)), l3: tagOf(X, R, t) };
  return { l1: up(R.el ? (R.bay ? bayName(X, R.bay) : '') : nameOf(X, R, t)), l2: devName(X, R, t), l3: tagOf(X, R, t) };
}
// The board at the gate: the site's name, what it is and its voltages
function siteBoard(X) {
  const d = X.d, m = d.meta || {};
  const kvs = [...new Set((d.yards || []).map(y => y.kv))].sort((a, b) => b - a).map(v => nf(X, v, 1));
  const volts = kvs.length ? kvs.join('/') + ' kV' : '';
  const title = words(m.title || 'Substation', X.lang);
  const what = X.id ? 'GARDU INDUK' : up(en(X, 'Substation'));
  // (a title that already says substation, or gardu induk, GI or GITET, is not said twice)
  const says = /substation|gardu induk|\b(?:GI|GITET)\b/i.test(title);
  return { l1: up(title), l2: (says ? '' : what + ' ') + volts, l3: X.id ? 'SELAIN PETUGAS DILARANG MASUK' : up(en(X, 'Authorised persons only')), l4: up(words(m.client || '', X.lang)) };
}

/* ---- Rating plates ---------------------------------------------------------------------------- */
function serialOf(X, q) {
  const h = hash(X.seed + '|' + (q.o || '') + '|' + q.pic);
  return String(X.year % 100).padStart(2, '0') + '-' + String(100000 + h % 800000);
}
function plate(X, q, R, t) {
  if (t === 'hfilter') t = PIECE[q.part] || 'capbank';
  const P = (R && R.P) || {}, c = (R && R.c) || {}, y = (R && R.yard) || {}, ix = X.id ? 1 : 0, hz = X.hz;
  const head = { brand: X.id ? BRAND.id : BRAND.en, url: BRAND.url, title: TITLE[t] ? (X.id ? TITLE[t][1] : up(en(X, TITLE[t][0]))) : up(nameOf(X, R, t)), std: stdOf(X, t) };
  const rows = [], row = (k, v) => { if (v != null && v !== '') rows.push([L(X, k), String(v)]); };
  const kind = t || 'np';
  const sn = t === 'capbank' ? null : serialOf(X, q.part ? { o: q.o, pic: q.pic + q.part } : q);
  const typeRow = s => row('type', (CODE[t] || 'APX') + ' ' + s);
  const top = s => { typeRow(s); if (sn) row('serial', sn); row('year', X.year); };
  const f = R && (R.el || R.c) ? figOf(R) : { Ir: 2000, Irf: 1250, Ik: 40, tk: 1 };
  const Um = c.Um || (P.hv ? umFor(P.hv) : 145);
  const I = insul(c.kv || P.hv || 132, c.Um, y.LI || c.LI);
  let dia = null;
  if (t === 'tx') {
    const mva = +P.mva || 60, onan = P.cooling === 'ONAF' ? mva * 0.75 : mva, tert = /d/.test(String(P.vector || '').slice(2)) && P.tv > 0;
    top(nf(X, mva) + '/' + nf(X, P.hv));
    row('std', stdOf(X, 'tx'));
    row('power', (P.cooling === 'ONAF' ? nf(X, onan, 1) + ' / ' : '') + nf(X, mva, 1) + ' MVA');
    row('cooling', P.cooling === 'ONAF' ? 'ONAN / ONAF' : P.cooling || 'ONAN');
    row('volt', nf(X, P.hv, 1) + ' / ' + nf(X, P.lv, 2) + (tert ? ' / ' + nf(X, P.tv, 2) : '') + ' kV');
    row('curr', nf(X, amps(mva * 1000, P.hv), 1) + ' / ' + nf(X, amps(mva * 1000, P.lv), 1) + ' A');
    row('freq', hz + ' Hz'); row('phases', '3');
    row('vector', P.vector || 'YNd11');
    row('imp', nf(X, +P.z || 12, 1) + ' % (' + nf(X, mva, 1) + ' MVA)');
    row('taps', tstr(P.taps, '±10 %'));
    row('tapch', V(X, P.oltc === 'detc' ? 'detc' : 'oltc'));
    row('insHV', insTxt(X, insul(P.hv)));
    row('insLV', insTxt(X, insul(P.lv)));
    if (tert) row('insTV', insTxt(X, insul(P.tv)));
    row('rise', '60 / 65 K');
    row('oil', V(X, 'mineral'));
    row('oilV', nf(X, Math.round(+P.oil || 0)) + ' L');
    const M = (R && R.out && R.out.mass) || {}, tot = (M.total || 0) * 1000, oil = (M.oil || 0) * 1000;
    if (tot) { row('mCore', kg(X, (tot - oil) * 0.62)); row('mOil', kg(X, oil)); row('mTot', kg(X, tot)); row('mShip', kg(X, (M.ship || 0) * 1000)); }
    dia = { v: P.vector || 'YNd11' };
  } else if (t === 'tx3') {
    const W = ['hv', 'mv', 'lv'], mvas = W.map(w => mvaOf(P, w)), fan = P.cooling === 'ONAF', Zs = [['HV-MV', P.z], ['HV-LV', P.zhl], ['MV-LV', P.zml]];
    top(nf(X, mvas[0]) + '/' + nf(X, P.hv));
    row('std', stdOf(X, 'tx3'));
    row('power', (fan ? mvas.map(v => nf(X, v * 0.75, 1)).join('/') + ' ONAN, ' : '') + mvas.map(v => nf(X, v, 1)).join('/') + ' MVA');
    row('cooling', fan ? 'ONAN / ONAF' : P.cooling || 'ONAN');
    row('volt', nf(X, P.hv, 1) + ' / ' + nf(X, P.mv, 2) + ' / ' + nf(X, P.lv, 2) + ' kV');
    row('curr', W.map((w, i) => nf(X, amps(mvas[i] * 1000, P[w]), 1)).join(' / ') + ' A');
    row('freq', hz + ' Hz'); row('phases', '3');
    row('vector', P.vector || 'YNyn0d11');
    row('imp', Zs.map(([n, z]) => n + ' ' + nf(X, +z || 0, 1)).join(', ') + ' % (' + nf(X, mvas[0], 1) + ' MVA)');
    row('taps', tstr(P.taps, '±10 %'));
    row('tapch', V(X, P.oltc === 'detc' ? 'detc' : 'oltc'));
    row('insHV', insTxt(X, insul(P.hv)));
    row('insMV', insTxt(X, insul(P.mv)));
    row('insLV3', insTxt(X, insul(P.lv)));
    row('rise', '60 / 65 K');
    row('oil', V(X, 'mineral'));
    row('oilV', nf(X, Math.round(+P.oil || 0)) + ' L');
    const M = (R && R.out && R.out.mass) || {}, tot = (M.total || 0) * 1000, oil = (M.oil || 0) * 1000;
    if (tot) { row('mCore', kg(X, (tot - oil) * 0.62)); row('mOil', kg(X, oil)); row('mTot', kg(X, tot)); row('mShip', kg(X, (M.ship || 0) * 1000)); }
    dia = { v: P.vector || 'YNyn0d11' };
  } else if (t === 'pst') {
    const mva = +P.mva || 500, fan = P.cooling === 'ONAF';
    top(nf(X, mva) + '/' + nf(X, P.hv) + '/' + nf(X, P.ang));
    row('std', stdOf(X, 'pst')); row('pkind', V(X, { quad: 'pquad', hex: 'phex' }[P.kind] || 'psym'));
    row('power', (fan ? nf(X, mva * 0.75, 1) + ' / ' : '') + nf(X, mva, 1) + ' MVA'); row('cooling', fan ? 'ONAN / ONAF' : P.cooling || 'ONAN');
    row('volt', nf(X, P.hv, 1) + ' kV'); row('curr', nf(X, amps(mva * 1000, P.hv), 1) + ' A');
    row('freq', hz + ' Hz'); row('phases', '3');
    row('ang', '±' + nf(X, P.ang, 1) + '°'); row('taps', '±' + Math.round(+P.steps || 16)); row('tapch', V(X, 'oltc'));
    row('imp', nf(X, +P.z || 0, 1) + ' % (' + nf(X, mva, 1) + ' MVA, ±' + nf(X, P.ang, 1) + '°)');
    row('insSL', insTxt(X, insul(P.hv))); row('rise', '60 / 65 K'); row('oil', V(X, 'mineral')); row('oilV', nf(X, Math.round(+P.oil || 0)) + ' L');
    const M = (R && R.out && R.out.mass) || {};
    if (M.total) { row('mOil', kg(X, M.oil * 1000)); row('mTot', kg(X, M.total * 1000)); row('mShip', kg(X, M.ship * 1000)); }
  } else if (t === 'reactor') {
    const mvar = +P.mvar || 50;
    top(nf(X, mvar) + '/' + nf(X, P.hv)); row('std', stdOf(X, 'reactor'));
    row('power', nf(X, mvar, 1) + ' Mvar'); row('volt', nf(X, P.hv, 1) + ' kV'); row('curr', nf(X, amps(mvar * 1000, P.hv), 1) + ' A');
    row('freq', hz + ' Hz'); row('phases', '3'); row('conn', V(X, P.neut === 'ngr' ? 'ngr' : 'solid'));
    row('reg', P.reg === 'vsr' ? V(X, 'vsr') + ', ' + nf(X, P.vmin || 50) + '–100 %' : V(X, 'fixed'));
    row('cooling', 'ONAN'); row('insHV', insTxt(X, insul(P.hv))); row('rise', '60 / 65 K'); row('oil', V(X, 'mineral'));
    row('oilV', nf(X, Math.round(+P.oil || 0)) + ' L');
    const M = (R && R.out && R.out.mass) || {};
    if (M.total) { row('mOil', kg(X, M.oil * 1000)); row('mTot', kg(X, M.total * 1000)); row('mShip', kg(X, M.ship * 1000)); }
    dia = { v: 'YN' };
  } else if (t === 'statcom') {
    const mvar = +P.mvar || 100, own = P.tr !== 'none' || P.hv > 72.5, pl = (R && R.out && R.out.plan) || {};
    top(nf(X, mvar) + '/' + nf(X, P.hv)); row('std', stdOf(X, 'statcom'));
    row('power', '±' + nf(X, mvar, 1) + ' Mvar'); row('volt', nf(X, P.hv, 1) + ' kV'); row('curr', nf(X, amps(mvar * 1000, P.hv), 1) + ' A');
    if (own) row('uconv', nf(X, P.mv, 1) + ' kV');
    row('freq', hz + ' Hz'); row('phases', '3'); row('conn', V(X, 'mmc')); row('cells', pl.cells); row('cooling', V(X, 'diw')); row('insHV', insTxt(X, insul(P.hv)));
  } else if (t === 'aux') {
    const kva = +P.kva || 500, lv = 0.4;
    top(nf(X, kva) + '/' + nf(X, P.hv)); row('std', stdOf(X, 'aux'));
    row('power', nf(X, kva) + ' kVA'); row('volt', nf(X, P.hv, 1) + ' / ' + nf(X, lv, 1) + ' kV');
    row('curr', nf(X, amps(kva, P.hv), 1) + ' / ' + nf(X, amps(kva, lv)) + ' A'); row('freq', hz + ' Hz'); row('phases', '3');
    const M = auxMass(P), dry = dryOf(P);
    row('vector', 'Dyn11'); row('cooling', dry ? 'AN' : 'ONAN'); row('imp', nf(X, kva <= 630 ? 4 : 6, 1) + ' %'); row('taps', '±2 × 2' + dp(X) + '5 %');
    row('insHV', insTxt(X, insul(P.hv)));
    if (!dry) { row('oil', V(X, 'mineral')); row('oilV', nf(X, M.oil) + ' L'); }
    row('mTot', kg(X, M.kg));
    dia = { v: 'Dyn11' };
  } else if (t === 'zig') {
    const Uph = P.hv / Math.sqrt(3), z0 = 3 * Uph * 1000 / (+P.amps || 400);
    top(nf(X, P.amps) + '/' + nf(X, P.hv)); row('std', stdOf(X, 'zig'));
    row('Usys', nf(X, P.hv, 1) + ' kV'); row('In0', nf(X, P.amps) + ' A, ' + nf(X, P.sec) + ' s'); row('Z0', nf(X, z0, 1) + ' Ω/' + (X.id ? 'fasa' : 'phase'));
    row('freq', hz + ' Hz'); row('vector', P.aux ? 'ZNyn11' : 'ZN');
    if (P.aux) row('aux', nf(X, P.aux) + ' kVA, 0' + dp(X) + '4 kV');
    row('cooling', 'ONAN'); row('insHV', insTxt(X, insul(P.hv))); row('oil', V(X, 'mineral'));
    const M = zigMass(P);
    row('oilV', nf(X, M.oil) + ' L'); row('mTot', kg(X, M.kg));
    dia = { v: P.aux ? 'ZNyn11' : 'ZN' };
  } else if (t === 'ner' && isCoil(P)) {
    const Uph = P.un / Math.sqrt(3), M = coilMass(P);
    top(nf(X, P.amps) + '/' + nf(X, P.un, 1)); row('std', stdOf(X, 'zig'));
    row('Usys', nf(X, P.un, 1) + ' kV'); row('Uph', nf(X, Uph, 2) + ' kV'); row('In0', nf(X, P.amps) + ' A');
    row('freq', hz + ' Hz'); row('cooling', 'ONAN'); row('oil', V(X, 'mineral')); row('oilV', nf(X, M.oil) + ' L'); row('mTot', kg(X, M.kg));
  } else if (t === 'ner') {
    const Uph = P.un / Math.sqrt(3), A = Uph * 1000 / (+P.ohm || 20);
    top(nf(X, P.ohm, 1) + '/' + nf(X, P.un, 1)); row('std', stdOf(X, 'ner'));
    row('Usys', nf(X, P.un, 1) + ' kV'); row('Uph', nf(X, Uph, 2) + ' kV'); row('In0', nf(X, A) + ' A'); row('time', nf(X, P.sec || 10) + ' s');
    row('R', nf(X, P.ohm, 2) + ' Ω'); row('freq', hz + ' Hz'); row('rise', '760 K'); row('element', V(X, 'steelEl')); row('IP', 'IP23');
    row('mass', kg(X, nerMass(P)));
  } else if (t === 'capbank') {
    const own = (R && R.out && R.out.plan) || {}, pl = (q.part === 'second' && own.second) || own, kvar = pl.kvar || 500, ser = pl.series || 1;
    const Uu = pl.u || P.kv / Math.sqrt(3) / ser, C = kvar * 1000 / (2 * Math.PI * hz * (Uu * 1000) ** 2) * 1e6;
    typeRow(nf(X, kvar) + '/' + nf(X, Uu, 2)); row('year', X.year); row('std', stdOf(X, 'capbank'));
    row('out', nf(X, kvar) + ' kvar'); row('volt', nf(X, Uu, 2) + ' kV'); row('cap', nf(X, C, 2) + ' µF'); row('freq', hz + ' Hz');
    row('fuse', V(X, P.fuse === 'int' ? 'int' : P.fuse === 'ext' ? 'ext' : 'fuseless')); row('dis', V(X, 'dis')); row('diel', V(X, 'film'));
    row('tcat', '−40/C'); row('mass', kg(X, 12 + kvar * 0.1));
  } else if (t === 'hfilter' || t === 'fcoil' || t === 'fres') {
    const F = filterOf(P, hz), two = q.part === 'coil2', cn = filterDims(P).cn, n3 = v => +(+v).toPrecision(3);
    if (t === 'hfilter') {
      top(nf(X, P.mvar) + '/' + nf(X, P.hv)); row('std', stdOf(X, t)); row('ftype', V(X, P.ftype)); row('order', orderOf(P).split('/').map(v => nf(X, v, 2)).join(' / '));
      if (F.R) row('Q', nf(X, P.q, 1));
      row('out', nf(X, P.mvar) + ' Mvar'); row('volt', nf(X, P.hv, 1) + ' kV'); row('curr', nf(X, F.I) + ' A'); row('freq', hz + ' Hz'); row('insHV', insTxt(X, insul(P.hv)));
    } else if (t === 'fcoil') {
      const mH = n3(two ? F.L2 : F.L1);
      top(nf(X, mH, 2) + '-' + nf(X, F.I)); row('std', stdOf(X, t)); row('L', nf(X, mH, 2) + ' mH'); row('curr', nf(X, F.I) + ' A'); row('order', orderOf(P).split('/').map(v => nf(X, v, 2)).join(' / ')); row('freq', hz + ' Hz'); row('ins', insRow(X, insul(cn.kv, cn.Um, cn.LI)));
    } else {
      const ohm = n3(F.R);
      top(nf(X, ohm, 1) + '-' + nf(X, n3(F.kW))); row('ohm', nf(X, ohm, 1) + ' Ω'); row('power', nf(X, n3(F.kW)) + ' kW'); row('freq', hz + ' Hz'); row('ins', insRow(X, insul(cn.kv, cn.Um, cn.LI))); row('element', V(X, 'steelEl')); row('IP', 'IP23');
    }
  } else if (t === 'ct') {
    const ir = pos(P.Ir) || f.Irf, Ik = pos(P.Ik) || f.Ik;
    top(nf(X, Um)); row('std', stdOf(X, 'ct')); row('ins', insRow(X, I)); row('freq', hz + ' Hz');
    row('ratio', tstr(P.ratio, ir + '-' + Math.round(ir / 2) + '/1 A'));
    coresOf(P, Um).split(/\s*,\s*/).filter(Boolean).forEach((k, i) => rows.push([L(X, 'core') + ' ' + (i + 1) + ', ' + (i + 1) + 'S1-' + (i + 1) + 'S2', k + ', ' + (/P/.test(k) ? 30 : 15) + ' VA' + (/P/.test(k) ? '' : ', FS5')]));
    row('Ith', nf(X, Ik, 1) + ' kA, ' + nf(X, f.tk || 1) + ' s'); row('Idyn', nf(X, Ik * (hz === 60 ? 2.6 : 2.5), 1) + ' kA'); row('ext', '120 %');
    row('mass', kg(X, 120 + Um * 2.4));
  } else if (t === 'vt' || t === 'cvt') {
    const kv = c.kv || 132, cls = tstr(P.cls, '0.2/3P').split('/');
    top(nf(X, Um)); row('std', stdOf(X, t)); row('ins', insRow(X, I)); row('freq', hz + ' Hz');
    row('ratio', tstr(P.ratio, nf(X, kv, 1) + '/√3 : 0' + dp(X) + '11/√3 : 0' + dp(X) + '11/√3 kV'));
    cls.forEach((k, i) => rows.push([L(X, 'wdg') + ' ' + (i + 1) + 'a-' + (i + 1) + 'n', /\d\s*VA\b/i.test(k) ? k.trim() : k.trim() + ', ' + (/P/.test(k) ? 50 : 25) + ' VA']));
    row('vf', '1' + dp(X) + '2 ' + V(X, 'cont') + ', 1' + dp(X) + '5 30 s');
    if (t === 'cvt') row('cap', nf(X, pos(P.C) || 4400) + ' pF');
    row('mass', kg(X, t === 'cvt' && P.stackH ? cvtMass({ ...c, Um }, P) : (t === 'cvt' ? 160 : 140) + Um * 2.8));
  } else if (t === 'sa') {
    const ur = pos(P.Ur) || (SA_UR.find(r => r[0] >= Um) || SA_UR[SA_UR.length - 1])[1];
    top(nf(X, ur)); row('std', stdOf(X, 'sa')); row('Ur', nf(X, ur) + ' kV'); row('Uc', nf(X, Math.round(ur * 0.8)) + ' kV');
    row('In', (P.cls ? P.cls === 'SH' : Um >= 420) ? '20 kA' : '10 kA'); row('cls', tstr(P.cls, Um <= 72.5 ? 'SL' : 'SM')); row('Ihc', '100 kA');
    row('Is', nf(X, f.Ik, 1) + ' kA'); row('freq', hz + ' Hz'); row('housing', V(X, P.mat === 'poly' ? 'poly' : 'porc'));
  } else if (t === 'lt') {
    const ir = pos(P.Ir) || f.Irf;
    top(nf(X, pos(P.mH) || 0.5, 2) + '-' + ir); row('std', stdOf(X, 'lt')); row('L', nf(X, pos(P.mH) || 0.5, 2) + ' mH'); row('curr', nf(X, ir) + ' A');
    row('Ik', nf(X, f.Ik, 1) + ' kA, ' + nf(X, f.tk || 1) + ' s'); row('Ip', nf(X, f.Ik * 2.5, 1) + ' kA'); row('band', '90–500 kHz'); row('freq', hz + ' Hz');
    row('mass', kg(X, 150 + ir * 0.12));
  } else if (t === 'cb' || t === 'cbdt') {
    const ir = pos(P.Ir) || f.Irf, isc = pos(P.Isc) || f.Ik, vac = P.variant === 'vac';
    top(nf(X, Um) + '-' + nf(X, isc)); row('std', stdOf(X, t));
    row('volt', nf(X, Um, 1) + ' kV'); row('curr', nf(X, ir) + ' A'); row('freq', hz + ' Hz');
    row('Isc', nf(X, isc, 1) + ' kA'); row('Ik', nf(X, isc, 1) + ' kA, ' + nf(X, f.tk || 1) + ' s'); row('Ip', nf(X, isc * (hz === 60 ? 2.6 : 2.5), 1) + ' kA');
    row('Ud', I.AC + ' kV'); row('Up', I.LI + ' kV'); row('seq', 'O - 0' + dp(X) + '3 s - CO - 3 min - CO');
    row('quench', V(X, vac ? 'vac' : 'sf6'));
    if (!vac) { row('sf6', '0' + dp(X) + '6 MPa abs'); row('sf6m', kg(X, Math.max(2, Um * (t === 'cbdt' ? 0.16 : 0.05)))); }
    row('mech', V(X, 'spring')); row('ctrl', '110 V DC'); row('temp', '−25 / +40 °C'); row('mass', kg(X, (t === 'cbdt' ? 900 : 250) + Um * 9));
  } else if (t === 'hyb') {
    const ir = pos(P.Ir) || f.Irf, isc = pos(P.Isc) || f.Ik;
    top(nf(X, Um) + '-' + nf(X, isc)); row('std', stdOf(X, 'hyb')); row('volt', nf(X, Um, 1) + ' kV'); row('curr', nf(X, ir) + ' A'); row('freq', hz + ' Hz');
    row('Isc', nf(X, isc, 1) + ' kA'); row('Ik', nf(X, isc, 1) + ' kA, ' + nf(X, f.tk || 1) + ' s'); row('Ip', nf(X, isc * (hz === 60 ? 2.6 : 2.5), 1) + ' kA');
    row('Ud', I.AC + ' kV'); row('Up', I.LI + ' kV'); row('seq', 'O - 0' + dp(X) + '3 s - CO - 3 min - CO');
    if (P.cts !== 'none') { row('ratio', tstr(P.ratio, ir + '-' + Math.round(ir / 2) + '/1 A')); rows.push([L(X, 'core'), coresOf(P, Um)]); }
    row('sf6', '0' + dp(X) + '68 MPa abs'); row('ctrl', '110 V DC'); row('temp', '−30 / +40 °C'); row('mass', kg(X, hybMass(Um)));
  } else if (t === 'ds' || t === 'es') {
    const ir = pos(P.Ir) || f.Irf, Ik = pos(P.Ik) || f.Ik;
    top((t === 'ds' ? String(P.variant || 'cb').toUpperCase() + ' ' : '') + nf(X, Um)); row('std', stdOf(X, t));
    row('volt', nf(X, Um, 1) + ' kV'); if (t === 'ds') row('curr', nf(X, ir) + ' A'); row('freq', hz + ' Hz');
    row('Ik', nf(X, Ik, 1) + ' kA, ' + nf(X, f.tk || 1) + ' s'); row('Ip', nf(X, Ik * (hz === 60 ? 2.6 : 2.5), 1) + ' kA');
    row('Ud', I.AC + (t === 'ds' ? ' (' + Math.round(I.AC * 1.15) + ')' : '') + ' kV'); row('Up', I.LI + (t === 'ds' ? ' (' + Math.round(I.LI * 1.15) + ')' : '') + ' kV');
    if (t === 'es') row('icls', P.ic === 'B' ? 'B' : 'A');
    row('mech', V(X, 'motor')); row('ctrl', '110 V DC'); row('mass', kg(X, (t === 'ds' ? 300 : 150) + Um * (t === 'ds' ? 5 : 2)));
  } else if (t === 'kiosk') {
    top(Math.round((P.L || 1.2) * 1000) + '×' + Math.round((P.H || 1.5) * 1000)); row('std', stdOf(X, 'kiosk'));
    row('supply', '400/230 V AC, 110 V DC'); row('curr', '63 A'); row('freq', hz + ' Hz'); row('IP', 'IP55'); row('encl', V(X, VAL[P.sheet] ? P.sheet : 'ss')); row('mass', kg(X, kioskMass(P)));
  } else if (t === 'dg') {
    const kva = +P.kva || 200, rpm = hz === 60 ? 1800 : 1500;
    top(nf(X, kva)); row('std', stdOf(X, 'dg')); row('prp', nf(X, kva) + ' kVA / ' + nf(X, kva * 0.8) + ' kW'); row('esp', nf(X, kva * 1.1) + ' kVA / ' + nf(X, kva * 0.88) + ' kW');
    row('volt', '400/230 V'); row('curr', nf(X, amps(kva * 1000, 400)) + ' A'); row('pf', '0' + dp(X) + '8');
    row('freq', hz + ' Hz'); row('speed', rpm + ' min⁻¹'); row('phases', '3'); row('IP', 'IP23'); row('fuel', nf(X, P.fuel || 0) + ' L'); row('mass', kg(X, dgMass(P)));
  } else if (t === 'syncon') {
    const kv = machineKv(P), std = +P.poles === 2 ? { asme: 'IEEE C50.13', iec: 'IEC 60034-3' }[X.st && X.st.std === 'asme' ? 'asme' : 'iec'] : stdOf(X, t);
    head.std = std;
    top(nf(X, +P.mvar) + '/' + nf(X, kv, 1)); row('std', std);
    row('power', nf(X, +P.mvar, 1) + ' Mvar'); row('volt', nf(X, kv, 1) + ' kV'); row('curr', nf(X, amps(P.mvar * 1000, kv)) + ' A'); row('pf', '0');
    row('freq', hz + ' Hz'); row('speed', nf(X, syRpm(P, hz)) + ' min⁻¹'); row('phases', '3'); row('conn', 'Y');
    // (IEC 60034-6: air blown through, or air or hydrogen round a cooler that water runs through)
    row('cooling', { air: 'IC 31', h2: 'IC 8H1W7' }[P.cool] || 'IC 8A1W7');
    if (+P.mws > 0) row('fly', nf(X, +P.mws) + ' MWs');
    row('mTot', kg(X, R.out.machine.t * 1000));
  } else if (t === 'cse') {
    top(nf(X, Um)); row('std', stdOf(X, 'cse')); row('ins', insRow(X, I)); row('freq', hz + ' Hz'); row('housing', V(X, P.mat === 'poly' ? 'poly' : 'porc'));
  } else if (t === 'gab') {
    const c0 = classOf(P.hv), J = insul(P.hv, c0.Um, c0.LI);
    top(nf(X, J.Um) + '/' + nf(X, P.Ir)); row('std', stdOf(X, 'gab')); row('ins', insRow(X, J)); row('curr', nf(X, P.Ir) + ' A'); row('freq', hz + ' Hz');
    row('gasI', V(X, P.gas)); row('housing', V(X, P.mat === 'poly' ? 'poly' : 'porc')); row('creepD', nf(X, P.creep * J.Um) + ' mm');
  } else {
    top(''); if (stdOf(X, t)) row('std', stdOf(X, t));
  }
  // (the standard sits in the header; on a tall plate it is a row as well)
  return Object.assign(head, { kind, rows, dia, ix });
}

/* ---- Drawing -------------------------------------------------------------------------------- */
// The canvas a picture is drawn on: about 2 px a millimetre on a plate, 1.4 on a sign (a few
// hundred of them make a yard, and each is a texture of its own)
export function picPixels(s) {
  if (s.k === 'phase') return [160, 160];
  if (s.k === 'tag') return [384, 128];
  const long = Math.max(s.w, s.h), k = s.k === 'np' ? 2000 : s.k === 'brand' ? 2400 : 1400;
  const Lp = Math.round(Math.min(1024, Math.max(s.k === 'np' ? 320 : 192, long * k)));
  return s.w >= s.h ? [Lp, Math.max(16, Math.round(Lp * s.h / s.w))] : [Math.max(16, Math.round(Lp * s.w / s.h)), Lp];
}
const FONT = 'Arial, Helvetica, sans-serif';
const YEL = '#ffd100', BLK = '#111418', RED = '#c8102e', ORA = '#ff7900';
/* A phase's plate is the colour its utility marks that phase with, by the drawing's phase naming:
   red, yellow and blue where the phases are L1 L2 L3 (and on the high voltage of most of the world),
   red, white and blue in Australia (Transgrid, TasNetworks), red, yellow and black at PLN (PUIL
   2000). North America has no colours for them: the letters alone, black on white. */
const PHASE_COL = { L: ['#c8102e', YEL, '#0057b8'], RWB: ['#c8102e', '#ffffff', '#0057b8'], RST: ['#c8102e', YEL, BLK], ABC: ['#ffffff', '#ffffff', '#ffffff'] };

// Text no wider than mw, made smaller rather than squeezed so the letters keep their shape
function text(c, s, x, y, px, mw, o = {}) {
  if (!s) return px;
  c.font = (o.bold === false ? '' : 'bold ') + px + 'px ' + FONT;
  const w = c.measureText(s).width;
  if (w > mw) { px *= mw / w; c.font = (o.bold === false ? '' : 'bold ') + px + 'px ' + FONT; }
  c.textAlign = o.align || 'center'; c.textBaseline = 'middle'; c.fillStyle = o.color || BLK;
  c.fillText(s, x, y);
  return px;
}
// Words broken into lines no wider than mw at px
function wrap(c, s, px, mw, bold) {
  c.font = (bold ? 'bold ' : '') + px + 'px ' + FONT;
  const out = []; let line = '';
  for (const w of String(s).split(/\s+/)) {
    const t = line ? line + ' ' + w : w;
    if (c.measureText(t).width > mw && line) { out.push(line); line = w; } else line = t;
  }
  if (line) out.push(line);
  return out;
}
// Lines of text set to fill a box (x, y, w, h) as large as they fit; sizes are relative weights
function block(c, lines, x, y, w, h, o = {}) {
  const items = lines.filter(l => l && l.t);
  if (!items.length) return;
  const total = items.reduce((s, l) => s + (l.s || 1), 0);
  let px = Math.min(h / (total * 1.25), o.max || 1e9);
  // Shrink until every line fits its width (wrapped lines take more height)
  for (let k = 0; k < 12; k++) {
    let need = 0;
    for (const l of items) { const n = l.wrap ? wrap(c, l.t, px * (l.s || 1), w, l.bold !== false).length : 1; need += n * px * (l.s || 1) * 1.22; }
    if (need <= h) break;
    px *= 0.9;
  }
  let need = 0;
  const set = items.map(l => { const ls = l.wrap ? wrap(c, l.t, px * (l.s || 1), w, l.bold !== false) : [l.t]; need += ls.length * px * (l.s || 1) * 1.22; return [l, ls]; });
  let yy = y + (h - need) / 2;
  for (const [l, ls] of set) for (const s of ls) {
    const p = px * (l.s || 1);
    text(c, s, o.align === 'left' ? x : x + w / 2, yy + p * 0.61, p, w, { bold: l.bold, align: o.align, color: l.color || o.color });
    yy += p * 1.22;
  }
}
function rrect(c, x, y, w, h, r) { c.beginPath(); c.roundRect ? c.roundRect(x, y, w, h, r) : c.rect(x, y, w, h); }

/* The maker's mark: the circled A of logos/logo.svg (its legs on the circle, the crossbar across)
   with a yellow lightning bolt struck through it. cx, cy its middle, r its radius. */
export function drawLogo(c, cx, cy, r) {
  c.save(); c.translate(cx - r, cy - r); c.scale(r / 300, r / 300); c.translate(-40, -40);
  c.fillStyle = '#0052cc'; c.beginPath(); c.arc(340, 340, 300, 0, Math.PI * 2); c.fill();
  c.strokeStyle = '#ffffff'; c.lineWidth = 46; c.lineCap = 'butt';
  c.stroke(new Path2D('M 242,570 A 250,250 0 0 1 234,113 A 250,250 0 0 1 446,113 A 250,250 0 0 1 438,570'));
  c.lineWidth = 42; c.lineCap = 'round'; c.beginPath(); c.moveTo(113, 354); c.lineTo(567, 354); c.stroke();
  const bolt = new Path2D('M 375 168 L 222 405 L 330 405 L 292 585 L 462 325 L 350 325 L 442 168 Z');
  c.lineJoin = 'round'; c.lineWidth = 22; c.strokeStyle = '#0052cc'; c.stroke(bolt); c.fillStyle = '#ffc20e'; c.fill(bolt);
  c.restore();
}
// ISO 7010 W012 (electricity) or W001 (general warning): the yellow triangle, its black border and symbol
function triangle(c, cx, cy, s, sym = 'bolt', fill = YEL) {
  const h = s * 0.866, p = new Path2D();
  p.moveTo(cx, cy - h * 0.62); p.lineTo(cx + s / 2, cy + h * 0.38); p.lineTo(cx - s / 2, cy + h * 0.38); p.closePath();
  c.lineJoin = 'round'; c.lineWidth = s * 0.075; c.fillStyle = fill; c.fill(p); c.strokeStyle = BLK; c.stroke(p);
  c.fillStyle = BLK;
  if (sym === 'bolt') {
    c.save(); c.translate(cx, cy + h * 0.06); c.scale(s / 290, s / 290); c.translate(-125, -265);
    c.fill(new Path2D('M 136 205 L 88 279 H 122 L 110 326 L 163 254 H 128 L 157 205 Z')); c.restore();
  } else {
    c.fillRect(cx - s * 0.045, cy - h * 0.25, s * 0.09, h * 0.4); c.beginPath(); c.arc(cx, cy + h * 0.25, s * 0.055, 0, 7); c.fill();
  }
}
// ISO 7010 P002 (no smoking): a red ring and bar over a cigarette
function noSmoking(c, cx, cy, r) {
  c.fillStyle = '#ffffff'; c.beginPath(); c.arc(cx, cy, r, 0, 7); c.fill();
  c.fillStyle = BLK; c.fillRect(cx - r * 0.62, cy + r * 0.05, r * 0.95, r * 0.22); c.fillRect(cx + r * 0.38, cy + r * 0.05, r * 0.16, r * 0.22);
  c.strokeStyle = BLK; c.lineWidth = r * 0.06; c.beginPath(); c.moveTo(cx + r * 0.46, cy); c.bezierCurveTo(cx + r * 0.3, cy - r * 0.25, cx + r * 0.65, cy - r * 0.35, cx + r * 0.45, cy - r * 0.6); c.stroke();
  c.strokeStyle = RED; c.lineWidth = r * 0.17; c.beginPath(); c.arc(cx, cy, r * 0.9, 0, 7); c.stroke();
  c.beginPath(); c.moveTo(cx - r * 0.64, cy - r * 0.64); c.lineTo(cx + r * 0.64, cy + r * 0.64); c.stroke();
}
// ANSI Z535 safety alert symbol: a triangle with an exclamation mark
function alertSym(c, cx, cy, s, tri, mark) {
  const h = s * 0.866, p = new Path2D();
  p.moveTo(cx, cy - h / 2); p.lineTo(cx + s / 2, cy + h / 2); p.lineTo(cx - s / 2, cy + h / 2); p.closePath();
  c.fillStyle = tri; c.fill(p); c.fillStyle = mark;
  c.fillRect(cx - s * 0.06, cy - h * 0.2, s * 0.12, h * 0.4); c.fillRect(cx - s * 0.06, cy + h * 0.27, s * 0.12, s * 0.1);
}

/* A hazard sign: txt [signal word, hazard, more...]. ISO 7010: yellow, the triangle beside or over
   the words; AS 1319: DANGER white in a red ellipse on black over black words on white; ANSI Z535:
   the signal word on a red (orange for WARNING) band with the alert symbol, a pictogram beside the
   words. */
function hazard(c, s, W, H) {
  const [sig, ...body] = s.txt, warn = s.k === 'autostart', port = W < H, m = Math.min(W, H) * 0.035;
  const bodyL = body.map((t, i) => ({ t, s: i === 0 ? 1 : 0.62, wrap: true, bold: i === 0 }));
  if (s.fam === 'as' && !warn) {
    c.fillStyle = '#ffffff'; c.fillRect(0, 0, W, H);
    const hh = H * (port ? 0.26 : 0.36);
    c.fillStyle = BLK; c.fillRect(0, 0, W, hh);
    c.fillStyle = RED; c.beginPath(); c.ellipse(W / 2, hh / 2, W * 0.4, hh * 0.38, 0, 0, 7); c.fill();
    text(c, sig, W / 2, hh / 2, hh * 0.42, W * 0.62, { color: '#ffffff' });
    block(c, bodyL, m * 2, hh + m, W - 4 * m, H - hh - 2 * m);
    c.strokeStyle = BLK; c.lineWidth = m * 0.6; c.strokeRect(m * 0.3, m * 0.3, W - m * 0.6, H - m * 0.6);
    return;
  }
  if (s.fam === 'ansi') {
    c.fillStyle = '#ffffff'; c.fillRect(0, 0, W, H);
    const hh = H * (port ? 0.2 : 0.3), band = warn ? ORA : RED, ink = warn ? BLK : '#ffffff';
    c.fillStyle = band; c.fillRect(m, m, W - 2 * m, hh - m);
    const ts = (hh - m) * 0.72, px = text(c, sig, 0, -999, (hh - m) * 0.6, W * 0.6, { color: ink });
    c.font = 'bold ' + px + 'px ' + FONT;
    const tw = c.measureText(sig).width, x0 = W / 2 - (tw + ts * 1.25) / 2;
    alertSym(c, x0 + ts / 2, m + (hh - m) / 2, ts, ink, band);
    text(c, sig, x0 + ts * 1.25, m + (hh - m) / 2, px, W * 0.7, { color: ink, align: 'left' });
    if (port) {
      triangle(c, W / 2, hh + (H - hh) * 0.28, Math.min(W * 0.6, (H - hh) * 0.4), warn ? '!' : 'bolt');
      block(c, bodyL, m * 2, hh + (H - hh) * 0.52, W - 4 * m, (H - hh) * 0.45);
    } else {
      const ps = Math.min((H - hh) * 0.78, W * 0.3);
      triangle(c, m * 2 + ps / 2, hh + (H - hh) / 2 + ps * 0.05, ps, warn ? '!' : 'bolt', '#ffffff');
      block(c, bodyL, m * 3 + ps, hh + m, W - ps - 5 * m, H - hh - 2 * m);
    }
    c.strokeStyle = BLK; c.lineWidth = m; c.strokeRect(m / 2, m / 2, W - m, H - m);
    return;
  }
  // ISO 7010 (and the AS 1319 warning, which is yellow too)
  c.fillStyle = YEL; c.fillRect(0, 0, W, H);
  c.strokeStyle = BLK; c.lineWidth = m * 0.9; c.strokeRect(m, m, W - 2 * m, H - 2 * m);
  const all = [{ t: sig, s: 1.05 }, ...bodyL];
  if (port) {
    const ts = Math.min(W * 0.7, H * 0.36);
    triangle(c, W / 2, m * 2.5 + ts * 0.45, ts, warn ? '!' : 'bolt');
    block(c, all, m * 2.5, m * 3 + ts * 0.9, W - 5 * m, H - ts * 0.9 - 5 * m);
  } else {
    const ts = Math.min(H * 0.72, W * 0.36);
    triangle(c, m * 2.5 + ts / 2, H / 2 + ts * 0.06, ts, warn ? '!' : 'bolt');
    block(c, all, m * 4 + ts, m * 2.5, W - ts - 6.5 * m, H - 5 * m);
  }
}

// A plate's brushed stainless face, its border and a rivet at each corner
function brushed(c, W, H, seed) {
  const g = c.createLinearGradient(0, 0, W, H);
  g.addColorStop(0, '#dcdfe2'); g.addColorStop(0.5, '#c6cacd'); g.addColorStop(1, '#d4d7da');
  c.fillStyle = g; c.fillRect(0, 0, W, H);
  let r = seed || 7;
  const rnd = () => ((r = Math.imul(r ^ (r >>> 15), 2246822519) + 0x6d2b79f5 | 0) >>> 0) / 4294967296;
  for (let i = 0; i < H * 1.2; i++) { c.fillStyle = rnd() < 0.5 ? 'rgba(255,255,255,0.18)' : 'rgba(60,66,72,0.06)'; c.fillRect(0, rnd() * H, W, 1); }
  const m = Math.min(W, H) * 0.025;
  c.strokeStyle = '#2b3036'; c.lineWidth = Math.max(1.5, m * 0.35); c.strokeRect(m, m, W - 2 * m, H - 2 * m);
  for (const [x, y] of [[m * 2.4, m * 2.4], [W - m * 2.4, m * 2.4], [m * 2.4, H - m * 2.4], [W - m * 2.4, H - m * 2.4]]) {
    c.fillStyle = '#8b9197'; c.beginPath(); c.arc(x, y, m * 0.75, 0, 7); c.fill(); c.fillStyle = '#5a6066'; c.beginPath(); c.arc(x, y, m * 0.3, 0, 7); c.fill();
  }
  return m;
}
// The maker's header across a plate: the mark, the maker's name, its web address
function header(c, s, x, y, w, h) {
  const r = h * 0.42;
  drawLogo(c, x + r + h * 0.08, y + h / 2, r);
  const tx = x + 2 * r + h * 0.22, tw = w - (tx - x);
  text(c, s.brand, tx, y + h * 0.36, h * 0.34, tw, { align: 'left' });
  text(c, s.url, tx, y + h * 0.74, h * 0.22, tw, { align: 'left', bold: false, color: '#26303a' });
}

/* A rating plate: the maker's header, the title on a black band, the rows (two columns of them on a
   wide plate) and, on a transformer, its windings as the vector group joins them. */
function ratingPlate(c, s, W, H) {
  const m = brushed(c, W, H, hash(s.title + s.rows.length));
  const x0 = m * 3.5, x1 = W - m * 3.5, w = x1 - x0;
  let y = m * 3;
  const hh = Math.min(H * 0.13, w * 0.16);
  header(c, s, x0, y, w, hh); y += hh + m * 0.6;
  const th = Math.min(H * 0.07, hh * 0.6);
  c.fillStyle = BLK; c.fillRect(x0, y, w, th);
  text(c, s.title, x0 + w / 2, y + th / 2, th * 0.62, w * 0.94, { color: '#ffffff' });
  y += th + m * 0.6;
  const footH = Math.min(H * 0.05, th * 0.8), dh = s.dia ? Math.min(H * 0.2, w * 0.36) : 0;
  const yEnd = H - m * 3 - footH - (dh ? dh + m : 0);
  const cols = W > H * 1.15 && s.rows.length > 6 ? 2 : 1, per = Math.ceil(s.rows.length / cols), rh = Math.min((yEnd - y) / per, th * 0.9);
  const cw = (w - (cols - 1) * m * 2) / cols;
  c.strokeStyle = 'rgba(30,34,40,0.55)'; c.lineWidth = Math.max(1, rh * 0.04);
  s.rows.forEach(([k, v], i) => {
    const col = Math.floor(i / per), r = i % per, cx = x0 + col * (cw + m * 2), cy = y + r * rh;
    c.beginPath(); c.moveTo(cx, cy + rh); c.lineTo(cx + cw, cy + rh); c.stroke();
    const px = rh * 0.5;
    text(c, k, cx + rh * 0.1, cy + rh * 0.55, px, cw * 0.54, { align: 'left', bold: false, color: '#1b2026' });
    text(c, v, cx + cw - rh * 0.1, cy + rh * 0.55, px, cw * 0.44, { align: 'right' });
  });
  if (dh) vectorDiagram(c, s.dia.v, x0, yEnd + m * 0.5, w, dh);
  text(c, s.std ? s.std + '   ·   ' + s.url : s.url, x0 + w / 2, H - m * 3 - footH / 2, footH * 0.6, w, { bold: false, color: '#26303a' });
}

/* The windings of a vector group as a maker's plate draws them: the HV phasors (a star, a delta or a
   zigzag) and the LV ones turned by the clock number, 1U 1V 1W and 2U 2V 2W at their ends. */
function vectorDiagram(c, v, x, y, w, h) {
  const m = /^(YN|Y|D|ZN|Z)([a-z]*)(\d*)([a-z]*)(\d*)([a-z]*)(\d*)/.exec(String(v).replace(/\s/g, '')) || [];
  const hv = m[1] || 'YN', lv = m[2] || '', clk = +(m[3] || 0), tv = m[4] || '';
  // (an autotransformer's common winding, a, is drawn as the star it is)
  const parts = [{ k: hv.toLowerCase().replace('n', ''), n: /N/.test(hv), rot: 0, pre: '1' }];
  if (lv) parts.push({ k: lv.replace('n', '').replace('a', 'y'), n: /[na]/.test(lv), rot: clk * Math.PI / 6, pre: '2' });
  if (tv) parts.push({ k: tv.replace('n', ''), n: /n/.test(tv), rot: (+(m[5] || 0)) * Math.PI / 6, pre: '3' });
  // (a buried delta, after three windings brought out)
  if (m[6]) parts.push({ k: m[6].replace('n', ''), n: false, rot: (+(m[7] || 0)) * Math.PI / 6, pre: '4' });
  c.strokeStyle = BLK; c.lineWidth = Math.max(1.5, h * 0.02); c.lineCap = 'round'; c.lineJoin = 'round';
  const cw = w / parts.length, r = Math.min(cw * 0.3, h * 0.3);
  parts.forEach((p, i) => {
    const cx = x + cw * (i + 0.5), cy = y + h * 0.5, A = [0, 1, 2].map(j => -Math.PI / 2 + p.rot + j * 2 * Math.PI / 3);
    const pt = (a, k = r) => [cx + Math.cos(a) * k, cy + Math.sin(a) * k];
    c.beginPath();
    if (p.k === 'd') { const q = A.map(a => pt(a)); c.moveTo(...q[0]); c.lineTo(...q[1]); c.lineTo(...q[2]); c.closePath(); }
    else if (p.k === 'z') for (const a of A) { const b = pt(a + 2 * Math.PI / 3, r * 0.55); c.moveTo(cx, cy); c.lineTo(...b); c.lineTo(...pt(a)); }
    else for (const a of A) { c.moveTo(cx, cy); c.lineTo(...pt(a)); }
    c.stroke();
    A.forEach((a, j) => { const q = pt(a, r * 1.32); text(c, p.pre + 'UVW'[j], q[0], q[1], h * 0.11, cw * 0.3, { bold: false }); });
    if (p.n) { c.fillStyle = BLK; c.beginPath(); c.arc(cx, cy, Math.max(2, h * 0.025), 0, 7); c.fill(); const q = pt(Math.PI / 2 + p.rot, r * 0.42); text(c, p.pre + 'N', q[0], q[1], h * 0.1, cw * 0.2, { bold: false }); }   // (in the gap opposite U)
  });
  text(c, v, x + w - 4, y + h - h * 0.08, h * 0.12, w * 0.3, { align: 'right' });
}

// A label: black words on white, a black border, a size for each line
function labelPic(c, s, W, H, lines, bg = '#ffffff', ink = BLK) {
  c.fillStyle = bg; c.fillRect(0, 0, W, H);
  const m = Math.min(W, H) * 0.06;
  c.strokeStyle = ink; c.lineWidth = m * 0.5; c.strokeRect(m * 0.5, m * 0.5, W - m, H - m);
  block(c, lines.map(l => Object.assign({ color: ink }, l)), m * 1.6, m * 1.2, W - m * 3.2, H - m * 2.4);
}

/* Draw the picture of spec s on c, a context W by H */
// Wear hearing protection (ISO 7010 M003): a white head in ear defenders on a blue disc
function earPic(c, W, H) {
  const r = Math.min(W, H) / 2, x = W / 2, y = H / 2;
  c.fillStyle = '#ffffff'; c.fillRect(0, 0, W, H);
  c.fillStyle = '#0b5aa8'; c.beginPath(); c.arc(x, y, r * 0.96, 0, 7); c.fill();
  c.fillStyle = '#ffffff'; c.beginPath(); c.ellipse(x, y - r * 0.06, r * 0.34, r * 0.46, 0, 0, 7); c.fill();
  c.fillRect(x - r * 0.17, y + r * 0.3, r * 0.34, r * 0.3);
  c.beginPath(); c.ellipse(x, y + r * 0.78, r * 0.5, r * 0.26, 0, Math.PI, 0); c.fill();
  c.strokeStyle = '#ffffff'; c.lineWidth = r * 0.1; c.beginPath(); c.arc(x, y - r * 0.08, r * 0.56, Math.PI, 0); c.stroke();
  for (const s of [-1, 1]) { c.beginPath(); c.ellipse(x + s * r * 0.5, y, r * 0.15, r * 0.25, 0, 0, 7); c.fill(); }
}

// The heads of the four screws a plate is fixed by, e in from its corners
function screws(c, W, H, e, r) {
  for (const x of [e, W - e]) for (const y of [e, H - e]) {
    c.fillStyle = '#9aa0a6'; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
    c.strokeStyle = '#5b6168'; c.lineWidth = r * 0.35; c.beginPath(); c.moveTo(x - r * 0.6, y); c.lineTo(x + r * 0.6, y); c.stroke();
  }
}
export function drawPic(c, s, W, H) {
  c.save();
  if (SIGN_TXT[s.k]) hazard(c, s, W, H);
  else if (s.k === 'ear') earPic(c, W, H);
  else if (s.k === 'np') ratingPlate(c, s, W, H);
  else if (s.k === 'label') labelPic(c, s, W, H, [{ t: s.l1, s: 0.55 }, { t: s.l2, s: 1 }, { t: s.l3, s: 0.75 }]);
  else if (s.k === 'phase') { labelPic(c, s, W, H, [{ t: s.l1, s: 1 }], s.bg, s.ink); screws(c, W, H, W * 0.09, W * 0.028); }
  else if (s.k === 'tag' || s.k === 'unit') { labelPic(c, s, W, H, [{ t: s.l1, s: 1 }]); if (s.k === 'tag') screws(c, W, H, H * 0.14, H * 0.04); }
  else if (s.k === 'bay' || s.k === 'bus') labelPic(c, s, W, H, [{ t: s.l1, s: 1 }, { t: s.l2, s: 0.45 }]);
  else if (s.k === 'kiosk') labelPic(c, s, W, H, [{ t: s.l1, s: 0.6 }, { t: s.l2, s: 1 }]);
  else if (s.k === 'board') labelPic(c, s, W, H, [{ t: s.l1, s: 1, wrap: true }], '#0d3b66', '#ffffff');
  else if (s.k === 'height') {     // the road sign for a height limit: a red ring, the height between two arrowheads
    c.fillStyle = YEL; c.fillRect(0, 0, W, H);
    const x = W / 2, y = H / 2, r = H * 0.44;
    c.fillStyle = '#ffffff'; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill();
    c.strokeStyle = RED; c.lineWidth = r * 0.2; c.beginPath(); c.arc(x, y, r * 0.9, 0, 7); c.stroke();
    c.fillStyle = BLK;
    for (const v of [-1, 1]) { c.beginPath(); c.moveTo(x, y + v * r * 0.36); c.lineTo(x - r * 0.2, y + v * r * 0.66); c.lineTo(x + r * 0.2, y + v * r * 0.66); c.closePath(); c.fill(); }
    text(c, s.l1, x, y, r * 0.52, r * 1.4);
  } else if (s.k === 'access') labelPic(c, s, W, H, [{ t: s.l1, s: 1 }]);
  else if (s.k === 'tower') labelPic(c, s, W, H, [{ t: s.l1, s: 0.45 }, { t: s.l2, s: 1 }], YEL);
  else if (s.k === 'room') {
    c.fillStyle = '#ffffff'; c.fillRect(0, 0, W, H);
    const m = H * 0.06;
    c.strokeStyle = BLK; c.lineWidth = m * 0.5; c.strokeRect(m * 0.5, m * 0.5, W - m, H - m);
    let x = m * 1.6;
    if (s.pict) {
      const ps = H - m * 3.2;
      if (s.pict === 'nosmoke') noSmoking(c, x + ps / 2, H / 2, ps / 2); else triangle(c, x + ps / 2, H / 2 + ps * 0.06, ps);
      x += ps + m;
    }
    block(c, s.l.map((t, i) => ({ t, s: i ? 0.55 : 1, wrap: true, bold: !i })), x, m * 1.2, W - x - m * 1.6, H - m * 2.4);
  } else if (s.k === 'name') {
    c.fillStyle = '#0d3b66'; c.fillRect(0, 0, W, H);
    const m = Math.min(W, H) * 0.04;
    c.strokeStyle = '#ffffff'; c.lineWidth = m * 0.4; c.strokeRect(m, m, W - 2 * m, H - 2 * m);
    block(c, [{ t: s.l4, s: 0.4, bold: false }, { t: s.l1, s: 1, wrap: true }, { t: s.l2, s: 0.62 }], m * 3, m * 2.5, W - m * 6, H * 0.7 - m * 2.5, { color: '#ffffff' });
    c.fillStyle = YEL; c.fillRect(m * 2, H * 0.74, W - m * 4, H * 0.26 - m * 2);
    triangle(c, m * 2 + H * 0.13, H * 0.74 + (H * 0.26 - m * 2) / 2 + H * 0.01, H * 0.17);
    block(c, [{ t: s.l3, s: 1 }], m * 3 + H * 0.26, H * 0.74 + m * 0.5, W - m * 5 - H * 0.26, H * 0.26 - m * 3);
  } else if (s.k === 'brand') {
    const m = brushed(c, W, H, 11);
    header(c, s, m * 3, m * 3, W - m * 6, (H - m * 6) * (s.lic ? 0.72 : 1));
    if (s.lic) text(c, 'CC BY-NC 4.0', W / 2, H - m * 3 - (H - m * 6) * 0.12, (H - m * 6) * 0.14, W - m * 8, { bold: false, color: '#26303a' });
  } else { c.fillStyle = '#f1f1ee'; c.fillRect(0, 0, W, H); }
  c.restore();
}

/* How a picture's surface takes the light: a plate is brushed metal, a sign or label painted */
export const picSurface = s => s.k === 'np' || s.k === 'brand' ? { r: 0.42, m: 0.35 } : { r: 0.58, m: 0 };
export const isSign = k => !!SIGNS[k];
