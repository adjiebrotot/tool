/* The words on each component page (components-pages.mjs writes the pages). Written under
   .claude/skills/adjie-writing-style/: what the piece is and does, in a substation engineer's
   words, with the figures the Substation Designer draws it from. Per slug:

     kw       the search phrase the page answers (title, h1)
     desc     the meta description's own sentence
     lead     one or two sentences under the h1
     about    paragraphs (HTML allowed) on what it is and where it goes
     variants one sentence per variant id
     keys     the parameters the size table shows beside the overall size
     faq      [question, answer] pairs, plain text                                              */

export const CONTENT = {
  'live-tank-circuit-breaker': {
    kw: 'Live tank circuit breaker CAD model',
    desc: 'Three poles of SF6 interrupters on porcelain columns, a common or per-pole support, and the operating mechanism.',
    lead: 'A three-pole outdoor live tank circuit breaker, drawn from its support height, column and interrupter lengths at the voltage you pick.',
    about: [
      'A live tank breaker carries its interrupter on top of an insulating column, so the interrupter housing is at line voltage. It is the usual AIS breaker from 72.5 kV up in Europe, Asia and Australia: light, cheap to found, and easy to stretch to higher voltages by adding a second or fourth break per pole.',
      'In a bay it sits between the busbar disconnectors and the current transformers, with the designation Q0. The model has its three poles on a common lattice frame up to 170 kV and on a tubular column each from 245 kV, the way makers ship them. The 400 kV size has two interrupters per pole, one each side of a T head.',
    ],
    keys: ['supH', 'colH', 'intH', 'variant'],
    faq: [
      ['What is the difference between a live tank and a dead tank circuit breaker?', 'In a live tank breaker the interrupter sits in a housing at line voltage on top of a porcelain or composite column. In a dead tank breaker the interrupter is inside an earthed metal tank, and bushings bring the line in, which leaves room for current transformers around them.'],
      ['How tall is a 132 kV live tank circuit breaker?', 'The model at 132 kV stands 6.1 m overall: a 2.7 m support, a 1.5 m column, a 1.4 m interrupter and its terminals. Makers\' figures vary by a few hundred millimetres either way.'],
    ],
  },
  'dead-tank-circuit-breaker': {
    kw: 'Dead tank circuit breaker CAD model',
    desc: 'Three earthed tanks on a low frame with inclined bushings, current transformers on the bushings, and a mechanism cabinet.',
    lead: 'A three-tank outdoor dead tank breaker with its bushings leaning out at 22 degrees, sized from tank height and bushing length.',
    about: [
      'A dead tank breaker keeps its interrupters inside earthed steel tanks filled with SF6. Bushings take the line in and out, and ring current transformers slip over them, so one piece of plant does the work of a breaker and a CT. It is the common choice in North America and anywhere seismic loads or a compact bay matter.',
      'The model stands the three tanks across the bay on a low frame, with each bushing pair leaning apart so the terminals keep the phase to earth clearance N of the voltage class.',
    ],
    keys: ['tankZ', 'bushL', 'tilt'],
    faq: [
      ['Why use a dead tank breaker instead of a live tank one?', 'It carries its own current transformers on the bushings, sits lower (better in earthquakes) and needs no separate CT structure. It costs more and holds more SF6 than a live tank breaker of the same rating.'],
    ],
  },
  disconnector: {
    kw: 'Disconnector CAD model',
    desc: 'Centre break, double break, vertical break and pantograph disconnectors, with insulator columns, base frame, mechanism and an earthing blade option.',
    lead: 'Four kinds of outdoor disconnector, each with its insulator columns, current path, base frame, motor mechanism and support, at any voltage class from 33 to 500 kV.',
    about: [
      'A disconnector (an isolator) opens a circuit with no load on it, to give a visible gap for maintenance. It is designated Q1, Q2 or Q9 in a bay, and an earthing switch is often built onto the same frame. IEC 62271-102 covers both.',
      'The column spacing, insulator height and overall height follow a maker\'s published table, interpolated by the highest voltage for equipment Um. At 132 kV (Um 145 kV) that is 1.7 m between columns and 1.50 m of insulator for a centre break. The double break uses 2.13 m and 1.43 m respectively.',
      'Arcing horns are an option on the three turning types: a copper horn on each side of every break, so the arc from a bus transfer, or from the small charging current of an unloaded busbar, burns on the horns and not on the contacts. With an earthing blade, one key passes between the main mechanism and the earthing drive, and it only turns out of the main lock once the main blades are open.',
    ],
    variants: {
      'centre-break': 'Two rotating columns, an arm on each, meeting in the middle. It opens sideways, so it needs the widest phase spacing.',
      'double-break': 'A centre column turns one blade that opens at both ends. Three columns, two gaps, and a narrower swing than a centre break.',
      'vertical-break': 'The blade is hinged on one column and an operating insulator lifts it upright. It takes the least room across the bay.',
      pantograph: 'A scissor rises from one column to grip a contact hung from the busbar above. Used under a busbar to save a bay\'s length.',
    },
    keys: ['supH', 'insH', 'A'],
    faq: [
      ['What is the difference between a disconnector and a circuit breaker?', 'A circuit breaker interrupts load and fault current. A disconnector only opens a circuit that carries no current, to give a visible isolation gap, so it is opened after the breaker and closed before it.'],
      ['Which disconnector type takes the least space?', 'Across the bay, the vertical break: its blade lifts upright instead of swinging sideways. Along the bay, the pantograph: it sits under the busbar and needs no span of its own.'],
      ['Is a disconnector the same as an isolator?', 'Yes. IEC calls it a disconnector; isolator is the older British and Indian name for the same switch.'],
    ],
  },
  'earthing-switch': {
    kw: 'Earthing switch CAD model',
    desc: 'A free-standing outdoor earthing switch: three blades folded along a base frame on a support, rising to fixed contacts on insulators.',
    lead: 'A free-standing three-pole earthing switch on its support, drawn in its normal open position with the path its blades take to close.',
    about: [
      'An earthing switch (a grounding switch) connects a de-energised circuit to earth so people can work on it. It is designated Q8 and has to sit behind a disconnector from the busbar: the Substation Designer refuses an earthing switch tied straight to a busbar.',
      'This is the stand-alone kind, used where the line or cable side needs earthing and no disconnector stands there to carry an integral blade. The blades lie along the base frame when open and swing up to a contact on each insulator.',
    ],
    keys: ['supH', 'insH'],
    faq: [
      ['Is an earthing switch rated for short-circuit current?', 'Yes. It must carry the substation\'s short-time current (for example 40 kA for 1 s) while closed. Some are also rated to make onto a fault, class E1 or E2 in IEC 62271-102.'],
    ],
  },
  'current-transformer': {
    kw: 'Current transformer CAD model',
    desc: 'Top core (head type) and bottom core (tank type) outdoor current transformers, three phases on a common support.',
    lead: 'Outdoor oil or SF6 current transformers, three phases on one support, in the top core and bottom core shapes.',
    about: [
      'A current transformer (CT) gives the protection relays and meters a small current, typically 1 A, in proportion to the primary current. Each one carries several cores, such as 5P20 for protection and 0.2S for revenue metering. In a bay it is designated T1 and usually stands next to the breaker.',
      'The insulator height comes from the voltage class, and the head diameter grows with the rated voltage. A dead tank breaker carries its CTs on its bushings instead, so a bay with one does not need this piece.',
    ],
    variants: {
      head: 'The cores sit in a head at line voltage on top of the insulator. It holds less oil and stands taller.',
      tank: 'The cores sit in an earthed tank at the bottom, and the primary conductor goes down the insulator in a hairpin. Lower centre of gravity.',
    },
    keys: ['supH', 'insH', 'headD'],
    faq: [
      ['What is the difference between a head type and a tank type current transformer?', 'In a head type (top core) CT the cores are in a housing on top, at line voltage. In a tank type (bottom core, hairpin) CT they are in an earthed tank at the base and the primary loops down to them.'],
    ],
  },
  'voltage-transformer': {
    kw: 'Voltage transformer CAD model',
    desc: 'An outdoor inductive voltage transformer (PT): three single-phase units on a support, oil filled, porcelain or composite.',
    lead: 'Three single-phase inductive voltage transformers on a support, sized by the voltage class.',
    about: [
      'An inductive voltage transformer (a VT or potential transformer, PT) steps the phase voltage down to 110/√3 V for metering and protection. It is the usual choice up to about 145 kV. Above that a capacitor voltage transformer is cheaper, and it can carry power line carrier signals.',
      'In a line bay it stands at the line end, designated T5; on a busbar it sits in its own small bay or on the bus.',
    ],
    keys: ['supH', 'insH'],
    faq: [
      ['When should I use a CVT instead of an inductive VT?', 'From about 145 kV up a capacitor voltage transformer usually costs less, and it can couple power line carrier signals onto the line. Below that, and wherever the most accurate metering is needed, the inductive VT is common.'],
    ],
  },
  'capacitor-voltage-transformer': {
    kw: 'Capacitor voltage transformer CAD model',
    desc: 'An outdoor CVT: a capacitor stack on an electromagnetic unit tank, one, two or three stacked units by voltage.',
    lead: 'A capacitor voltage transformer: the capacitor divider stack on its electromagnetic unit, three phases on a support.',
    about: [
      'A capacitor voltage transformer (CVT or CCVT) divides the line voltage with a stack of capacitors and steps the tap down in an oil-filled unit at the base. The same capacitance couples a power line carrier signal onto the line, which is why it is the usual line VT at transmission voltages.',
      'The stack is built of sealed units up to about 1.4 m long, bolted flange to flange: one unit up to 150 kV, two at 220 to 330 kV and three at 400 and 500 kV, one more where a long creepage stretches it. A metal bellows under the top housing takes up the oil\'s expansion, and from 220 kV a corona ring rings the top. On a phase that couples power line carrier, the terminal box carries the carrier bushing and the carrier earthing switch\'s lever. In a line bay it stands at the line end, designated T5, often under a line trap.',
    ],
    keys: ['supH', 'stackH', 'units', 'C'],
    faq: [
      ['What does the capacitance of a CVT do?', 'It sets the divider ratio and, with the line trap, forms the coupling path for power line carrier communication. 4400 to 10000 pF is typical, lower at higher voltages.'],
    ],
  },
  'surge-arrester': {
    kw: 'Surge arrester CAD model',
    desc: 'A metal oxide surge arrester (lightning arrester) with a composite or porcelain housing, an insulating base, a grading ring on long housings and a surge counter.',
    lead: 'A three-phase set of metal oxide surge arresters on pedestals, with the housing length and number of units set by the rated voltage.',
    about: [
      'A surge arrester (a lightning arrester) clamps lightning and switching overvoltages before they reach a transformer or a line entry. Modern ones are zinc oxide discs in a silicone housing. It is designated F1 and has to stand close to what it protects: the Substation Designer warns when one is too far from its transformer.',
      'The rated voltage Ur is about 0.8 times Um at 132 kV in an effectively earthed system, and its class (SL, SM, SH) follows IEC 60099-4. A housing longer than about 1.3 m comes in stacked units, and from about 2.1 m (275 kV and up) a grading ring hangs under the top flange.',
      'The arrester stands on three epoxy insulators, so its current to earth leaves by a terminal on the bottom flange and runs down an insulated lead, held off the steel, through the surge counter at eye height. The counter adds up the discharges, and its meter shows the leakage current, which creeps up as the zinc oxide ages.',
    ],
    keys: ['supH', 'Ur', 'h', 'units'],
    faq: [
      ['How close must a surge arrester be to the transformer?', 'As close as the layout allows: the protection falls off with the length of the lead and the distance, through the travelling wave. A few metres at 132 kV is normal; tens of metres needs an insulation coordination study.'],
      ['Is a surge arrester the same as a lightning arrester?', 'Yes. Surge arrester is the IEC term, and it covers switching surges as well as lightning.'],
    ],
  },
  'line-trap': {
    kw: 'Line trap CAD model',
    desc: 'A line trap (wave trap) coil on a post insulator, with its inductance set by rated current.',
    lead: 'A line trap coil on a post insulator, at the line end of a bay.',
    about: [
      'A line trap (a wave trap) is an air-core coil in series with the line that blocks the carrier frequency of power line carrier communication from going into the substation, while passing the power frequency. It is designated L1 and only goes in a line bay.',
      'Here it stands on its own post insulator. It can also hang from the gantry or sit on top of the CVT.',
      'The turns follow from the inductance and the coil size, and a higher current adds layers of winding in parallel with a cooling duct between them. Inside the coil the tuning device is clamped to the central tie rod, with a metal-oxide arrester across the coil beside it. An aluminium pedestal lifts the coil clear of the insulator caps, which its field would otherwise heat.',
    ],
    keys: ['insH', 'coilD', 'coilH', 'mH'],
    faq: [
      ['Do new substations still use line traps?', 'Less often: fibre in the earth wire (OPGW) carries most teleprotection now. Line traps remain on older lines and where carrier is kept as a second channel.'],
    ],
  },
  'post-insulator': {
    kw: 'Station post insulator CAD model',
    desc: 'A station post insulator on its own steel column, three phases, for supporting busbars and conductors.',
    lead: 'A three-phase set of station post insulators on steel columns, for holding up a busbar or a long span.',
    about: [
      'A station post insulator holds a conductor or tube at its height and keeps it insulated from the steel. IEC 60273 sets the heights by the impulse level; a 132 kV post is about 1.5 m tall. In the Substation Designer it supports busbars and splits a long conductor run.',
    ],
    keys: ['supH', 'insH'],
    faq: [
      ['What is a station post insulator made of?', 'Porcelain or composite (a fibreglass core with silicone sheds). Porcelain is stiffer for tubular busbars; composite is lighter and better in pollution.'],
    ],
  },
  'cable-sealing-end': {
    kw: 'Cable sealing end CAD model',
    desc: 'Outdoor cable terminations (sealing ends) on a platform, each on stand-off insulators, the cable in cleats and its sheath bonded through a link box.',
    lead: 'Three outdoor cable terminations on a platform structure, where an underground cable comes up into the yard.',
    about: [
      'A cable sealing end (an outdoor termination) brings an XLPE cable up out of the ground and terminates it on a porcelain or composite insulator, so it can connect to the overhead conductors of the yard. It is designated X1 and goes in a cable feeder or transformer bay.',
      'The model stands the three terminations on a steel platform with an access walkway and a guard rail. Each insulator\'s base plate sits on four small stand-off insulators, so the cable sheath is earthed only through the link box at the foot of the structure, whose sheath voltage limiters protect it during a fault. The base plate grows with the voltage, as in the makers\' outline drawings: 420 mm square at 132 kV, 700 mm at 400 kV.',
      'Below the base plate an entrance body and a sealing sleeve close the termination onto the cable sheath, with the bonding lead taken off at its side and run down the structure and through a duct to the link box. The cable rises in two-part cleats, behind a steel guard near the ground. At 33 kV a composite termination is slip-on: silicone sheds on the cable itself, with no base plate.',
    ],
    keys: ['supH', 'insH'],
    faq: [],
  },
  'line-entry-gantry': {
    kw: 'Line entry gantry CAD model',
    desc: 'A lattice or tubular substation gantry with its beam, earth wire peaks and the insulator strings that take an overhead line into a bay.',
    lead: 'The gantry where an overhead line lands on a bay: two legs, a beam at the span height, peaks for the earth wires and the tension strings.',
    about: [
      'A line entry gantry (a dead end structure, a termination tower) takes the tension of the overhead line and brings it into the bay at a known height. The beam height is the voltage class\'s span height (11.5 m at 132 kV), and the peaks carry the earth wires that shield the yard.',
      'The model includes the tension insulator strings and a short stub of each conductor, so the clearance from the drop to the steel can be checked in section.',
      'Each string carries the hardware a dead-end assembly has: a strain plate and anchor shackle on the beam, a ball clevis, the glass discs or a composite rod, a socket clevis, a sag adjuster and a compression dead-end with its jumper pad. From 275 kV the strings are doubled on yoke plates, with one dead-end for each sub-conductor of the bundle. Disc strings carry arcing horns from 110 kV, and composite rods carry corona rings from 132 kV. An optical earthwire (OPGW) comes down a column to its splice box, and each column carries a danger notice, an anti-climb guard and two earth leads.',
    ],
    variants: {},
    keys: ['beamZ', 'peak', 'strL', 'style', 'ins', 'opgw'],
    faq: [
      ['How high is a 132 kV substation gantry?', 'The beam is at about 11.5 m and the earth wire peaks another 2.7 m above. The span height has to keep the sagged conductor above the height of live parts, N + 2250 mm in IEC 61936-1.'],
    ],
  },
  'transmission-tower': {
    kw: 'Transmission tower CAD model',
    desc: 'The first tower of an overhead line outside a substation, from a 33 kV concrete pole to a 500 kV lattice portal, with its insulator strings, jumpers and earthwire peaks.',
    lead: 'The terminal tower where an overhead line leaves a substation, drawn for the voltage you pick: a concrete pole at 33 kV, a steel monopole at 66 kV, a double circuit lattice tower from 132 to 400 kV and a lattice portal at 500 kV.',
    about: [
      'The slack span from a substation\'s gantry lands on a terminal tower a few tens of metres outside the fence. The tower strains the line off on tension strings, carries each phase across to the line side on a jumper loop under its crossarm, and holds the earthwires that shield the first kilometre or two of line. Its phase spacing and crossarm reach grow with the phase to phase and phase to earth clearances of IEC 60071-2, which EN 50341-1 takes for overhead lines, and with the insulator string. The 132 kV size stands 34.5 m tall on a 6.5 m base, close to the 33.5 m and 7 m of a typical double circuit tower.',
      'In the Substation Designer, the Drawing option Transmission lines outside the fence puts one in front of every line bay and cable bay. A single circuit lands on a pole or portal with the phases side by side. Two neighbouring line bays can share a double-circuit tower. Choose Open-air conductor in the bay properties to run the span from the gantry, or Cable sealing end to bury the cable up to the transition structure.',
    ],
    variants: {},
    keys: ['form', 'hb', 'v', 'a'],
    faq: [
      ['How tall is a 132 kV transmission tower?', 'A 132 kV double circuit lattice tower is usually 30 to 40 m tall. The model has its bottom crossarm at 20 m, the arms 4 m apart, and its earthwire peak at 34.5 m on a 6.5 m square base.'],
      ['Which structure does a line use at each voltage?', 'Concrete or wood poles carry 33 kV, steel monopoles are common at 66 kV and in towns up to 132 kV, four-legged lattice towers carry most double circuit lines from 110 to 400 kV, and 500 kV single circuit lines often hang their phases flat from a portal. Each is a choice of Structure on the model.'],
    ],
  },
  'power-transformer': {
    kw: 'Power transformer CAD model',
    desc: 'An oil-immersed power transformer with radiators, conservator, HV and LV bushings, tap changer and its oil bund, from 20 to 500 MVA.',
    lead: 'An oil-immersed power transformer on its bund, with tank, radiators, conservator, bushings, tap changer and cable box, sized by rating and voltage.',
    about: [
      'The tank size, oil volume and number of radiator banks follow the MVA rating; the bushing spacing follows the voltages, so the terminals keep their phase to phase clearance. The bund around it holds 110% of the oil plus the fire water (12 m³ by default) in the open space under its grating, and IEC 61936-1 sets how far it must stand from its neighbour by that oil volume.',
      'Each winding connects by open bushings or by cable. By default the HV side has open bushings and the LV side a cable box up to 36 kV, open bushings above. Up to 52 kV a cable ends in an air-insulated box on the tank; above that it ends in an oil-filled cable connection enclosure on the tank wall, the arrangement EN 50299 sets out from 72.5 to 550 kV. In a layout the transformer is an item of its own, TR1, with a transformer bay on each side feeding it.',
    ],
    keys: ['L', 'W', 'H', 'oil'],
    faq: [
      ['Why does a transformer\'s LV side often end in a cable box?', 'Up to 36 kV the LV side usually feeds indoor switchgear, and its current is high: 60 MVA at 33 kV is 1050 A. Cables from a box on the tank take it there under the road, and keep the transformer road clear of live conductors for the crane and for a transformer being rolled out. Above 52 kV the LV side is usually a switchyard of its own, so it takes open bushings and a strung connection.'],
      ['How much space does a 60 MVA 132/33 kV transformer need?', 'The tank is 6.4 × 2.9 m before its radiators, and the whole unit on its bund takes about 8.8 × 13.2 m. Leave the oil separation from IEC 61936-1 to the next transformer (10 m for 29900 L) or put a fire wall between them.'],
      ['What fire separation does IEC 61936-1 ask between transformers?', 'It goes by oil volume: 3 m from 1000 L, 5 m from 2000 L, 10 m from 20000 L and 15 m from 45000 L, or a fire wall in between.'],
    ],
  },
  'shunt-reactor': {
    kw: 'Shunt reactor CAD model',
    desc: 'An oil-immersed shunt reactor with radiators, conservator and bushings, on its oil bund.',
    lead: 'An oil-immersed shunt reactor on its bund, for absorbing the charging power of a long line or cable.',
    about: [
      'A shunt reactor absorbs reactive power, to hold the voltage down at light load on long lines and cable circuits. It looks like a transformer with one winding: a tank, radiators, a conservator and HV bushings. The oil volume grows with the Mvar rating and sets its bund and fire separation, as it does for a transformer.',
    ],
    keys: ['oil'],
    faq: [],
  },
  'capacitor-bank': {
    kw: 'Capacitor bank CAD model',
    desc: 'An outdoor shunt capacitor bank: capacitor units on insulated racks, inrush reactors, and the fence around it.',
    lead: 'An outdoor shunt capacitor bank in tiers of racks on insulators, with inrush reactors at the entry and a fence around it.',
    about: [
      'A shunt capacitor bank supplies reactive power to hold up the voltage and the power factor. The units are stacked on racks insulated from earth, wired as a double star with an unbalance CT between the neutrals. The fence keeps people out of the live racks and its gate is interlocked with the earthing switch.',
      'Each unit is a stainless steel can with two bushings, hung by its end brackets from rails, two rows to a tier. Fused cans sit in parallel on two buses; fuseless cans run in series strings, bushing to bushing. Above five tiers a phase splits into stacks side by side in series, and an air core reactor on a ring of insulators limits the inrush current.',
    ],
    keys: ['L', 'rw', 'tiers', 'stacks'],
    faq: [
      ['What is the difference between a fuseless and an externally fused capacitor bank?', 'An externally fused bank has a fuse on each unit, which blows when the unit fails. A fuseless bank puts many elements in series, so one failed element only shorts a small part of the string, and is protected by unbalance current instead.'],
      ['What is an internally fused capacitor unit?', 'Each element inside the can has its own small fuse, so a failed element drops out and the can stays in service with a little less capacitance. The cans of a group are in parallel, and the unbalance protection counts the blown elements. Makers offer them at any voltage.'],
    ],
  },
  'neutral-earthing-resistor': {
    kw: 'Neutral earthing resistor CAD model',
    desc: 'An outdoor neutral earthing resistor (NER): stainless steel elements in a louvred enclosure on a galvanised stand, sized by its rating, with a cable box or a bushing.',
    lead: 'A neutral earthing resistor: stainless steel elements in a ventilated enclosure, as big as the fault energy it has to take.',
    about: [
      'A neutral earthing resistor (NER) connects a transformer\'s star point to earth through a resistance, to hold an earth fault current down to a few hundred amps on a distribution system. 20 Ω on a 33 kV system gives about 950 A. It stands beside the transformer whose LV neutral it earths. The neutral comes in by cable to a box with a CT up to 11 kV, and on a bushing above.',
      'Inside, stamped stainless steel grids (edge-wound strip for small currents) are stacked in tiers on porcelain insulators and linked in series. They take the whole fault as heat, up to about 760 °C for 10 s, so the enclosure grows with phase voltage × current × time: one module of nine tiers for 11 kV at 1000 A, three modules for 33 kV. The earth end leaves through an insulated bushing, a CT and a removable test link, which is opened to test the resistor.',
    ],
    keys: ['ohm', 'un'],
    faq: [
      ['How do I size a neutral earthing resistor?', 'Divide the phase voltage by the earth fault current you want: 33 kV / √3 / 1000 A is about 19 Ω. The time rating (often 10 s) sets how big the resistor grids are.'],
    ],
  },
  'auxiliary-transformer': {
    kw: 'Auxiliary transformer CAD model',
    desc: 'A station service (auxiliary) transformer, pad mounted on a plinth or pole mounted, with its HV and LV terminations.',
    lead: 'The small transformer that feeds a substation\'s own 400 V supply, on a pad or on a pole.',
    about: [
      'An auxiliary transformer (a station service transformer) takes a few hundred kVA from the substation\'s lowest voltage, or from a local feeder, to supply the batteries, lighting, heaters and the transformers\' cooling fans. Two are usual in a transmission substation, so one can fail.',
    ],
    variants: {
      pad: 'A ground-mounted tank on a concrete plinth: hermetically sealed with corrugated walls up to about 3.15 MVA and 36 kV, a conservator and panel radiators above that. The HV cable comes into a bolted box on one end and the LV cables leave from a box on the other.',
      pole: 'A small sealed tank on a pole, fed from an overhead line outside the yard, with drop-out fuses on the cross-arm and an arrester beside each HV bushing. Up to 315 kVA it hangs from a bracket on the pole.',
    },
    keys: ['kva', 'hv'],
    faq: [],
  },
  'control-building': {
    kw: 'Substation control building CAD model',
    desc: 'A single-storey substation control and relay building with its rooms, doors and roof, 24 × 10 m.',
    lead: 'A single-storey control and relay building, with the rooms a substation needs inside.',
    about: [
      'The control building holds the protection and control panels, the batteries and chargers, the LV boards, communications and a workshop. The model is 24 × 10 m and 4.5 m high, with rooms drawn on the plan. In the Substation Designer the cable trenches have to reach it from every kiosk, and IEC 61936-1 asks for a fire separation from any transformer near it.',
    ],
    keys: ['L', 'W', 'H'],
    faq: [],
  },
  'marshalling-kiosk': {
    kw: 'Marshalling kiosk CAD model',
    desc: 'An outdoor substation marshalling kiosk: a stainless or galvanised cabinet 1.2 × 0.6 × 1.5 m on a 0.6 m base.',
    lead: 'The outdoor cabinet in each bay where the equipment\'s wiring is gathered before it goes to the control building.',
    about: [
      'A marshalling kiosk collects the control, CT and VT wiring of a bay\'s equipment onto terminal blocks, so a few multicore cables run to the control building instead of one from every device. It stands at the bay\'s edge on a cable trench.',
      'The model is drawn the way utilities specify it: an IP55 stainless or galvanised steel cabinet on a galvanised base frame, bolted to a concrete plinth over its cable pit, with the cables coming up from below. It has double doors with lift-off hinges and a three-point swing handle lock with a padlock hasp, a rain canopy with a drip edge, louvres with insect mesh low on the doors and high on the sides, an IEC 60309 socket box for test equipment, and an earth strap to the base frame. A kiosk wider than 1.6 m is built as sections of doors, and the doors can be front only or front and rear.',
    ],
    keys: ['L', 'W', 'H'],
    faq: [],
  },
  'fire-wall': {
    kw: 'Transformer fire wall CAD model',
    desc: 'A reinforced concrete fire wall between transformers, built of precast panels between columns, of vertical precast panels or cast in place, on its footings.',
    lead: 'A concrete fire wall to stand between two transformers closer than their oil separation.',
    about: [
      'IEC 61936-1 asks for a fire wall between transformers that stand closer than the separation their oil volume sets, and between a transformer and a building. The wall should reach the top of the conservator and run the length of the oil sump (the bund) it screens. IEC gives EI 60 as an example; AS 2067 practice is FRL 120/120/120. NFPA 850 asks for a 2 hour wall 0.3 m over the casing and conservator and 0.6 m past the tank and radiators.',
      'The model is drawn the three ways utilities buy these walls. Its columns, pilasters and footings grow with the height, since a taller wall takes more wind. Every build has a precast coping with a drip on both faces, and the end columns are bonded to the earth grid.',
    ],
    variants: {
      '': 'Precast panels stacked between grooved columns on a ground beam, the joints sealed. A damaged panel lifts out on its own.',
      vertical: 'Prestressed panels about 2.4 m wide with tongue and groove edges, set in the pocket of a strip footing and grouted.',
      cast: 'Poured in lifts on a strip footing, with pilasters at the column spacing and the tie holes plugged.',
    },
    keys: ['L', 'T', 'H'],
    faq: [
      ['How high should a transformer fire wall be?', 'At least to the top of the conservator, IEC 61936-1 says. Some utilities take it to the top of the bushings.'],
    ],
  },
  'lightning-mast': {
    kw: 'Lightning mast CAD model',
    desc: 'A substation lightning mast (shield mast) as a lattice tower or a tapered tubular pole, 15 to 30 m.',
    lead: 'A free-standing shield mast that catches lightning before it reaches the busbars and equipment.',
    about: [
      'Lightning masts and earth wires over the gantries shield a substation\'s live parts from direct strikes. The rolling sphere method (IEEE 998) finds the zone a set of masts protects. The Substation Designer places masts on a grid and checks the busbars and conductors against a rolling sphere.',
    ],
    variants: {
      lattice: 'A square galvanised angle tower, the common kind in a transmission yard.',
      tubular: 'A tapered steel pole, neater and smaller at its foot, common in distribution substations.',
    },
    keys: ['h'],
    faq: [],
  },
  'diesel-generator': {
    kw: 'Substation diesel generator CAD model',
    desc: 'A standby diesel generator in its acoustic enclosure, with the exhaust stack, on a plinth.',
    lead: 'A standby diesel generator set in a weatherproof acoustic enclosure, for the station supply when the auxiliary transformers are off.',
    about: [
      'A standby generator keeps the substation\'s batteries charged and its essential loads supplied when both auxiliary supplies are lost. 200 kVA is typical for a transmission substation. It stands near the control building on a bunded base that holds its fuel tank, sized from the rating.',
      'Up to about 1000 kVA the set comes in a steel canopy on its base tank: doors down both sides, the intake louvres at the alternator end, the controller behind a window with the emergency stop beside it, and only the exhaust outlet above the roof. Bigger sets come in an ISO container, with the radiator blowing up through a roof hood and the silencers on the roof.',
    ],
    keys: ['kva', 'encl', 'L', 'W', 'H'],
    faq: [],
  },
};
