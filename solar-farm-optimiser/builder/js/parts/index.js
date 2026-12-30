/* Every part the reader can place, in the order the panel shows them. One file a part. */
import track from './track.js'; import fixed from './fixed.js'; import ew from './ew.js'; import block from './block.js';
import station from './station.js'; import string from './string.js'; import transformer from './transformer.js';
import battery from './battery.js'; import yard from './yard.js';
import grid from './grid.js'; import switching from './switching.js'; import cable from './cable.js';
import road from './road.js'; import fence from './fence.js'; import weather from './weather.js';
export { GROUPS } from './common.js';
export const PARTS = [track, fixed, ew, block, station, string, transformer, battery, yard, grid, switching, cable, road, fence, weather];
export const PART = Object.fromEntries(PARTS.map(p => [p.kind, p]));
