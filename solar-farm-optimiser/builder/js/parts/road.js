import { num, fmt } from './common.js';
export const lineLength = l => l.reduce((s, q, i) => i ? s + Math.hypot(q[0] - l[i - 1][0], q[1] - l[i - 1][1]) : 0, 0);
export default { kind: 'road', page: 'access-road', group: 'site', name: 'Access road', words: 'road track access gravel', line: true,
  about: 'A gravel road for trucks and cranes. Tables keep off it.',
  make: () => ({ width: 5 }), shape: () => [], solid: () => [],
  groups: [{ title: 'Road', rows: [[num('width', 'Width', 'm', 2, 30, { def: 5 }), num('cost', 'Cost', 'US$', 0, 1e9, { def: 0 })]] }], facts: (p, S) => [['Length', fmt(lineLength(p.line)) + ' m']] };
