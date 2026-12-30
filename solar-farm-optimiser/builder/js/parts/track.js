import { panelField, tableLines, tableFacts, GREY } from './common.js';
export default { kind: 'track', page: 'tracker-table', group: 'panel', name: 'Tracker table', one: 'Tracker table', words: 'single axis tracker row panel module', table: true,
  about: 'A row of panels on a steel tube that turns from east to west with the sun.',
  shape: (p, [w, l]) => [['r', -w / 2, -l / 2, w, l, 'body'], ['l', [[0, -l / 2], [0, l / 2]], 'thin'], ...tableLines(w, l)],
  solid: (p, [w, l], j) => [{ box: [0.14, l, 0.14], at: [0, 0, j.P.usual - 0.12], c: GREY }, ...Array.from({ length: j.P.n }, (_, q) => ({ post: [0.07, j.P.usual], at: [0, (q - (j.P.n - 1) / 2) * j.P.gap, 0], c: GREY }))],
  groups: [{ title: 'Table', rows: [panelField] }], facts: tableFacts, farm: 'Its size, turning limit and posts are the whole farm’s, under Design.' };
