// The words of the five "How to design a ... substation" guides (guides/<slug>/), read by
// guide-pages.mjs. The figures come from the designs themselves: PAGES in
// guides/_capture/howto-flows.mjs is what was built in the builder and photographed.
import { PAGES } from '../guides/_capture/howto-flows.mjs';

const SCHEME = { sbb: 'Single busbar', sbbs: 'Single busbar, sectionalised', mtb: 'Main and transfer busbar', bh: 'Breaker and a half' };
const LVMODE = { outdoor: 'Outdoor switchyard', indoor: 'Indoor switchgear building', none: 'Not drawn' };
const kv = v => v + ' kV';

/* ---- The steps -------------------------------------------------------------------------------
   One entry for each picture howto.mjs takes, by the name it gives it (say): t the step's name, p a
   sentence beside it, k what each number on the picture is, alt what the picture shows. */
export function steps(slug) {
  const P = PAGES[slug], q = P.qb, plan = P.plan, hv = kv(q.kv), lv = kv(q.lv), W = CONTENT[slug];
  const typed = !['sbb'].includes(q.scheme), board = q.lvMode === 'indoor', tubular = q.busType === 'tubular' ? ' Set Busbars to Tubular and Disconnectors to Double break.' : '';
  const fix = says => /kiosk|by each of/.test(says) ? `${says} stands a marshalling kiosk by every bay that has a breaker.`
    : /trench/.test(says) ? `${says} takes the control cables back to the building.`
    : /fire wall/.test(says) ? `${says} covers one transformer from an oil fire in the other.`
    : `${says} shields the conductors from lightning, by the 24 m rolling sphere of IEEE 998.`;
  const nudge = ['mtb', 'bh'].includes(q.scheme) ? 'If Checks then finds a mast too close to a live part, select the mast and move it with the arrow keys.' : '';
  const base = {
    qb: {
      voltages: { t: 'Set the voltages and transformers', k: ['Pick Quick Builder in the start window. The ⚡ button in the toolbar opens that window again.', `HV voltage ${hv}, LV voltage ${lv}.`, `Two transformers${q.spares ? ', and one future bay so there is room to grow' : ''}.`], alt: `HV voltage ${hv}, LV voltage ${lv} and two transformers` },
      lines: { t: 'Bring in the lines and cables', k: [W.sides, 'The plan and the diagram beside the form follow each change.'], alt: `the ${hv} lines placed on the sides of the land` },
      switchgear: { t: 'Choose the busbar scheme', k: [`Busbar scheme: ${SCHEME[q.scheme]}.${tubular}`, `Rating each: ${q.mva} MVA.`, `Switchgear on the LV side: ${LVMODE[q.lvMode]}.`], alt: `the busbar scheme set to ${SCHEME[q.scheme].toLowerCase()}` },
      'site works': { t: 'Add the site works and build', k: ['Turn on Lightning masts. The control building, roads and trenches are on already.', 'Build the substation.'], alt: 'lightning masts, control building, roads and cable trenches turned on' },
      result: { t: 'Read the checks', p: W.qbEnd, k: ['Checks reads “Every clearance and rule checked here is met.”'], alt: `the finished ${hv} plan with every clearance check met` },
    },
    sld: {
      level: q.kv === 132 ? { t: 'Drop the 132 kV level', p: 'Pick Blank site in the start window. It opens on an empty diagram.', k: ['Drag Voltage level from Components.', 'Drop it on the sheet. It lands as a 132 kV busbar.'], alt: 'a 132 kV voltage level dragged onto the empty single line diagram' }
        : { t: `Add the ${hv} level`, p: 'Pick Blank site in the start window. It opens on an empty diagram.', k: [`Type ${q.kv} under Voltage of a new switchyard.`, '+ Add switchyard puts its busbar on the diagram.'], alt: `a new switchyard at ${hv} added from Properties` },
      scheme: { t: 'Choose the busbar scheme', p: 'Do it before the bays, so each one arrives wired for the scheme.', k: [`Busbar scheme: ${SCHEME[q.scheme]}.${tubular}`, 'The second busbar appears.'], alt: `the busbar scheme set to ${SCHEME[q.scheme].toLowerCase()} on the single line diagram` },
      lines: { t: 'Add the line bays', k: ['Drag Overhead line bay.', q.scheme === 'bh' ? 'Drop it on the busbar three times. Each one starts a diameter of three breakers.' : `Drop it on the busbar, ${q.scheme === 'sbbs' ? 'twice for now' : 'once for each line'}. The breaker, disconnectors, CTs, VT and arresters come with it.`], alt: `a ${hv} overhead line bay dropped on the busbar` },
      transformer: q.scheme === 'bh' ? { t: 'Hang the first transformer', k: ['Drag Power transformer.', 'Drop it on the free dot of Diameter 1. It takes the other half of that diameter.'], alt: 'a transformer dropped on the free end of a breaker-and-a-half diameter' }
        : { t: 'Add the first transformer', k: ['Drag Power transformer.', 'Drop it on the busbar beside Line 1. Its own bay comes with it, breaker included.'], alt: `a power transformer dropped on the ${hv} busbar` },
      ratings: { t: 'Set its ratings', p: q.scheme === 'sbbs' ? '' : `Then drop the second transformer ${q.scheme === 'bh' ? 'on the dot of Diameter 2' : 'beside the first'}. It takes the same ratings.`, k: [`Rating: ${q.mva} MVA.`, `LV winding: ${lv}.`], alt: `transformer Properties with ${q.mva} MVA and a ${lv} LV winding` },
      'last line': { t: 'Fill the third diameter', k: ['Drag one more Overhead line bay.', 'Drop it on the dot left on Diameter 3. That is Line 4.'], alt: 'a fourth line dropped on the free end of the third diameter' },
      coupler: { t: 'Add the transfer coupler', k: ['Drag Bus coupler bay.', 'Drop it on the busbars. Its breaker ties the main busbar to the transfer busbar.'], alt: 'the transfer coupler dropped between the main and the transfer busbar' },
      'bus section': { t: 'Cut the busbar in two', p: 'Drop a third line first, so there is a bay on each side of the cut.', k: ['Drag Bus section.', 'Drop it between Line 2 and Line 3. The busbar is cut there and a breaker bridges the gap.'], alt: 'a bus section dropped on the 132 kV busbar between two line bays' },
      'second half': { t: 'Fill the second section', p: 'Add Line 4, then the second transformer. It takes the ratings of the first.', k: ['Drag Power transformer.', 'Drop it on the new section, so no single busbar fault takes both transformers.'], alt: 'the second transformer dropped on the second busbar section' },
      'lower level': { t: `Add the ${lv} side`, k: [`Drag ${board ? 'Indoor switchboard' : 'Voltage level'}.`, `Drop it under the transformers. It takes ${lv} from their LV windings.`], alt: `the ${lv} ${board ? 'indoor switchboard' : 'busbar'} dropped under the transformers` },
      wire: { t: 'Wire the first transformer', k: ['Press on the dot at the LV winding of TR1.', `Let go on the ${lv} busbar. An incomer with its breaker is made there.`], alt: `a wire dragged from the transformer LV winding to the ${lv} busbar` },
      feeders: { t: 'Add the feeders', k: ['Drag Cable feeder bay.', `Drop it on the ${lv} busbar four times.`], alt: `cable feeder bays dropped on the ${lv} busbar` },
      'LV bus section': { t: `Section the ${lv} busbar`, k: ['Drag Bus section.', 'Drop it between Feeder 3 and Feeder 4.'], alt: `a bus section dropped on the ${lv} busbar` },
      'second wire': { t: 'Wire the second transformer', p: 'Then drop Feeders 5 and 6 on its half.', k: ['Press on the LV dot of TR2.', 'Let go past the bus section, so each transformer feeds its own half.'], alt: 'the second transformer wired to the other busbar section' },
      'site works': { t: 'Arrange the plan', p: 'Open Plan and press Arrange. It asks which site works to add to what you drew.', k: ['Turn on the ones you want. This plan takes all of them.', 'Press Arrange. The land and fence are fitted round the result.'], alt: 'the Arrange dialog with every site work turned on' },
      'to put right': { t: 'Clear the findings', p: nudge, fix, alt: 'the Checks panel with a button that fixes the finding' },
      result: { t: 'Read the checks', k: ['Checks reads “Every clearance and rule checked here is met.”'], alt: `the finished ${hv} plan with every clearance check met` },
    },
    plan: {
      land: { t: 'Set the land', p: 'Pick Blank site in the start window, then open Plan. For a real plot, Draw the land on a map traces its outline instead.', k: [`Land width: ${plan.land[0]} m.`, `Land depth: ${plan.land[1]} m.`], alt: `the land set to ${plan.land[0]} by ${plan.land[1]} m` },
      switchyard: { t: 'Drop the switchyard', k: ['Drag Switchyard.', 'Drop it where the busbar starts. Bays are added to its right.'], alt: 'a switchyard dropped on the empty land' },
      'voltage and scheme': { t: typed ? 'Set the voltage and scheme' : 'Set the voltage', p: `Name it ${hv} switchyard too, so the drawings say so.`, k: [...(typed ? [`Busbar scheme: ${SCHEME[q.scheme]}.${tubular}`] : []), `Nominal voltage: ${hv}. The clearances and equipment sizes follow it.`], alt: `switchyard Properties with ${hv} and ${SCHEME[q.scheme].toLowerCase()}` },
      lines: { t: 'Place the line bays', k: ['Drag Overhead line bay.', W.planLines || 'Drop it above the busbar, once for each line. The preview shows the column it takes.'], alt: `${hv} overhead line bays placed on the plan` },
      transformers: { t: 'Place the transformer bays', k: ['Drag Transformer bay.', W.planTx || 'Drop two below the busbar. Each brings its transformer, bund and breaker.'], alt: `transformer bays placed on the plan` },
      ratings: { t: 'Set the ratings', p: 'Click a transformer, set both figures, then do the other.', k: [`Rating: ${q.mva} MVA.`, `LV winding: ${lv}.`], alt: `transformer Properties with ${q.mva} MVA and a ${lv} LV winding` },
      'second circuit': { t: 'Fill each diameter', p: 'Do Diameter 2 the same way. Diameter 3 takes an Overhead line bay, which is Line 4.', k: ['Click Diameter 1.', 'Click Transformer bay in Components. It takes the free half of the diameter.'], alt: 'a transformer added to the free half of a breaker-and-a-half diameter' },
      'bus section': { t: 'Cut the busbar in two', k: ['Drag Bus section.', 'Drop it on the busbar, half way along. Each half keeps two lines and a transformer.'], alt: 'a bus section placed in the middle of the 132 kV busbar on the plan' },
      coupler: { t: 'Place the transfer coupler', k: ['Drag Bus coupler bay.', 'Drop it in the free column. Its breaker ties the main busbar to the transfer busbar.'], alt: 'the transfer coupler placed on the plan' },
      'lower level': { t: `Place the ${lv} side`, k: [`Drag ${board ? 'Indoor switchboard' : 'Switchyard'}.`, `Drop it below the transformers. It takes ${lv} from their LV windings.`], alt: `the ${lv} ${board ? 'indoor switchboard' : 'switchyard'} placed below the transformers` },
      panels: { t: 'Add the panels', p: 'The room grows with each panel, and each incomer finds its transformer.', k: ['Under Panels press + Feeder three times, + Incomer, + Bus section, + Incomer, then + Feeder three times.', `The ${lv} switchroom.`], alt: `feeder, incomer and bus section panels added to the ${lv} switchboard` },
      feeders: { t: `Fill the ${lv} yard`, k: ['Drag Cable feeder bay.', 'From the left: a Transformer bay as incomer and three feeders, then the same again. Each incomer finds its transformer.'], alt: `${lv} incomer and feeder bays placed on the plan` },
      'LV bus section': { t: `Section the ${lv} busbar`, k: ['Drag Bus section.', 'Drop it between Feeder 3 and Incomer 2.'], alt: `a bus section placed on the ${lv} busbar` },
      building: { t: 'Place the control building', k: ['Drag Control building.', 'Drop it clear of the bays, near where the road comes in.'], alt: 'the control building placed on the plan' },
      road: { t: plan.trench ? 'Draw the road and a trench' : 'Draw the road', p: plan.trench ? 'Draw cable trench works the same way. Run one from the control building past the switchyard.' : '', k: ['Click Draw road.', 'Click where it comes in. A gate opens in the fence there.', 'Click where it ends, then press Esc.'], alt: 'an access road drawn across the site from the gate' },
      'to put right': { t: 'Clear the findings', p: q.scheme === 'bh' ? 'Press both, then Put masts where they are needed, further down the list. Move any mast that Checks finds too close to a live part or a kiosk with the arrow keys.' : nudge, fix, alt: 'the Checks panel with buttons that fix the findings' },
      result: { t: 'Read the checks', k: ['Checks reads “Every clearance and rule checked here is met.”'], alt: `the finished ${hv} plan with every clearance check met` },
    },
  };
  return base;
}

export const PATHS = {
  qb: { id: 'quick-builder', name: 'Quick Builder', h: 'With the Quick Builder', lead: 'Fill in one form and the whole substation is laid out for you. Start here if you want a first layout today.' },
  sld: { id: 'sld-first', name: 'SLD first', h: 'From the single line diagram', lead: 'Draw the circuit, then let Arrange lay it out on the ground. Start here if the electrical design comes first.' },
  plan: { id: 'plan-first', name: 'Plan first', h: 'From the plan', lead: 'Place each bay on the land yourself. Start here if the plot is fixed and the layout has to fit it. Leave Arrange alone on this path: it would lay the yard out its own way.' },
};

/* ---- The comparison table every busbar page shows, its own row marked ---- */
export const COMPARE = [
  ['sbb', 'Single busbar', 'n', 'All circuits', 'That circuit', 'Small zone and distribution substations', 'zone-substation'],
  ['sbbs', 'Sectionalised busbar', 'n + 1', 'The circuits on that section', 'That circuit', 'Zone substations with two or more transformers', 'sectionalised-busbar-substation'],
  ['mtb', 'Main and transfer', 'n + 1', 'All circuits', 'None', 'Older 66 to 230 kV yards', 'main-and-transfer-substation'],
  ['dbb', 'Double busbar', 'n + 1', 'The circuits on that busbar, until they are switched over', 'That circuit', 'Transmission substations and power stations', ''],
  ['ring', 'Ring', 'n', 'None: it has no main busbar', 'None', 'Up to about six circuits', ''],
  ['bh', 'Breaker and a half', '1.5 n', 'None', 'None', 'Bulk supply points, 220 kV and above', 'breaker-and-a-half-substation'],
  ['dbrk', 'Double breaker', '2 n', 'None', 'None', 'Where one circuit must never be lost', ''],
];

export const CONTENT = {
  'zone-substation': {
    name: 'zone substation', short: 'Zone substation', volts: '132/33 kV',
    title: 'How to Design a Zone Substation (132/33 kV) | Adjie Brotools',
    h1: 'How to design a zone substation',
    desc: 'Design a 132/33 kV zone substation step by step, with annotated pictures: why it has two transformers, and three ways to lay it out, from a form, the SLD or the plan.',
    og: 'What a zone substation is and how to lay out a 132/33 kV one in three ways: a form, the single line diagram or the plan.',
    keywords: 'how to design a zone substation, zone substation design, zone substation layout, 132/33 kV substation, zone substation single line diagram, primary substation design',
    lead: 'A zone substation takes power from the subtransmission network, usually at 66 or 132 kV, and steps it down to 11, 22 or 33 kV for the feeders of a suburb, a town or an industrial area. To design one, settle the voltages, size two transformers so that either can carry the load alone, choose the busbars, then set it all out on the land at safe clearances.',
    heroAlt: '3D view of a 132/33 kV zone substation with two 60 MVA transformers, an outdoor 132 kV yard and an outdoor 33 kV yard',
    closeAlt: 'The two 60 MVA transformers of the zone substation between the 132 kV yard and the 33 kV yard, in 3D',
    whatH: 'What a zone substation does',
    what: ['It is the last big step down before the streets. The name is used in Australia and New Zealand. In the UK the same job is done by a primary substation (33/11 kV) or a bulk supply point (132/33 kV), and in the United States by a distribution substation.'],
    chain: [['Power station', '11 to 25 kV'], ['Transmission', '220 to 500 kV'], ['Bulk supply', '330/132 kV'], ['Zone substation', '132/33 kV', 1], ['Feeders', '11 to 33 kV'], ['Kiosk or pole transformer', '11 kV/400 V'], ['Homes', '230/400 V']],
    ideaH: 'Two transformers, so one can fail',
    idea: ['A zone substation is sized for N-1: any one transformer can be lost and the lights stay on. In this guide each of the two transformers is rated 60 MVA, so the station can promise 60 MVA, not 120.', 'The bus section on the 33 kV side makes that work. It is often left open to keep the fault level down, and closes when a transformer trips.'],
    figs: ['n1-normal', 'n1-out'],
    whereH: 'Where it is used',
    where: ['At the edge of a load of about 20 to 150 MVA: a group of suburbs, a regional town, a port or a large industrial estate.', 'Close to the load, because a 33 kV feeder reaches tens of kilometres and an 11 kV one in town only a few.', 'On land for an outdoor yard, as here, or in a building where land is dear.'],
    choices: [['HV busbar', 'Single, 132 kV', 'Two lines and two transformers do not need more. Four lines are better on a sectionalised busbar.'], ['Transformers', '2 × 60 MVA, 132/33 kV', 'Either one carries the full 60 MVA.'], ['LV busbar', 'Outdoor, 33 kV, in two sections', 'A 33 kV busbar fault takes half the feeders, not all of them.'], ['Feeders', '6 × 33 kV cable', 'Three on each section.'], ['Breakers', '4 at 132 kV, 9 at 33 kV', 'One per circuit, plus the 33 kV bus section.'], ['Land', '130 × 140 m', 'Sized by the Quick Builder, one future bay included.']],
    sides: 'Click a side of the land to add a circuit across it. Here the two 132 kV lines come in from the north and six 33 kV cables leave to the south.',
    qbEnd: 'The land came out at 130 × 140 m, with one 132 kV bay kept for the future.',
    faq: [
      ['What is the difference between a zone substation and a distribution substation?', 'In Australia a zone substation steps 66 or 132 kV down to 11, 22 or 33 kV, and a distribution substation is the small kiosk or pole transformer that makes 400 V from 11 or 22 kV. In North America “distribution substation” usually means what Australia calls a zone substation.'],
      ['How big is a 132/33 kV zone substation?', 'The outdoor one in this guide, with two 60 MVA transformers, two 132 kV lines and six 33 kV feeders, needs 130 × 140 m including its ring road and a future bay. Putting the 33 kV side in a building shortens it by most of the lower yard.'],
      ['How many transformers does a zone substation need?', 'Two is the usual start, each able to carry the peak load alone for as long as the other is out. Three or four are used as the load grows, and each then runs closer to its rating.'],
      ['Which busbar arrangement is best for a zone substation?', 'A single 132 kV busbar is enough for two lines and two transformers. With more lines, or where losing the whole station to a busbar fault is not acceptable, section it. The LV busbar is nearly always in two or more sections, one for each transformer.', 'sectionalised-busbar-substation'],
      ['Which standards set the clearances?', 'IEC 61936-1 sets the clearances to earth, between phases and above ground, and AS 2067 is the Australian version. The Designer checks a layout against either, with IEEE 998 for lightning shielding and IEEE 80 for the earth grid.'],
    ],
  },
  'distribution-substation': {
    name: 'distribution substation', short: 'Distribution substation', volts: '66/11 kV',
    title: 'How to Design a Distribution Substation (66/11 kV) | Adjie Brotools',
    h1: 'How to design a distribution substation',
    desc: 'Design a 66/11 kV distribution substation step by step, with annotated pictures: outdoor 66 kV yard, two transformers, indoor 11 kV switchgear, laid out three ways.',
    og: 'What a distribution substation is and how to lay out a 66/11 kV one with indoor 11 kV switchgear, in three ways.',
    keywords: 'how to design a distribution substation, distribution substation design, distribution substation layout, 66/11 kV substation, 11 kV indoor switchgear, distribution substation single line diagram',
    lead: 'A distribution substation steps the voltage down to the level that runs along the streets, most often 11 kV, and splits it into feeders. To design one, set the incoming and outgoing voltages, size two transformers so that one can carry the load, put the 11 kV breakers in an indoor switchboard, then fit the yard, the transformers and the switchroom on the land.',
    heroAlt: '3D view of a 66/11 kV distribution substation with an outdoor 66 kV yard, two 30 MVA transformers and an 11 kV switchroom',
    closeAlt: 'The two 66/11 kV transformers in their bunds beside the 11 kV switchroom, in 3D',
    whatH: 'What a distribution substation does',
    what: ['It is where the network stops carrying power in bulk and starts handing it out. The term covers two sizes: in North America it is a whole station like this one, and in Australia and the UK it is often the 11 kV/400 V kiosk on the footpath. This guide designs the station that feeds those kiosks.'],
    chain: [['Transmission', '220 to 500 kV'], ['Bulk supply', '220/66 kV'], ['Subtransmission', '66 kV'], ['Distribution substation', '66/11 kV', 1], ['Feeders', '11 kV'], ['Kiosk or pole transformer', '11 kV/400 V'], ['Homes and shops', '230/400 V']],
    ideaH: 'High voltage outside, 11 kV inside',
    idea: ['At 66 kV air is the cheapest insulation, so the yard is outdoors. At 11 kV the breakers are small and many, so they go side by side in metal panels inside a room. This one has nine, for six feeders, two incomers and a bus section, in a line-up 9 m long.', 'Each incomer brings one transformer to its own half of the switchboard. If a transformer trips, the bus section closes and the other carries all six feeders.'],
    figs: ['board', 'board-out'],
    whereH: 'Where it is used',
    where: ['In suburbs and towns, close to the load: a town’s 11 kV feeders run only a few kilometres.', 'At factories, mines, hospitals and data centres that take supply at 33 to 132 kV.', 'On small plots, because the indoor switchboard replaces a whole outdoor yard.'],
    choices: [['HV busbar', 'Single, 66 kV', 'Two lines and two transformers, one breaker each.'], ['Transformers', '2 × 30 MVA, 66/11 kV', 'Either one carries the full 30 MVA.'], ['LV switchgear', 'Indoor 11 kV panels, in two sections', 'Metal-clad with withdrawable breakers, to IEC 62271-200.'], ['Feeders', '6 × 11 kV cable', 'Three on each section.'], ['LV connection', 'Cable from each transformer', 'A cable box has no live metal to keep clear of.'], ['Land', '100 × 90 m', 'Sized by the Quick Builder, ring road included.']],
    sides: 'Click a side of the land to add a circuit across it. Here the two 66 kV lines come in from the north and six 11 kV cables leave to the south.',
    qbEnd: 'The land came out at 100 × 90 m, with the 11 kV switchroom below the transformers.',
    faq: [
      ['What is the difference between a transmission and a distribution substation?', 'A transmission substation joins high voltage lines, usually 220 kV and above, and mostly passes power through. A distribution substation is an end point: it takes power at 33 to 132 kV, steps it down to 11 to 33 kV and sends it out on many small feeders.'],
      ['What are the main components of a distribution substation?', 'Line bays with a breaker, disconnectors, current and voltage transformers and surge arresters; a busbar; two or more power transformers in oil bunds; a medium voltage switchboard with incomers, feeders and a bus section; and a control building, earth grid, fence and lightning masts.'],
      ['How much land does a 66/11 kV substation need?', 'The one in this guide, with two 30 MVA transformers, two 66 kV lines and an indoor 11 kV switchboard, fits on 100 × 90 m with a ring road. Without the ring road, or with gas-insulated 66 kV switchgear, it takes much less.'],
      ['Why is the 11 kV switchgear indoors?', 'An 11 kV panel is under a metre wide, so a whole switchboard fits in a small room, away from weather, animals and dust. Six outdoor 11 kV feeder bays would need a yard of their own.'],
      ['What size of transformer suits a distribution substation?', 'Commonly 10 to 60 MVA. Take the peak load the area will reach, and size each of two transformers to carry it alone. Here a 30 MVA peak gives two 30 MVA units.'],
    ],
  },
  'breaker-and-a-half-substation': {
    name: 'breaker-and-a-half substation', short: 'Breaker-and-a-half substation', volts: '400 kV',
    title: 'How to Design a Breaker-and-a-Half Substation | Adjie Brotools',
    h1: 'How to design a breaker-and-a-half substation',
    desc: 'Design a 400 kV breaker-and-a-half substation step by step, with annotated pictures: why a busbar fault takes out no circuit, and three ways to lay it out.',
    og: 'How the breaker-and-a-half scheme works and how to lay out a 400 kV one in three ways: a form, the single line diagram or the plan.',
    keywords: 'how to design a breaker and a half substation, breaker and a half scheme, one and a half breaker scheme, breaker and a half substation layout, 1.5 breaker arrangement, 400 kV substation design',
    lead: 'A breaker-and-a-half substation has two busbars joined by rows of three breakers, called diameters, with two circuits teed off between them. Three breakers serve two circuits, one and a half each. To design one, pair the circuits into diameters, put a line and a transformer in each pair, then lay the diameters side by side between the two busbars.',
    heroAlt: '3D view of a 400 kV breaker-and-a-half substation with three diameters, four lines and two 500 MVA transformers',
    closeAlt: 'The two 500 MVA transformers with a fire wall between them at the end of the 400 kV diameters, in 3D',
    whatH: 'How breaker-and-a-half works',
    what: ['Both busbars are live and every breaker is closed, so each circuit is fed from two sides. A fault on a busbar opens the breakers next to it and nothing else. Any breaker can be taken out for maintenance with its circuit still in service.', 'It is also called the one-and-a-half breaker or 1½ breaker scheme.'],
    ideaH: 'What it buys you',
    figs: ['bh-normal', 'bh-fault', 'bh-maint'],
    whereH: 'Where it is used',
    where: ['At 220 kV and above, where losing a busbar would shake the whole network.', 'At large power stations and bulk supply points with six circuits or more.', 'As the way a ring grows: a ring of six circuits is often rebuilt into three diameters.'],
    costs: ['It needs half as many breakers again as a single busbar, and more land.', 'The middle breaker trips for either circuit, so protection and reclosing are harder to set.', 'Pair a line with a transformer in each diameter. Two sources in one pair can both be lost to a stuck middle breaker.'],
    choices: [['Diameters', '3', 'Six circuits, two in each.'], ['Breakers', '9 at 400 kV', '1.5 × 6 circuits.'], ['Lines', '4 × 400 kV', 'Three leave to the north, one to the south.'], ['Transformers', '2 × 500 MVA, 400/132 kV', 'Each shares a diameter with a line.'], ['Busbars', 'Tubular, on posts', 'Stiff tube needs no portals over the busbar.'], ['Land', '170 × 280 m', 'Sized by the Quick Builder, one future diameter included.']],
    compare: 'bh',
    sides: 'Click a side of the land to add a line there. Lines 1 to 3 leave to the north, Line 4 to the south, so it can share a diameter with one of them.',
    qbEnd: 'The land came out at 170 × 280 m. This guide leaves the 132 kV side off the drawing; to add it, see [[zone-substation|the zone substation guide]].',
    planLines: 'Drop it above the busbar three times. Each one starts a diameter of three breakers.',
    faq: [
      ['Why is it called breaker and a half?', 'Each diameter has three breakers and serves two circuits, so there are one and a half breakers for each circuit.'],
      ['What happens when a busbar faults in a breaker-and-a-half scheme?', 'The breakers beside that busbar open, one in each diameter. Every circuit still has a path to the other busbar, so nothing is lost.'],
      ['How many breakers does a breaker-and-a-half substation need?', 'Three for every two circuits. Six circuits need nine breakers, against six on a single busbar, seven on a double busbar with a coupler and twelve in a double breaker scheme.'],
      ['Breaker and a half or double busbar: which should I choose?', 'Choose breaker and a half when a busbar fault must not interrupt any circuit, which is common at 400 kV and above. Choose a double busbar when a short outage while circuits are switched over is acceptable: it needs fewer breakers and simpler protection.'],
      ['Can it start small and be extended?', 'Yes. Start with a ring of three or four breakers in positions that later become diameters, or build the first diameters and keep room for the next. The Quick Builder keeps that room as a future bay.'],
    ],
  },
  'sectionalised-busbar-substation': {
    name: 'sectionalised busbar substation', short: 'Sectionalised busbar substation', volts: '132/22 kV',
    title: 'How to Design a Sectionalised Busbar Substation | Adjie Brotools',
    h1: 'How to design a sectionalised busbar substation',
    desc: 'Design a sectionalised (sectionalized) busbar substation step by step, with annotated pictures: how a bus section halves a busbar fault, and three ways to lay it out.',
    og: 'How a bus section breaker keeps half a substation on, and how to lay out a 132/22 kV one in three ways.',
    keywords: 'how to design a sectionalised busbar substation, sectionalized bus substation, sectionalised single busbar, bus section breaker, single busbar with bus section, busbar sectionalizer layout',
    lead: 'A sectionalised busbar substation has one busbar cut in two by a bus section breaker, so a fault on one half leaves the other half in service. To design one, share the lines and transformers between the two sections, put the bus section between them, and leave enough length along the busbar for the breaker and its two disconnectors.',
    heroAlt: '3D view of the bus section of a 132 kV sectionalised busbar substation, with line bays on both sides',
    closeAlt: 'The bus section breaker and disconnectors between the two halves of the 132 kV busbar, in 3D',
    whatH: 'How a sectionalised busbar works',
    what: ['On a single busbar, one fault or one failed breaker takes out the whole station. A bus section breaker limits that to one half. It is the cheapest step up in reliability: one more breaker, whatever the number of circuits.', 'The spelling sectionalized busbar, or sectionalized bus, is the same thing.'],
    ideaH: 'One fault, with and without the bus section',
    figs: ['sect-single', 'sect-normal', 'sect-fault'],
    whereH: 'Where it is used',
    where: ['Zone and distribution substations from 11 to 132 kV with two or more transformers.', 'Industrial supplies with two incoming lines, one on each section.', 'Nearly every medium voltage switchboard.'],
    costs: ['A breaker cannot be maintained without taking its own circuit out.', 'If the bus section breaker itself fails, both sections trip.', 'Balance the sections. Two lines on one and two transformers on the other would leave nothing working after a fault.'],
    choices: [['Section 1', 'Lines 1 and 2, TR1', 'Works alone if section 2 is lost.'], ['Section 2', 'Lines 3 and 4, TR2', 'Works alone if section 1 is lost.'], ['Transformers', '2 × 40 MVA, 132/22 kV', 'One on each section, either able to carry the load.'], ['Breakers', '7 at 132 kV', 'Six circuits and the bus section.'], ['LV switchgear', 'Indoor 22 kV panels, in two sections', 'The same idea again on the 22 kV side.'], ['Land', '165 × 105 m', 'Sized by the Quick Builder, ring road included.']],
    compare: 'sbbs',
    sides: 'Click the north side twice more, so four 132 kV lines come in there.',
    qbEnd: 'The land came out at 165 × 105 m. The builder shares the lines and transformers between the two sections itself.',
    planLines: 'Drop two above the left half of the busbar and two above the right, with room between them for the bus section.',
    planTx: 'Drop one below each half. Each brings its transformer, bund and breaker.',
    faq: [
      ['What is the difference between a single busbar and a sectionalised busbar?', 'A single busbar is one piece: a fault on it stops every circuit. A sectionalised busbar is cut by a breaker, so the same fault stops only the circuits on one side of the cut.'],
      ['Is the bus section breaker normally open or closed?', 'Either. Closed, all lines and transformers share the load and a trip on one is not felt, but the fault level is higher. Open, the fault level is lower and the breaker closes automatically when a supply is lost. Medium voltage switchboards are often run open and 132 kV busbars closed.'],
      ['How many sections should a busbar have?', 'One for each transformer is a good start. Two transformers give two sections; four can give four, or two sections of two.'],
      ['Sectionalised busbar or double busbar?', 'A sectionalised busbar fixes each circuit to its section. A double busbar lets any circuit move to the other busbar, so a busbar can be maintained with everything in service. It costs a second busbar and one more disconnector for each circuit.'],
      ['How much longer does a bus section make the yard?', 'About two bay widths. In this 132 kV yard the breaker, two disconnectors and current transformers of the bus section stand in line with the busbar, between the two halves.'],
    ],
  },
  'main-and-transfer-substation': {
    name: 'main and transfer substation', short: 'Main and transfer substation', volts: '220 kV',
    title: 'How to Design a Main and Transfer Substation | Adjie Brotools',
    h1: 'How to design a main and transfer substation',
    desc: 'Design a main and transfer bus substation step by step, with annotated pictures: how the transfer busbar frees a breaker for maintenance, and three ways to lay it out.',
    og: 'How the main and transfer bus scheme works and how to lay out a 220 kV one in three ways: a form, the single line diagram or the plan.',
    keywords: 'how to design a main and transfer substation, main and transfer bus scheme, main and transfer busbar arrangement, transfer bus substation layout, transfer breaker, 220 kV substation design',
    lead: 'A main and transfer substation runs every circuit from one main busbar and keeps a second, transfer busbar spare. One transfer breaker can stand in for any other, so breakers are maintained with no circuit off. To design one, give each circuit a breaker to the main busbar and a disconnector to the transfer busbar, then add one coupler bay between the two.',
    heroAlt: '3D view of a 220 kV main and transfer bus substation with three lines, two transformers and a transfer coupler',
    closeAlt: 'The 220 kV bays reaching across the main and the transfer busbar, in 3D',
    whatH: 'How main and transfer works',
    what: ['In normal service the transfer busbar is dead. To free a breaker, close the transfer coupler, close that circuit’s transfer disconnector, then open its own breaker and isolate it. The circuit never goes off, and the coupler now protects it.', 'American texts call it the main and transfer bus scheme.'],
    ideaH: 'What the transfer busbar is for',
    figs: ['mtb-normal', 'mtb-maint', 'mtb-fault'],
    whereH: 'Where it is used',
    where: ['At 66 to 230 kV with about four to eight circuits, mostly in networks that adopted it years ago.', 'On radial lines, where taking a line off to service its breaker would black out customers.', 'Where oil and air-blast breakers needed frequent work. SF₆ and vacuum breakers need far less, so new yards more often use a ring or breaker and a half.'],
    costs: ['A fault on the main busbar still trips every circuit.', 'Only one breaker can be replaced at a time.', 'The coupler’s relay has to take on the settings of whichever circuit it carries.'],
    choices: [['Circuits', '3 lines, 2 transformers', 'All five normally on the main busbar.'], ['Breakers', '6 at 220 kV', 'One per circuit and the transfer coupler.'], ['Transformers', '2 × 160 MVA, 220/66 kV', 'Either one carries the full 160 MVA.'], ['Busbars', 'Main and transfer, side by side', 'Each bay reaches both, so each bay is longer than on a single busbar.'], ['Transfer disconnectors', 'One per circuit', 'Open in normal service.'], ['Land', '170 × 125 m', 'Sized by the Quick Builder, ring road included.']],
    compare: 'mtb',
    sides: 'Click the north side once more for the third 220 kV line.',
    qbEnd: 'The land came out at 170 × 125 m. If Checks finds conductors outside the shielded zone, press Put masts where they are needed. This guide leaves the 66 kV side off the drawing; to add it, see [[zone-substation|the zone substation guide]].',
    planLines: 'Drop it above the main busbar, once for each line. Leave a free column at the left, and two between Line 2 and Line 3.',
    planTx: 'Drop one in the first column and one beside Line 3. The column left between them is for the coupler.',
    faq: [
      ['What is the difference between a main and transfer bus and a double busbar?', 'On a double busbar both busbars can carry load and each circuit picks one with its disconnectors. On a main and transfer bus the second busbar is normally dead, and a circuit reaches it past its own breaker, only while that breaker is out of service.'],
      ['Does a main and transfer bus survive a busbar fault?', 'No. Every circuit is on the main busbar, so a fault there trips them all, as on a single busbar. What the scheme gives is maintenance of any breaker with no outage. If a busbar fault must be survived, use breaker and a half.', 'breaker-and-a-half-substation'],
      ['What does the transfer breaker do?', 'It ties the main busbar to the transfer busbar. While a circuit’s own breaker is out, the current runs from the main busbar through the transfer breaker, along the transfer busbar and into the circuit, and the transfer breaker clears any fault on it.'],
      ['How do you switch a circuit onto the transfer busbar?', 'Set the coupler’s protection for that circuit. Close the coupler’s disconnectors, then its breaker, which energises the transfer busbar. Close the circuit’s transfer disconnector, open its own breaker, then open the disconnectors on both sides of it.'],
      ['How many breakers does it need?', 'One for each circuit and one for the coupler. The five circuits here need six.'],
    ],
  },
};
