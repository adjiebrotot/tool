import { panelField, tableLines, tableFacts, num, GREY } from './common.js';
export default { kind: 'ew', page: 'east-west-table', group: 'panel', name: 'East-west table', words: 'east west dome roof panel module', table: true,
  about: 'Two sides of panels back to back, one to the morning and one to the evening.',
  make: S => ({ tilt: S.pick.mount === 'ew' && S.pick.tilt || 10 }),
  shape: (p, [w, l]) => [['r', -w / 2, -l / 2, w, l, 'body'], ['l', [[0, -l / 2], [0, l / 2]], 'body'], ...tableLines(w, l)],
  solid: (p, [w, l], j) => Array.from({ length: j.P.n }, (_, q) => ({ post: [0.06, 1.5], at: [0, (q - (j.P.n - 1) / 2) * j.P.gap, 0], c: GREY })),
  groups: [{ title: 'Table', rows: [panelField, num('tilt', 'Tilt of the two sides', '°', 0, 45, { def: 10 })] }], facts: tableFacts, farm: 'Its size is the whole farm’s, under Design.' };
