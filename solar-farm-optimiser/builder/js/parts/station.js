import { num, fmt, WHITE, CONCRETE, DARK } from './common.js';
export const stationFacts = (p, S) => {
  const s = S.fig && S.fig.stations.find(q => q.id === p.id || q.name === p.name); if (!s) return []; const inv = S.job.D.inverters[S.pick.inv], load = s.dc / Math.max(1e-9, S.fig.ratio * s.out);
  return [['Type', `${inv.name}, ${fmt(100 * inv.eff, 1)}%`], ['Tables it serves', `${fmt(s.tables)} of ${fmt(s.allowed)} allowed`, s.over ? 'is-bad' : ''], ['Load at peak', s.dc >= s.out ? '100%, no room left' : fmt(100 * s.dc / s.out) + '%'], ['Panels it serves', fmt(s.dc, 2) + ' MW'], ...(s.circuit ? [['Circuit', s.circuit]] : []), ...(s.made != null && S.h ? [['Pad level', fmt(s.made, 2) + ' m']] : [])];
};
const pad = [num('padL', 'Pad length', 'm', 5, 100, { def: S => S.job.K.padL }), num('padW', 'Pad width', 'm', 3, 100, { def: S => S.job.K.padW })];
export const stationGroups = (label, unit) => [{ title: 'Inverter', rows: [num('mw', label, unit, 0.1, 50, { def: S => S.job.K.stationMW })] }, { title: 'Pad', rows: [pad, num('level', 'Level', 'm', -500, 9000, { blank: 'So cut equals fill', tip: 'Left empty, the level is set so the soil dug fills the pad.' })] }];
export default { kind: 'station', page: 'central-inverter-station', group: 'inv', name: 'Central inverter station', words: 'inverter central pcs skid station transformer', station: true, resize: ['padW', 'padL'],
  about: 'Turns the direct current of many tables into alternating current, and steps it up.',
  shape: (p, [w, l]) => [['r', -w / 2, -l / 2, w, l, 'pad'], ['r', -1.5, -6.1, 3, 12.2, 'body'], ['l', [[-1.5, 1.2], [1.5, 1.2]], 'body'], ['c', 0, 3.6, 0.8, 'body'], ['l', [[-1.5, -3], [1.5, -3]], 'thin']],
  solid: (p, [w, l]) => [{ box: [w, l, 0.12], at: [0, 0, 0], c: CONCRETE }, { box: [2.5, 6.1, 2.7], at: [0, -3, 0.12], c: WHITE }, { box: [2.4, 3.2, 2.3], at: [0, 2.2, 0.12], c: DARK }, { box: [2.4, 2, 2.4], at: [0, 5, 0.12], c: WHITE }],
  kit: (p, wl, J) => [{ piece: 'inverter', at: [0, -3.9], turn: 90 }, { piece: (p.mw || J.K.stationMW) > 3 ? 'tx5' : 'tx2', at: [0, 2.3], turn: 90 }, { piece: 'rmu', at: [0, 6.7], turn: 90 }],
  groups: stationGroups('Rating', 'MW'), facts: stationFacts };
