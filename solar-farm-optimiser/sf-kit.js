/* Solar Farm Site Optimiser: the farm kit's land and heights, for the solar tool's modules.
 *
 * farm-kit/ is shared with the Wind Farm Site Optimiser. These two files of it are plain scripts: a page and
 * a worker find what they make on the global object, Node (the audit) as their default export.
 *
 * Shared: land.js and heights.js here, builder-shell.js, site-map.js and builder.css in builder/.
 * The solar tool's own, since they answer another question than their namesakes in farm-kit/:
 * sf-cable.js (circuits between rows of panels, not along turbine roads), sf-earth.js (one grid of change
 * under thousands of tables), sf-battery.js (every step of the year, two prices or any) and sf-money.js
 * (its revenue lines and scheme ids are what saved designs and links are keyed on). */
import * as land from '../farm-kit/land.js';
import * as heights from '../farm-kit/heights.js';

export const Land = land.default || globalThis.FarmLand, Heights = heights.default || globalThis.FarmHeights;
