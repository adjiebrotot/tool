/* Voltage classes and the clearances a concept layout is checked against.

   Minimum clearances N come from IEC 61936-1 (Tables 1 and 2), which take them from IEC 60071-2
   Annex A: voltage range I (Um up to 245 kV) by the rated lightning impulse withstand voltage,
   range II (Um above 245 kV) by the rated switching impulse withstand voltage, phase to earth
   (conductor-structure and rod-structure) and phase to phase (conductor-conductor parallel and
   rod-conductor). The safety clearances that follow from N are IEC 61936-1 clause 7.2's: the
   height of live parts over an accessible surface H = N + 2250 mm (at least 2500 mm), the lowest
   point of insulation at least 2250 mm up, the boundary clearance to an external wire mesh fence
   E = N + 1500 mm, and the transport clearance T = N + 100 mm (at least 500 mm).
   A national annex can raise these (Sweden H = N + 2500, Norway E = N + 2500): the yard's
   Clearance basis takes custom figures for that. The Australian basis (AS 2067 as TransGrid and
   Energy Queensland apply it) puts the lowest point of insulation 2440 mm up and live parts at
   least the section clearance S = 2440 mm plus the exclusion zone above access: 3140 mm to
   33 kV, 3440 mm at 66 kV, 3870 mm at 132 kV, 4665 mm at 220 kV (EQL Table 2), and above that
   N + 2565 mm, the margin at 220 kV carried up, where it is more than N + 2250.

   The layout figures (phase spacing, bay width, heights) are typical starting points for an
   air-insulated outdoor yard, not rules: every one is a parameter the reader can change. */

// Range I: N (mm, outdoor) by rated lightning impulse withstand voltage (kV peak).
export const N_RANGE1 = { 40: 60, 60: 90, 75: 150, 95: 160, 125: 220, 145: 270, 170: 320, 250: 480, 325: 630, 450: 900,
  550: 1100, 650: 1300, 750: 1500, 850: 1700, 950: 1900, 1050: 2100 };

// Range I: the standard lightning impulse levels each Um is offered with (IEC 60071-1 Table 2).
export const RANGE1 = [
  { Um: 3.6, LI: [40] }, { Um: 7.2, LI: [60] }, { Um: 12, LI: [75] }, { Um: 17.5, LI: [95] }, { Um: 24, LI: [95, 125] }, { Um: 36, LI: [145, 170] }, { Um: 52, LI: [250] },
  { Um: 72.5, LI: [325] }, { Um: 123, LI: [450, 550] }, { Um: 145, LI: [550, 650] },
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

/* The voltages an indoor switchboard can also be (indoor.js), under the outdoor classes: kv the
   nominal system voltage, Um the rated voltage of its switchgear (IEC 62271-1). */
export const MV_CLASSES = [
  { kv: 3.3, Um: 3.6 }, { kv: 6.6, Um: 7.2 }, { kv: 10, Um: 12 }, { kv: 11, Um: 12 }, { kv: 13.8, Um: 17.5 },
  { kv: 15, Um: 17.5 }, { kv: 20, Um: 24 }, { kv: 22, Um: 24 }, { kv: 33, Um: 36 },
];
export function mvClass(kv) {
  return MV_CLASSES.reduce((a, b) => Math.abs(b.kv - kv) < Math.abs(a.kv - kv) ? b : a);
}

export function classOf(kv) {
  let best = CLASSES[0];
  for (const c of CLASSES) if (Math.abs(c.kv - kv) < Math.abs(best.kv - kv)) best = c;
  return best;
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
   rod-structure and rod-conductor in range II, the conservative pair for equipment ends. */
export function clearanceN(Um, LI, SI) {
  if (Um <= 245) {
    const keys = Object.keys(N_RANGE1).map(Number).sort((a, b) => a - b);
    let k = keys.find(x => x >= LI);
    if (k == null) k = keys[keys.length - 1];
    const n = N_RANGE1[k];
    return { pe: n, pp: n, peRod: n, ppRod: n, range: 'I', ref: 'IEC 61936-1 Table 1, LIWV ' + k + ' kV' };
  }
  const rows = RANGE2.filter(r => r.Um === Um);
  const pool = rows.length ? rows : RANGE2;
  let r = pool.find(x => x.SI === SI) || pool.reduce((a, b) => Math.abs(b.SI - SI) < Math.abs(a.SI - SI) ? b : a);
  return { pe: r.pe[1], pp: r.pp[1], peCond: r.pe[0], ppCond: r.pp[0], peRod: r.pe[1], ppRod: r.pp[1],
    range: 'II', ref: 'IEC 61936-1 Table 2, SIWV ' + r.SI + ' kV' };
}

/* The safety clearances (mm) that follow from N (IEC 61936-1 clause 7.2), with a yard's custom
   basis applied when it has one: { N, Npp, H, base, E, C, T }. */
const AU_S = [[36, 3140], [72.5, 3440], [145, 3870], [245, 4665]];
function auS(Um, N) {
  if (Um > 245) return N + 2565;
  const i = AU_S.findIndex(r => r[0] >= Um);
  if (i <= 0) return AU_S[0][1];
  const [a, b] = [AU_S[i - 1], AU_S[i]];
  return Math.round(a[1] + (b[1] - a[1]) * (Um - a[0]) / (b[0] - a[0]));
}
export function safety(yard) {
  const c = yard.clr || {};
  if (c.basis === 'au') {
    const n = clearanceN(yard.Um, yard.LI, yard.SI), N = n.pe;
    return { N, Npp: n.pp, ref: 'AS 2067 (' + n.ref + ')', range: n.range, H: Math.max(N + 2250, auS(yard.Um, N), 2500), hAdd: 2250, base: 2440, E: N + 1500, eAdd: 1500, C: N + 1000, T: Math.max(N + 100, 500) };
  }
  const n = clearanceN(yard.Um, yard.LI, yard.SI);
  const N = c.basis === 'custom' && c.Npe > 0 ? c.Npe : n.pe;
  const Npp = c.basis === 'custom' && c.Npp > 0 ? c.Npp : n.pp;
  const hAdd = c.basis === 'custom' && c.hAdd > 0 ? c.hAdd : 2250;
  const eAdd = c.basis === 'custom' && c.eAdd > 0 ? c.eAdd : 1500;
  return {
    N, Npp, ref: c.basis === 'custom' ? 'custom basis' : n.ref, range: n.range,
    H: Math.max(N + hAdd, 2500), hAdd,
    base: 2250,
    E: N + eAdd, eAdd,
    C: N + 1000,
    T: Math.max(N + 100, 500),
  };
}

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
