/* References for reviewing a typical arrangement. Standards define duties,
   ratings or installation requirements, not the envelope of a particular unit. */
export const REVIEW = {
  cb: ['IEC 62271-100', 'Check the pole centres, interrupter arrangement and terminal loads. The external indicator shows the position of the enclosed contacts.'],
  cbdt: ['IEC 62271-100', 'Check bushing angles, tank supports and clearance around the bushing CTs. The contacts operate inside the tank.'],
  ds: ['IEC 62271-102', 'Check the open blade envelope and contact alignment. The integral earth blades interlock with the main blades. Verify isolation separately.'],
  es: ['IEC 62271-102', 'Check the hinge, earth braid and fixed jaw against the full blade sweep.'],
  ct: ['IEC 61869-2', 'Confirm P1 and P2 orientation, core duties and the secondary cable entry.'],
  vt: ['IEC 61869-3', 'Check primary insulation, the neutral connection and the secondary box position.'],
  cvt: ['IEC 61869-5', 'Check stack height, carrier phases and the permissible load on the cap before mounting a line trap.'],
  sa: ['IEC 60099-4', 'Check the installed housing, grading rings and earth lead to the discharge counter.'],
  lt: ['IEC 60353', 'Check the supported mass and lead clearances. A trap on a CVT shares its position along the bay.'],
  pi: ['IEC 60273 / IEC 62231', 'Check flange bolt circles, cantilever load and conductor clamp size.'],
  cse: ['IEC 60502-4 / IEC 60840 / IEC 62067', 'Use the standard for the cable voltage. Check the entry bend, sheath bond and termination height.'],
  gantry: ['IEC 60826 / IEC 60383', 'Check phase spacing, tension loads and earthwire attachment levels against the line design.'],
  tower: ['EN 50341-1 / IEC 60826 / IEC 60383', 'A first tower to size the site by. Take the tower family, its body and arm geometry, the ground clearance under the span\'s sag and the terminal loads from the line design.'],
  tx: ['IEC 60076 / IEC 60137', 'Confirm bushing centres, cooler removal space, transport mass, oil volume and bund capacity.'],
  reactor: ['IEC 60076-6', 'Verify the neutral lead, bushing centres, radiator envelope and oil containment.'],
  capbank: ['IEC 60871-1', 'Check rack spacing, series groups, discharge devices and access inside the fence.'],
  ner: ['IEC 60076-25', 'Check rated current, duration, entry clearances and ventilation.'],
  zig: ['IEC 60076-6', 'Check the zero sequence impedance against the earth fault current wanted, its short-time rating and the neutral\'s connection.'],
  aux: ['IEC 60076', 'Confirm the mounting, HV termination and LV cable exit.'],
  bld: ['IEC 61936-1 / IEC 62485-2', 'Check exit routes, panel withdrawal space and battery ventilation against the room layout.'],
  kiosk: ['IEC 60529 / IEC 62208', 'Verify the enclosure rating, cable entry and door swing above the plinth.'],
  fw: ['IEC 61936-1', 'Check the extent of the barrier against adjacent oil equipment. Verify the fire resistance of panels and joints separately.'],
  barrier: ['IEC 61936-1', 'Check the stand-off to every live part inside, the height, the bond to the earth grid and the lock on the gate.'],
  mast: ['IEEE 998', 'Check the finial elevation against the shielding study. Confirm wind loads and foundation reactions.'],
  dg: ['ISO 8528', 'Verify exhaust clearance, airflow, service doors, fuel storage and containment.'],
  road: ['IEC 61936-1 and local road requirements', 'Verify gradients, axle loads and the delivery vehicle swept path at each bend.'],
  trench: ['IEC 61936-1 / IEC 60287', 'Check the usable section, cover load class and cable spacing against the thermal study.'],
  duct: ['IEC 61936-1 / IEC 60287', 'Verify cover to the top duct, concrete surround, cable pulling limits and the road loading.'],
  wire: ['IEC 61936-1 / IEC 60287 / IEC 60865-1', 'A connection drawn by hand. Size the conductor or cable for its current and short-circuit duty, and check its clearances, sag and terminal loads.'],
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
