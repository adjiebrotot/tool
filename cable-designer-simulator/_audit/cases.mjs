/* The scenes used to check the engine, as documents of the kind the tool saves. */
const cab = (id, o) => ({ id, ...o }), circ = o => ({ id: '1', cable: 'a', form: 'tre', d: 1, bond: 'single', on: true, load: { mode: 'amp' }, ...o });
export const C132 = cab('a', { name: '132 kV 630 Cu', U: 132, con: { mat: 'cu', area: 630, shape: 'stranded', d: 30.3 }, cs: { t: 1.5 }, ins: { mat: 'xlpe', t: 15.5 }, is: { t: 1.3 }, sh: { type: 'al', t: 0.8 }, jk: { mat: 'pe', t: 3.5 } });
export const C33 = cab('b', { name: '33 kV 240 Al', U: 33, con: { mat: 'al', area: 240, shape: 'compact', d: 18.4 }, cs: { t: 0.7 }, ins: { mat: 'xlpe', t: 8 }, is: { t: 0.7 }, ms: { type: 'wire', mat: 'cu', n: 45, d: 1, lay: 400 }, sh: { type: 'none' }, jk: { mat: 'pe', t: 2.4 } });
export const C33T = cab('a', { name: '33 kV 3x240 Cu', cores: 3, U: 33, con: { mat: 'cu', area: 240, shape: 'compact', d: 18.1 }, cs: { t: 0.8 }, ins: { mat: 'xlpe', t: 8 }, is: { t: 0.8 }, ms: { type: 'tape', mat: 'cu', t: 0.1 }, sh: { type: 'none' }, lay: { sep: true }, bed: { t: 1.5 }, arm: { type: 'steel', n: 60, d: 3.15, lay: 1200, loss: 'fem' }, jk: { mat: 'pvc', t: 3.5 } });
export const C220T = cab('a', { name: '220 kV 3x1000 Cu', cores: 3, U: 220, con: { mat: 'cu', area: 1000, shape: 'compact', d: 37.9 }, cs: { t: 2 }, ins: { mat: 'xlpe', t: 23 }, is: { t: 1.3 }, wb: { t: 0.6 }, sh: { type: 'pb', t: 3.1 }, ij: { mat: 'semi', t: 3.1 }, lay: { sep: true }, bed: { t: 1.5 }, arm: { type: 'ss', n: 110, d: 6, lay: 3000 }, jk: { mat: 'pp', t: 4 } });
export const C400M = cab('a', { name: '400 kV 2500 Cu', U: 400, con: { mat: 'cu', area: 2500, shape: 'milliken', d: 64, ks: 0.62, kp: 0.62 }, cs: { t: 2 }, ins: { mat: 'xlpe', t: 27 }, is: { t: 1.5 }, sh: { type: 'al', t: 2 }, jk: { mat: 'pe', t: 5 } });
/* TB 880 case 7, every input from the published report */
export const CDC = cab('a', { name: '320 kV HVDC 2000 Cu', sys: 'dc', U: 320, con: { mat: 'cu', area: 2000, shape: 'stranded', d: 51.6, r20: 0.009 }, tape: { t: 0.65, rho: 12 }, cs: { t: 2 }, ins: { mat: 'xlpe', t: 16 }, is: { t: 1.5 }, wb: { t: 0.8, rho: 12 }, sh: { type: 'pb', t: 2.3 }, ij: { mat: 'pe', t: 3.25, rho: 2.66 }, bed: { t: 0.4, rho: 6 }, arm: { type: 'steel', two: true, flat: true, n: 40, d: 2.5, w: 7.5, lay: 1000 }, jk: { mat: 'pp', t: 4 }, lim: { c: 70 } });
const duct = (i, x, d, o = {}) => ({ type: 'duct', id: 'd' + i, name: 'Duct ' + i, x, d, di: 150, do: 160, mat: 'pe', ...o });

export const FEM = {
  flat1: { cables: [C132], circuits: [circ({ form: 'flat', s: 250 })] },
  flat2: { cables: [C132], circuits: [circ({ form: 'flat', s: 250, bond: 'both' })] },
  tre1: { cables: [C132], circuits: [circ({})] },
  tre2: { cables: [C132], circuits: [circ({ bond: 'both' })] },
  mixed: { cables: [C132, C33], circuits: [circ({ form: 'flat', s: 250 }), circ({ id: '2', cable: 'b', x: 0.9, d: 0.8, bond: 'both', load: { mode: 'cur', I: 350 } })] },
  soil: { cables: [C132], circuits: [circ({ x: 0.1 })], parts: [{ type: 'fill', id: 'f', x: 0, d: 1, w: 0.7, h: 0.5, rho: 0.6 }], scene: { layers: [{ d: 0.5, rho: 1.8 }], rho: 1.1 } },
  dry: { cables: [C132], circuits: [circ({ form: 'flat', s: 250 })], scene: { dry: true, tCrit: 45, rhoDry: 2.5 } },
  plate: { cables: [C132], circuits: [circ({ form: 'flat', s: 250 })], parts: [{ type: 'plate', id: 'p', shape: 'plate', x: 0, d: 0.85, w: 0.8, t: 5, mat: 'steel', mu: 200 }] },
  steam: { cables: [C132], circuits: [circ({})], parts: [{ type: 'heat', id: 'h', x: 0.8, d: 1.3, dia: 300, mode: 'T', T: 120, ins: 50, rhoIns: 25 }] },
  three: { cables: [C33T], circuits: [circ({ bond: 'both' })] },
  export: { cables: [C220T], circuits: [circ({ bond: 'both' })], scene: { type: 'subsea', rhoSea: 0.7, tSea: 10 } },
  ducts: { cables: [C132], circuits: [circ({ form: 'flat', s: 300 })], parts: [duct(1, -0.3, 1, { rest: 'centre' }), duct(2, 0, 1, { rest: 'centre' }), duct(3, 0.3, 1, { rest: 'centre' }), duct(4, 0.6, 1, { fill: 'water' })] },
  pipe: { cables: [C132], circuits: [circ({})], parts: [duct(1, 0, 1, { di: 250, do: 264, mat: 'steel', mu: 200, rest: 'centre' })] },
  milliken: { cables: [C400M], circuits: [circ({ form: 'flat', s: 400 })] },
  hvdc: { cables: [CDC], circuits: [circ({ form: 'flat', s: 2000 })], scene: { type: 'subsea', rhoSea: 0.8, tSea: 15 } },
  film: { cables: [C132], circuits: [circ({ form: 'vert', s: 200, d: 0.7 })], scene: { surf: 'conv', hSurf: 10 } }
};
