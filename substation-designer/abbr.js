/* ── ABBREVIATIONS: this tool's terms (SharedAbbr in ../shared.js) ──
   Loaded right after shared.js on every page of this tool, so no other tool
   downloads them and the same letters can mean something else elsewhere.
   Subject-matter jargon only: the vocabulary of substation layout and of the
   standards it is drawn to. No units next to a number. */

/* ── Substation Designer ── */
SharedAbbr.glossary('substation-designer', {
  AIS:   ['Air Insulated Switchgear', 'outdoor switchgear insulated by the air round it, laid out in a yard'],
  BIL:   ['Basic Insulation Level', 'the lightning impulse a piece of equipment is rated to withstand'],
  CB:    ['Circuit Breaker', 'the switch that interrupts fault current'],
  CT:    ['Current Transformer', 'steps the current down for protection and metering'],
  CVT:   ['Capacitor Voltage Transformer', 'a voltage transformer built on a capacitor divider, also a coupling path for carrier signals'],
  DXF:   ['Drawing Exchange Format', 'the CAD file most drawing programs open'],
  FGL:   ['Finished Ground Level', 'the level of the yard surface every height is measured from'],
  GA:    ['General Arrangement', 'the plan drawing that shows where everything sits'],
  GIS:   ['Gas Insulated Switchgear', 'switchgear sealed in SF6 filled enclosures, far smaller than an outdoor yard'],
  GLB:   ['glTF Binary', 'a 3D model file most viewers and BIM tools open'],
  HV:    ['High Voltage'],
  LIWV:  ['Lightning Impulse Withstand Voltage', 'the lightning impulse the insulation is rated to withstand'],
  LV:    ['Low Voltage', 'here, the lower voltage side of the transformers'],
  NER:   ['Neutral Earthing Resistor', 'limits the current of an earth fault on the transformer neutral'],
  ONAF:  ['Oil Natural, Air Forced', 'transformer cooling with fans on the radiators'],
  ONAN:  ['Oil Natural, Air Natural', 'transformer cooling with no pumps or fans'],
  PLC:   ['Power Line Carrier', 'signals sent along the line conductors themselves, kept in the line by a line trap'],
  SF6:   ['Sulphur Hexafluoride', 'the gas that quenches the arc in most high voltage breakers'],
  SLD:   ['Single Line Diagram', 'the circuit of the substation, one line standing for the three phases'],
  SIWV:  ['Switching Impulse Withstand Voltage', 'the switching surge the insulation is rated to withstand, from 300 kV up'],
  Um:    ['Highest voltage for equipment', 'the rated voltage IEC uses to set insulation levels, above the nominal'],
  VT:    ['Voltage Transformer', 'steps the voltage down for protection and metering'],
});
