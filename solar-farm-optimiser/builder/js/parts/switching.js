import { num, fmt, CONCRETE, WHITE } from './common.js';
export default { kind: 'switching', page: 'switching-station', group: 'grid', name: 'Switching station', words: 'switching station collector switchgear', single: true, resize: ['w', 'l'],
  about: 'Gathers the circuits inside the farm, so one feeder goes on to the grid.',
  shape: (p, [w, l]) => [['r', -w / 2, -l / 2, w, l, 'pad'], ['r', -w * 0.35, -l * 0.3, w * 0.7, l * 0.6, 'body'], ['l', [[-w * 0.25, -l * 0.2], [w * 0.25, l * 0.2]], 'body']],
  solid: (p, [w, l]) => [{ box: [w, l, 0.15], at: [0, 0, 0], c: CONCRETE }, { box: [w * 0.7, l * 0.6, 3.2], at: [0, 0, 0.15], c: WHITE }],
  kit: () => [{ yard: 'switching' }],
  groups: [{ title: 'Pad', rows: [[num('w', 'Width', 'm', 4, 200, { def: 20 }), num('l', 'Length', 'm', 4, 200, { def: 12 })], num('level', 'Level', 'm', -500, 9000, { blank: 'So cut equals fill' })] }],
  facts: (p, S) => S.fig && S.fig.feeder ? [['Feeder to the grid', fmt(S.fig.feeder.length / 1000, 2) + ' km'], ['Circuits', fmt(S.fig.circuits.length)]] : [] };
