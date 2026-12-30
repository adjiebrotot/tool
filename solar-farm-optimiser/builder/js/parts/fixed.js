import { panelField, tableLines, tableFacts, num, GREY } from './common.js';
export default { kind: 'fixed', page: 'fixed-table', group: 'panel', name: 'Fixed table', words: 'fixed tilt ground mount row panel module', table: true,
  about: 'Panels at one tilt all year, facing the equator.',
  make: S => ({ tilt: S.pick.mount === 'fixed' && S.pick.tilt || 20 }),
  shape: (p, [w, l]) => [['r', -w / 2, -l / 2, w, l, 'body'], ...tableLines(w, l, true)],
  solid: (p, [w, l], j) => Array.from({ length: j.P.n }, (_, q) => ({ post: [0.06, 1.3], at: [(q - (j.P.n - 1) / 2) * j.P.gap, 0, 0], c: GREY })),
  groups: [{ title: 'Table', rows: [panelField, [num('tilt', 'Tilt', '°', 0, 60, { def: 20 }), num('turn', 'Turned from the equator', '°', -180, 180, { def: 0 })]] }], facts: tableFacts, farm: 'Its size and rows of panels are the whole farm’s, under Design.' };
