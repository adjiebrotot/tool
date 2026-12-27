/* ── ABBREVIATIONS: this tool's terms (SharedAbbr in ../shared.js) ──
   Loaded right after shared.js on every page of this tool, so no other tool downloads them and the
   same letters can mean something else elsewhere. */

/* ── Cable Designer & Simulator ── */
SharedAbbr.glossary('cable-designer-simulator', {
  FEM:  ['Finite Element Method', 'the section is cut into small triangles and the heat, magnetic and electric equations are solved on them'],
  XLPE: ['Cross-Linked Polyethylene', 'the usual solid insulation of modern power cables'],
  EPR:  ['Ethylene Propylene Rubber', 'a rubber insulation, softer than XLPE and lossier'],
  PPL:  ['Polypropylene Paper Laminate', 'paper and film tapes used in oil-filled cables at the highest voltages'],
  GMD:  ['Geometric Mean Distance', 'the single spacing that stands in for an uneven layout of phases'],
  OTC:  ['Offshore Technology Conference', 'its paper 23033 gives formulas for the heat a partly buried pipeline loses'],
  DTS:  ['Distributed Temperature Sensing', 'an optical fibre that reads temperature along the cable'],
});

/* ── The builder ── its reader designs cables, so these stay undecorated there */
SharedAbbr.glossary('cable-designer-simulator/builder', { FEM: null, XLPE: null, EPR: null, PPL: null, GMD: null, OTC: null, DTS: null });
