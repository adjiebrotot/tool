/* Voltage classes and the clearances a concept layout is checked against.

   Minimum clearances N come from IEC 61936-1 (Tables 1 and 2), which take them from IEC 60071-2
   Annex A: voltage range I (Um up to 245 kV) by the rated lightning impulse withstand voltage,
   range II (Um above 245 kV) by the rated switching impulse withstand voltage, phase to earth
   (conductor-structure and rod-structure) and phase to phase (conductor-conductor parallel and
   rod-conductor). A level between two rows takes N between theirs. The safety clearances that follow from N are IEC 61936-1 clause 7.2's: the
   height of live parts over an accessible surface H = N + 2250 mm (at least 2500 mm), the lowest
   point of insulation at least 2250 mm up, the boundary clearance to an external wire mesh fence
   E = N + 1500 mm, and the transport clearance T = N + 100 mm (at least 500 mm).
   A national annex or a utility's own standard can set others (Sweden H = N + 2500, Norway
   E = N + 2500): a yard's clr keeps any of them typed (N, Npp, H, base, E, C, T, mm) over its basis.
   Any voltage can be typed: Um is then the next standard one (umFor), and the layout figures follow
   Um, between those of the classes either side. The Australian basis (AS 2067 as TransGrid and
   Energy Queensland apply it) puts the lowest point of insulation 2440 mm up and live parts at
   least the section clearance S = 2440 mm plus the exclusion zone above access: 3140 mm to
   33 kV, 3440 mm at 66 kV, 3870 mm at 132 kV, 4665 mm at 220 kV (EQL Table 2), and above that
   N + 2565 mm, the margin at 220 kV carried up, where it is more than N + 2250.

   The layout figures (phase spacing, bay width, heights) are typical starting points for an
   air-insulated outdoor yard, not rules: every one is a parameter the reader can change. */

// Range I: N (mm, outdoor) by rated lightning impulse withstand voltage (kV peak).
export const N_RANGE1 = { 40: 60, 60: 90, 75: 150, 95: 160, 125: 220, 145: 270, 170: 320, 250: 480, 325: 630, 380: 750, 450: 900,
  550: 1100, 650: 1300, 750: 1500, 850: 1700, 950: 1900, 1050: 2100 };

// Range I: the standard lightning impulse levels each Um is offered with (IEC 60071-1 Table 2).
export const RANGE1 = [
  { Um: 3.6, LI: [40] }, { Um: 7.2, LI: [60] }, { Um: 12, LI: [75] }, { Um: 17.5, LI: [95] }, { Um: 24, LI: [95, 125] }, { Um: 36, LI: [145, 170] }, { Um: 40.5, LI: [170, 250] }, { Um: 52, LI: [250] },
  { Um: 72.5, LI: [325] }, { Um: 100, LI: [380, 450] }, { Um: 123, LI: [450, 550] }, { Um: 145, LI: [550, 650] },
  { Um: 170, LI: [650, 750] }, { Um: 245, LI: [850, 950, 1050] },
];

// Range II: switching impulse level phase to earth (SI) and phase to phase (SIpp), the lightning
// levels that go with it, and N in mm: pe conductor-structure / rod-structure, pp conductor-
// conductor parallel / rod-conductor.
export const RANGE2 = [
  { Um: 300, SI: 750,  SIpp: 1125, LI: [850, 950],   pe: [1600, 1900], pp: [2300, 2600] },
  { Um: 300, SI: 850,  SIpp: 1275, LI: [950, 1050],  pe: [1800, 2400], pp: [2600, 3100] },
  { Um: 362, SI: 850,  SIpp: 1275, LI: [950, 1050],  pe: [1800, 2400], pp: [2600, 3100] },
  { Um: 362, SI: 950,  SIpp: 1425, LI: [1050, 1175], pe: [2200, 2900], pp: [3100, 3600] },
  { Um: 420, SI: 850,  SIpp: 1360, LI: [1050, 1175], pe: [1800, 2400], pp: [2900, 3400] },
  { Um: 420, SI: 950,  SIpp: 1425, LI: [1175, 1300], pe: [2200, 2900], pp: [3100, 3600] },
  { Um: 420, SI: 1050, SIpp: 1575, LI: [1300, 1425], pe: [2600, 3400], pp: [3600, 4200] },
  { Um: 550, SI: 950,  SIpp: 1615, LI: [1175, 1300], pe: [2200, 2900], pp: [3700, 4300] },
  { Um: 550, SI: 1050, SIpp: 1680, LI: [1300, 1425], pe: [2600, 3400], pp: [3900, 4600] },
  { Um: 550, SI: 1175, SIpp: 1763, LI: [1425, 1550], pe: [3100, 4100], pp: [4200, 5000] },
  { Um: 800, SI: 1300, SIpp: 2210, LI: [1675, 1800], pe: [3600, 4800], pp: [6100, 7400] },
  { Um: 800, SI: 1425, SIpp: 2423, LI: [1800, 1950], pe: [4200, 5600], pp: [7200, 9000] },
  { Um: 800, SI: 1550, SIpp: 2480, LI: [1950, 2100], pe: [4900, 6400], pp: [7600, 9400] },
];

/* The classes a yard can be. kv is the nominal system voltage; Um the highest voltage for
   equipment. Layout figures in metres:
     p     phase spacing across a bay (centre to centre)
     W     bay width (centre line to centre line of neighbouring bays)
     pitch equipment spacing along a bay
     sup   support structure height, ground to the base of the insulation
     ins   station post insulator height (IEC 60273 / IEC 62231 order of size)
     busZ  main busbar height
     spanZ high-level spans and line-entry gantry beam height
     bp    busbar phase spacing
     cond  flexible conductor diameter, tube tubular busbar outside diameter (m)            */
export const CLASSES = [
  { kv: 33,  Um: 36,   LI: 170,  SI: 0,    p: 1.4, W: 5.5,  pitch: 3.0,  sup: 2.5,  ins: 0.45, busZ: 5.5,  spanZ: 7.5,  bp: 1.4, cond: 0.021, tube: 0.080 },
  { kv: 66,  Um: 72.5, LI: 325,  SI: 0,    p: 2.0, W: 8.0,  pitch: 3.5,  sup: 2.5,  ins: 0.77, busZ: 6.5,  spanZ: 9.0,  bp: 2.0, cond: 0.025, tube: 0.100 },
  { kv: 110, Um: 123,  LI: 550,  SI: 0,    p: 2.5, W: 10.0, pitch: 4.5,  sup: 2.6,  ins: 1.22, busZ: 8.0,  spanZ: 11.0, bp: 2.5, cond: 0.028, tube: 0.100 },
  { kv: 132, Um: 145,  LI: 650,  SI: 0,    p: 3.0, W: 12.0, pitch: 5.0,  sup: 2.7,  ins: 1.50, busZ: 8.5,  spanZ: 11.5, bp: 3.0, cond: 0.030, tube: 0.120 },
  { kv: 150, Um: 170,  LI: 750,  SI: 0,    p: 3.0, W: 13.0, pitch: 5.5,  sup: 2.75, ins: 1.70, busZ: 9.0,  spanZ: 12.5, bp: 3.0, cond: 0.030, tube: 0.120 },
  { kv: 220, Um: 245,  LI: 1050, SI: 0,    p: 4.5, W: 17.0, pitch: 7.0,  sup: 3.0,  ins: 2.30, busZ: 11.0, spanZ: 15.0, bp: 4.5, cond: 0.032, tube: 0.160 },
  { kv: 275, Um: 300,  LI: 1050, SI: 850,  p: 5.5, W: 19.0, pitch: 7.5,  sup: 3.0,  ins: 2.65, busZ: 12.0, spanZ: 16.5, bp: 5.0, cond: 0.036, tube: 0.160 },
  { kv: 330, Um: 362,  LI: 1175, SI: 950,  p: 6.5, W: 22.0, pitch: 8.5,  sup: 3.2,  ins: 3.00, busZ: 13.5, spanZ: 18.5, bp: 5.5, cond: 0.040, tube: 0.200 },
  { kv: 400, Um: 420,  LI: 1425, SI: 1050, p: 7.5, W: 26.0, pitch: 10.0, sup: 3.5,  ins: 3.65, busZ: 15.5, spanZ: 21.5, bp: 6.5, cond: 0.040, tube: 0.250 },
  { kv: 500, Um: 550,  LI: 1550, SI: 1175, p: 9.0, W: 31.0, pitch: 12.0, sup: 3.8,  ins: 4.60, busZ: 18.0, spanZ: 25.0, bp: 8.0, cond: 0.046, tube: 0.250 },
];
// Above the last class, figures lie on the way to these (765 kV), which no list offers
const EHV = { kv: 765, Um: 800, LI: 2100, SI: 1550, p: 15.0, W: 50.0, pitch: 18.0, sup: 4.5, ins: 6.80, busZ: 27.0, spanZ: 38.0, bp: 14.0, cond: 0.050, tube: 0.300 };
export const KV_MAX = 800;

// The highest voltages for equipment (IEC 60071-1, IEC 62271-1), and the one for a nominal voltage
export const UMS = [3.6, 7.2, 12, 17.5, 24, 36, 40.5, 52, 72.5, 100, 123, 145, 170, 245, 300, 362, 420, 550, 800];
export const umFor = kv => UMS.find(u => u >= kv * 1.03 - 1e-9) || Math.round(kv * 1.05);

/* The voltages an indoor switchboard can also be (indoor.js), under the outdoor classes: kv the
   nominal system voltage, Um the rated voltage of its switchgear (IEC 62271-1). */
export const MV_CLASSES = [
  { kv: 3.3, Um: 3.6 }, { kv: 6.6, Um: 7.2 }, { kv: 10, Um: 12 }, { kv: 11, Um: 12 }, { kv: 13.8, Um: 17.5 },
  { kv: 15, Um: 17.5 }, { kv: 20, Um: 24 }, { kv: 22, Um: 24 }, { kv: 33, Um: 36 },
];
export function mvClass(kv) {
  return MV_CLASSES.reduce((a, b) => Math.abs(b.kv - kv) < Math.abs(a.kv - kv) ? b : a);
}

/* The class of a nominal voltage. Insulation follows Um, and so do the figures: a voltage with the Um
   of a class has that class's (380 kV has 400 kV's), one between two has figures between theirs;
   under 33 kV it is the 33 kV class. Um: the yard's own, where it is not the voltage's usual one. */
const STEP = { p: 0.05, W: 0.5, pitch: 0.1, sup: 0.05, ins: 0.01, busZ: 0.1, spanZ: 0.1, bp: 0.05, cond: 0.001, tube: 0.01 };
export function classOf(kv, Um) {
  const own = !(Um > 0), same = CLASSES.find(c => Math.abs(c.kv - kv) < 0.005);
  if (same && (own || Um === same.Um)) return same;
  if (own && !(kv > CLASSES[0].kv)) return CLASSES[0];
  if (own) Um = umFor(kv);
  const top = levelsFor(Um).slice(-1)[0], out = { kv, Um, LI: top.LI, SI: top.SI }, list = [...CLASSES, EHV], i = list.findIndex(c => c.Um >= Um - 1e-6), b = i < 0 ? EHV : list[i];
  const a = i > 0 && b.Um > Um + 1e-6 ? list[i - 1] : b, t = a === b ? 0 : (Um - a.Um) / (b.Um - a.Um);
  for (const [k, q] of Object.entries(STEP)) out[k] = a === b ? b[k] : Math.round(Math.round((a[k] + (b[k] - a[k]) * t) / q) * q * 1000) / 1000;
  return out;
}
// The same for a switchyard, which keeps a voltage under 33 kV as its own
export function yardClass(kv) {
  if (kv >= CLASSES[0].kv) return Object.assign({}, classOf(kv));
  const Um = umFor(kv), top = levelsFor(Um).slice(-1)[0];
  return Object.assign({}, CLASSES[0], { kv, Um, LI: top.LI, SI: 0 });
}

// The impulse levels offered for a Um: [{ LI, SI }] (SI 0 in range I).
export function levelsFor(Um) {
  if (Um <= 245) {
    const r = RANGE1.find(x => x.Um === Um) || RANGE1.reduce((a, b) => Math.abs(b.Um - Um) < Math.abs(a.Um - Um) ? b : a);
    return r.LI.map(LI => ({ LI, SI: 0 }));
  }
  const rows = RANGE2.filter(x => x.Um === Um);
  const use = rows.length ? rows : RANGE2.filter(x => x.Um === RANGE2.reduce((a, b) => Math.abs(b.Um - Um) < Math.abs(a.Um - Um) ? b : a).Um);
  return use.map(r => ({ LI: r.LI[r.LI.length - 1], SI: r.SI }));
}

/* N for a yard, in mm: { pe, pp, peRod, ppRod, range, ref }. pe and pp are what a check uses:
   rod-structure and rod-conductor in range II, the conservative pair for equipment ends. clr: the
   yard's own figures (clr.N, clr.Npp), which go before the table's. */
const lerp = (rows, x, key, val) => {
  let i = rows.findIndex(r => key(r) >= x);
  i = i < 0 ? rows.length - 1 : Math.max(1, i);
  if (rows.length < 2) return val(rows[0]);
  const a = rows[i - 1], b = rows[i];
  return Math.max(1, Math.round((val(a) + (val(b) - val(a)) * (x - key(a)) / (key(b) - key(a))) / 10) * 10);
};
export function clearanceN(Um, LI, SI, clr) {
  let n;
  if (Um <= 245) {
    const rows = Object.entries(N_RANGE1).map(([k, v]) => [+k, v]).sort((a, b) => a[0] - b[0]), at = rows.find(r => r[0] === +LI);
    const v = at ? at[1] : LI > rows[0][0] ? lerp(rows, +LI, r => r[0], r => r[1]) : rows[0][1];
    n = { pe: v, pp: v, peRod: v, ppRod: v, range: 'I', ref: 'IEC 61936-1 Table 1, LIWV ' + LI + ' kV' + (at ? '' : ', between its rows') };
  } else {
    const same = RANGE2.filter(r => r.Um === Um), near = RANGE2.reduce((a, b) => Math.abs(b.Um - Um) < Math.abs(a.Um - Um) ? b : a).Um;
    const pool = (same.length ? same : RANGE2.filter(r => r.Um === near)).slice().sort((a, b) => a.SI - b.SI), r = pool.find(x => x.SI === +SI);
    const g = (k, i) => r ? r[k][i] : lerp(pool, +SI || pool[pool.length - 1].SI, x => x.SI, x => x[k][i]);
    n = { pe: g('pe', 1), pp: g('pp', 1), peCond: g('pe', 0), ppCond: g('pp', 0), peRod: g('pe', 1), ppRod: g('pp', 1),
      range: 'II', ref: 'IEC 61936-1 Table 2, SIWV ' + SI + ' kV' + (r ? '' : ', between its rows') };
  }
  if (clr && clr.N > 0) n.pe = n.peRod = n.peCond = +clr.N;
  if (clr && clr.Npp > 0) n.pp = n.ppRod = n.ppCond = +clr.Npp;
  return n;
}

/* The safety clearances (mm) that follow from N, by basis: a basis added here is one more choice of
   the yard's Clearance basis. figs(N, Um) gives { H, base, E, C, T }. */
const AU_S = [[36, 3140], [72.5, 3440], [145, 3870], [245, 4665]];
function auS(Um, N) {
  if (Um > 245) return N + 2565;
  const i = AU_S.findIndex(r => r[0] >= Um);
  if (i <= 0) return AU_S[0][1];
  const [a, b] = [AU_S[i - 1], AU_S[i]];
  return Math.round(a[1] + (b[1] - a[1]) * (Um - a[0]) / (b[0] - a[0]));
}
export const BASES = {
  iec: { name: 'IEC 61936-1', long: 'IEC 61936-1, from the insulation level', ref: n => n.ref,
    figs: N => ({ H: Math.max(N + 2250, 2500), base: 2250, E: N + 1500, C: N + 1000, T: Math.max(N + 100, 500) }) },
  au: { name: 'AS 2067', long: 'AS 2067, Australian (2.44 m to insulation, section clearance)', ref: n => 'AS 2067 (' + n.ref + ')',
    figs: (N, Um) => ({ H: Math.max(N + 2250, auS(Um, N), 2500), base: 2440, E: N + 1500, C: N + 1000, T: Math.max(N + 100, 500) }) },
};
// Every clearance a yard can have typed (clr), as the panels, the sheets and the checks name it
export const CLR = {
  N: ['Phase to earth, N', 'The minimum clearance in air from a live part to earthed steel.'],
  Npp: ['Phase to phase', 'The minimum clearance in air between live parts of two phases.'],
  H: ['Live parts above ground, H', 'The least height of a live part over ground people walk on.'],
  base: ['Lowest insulation above ground', 'From the ground to the lowest point of any insulation.'],
  E: ['Outer fence, E', 'From live parts to a mesh fence round the site.'],
  C: ['Outer solid wall, C', 'From live parts to a solid wall round the site.'],
  T: ['Vehicles, T', 'From live parts to the load gauge of a vehicle on a road.'],
};
/* A yard's clearances: { N, Npp, H, base, E, C, T } in mm, its Um, where they come from (ref) and
   which were typed. */
export function safety(yard) {
  const clr = yard.clr || {}, B = BASES[clr.basis] || BASES.iec, n = clearanceN(yard.Um, yard.LI, yard.SI, clr), N = n.pe;
  const out = Object.assign({ N, Npp: n.pp, Um: yard.Um, range: n.range }, B.figs(N, yard.Um)), typed = Object.keys(CLR).filter(k => clr[k] > 0);
  for (const k of typed) out[k] = +clr[k];
  out.typed = typed;
  out.ref = typed.length ? (clr.ref || yard.std || 'own figures') + (typed.length < Object.keys(CLR).length ? ', else ' + B.name : '') : clr.ref || B.ref(n);
  return out;
}

// The source of one clearance: the standard's clause, or where the yard's own figure comes from
const CLAUSE = { H: 'IEC 61936-1 minimum height H', E: 'IEC 61936-1 boundary clearance E', base: 'IEC 61936-1 7.2' };
export const citing = (sf, k) => sf.typed && sf.typed.includes(k) ? sf.ref.split(', else ')[0] : CLAUSE[k];

/* IEC 61936-1 guide values for outdoor transformer clearances G (m) by liquid volume (litres),
   mineral oil: to another transformer or a non-combustible building surface, and to a
   combustible building surface. Below 1000 L no clearance is asked. */
export function oilClearance(litres) {
  if (litres < 1000) return { other: 0, combustible: 0 };
  if (litres < 2000) return { other: 3, combustible: 7.5 };
  if (litres < 20000) return { other: 5, combustible: 10 };
  if (litres < 45000) return { other: 10, combustible: 20 };
  return { other: 15, combustible: 30 };
}

/* Typical ratings by Um, the starting point for a yard and its switchgear: IEC 62271-1 preferred
   values (rated normal currents from the R10 series, short-time withstand currents of 25, 31.5,
   40, 50 and 63 kA). Ir is the busbar's rated normal current, Irf a feeder bay's, Ik the yard's
   short-time withstand current for tk seconds (its short-circuit level): a breaker's breaking
   current and a disconnector's or earthing switch's short-time current default to it. A yard's
   own figures (fig.Ir, fig.Irf, fig.Ik, fig.tk) replace these. */
export function ratingsOf(Um) {
  if (Um <= 36) return { Ir: 2500, Irf: 1250, Ik: 25, tk: 3 };
  if (Um <= 72.5) return { Ir: 2000, Irf: 1250, Ik: 31.5, tk: 3 };
  if (Um <= 245) return { Ir: 3150, Irf: 2000, Ik: 40, tk: 1 };
  if (Um <= 300) return { Ir: 4000, Irf: 3150, Ik: 50, tk: 1 };
  return { Ir: 4000, Irf: 3150, Ik: 63, tk: 1 };
}
