/* A maker's list: a CSV file or pasted cells to rows, and a row to a cable the engine can solve.

   A row, as it is kept in a design (what the list leaves out is absent):
   { name, maker, metal: 'cu'|'al', size (mm2), kv, cores, dcon (mm), shape, ins (mm), dins (mm over the insulation),
     screen (mm2 of copper wires), tape (mm of copper tape), sheath: 'al'|'pb'|'cu'|'cal', sheathT (mm), foil (mm),
     jacket (mm), od (mm), kg (per metre), r20 (ohm/km), price (per metre), amp (the maker's own rating) } */

import { layers, fillCable, usualD } from './cable.js';
import { r20 } from './materials.js';
import { weight } from './cost.js';
import { insByStd, insByStress, HV, FOIL, SEGMENT } from './bespoke.js';

export const MOST = 500;
/* [key, name on the screen, heading in the template and in a downloaded list, unit]. The first ten make the template. */
export const COLUMNS = [
  ['name', 'Name', 'name', ''], ['metal', 'Conductor metal', 'metal', ''], ['size', 'Size and screen', 'size_mm2', 'mm²'], ['kv', 'Rated voltage', 'voltage_kv', 'kV'], ['dcon', 'Conductor diameter', 'conductor_d_mm', 'mm'],
  ['ins', 'Insulation thickness', 'insulation_mm', 'mm'], ['screen', 'Screen area', 'screen_mm2', 'mm²'], ['od', 'Overall diameter', 'overall_d_mm', 'mm'], ['kg', 'Weight', 'weight_kg_km', 'kg/km'], ['price', 'Price per metre', 'price_per_m', ''],
  ['maker', 'Maker', 'maker', ''], ['cores', 'Cores', 'cores', ''], ['shape', 'Conductor construction', 'conductor_shape', ''], ['dins', 'Diameter over insulation', 'over_insulation_d_mm', 'mm'], ['tape', 'Screen tape', 'screen_tape_mm', 'mm'],
  ['sheath', 'Sheath metal', 'sheath_metal', ''], ['sheathT', 'Sheath thickness', 'sheath_mm', 'mm'], ['foil', 'Aluminium foil', 'foil_mm', 'mm'], ['jacket', 'Jacket thickness', 'jacket_mm', 'mm'], ['r20', 'DC resistance', 'dc_ohm_km', 'Ω/km'], ['amp', "Maker's ampacity", 'maker_ampacity_a', 'A']
];
const TEXT = ['name', 'maker', 'metal', 'shape', 'sheath'], HEAD = Object.fromEntries(COLUMNS.map(([k, , h]) => [h, k]));
export const TEMPLATE = COLUMNS.slice(0, 10).map(c => c[2]).join(',') + '\r\nABB 630 Al,Al,630,132,29.8,15,95,76.5,5800,\r\nABB 800 Al,Al,800,132,33.7,15,95,81.2,6600,\r\n';

/* ---- 1. Text to cells ---- RFC 4180, and what a spreadsheet writes outside English */
export function cells(text) {
  text = String(text).replace(/^\ufeff/, '').replace(/\r\n?/g, '\n'); const lines = text.split('\n').slice(0, 12);
  const count = d => { const n = lines.map(l => { let q = false, c = 0; for (const ch of l) { if (ch === '"') q = !q; else if (ch === d && !q) c++; } return c; }).filter(Boolean); return n.length ? Math.min(...n) * n.length : 0; };
  const sep = [';', '\t', ',', '|'].map(d => [d, count(d)]).sort((a, b) => b[1] - a[1])[0][0], out = []; let r = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]; if (q) { if (c !== '"') f += c; else if (text[i + 1] === '"') { f += '"'; i++; } else q = false; continue; }
    if (c === '"' && !f.trim()) { q = true; f = ''; } else if (c === sep) { r.push(f.trim()); f = ''; } else if (c === '\n') { r.push(f.trim()); out.push(r); r = []; f = ''; } else f += c;
  }
  if (f || r.length) { r.push(f.trim()); out.push(r); } return { sep, rows: out.filter(l => l.some(Boolean)) };
}

/* ---- 2. Which column is what ---- in this order: the first heading that fits is taken */
const WORDS = [
  ['price', /price|cost|harga|usd|idr|\baud\b|eur/i], ['-', /(ac|a\.c\.).*(res|r\b)|\br.*90|90 ?°/i], ['r20', /(dc|d\.c\.).*(res|\br\b)|\br\b.*20|resist|tahanan/i],
  ['sheathT', /(lead|alumin\w*|metal\w*|copper|corrugated).*sheath.*(thick|mm)|thick.*(lead|alumin\w*|metal\w*|copper).*sheath/i], ['sheath', /sheath.*(metal|material|type)|(metal|material|type).*sheath/i], ['foil', /\bfoil|laminat/i],
  ['amp', /rating|ampacity|current.*(ground|buried)|buried|ground/i], ['-', /short.?circuit|\bs\.?c\.?\b|\bkA\b/i], ['kg', /weight|mass|berat|kg/i],
  ['screen', /screen.*(area|cross|mm)|(area|cross).*screen|^screen$|pelindung|tabir/i], ['ins', /insul.*thick|thick.*insul|tebal.*isol/i], ['jacket', /(sheath|jacket|oversheath|selubung).*thick|thick.*(sheath|jacket)|tebal.*selubung/i],
  ['dins', /(diam|ø).*insul|insul.*(diam|ø)/i], ['dcon', /(diam|ø).*(cond|pengh)|(cond|pengh).*(diam|ø)/i], ['od', /(overall|outer|external|outside|luar).*(diam|ø|dia)|(diam|ø).*(overall|outer|external|luar)|\bo\.?d\.?\b/i],
  ['shape', /construction|milliken|segment|konstruksi/i], ['cores', /cores|inti/i], ['kv', /\bk ?v\b|voltage|tegangan/i], ['metal', /conductor$|conductor material|metal|material|bahan/i],
  ['size', /cross.?section|nominal.*(area|size)|\bsize\b|area|luas|penampang|mm²|mm2|sqmm/i], ['maker', /maker|manufacturer|pabrik/i], ['name', /name|part|code|type|nama|kode/i]];
const isNum = s => /^[~≈<≤-]?\s*[\d.,]+$/.test(s) && /\d/.test(s), sized = s => isNum(s) || /^\d+\s*[x×]\s*\d/.test(s);
export function columns(R) {
  // the first row that is at least half numbers starts the data; the heading is the line above it, or the two lines
  const at = R.findIndex(r => r.filter(sized).length >= Math.max(2, r.filter(Boolean).length * 0.5)); if (at < 0) return { head: [], map: {}, data: [] };
  const own = at > 0 && R[at - 1].filter(Boolean).every(h => h.toLowerCase() in HEAD), H = own ? [R[at - 1]] : R.slice(Math.max(0, at - 2), at).filter(r => r.filter(Boolean).length > 1), n = Math.max(...R.slice(at).map(r => r.length)), map = {};
  const head = Array.from({ length: n }, (_, i) => H.map(r => r[i] || '').filter(Boolean).join(' ')); if (own) head.forEach((h, i) => { if (h) map[HEAD[h.toLowerCase()]] = i; });
  else { const used = new Set(); for (const [k, re] of WORDS) { const i = head.findIndex((t, j) => !used.has(j) && re.test(t)); if (i < 0) continue; used.add(i); if (k !== '-') map[k] = i; } }
  return { head, map, data: R.slice(at) };
}

/* ---- 3. Numbers, whatever the country ---- */
/* What a column says of itself: its decimal sign, and whether its dots or commas part thousands */
function signs(col) {
  const t = col.map(s => String(s ?? '').replace(/[^\d.,-]/g, '')), both = t.filter(s => s.includes('.') && s.includes(',')), dot = t.filter(s => s.includes('.') && !s.includes(',')), com = t.filter(s => s.includes(',') && !s.includes('.'));
  const three = (l, c) => l.length > 0 && l.every(s => new RegExp(`^-?[1-9]\\d{0,2}(\\${c}\\d{3})+$`).test(s)), many = l => l.some(s => s.split('.').length > 2);
  return { dec: both.length ? (both[0].lastIndexOf(',') > both[0].lastIndexOf('.') ? ',' : '.') : com.length && !three(com, ',') || many(dot) ? ',' : '.', dot: three(dot, '.'), com: three(com, ',') };
}
function num(s, dec, thousands) { s = String(s ?? '').replace(/[^\d.,eE-]/g, ''); if (!/\d/.test(s)) return null; s = thousands ? s.replace(/[.,]/g, '') : dec === ',' ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, ''); const v = parseFloat(s); return Number.isFinite(v) ? v : null; }

/* ---- 4. A file to rows ----
   set, for the whole list: { kv, metal, cores, foil, tape, seg (Milliken from this size up), maker, map: { key: column or null } }.
   Returns { rows, bad: { row number: why }, sep, dec, head, map, cut } or { error }. Rows are counted from 1. */
const METAL = s => /alumin|\bal\b|^al/i.test(s) ? 'al' : /cu|copper|tembaga/i.test(s) ? 'cu' : /lead|\bpb\b|timbal/i.test(s) ? 'pb' : null;
const SHAPE = s => /milliken|segment/i.test(s) ? 'milliken' : /solid|pejal/i.test(s) ? 'solid' : /compact/i.test(s) ? 'compact' : /strand|round|pilin/i.test(s) ? 'stranded' : null;
export function read(text, set = {}) {
  if (/^PK\u0003\u0004|^\u00d0\u00cf/.test(text)) return { error: 'excel' }; const { sep, rows: R } = cells(text); if (!R.length) return { error: 'empty' };
  const { head, map: found, data } = columns(R); if (!data.length) return { error: 'numbers' }; const map = Object.fromEntries(Object.entries({ ...found, ...set.map }).filter(([, i]) => i !== null && i !== undefined)); if (map.size === undefined) return { error: 'size', sep, head, map };
  const col = Object.fromEntries(Object.entries(map).map(([k, i]) => [k, data.map(r => r[i] ?? '')])), said = Object.fromEntries(Object.entries(col).filter(([k]) => !TEXT.includes(k)).map(([k, c]) => [k, signs(c)]));
  // a file writes its decimals one way: the columns that leave no doubt settle the rest
  const dec = Object.entries(said).some(([k, v]) => k !== 'screen' && k !== 'size' && v.dec === ',') ? ',' : '.';
  const val = (k, j) => { const c = said[k]; if (!c) return null; const th = ['kg', 'price', 'amp'].includes(k) && (dec === ',' ? c.dot || c.com : c.com); return num(col[k][j], dec, th && /[.,]/.test(col[k][j])); }, unit = map.kg === undefined ? '' : head[map.kg] || '';
  const rows = data.slice(0, MOST).map((_, j) => {
    const o = {}, put = (k, v) => { if (v !== null && v !== undefined && v !== '' && !(k in o)) o[k] = v; }, at = k => col[k]?.[j] ?? '';
    put('name', at('name')); put('maker', at('maker')); put('metal', METAL(at('metal'))); for (const k of ['price', 'r20', 'amp', 'ins', 'jacket', 'dins', 'dcon', 'od', 'cores', 'kv', 'kg', 'tape', 'foil', 'sheathT']) put(k, val(k, j)); put('shape', SHAPE(at('shape')));
    put('sheath', /corrug/i.test(at('sheath')) ? 'cal' : METAL(at('sheath'))); if (o.sheathT > 0) put('sheath', METAL(head[map.sheathT] || ''));
    // "1x150/25": one core, 150 mm² and a 25 mm² screen
    const p = /^\s*-?[\d.,]/.test(at('size')) ? at('size').split(/[x×]/) : [''], m = /(-?[\d.,]+)\s*(?:\/\s*([\d.,]+))?/.exec(p[p.length - 1]); if (m) { put('size', num(m[1], dec)); put('screen', num(m[2], dec)); } if (p.length > 1) put('cores', num(p[p.length - 2], dec)); const s = /[\d.,]+/.exec(at('screen')); if (s) put('screen', num(s[0], dec));
    if (o.kg && (/kg\W*_?km/i.test(unit) || !/kg\W*_?m\b/i.test(unit) && o.kg > 60)) o.kg = +(o.kg / 1000).toPrecision(12);
    for (const k of ['kv', 'metal', 'cores', 'foil', 'tape', 'maker']) put(k, set[k]); if (set.seg && o.size >= set.seg) put('shape', 'milliken');
    if (!o.metal && o.r20 && o.size) o.metal = near('cu', o) < near('al', o) ? 'cu' : 'al'; return o;   // the resistance tells the metal
  });
  const bad = {}; rows.forEach((o, i) => { const w = wrong(o); if (w) bad[i + 1] = w; }); return { rows, bad, sep, dec, head, map, cut: Math.max(0, data.length - MOST) };
}
const near = (m, o) => Math.abs(Math.log(o.r20 / r20(m, o.size)));

/* Why no cable can be built from a row, or null */
const f1 = v => String(+(+v).toFixed(1));
export function wrong(o) {
  const n = k => o[k] === undefined || o[k] === null, out = (k, a, b) => !n(k) && !(o[k] >= a && o[k] <= b);
  if (n('size')) return 'No size.'; if (out('size', 1, 4000)) return `A size of ${f1(o.size)} mm² is outside 1 to 4,000 mm².`; if (o.metal !== 'cu' && o.metal !== 'al') return 'No conductor metal.'; if (n('kv')) return 'No rated voltage.'; if (out('kv', 0.1, 800)) return `A voltage of ${f1(o.kv)} kV is outside 0.1 to 800 kV.`;
  for (const [k, a, b, t] of [['cores', 1, 4, 'number of cores'], ['dcon', 0.8, 120, 'conductor diameter'], ['ins', 0.3, 50, 'insulation'], ['dins', 1, 300, 'diameter over insulation'], ['screen', 0, 1000, 'screen area'], ['tape', 0, 3, 'screen tape'], ['sheathT', 0, 12, 'sheath'], ['foil', 0, 3, 'foil'], ['jacket', 0, 20, 'jacket'], ['od', 2, 400, 'overall diameter'], ['kg', 0.01, 200, 'weight'], ['r20', 1e-4, 50, 'resistance']]) if (out(k, a, b)) return `The ${t}, ${+(+o[k]).toPrecision(4)}, is out of range.`;
  if (!n('price') && !(o.price > 0)) return 'A price has to be above zero.'; if (!n('dcon') && o.size > Math.PI / 4 * o.dcon ** 2 * 1.002) return `${f1(o.size)} mm² does not fit in a ${f1(o.dcon)} mm conductor.`;
  const d = o.dcon || usualD({ con: { shape: 'compact', area: o.size } }), core = o.dins || d + 2 * (o.ins || 0); if (!n('dins') && o.dins <= d) return 'The insulation ends inside the conductor.'; if ((o.cores || 1) < 2 && !n('od') && o.od <= core) return `The layers alone are wider than ${f1(o.od)} mm.`; return null;
}

/* ---- 5. A row to a cable ---- what the row says, then the standard, then what makes the layers add up to the listed diameter.
   Returns { cable, raw (mm, before the fit), De, kg, filled: { key: value } (what the tool put in), notes } */
export function build(o, { jacket = 'pe' } = {}) {
  const filled = {}, hv = o.kv > HV, shape = o.shape || (o.metal === 'cu' && o.size >= SEGMENT ? 'milliken' : hv ? 'stranded' : 'compact'), none = { type: 'none' };
  const c = fillCable({ name: o.name || `${o.size} mm² ${o.metal === 'cu' ? 'Cu' : 'Al'}`, cores: o.cores || 1, U: o.kv, con: { mat: o.metal, area: o.size, shape, d: 0 }, cs: { t: hv ? 1.5 : 0.6 }, is: { t: hv ? 1.3 : 0.6 }, ms: none, sh: none, arm: none, jk: { mat: jacket, t: 2 } }); if (!o.shape) filled.shape = shape;
  c.con.d = o.dcon || (filled.dcon = usualD(c)); if (o.r20 && Math.abs(o.r20 / r20(o.metal, o.size) - 1) > 0.005) c.con.r20 = o.r20; if (!o.r20) filled.r20 = r20(o.metal, o.size);
  // the insulation: as listed; from the diameter over it; IEC 60502-2; the electric stress
  const std = insByStd(o.kv, o.size), by = o.dins ? (o.dins - c.con.d) / 2 : null; c.ins.t = o.ins || (filled.ins = by ? (std && Math.abs(by - std) < 1 ? Math.min(by, std) : +(by - c.cs.t).toFixed(2)) : std ?? insByStress(o.kv / Math.sqrt(3), c.con.d / 2 + c.cs.t)); if (by > c.ins.t) c.cs.t = Math.max(0.05, +(by - c.ins.t).toFixed(2));
  // the screen: the thinnest wire that needs no more than 60 of them
  if (o.screen) { const d = [0.7, 0.8, 1, 1.2, 1.35, 1.5, 1.8, 2.2].find(d => o.screen / (Math.PI * d * d / 4) <= 60) || 2.6; c.ms = { ...c.ms, type: 'wire', mat: 'cu', n: Math.round(o.screen / (Math.PI * d * d / 4)), d, lay: 600 }; } else if (o.tape) c.ms = { ...c.ms, type: 'tape', mat: 'cu', t: o.tape, lay: 0 };
  if (o.sheath && o.sheathT) c.sh = { ...c.sh, type: o.sheath, t: o.sheathT, ...(o.sheath === 'cal' ? { cor: 5, pitch: 25 } : {}) }; else { const foil = o.foil ?? (hv && o.screen ? (filled.foil = FOIL) : 0); if (foil) c.sh = { ...c.sh, type: 'al', t: foil }; }
  const under = layers({ ...c, jk: { ...c.jk, t: 0 } }).De; c.jk.t = o.jacket || (filled.jacket = +Math.max(c.ms.type === 'none' && c.sh.type === 'none' ? 1.4 : 1.8, 0.035 * under + 1).toFixed(1));
  // the rest of the listed diameter: into the screens, a swelling tape and the jacket; taken from the same when the layers are over it
  const raw = layers(c).De; let left = o.od && c.cores === 1 ? (o.od - raw) / 2 : 0;
  if (left > 0.05) {
    for (const k of ['cs', 'is']) if (!o.dins || k === 'is') { const add = Math.min(left, (hv ? 2 : 1) - c[k].t); if (add > 0) { c[k].t = +(c[k].t + add).toFixed(2); left -= add; } }
    const w = Math.min(left, hv ? 1.5 : 1); c.wb.t = +w.toFixed(2); left -= w; if (left > 0.05 && hv && !o.ins && !o.dins) { c.ins.t = +(c.ins.t + left).toFixed(2); left = 0; } if (left > 0.05) c.jk.t = +(c.jk.t + left).toFixed(2);
  } else if (left < -0.05) {
    let over = -left; for (const k of ['cs', 'is']) { const cut = Math.min(over / (k === 'cs' ? 2 : 1), c[k].t - 0.3); if (cut > 0) { c[k].t = +(c[k].t - cut).toFixed(2); over -= cut; } }
    if (over > 0.05 && !o.dcon) { const cut = Math.min(over, c.con.d * 0.02); c.con.d = +(c.con.d - 2 * cut).toFixed(1); over -= cut; } if (over > 0.05 && !o.jacket) c.jk.t = +(c.jk.t - Math.min(over, c.jk.t - 1.4)).toFixed(1);
  }
  const De = layers(c).De, kg = weight(c), notes = []; if (!o.od) filled.od = De; if (!o.kg) filled.kg = kg;
  if (o.od && c.cores === 1 && Math.abs(raw / o.od - 1) > 0.06) notes.push({ key: 'od', built: raw, list: o.od }); if (o.kg && Math.abs(kg / o.kg - 1) > 0.15) notes.push({ key: 'kg', built: kg, list: o.kg }); if (o.r20 && Math.abs(o.r20 / r20(o.metal, o.size) - 1) > 0.03) notes.push({ key: 'r20', built: r20(o.metal, o.size), list: o.r20 });
  return { cable: c, raw, De, kg, filled, notes };
}

/* ---- 6. Rows to a file ---- the template's columns, and any other that a row uses. Read again, it gives the same rows. */
export function toCSV(rows) {
  const use = COLUMNS.filter(([k], i) => i < 10 || rows.some(o => o[k] !== undefined && o[k] !== null)), q = v => /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
  const cell = (o, k) => o[k] === undefined || o[k] === null ? '' : k === 'metal' || k === 'sheath' ? { cu: 'Cu', al: 'Al', pb: 'Lead', cal: 'Corrugated aluminium' }[o[k]] || '' : k === 'kg' ? String(+(o.kg * 1000).toPrecision(12)) : q(String(o[k])); return [use.map(c => c[2]).join(','), ...rows.map(o => use.map(([k]) => cell(o, k)).join(','))].join('\r\n') + '\r\n';
}
