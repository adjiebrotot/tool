import { fmt } from './common.js';
export default { kind: 'cable', page: 'medium-voltage-cable', group: 'grid', name: 'Medium voltage cable', words: 'mv cable feeder collector circuit 33 kv', line: true,
  about: 'Joins two stations, or a station and the grid, the way you draw it.',
  shape: () => [], solid: () => [], groups: [], facts: (p, S) => [['Length', fmt(len(p.line)) + ' m']], farm: 'The tool picks each section’s size from the MW it carries.' };
const len = l => l.reduce((s, q, i) => i ? s + Math.hypot(q[0] - l[i - 1][0], q[1] - l[i - 1][1]) : 0, 0);
