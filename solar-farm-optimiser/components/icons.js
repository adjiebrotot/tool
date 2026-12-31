/* Solar Farm Site Optimiser: the pictures of parts and tools, 24 by 24, drawn with the colour around them. */
const P = {
  // Panels
  track: '<path d="M4 15.5 20 7.5M12 11.5V20"/>',
  fixed: '<path d="M4 15.5 20 6.5M9 12.8V20M16 8.8V20"/>',
  ew: '<path d="M3 15 12 8l9 7M12 8v12"/>',
  block: '<rect x="4" y="4" width="3.6" height="16"/><rect x="10.2" y="4" width="3.6" height="16"/><rect x="16.4" y="4" width="3.6" height="16"/>',
  // Inverters
  station: '<rect x="3.5" y="5.5" width="17" height="13" rx="1.5"/><path d="M7 12c1.2-3 2.8-3 4 0s2.8 3 5 0"/>',
  string: '<rect x="7" y="3.5" width="10" height="17" rx="1.5"/><path d="M10 8.5h4M10 12h4"/>',
  transformer: '<circle cx="12" cy="8.4" r="4.4"/><circle cx="12" cy="15.6" r="4.4"/>',
  // Batteries
  battery: '<rect x="3" y="7" width="16" height="10" rx="1.5"/><path d="M21.2 10.5v3M8 10v4M12 10v4"/>',
  yard: '<rect x="3.5" y="5" width="7.4" height="5.6" rx="1"/><rect x="13.1" y="5" width="7.4" height="5.6" rx="1"/><rect x="3.5" y="13.4" width="7.4" height="5.6" rx="1"/><rect x="13.1" y="13.4" width="7.4" height="5.6" rx="1"/>',
  // Grid and cables
  grid: '<path d="M12 3 6.5 20.5M12 3l5.5 17.5M8 8h8M6 12.5h12M8.3 15.5h7.4"/>',
  switching: '<rect x="3.5" y="4.5" width="17" height="15" rx="1.5"/><path d="M7.5 15.5 16 8.5"/>',
  cable: '<path d="M3 17h5l7-10h6"/>',
  // Site
  road: '<path d="M8.5 3.5 4.5 20.5M15.5 3.5l4 17M12 5v3M12 11v3M12 17v3"/>',
  fence: '<path d="M6 4.5v15M12 4.5v15M18 4.5v15M3 9h18M3 15h18"/>',
  weather: '<path d="M12 8v12.5M5 6.5h14"/><circle cx="5" cy="6.5" r="1.8"/><circle cx="19" cy="6.5" r="1.8"/>',
  // Land
  boundary: '<path d="M5 9.5 13 4l7 6-3 9.5H7z"/>',
  keep: '<circle cx="12" cy="12" r="8.2"/><path d="M6.2 17.8 17.8 6.2"/>',
  import: '<path d="M12 3.5v10M8 10l4 4 4-4M4 14v6h16v-6"/>',
  measure: '<path d="m3.8 15.6 11.8-11.8 4.6 4.6L8.4 20.2zM8 11.4l2 2M11 8.4l2 2M14 5.4l2 2"/>',
  survey: '<path d="M3.5 18 9 9l4 6 2.5-3.5 5 6.5z"/><path d="M15 4.5h5M17.5 2v5"/>',
  // Earthworks
  level: '<path d="M3 17l5-1.5 2-4.5h6l1.5-3L21 7"/>',
  slope: '<path d="M3 17.5 21 8M4 13l3-1.2 3 .8 4-3.4 3 .6 3.5-2.4"/>',
  shift: '<path d="M12 15V4M8 8l4-4 4 4M4 19.5h16"/>',
  strip: '<path d="M9 3.5 5 20.5M15 3.5l4 17M12 5v3.5M12 11.5V15M12 18v2"/>',
  drain: '<path d="M3 7h4l5 10 5-10h4"/>',
  decide: '<path d="M12 3.5 14 10l6.5 2-6.5 2-2 6.5-2-6.5-6.5-2L10 10z"/>',
  lock: '<rect x="5" y="10.5" width="14" height="9.5" rx="1.8"/><path d="M8.2 10.5V8a3.8 3.8 0 0 1 7.6 0v2.5"/>',
  // Actions
  bolt: '<path d="M13.2 2.5 4.8 13.2h6L10 21.5l9.2-11.4h-6.6z"/>',
  turn: '<path d="M19 12a7 7 0 1 1-2.4-5.3"/><path d="M17.5 2.8v4.4h-4.4"/>',
  down: '<path d="M12 3.5v11M7.5 10.5 12 15l4.5-4.5M4.5 20h15"/>',
  design: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
  money: '<circle cx="12" cy="12" r="8.4"/><path d="M14.8 9c-.4-1-1.5-1.5-2.8-1.5-1.6 0-2.800.8-2.8 2.1 0 2.9 5.8 1.5 5.8 4.5 0 1.3-1.3 2.2-3 2.2-1.5 0-2.7-.6-3.1-1.7M12 5.8v12.4"/>',
  checks: '<path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.2 7.5 9.5 4.3-1.3 7.5-4.9 7.5-9.5V6z"/><path d="M8.8 12.2l2.2 2.2 4.4-4.4"/>',
  sheets: '<path d="M7 3.5h13v13M4 7.5h12.5v13H4z"/><path d="M10.5 16.5h6"/>',
  parts: '<rect x="3.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="13.5" y="3.5" width="7" height="7" rx="1.5"/><rect x="3.5" y="13.5" width="7" height="7" rx="1.5"/><path d="M17 13.5v7M13.5 17h7"/>'
};
export const PATHS = P;
export const icon = (k, cls = '') => `<svg class="${cls || 'gico'}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${P[k] || ''}</svg>`;
