// Both equipment and arrangement drawings use model metres. Keep alternate
// switch positions, door swings and buried work separate from visible edges.
export function lineTypes(g) {
  g(0, 'TABLE'); g(2, 'LTYPE'); g(70, 2);
  g(0, 'LTYPE'); g(2, 'CONTINUOUS'); g(70, 0); g(3, 'Solid line'); g(72, 65); g(73, 0); g(40, 0);
  g(0, 'LTYPE'); g(2, 'HIDDEN'); g(70, 0); g(3, 'Hidden line'); g(72, 65); g(73, 2);
  g(40, 0.16); g(49, 0.12); g(49, -0.04);
  g(0, 'ENDTAB');
}

export function layerRecord(g, name, colour) {
  g(0, 'LAYER'); g(2, name); g(70, 0); g(62, colour);
  g(6, /-HIDD|-[DF]$/.test(name) ? 'HIDDEN' : 'CONTINUOUS');
}

export function hiddenLayer(s) {
  if (s.fdn || (s.hid && s.cls === 'conc')) return ['S-FDN-HIDD', 9];
  if (s.cls === 'future' || (s.hid && ['cable', 'trench', 'egrid'].includes(s.cls))) return ['C-UTIL-HIDD', 8];
  if (s.hid) return ['E-EQPT-HIDD', 8];
}

// A line of text as an R12 file holds it: on one line, and a character past ASCII (×, Ω, √, ²) by its
// code, which every program reads the same whatever code page it opens the file in
export const dxfText = s => String(s).replace(/\u2063/g, '').replace(/[\r\n]+/g, ' ').replace(/[^\x20-\x7e]/g, c => '\\U+' + c.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0'));
