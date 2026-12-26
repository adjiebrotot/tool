/* ── ABBREVIATIONS: this tool's terms (SharedAbbr in ../shared.js) ──
   Loaded right after shared.js on every page of this tool, so no other tool downloads them and the
   same letters can mean something else elsewhere. */

/* ── Cable Designer & Simulator ── */
SharedAbbr.glossary('cable-designer-simulator', {
  FEM:  { en: ['Finite Element Method', 'the section is cut into small triangles and the heat, magnetic and electric equations are solved on them'],
          id: ['Finite Element Method', 'metode elemen hingga: penampang dibagi menjadi segitiga-segitiga kecil, lalu persamaan panas, medan magnet, dan medan listrik diselesaikan pada jaringan segitiga itu'] },
  XLPE: { en: ['Cross-Linked Polyethylene', 'the usual solid insulation of modern power cables'],
          id: ['Cross-Linked Polyethylene', 'isolasi padat yang lazim dipakai pada kabel daya modern'] },
  EPR:  { en: ['Ethylene Propylene Rubber', 'a rubber insulation, softer than XLPE and lossier'],
          id: ['Ethylene Propylene Rubber', 'isolasi karet, lebih lentur daripada XLPE tetapi rugi dielektriknya lebih besar'] },
  PPL:  { en: ['Polypropylene Paper Laminate', 'paper and film tapes used in oil-filled cables at the highest voltages'],
          id: ['Polypropylene Paper Laminate', 'pita kertas berlapis film untuk kabel minyak pada tegangan tertinggi'] },
  GMD:  { en: ['Geometric Mean Distance', 'the single spacing that stands in for an uneven layout of phases'],
          id: ['Geometric Mean Distance', 'satu nilai jarak pengganti untuk susunan fasa dengan jarak antarfasa yang tidak sama'] },
  DTS:  { en: ['Distributed Temperature Sensing', 'an optical fibre that reads temperature along the cable'],
          id: ['Distributed Temperature Sensing', 'serat optik yang mengukur suhu di sepanjang kabel'] },
});

/* ── The builder ── its reader designs cables, so these stay undecorated there */
SharedAbbr.glossary('cable-designer-simulator/builder', { FEM: null, XLPE: null, EPR: null, PPL: null, GMD: null, DTS: null });
