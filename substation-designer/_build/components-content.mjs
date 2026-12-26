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
      'In a bay it sits between the busbar disconnectors and the current transformers, with the designation Q0. The three poles stand on one common beam where the phases are close, up to 110 kV at the usual spacing, and on a tubular column each above that. The 400 kV size has two interrupters per pole, one each side of a T head.',
      'One spring mechanism drives all three poles through a rod, or each pole has its own, which single pole reclosing needs. A higher breaking current takes a wider interrupter chamber and a larger mechanism, and a higher rated current takes thicker terminal plates.',
    ],
    keys: ['supH', 'colH', 'intH', 'variant', 'Isc'],
    faq: [
      ['What is the difference between a live tank and a dead tank circuit breaker?', 'In a live tank breaker the interrupter sits in a housing at line voltage on top of a porcelain or composite column. In a dead tank breaker the interrupter is inside an earthed metal tank, and bushings bring the line in, which leaves room for current transformers around them.'],
      ['How tall is a 132 kV live tank circuit breaker?', 'The model at 132 kV stands 5.4 m overall: a 2.7 m support, a 1.22 m column, a 1.16 m interrupter and the castings between them. Makers\' figures vary by a few hundred millimetres either way.'],
    ],
  },
  'dead-tank-circuit-breaker': {
    kw: 'Dead tank circuit breaker CAD model',
    desc: 'Three earthed tanks on a braced frame with inclined bushings, current transformers on the bushings, a mechanism cabinet and a gas density monitor.',
    lead: 'A three-tank outdoor dead tank breaker with its bushings leaning out at 22 degrees, sized from tank height, bushing length, rated current and breaking current.',
    about: [
      'A dead tank breaker keeps its interrupters inside earthed metal tanks filled with SF6. Bushings take the line in and out, and ring current transformers slip over them, so one piece of plant does the work of a breaker and a CT. It is the common choice in North America and anywhere seismic loads or a compact bay matter.',
      'Up to 245 kV the model stands the three tanks on one frame with one mechanism. Above that each pole has its own. The bushings of a pole lean apart so the terminals keep the phase to earth clearance N of the voltage class. The tank widens with the breaking current, and from 420 kV it holds two breaks in series.',
    ],
    keys: ['tankZ', 'bushL', 'tilt', 'Isc'],
    faq: [
      ['Why use a dead tank breaker instead of a live tank one?', 'It carries its own current transformers on the bushings, sits lower (better in earthquakes) and needs no separate CT structure. It costs more and holds more SF6 than a live tank breaker of the same rating.'],
      ['Where are the grading capacitors and closing resistors of a dead tank breaker?', 'Inside the tank, beside the interrupters. Nothing of them shows from outside.'],
    ],
  },
  'hybrid-switchgear-module': {
    kw: 'Hybrid switchgear module CAD model',
    desc: 'Three gas-filled poles on a steel frame, each with a breaker, disconnectors, earthing switches and current transformers between two bushings.',
    lead: 'A hybrid module of the PASS type: the breaker, disconnectors, earthing switches and CTs of a bay in one unit, from 66 to 400 kV.',
    about: [
      'A hybrid module (also called mixed technology or compact switchgear) puts the breaker, the disconnectors and their earthing switches of each pole in one casing filled with SF6. The current transformers slip over the necks of its bushings. The busbar and the line stay in open air. It is chosen for a tight site, or to renew an old bay on its own ground, and IEC 62271-205 covers it.',
      'Each disconnector is a three-position switch: closed, open, or open with the breaker\'s side earthed. A fast-acting earthing switch outside the line disconnector earths the circuit, and it can close onto a live line without damage. No blade shows from outside, so each switch has a view port and its drive a position indicator.',
      'At 132 kV the module is 3.16 m long. Put in place of a live tank breaker, its two disconnectors and its CTs, it brings the line gantry of the Substation Designer\'s 132/33 kV zone substation from 30.7 m to 15.8 m from the busbar.',
      'Up to 245 kV the three poles stand on one frame, closer together than the phases of the switchyard, and the outer two lean out until their terminals are at the phase spacing. Above that each pole starts with a frame of its own, and a common one can be chosen. The bushing length follows the voltage class.',
    ],
    variants: {
      'both-sides': 'A disconnector with its earthing switch on each side of the breaker, and a fast-acting earthing switch on the line. A line bay then needs only its voltage transformers, arresters and gantry.',
      'busbar-side': 'One disconnector, between the busbar and the breaker, and no line earthing switch. It fits a transformer bay, which has no line disconnector.',
    },
    keys: ['bushL', 'tilt', 'pp', 'Isc'],
    faq: [
      ['What is the difference between hybrid switchgear and GIS?', 'Gas-insulated switchgear (GIS) has its busbars in gas as well, and no part of a bay stands in open air. A hybrid module has only its switches in gas, and its bushings connect it to a busbar in open air. It takes more ground than GIS and costs less.'],
      ['Can a hybrid module connect to a double busbar?', 'Yes. Set Busbar bushings to Two: each pole then has three bushings, with a disconnector and an earthing switch to each busbar inside, and the module takes the place of the bay\'s two busbar disconnectors. With one busbar bushing, the bay keeps its two busbar disconnectors in front of the module, which then needs a disconnector on the line side only.'],
      ['What does PASS stand for?', 'Plug and Switch System, the name ABB gave its hybrid module, which Hitachi Energy makes today. Other makers call theirs hybrid, compact or mixed technology switchgear.'],
    ],
  },
  disconnector: {
    kw: 'Disconnector CAD model',
    desc: 'Centre break, double break, vertical break, pantograph and knee type disconnectors, with insulators, base frame, mechanism and earthing blade option.',
    lead: 'Five kinds of outdoor disconnector, each with its insulator columns, current path, base frame, motor mechanism and support, at any voltage class from 33 to 500 kV.',
    about: [
      'A disconnector (an isolator) opens a circuit with no load on it, to give a visible gap for maintenance. It is designated Q1, Q2 or Q9 in a bay, and an earthing switch is often built onto the same frame. IEC 62271-102 covers both.',
      'The column spacing, insulator height and overall height follow a maker\'s published table, interpolated by the highest voltage for equipment Um. At 132 kV (Um 145 kV) that is 1.7 m between columns and 1.50 m of insulator for a centre break. The double break uses 2.13 m and 1.43 m respectively. The knee type takes 2.19 m over its three columns.',
      'Arcing horns are an option on every type but the pantograph: a copper horn on each side of every break, so the arc from a bus transfer, or from the small charging current of an unloaded busbar, burns on the horns and not on the contacts. With an earthing blade, one key passes between the main mechanism and the earthing drive, and it only turns out of the main lock once the main blades are open.',
      'The rated current sets the number of contact fingers, the blade tube and the terminal pads. The short-time current sets how stout the post insulators are, since the force between the phases goes with its square, and above 40 kA the earthing blade gets a second braid.',
    ],
    variants: {
      'centre-break': 'Two rotating columns, an arm on each, meeting in the middle. It opens sideways, so it needs the widest phase spacing.',
      'double-break': 'A centre column turns one blade that opens at both ends. Three columns, two gaps, and a narrower swing than a centre break.',
      'vertical-break': 'The blade is hinged on one column. An operating insulator beside it turns a crank that lifts the blade upright, helped by a spring. It takes the least room across the bay.',
      pantograph: 'Two scissors side by side, whose upper arms cross and close on a copper tube hung from the busbar above. Used under a busbar to save a bay\'s length.',
      'knee-type': 'An arm in two halves with a knee between them. It folds up over its own insulators and stands about two thirds as high as an open vertical break, for a place under a busbar or a crossing conductor. Makers offer it from 72.5 kV.',
    },
    keys: ['supH', 'insH', 'A'],
    faq: [
      ['What is the difference between a disconnector and a circuit breaker?', 'A circuit breaker interrupts load and fault current. A disconnector only opens a circuit that carries no current, to give a visible isolation gap, so it is opened after the breaker and closed before it.'],
      ['Which disconnector type takes the least space?', 'Across the bay, the vertical break and the knee type: their arms lift upright instead of swinging sideways, the knee type\'s to about two thirds of the height. Along the bay, the pantograph: it sits under the busbar and needs no span of its own.'],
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
      'The short-time current sets the number of contact fingers, the thickness of the contact bar and the braids that carry the fault past the bearings. Up to 170 kV the blade usually turns straight into its contact. At higher voltages, and at 132 kV over 50 kA, it turns upright and then slides up into a ring of fingers that holds it against the force of the fault.',
    ],
    keys: ['supH', 'insH', 'Ik', 'ic'],
    faq: [
      ['Is an earthing switch rated for short-circuit current?', 'Yes. It must carry the substation\'s short-time current (for example 40 kA for 1 s) while closed. Closing it onto a live or faulted circuit is another matter: only class E1 and E2 in IEC 62271-102 are rated for that, and class E0 is not.'],
      ['What is a class B earthing switch?', 'One that can break the larger current a live circuit alongside induces in a long line. It has an arcing whip on the blade and a horn on the contact, so the arc does not burn the main fingers. Class A is for shorter or lightly coupled lines.'],
    ],
  },
  'current-transformer': {
    kw: 'Current transformer CAD model',
    desc: 'Top core (head type) and bottom core (tank type) outdoor current transformers, three phases on a common support.',
    lead: 'Outdoor oil or SF6 current transformers, three phases on one support, in the top core and bottom core shapes.',
    about: [
      'A current transformer (CT) gives the protection relays and meters a small current, typically 1 A, in proportion to the primary current. Each one carries several cores, such as 5P20 for protection and 0.2S for revenue metering. In a bay it is designated T1 and usually stands next to the breaker.',
      'The insulator height and the head diameter come from the voltage class. The primary current sets the terminals, from a round stud to a pad with eight holes, and the number and class of the cores set the height of the head or tank. A dead tank breaker carries its CTs on its bushings instead, so a bay with one does not need this piece.',
    ],
    variants: {
      head: 'The cores sit in a head at line voltage on top of the insulator. P1 is insulated from the head, so no current returns through it round the cores. It holds less oil and stands taller.',
      tank: 'The cores sit in an earthed tank at the bottom, and the primary conductor goes down the insulator in a hairpin. Lower centre of gravity.',
    },
    keys: ['supH', 'insH', 'headD', 'ratio'],
    faq: [
      ['What is the difference between a head type and a tank type current transformer?', 'In a head type (top core) CT the cores are in a housing on top, at line voltage. In a tank type (bottom core, hairpin) CT they are in an earthed tank at the base and the primary loops down to them.'],
      ['What does a CT ratio such as 2000-1000/1 A mean?', 'The primary is in two halves. Link plates on the head join them side by side for 2000 A or in series for 1000 A, so the secondary side stays as it is.'],
    ],
  },
  'voltage-transformer': {
    kw: 'Voltage transformer CAD model',
    desc: 'An outdoor inductive voltage transformer (PT): three single-phase units on a support, oil filled, SF6 or cast resin, up to power voltage transformers.',
    lead: 'Three single-phase inductive voltage transformers on a support, sized by the voltage class.',
    about: [
      'An inductive voltage transformer (a VT or potential transformer, PT) steps the phase voltage down to 110/√3 V for metering and protection. It is the usual choice up to about 145 kV. Above that a capacitor voltage transformer is cheaper, and it can carry power line carrier signals.',
      'In a line bay it stands at the line end, designated T5; on a busbar it sits in its own small bay or on the bus.',
      'The primary current is a few milliamperes, so the size comes from the voltage and the output. A larger burden or a finer class needs a larger iron core, and the tank grows with it. A unit of 50 to 333 kVA is a power voltage transformer, which can supply the station itself.',
      'Each secondary winding has its own cable out of the terminal box. A residual winding, written as 0.11/3 kV, makes an open delta over the three phases, with a damping resistor across it against ferroresonance.',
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
      'The stack is built of sealed units up to about 1.4 m long, each with a metal bellows for its oil in a cast housing at its top: one unit up to 150 kV, two at 220 to 330 kV and three at 400 and 500 kV, one more where a long creepage stretches it. From 220 kV a corona ring rings the top. On a phase that couples power line carrier, a box at the rear of the tank holds the drain coil, the spark gap and the earthing switch, and a lead runs down to the line matching unit on the support. In a line bay it stands at the line end, designated T5, often under a line trap.',
      'The tank\'s size comes from the burden and the class, not from the line voltage, because the divider\'s tap is at about 13 kV to earth whatever the line.',
    ],
    keys: ['supH', 'stackH', 'units', 'C'],
    faq: [
      ['What does the capacitance of a CVT do?', 'It sets the divider ratio and, with the line trap, forms the coupling path for power line carrier communication. 4400 to 10000 pF is typical, lower at higher voltages. A higher capacitance needs larger capacitor elements, so a stouter insulator.'],
    ],
  },
  'surge-arrester': {
    kw: 'Surge arrester CAD model',
    desc: 'A metal oxide surge arrester (lightning arrester) with a composite or porcelain housing, an insulating base, a grading ring on long housings and a surge counter.',
    lead: 'A three-phase set of metal oxide surge arresters on pedestals, with the housing length and number of units set by the rated voltage.',
    about: [
      'A surge arrester (a lightning arrester) clamps lightning and switching overvoltages before they reach a transformer or a line entry. Modern ones are zinc oxide discs in a silicone housing. It is designated F1 and has to stand close to what it protects: the Substation Designer warns when one is too far from its transformer.',
      'The rated voltage Ur is about 0.8 times Um at 132 kV in an effectively earthed system, and its class (SL, SM, SH) follows IEC 60099-4. A higher class has wider zinc oxide blocks, so a thicker housing and heavier flanges. A silicone housing longer than about 1.3 m comes in stacked units, a porcelain one from 1.5 to 2.2 m. From about 2.1 m (275 kV and up) a grading ring hangs under the top flange, and at 500 kV a smaller ring stands over the terminal. A porcelain unit has a pressure relief vent at each end, so an internal arc is blown outside the housing. Silicone needs none, because the arc burns out through it.',
      'The arrester stands on three or four small insulators, so its current to earth leaves by a terminal on the bottom flange and runs down an insulated lead, held off the steel, through the surge counter at eye height. The counter adds up the discharges, and its meter shows the leakage current, which creeps up as the zinc oxide ages.',
    ],
    keys: ['supH', 'Ur', 'cls', 'h', 'units'],
    faq: [
      ['How close must a surge arrester be to the transformer?', 'As close as the layout allows: the protection falls off with the length of the lead and the distance, through the travelling wave. A few metres at 132 kV is normal; tens of metres needs an insulation coordination study.'],
      ['Is a surge arrester the same as a lightning arrester?', 'Yes. Surge arrester is the IEC term, and it covers switching surges as well as lightning.'],
    ],
  },
  'line-trap': {
    kw: 'Line trap CAD model',
    desc: 'A line trap (wave trap) coil on three post insulators, wound to its rated current and inductance.',
    lead: 'A line trap coil on three post insulators, at the line end of a bay.',
    about: [
      'A line trap (a wave trap) is an air-core coil in series with the line that blocks the carrier frequency of power line carrier communication from going into the substation, while passing the power frequency. It is designated L1 and only goes in a line bay.',
      'Here it stands on three post insulators. It can also hang from the gantry or sit on top of the CVT.',
      'The turns follow from the inductance and the coil size. The open winding is bare aluminium bar with air between the turns, and a higher current takes more bars in parallel. The encapsulated winding is cylinders of cable in resin, one inside the other, with cooling ducts between them. Inside the coil the tuning device is clamped to the central tie rod, with a metal-oxide arrester across the coil beside it. An aluminium pedestal lifts the coil clear of the insulator caps, which its field would otherwise heat.',
    ],
    keys: ['insH', 'coilD', 'coilH', 'mH', 'Ir'],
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
      'The strength class (C4 to C16) is the pull in kilonewtons the post takes at its top. A stronger one has a thicker core and a wider base flange. A dirtier site needs a longer creepage path, which comes from deeper sheds, because the impulse level fixes the height.',
      'The clamp suits the conductor. A tubular busbar is held at one post and slides through the others as it warms, with expansion joints between long runs.',
    ],
    keys: ['supH', 'insH', 'cls', 'creep'],
    faq: [
      ['What is a station post insulator made of?', 'Porcelain or composite (a fibreglass rod, or above 245 kV a foam filled tube, with silicone sheds). Porcelain is stiffer for tubular busbars; composite is lighter and better in pollution.'],
    ],
  },
  'cable-sealing-end': {
    kw: 'Cable sealing end CAD model',
    desc: 'Outdoor cable terminations (sealing ends) on a platform, each on stand-off insulators, the cable in cleats and its sheath bonded through a link box.',
    lead: 'Three outdoor cable terminations on a platform structure, where an underground cable comes up into the yard.',
    about: [
      'A cable sealing end (an outdoor termination) brings an XLPE cable up out of the ground and terminates it on a porcelain or composite insulator, so it can connect to the overhead conductors of the yard. It is designated X1 and goes in a cable feeder or transformer bay.',
      'The model stands the three terminations on a steel platform with an access walkway and a guard rail. Each insulator\'s base plate sits on four small stand-off insulators, so the cable sheath is earthed only through the link box at the foot of the structure, whose sheath voltage limiters protect it during a fault. The base plate grows with the voltage, as in the makers\' outline drawings: about 400 mm square at 132 kV, 700 mm at 400 kV. The cable text sets the rest: 2 × 1600 mm² draws two terminations a phase with a link box for each group of three, and a larger conductor gives a thicker cable, a wider bend and a heavier top bolt.',
      'Below the base plate an entrance body and a sealing sleeve close the termination onto the cable sheath, with an insulated bonding lead taken off at its side, down inside the cable\'s channel and underground to the link box. The cable rises in two-part cleats, behind an aluminium guard near the ground. At 33 kV a composite termination is slip-on: silicone sheds on the cable itself, with no base plate.',
    ],
    keys: ['supH', 'insH', 'cable'],
    faq: [],
  },
  'gas-to-air-bushings': {
    kw: 'Gas-to-air bushing CAD model',
    desc: 'Three SF6-to-air bushings on a steel support beside a GIS building, where the gas-insulated busduct ends and the overhead line begins.',
    lead: 'Three SF6-to-air bushings on a steel support beside a GIS building, where a panel\'s gas-insulated busduct ends and an overhead line or an outdoor conductor takes over.',
    about: [
      'A gas-to-air bushing takes a conductor out of gas-insulated switchgear into open air. The gas of the switchgear insulates the conductor inside the bushing, and the sheds of a composite or porcelain insulator do it outside. A set of three lets a GIS panel feed an overhead line with no cable between them. It is designated GAB1.',
      'Up to 161 kV the three phases share one enclosure, which ends in a head with three necks. The middle bushing stands upright and the outer two lean 45 degrees, which puts the terminals 1.68 m apart at 132 kV. From 220 kV each phase has an enclosure of its own, and the bushings stand upright at the phase spacing of an outdoor yard: 4.5 m at 220 kV and 7.5 m at 400 kV.',
      'The insulator is 1.26 m long at 132 kV, 1.98 m at 220 kV and 3.3 m at 400 kV, the arcing distances of a maker\'s catalogue. A dirtier site needs more creepage, which comes from deeper sheds first and a longer insulator after that. Dry air instead of SF6 makes the insulators and the enclosures about a quarter wider.',
      'Connect a line panel of a GIS to the set in the Substation Designer and the busduct between them is drawn too: up from the panel, over the switchgear, out through a sealed opening in the wall and along steel supports no more than 12 m apart. The checks ask for 5.5 m under a busduct that crosses a road.',
    ],
    keys: ['bushL', 'termZ', 'ductZ', 'Ir'],
    faq: [
      ['How does a gas-insulated substation connect to an overhead line?', 'Through gas-to-air bushings outside the building, or through a cable. With bushings, a busduct filled with the switchgear\'s gas runs from the panel through the wall to three bushings, and the line or the jumpers of a gantry land on their terminals. A cable needs a termination in the panel and another at the foot of the line.'],
      ['How high are the terminals of gas-to-air bushings?', 'The model has them 6.45 m above the ground at 132 kV and 11.45 m at 400 kV. IEC 61936-1 asks for N + 2250 mm under live parts, which is 3.55 m at 132 kV. They end up higher because the busduct first passes over the switchgear inside the building.'],
    ],
  },
  'line-entry-gantry': {
    kw: 'Line entry gantry CAD model',
    desc: 'A lattice, tubular or H-section substation gantry with its beam, earth wire peaks and the insulator strings that take an overhead line into a bay.',
    lead: 'The gantry where an overhead line lands on a bay: two legs, a beam at the span height, peaks for the earth wires and the tension strings.',
    about: [
      'A line entry gantry (a dead end structure, a termination tower) takes the tension of the overhead line and brings it into the bay at a known height. The beam height is the voltage class\'s span height (11.5 m at 132 kV), and the peaks carry the earth wires that shield the yard.',
      'The model includes the tension insulator strings and a short stub of each conductor, so the clearance from the drop to the steel can be checked in section.',
      'Each string carries the hardware a dead-end assembly has: a strain plate and anchor shackle on the beam, a ball clevis, the glass discs or a composite rod, a socket clevis, a sag adjuster and a compression dead-end with its jumper pad. From 275 kV, or where the line pulls too hard for one string, the strings are doubled on yoke plates, with one dead-end for each sub-conductor of the bundle. Disc strings carry arcing horns from 110 kV, and composite rods carry corona rings from 132 kV. An optical earthwire (OPGW) comes down a column to its splice box, and each column carries a danger notice, an anti-climb guard and two earth leads.',
      'Line pull sets how heavy the gantry is. It is the everyday tension of one phase, 10 kN at 132 kV and 40 kN at 400 kV unless you change it. A harder pull gives thicker leg angles or a wider pole, larger anchor bolts and stronger discs. The sizes are likely ones for a drawing, so the structure still needs its own design.',
    ],
    variants: {},
    keys: ['beamZ', 'peak', 'pull', 'strL', 'style', 'ins', 'opgw'],
    faq: [
      ['How high is a 132 kV substation gantry?', 'The beam is at about 11.5 m and the earth wire peaks another 2.7 m above. The span height has to keep the sagged conductor above the height of live parts, N + 2250 mm in IEC 61936-1.'],
      ['How hard does a line pull on a substation gantry?', 'Indian utility specifications ask for about 1 t a phase at 132 kV, 2 t at 220 kV and 4 t at 400 kV. The line is strung slack between the first tower and the gantry, so the pull is well under that of the line outside.'],
    ],
  },
  'transmission-tower': {
    kw: 'Transmission tower CAD model',
    desc: 'The first tower of an overhead line outside a substation, from a 33 kV concrete pole to a 500 kV lattice portal, with its insulator strings, jumpers and earthwire peaks.',
    lead: 'The terminal tower where an overhead line leaves a substation, drawn for the voltage you pick: a concrete pole at 33 kV, a steel monopole at 66 kV, a double circuit lattice tower from 132 to 400 kV and a lattice portal at 500 kV.',
    about: [
      'The slack span from a substation\'s gantry lands on a terminal tower a few tens of metres outside the fence. The tower strains the line off on tension strings, carries each phase across to the line side on a jumper loop under its crossarm, and holds the earthwires that shield the first kilometre or two of line. Its phase spacing and crossarm reach grow with the phase to phase and phase to earth clearances of IEC 60071-2, which EN 50341-1 takes for overhead lines, and with the insulator string. Raise the bottom crossarm and the tower stands on body extensions with a wider base. Set a line angle and the base widens again, and the arms outside the turn reach further. The 132 kV size stands 34.5 m tall on a 6.5 m base, close to the 33.5 m and 7 m of a typical double circuit tower.',
      'In the Substation Designer, the Drawing option Transmission lines outside the fence puts one in front of every line bay and cable bay. A single circuit lands on a pole or portal with the phases side by side. Two neighbouring line bays can share a double-circuit tower. Choose Open-air conductor in the bay properties to run the span from the gantry, or Cable sealing end to bury the cable up to the transition structure.',
      'A tower also stands inside the fence, under a line whose gantry is far from the side of the land it crosses. Each circuit takes a span on both sides, from the gantry or the next tower, and each peak takes shield wires. The Quick Builder stands them on its own where the span from the gantry would pass about 67 m at 132 kV or 100 m at 400 kV.',
    ],
    variants: {},
    keys: ['form', 'hb', 'v', 'a', 'dev'],
    faq: [
      ['How tall is a 132 kV transmission tower?', 'A 132 kV double circuit lattice tower is usually 30 to 40 m tall. The model has its bottom crossarm at 20 m, the arms 4 m apart, and its earthwire peak at 34.5 m on a 6.5 m square base.'],
      ['Which structure does a line use at each voltage?', 'Concrete or wood poles carry 33 kV, steel monopoles are common at 66 kV and in towns up to 132 kV, four-legged lattice towers carry most double circuit lines from 110 to 400 kV, and 500 kV single circuit lines often hang their phases flat from a portal. Each is a choice of Structure on the model.'],
      ['Why is an angle tower wider than a straight line tower?', 'Where a line turns, the pull of the conductors no longer cancels, and what is left pushes the tower towards the inside of the turn. A wider base resists it. Set Line angle on the model to see the base grow with the turn.'],
    ],
  },
  'power-transformer': {
    kw: 'Power transformer CAD model',
    desc: 'An oil-immersed power transformer with radiators, conservator, HV and LV bushings, tap changer and its oil bund, from 20 to 500 MVA.',
    lead: 'An oil-immersed power transformer on its bund, with tank, radiators, conservator, bushings, tap changer and cable box, sized by rating and voltage.',
    about: [
      'The tank size, oil volume and number of radiator banks follow the MVA rating; the bushing spacing follows the voltages, so the terminals keep their phase to phase clearance. The vector group decides which neutrals come out, the tap range sizes the tap changer, and more impedance than the default makes a wider and longer tank with more oil. The bund around it holds 110% of the oil plus the fire water (12 m³ by default) in the open space under its grating, and IEC 61936-1 sets how far it must stand from its neighbour by that oil volume.',
      'Each winding connects by open bushings or by cable. By default the HV side has open bushings and the LV side a cable box up to 36 kV, open bushings above. Up to 52 kV a cable ends in an air-insulated box on the tank; above that it ends in an oil-filled cable connection enclosure on the tank wall, the arrangement EN 50299 sets out from 72.5 to 550 kV. In a layout the transformer is an item of its own, TR1, with a transformer bay on each side feeding it.',
    ],
    keys: ['L', 'W', 'H', 'oil'],
    faq: [
      ['Why does a transformer\'s LV side often end in a cable box?', 'Up to 36 kV the LV side usually feeds indoor switchgear, and its current is high: 60 MVA at 33 kV is 1050 A. Cables from a box on the tank take it there under the road, and keep the transformer road clear of live conductors for the crane and for a transformer being rolled out. Above 52 kV the LV side is usually a switchyard of its own, so it takes open bushings and a strung connection.'],
      ['How much space does a 60 MVA 132/33 kV transformer need?', 'The tank is 6.4 × 2.9 m before its radiators, and the whole unit on its bund takes about 8.8 × 13.2 m. Leave the oil separation from IEC 61936-1 to the next transformer (10 m for 29900 L) or put a fire wall between them.'],
      ['What fire separation does IEC 61936-1 ask between transformers?', 'It goes by oil volume: 3 m from 1000 L, 5 m from 2000 L, 10 m from 20000 L and 15 m from 45000 L, or a fire wall in between.'],
      ['What are the orange cylinders on a transformer?', 'Breathers. As the oil cools the conservator draws in air, and the silica gel in them dries it. The model hangs one below 66 kV, two in series below 220 kV and three from there, and one more for the tap changer.'],
    ],
  },
  'three-winding-transformer': {
    kw: 'Three-winding transformer CAD model',
    desc: 'An oil-immersed transformer with HV, MV and LV windings, each on its own bushings or cable box, with its radiators, conservator, tap changer and oil bund, from 40 to 500 MVA.',
    lead: 'One oil-filled tank that takes in a high voltage and gives out two lower ones, such as 132 kV in, 33 kV and 11 kV out, each at its own rating.',
    about: [
      'A three-winding transformer has a third winding on the same core that carries load to a voltage level of its own. It feeds two lower voltages from one HV bay, where two ordinary transformers would need two bays, two tanks and two bunds. Its nameplate gives three of everything: ratings (60/60/20 MVA), voltages (132/33/11 kV) and impedances, one for each pair of windings. The three impedances are on the HV rating.',
      'The HV bushings and their neutral stand along one side of the tank. The MV and LV terminals share the other side in one row, with the MV neutral at the outer end, as GOST 12965-85 draws a 110 kV unit. That leaves no long side free for the conservator, so it lies across one end, over the radiators. Up to 36 kV a lower winding ends in a cable box unless you choose open bushings. Above that it has open bushings unless you choose cable.',
      'The tank is as big as a two-winding one with the same copper: half the sum of the three ratings, so 70 MVA for 60/60/20. More HV to LV impedance makes it wider, with more oil. From 16 to 63 MVA at 110 kV its mass and oil come within a fifth of the figures in GOST 12965-85.',
      'In a layout each lower winding feeds a switchyard or switchboard at its own voltage, and the checks compare the two. A star winding brings out a neutral that can be earthed solidly or through a resistor. A delta has none, so an earthing transformer gives it one where its network needs an earth.',
    ],
    keys: ['mvaM', 'mvaL', 'L', 'W', 'H', 'oil'],
    faq: [
      ['When is a three-winding transformer used in place of two transformers?', 'When a substation needs two lower voltages and neither load is large: 132 kV in, 33 kV out to the feeders and 11 kV out to the town around it. It saves an HV bay, a tank and a bund. The catch is that one fault takes both voltages out, so stations that use them usually have two.'],
      ['Can a 60/60/20 MVA transformer give 60 MVA and 20 MVA at once?', 'No. Both lower windings draw through the HV winding, so at the same power factor their loads add up to 60 MVA at most: 40 MVA at 33 kV and 20 MVA at 11 kV, for example.'],
      ['How do I get each winding\'s impedance from the three on the nameplate?', 'Add the two figures that share the winding, take away the third and halve it, with all three on the same MVA base. With 10.5% HV to MV, 18% HV to LV and 6.5% MV to LV, that is 11% for the HV, −0.5% for the MV and 7% for the LV. The winding in the middle often comes out near zero or slightly negative. That is a term of the star equivalent, and a load flow program takes it as it is.'],
      ['Is the tertiary winding of an autotransformer a third winding?', 'Yes, if it is brought out and loaded. In group YNa0d11 the HV and MV share one winding and one neutral, and the delta is the third. The 220 and 400 kV sizes here are drawn that way. A delta that stays inside the tank only carries third harmonic and earth fault current, and the power transformer model has that one as an option.'],
      ['How much space does a 60 MVA 132/33/11 kV transformer need?', 'The tank is 6.65 × 3 m before its radiators, and the whole unit on its bund takes 8.9 × 13.45 m. It holds 30000 L of oil, so IEC 61936-1 asks for 10 m to the next transformer or a fire wall between them.'],
    ],
  },
  'phase-shifting-transformer': {
    kw: 'Phase-shifting transformer CAD model',
    desc: 'A phase-shifting transformer with its source and load bushings, one or two tanks, tap changers, radiators and conservators on an oil bund, from 150 MVA 132 kV to 1000 MVA 400 kV.',
    lead: 'A transformer in series with a line that turns the voltage angle between its two ends, up to 30 degrees either way in these sizes, and so sets how much power the line takes.',
    about: [
      'Power on a meshed network splits between parallel paths by their impedance, so one line can be full while the next is half empty. A phase-shifting transformer (PST) in one of them turns its voltage angle, which pushes power onto that path or off it. Both ends are at the same voltage. IEC/IEEE 60076-57-1202 calls them S, the source side, and L, the load side.',
      'Most have two cores. The series unit adds a voltage to the line, and the exciting unit supplies that voltage and carries the tap changers and the neutral. At 132 kV the 200 MVA size has both in one tank. From 200 kV, or from about 150 MVA wound, they stand in two tanks side by side in one pit, joined by ducts that carry the leads between them under oil. The single core type is smaller and has no neutral.',
      'The angle sets the size as much as the rating does. The cores of a symmetrical PST carry 2 sin(α/2) of the throughput: 52% at 30 degrees and all of it at 60. At 200 MVA and 132 kV that is 98 t with its oil for 10 degrees, 210 t for 30 and 391 t for 60.',
      'In a layout it stands at the end of a bay on its S side. The L side goes on to a line gantry, a tower or a cable, or to a second bay in the same switchyard or in another at the same voltage. The checks find two sides at different voltages, and both sides on one busbar.',
    ],
    keys: ['ang', 'L', 'W', 'H', 'oil'],
    faq: [
      ['What is the difference between a phase-shifting transformer and a power transformer?', 'A power transformer joins two voltages. A phase-shifting transformer has the same voltage on both ends and changes the angle between them, so it stands in series with a line and steers the power through it.'],
      ['What is a quadrature booster?', 'A phase-shifting transformer that adds its voltage square to the source voltage. The load side voltage then rises with the angle, by about 15% at 30 degrees. A symmetrical one keeps both ends the same length at every angle, and at 30 degrees its cores are about a tenth smaller.'],
      ['How much power does one degree of phase shift move?', 'About V²/X times the sine of the angle, with X the reactance of the loop, the transformer included. At 400 kV and 20 Ω that is 140 MW for one degree.'],
      ['How much space does a 500 MVA 220 kV phase-shifting transformer need?', 'Two tanks of 9.23 × 3.77 m, before their radiators, in one pit of 14.7 × 15.5 m. The two hold 215000 L of oil, so IEC 61936-1 asks for 15 m to the next transformer or a fire wall between them.'],
      ['What protects a phase-shifting transformer?', 'Two differential relays, as IEEE C37.245 describes. 87P compares the currents at the S and L ends with the exciting unit\'s, and 87S compares the secondary circuits of the two units. Both are on the single line diagram when protection is shown.'],
    ],
  },
  'shunt-reactor': {
    kw: 'Shunt reactor CAD model',
    desc: 'An oil-immersed shunt reactor with radiators, conservator and bushings, on its oil bund.',
    lead: 'An oil-immersed shunt reactor on its bund, for absorbing the charging power of a long line or cable.',
    about: [
      'A shunt reactor absorbs reactive power, to hold the voltage down at light load on long lines and cable circuits. It looks like a transformer with one winding: a tank, radiators, a conservator and HV bushings. The oil volume grows with the Mvar rating and sets its bund and fire separation, as it does for a transformer.',
      'A variable shunt reactor has a tap changer and steps its rating down, here to half by default. A lower lowest rating needs more turns, so a wider and longer tank with more oil. At high voltage the outer bushings can lean outwards, which keeps the terminals apart on a shorter tank.',
    ],
    keys: ['oil', 'reg'],
    faq: [
      ['How do I tell a shunt reactor from a transformer?', 'By its bushings. A reactor has three HV bushings and a neutral, and no LV side. Its tank also has heavier stiffeners, because the gapped core shakes the whole time it is in service.'],
    ],
  },
  'capacitor-bank': {
    kw: 'Capacitor bank CAD model',
    desc: 'An outdoor shunt capacitor bank: capacitor units on insulated racks, inrush reactors, and the fence around it.',
    lead: 'An outdoor shunt capacitor bank in tiers of racks on insulators, with inrush reactors at the entry and a fence around it.',
    about: [
      'A shunt capacitor bank supplies reactive power to hold up the voltage and the power factor. The units are stacked on racks insulated from earth, wired as a double star with an unbalance CT between the neutrals, as an H-bridge with a CT across the middle of each phase, or as one star earthed through a CT. The fence keeps people out of the live racks and its gate is interlocked with the earthing switch.',
      'Each unit is a stainless steel can with two bushings, bolted by its end brackets to two rails, two rows to a tier, standing up or lying on edge. The frame of each tier is live: it is bonded to the point between the two rows of cans, so no case sees more than the voltage of one row. Fused cans sit in parallel on two buses; fuseless cans run in series strings, bushing to bushing. Above five tiers a phase splits into stacks side by side in series, and an air core reactor on separate columns limits the inrush current.',
    ],
    keys: ['L', 'rw', 'tiers', 'stacks', 'fuse', 'baseH'],
    faq: [
      ['What is the difference between a fuseless and an externally fused capacitor bank?', 'An externally fused bank has a fuse on each unit, which blows when the unit fails. A fuseless bank puts many elements in series, so one failed element only shorts a small part of the string, and is protected by unbalance current instead.'],
      ['What is an internally fused capacitor unit?', 'Each element inside the can has its own small fuse, so a failed element drops out and the can stays in service with a little less capacitance. The cans of a group are in parallel, and the unbalance protection counts the blown elements. Makers offer them at any voltage.'],
    ],
  },
  'harmonic-filter-bank': {
    kw: 'Harmonic filter bank CAD model',
    desc: 'An outdoor AC harmonic filter bank: capacitor racks, air core reactors and resistors in a fence, as a C-type, single-tuned, double-tuned or high-pass filter.',
    lead: 'A capacitor bank with a reactor, and often a resistor, tuned to draw harmonic current off the busbar, in a fence of its own.',
    about: [
      'A harmonic filter gives the harmonic currents of converters, arc furnaces and wind or solar plants a low impedance path to the star point. Its capacitor and its reactor resonate at the tuned order, so that harmonic flows into the filter and not into the network. At the power frequency it is a capacitor bank and supplies its rated Mvar.',
      'The capacitor stands on the line side and the reactor on the neutral side, so the reactor and the resistor are insulated for a part of the line voltage only. An H-bridge CT in the racks of each phase finds a failed can. The gate is interlocked with the earthing switch, as on a capacitor bank.',
      'An air core reactor has no iron to hold its field, which heats any steel nearby. The model keeps half a coil diameter clear around the winding, and a whole one to steel that forms a loop, such as the racks and the fence. The coils stand on aluminium columns, each earthed by itself. The room they need makes a filter larger than a capacitor bank of the same rating.',
    ],
    variants: {
      'c-type': 'A second capacitor cancels the reactor at the power frequency, so the resistor beside them loses almost nothing. Common for the third harmonic at transmission voltages.',
      'single-tuned': 'One capacitor and one reactor for one harmonic, with no resistor and the least loss.',
      'double-tuned': 'Two harmonics on one line side capacitor. The second reactor, capacitor and resistor stand side by side at the neutral.',
      'high-pass': 'A resistor beside the reactor damps the tuned order and the harmonics above it.',
    },
    keys: ['h', 'conn', 'mount', 'pitch', 'fenceM'],
    faq: [
      ['What is the difference between a harmonic filter and a capacitor bank?', 'The size of the reactor. A capacitor bank has a small one, or none, to limit the inrush current. A filter\'s reactor is chosen with the capacitor so that the two resonate at a harmonic. Both supply reactive power.'],
      ['Why is a fifth harmonic filter tuned to 4.7?', 'The tuned order rises when capacitor units fail, and it moves with temperature and tolerance. Starting at about 4.7 keeps it under the fifth, where the filter is inductive and does not resonate with the network.'],
    ],
  },
  'statcom': {
    kw: 'STATCOM CAD model',
    desc: 'A whole STATCOM on its own ground: coupling transformer, MV yard, air core reactors, converter in a building or in containers, and dry coolers, from ±20 to ±300 Mvar.',
    lead: 'A converter that gives or takes reactive power within about two cycles, with everything it needs around it, from the coupling transformer to the coolers.',
    about: [
      'A STATCOM (static synchronous compensator) makes a voltage of its own behind a reactor. When that voltage is higher than the grid\'s, it gives reactive power. When it is lower, it takes it. It gives and takes the same Mvar, so one rated ±100 Mvar has a range of 200 Mvar.',
      'The plant stands in one line from the bay back. First the coupling transformer in its bund, which brings the grid voltage down to between 8 and 69 kV. Then the MV yard behind a fence, with arresters, voltage transformers, a disconnector, and the resistors that charge the converter before its breaker bypasses them. Then the phase reactors, the wall they enter through on six bushings, the converter, and the coolers at the back.',
      'The converter is a delta. Between each two phases hangs one branch: half a reactor, a string of cells, and the other half of the reactor. A cell is a bridge of IGBTs with its own capacitor, and together the cells of a branch build the voltage in small steps. The model stacks them in racks on insulators: 17 to a branch at 22 kV, 38 at 52 kV, two of them spare. A wave made of that many steps needs no harmonic filter, so none is drawn.',
      'The reactors have no iron core, so their field spreads into the space around them and heats any closed loop of steel. The fence beside them therefore has links of glass fibre, and the coils stand 1.7 diameters apart. Deionised water cools the cells and gives its heat to the dry coolers outdoors, which always number one more than the losses need.',
    ],
    variants: {
      'building': 'The cells stand in a hall with the cooling plant and the control room behind it. Makers build it this way at any rating, and it is the default here above 50 Mvar.',
      'containers': 'Up to 50 Mvar one container holds all three branches. Above that each branch has its own. Cooling and control go in a container of their own, and everything arrives wired and tested.',
    },
    keys: ['mv', 'oil', 'coolers', 'pitch'],
    faq: [
      ['What is the difference between a STATCOM and an SVC?', 'An SVC switches capacitors and reactors with thyristors, so what it gives falls with the square of the voltage: at 80% voltage it is down to 64% of its Mvar. A STATCOM holds its current, so it still gives 80%. It also answers faster and takes less ground, because it needs no banks of capacitors and no filters.'],
      ['How much space does a 100 Mvar STATCOM need?', 'About 52 × 20 m at 132 kV, with its coupling transformer and in a building. In containers it is 53 × 15 m. The MV yard and the reactors stand between the transformer and the converter, and fill more than the 10 m IEC 61936-1 asks for with 42700 L of oil.'],
      ['Does a STATCOM always need a transformer?', 'No. Converters are built for up to about 69 kV, and there the reactors connect straight to the busbar. More voltage means more cells in series, though: the ±20 Mvar model at 33 kV has 25 to a branch, where the ±100 Mvar one behind its transformer has 17.'],
      ['Why does a STATCOM have charging resistors?', 'The capacitors in its cells are empty when it is switched on, and would draw a large current from the grid. The resistors limit it for the first few seconds. Then a breaker beside them closes and carries the current past them.'],
    ],
  },
  'synchronous-condenser': {
    kw: 'Synchronous condenser CAD model',
    desc: 'A grid synchronous condenser with its flywheel, step-up transformer, busduct, dry coolers and machine hall, from 10 to 500 Mvar.',
    lead: 'A synchronous machine that runs on the grid with no turbine behind it, drawn as a whole plant from the transformer\'s bushings to the door the rotor comes out of.',
    about: [
      'A synchronous condenser is a synchronous motor with no load on its shaft. Its excitation sets its reactive power: overexcited it supplies Mvar as a capacitor bank does, and underexcited it absorbs them as a reactor does. The rotor turns in step with the grid, so the machine also adds inertia and short-circuit current. A grid runs short of both when wind and solar plants replace its generators.',
      'A flywheel on the same shaft adds stored energy without a larger machine. It runs in a round casing between two bearings of its own. At 125 Mvar the two-pole machine weighs about 190 t and a flywheel for 750 MWs another 35 t.',
      'The step-up transformer stands nearest the bay, in its bund. A fire wall separates it from the hall, which IEC 61936-1 asks for when the two stand closer than the distance for its oil. Three busduct tubes cross over the wall to the generator circuit breaker and go on to the machine. The unit\'s auxiliary transformer is on a branch before the breaker, so the pumps and the starting drive have a supply while the machine stands still. In a yard of 27 kV or less the machine can connect without a transformer.',
      'Dry coolers stand along one side, and the relay, excitation and starting rooms along the other. A noise screen can stand along the coolers, 0.6 m higher than they are and 2.5 m off, so they still get their air. The rotor comes out through the door at the far end, so the apron outside it stays clear.',
    ],
    variants: {
      hall: 'The machine in a hall with a travelling crane, its rooms along one side. Turn the roofs off in the builder\'s 3D view to see inside.',
      open: 'The machine under its own weatherproof casing on an open slab, its rooms in containers.',
    },
    keys: ['ug', 'tmva', 'mws', 'L', 'W', 'H'],
    faq: [
      ['What is the difference between a synchronous condenser and a STATCOM?', 'A STATCOM makes its reactive power with power electronics. It answers faster, but its current is limited to about its rating and it has no inertia of its own. A synchronous condenser is a rotating machine: it feeds several times its rated current into a fault, and its rotor resists a change of frequency before any controller acts.'],
      ['How does a synchronous condenser start?', 'A static frequency converter feeds the machine at a rising frequency, or a small pony motor on the shaft turns it up to speed. It is then synchronised and the generator circuit breaker closes. The model takes a pony motor up to 100 Mvar and a converter above that.'],
      ['How much space does a synchronous condenser need?', 'About 42 × 22 m for 60 Mvar at 132 kV and 56 × 33 m for 250 Mvar at 400 kV, with the transformer, the hall, the rooms and the coolers.'],
      ['What protects a synchronous condenser?', 'The machine has its own differential (87G), loss of excitation (40), overexcitation (24), stator earth fault (59N), and bearing temperature and vibration (38/39). The step-up transformer has the usual transformer protection. Both are on the single line diagram when protection is shown.'],
    ],
  },
  'neutral-earthing-resistor': {
    kw: 'Neutral earthing resistor CAD model',
    desc: 'An outdoor neutral earthing resistor (NER): stainless steel elements in a louvred enclosure on a galvanised stand, sized by its rating, with a cable box or a bushing.',
    lead: 'A neutral earthing resistor: stainless steel elements in a ventilated enclosure, as big as the fault energy it has to take.',
    about: [
      'A neutral earthing resistor (NER) connects a transformer\'s star point to earth through a resistance, to hold an earth fault current down to a few hundred amps on a distribution system. 20 Ω on a 33 kV system gives about 950 A. It stands beside the transformer whose LV neutral it earths. The neutral comes in by cable to a box with a CT up to 11 kV, and on a bushing above.',
      'Inside, stainless steel elements are stacked in tiers: stamped plates for hundreds of amps, edge-wound strip for less, and wire on ceramic for a few tens of amps. The tiers stand on porcelain insulators and are linked in series. They take the whole fault as heat, up to about 760 °C for 10 s, so the enclosure grows with phase voltage × current × time: one module of nine tiers for 11 kV at 1000 A, three modules for 33 kV. The earth end leaves through an insulated bushing, a CT and a removable test link, which is opened to test the resistor.',
      'It can have an isolator or a vacuum contactor in a compartment of its own, and it can stand on post insulators over a raised stand, with its enclosure not earthed.',
    ],
    keys: ['ohm', 'un', 'sec'],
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
      pad: 'A ground-mounted tank on a concrete plinth: hermetically sealed with corrugated walls up to about 3.15 MVA and 36 kV, a conservator and panel radiators above that. The HV cable comes into a bolted box on one end and the LV cables leave from a box on the other, or from a cabinet with the main breaker. Low walls round the plinth can hold the oil. A dry type with cast resin coils stands in a louvred enclosure and has no oil.',
      pole: 'A small sealed tank on a pole, fed from an overhead line outside the yard, with drop-out fuses on the cross-arm and an arrester beside each HV bushing. Up to 315 kVA it hangs from a bracket on the pole, and a larger one stands on a braced platform.',
    },
    keys: ['kva', 'hv'],
    faq: [],
  },
  'control-building': {
    kw: 'Substation control building CAD model',
    desc: 'A single-storey substation control and relay building with its rooms, doors and roof, 24 × 10 m.',
    lead: 'A single-storey control and relay building, with the rooms a substation needs inside.',
    about: [
      'The control building holds the protection and control panels, the batteries and chargers, the LV boards and communications, with an entry and a WC. The model is 24 × 10 m and 4.5 m high, with rooms drawn on the plan. In the Substation Designer the cable trenches have to reach it from every kiosk, and IEC 61936-1 asks for a fire separation from any transformer near it.',
    ],
    keys: ['L', 'W', 'H', 'floor', 'panels'],
    faq: [
      ['How high should a substation control building\'s floor be?', 'At least 0.3 m above the site, and 0.5 m above the 1 in 100 year flood where the site can flood.'],
    ],
  },
  'marshalling-kiosk': {
    kw: 'Marshalling kiosk CAD model',
    desc: 'An outdoor substation marshalling kiosk: a stainless, galvanised, painted or aluminium cabinet 1.2 × 0.6 × 1.5 m on a 0.6 m base, with its terminals inside.',
    lead: 'The outdoor cabinet in each bay where the equipment\'s wiring is gathered before it goes to the control building.',
    about: [
      'A marshalling kiosk collects the control, CT and VT wiring of a bay\'s equipment onto terminal blocks, so a few multicore cables run to the control building instead of one from every device. It stands at the bay\'s edge on a cable trench.',
      'The model is drawn the way utilities specify it: an IP55 cabinet of stainless steel, galvanised or painted steel or aluminium on a galvanised base frame, bolted to a concrete plinth over its cable pit, with the cables coming up from below. It has double doors on lift-off hinges with a padlocked three-point handle, a sloping rain canopy with a drip edge, louvres low on the doors and high on the sides, 230 V and three-phase sockets for test equipment, and an earth strap at each end. A kiosk wider than 1.6 m is built as sections of doors, and the doors can be front only or front and rear.',
      'Its size sets what it holds. Each 165 mm of width takes one more row of terminals and each 8.2 mm of height one more terminal in a row, so the 1.2 m kiosk has six rows of 86. From 0.8 m deep there is room for a swing frame with the bay control unit. The doors can be drawn open to show the terminals, wiring ducts, circuit breakers, heater and cable glands.',
    ],
    keys: ['L', 'W', 'H', 'sheet'],
    faq: [],
  },
  'fire-wall': {
    kw: 'Transformer fire wall CAD model',
    desc: 'A fire wall between transformers, built of precast panels between columns, of vertical precast panels, cast in place or of fire board on a steel frame, on its footings.',
    lead: 'A fire wall to stand between two transformers closer than their oil separation, in concrete or on a steel frame.',
    about: [
      'IEC 61936-1 asks for a fire wall between transformers that stand closer than the separation their oil volume sets, and between a transformer and a building. The wall should reach the top of the conservator and run the length of the oil sump (the bund) it screens. IEC gives EI 60 as an example; AS 2067 practice is FRL 120/120/120. NFPA 850 asks for a 2 hour wall 0.3 m over the casing and conservator and 0.6 m past the tank and radiators.',
      'The model is drawn the four ways utilities buy these walls. Its columns and footings grow with the height, since a taller wall takes more wind. A concrete wall has a coping with a drip on both faces and its end columns are bonded to the earth grid. On a steel one every column is.',
    ],
    variants: {
      '': 'Precast panels stacked between grooved columns on a ground beam, the joints sealed. A damaged panel lifts out on its own.',
      vertical: 'Prestressed panels about 2.4 m wide with tongue and groove edges, set in the pocket of a strip footing and grouted.',
      cast: 'Poured in lifts on a strip footing, with pilasters at the column spacing and the tie holes plugged.',
      steel: 'Fire board on a channel frame, bolted to steel columns on a concrete plinth. It needs a smaller crane than concrete does.',
    },
    keys: ['L', 'T', 'H'],
    faq: [
      ['How high should a transformer fire wall be?', 'At least to the top of the conservator, IEC 61936-1 says. Some utilities take it to the top of the bushings.'],
      ['How thick should a concrete fire wall be?', 'One UK maker rates its precast panels at 1.5 hours for 120 mm, 3 hours for 160 mm and 4 hours for 200 mm.'],
    ],
  },
  'noise-wall': {
    kw: 'Transformer noise wall CAD model',
    desc: 'A noise wall round a transformer or reactor, with walls on two, three or four sides, in absorbing steel panels, precast concrete or slotted masonry.',
    lead: 'Walls round a transformer or reactor that keep its hum from the houses nearby, with an open side for the conductors and one that lifts out.',
    about: [
      'A transformer hums at 100 or 120 Hz and at multiples of it, and its fans add their own noise. A wall works where it stands between the tank and the listener, so it reaches above the tank and the coolers and runs past them at both ends. RUS puts the most a barrier can do at about 20 dB, and 15 dB for one that does not close all round. The inner face has to absorb: a hard wall sends the sound back across the yard.',
      'Three sides are the usual arrangement. The fourth faces the high voltage bay, where the conductors come in and the cooling air with them. The side toward the road is steel panels between bolted posts, whatever the rest is built of, so that a crane can clear it when the transformer leaves. Closed on all four sides, the wall takes its air through acoustic louvres along the foot and has doors at two opposite corners.',
      'In the Substation Designer the wall sizes itself to the transformer it is set round and moves with it. The checks look at the passage beside the coolers, the distance to live parts, the ways out and what the wall stands on.',
    ],
    variants: {
      '': 'Steel cassettes 0.5 m high and 100 mm thick between HE posts 3 m apart, mineral wool behind a perforated inner sheet. The bay side is open.',
      closed: 'The same panels on all four sides, with louvres along the foot, two doors and no roof.',
      concrete: 'Panels 180 mm thick between grooved columns, dense concrete outside and ribbed wood fibre concrete inside.',
      masonry: 'Hollow blocks whose slots open toward the transformer, with reinforced piers on the outside and a coping on top.',
    },
    keys: ['L', 'W', 'H'],
    faq: [
      ['How high should a transformer noise wall be?', 'Above the tank and its coolers, so that nobody outside sees them. The noise study sets the rest: the height that counts is the one that breaks the line to the nearest upper window.'],
      ['Can a noise wall also be the fire wall?', 'A concrete or masonry one can, where the panel or the block is rated, it reaches the conservator, and that side has no door and no louvre. Steel panels with mineral wool are not taken as a fire wall here.'],
      ['How close to the transformer can it stand?', 'IEC 61936-1 asks for a passage of at least 0.8 m. The model stands outside the bund, about 1 m from it at the ends and 1.4 m on the side with the oil valve.'],
    ],
  },
  'lightning-mast': {
    kw: 'Lightning mast CAD model',
    desc: 'A substation lightning mast (shield mast) as a lattice tower or a tapered tubular pole, 5 to 60 m.',
    lead: 'A free-standing shield mast that catches lightning before it reaches the busbars and equipment.',
    about: [
      'Lightning masts and earth wires over the gantries shield a substation\'s live parts from direct strikes. The rolling sphere method (IEEE 998) finds the zone a set of masts protects. The Substation Designer places masts on a grid and checks the busbars and conductors against a rolling sphere.',
      'The steel carries the stroke to earth itself, so the mast has no separate down conductor. Two bonds at its foot join it to the earth grid, each through a clamp that opens for testing. A taller mast has a wider foot because the wind sets its size.',
      'Floodlights can share the mast. A lattice mast carries them on a platform. A tubular one brings them down to the ground, by tilting on a hinge or on a ring lowered by a winch.',
    ],
    variants: {
      lattice: 'A square galvanised angle tower, the common kind in a transmission yard.',
      tubular: 'A tapered pole folded from steel plate, its sections slipped one over the other. Smaller at its foot, and common in distribution substations.',
    },
    keys: ['h', 'finial'],
    faq: [],
  },
  'diesel-generator': {
    kw: 'Substation diesel generator CAD model',
    desc: 'A standby diesel generator in a canopy, a container or on an open frame, with its base tank, exhaust and bunded slab.',
    lead: 'A standby diesel generator set for the station supply when the auxiliary transformers are off, in a sound-attenuated canopy, an ISO container or on an open frame.',
    about: [
      'A standby generator keeps the substation\'s batteries charged and its essential loads supplied when both auxiliary supplies are lost. 200 kVA is typical for a transmission substation. It stands near the control building on a bunded base that holds its fuel tank, sized from the rating. At full load a set burns about 45 L an hour at 200 kVA and 217 L at 1000 kVA. Ask for more hours than the base tank gives and a double-walled bulk tank stands beside it.',
      'Up to about 1000 kVA the set comes in a steel canopy on its base tank: doors down both sides, the intake louvres at the alternator end, the controller behind a window with the emergency stop beside it, and only the exhaust outlet above the roof. Bigger sets come in an ISO container, with the radiator blowing up through a roof hood and the silencers on the roof. An open set shows the machine: a six-cylinder 7 L engine at 200 kVA, a V12 of 30 L at 1000 kVA, a V16 of 65 L at 2000 kVA.',
    ],
    variants: {
      '': 'A steel canopy with sound attenuation on its base tank, for a set that stands outdoors.',
      open: 'The engine and alternator on their frame with no enclosure, for a plant room.',
    },
    keys: ['kva', 'encl', 'L', 'W', 'H', 'fuel'],
    faq: [],
  },
  'security-fence': {
    kw: 'Substation security fence CAD model',
    desc: 'A substation perimeter fence in chain link, welded panels, anti-climb mesh, steel palisade or precast concrete, with barbed or razor wire on top.',
    lead: 'A run of the fence round a substation, with its posts, footings, plinth and barbed wire, in five kinds.',
    about: [
      'The outer fence keeps people away from live parts, so its height is a safety figure before it is a security one. IEC 61936-1 asks for at least 1.8 m round an outdoor station and AS 2067 for 2.5 m. Utilities commonly build 2.4 to 3 m, with barbed wire on arms that lean outwards.',
      'The posts are sized by the wind on what they carry, so a taller fence gets stouter ones. On chain link the end and corner posts take the pull of the mesh through a flat bar, with a brace rail and a truss rod to the next post, as ASTM F567 sets out. Panels need no bracing and stand on square posts 2.5 m apart.',
      'A metal fence is earthed, because a hand can be on it when a fault flows. The model bonds the end posts and every fifth line post to the earth grid, and a danger sign faces out about every 40 m.',
    ],
    variants: {
      'chain-link': 'A 50 mm mesh on round posts 3 m apart. The cheapest to build and the easiest to cut.',
      welded: 'Panels of 50 x 200 mm mesh, stiffened by V folds, so they need no top rail.',
      'anti-climb': 'A 76 x 13 mm mesh of 4 mm wire, often called 358. Fingers find no hold in it and a bolt cutter no way in.',
      palisade: 'Steel pales with triple points, bolted to two rails between I-section posts.',
      concrete: 'Precast panels stacked between H-section posts, with a coping. It also hides the yard.',
    },
    keys: ['H', 'top', 'plinth'],
    faq: [
      ['How high should a substation fence be?', 'At least 1.8 m to IEC 61936-1 and 2.5 m to AS 2067. Many utilities build 2.4 to 3 m and add barbed wire.'],
      ['How far should live parts be from the fence?', 'IEC 61936-1 sets a boundary clearance that grows with the voltage: the clearance to earth N plus 1.5 m behind a mesh fence, and N plus 1 m behind a solid wall.'],
    ],
  },
  'security-gate': {
    kw: 'Substation security gate CAD model',
    desc: 'Substation gates: two swinging leaves, one leaf, a sliding gate with its motor, and a pedestrian gate with a card reader.',
    lead: 'The gate in a substation fence, swinging, sliding or for people on foot, hung on its own posts.',
    about: [
      'The vehicle gate is sized by the largest thing that has to come through it, and in a substation that is the transformer on its low loader. 6 m from post to post is a common minimum. People get a gate of their own beside it, about 1.2 m clear, so that the big one stays shut.',
      'A swinging gate needs level ground clear of plant for its leaves to sweep. A sliding one needs as much straight fence beside it as it is wide. The model draws the swing and the slide on the plan, so a clash with a road or a kiosk shows there.',
      'The leaves are steel tube, braced up from the hinges, with the same fill as the fence. A flexible bond crosses the hinges of a swinging leaf to keep it earthed as it moves. In the Designer the fence opens for a gate wherever you put it.',
    ],
    variants: {
      double: 'Two leaves that meet on drop bolts and a padlocked slide bolt.',
      single: 'One leaf, for a side entrance or a gate under about 4 m.',
      sliding: 'One leaf on wheels along a ground rail, with a motor and a warning lamp.',
      pedestrian: 'A narrow leaf with a closer, a lock and a card reader.',
    },
    keys: ['W', 'H', 'drive', 'acc'],
    faq: [
      ['How wide should a substation gate be?', '6 m or more where a transformer has to be delivered through it. Check the turning path of the low loader too, because it may need more.'],
      ['Should a substation gate swing in or out?', 'Into the site, where the ground allows. A gate that opens outwards sweeps the road a vehicle is waiting on.'],
    ],
  },
  'lighting-pole': {
    kw: 'Substation lighting pole CAD model',
    desc: 'A tapered steel pole with LED floodlights, from a 4 m pole along the fence to a 25 m high mast with a ring of six.',
    lead: 'A folded steel pole with its floodlights, base plate and foundation, from 3 to 35 m high.',
    about: [
      'Substation lighting is for walking the yard at night, seeing an isolator\'s blades from the ground and giving the cameras a picture. Utilities aim for 2.5 to 4 lux over the equipment. Short poles light the fence line, and 10 m ones beside the road light the bays.',
      'A lamp has to be cleaned and replaced, and nobody climbs a ladder near live parts to do it. From 9 m the model lowers its head on a winch, and a pole of 5 to 9 m hinges at its foot. Stand it where it clears every live part, lying down too.',
      'The pole, its base plate and its foundation grow with the height. From 20 m up the floodlights sit on a ring and face all round.',
    ],
    keys: ['n', 'watt', 'low'],
    faq: [
      ['How high should substation lighting poles be?', 'About 4 m along the fence and 10 m beside a road are typical. Large yards use high masts of 25 to 30 m, which need fewer foundations among the bays.'],
      ['How far apart should lighting poles stand?', 'The Designer starts with 25 m between 4 m poles and 40 m between 10 m ones. A lighting calculation with the chosen floodlight decides it.'],
    ],
  },
  'cctv-camera': {
    kw: 'Substation CCTV camera pole CAD model',
    desc: 'A CCTV camera on a hinged steel pole with its infrared lamp and equipment cabinet: a fixed camera, a dome that turns, or both.',
    lead: 'A camera on its own pole inside the substation fence, with the cabinet that powers and connects it.',
    about: [
      'Cameras watch the fence and the gate of a substation that has nobody in it. They usually stand at the corners, one at the gate, on poles of 5 to 6 m: out of reach, and low enough to still see faces. Keep them about 3 m inside the fence so that the pole helps nobody over it.',
      'How far a camera is useful depends on how large a person is in its picture. IEC 62676-4 asks for 25 pixels a metre to detect someone, 125 to recognise and 250 to identify. The Designer draws the field of view and the reach on the plan, so gaps along the fence show up.',
      'The pole hinges a metre above the ground, and the camera is serviced from there. The cabinet holds the power supply, the fibre converter and the surge arresters.',
    ],
    variants: {
      fixed: 'One camera that watches one stretch of fence, with an infrared lamp under it.',
      dome: 'A camera that pans, tilts and zooms, steered from the control room.',
      both: 'A fixed camera that never looks away and a dome that follows what it sees.',
    },
    keys: ['fov', 'far', 'low'],
    faq: [
      ['Where should CCTV cameras go in a substation?', 'At the corners of the fence and at the gate first, each covering the foot of the next one\'s pole. Add more where a long side or a building leaves a gap.'],
      ['How high should a CCTV pole be?', '5 to 6 m is typical. Higher sees further over the equipment and shows less of a face.'],
    ],
  },
};
