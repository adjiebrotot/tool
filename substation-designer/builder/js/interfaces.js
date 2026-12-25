/* References for reviewing a typical arrangement. Standards define duties,
   ratings or installation requirements, not the envelope of a particular unit. */
export const REVIEW = {
  cb: ['IEC 62271-100', 'Check the pole centres, interrupter arrangement and terminal loads.'],
  cbdt: ['IEC 62271-100', 'Check bushing angles, tank supports and clearance around the bushing CTs.'],
  hyb: ['IEC 62271-205', 'Check the bushing angles, which CTs each side carries and the working order of its interlocks.'],
  ds: ['IEC 62271-102', 'Check the open blade envelope and contact alignment.'],
  es: ['IEC 62271-102', 'Check the hinge, earth braid and fixed jaw against the full blade sweep.'],
  ct: ['IEC 61869-2', 'Confirm P1 and P2 orientation, core duties and the secondary cable entry.'],
  vt: ['IEC 61869-3', 'Check primary insulation, the neutral connection and the secondary box position.'],
  cvt: ['IEC 61869-5', 'Check stack height, carrier phases and the permissible load on the cap before mounting a line trap.'],
  sa: ['IEC 60099-4', 'Check the installed housing, grading rings and earth lead to the discharge counter.'],
  lt: ['IEC 60353', 'Check the supported mass and lead clearances.'],
  pi: ['IEC 60273 / IEC 62231', 'Check flange bolt circles, cantilever load and conductor clamp size.'],
  cse: ['IEC 60502-4 / IEC 60840 / IEC 62067', 'Use the standard for the cable voltage. Check the entry bend, sheath bond and termination height.'],
  gab: ['IEC 60137 / IEC 62271-203', 'Take the insulator, its terminal loads and the enclosure sizes from the switchgear\'s maker.'],
  gantry: ['IEC 60826 / IEC 60383', 'Check phase spacing, tension loads and earthwire attachment levels against the line design.'],
  tower: ['EN 50341-1 / IEC 60826 / IEC 60383', 'For sizing the site only. Take the tower, its ground clearance and its terminal loads from the line design.'],
  tx: ['IEC 60076 / IEC 60137', 'Confirm bushing centres, cooler removal space, transport mass, oil volume and bund capacity.'],
  tx3: ['IEC 60076 / IEC 60137', 'Confirm the bushing centres of all three windings, cooler removal space, transport mass, oil volume and bund capacity.'],
  pst: ['IEC/IEEE 60076-57-1202 / IEC 60137', 'Confirm the S and L bushing centres, the ducts between the two tanks, transport mass, oil volume and bund capacity.'],
  reactor: ['IEC 60076-6', 'Verify the neutral lead, bushing centres, radiator envelope and oil containment.'],
  capbank: ['IEC 60871-1', 'Check rack spacing, series groups, discharge devices and access inside the fence.'],
  syncon: ['IEC 60034-1 / IEC 60034-3 / IEC 60076', 'Confirm the machine\'s outline, rotor withdrawal, foundation loads, busduct levels, cooler airflow and the G distance to the hall.'],
  hfilter: ['IEC 61642 / IEC 60871-1 / IEC 60076-6', 'Check the tuning and every part\'s harmonic current against the harmonic study, and the coils\' clearance to steel with the maker.'],
  statcom: ['IEC 62927 / IEEE 1052 / IEC 60076', 'Check the wall bushing centres, the reactors\' magnetic clearance, cooler noise, transformer oil containment and the auxiliary supply.'],
  ner: ['IEC 60076-25', 'Check rated current, duration, entry clearances and ventilation.'],
  zig: ['IEC 60076-6', 'Check the zero sequence impedance, its short-time rating and the neutral connection.'],
  aux: ['IEC 60076', 'Confirm the mounting, HV termination and LV cable exit.'],
  bld: ['IEC 61936-1 / IEC 62485-2', 'Check exit routes, panel withdrawal space and battery ventilation against the room layout.'],
  kiosk: ['IEC 60529 / IEC 62208', 'Verify the enclosure rating, cable entry and door swing above the plinth.'],
  fw: ['IEC 61936-1', 'Check the extent of the barrier against adjacent oil equipment. Verify the fire resistance of panels and joints separately.'],
  nwall: ['IEC 61936-1 / IEC 60076-10', 'Check the height against the noise study, the gap to coolers and live parts, the ways out and the side the transformer leaves by.'],
  barrier: ['IEC 61936-1', 'Check the stand-off to every live part inside, the height, the bond to the earth grid and the lock on the gate.'],
  mast: ['IEEE 998', 'Check the finial elevation against the shielding study. Confirm wind loads and foundation reactions.'],
  fence: ['IEC 61936-1', 'Check the post footings against the wind on the mesh, the bonds to the earth grid and the ground under it.'],
  gate: ['EN 13241', 'Check the clear width against the largest delivery vehicle, the locks, and the safety edges if a motor drives it.'],
  light: ['EN 12464-2', 'Check the lux levels and the glare by calculation, and how the lamps are reached clear of live parts.'],
  cctv: ['IEC 62676-4', 'Check each camera\'s view against the detail asked for, by day and by night.'],
  dg: ['ISO 8528', 'Verify exhaust clearance, airflow, service doors, fuel storage and containment.'],
  road: ['IEC 61936-1 and local road requirements', 'Verify gradients, axle loads and the delivery vehicle swept path at each bend.'],
  trench: ['IEC 61936-1 / IEC 60287', 'Check the usable section, cover load class and cable spacing against the thermal study.'],
  duct: ['IEC 61936-1 / IEC 60287', 'Verify cover to the top duct, concrete surround, cable pulling limits and the road loading.'],
  wire: ['IEC 61936-1 / IEC 60287 / IEC 60865-1', 'Size it for its current and short-circuit duty, and check its clearances, sag and terminal loads.'],
};

// Use the connection points the conductor router actually sees, including
// the stagger on bus disconnectors. Bay coordinates still need their frame.
export function terminals(R) {
  const rows = [];
  if (R.el) {
    R.term.forEach((phase, i) => {
      // A straight-through routing waypoint has no physical terminal.
      if (R.el.type === 'lt' && !R.live.some(l => l.k === i)) return;
      const seen = new Set();
      for (const [key, p] of Object.entries(phase)) {
        if (seen.has(p.join())) continue;
        seen.add(p.join());
        rows.push(['L' + (i + 1) + ' ' + key.toUpperCase(), R.toWorld(p)]);
      }
    });
  } else {
    for (const [key, value] of Object.entries(R.term)) {
      const many = Array.isArray(value[0]);
      const name = key.replace('Cable', ' entry').toUpperCase();
      if (many) value.forEach((p, i) => rows.push([name + ' ' + (i + 1), p]));
      else rows.push([name, value]);
    }
  }
  return rows;
}
