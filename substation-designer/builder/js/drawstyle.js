/* The drawing style: how the sheets are drawn, as distinct from what is designed. The standard the
   sheet follows, the language and units of its words and figures, the lettering, the line weights,
   the colours and what the sheet carries besides the drawing. It is part of the design (design.draw,
   model.js), so it travels with a saved file, the mini cache and Undo, and the Drawing style modal
   (ui/drawstyle.js) edits it.

   Every key here is optional. A design saved before the key existed has none of it and draws as
   the tool drew then: ISO rules, Australian English, metres, ISOCPEUR lettering in capitals,
   ISO 128 line weights, black with the conductors in blue. A key is stored only when it differs
   from that (cleanStyle), so an untouched design's JSON does not change.

   styleOf(design)    the whole style, every key resolved (a detail that follows the standard or
                      the language takes the standard's or the language's own when not set)
   cleanStyle(src, w) copies the style keys of a saved design onto w, dropping any bad value
   say(s, st)         a text as the sheet writes it: its words in the language, metric figures
                      in imperial where asked, the decimal marker, and the lettering's case
   len(), level(), dateText(), scaleText(), scalesFor()   figures written the style's way      */

import { words } from './drawwords.js';

export const LANGS = [
  ['en-AU', 'Australian English'],
  ['en-GB', 'British English'],
  ['en-US', 'American English'],
  ['id', 'Bahasa Indonesia'],
];

/* The standards a sheet can follow, and what each changes. A detail the reader sets keeps its
   own value; choosing a standard in the modal clears those, so the standard applies whole.
   family: ISO A sizes or ASME (ANSI) sizes. proj: the projection symbol in the title block.
   term: dimension line ends. dimText: figures along the dimension line, or always level.
   lvl: how a level is written. zorder: the order of the grid references in the border.
   pens: ISO 128's series of line weights, AS 1100.101's thin, medium and thick, or ASME Y14.2's
   two. dimu: metric dimensions in metres or millimetres. */
export const STANDARDS = {
  iso: { name: 'ISO', long: 'ISO 128, 129, 5457 and 7200', family: 'iso', proj: 'first', term: 'arrow', dimText: 'aligned', lvl: 'plus', zorder: 'iso', pens: 'iso', dimu: 'm',
    text: 'First angle, A sizes, filled arrows, figures along the dimension line, levels +12.500.' },
  as: { name: 'AS 1100', long: 'AS 1100.101 and 1100.301 (Australia)', family: 'iso', proj: 'third', term: 'arrow', dimText: 'aligned', lvl: 'rl', zorder: 'iso', pens: 'as', dimu: 'mm',
    text: 'Third angle, A sizes, dimensions in millimetres, levels as RL 12.500, three line weights.' },
  bs: { name: 'BS 8888', long: 'BS 8888 (United Kingdom)', family: 'iso', proj: 'first', term: 'arrow', dimText: 'aligned', lvl: 'plus', zorder: 'iso', pens: 'iso', dimu: 'mm',
    text: 'ISO rules as the UK applies them: first angle, A sizes, dimensions in millimetres.' },
  asme: { name: 'ASME Y14', long: 'ASME Y14.1, Y14.2 and Y14.5 (United States)', family: 'ansi', proj: 'third', term: 'narrow', dimText: 'horiz', lvl: 'el', zorder: 'asme', pens: 'asme', dimu: 'mm',
    text: 'Third angle, ANSI sizes, figures always level, two line weights, levels as EL. 12.500.' },
  sni: { name: 'SNI', long: 'SNI ISO 128, 5457 and 7200 (Indonesia)', family: 'iso', proj: 'first', term: 'arrow', dimText: 'aligned', lvl: 'plus', zorder: 'iso', pens: 'iso', dimu: 'mm',
    text: 'ISO rules as Indonesia adopts them: first angle, A sizes, dimensions in millimetres.' },
};
// The details a standard sets (and a language: the decimal marker and the date)
export const STD_KEYS = ['term', 'dimText', 'lvl', 'proj', 'zorder', 'pens', 'dimu'];
export const LANG_KEYS = ['dec', 'date'];

export const CHOICES = {
  std: Object.entries(STANDARDS).map(([k, s]) => [k, s.long]),
  lang: LANGS,
  units: [['metric', 'Metric'], ['imperial', 'Imperial, feet and inches']],
  dimu: [['m', 'Metres, 12.50'], ['mm', 'Millimetres, 12500']],
  dec: [['.', 'Point, 12.50'], [',', 'Comma, 12,50']],
  date: [['dmon', '19 Dec 2026'], ['dmy', '19/12/2026'], ['mdy', '12/19/2026'], ['iso', '2026-12-19 (ISO 8601)']],
  term: [['arrow', 'Filled arrow'], ['narrow', 'Narrow filled arrow (3:1)'], ['open', 'Open arrow'], ['tick', 'Oblique tick'], ['dot', 'Dot']],
  dimText: [['aligned', 'Along the line (ISO 129)'], ['horiz', 'Always level (unidirectional)']],
  lvl: [['plus', '+12.500, FGL ±0.000'], ['rl', 'RL 12.500'], ['el', 'EL. 12.500']],
  proj: [['first', 'First angle'], ['third', 'Third angle']],
  zorder: [['iso', 'Letters down, numbers across (ISO 5457)'], ['asme', 'Numbered from the right, lettered from the bottom (ASME Y14.1)']],
  pens: [['iso', 'ISO 128 series, 0.13 to 0.7 mm'], ['as', 'Thin, medium and thick, 0.25, 0.35 and 0.5 mm (AS 1100.101)'], ['asme', 'Two weights, 0.3 and 0.6 mm (ASME Y14.2)']],
  case: [['upper', 'Capitals (ISO 3098, AS 1100)'], ['mixed', 'As written']],
  tsize: [[1, 'Standard, 2.5 mm notes on A1'], [1.2, 'Larger, 3 mm notes'], [1.4, 'One size up, 3.5 mm notes']],
  lw: [[0.7, 'Fine'], [1, 'Standard'], [1.4, 'Bold']],
  phases: [['L', 'L1, L2, L3 (IEC)'], ['RWB', 'R, W, B: red, white, blue (Australia)'], ['RST', 'R, S, T (PLN)'], ['ABC', 'A, B, C (North America)']],
  screen: [['theme', 'Follow the day and night theme'], ['paper', 'In the sheet’s own colours']],
};

/* Lettering. w is how wide the font sets a line against the Arial the sheet measures with, so
   wrapping and label spacing follow the font. ISOCPEUR and osifont are the ISO 3098 technical
   lettering CAD programs carry; a computer without them takes the next font in the list. */
export const FONTS = {
  iso: { name: 'Technical, ISOCPEUR or osifont (ISO 3098)', css: 'ISOCPEUR, osifont, Arial, Helvetica, sans-serif', w: 1 },
  arial: { name: 'Arial', css: 'Arial, Helvetica, sans-serif', w: 1 },
  calibri: { name: 'Calibri', css: 'Calibri, Carlito, \'Segoe UI\', Arial, sans-serif', w: 0.92 },
  verdana: { name: 'Verdana, wide and open', css: 'Verdana, Geneva, \'DejaVu Sans\', sans-serif', w: 1.18 },
  dm: { name: 'DM Sans, this site’s font', css: '\'DM Sans\', Arial, Helvetica, sans-serif', w: 1 },
  times: { name: 'Times New Roman, a serif', css: '\'Times New Roman\', Times, serif', w: 0.95 },
  mono: { name: 'Courier New, monospaced', css: '\'Courier New\', Courier, monospace', w: 1.12 },
};

/* Colours of a printed sheet. ink is every outline and word; the greys and light fills of the
   sheet are mixed from ink and paper, so any pair works, a dark paper too. */
export const COLOR_KEYS = ['paper', 'ink', 'cond', 'cable', 'earth', 'safe', 'rs', 'hit'];
export const PALETTES = {
  std: { name: 'Standard', paper: '#FFFFFF', ink: '#111111', cond: '#173F8A', cable: '#5A3B16', earth: '#1A7A3A', safe: '#B45309', rs: '#1F7F63', hit: '#C6382F' },
  mono: { name: 'Black and white', paper: '#FFFFFF', ink: '#000000', cond: '#000000', cable: '#000000', earth: '#000000', safe: '#000000', rs: '#000000', hit: '#000000' },
  vivid: { name: 'Strong colours', paper: '#FFFFFF', ink: '#111111', cond: '#0057B8', cable: '#8A4B0F', earth: '#138A36', safe: '#D97706', rs: '#0E9F6E', hit: '#E02424' },
  blue: { name: 'Blueprint', paper: '#123A6B', ink: '#F4F8FC', cond: '#A8D8FF', cable: '#FFD39A', earth: '#A6EFC0', safe: '#FFC069', rs: '#8DEBD0', hit: '#FF8A80' },
};

/* What the sheet carries besides the drawing, each on unless turned off (stored as false) */
export const SHOW_KEYS = ['zones', 'north', 'sbar', 'legend', 'notes', 'ctab', 'etab', 'kplan', 'refs', 'revs'];

/* Starting points: a whole look in one click. Each sets the standard, the language, the units,
   the lettering, the weights, the colours and the phase names, and clears the details so they
   follow the standard and the language. What is shown, the sheet and the scale stay as they are. */
export const TEMPLATES = [
  { id: 'abt', name: 'Adjie Brotools', desc: 'ISO rules, Australian English, metres, technical capitals', style: {} },
  { id: 'au', name: 'Australia', desc: 'AS 1100, millimetres, RL levels, R W B phases', style: { std: 'as', phases: 'RWB' } },
  { id: 'uk', name: 'United Kingdom', desc: 'BS 8888, British English, millimetres, L1 L2 L3 phases', style: { std: 'bs', lang: 'en-GB' } },
  { id: 'us', name: 'United States', desc: 'ASME Y14, American English, feet and inches, ANSI sizes, A B C phases', style: { std: 'asme', lang: 'en-US', units: 'imperial', phases: 'ABC' } },
  { id: 'pln', name: 'Indonesia, PLN', desc: 'SNI, Bahasa Indonesia, millimetres, decimal comma, R S T phases', style: { std: 'sni', lang: 'id', phases: 'RST' } },
  { id: 'half', name: 'Half-size prints', desc: 'Text a size up and bolder lines, so an A1 printed on A3 still reads', style: { tsize: 1.4, lw: 1.4 } },
];
export const DEFAULT_TEMPLATE = 'abt';
// The keys a template sets or clears
export const LOOK_KEYS = ['std', 'lang', 'units', 'font', 'case', 'tsize', 'lw', 'pal', 'col', 'phases'].concat(STD_KEYS, LANG_KEYS);

const BASE = { std: 'iso', lang: 'en-AU', units: 'metric', font: 'iso', case: 'upper', tsize: 1, lw: 1, pal: 'std', phases: 'L', screen: 'theme' };
const valid = (k, v) => k === 'tsize' || k === 'lw' ? CHOICES[k].some(c => c[0] === +v) : !!CHOICES[k] && CHOICES[k].some(c => c[0] === v);
export const hexColor = v => { const m = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i.exec(String(v || '').trim()); if (!m) return null; let h = m[1]; if (h.length === 3) h = h.split('').map(c => c + c).join(''); return '#' + h.toUpperCase(); };

/* The style keys of a saved design onto w (a design's draw, already holding the older keys).
   A bad or unknown value is left out, so the key takes its default. */
export function cleanStyle(src, w) {
  if (!src || typeof src !== 'object') return w;
  for (const k of ['std', 'lang', 'units', 'font', 'case', 'screen'].concat(STD_KEYS, LANG_KEYS)) {
    const ok = k === 'font' ? !!FONTS[src[k]] : valid(k, src[k]);
    if (ok && src[k] !== BASE[k]) w[k] = src[k];
  }
  for (const k of ['tsize', 'lw']) if (valid(k, src[k]) && +src[k] !== 1) w[k] = +src[k];
  if (src.pal === 'custom' && src.col && typeof src.col === 'object') {
    const col = {};
    for (const k of COLOR_KEYS) col[k] = hexColor(src.col[k]) || PALETTES.std[k];
    w.pal = 'custom'; w.col = col;
  } else if (PALETTES[src.pal] && src.pal !== 'std') w.pal = src.pal;
  for (const k of SHOW_KEYS) if (src[k] === false) w[k] = false;
  return w;
}

/* The whole style of a design, every key resolved */
const cache = new WeakMap();
export function styleOf(d) {
  const w = (d && d.draw) || {};
  let st = cache.get(w);
  if (st && st._sig === sig(w)) return st;
  st = Object.assign({}, BASE);
  for (const k of ['std', 'lang', 'units', 'case', 'screen']) if (valid(k, w[k])) st[k] = w[k];
  if (FONTS[w.font]) st.font = w.font;
  for (const k of ['tsize', 'lw']) if (valid(k, w[k])) st[k] = +w[k];
  if (valid('phases', w.phases)) st.phases = w.phases;
  const S = STANDARDS[st.std];
  for (const k of STD_KEYS) st[k] = valid(k, w[k]) ? w[k] : S[k];
  st.dec = valid('dec', w.dec) ? w.dec : st.lang === 'id' ? ',' : '.';
  st.date = valid('date', w.date) ? w.date : st.lang === 'en-US' ? 'mdy' : 'dmon';
  st.family = S.family;
  st.pal = w.pal === 'custom' && w.col ? 'custom' : PALETTES[w.pal] ? w.pal : 'std';
  st.col = Object.assign({}, PALETTES.std, st.pal === 'custom' ? w.col : PALETTES[st.pal]);
  delete st.col.name;
  for (const k of SHOW_KEYS) st[k] = w[k] !== false;
  st.fontCss = FONTS[st.font].css;
  st.fw = FONTS[st.font].w;
  st._sig = sig(w);
  cache.set(w, st);
  return st;
}
const sig = w => JSON.stringify(w);

// The look keys of a style as a design stores them (for matching a template)
export function lookOf(w) {
  const o = {};
  for (const k of LOOK_KEYS) if (w && w[k] !== undefined && !(k === 'phases' && w[k] === 'L')) o[k] = w[k];
  return o;
}
export function matchTemplate(w) {
  const look = JSON.stringify(sorted(lookOf(w)));
  return TEMPLATES.find(t => JSON.stringify(sorted(t.style)) === look) || null;
}
const sorted = o => Object.keys(o).sort().reduce((a, k) => { a[k] = o[k]; return a; }, {});
// The draw object with a template's look: every look key cleared, then the template's set
export function withTemplate(w, id) {
  const t = TEMPLATES.find(x => x.id === id) || TEMPLATES[0];
  const out = Object.assign({}, w);
  for (const k of LOOK_KEYS) delete out[k];
  Object.assign(out, t.style);
  out.sheet = sheetFor(t.style.std || 'iso', w.sheet);
  return out;
}
// A sheet in the size family of a standard: A1 becomes ANSI D and back, auto stays auto
const PAIR = { A0: 'E', A1: 'D', A2: 'C', A3: 'B' };
export function sheetFor(std, sheet) {
  const ansi = (STANDARDS[std] || STANDARDS.iso).family === 'ansi';
  if (!sheet || sheet === 'auto') return 'auto';
  if (ansi && PAIR[sheet]) return PAIR[sheet];
  if (!ansi) { const a = Object.keys(PAIR).find(k => PAIR[k] === sheet); if (a) return a; }
  return sheet;
}
export const sheetLabel = k => /^[A-E]$/.test(k) && k !== 'A' ? 'ANSI ' + k : k;

// A short name for the style: its template's, else what sets it apart
export function styleName(w) {
  const t = matchTemplate(w);
  if (t) return t.name;
  const st = styleOf({ draw: w });
  return [STANDARDS[st.std].name, (LANGS.find(l => l[0] === st.lang) || [])[1], st.units === 'imperial' ? 'feet and inches' : st.dimu === 'mm' ? 'millimetres' : 'metres'].join(', ');
}

/* ---- Figures ------------------------------------------------------------------------------- */
const M_PER_IN = 0.0254;
// Feet and inches: to the inch from a foot up, under a foot to a tenth of an inch
export function ftin(m) {
  const neg = m < 0, inch = Math.abs(m) / M_PER_IN;
  if (inch < 11.95) return (neg ? '-' : '') + (Math.round(inch * 10) / 10) + '"';
  let ft = Math.floor(Math.round(inch) / 12), i = Math.round(inch) - ft * 12;
  return (neg ? '-' : '') + ft + '\'-' + i + '"';
}
// A dimension's figure: metres to two places, millimetres whole, or feet and inches. Figures come
// out with a decimal point; say() turns it into the style's marker when the text is written.
export function len(m, st) {
  if (st && st.units === 'imperial') return ftin(m);
  if (st && st.dimu === 'mm') return String(Math.round(m * 1000));
  return (Math.round(m * 100) / 100).toFixed(2);
}
// A level above finished ground: +12.500, RL 12.500 or EL. 12.500 (feet and inches in imperial)
export function level(v, st, zero = false) {
  const imp = st && st.units === 'imperial', a = Math.abs(v), body = imp ? ftin(a) : a.toFixed(3);
  const kind = (st && st.lvl) || 'plus';
  if (kind === 'rl') return 'RL ' + (v < 0 ? '-' : '') + body;
  if (kind === 'el') return 'EL. ' + (v < 0 ? '-' : '') + body;
  return (zero && !v ? '±' : v >= 0 ? '+' : '-') + body;
}
const MONTHS = {
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  id: ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'],
};
export function dateText(iso, st) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
  if (!m) return iso || '–';
  const f = (st && st.date) || 'dmon';
  if (f === 'iso') return m[0];
  if (f === 'dmy') return m[3] + '/' + m[2] + '/' + m[1];
  if (f === 'mdy') return m[2] + '/' + m[3] + '/' + m[1];
  return +m[3] + ' ' + MONTHS[st && st.lang === 'id' ? 'id' : 'en'][+m[2] - 1] + ' ' + m[1];
}
/* The scales a sheet takes. Metric: ISO 5455's recommended scales (1:20, 1:50, 1:100, 1:200,
   1:500, 1:1000, 1:2000, 1:5000) with 1:25, 1:250, 1:1250 and 1:2500 between them, the scales
   ISO 5455 allows only "in exceptional cases" (here, a view that overfills the sheet at the
   recommended scale above it, which would otherwise drop to the one below). Imperial: the US
   engineer's (1" = 10', 20' ...) and architect's (1/8" = 1'-0") scales as ratios. inside: a
   switchroom, drawn as buildings are. */
export const SCALES_METRIC = [50, 100, 200, 250, 500, 1000, 1250, 2000, 2500, 5000];
export const SCALES_IMPERIAL = [96, 120, 192, 240, 360, 480, 600, 720, 1200, 2400, 4800];
export function scalesFor(st, inside = false) {
  if (st && st.units === 'imperial') return inside ? [24, 48].concat(SCALES_IMPERIAL) : SCALES_IMPERIAL;
  return inside ? [20, 25].concat(SCALES_METRIC) : SCALES_METRIC;
}
// The largest scales an A1 (or ANSI D) sheet goes down to before the set steps up a size
export const limits = st => st && st.units === 'imperial' ? { plan: 480, sec: 240 } : { plan: 500, sec: 250 };
const ARCH = { 12: '1"', 16: '3/4"', 24: '1/2"', 32: '3/8"', 48: '1/4"', 64: '3/16"', 96: '1/8"', 192: '1/16"' };
export function scaleText(scale, st) {
  if (!(scale > 0)) return 'NTS';
  if (!(st && st.units === 'imperial')) return '1:' + scale;
  if (ARCH[scale]) return ARCH[scale] + ' = 1\'-0"';
  if (scale % 12 === 0) return '1" = ' + scale / 12 + '\'-0"';
  return '1:' + scale;
}

/* ---- Words --------------------------------------------------------------------------------- */
/* Lettering is upper case (ISO 3098, AS 1100.101). Unit symbols and the symbols of quantities
   keep their case (kV, mm, Um), or the drawing would say a megavolt-ampere is a milli-anything. */
const UNIT = { KV: 'kV', MM: 'mm', KA: 'kA', HZ: 'Hz', M: 'm', S: 's', KN: 'kN', KG: 'kg', KM: 'km', MW: 'MW', MVA: 'MVA', MVAR: 'MVAr', A: 'A', FT: 'ft', MI: 'mi' };
const KEEP = /\b(Um|Ur|Ik|Ir|Irf|tk|ph|Ik''|kV|kA|mm|Hz|kVA|MVAr|mH|pF)\b/g;
export function caps(s) {
  s = String(s == null ? '' : s);
  const keep = [];
  let t = s.replace(KEEP, m => { keep.push(m); return '\u0001' + (keep.length - 1) + '\u0001'; });
  // (a one-letter unit only after a space: 1 s is a second, an accuracy class 0.2S is not)
  t = t.toUpperCase().replace(/(\d(?:[.,]\d+)?\s?)(KV|MM|KA|HZ|KN|KG|KM|MVAR|FT|MI)(?![A-Za-z0-9])|(\d(?:[.,]\d+)?\s)(M|S|A)(?![A-Za-z0-9])/g, (m, a, u, a2, u2) => u ? a + UNIT[u] : a2 + UNIT[u2]);
  return t.replace(/\u0001(\d+)\u0001/g, (m, i) => keep[+i]);
}
// Metric figures in a text, in imperial: lengths to feet and inches, areas to square feet
const imperial = s => s.replace(/(\d[\d,]*(?:\.\d+)?)\s?(mm|m²|m2|km|m)(?![A-Za-z0-9²])/g, (all, n, u) => {
  const v = +n.replace(/,/g, '');
  if (!isFinite(v)) return all;
  if (u === 'mm') return ftin(v / 1000);
  if (u === 'km') return (Math.round(v * 0.621371 * 100) / 100) + ' mi';
  if (u === 'm²' || u === 'm2') return Math.round(v * 10.7639).toLocaleString('en') + ' ft²';
  return ftin(v);
});
// The decimal comma: 12.5 becomes 12,5 and a thousands comma a point (Indonesian) or a thin space.
// A figure run on from letters (IEEE C37.2, 5P20) is a name, not a number, and is left alone, and
// so is the number of a standard and its clause (AS 1100.101, SPLN T5.001, IEC 61936-1 7.2).
const STD_REF = /\b(?:AS\/NZS|AS|IEC|IEEE|ISO|BS|EN|SNI|ANSI|ASME|SPLN|NFPA|NEMA)\s[A-Z]?\d[\w.\-\/:]*(?:\s(?:clause\s|klausul\s)?\d+(?:\.\d+)+(?!\s?[A-Za-z]))?/g;
const decimalComma = (s, st) => {
  const keep = [];
  return s.replace(STD_REF, m => { keep.push(m); return '\u0003' + (keep.length - 1) + '\u0003'; })
    .replace(/(\d),(?=\d{3}(?!\d))/g, '$1\u0002')
    .replace(/(?<![A-Za-z][\w.]*)(\d)\.(\d)/g, '$1,$2')
    .replace(/\u0002/g, st.lang === 'id' ? '.' : '\u2009')
    .replace(/\u0003(\d+)\u0003/g, (m, i) => keep[+i]);
};
// All in capitals, the unit symbols aside (=A01 FEEDER 1, 132 kV BUS SECTION 1)
const isUpper = s => { const r = s.replace(/\b(kV|kA|mm|Hz|kVA|MVAr|mH|pF|Um|Ur)\b/g, ''); return /[A-Z]{2}/.test(r) && !/[a-z]/.test(r); };
// For the audit of the drawings' words (_audit/drawstyle.mjs): every text say() is given, while set
let COLLECT = null;
export function collectWords(set) { COLLECT = set || null; }
export function say(s, st) {
  let t = String(s == null ? '' : s);
  if (COLLECT) COLLECT.add(t);
  if (!st) return caps(t);
  if (st.lang === 'id') {
    // (a label the sheet writes in capitals keeps them in Indonesian)
    const up = isUpper(t);
    t = words(t, 'id');
    if (up) t = caps(t);
  } else if (st.lang !== 'en-AU') t = words(t, st.lang);
  if (st.units === 'imperial') t = imperial(t);
  if (st.dec === ',') t = decimalComma(t, st);
  return st.case === 'mixed' ? t : caps(t);
}

/* ---- Lines and colours ---------------------------------------------------------------------- */
// A printed line weight (mm) in the style's pens: ASME's two weights, then the weight factor
export function pen(w, st) {
  let v = +w;
  // (the key plan's hairlines and the sphere's marks are left at their own weight)
  if (st && st.pens === 'asme' && v >= 0.1 && v <= 0.7) v = v < 0.3 ? 0.3 : 0.6;
  // AS 1100.101: no line under 0.18 mm, and "desirable to restrict line thickness to two on any one
  // drawing", a medium line allowed in electrical drawings: thin, medium and thick (the frame's
  // 0.7 mm is a format line, Table 2.6, and stays)
  if (st && st.pens === 'as' && v >= 0.1 && v < 0.7) v = v < 0.3 ? 0.25 : v < 0.45 ? 0.35 : 0.5;
  if (st && st.lw !== 1) v *= st.lw;
  return Math.round(v * 1000) / 1000;
}
const hex2 = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
export function mix(a, b, t) {   // a towards b by t
  const A = hex2(a), B = hex2(b);
  return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('');
}
// The colour standing for a grey of the standard sheet (ink #111 on white): the same share of ink on this paper
export function greyOf(g, col) {
  const lv = parseInt(g.slice(1, 3), 16);
  return mix(col.paper, col.ink, Math.max(0, Math.min(1, (255 - lv) / (255 - 17))));
}
export const isStdColors = st => st.pal === 'std';
