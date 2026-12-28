/* Published cable studies, each drawn as a design of the tool, with the numbers its author printed.

   { id, set, title, doc, want: { I, Tc, Ts, Tj, Wc, Ws, Wa, Wd, Rac, l1, l2, T1..T4, B: [[x, y, uT]], T: [[x, y, C]] } }
   A figure given as a list runs in the order of the cables. `I` is by circuit when it is a list. `also` is what other
   programs gave. WHY says, for the studies that part from their published figures, by how much and what makes them;
   MISS says what a study leaves out and what stands in for it. */

import { C132, CDC } from './cases.mjs';

export const SETS = {
  tb880: { name: 'CIGRE TB 880 case studies', soft: 'Cableizer, 2025', url: 'https://www.cableizer.com/tb880/' },
  fkh: { name: '110 kV, 500 mm² copper, by FKH Zurich', soft: 'CYMCAP 5.3', url: 'https://elek.com/articles/comparison-of-cymcap-with-cable-hv-software-results/' },
  eirgrid: { name: 'EirGrid CP966, 400 kV in a duct bank', soft: 'CYMCAP 7.3', url: 'https://cms.eirgrid.ie/sites/default/files/publications/REP-001A-Cable-ratings-compendium.pdf' },
  humelink: { name: 'Transgrid HumeLink, four 500 kV circuits', soft: 'CYMCAP 8.1', url: 'https://www.transgrid.com.au/media/3xglvhf5/humelink-project-underground-report-appendix-b.pdf' },
  n3wind: { name: 'Number 3 Wind, 115 kV', soft: 'CYMCAP 7.2', url: 'https://documents.dps.ny.gov/public/Common/ViewDoc.aspx?DocRefId=%7BA90E4D35-724D-46C9-B31E-ADF55FA64BE4%7D' },
  viking: { name: 'Viking Link, 525 kV DC, by H. Brakelmann', soft: 'Finite elements and line charges', url: 'https://pas.commissiemer.nl/files/nl/3146/study-viking-bsh-eng-2017-01-29.pdf' },
  sheringham: { name: 'Sheringham Shoal and Dudgeon, magnetic field', soft: null, url: 'http://sheringhamshoal.co.uk/extensionproject/docs/PEIR%20Volume%203/Appendix%2030.1%20Sheringham%20and%20Dudgeon%20Extension%20Projects%20EMF%20Assessment.pdf' },
  emfs: { name: '132 kV, magnetic field, UK electricity industry', soft: null, url: 'https://emfs.info/electricity-system-and-sources/cables/distribution' },
  pvc: { name: '35 mm² PVC cables at five soil resistivities', soft: 'CYMCAP', url: 'https://ein.org.pl/pdf-159016-85303?filename=85303.pdf' }
};

const circ = o => ({ id: '1', cable: 'a', form: 'custom', bond: 'both', on: true, load: { mode: 'amp' }, ...o }), at = l => l.map(([x, d, ph]) => ({ x, d, ph }));
const duct = (x, d, di, dо, mat, o) => ({ type: 'duct', id: 'd' + x + '_' + d, x, d, di, do: dо, mat, rest: 'centre', ...o });
const semi = (t, rho) => ({ t, rho });

/* ---- CIGRE TB 880 ---- */
const tre = [[0, 0.9564, 0], [-0.0378, 1.0218, 1], [0.0378, 1.0218, 2]], C0 = C132;
const d02 = [[0, 0.9192, 0], [-0.07, 1.0404, 1], [0.07, 1.0404, 2]], d03 = [[0, 1, 1], [0.165, 1, 0], [-0.165, 1, 2]];
const case02 = { cables: [C0], circuits: [circ({ pos: at(d02) })], parts: d02.map(([x, d]) => duct(x, d, 119.4, 140, 'pe')) };
const case03 = bond => ({ cables: [C0], circuits: [circ({ pos: at(d03), bond })], parts: [{ type: 'fill', id: 'b', x: 0, d: 1, w: 0.655, h: 0.325, rho: 0.8 }, ...d03.map(([x, d]) => duct(x, d, 118.6, 125, 'pvc'))] });
const case04 = (bond, solar) => ({ cables: [C0], circuits: [circ({ form: 'tre', d: -1, bond })], scene: { type: 'air', tAir: 25, solar, absorb: 0.4, emis: 0.9 } });
const case05 = { cables: [C0], circuits: [circ({ form: 'touch', d: 0.372, order: 'CBA' })], parts: [{ type: 'trough', id: 't', x: 0, d: 0.23, w: 0.55, h: 0.36, wall: 0.05, cover: 0.05 }], scene: { tAir: 25, tSoil: 25, surf: 'conv', hSurf: 10 } };
const C1 = { id: 'a', name: '132 kV 1200 Cu', U: 132, con: { mat: 'cu', area: 1200, shape: 'milliken', d: 43.1, ks: 0.8, kp: 0.37 }, cs: { t: 1.8 }, ins: { mat: 'xlpe', t: 16.9 }, is: { t: 1.2 }, wb: semi(0.7, 12), ms: { type: 'wire', mat: 'cu', n: 57, d: 1.77, lay: 500 }, sh: { type: 'al', t: 0.2 }, ij: { mat: 'pe', t: 4.38, rho: 3.771 }, jk: { mat: 'semi', t: 0.5 } }, C1f = { ...C1, ij: { mat: 'pe', t: 4.38, rho: 4.07 } };
const C2 = { id: 'a', name: '30 kV 3x630 Cu', cores: 3, U: 30, con: { mat: 'cu', area: 630, shape: 'stranded', d: 30 }, tape: semi(0.25, 6), cs: { t: 1 }, ins: { mat: 'xlpe', t: 8, tan: 0.004 }, is: { t: 0.9 }, wb: semi(1.1, 12), sh: { type: 'pb', t: 2.3 }, ij: { mat: 'semi', t: 2.5 }, lay: { sep: true }, bed: semi(1.2, 6), arm: { type: 'steel', n: 71, d: 6, lay: 1784 }, jk: { mat: 'pp', t: 3 } };
const C4 = { id: 'a', name: '33 kV 240 Cu', U: 33, con: { mat: 'cu', area: 240, shape: 'stranded', d: 18.4 }, cs: { t: 0.5 }, ins: { mat: 'xlpe', t: 7.7, tan: 0.004 }, is: { t: 0.5 }, wb: semi(0.5, 6), ms: { type: 'wire', mat: 'cu', n: 56, d: 0.9, lay: 240 }, sh: { type: 'none' }, ij: { mat: 'pe', t: 0.3, rho: 6 }, jk: { mat: 'pe', t: 2.4, rho: 3.42 } };
const C5 = { id: 'a', name: '400 kV 2000 Cu oil-filled', U: 400, con: { mat: 'cu', area: 2000, shape: 'hollow', d: 58.8, di: 18, ks: 0.435, kp: 0.37 }, tape: semi(0.25, 6), cs: semi(0.45, 5), ins: { mat: 'ppl', t: 25.5, rho: 5.42 }, is: semi(0.6, 5), wb: semi(0.45, 6), sh: { type: 'cal', t: 2.9, cor: 6.15, pitch: 28 }, ij: { mat: 'pe', t: 0.2, rho: 6 }, jk: { mat: 'pe', t: 8.1, rho: 3.19 }, lim: { c: 85 } };
const C6 = { id: 'a', name: '400 kV 800 Cu subsea', U: 400, con: { mat: 'cu', area: 800, shape: 'compact', d: 34.7 }, tape: semi(0.55, 6), cs: { t: 2 }, ins: { mat: 'xlpe', t: 30.4 }, is: { t: 1.55 }, wb: semi(0.5, 12), ms: { type: 'wire', mat: 'cu', n: 48, d: 1.6, lay: 466.3 }, sh: { type: 'pb', t: 3.6 }, ij: { mat: 'semi', t: 3.9, rho: 4.936 }, arm: { type: 'steel', flat: true, n: 32, d: 2.7, w: 12, lay: 1478.51 }, jk: { mat: 'pp', t: 3 } };
const C8 = { id: 'a', name: '220 kV 3x1000 Cu', cores: 3, U: 220, con: { mat: 'cu', area: 1000, shape: 'stranded', d: 38.6 }, tape: semi(0.2, 6), cs: { t: 1.5 }, ins: { mat: 'xlpe', t: 23 }, is: { t: 1.4 }, wb: semi(0.7, 12), sh: { type: 'pb', t: 3.6 }, ij: { mat: 'semi', t: 2.6 }, lay: { sep: true }, bed: semi(0.5, 6), arm: { type: 'ss', n: 133, d: 5, lay: 2899 }, jk: { mat: 'pp', t: 4 } };
const C9 = { id: 'a', name: '110 kV 3x400 Cu', cores: 3, U: 110, con: { mat: 'cu', area: 400, shape: 'stranded', d: 23.8 }, cs: { t: 0.8 }, ins: { mat: 'xlpe', t: 10 }, is: { t: 0.8 }, wb: semi(0.4, 12), sh: { type: 'al', t: 0.15 }, ij: { mat: 'pe', t: 2 }, lay: { sep: true }, bed: semi(0.85, 6), arm: { type: 'steel', flat: true, n: 42, d: 1.2, w: 7, lay: 1053 }, jk: { mat: 'pe', t: 0 } };
const C10 = { id: 'a', name: '10 kV 3x95 Al paper', cores: 3, U: 10, con: { mat: 'al', area: 95, shape: 'sector' }, cs: { t: 0 }, ins: { mat: 'mi', t: 2.35 }, is: { t: 0 }, sh: { type: 'pb', t: 2 }, lay: { sep: false, gap: 3.15, belt: 1.55 }, bed: semi(3, 6), arm: { type: 'tape', d: 0.8, two: true, mu: 300 }, jk: { mat: 'pvc', t: 2.9, rho: 5 }, lim: { c: 50 } };
const sea = { type: 'subsea', tSea: 15, rhoSea: 0.7 };

const tb = [
  { id: '0-1', title: 'Trefoil in soil, both ends bonded, eddy currents counted', doc: { cables: [C0], circuits: [circ({ pos: at(tre) })] }, want: { I: 803.16, Ts: 79.21, Tj: 76.16, Wc: 25.494, Ws: 9.338, Wd: 0.385, Rac: 3.9522e-5, l1: 0.3663, T1: 0.4199, T3: 0.0867, T4: 1.5947 } },
  { id: '0-1 single', title: 'Trefoil in soil, one end bonded', doc: { cables: [C0], circuits: [circ({ pos: at(tre), bond: 'single' })] }, want: { I: 886.18, Ts: 76.89, Tj: 73.95, Wc: 31.037, Ws: 2.412, Wd: 0.385, Rac: 3.9522e-5, l1: 0.0777, T1: 0.4199, T3: 0.0867, T4: 1.5947 } },
  { id: '0-2', title: 'Trefoil in ducts, both ends bonded', doc: case02, want: { I: 679.84, Ts: 82.42, Tj: 80.61, Wc: 17.849, Ws: 15.216, Wd: 0.385, Rac: 3.862e-5, l1: 0.8525, T1: 0.4199, T3: 0.0542 } },
  { id: '0-3', title: 'Flat in ducts in backfill, both ends bonded', doc: case03('both'), want: { I: 632.42, Tc: [81.71, 83.62, 90], Ts: [75.31, 77.19, 83.45], Tj: [73.81, 75.3, 81.15], Wc: [15.058, 15.138, 15.405], Ws: [12.31, 19.288, 26.58], l1: [0.8175, 1.2741, 1.7254], T1: 0.4199, T3: 0.0542 } },
  { id: '0-3 single', title: 'Flat in ducts in backfill, one end bonded', doc: case03('single'), want: { I: 904.55, Tc: [90, 86.5, 86.48], Ts: [76.69, 73.31, 73.29], Wc: [31.515, 31.216, 31.214], l1: [0.031, 0.0083, 0.0075] } },
  { id: '0-4', title: 'Trefoil in the sun, both ends bonded', doc: case04('both', 1000), want: { I: 974.28, Ts: 74.17, Tj: 71.36, Wc: 37.515, Ws: 13.942, l1: 0.3717, T4: 0.5651 } },
  { id: '0-4 shade', title: 'Trefoil in shade, both ends bonded, no eddy currents', doc: case04('both', 0), want: { I: 1141.37, Ts: 68.3, Tj: 64.65, Wc: 51.485, Ws: 15.6, l1: 0.303, T4: 0.5876 } },
  { id: '0-4 single', title: 'Trefoil in the sun, one end bonded', doc: case04('single', 1000), want: { I: 1046.49, Ts: 71.75, Tj: 69.19, Wc: 43.281, Ws: 3.418, l1: 0.079, T4: 0.5718 } },
  { id: '0-5', title: 'Flat in an unfilled trough, both ends bonded', doc: case05, want: { I: 756.56, Tc: [90, 82.97, 87.97], Tj: [78.17, 71.99, 76.39], Wc: [22.621, 22.207, 22.502], Ws: [18.576, 6.321, 14.864] } },
  { id: '1-1', title: '132 kV Milliken, trefoil, both ends bonded', doc: { cables: [C1], circuits: [circ({ pos: at([[0, 0.9434, 0], [-0.049, 1.0283, 1], [0.049, 1.0283, 2]]) })] }, want: { I: 990.54, Ts: 81.47, Tj: 77.84, Wc: 21.733, Ws: 17.155, Wd: 0.465, Rac: 2.2151e-5, l1: 0.7893, T1: 0.3789, T3: 0.0853 + 0.0121, T4: 1.4699 } },
  { id: '1-2', title: '132 kV Milliken, flat, cross-bonded', doc: { cables: [C1f], circuits: [circ({ form: 'flat', s: 500, order: 'CBA', bond: 'cross', minor: [1, 1, 1.2] })] }, want: { I: 1460.4, Tc: [85.02, 90, 84.91], Ts: [66.33, 71.36, 66.46], Tj: [64.51, 69.24, 64.42], Wc: [45.771, 46.336, 45.758], Ws: [0.845, 0.74, 0.657], Rac: [2.1461e-5, 2.1726e-5, 2.1455e-5], T3: 0.0533 + 0.0121 } },
  { id: '2', title: '30 kV three-core array cable under the seabed', doc: { cables: [C2], circuits: [circ({ form: 'flat', d: 1 })], scene: sea }, want: { I: 838.34, Ts: 79.39, Tj: 66, Wc: 3 * 29.595, Ws: 3 * 4.819, Wa: 3 * 12.449, Wd: 3 * 0.132, Rac: 4.211e-5, l1: 0.1628, l2: 0.4207, T1: 0.3603, T2: 0.0779, T3: 0.0376, T4: 0.3618 } },
  { id: '4', title: '33 kV with a light wire screen, trefoil', doc: { cables: [C4], circuits: [circ({ pos: at([[0, 0.9746, 0], [-0.022, 1.0127, 1], [0.022, 1.0127, 2]]) })] }, want: { I: 537.46, Ts: 78.39, Tj: 74.72, Wc: 28.202, Ws: 1.227, Wd: 0.108, Rac: 9.7629e-5, l1: 0.0435, T1: 0.411, T3: 0.1242, T4: 1.8525 } },
  { id: '5-1', title: '400 kV oil-filled, trefoil, both ends bonded', doc: { cables: [C5], circuits: [circ({ pos: at([[0, 0.9145, 0], [-0.074, 1.0427, 1], [0.074, 1.0427, 2]]) })] }, want: { I: 903.63, Ts: 76.6, Tj: 69.87, Wc: 10.659, Ws: 22.557, Wd: 5.946, Rac: 1.3053e-5, l1: 2.1163, T1: 0.6158, T3: 0.1721, T4: 1.2733 } },
  { id: '5-2', title: '400 kV oil-filled, flat, cross-bonded', doc: { cables: [C5], circuits: [circ({ form: 'flat', s: 500, bond: 'cross' })] }, want: { I: 1590.24, Tc: [79.7, 85, 79.73], Ts: [58.51, 63.55, 58.54], Tj: [54.39, 59.08, 54.41], Wc: [31.427, 31.857, 31.43], Ws: [0.965, 3.727, 1.022], Wd: 5.946, Rac: [1.2427e-5, 1.2597e-5, 1.2428e-5], T1: 0.6158, T3: 0.1076 } },
  { id: '6', title: '400 kV single-core with steel armour, subsea', doc: { cables: [C6], circuits: [circ({ form: 'flat', s: 10000, d: 1.0672 })], scene: sea }, want: { I: 1039.23, Tc: [89.74, 90, 89.74], Ts: [66.62, 66.86, 66.62], Tj: [58.68, 58.91, 58.68], Wc: [34.779, 34.801, 34.779], Ws: [37.586, 37.616, 37.586], Wa: [37.586, 37.615, 37.586], Wd: 2.51, T1: 0.6189, T2: 0.0515, T3: 0.0436 } },
  { id: '7', title: '320 kV DC pair', doc: { cables: [CDC], circuits: [circ({ form: 'flat', s: 2000, d: 1 })], scene: { type: 'subsea', rhoSea: 0.8, tSea: 15 } }, want: { I: 2311.1, Ts: 48.65, Tj: 43.01, Wc: 57.516, T1: 0.3713, T2: 0.0341, T3: 0.064, T4: 0.4428 } },
  { id: '8', title: '220 kV three-core export cable', doc: { cables: [C8], circuits: [circ({ form: 'flat', d: 1 })], scene: sea }, want: { I: 1134.82, Ts: 72.65, Tj: 63.56, Wc: 3 * 35.128, Ws: 3 * 16.008, Wa: 0, Wd: 3 * 0.963, Rac: 2.7277e-5, l1: 0.4557, T1: 0.493, T2: 0.0264, T3: 0.0317, T4: 0.3107 } },
  { id: '9', title: '110 kV three-core drawn into an old steel pipe', doc: { cables: [C9], circuits: [circ({ form: 'flat', d: 1 })], parts: [duct(0, 1, 140, 152, 'ss', { rho: 1.711 })] }, want: { I: 572.43, Ts: 81.73, Tj: 76.87, Wc: 3 * 20.867, Ws: 3 * 0.889, Wa: 3 * 2.859, Wd: 3 * 0.304, Rac: 6.3681e-5, l1: 0.0426, l2: 0.137, T1: 0.3954, T2: 0.0733, T4: 0.2181 + 0.0224 + 0.5202 } },
  { id: '10', title: '10 kV three-core paper cable', doc: { cables: [C10], circuits: [circ({ form: 'flat', d: 1 })], scene: { tSoil: 15 } }, want: { I: 165.74, Ts: 42.04, Tj: 35.4, Wc: 3 * 9.872, Ws: 3 * 0.047, Wa: 3 * 0.013, Wd: 3 * 0.038, Rac: 3.5936e-4, l1: 0.0048, l2: 0.0013, T1: 0.8046, T2: 0.1335, T3: 0.0887, T4: 0.6822 } }
].map(q => ({ ...q, set: 'tb880' }));

/* ---- Four layouts of one 110 kV cable, CYMCAP and Cableizer ---- */
const AEG = { id: 'a', name: '110 kV 500 Cu', U: 110, con: { mat: 'cu', area: 500, shape: 'stranded', d: 26.2 }, cs: { t: 1.3, rho: 3.5 }, ins: { mat: 'xlpe', t: 19.4 }, is: { t: 1.6, rho: 3.5 }, ms: { type: 'wire', mat: 'cu', n: 74, d: 0.92, lay: 0 }, sh: { type: 'cu', t: 0.25 }, jk: { mat: 'pe', t: 4.7 } };
const fill = { type: 'fill', id: 'b', x: 0, d: 1, w: 1.3, h: 0.4, rho: 0.8 }, dry15 = { rho: 1.5 }, one = o => circ({ bond: 'single', ...o });
const c06 = [[-0.08, 1.0462, 0], [0.08, 1.0462, 1], [0, 0.9076, 2]], fkh = [
  { id: '01', title: 'Flat in ducts in backfill', doc: { cables: [AEG], circuits: [one({ form: 'flat', s: 250 })], parts: [fill, ...[-0.25, 0, 0.25].map(x => duct(x, 1, 150.6, 160, 'pvc'))], scene: dry15 }, want: { I: 766.2, Tc: [87.4, 90, 87.4], Ts: [71.7, 74.2, 71.7], Tj: [69.7, 72.3, 69.7], Wc: 28.4454, l1: [0.00173, 0.00705, 0.00181], T1: 0.55375, T3: 0.06735 }, also: { Cableizer: 766.5, ELEK: 770.5 } },
  { id: '04', title: 'Three cables in one duct in backfill', doc: { cables: [AEG], circuits: [one({ form: 'tre' })], parts: [fill, duct(0, 1, 250, 280, 'pvc')], scene: dry15 }, want: { I: 685.6, Tc: 90, Ts: 77.2, Tj: 75.6, Wc: 23.052, l1: 0.0317, T1: 0.55375, T3: 0.06735 }, also: { Cableizer: 690.8, ELEK: 695.4 } },
  { id: '06', title: 'Trefoil of ducts in backfill', doc: { cables: [AEG], circuits: [one({ pos: at(c06) })], parts: [fill, ...c06.map(([x, d]) => duct(x, d, 150.6, 160, 'pvc'))], scene: dry15 }, want: { I: 746.9, Tc: [90, 90, 89.3], Ts: [75, 75, 74.3], Tj: [73.2, 73.2, 72.5], Wc: 27.0908, l1: 0.00861, T1: 0.55375, T3: 0.06735 }, also: { Cableizer: 746.9, ELEK: 743.1 } },
  { id: '13', title: 'Flat and touching in backfill', doc: { cables: [AEG], circuits: [one({ form: 'touch' })], parts: [fill], scene: dry15 }, want: { I: 748.7, Tc: [85, 90, 85.2], Ts: [69.8, 74.8, 70], Tj: [67.9, 72.8, 68.1], Wc: 27.49922, l1: [0.0149, 0.0647, 0.0191], T1: 0.55375, T3: 0.06735 }, also: { Cableizer: 728.9, ELEK: 757.7 } }
].map(q => ({ ...q, set: 'fkh' }));

/* ---- 400 kV and 500 kV, CYMCAP ---- */
const NKT = (ks, kp) => ({ id: 'a', name: '400 kV 2500 Cu', U: 400, con: { mat: 'cu', area: 2500, shape: 'milliken', d: 63, ks, kp }, cs: { t: 1.8, rho: 3.5 }, ins: { mat: 'xlpe', t: 26.2 }, is: { t: 1.7, rho: 3.5 }, sh: { type: 'al', t: 1.5 }, jk: { mat: 'pe', t: 5.5 } });
const eir = (id, title, k, x0, sp, w, h, rb, rs, T, want) => ({ id, set: 'eirgrid', title, doc: { cables: [NKT(...k)], circuits: [circ({ form: 'flat', s: sp, x: x0, d: 1.05, order: 'CBA', bond: 'cross', minor: [1, 1, 1.2] })], parts: [{ type: 'fill', id: 'b', x: x0, d: 0.96, w, h, rho: rb }, ...[-1, 0, 1].map(i => duct(x0 + i * sp / 1000, 1.05, 188, 200, 'pe'))], scene: { rho: rs, tSoil: T } }, want: { T1: 0.36997, T3: 0.04684, Wd: 4.00936, ...want } });
const ins = [0.35, 0.2], bare = [0.62, 0.37], eirgrid = [
  eir('road W', 'Bank 4.0 by 1.0 m, winter', ins, 0, 1500, 4, 1, 0.85, 1, 10, { I: 2389.5, Tc: [86.5, 90, 86.4], Ts: [64.5, 67.7, 64.4], Wc: [57.64, 58.15, 57.63], Ws: [1.51, 2, 1.37], Rac: [1.01e-5, 1.018e-5, 1.009e-5] }),
  eir('road S', 'Bank 4.0 by 1.0 m, summer', ins, 0, 1500, 4, 1, 1, 1.2, 20, { I: 2135.3, Tc: [86.8, 90, 86.7], Ts: [69, 72.1, 68.9], Wc: [46.06, 46.44, 46.05], Ws: [1.22, 1.6, 1.11] }),
  eir('road A', 'Bank 4.0 by 1.0 m, spring', ins, 0, 1500, 4, 1, 1, 1.2, 15, { I: 2213.5, Tc: [86.5, 90, 86.4], Ts: [67.5, 70.8, 67.4], Wc: [49.46, 49.9, 49.45], Ws: [1.31, 1.72, 1.18] }),
  eir('wide W', 'Bank 2.5 by 0.68 m of low resistivity, winter', bare, 0, 1100, 2.5, 0.68, 0.33, 1, 10, { I: 2302.2, Tc: [88, 90, 87.9], Ts: [64.1, 66, 64], Wc: [62.59, 62.84, 62.58], Ws: [1.56, 2.45, 1.4] }),
  eir('wide S', 'Bank 2.5 by 0.68 m of low resistivity, summer', bare, 0, 1100, 2.5, 0.68, 0.33, 1.2, 20, { I: 2081.8, Tc: [88.4, 90, 88.3], Ts: [68.7, 70.3, 68.6], Wc: [51.21, 51.38, 51.21], Ws: [1.28, 2, 1.16] }),
  eir('wide A', 'Bank 2.5 by 0.68 m of low resistivity, spring', bare, 0, 1100, 2.5, 0.68, 0.33, 1.2, 15, { I: 2156.9, Tc: [88.2, 90, 88.2], Ts: [67.2, 68.9, 67.1], Wc: [54.96, 55.16, 54.96], Ws: [1.37, 2.15, 1.24] }),
  eir('std W', 'Bank 1.7 by 0.68 m, winter', ins, 0, 580, 1.7, 0.675, 0.85, 1, 10, { I: 2119.1, Tc: [84.1, 90, 84], Ts: [66.7, 72.3, 66.6], Wc: [45.12, 45.8, 45.1], Ws: [2.03, 4.93, 1.89] }),
  eir('std S', 'Bank 1.7 by 0.68 m, summer', ins, 0, 580, 1.7, 0.675, 1, 1.2, 20, { I: 1866.6, Tc: [84.7, 90, 84.6], Ts: [71, 76.1, 70.9], Tj: [69.1, 74.1, 69], Wc: [35.06, 35.53, 35.05], Ws: [1.58, 3.81, 1.46] })
];
const TAI = { id: 'a', name: '500 kV 2500 Cu', U: 500, con: { mat: 'cu', area: 2500, shape: 'milliken', d: 63, ks: 0.35, kp: 0.2 }, cs: { t: 5, rho: 3.5 }, ins: { mat: 'xlpe', t: 28.5 }, is: { t: 2, rho: 3.5 }, sh: { type: 'cu', t: 3 }, jk: { mat: 'pe', t: 7.5 } };
const hx = [-3, 3, -6, 6], hume = load => ({ cables: [TAI], circuits: hx.map((x, i) => circ({ id: String(i + 1), form: 'flat', s: 1000, x, d: 1.16, bond: 'cross', load: load(i) })), parts: [-4.5, 4.5].map(x => ({ type: 'fill', id: 'b' + x, x, d: 1, w: 5.5, h: 1.2, rho: 1 })).concat(hx.flatMap(x => [-1, 0, 1].map(i => duct(x + i, 1.16, 240, 260, 'pe', { rho: 6 })))), scene: { rho: 1.5, tSoil: 25 } });
const humelink = [
  { id: 'all on', title: 'Four circuits at 825 A each', doc: hume(() => ({ mode: 'cur', I: 825 })), want: { Tc: [48.9, 48.5, 47, 47, 48.5, 48.9, 46.2, 48.1, 48.7, 48.7, 48.1, 46.2], Ts: [44.9, 44.6, 43.1, 43.1, 44.6, 44.9, 42.3, 44.2, 44.8, 44.8, 44.2, 42.3], Tj: [44.2, 43.9, 42.4, 42.4, 43.9, 44.2, 41.6, 43.4, 44.1, 44.1, 43.4, 41.6], Wc: [6.2204, 6.21483, 6.18909, 6.18908, 6.21482, 6.2204, 6.17486, 6.20708, 6.21795, 6.21793, 6.20707, 6.17481], Ws: [0.08831, 0.26531, 0.08914, 0.08826, 0.26531, 0.08919, 0.08824, 0.26511, 0.08919, 0.08831, 0.26511, 0.08911], Wd: 6.30092, T1: 0.4204, T3: 0.0567 } },
  { id: 'half on', title: 'Two circuits out of service, two at their rating', doc: hume(i => i % 2 ? { mode: 'amp' } : { mode: 'cur', I: 1 }), want: { I: [1, 1653.2, 1, 1653.7], Tc: [37.6, 37.9, 38, 83.3, 88.6, 90, 35.5, 36.5, 37.1, 90, 88.6, 83.2], Ts: [36.3, 36.6, 36.7, 70.5, 75.6, 77, 34.2, 35.2, 35.8, 77, 75.6, 70.4], Wd: 6.30092, T1: 0.4204, T3: 0.0567 } }
].map(q => ({ ...q, set: 'humelink' }));

/* ---- 115 kV, CYMCAP, with the field above it ---- */
const ft = 0.3048, inch = 25.4, KER = { id: 'a', name: '115 kV 1250 kcmil Al', U: 115, con: { mat: 'al', area: 633.4, shape: 'stranded', d: 1.26 * inch, kp: 0.8 }, cs: { t: 0.06 * inch, rho: 3.5 }, ins: { mat: 'xlpe', t: 0.8 * inch }, is: { t: 0.12 * inch, rho: 3.5 }, ms: { type: 'wire', mat: 'cu', n: 15, d: 2.053, lay: 28 * inch }, sh: { type: 'none' }, jk: { mat: 'pe', t: 0.14 * inch } };
const n3p = [[-0.9 * ft, 4.81 * ft, 0], [0.9 * ft, 4.81 * ft, 1], [-0.9 * ft, 6.57 * ft, 2]], n3 = (id, title, T, I, Tc, B) => [0, 1].map(f => ({ id: id + (f ? ' field' : ''), set: 'n3wind', title: title + (f ? ', field' : ''), doc: { cables: [KER], circuits: [one({ pos: at(n3p), load: f ? { mode: 'cur', I } : { mode: 'amp' } })], parts: [{ type: 'fill', id: 'b', x: 0, d: 5.5 * ft, w: 3 * ft, h: 3 * ft, rho: 0.85 }, { type: 'fill', id: 'c', x: 0, d: 2 * ft, w: 3 * ft, h: 3.996 * ft, rho: 2.5 }, ...n3p.map(([x, d]) => duct(x, d, 7.98 * inch, 8.62 * inch, 'pvc'))], scene: { f: 60, rho: 2, tSoil: T } }, want: f ? { B: B.map(([x, mG]) => [x * ft, 1, mG / 10]) } : { I, Tc } }));
const n3wind = [
  n3('summer', 'Three ducts of a two by two bank, summer', 25.3, 578.44, [87.2, 86, 90], [[-50, 3.739], [-25, 13.8242], [-10, 55.2563], [-5, 95.5865], [0, 125.0345], [5, 93.045], [10, 53.1803], [25, 13.4238], [50, 3.6768]]),
  n3('winter', 'Three ducts of a two by two bank, winter', 15.6, 619.83, [86.8, 85.3, 90], [[-50, 4.0066], [-25, 14.8137], [-10, 59.2114], [0, 133.9841], [10, 56.9867], [25, 14.3847], [50, 3.94]])
].flat();

/* ---- 525 kV DC, 1333 A, with the seabed's temperature 0.2 m down ---- */
const DCV = (name, mat, area, d, insul, t, c) => ({ id: 'a', name, sys: 'dc', U: 525, con: { mat, area, shape: 'stranded', d, r20: 1e9 / ((mat === 'cu' ? 58e6 : 35e6) * area), a: mat === 'cu' ? 0.0039 : 0.0043 }, cs: { t: 0 }, ins: { mat: insul, t, rho: insul === 'xlpe' ? 3.5 : 6 }, is: { t: 0 }, sh: { type: 'pb', t: 5 }, ij: { mat: 'pp', t: 5 }, arm: { type: 'steel', flat: true, n: 60, d: 7, w: 7, lay: 3000 }, jk: { mat: 'pp', t: 5 }, lim: { c } });
const vik = (id, cab, two, dT, Tc, Tj) => ({ id, set: 'viking', title: `${cab.name}, ${two ? 'pair touching' : 'one cable'}`, doc: { cables: [cab], circuits: [circ({ form: 'touch', poles: two ? 2 : 1, d: 1.57, load: { mode: 'cur', I: 1333 } })], scene: { type: 'subsea', tSea: 15, rhoSea: 0.7 } }, want: { Tc, Tj, T: [[0, -0.2, 15 + dT]] } });
const X18 = DCV('XLPE 1800 Cu', 'cu', 1800, 50.5, 'xlpe', 29.8, 70), X16 = DCV('XLPE 1600 Cu', 'cu', 1600, 47.6, 'xlpe', 29.8, 70), X25 = DCV('XLPE 2500 Al', 'al', 2500, 59.5, 'xlpe', 29.8, 70), X20 = DCV('XLPE 2000 Al', 'al', 2000, 53.2, 'xlpe', 29.8, 70), M20 = DCV('Paper 2000 Cu', 'cu', 2000, 53.2, 'mi', 24.7, 55), M18 = DCV('Paper 1800 Cu', 'cu', 1800, 50.5, 'mi', 24.7, 55);
const viking = [vik('1a', X18, 1, 1.03, 39, 28.3), vik('1b', X18, 0, 0.51, 32.6, 22.3), vik('2a', X16, 0, 0.58, 35.5, 23.4), vik('2b', X16, 1, 1.18, 43, 30.2), vik('3a', X25, 1, 1.21, 41.7, 30.3), vik('3b', X25, 0, 0.59, 34.3, 23.4), vik('4a', X20, 0, 0.76, 40.8, 25.9), vik('4b', X20, 1, 1.57, 50.9, 35), vik('5a', M20, 1, 0.94, 40.9, 27.1), vik('5b', M20, 0, 0.46, 34.9, 21.7), vik('6a', M18, 0, 0.52, 37.4, 22.5), vik('6b', M18, 1, 1.06, 44.3, 28.8)];

/* ---- Magnetic field alone: the cable's own build does not enter, so one of the tool's stands in ---- */
const thin = { ...C0, con: { mat: 'cu', area: 1600, shape: 'milliken', d: 48 }, sh: { type: 'none' }, ms: { type: 'wire', mat: 'cu', n: 60, d: 1, lay: 0 } };
const mf = (id, title, set, circuits, B) => ({ id, set, title, doc: { cables: [thin], circuits: circuits.map((c, i) => one({ id: String(i + 1), ...c })), scene: { tSoil: 10, rho: 0.7 } }, want: { B } });
const s25 = (x, I, order = 'ABC') => ({ form: 'flat', s: 250, x, d: 1.2, order, load: { mode: 'cur', I } }), s20 = I => ({ form: 'tres', s: 200, d: 1.2 + 0.2 / Math.sqrt(3), load: { mode: 'cur', I } }), emf = [
  mf('3B flat', 'One circuit, flat, 1175 A', 'sheringham', [s25(0, 1175)], [['max', 1, 20.8], [5, 1, 3.42], [10, 1, 0.97]]),
  mf('3B trefoil', 'One circuit, trefoil, 1175 A', 'sheringham', [s20(1175)], [['max', 1, 10.75], [5, 1, 1.9], [10, 1, 0.55]]),
  mf('3A trefoil', 'One circuit, trefoil, 929 A', 'sheringham', [s20(929)], [['max', 1, 8.5], [5, 1, 1.5], [10, 1, 0.43]]),
  mf('1 flat', 'Two circuits, flat, 1085 A, same phase order', 'sheringham', [s25(-0.5, 1085), s25(0.5, 1085)], [['max', 1, 33.06], [5, 1, 6.42], [10, 1, 1.81]]),
  mf('1 flat turned', 'Two circuits, flat, 1085 A, phases transposed', 'sheringham', [s25(-0.5, 1085), s25(0.5, 1085, 'CBA')], [['max', 1, 15.72], [5, 1, 1.18], [10, 1, 0.18]]),
  mf('132 kV flat', 'Flat, 1 m apart, 1000 A', 'emfs', [{ form: 'flat', s: 1000, d: 1, load: { mode: 'cur', I: 1000 } }], [[0, 1, 72], [5, 1, 12], [10, 1, 3.4]])
];

/* ---- 35 mm2 PVC in five soils ---- */
const P35 = { id: 'a', name: '1 kV 35 Cu PVC', U: 1, con: { mat: 'cu', area: 35, shape: 'stranded', d: 7.5 }, cs: { t: 0 }, ins: { mat: 'pvc', t: 1.2, tan: 0 }, is: { t: 0 }, sh: { type: 'none' }, jk: { mat: 'pvc', t: 1.4 }, lim: { c: 70 } };
const pvc = [[0.5, 230], [1, 176], [1.5, 148], [2, 130], [2.5, 118]].map(([rho, I]) => ({ id: rho + ' K.m/W', set: 'pvc', title: `Flat, one diameter apart, soil ${rho} K·m/W`, doc: { cables: [P35], circuits: [one({ form: 'flat', s: 25.4, d: 0.7 })], scene: { rho } }, want: { I } }));

export const STUDIES = [...tb, ...fkh, ...eirgrid, ...humelink, ...n3wind, ...viking, ...emf, ...pvc];

/* Wider bands: { std, fem: on the current (or the rise, where the current is given); key: on that figure by the formulas }, and the reason. */
const T2 = 'IEC 60287 gives the space between the cores and the armour less resistance than the field finds. A published finite element study of a three-core cable (KBitsi) has the same: 0.141 against 0.091 K.m/W.', MULTI = 'CYMCAP rated this with its module for several banks. For HumeLink it prints the resistance outside each duct, 6% above the one here, and the formulas and the field, which share nothing, agree on the lower one within 1.5%.';
export const WHY = {
  '0.5 K.m/W': [{ std: 0.009 }, 'Printed to a whole ampere in 230.'],
  '0-3': [{ std: 0.013, fem: 0.018, Tc: 3.5, l1: 0.03 }, 'The report multiplies the backfill correction by three times each cable\'s own loss. Here every cable counts with the loss it has.'],
  '0-4 shade': [{ std: 0.02, l1: 0.26 }, 'The report leaves eddy currents out of this variant. The tool counts them.'],
  '0-5': [{ fem: 0.06 }, 'IEC 60287 lets no heat through a cover that lies in the sun. The field lets it through.'],
  '2': [{ fem: 0.065, l1: 0.04 }, T2], '8': [{ fem: 0.075, Rac: 0.013 }, T2 + ' The report also lengthens the cores by 1.2% for their lay.'],
  '4': [{ fem: 0.02 }, 'Three touching cables with a screen of wires: the standard\'s factors on T1 and T3 stand in for what the field works out.'],
  '5-1': [{ fem: 0.075 }, 'Thick aluminium sheaths that touch: the field finds 18% less sheath loss than the fitted formula, and the sheaths even out the heat round the cables.'],
  '6': [{ fem: 0.02 }, 'The standard halves the loss between sheath and armour. The field finds its own split, 70 to 30.'],
  '9': [{ std: 0.025, T4: 0.03, l2: 0.25 }, 'The report\'s armour is 104.8 mm across, less than a circle round the three cores (112.3 mm), since it follows them. The tool draws it round.'],
  '10': [{ l1: 0.04, l2: 0.04 }, 'The report\'s sector is a little larger than the one the tool draws.'],
  '01': [{ std: 0.012, fem: 0.02, Tc: 0.7 }, 'Past 3 to 1 CYMCAP holds the sides of the backfill at one temperature, as El-Kady and Horrocks did. The tool\'s formulas and the field do not.'], '04': [{ std: 0.018, fem: 0.02 }, 'As 01.'], '06': [{ std: 0.018, fem: 0.03 }, 'As 01.'],
  'wide W': [{ std: 0.014 }, 'As FKH 01.'], 'wide S': [{ std: 0.014 }, 'As FKH 01.'], 'wide A': [{ std: 0.014 }, 'As FKH 01.'],
  '13': [{ std: 0.03, Tc: 3, l1: 0.16 }, 'CYMCAP 5.3 used the formula for cables that do not touch. The one for touching cables, used here, takes the thin copper tape for an even heat spreader, and the field shows it is not.'],
  'half on': [{ std: 0.03, fem: 0.025, Tc: 0.6 }, MULTI], 'all on': [{ rise: 0.045 }, MULTI], summer: [{ std: 0.045, fem: 0.03, Tc: 3 }, MULTI], winter: [{ std: 0.045, fem: 0.03, Tc: 3 }, MULTI],
  '3a': [{ rise: 0.06 }, 'The study\'s own seabed temperatures ask for 4% less loss in aluminium than its stated conductivity gives.'], '3b': [{ rise: 0.06 }, 'As 3a.'], '4a': [{ rise: 0.06 }, 'As 3a.'], '4b': [{ rise: 0.06 }, 'As 3a.']
};
export const MISS = {
  '0-5': 'How the cover cools: 10 W/m2K.', '1-1': 'The tape between screen and sheath has no layer of its own in the tool, so its resistance is counted in the jacket.', '1-2': 'As 1-1.', '6': 'As 1-1.',
  eirgrid: 'The lengths of the cross-bonded sections. 1 : 1 : 1.2 gives the sheath loss printed.', sheringham: 'The trefoil runs print 250 mm between phases. All six of their figures fit 200 mm, with the top cable 1.2 m down.'
};
