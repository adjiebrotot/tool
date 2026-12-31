/* Solar Farm Site Optimiser: the farm kit's land and heights, for the solar tool's modules.
 *
 * farm-kit/ is shared with the Wind Farm Site Optimiser. These two files of it are plain scripts: a page and
 * a worker find what they make on the global object, Node (the audit) as their default export. */
import * as land from '../farm-kit/land.js';
import * as heights from '../farm-kit/heights.js';

export const Land = land.default || globalThis.FarmLand, Heights = heights.default || globalThis.FarmHeights;
