import { num, fmt } from './common.js';
import { lineLength } from './road.js';
export default { kind: 'fence', page: 'fence-and-gate', group: 'site', name: 'Fence and gate', words: 'fence gate security perimeter', line: true, ring: true,
  about: 'Follows the boundary at a set distance inside it, with one gate.',
  make: () => ({ off: 3, gate: 6 }), shape: () => [], solid: () => [],
  groups: [{ title: 'Fence', rows: [[num('off', 'Inside the boundary', 'm', 0, 100, { def: 3 }), num('gate', 'Gate', 'm', 1, 30, { def: 6 })], num('cost', 'Cost', 'US$', 0, 1e9, { def: 0 })] }], facts: (p, S) => [['Length', fmt(lineLength([...p.line, p.line[0]])) + ' m']] };
