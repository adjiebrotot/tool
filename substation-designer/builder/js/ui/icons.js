/* Component glyphs: the single-line symbols of IEC 60617 where there is one (breaker, disconnector,
   earthing switch, instrument transformers, arrester, transformer), a plain pictogram where not.
   24 x 24, drawn in currentColor. */

const P = {
  cb: '<path d="M12 2v6M12 16v6"/><rect x="8" y="8" width="8" height="8" rx="1"/>',
  cbdt: '<path d="M12 2v5M12 17v5"/><rect x="6.5" y="7" width="11" height="10" rx="3"/><path d="M9.5 12h5"/>',
  hyb: '<path d="M12 2v5M9.8 7h4.4M12 11.5 8.6 6.8M12 11.5v1.5M12 18v4"/><rect x="9.5" y="13" width="5" height="5" rx=".8"/><path stroke-dasharray="4 1.8 .8 1.8" d="M5.5 4.4h13v15.2h-13z"/>',
  ds: '<path d="M12 2v6M10 8h4M12 22v-6M12 16 7.2 9.2"/><circle cx="12" cy="16" r=".9" fill="currentColor"/>',
  es: '<path d="M12 2v6M10 8h4M12 15 7.5 9"/><path d="M12 15v3M7 18h10M9 20h6M11 22h2"/>',
  ct: '<path d="M12 2v20"/><circle cx="12" cy="12" r="4.5"/>',
  vt: '<path d="M12 2v4"/><circle cx="12" cy="9.5" r="3.5"/><circle cx="12" cy="14.5" r="3.5"/><path d="M12 18v1.5M8.5 19.5h7M10.5 21.5h3"/>',
  cvt: '<path d="M12 2v4M7.5 6h9M7.5 8.6h9M12 8.6v2.4"/><circle cx="12" cy="14.5" r="3.5"/><path d="M12 18v1.5M8.5 19.5h7M10.5 21.5h3"/>',
  sa: '<path d="M12 2v4"/><rect x="9" y="6" width="6" height="10" rx="1"/><path d="M12 8v6M10.6 12.4 12 14l1.4-1.6"/><path d="M12 16v2.5M8 18.5h8M10 20.5h4"/>',
  lt: '<path d="M12 2v3M12 19v3"/><path d="M12 5c3.2 0 3.2 3.5 0 3.5s-3.2 3.5 0 3.5 3.2 3.5 0 3.5-3.2 3.5 0 3.5"/><path d="M7 6.5v11M17 6.5v11"/>',
  pi: '<path d="M12 2v3M9 5h6M8 8h8M9 11h6M8 14h8M9 17h6"/><path d="M10 17v4h4v-4"/>',
  cse: '<path d="M12 2v4M9 6h6l-1.2 9h-3.6z"/><path d="M12 15v2.5c0 2-2.5 2-2.5 4.5"/>',
  gantry: '<path d="M4.5 22V4M19.5 22V4M3 5h18M3 8h18M4.5 8 8 5M19.5 8 16 5M8 8v3M12 8v3M16 8v3"/>',
  tower: '<path d="M8 22 11 2h2l3 20M11 2 9.5 12M13 2l1.5 10M9 15l6 4M15 15l-6 4M4 7h16M5.5 12h13M4 7v2M20 7v2M5.5 12v2M18.5 12v2"/>',
  tx: '<circle cx="12" cy="8.5" r="5"/><circle cx="12" cy="15.5" r="5"/>',
  tx3: '<circle cx="12" cy="7.4" r="4.6"/><circle cx="8.6" cy="14.6" r="4.6"/><circle cx="15.4" cy="14.6" r="4.6"/>',
  pst: '<circle cx="12" cy="8.5" r="4.7"/><circle cx="12" cy="15.5" r="4.7"/><path d="M4.5 19.5 19 5M19.5 9V4.5H15"/>',
  reactor: '<path d="M12 2v5M12 12h5M12 17v5"/><path d="M12 7a5 5 0 1 0 5 5"/>',
  bld: '<path d="M4 21V10l8-5.5 8 5.5v11z"/><path d="M10 21v-5h4v5M7 12h2M15 12h2"/>',
  kiosk: '<rect x="6.5" y="3.5" width="11" height="17" rx="1"/><path d="M6.5 8h11M14.5 12v3"/>',
  fw: '<rect x="3" y="7" width="18" height="10"/><path d="M6 17l4-10M11 17l4-10M16 17l4-10"/>',
  nwall: '<path d="M21 4H4v16h17v-3H7V7h14z"/><path d="M10.5 10.5v3M13.5 9.5q2 2.5 0 5M16.5 8.5q3.2 3.5 0 7"/>',
  dg: '<rect x="3" y="8" width="18" height="10" rx="1"/><path d="M6 8V4.5h3V8M5 18v2.5M19 18v2.5M18 11v4M15.5 11v4"/><circle cx="9" cy="13" r="2.8"/>',
  duct: '<path d="M2.5 6h19M2.5 18h19"/><path d="M7 6v12M17 6v12" stroke-dasharray="2 1.8"/><circle cx="12" cy="9.8" r="1.6"/><circle cx="12" cy="14.2" r="1.6"/>',
  mast: '<path d="M8.5 22 11 3h2l2.5 19M9.8 15h4.4M10.5 9h3"/><path d="M17 3l-1.8 3h2.6L16 9.5"/>',
  trench: '<path d="M3 8v8h18V8"/><circle cx="8" cy="13" r="1.4"/><circle cx="12" cy="13" r="1.4"/><circle cx="16" cy="13" r="1.4"/>',
  'wire:cond': '<path d="M3 5v3M21 5v3"/><path d="M3 8c4 6.5 14 6.5 18 0"/><circle cx="3" cy="4" r="1.4"/><circle cx="21" cy="4" r="1.4"/>',
  'wire:tube': '<path d="M2 7h20M2 10h20"/><path d="M6 10v10M18 10v10M4 13.5h4M4 16.5h4M16 13.5h4M16 16.5h4"/>',
  'wire:cable': '<path d="M3 4v7c0 4 3 4 6 4h6c3 0 6 0 6 4v1"/><circle cx="3" cy="3.4" r="1.2"/><circle cx="21" cy="20.6" r="1.2"/><path d="M8 11.5h8" stroke-dasharray="2 1.8"/>',
  'wire:line': '<path d="M3 21V7M1.4 9h3.2M3 8c5 7 11 8 18 3"/><path d="M17.5 21 21 4l1.6 17M18.6 11h4M18 16h4.4"/>',
  'wire:lv': '<path d="M3 5h6c4 0 3 14 7 14h5"/><circle cx="3" cy="5" r="1.2"/><path d="m13 3-2.6 4.4h4L12 12"/>',
  'wire:neu': '<path d="M3 5h5c4 0 3 8 7 8h3"/><circle cx="3" cy="5" r="1.2"/><path d="M18 13v4M14.5 17h7M16 19.4h4M17.3 21.8h1.4"/>',
  'wire:ctrl': '<path d="M4 6h5c3 0 3 12 6 12h5M4 9h4c3 0 3 12 6 12M4 3h6c3 0 3 12 6 12h4" stroke-width="1.2"/>',
  'wire:ew': '<path d="M4 21 6 4l2 17M16 21l2-17 2 17M6 4c3 4 9 4 12 0"/>',
  'wire:earth': '<path d="M12 3v9M6 12h12M8.5 15.5h7M11 19h2"/>',
  road: '<path d="M3 6h18M3 18h18M3.5 12h3M10 12h4M17.5 12h3"/>',
  gab: '<path d="M21 15H12"/><circle cx="12" cy="15" r="2.6"/><path d="M12 12.4V3M10.2 13.2 4.6 6.4M13.8 13.2l5.6-6.8M10.4 5h3.2M10.4 7.5h3.2M10.4 10h3.2M12 17.6V21M9 21h6"/>',
  capbank: '<path d="M12 2v8M6 10h12M6 14h12M12 14v8"/>',
  hfilter: '<path d="M10 2v3.5M5 5.5h10M5 8.5h10M10 8.5V11c4 0 4 3 0 3 4 0 4 3 0 3 4 0 4 3 0 3v2M10 10.2h8v2M16.6 12.2h2.8v5.6h-2.8zM18 17.8v3h-8"/>',
  ner: '<path d="M12 2v3l3 1.6-6 3 6 3-6 3 3 1.4v2"/><path d="M12 18v1M8 19h8M10 21h4"/>',
  zig: '<path d="M12 2v3.5"/><circle cx="12" cy="11" r="5.5"/><path d="M12 11V7.6l1.6-.9M12 11l-2.9 1.7.1 1.8M12 11l2.9 1.7 1.5-.9M12 16.5v2M8.5 18.5h7M10.3 20.7h3.4"/>',
  barrier: '<path d="M3 20V7M9 20V7M15 20V7M21 20V7M3 8h18M3 18h18"/><path d="M3 13l5-5M3 18 13 8M8 18 18 8M13 18l8-8M18 18l3-3M3 13l5 5M3 8l10 10M8 8l10 10M13 8l8 8M18 8l3 3" stroke-width=".8"/>',
  fence: '<path d="M3 21V6l2-3M12 21V6l2-3M21 21V6l2-3M3 8.5h18M3 19h18M4 4.6h18"/><path d="M3 14l5.5-5.5M5 19 15.5 8.5M12 19l9-9M19 19l2-2M3 12l7 7M6.5 8.5 17 19M13.5 8.5 21 16" stroke-width=".8"/>',
  gate: '<path d="M3 21V5M21 21V5M3 7.5h8.2V19H3M21 7.5h-8.2V19H21"/><path d="M3 19 11.2 7.5M21 19 12.8 7.5" stroke-width="1"/>',
  light: '<path d="M7 22V4h8M5 22h4"/><path d="M13 4h7l1 3h-9z"/><path d="M13 10l-1.6 4M16.5 10v4M20 10l1.6 4" stroke-width="1.2"/>',
  cctv: '<path d="M5 22V3M3 22h4M5 8h3"/><path d="m8.4 5.6 11 3-1.2 4.5-11-3z"/><path d="m19.2 9.6 2 .5-.6 2.4-2-.5"/>',
  aux: '<circle cx="12" cy="9.5" r="3.8"/><circle cx="12" cy="14.5" r="3.8"/><path d="M12 2v3.7M12 18.3V22"/>',
  // Whole bays and the yard
  'bay:line': '<path d="M12 2 7 22M12 2l5 20M8.4 8h7.2M7 13.5h10M9.7 8l4.9 5.5M14.3 8l-4.9 5.5M6 18h12"/>',
  'bay:cable': '<path d="M12 2v5M8.5 7h7l-1.5 8h-4z"/><path d="M12 15v2c0 2.5-3 2.5-3 5M15 22c0-1.5 1-2 2-2.5"/>',
  'bay:tx': '<path d="M12 2v3"/><circle cx="12" cy="10" r="4.5"/><circle cx="12" cy="15.5" r="4.5"/><path d="M12 20v2"/>',
  'bay:coupler': '<path d="M3 4h18M3 20h18M7 4v5M17 20v-5M7 9h4M13 15h4"/><rect x="10" y="9.5" width="4" height="5" rx=".6"/><path d="M11 9h-4M13 15v-.5"/>',
  'bay:section': '<path d="M2 12h3M19 12h3M5 12l3-2.6M16 9.4l3 2.6"/><rect x="9" y="9" width="6" height="6" rx=".6"/>',
  'bay:vt': '<path d="M3 4h18M12 4v4"/><circle cx="12" cy="11.5" r="3.5"/><circle cx="12" cy="16.5" r="3.5"/>',
  'bay:spare': '<path d="M6 3h12v18H6z" stroke-dasharray="2.6 2.2"/><path d="M12 9v6M9 12h6"/>',
  bus: '<path d="M2.5 7h19M2.5 12h19M2.5 17h19"/><path d="M6 7v-3M12 12V4M18 17V4" stroke-width="1.2"/>',
  yard: '<path d="M3 20V8M10 20V8M14 20V8M21 20V8M2 9h9M13 9h9M2 13h20"/><path d="M6.5 13v4M17.5 13v4"/>',
  board: '<rect x="3" y="4.5" width="18" height="15" rx="1"/><path d="M9 4.5v15M15 4.5v15M4.8 8.5h2.4M10.8 8.5h2.4M16.8 8.5h2.4"/><circle cx="6" cy="14" r="1.1"/><circle cx="12" cy="14" r="1.1"/><circle cx="18" cy="14" r="1.1"/>',
  site: '<path d="M3 5h18v14H3z" stroke-dasharray="3 1.6 1 1.6"/><path d="M7 9h10v6H7z"/>',
  design: '<rect x="3" y="3" width="18" height="18" rx="1.5"/><path d="M13 21v-6h8M13 18h8"/>',
};

export function glyph(key) {
  const body = P[key] || P.design;
  return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + body + '</svg>';
}

// The colour family a component's glyph takes (style.css --sdb-cat-*)
export function catOf(group) { return 'var(--sdb-cat-' + (group || 'site') + ')'; }
