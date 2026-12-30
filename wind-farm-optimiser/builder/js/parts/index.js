/* Every part, in the order the palette lists them */
import turbine from './turbine.js'; import row from './turbine-row.js'; import own from './turbine-own-height.js';
import tx from './turbine-transformer.js'; import sw from './switching-station.js'; import hub from './grid-connection.js';
import bat from './battery-yard.js'; import inv from './battery-inverter.js';
import pad from './crane-pad.js'; import base from './foundation.js'; import road from './access-road.js';
import mv from './mv-cable.js'; import mast from './wind-mast.js'; import fence from './fence.js';
import { LAND, WORKS, WHO } from './ground.js';

export const CATS = [
  { id: 'turb', name: 'Turbines', parts: [turbine, row, own] },
  { id: 'grid', name: 'Grid', parts: [tx, sw, hub] },
  { id: 'batt', name: 'Batteries and inverters', parts: [bat, inv] },
  { id: 'earth', name: 'Pads and roads', parts: [pad, base, road] },
  { id: 'site', name: 'Cables and site', parts: [mv, mast, fence] },
];
LAND.forEach(q => { q.cat = q.cat || 'turb'; if (q.k === 'hub') q.icon = hub.icon; });
WORKS.forEach(q => { q.cat = 'earth'; }); WHO.forEach(q => { q.cat = 'batt'; });
export const DRAW = [{ id: 'turb', name: 'Land', parts: LAND }, { id: 'earth', name: 'Earthworks', parts: WORKS }, { id: 'batt', name: 'Who decides', parts: WHO }];
export const PARTS = CATS.flatMap(c => c.parts);
export const ALL = PARTS.concat(LAND, WORKS, WHO);
export const byId = id => ALL.find(p => p.id === id);
// The part an item belongs to: a turbine with a height of its own is still a wind turbine
export const partOf = q => (q.k === 'hub' ? hub : ALL.find(p => p.k === q.k && p.fields));
export const svg = (p, size) => `<svg viewBox="0 0 24 24"${size ? ` width="${size}" height="${size}"` : ''} fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p.icon}</svg>`;
