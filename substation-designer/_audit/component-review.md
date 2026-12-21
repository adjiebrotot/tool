# Substation Designer component audit

## Drawing basis

The 25 component definitions support typical outdoor air-insulated substation layouts. The catalogue publishes 22 equipment types in 106 configurations. The builder also includes roads, cable trenches and duct crossings.

Model coordinates are in metres at full size. The component SVG and 2D DXF label the projected envelope in millimetres. Heights start at finished ground level. A plan envelope includes the swing arcs and footing outlines drawn in that view. The overall envelope can exceed an individual part's nominal size. For example, the 10 m fire wall has a 10.8 m foundation. Read the component parameter for the wall length.

In the builder, select a component and open **Drawing review**. **Connection points (mm)** gives local site east, north and level for the connection coordinates used by the conductor router. The bay's A end faces the bus and B faces the line before rotation. T is a tap. Coincident points appear once. A line trap lists only its fitted phases.

In the 2D DXF, **G-ANNO-DIMS** contains dimension lines and text. Regenerate these labels after changing the model. **E-EQPT-HIDD** separates alternate blade positions and door swings. **S-FDN-HIDD** carries hidden foundation outlines. The component viewer and DXF use the same orthographic projections.

## Reference dimensions and limits

The starting sizes use the repository's existing class and manufacturer-family tables plus typical engineering proportions. The model interpolates between tabulated sizes. The catalogue does not establish a match to an individual manufacturer, order code or revision. No manufacturer drawing was independently verified in this audit.

| Source in builder/js | Example at 132 kV nominal, 145 kV highest equipment voltage |
| --- | --- |
| classes.js, CLASSES | 3,000 mm phase centres, 2,700 mm support height and 8,500 mm bus level |
| parts/common.js, DS_CB | 1,700 mm centre-break column spacing and 1,500 mm insulator |
| parts/common.js, DS_DB | 2,130 mm double-break outer column spacing and 1,430 mm insulator |
| parts/breakers.js, LT1 and DT_BUSH | 1,220 mm live-tank column, 1,164 mm interrupter table entry before rounding and 1,400 mm dead-tank bushing |
| parts/disconnectors.js, PG_REACH | 2,300 mm nominal pantograph reach before adapting the supports to the bus |
| parts/line.js, SA_UR and SA_H | Typical 120 kV arrester rating and 1,100 mm housing |

The references below identify what to review for each equipment family. They do not certify dimensions or conformance. Check the applicable edition, utility specification and national requirements for each project. Before construction, reconcile equipment outlines, hole patterns, terminal loads, cable entries, operating envelopes and civil interfaces with approved drawings. A displayed switch position cannot establish electrical isolation. Insulator shed spacing controls the profile only. Dielectric coordination, pollution performance, short-circuit duties, shielding, structural loads and fire performance require separate engineering checks.

## Findings and changes

| Component | Geometry and interaction reviewed | Reference for review |
| --- | --- | --- |
| Live-tank breaker | Added mechanism hinges and a recessed O/I indicator. Sheet notes distinguish vacuum, single, double and four-break variants. The interrupter stays enclosed. | IEC 62271-100 |
| Dead-tank breaker | Corrected projection of inclined bushing caps so front and side heights agree. Added bolted palms and mechanism indication. | IEC 62271-100 |
| Disconnector | Contacts rebuilt so a blade that turns flat leaves its jaw sideways, between an upper and a lower row of fingers, and a blade that lifts rises out of fingers either side of it. Double break contacts stand outside the circle the blade tips sweep. The vertical break lifts on a hinge on a gearbox over its hinge column and operating insulator. The pantograph is a linkage: lower arms on the gearbox, upper arms pinned at the knees, a level head, and jaws that let go before the arms fold. Each phase follows its own bus elevation. Main and integral earth blade positions interlock. `mechanisms.mjs` swings every type at every voltage class with no part passing through another. | IEC 62271-102 |
| Earthing switch | Removed duplicate individual plinths. Aligned the connection with its palm and modelled pivot, braid and contact fingers. The blade turns between hinge cheeks, rests in a cradle and stops under its jaw. | IEC 62271-102 |
| Current transformer | Extended compression barrels to the P1/P2 connection points. Checked both core arrangements and the housing profile. | IEC 61869-2 |
| Inductive voltage transformer | Applied the adjustable shed profile and anchored support geometry. Exposed the primary tap coordinates. | IEC 61869-3 |
| Capacitor voltage transformer | Used the actual cap level for a co-located line trap. Flagged carrier connections missing on selected phases. | IEC 61869-5 |
| Surge arrester | Limited the flange thickness on short stacked units. Kept the declared stack height and exposed the top connection. | IEC 60099-4 |
| Line trap | Removed the parallel path through a shared CVT mounting. Checked unsupported coils and matched the schedule count to the fitted phases. | IEC 60353 |
| Post insulator | Replaced the fixed shed spacing with a shared material-dependent profile and retained bolted flanges and the conductor clamp. | IEC 60273, IEC 62231 |
| Cable sealing end | Bridged the terminal fitting to its cable connection and aligned the 2D and 3D insulating body. | IEC 60502-4, IEC 60840, IEC 62067 according to voltage |
| Line entry gantry | Added pier fasteners and adjustable suspension disc spacing. The section counts a single structure across the phases. | IEC 60826, IEC 60383 |
| Power transformer | Kept radiator and cable box dimensions positive for short tanks. Added fan guards and bushing fasteners. Exposed winding and neutral terminal coordinates. Each winding takes open bushings or a cable (hvTerm, lvTerm): up to 52 kV an air-insulated cable box with EN 50180 bushings inside, above that an oil-filled cable connection enclosure per phase on the tank wall, sized by Um, with its gland, stress cone and bracket. The default stays open HV bushings and an LV cable box to 36 kV. | IEC 60076, IEC 60137, EN 50180, EN 50299-1/-2 |
| Transmission tower | New. A terminal or suspension structure for the first span out of the site: concrete pole to 52 kV, steel monopole at 72.5 kV, four-legged double circuit lattice tower to 420 kV, lattice portal at 550 kV and for every cable to overhead transition from 72.5 kV. Phase spacing, arm reach and bottom crossarm height interpolate a table by Um built from the phase to phase and phase to earth clearances and the strain string length (the 132 kV size: arms 4 m apart from 20 m, 34.5 m to the earthwire peak on a 6.5 m base). Strain strings both ways with a jumper loop under each arm kept N below the steel; bundles from 300 kV; earthwire peaks or an earthwire arm. Fittings as utilities specify them: suspension sets with horns from 170 kV, grading rings from Um 362 and a clamp per sub-conductor on armour rods; wide tension arm tips with strain plates and a line-end yoke; a jumper pilot string from Um 245; Stockbridge dampers; earthwire dead ends with a bonding jumper, and the OPGW down a leg to a joint box at a terminal tower; a barbed wire guard 3.5 to 6 m up with a gate at the step bolt leg (TasNetworks, ENWL ES400A2); step bolts to the top; danger, number and circuit plates; stubs cast into the chimneys with earth leads; plan bracing and a body extension below the standard body when the bottom crossarm is raised. Drawn outside the fence by lines.js when Drawing, Transmission lines outside the fence is on. | EN 50341-1, IEC 60826, IEC 60383, IEC 60071-2 |
| Shunt reactor | Applied the shared oil tank, cooling bank and bushing corrections to the reactor. Checked the neutral interface. | IEC 60076-6 |
| Capacitor bank | Applied the shared insulator profile and pedestal anchors. Checked rack variants and incoming damping reactor terminals. Two-bushing cans sized by kvar, fused buses or fuseless strings, stacks in series above five tiers, reactor on a ring of posts; checked 11 to 500 kV, 1 to 400 Mvar, both connections and all three fusings. | IEC 60871-1 |
| Neutral earthing resistor | Added anchor hardware and corrected the warning plate orientation. Checked bushing and cable entries. | IEC 60076-25 |
| Auxiliary transformer | Sized from makers' tables (Schneider Minera, Fuji): sealed corrugated tank to 3.15 MVA and 36 kV, conservator and panel radiators above, or by choice. Cover fittings (tap changer, pressure relief, protection relay, thermometer, lifting lugs), LV and HV cable boxes, underbase, earthing, drain valve, rating plate; pole tank on a hanger bracket to 315 kVA. Checked 10 kVA to 5 MVA at 1 to 66 kV, pad and pole. | IEC 60076, IEC 61936-1, EN 50216 |
| Control building | Added ventilation blades at the battery room where provided. Checked the room-dependent arrangement. | IEC 61936-1, IEC 62485-2 |
| Marshalling kiosk | Added side louvres and nameplate detail. Checked the enclosure and access envelope. | IEC 60529, IEC 62208 |
| Fire wall | Added a maximum panel span, joints and a cap finishing at the specified height. Corrected the example placement between transformers. Drawn three ways (precast panels between grooved columns on pads and a ground beam, vertical cantilever panels in a pocketed strip, cast in place with pilasters), with columns and footings growing with the height, sealed joints, a coping with drips and an earth bond; a transformer's own end walls use the same model. | IEC 61936-1, NFPA 850 |
| Lightning mast | Added an adjustable air terminal inside the overall height, a rounded tip and two bonding paths. | IEEE 998 |
| Standby diesel generator | Added louvres, handles and service door arcs. Checked enclosure dimensions. Added the canopy and ISO container enclosures, with sizes from makers' data (Cat, Cummins, FG Wilson, Aggreko) from 20 to 2500 kVA. Added doors both sides, the controller window and emergency stop, the intake and discharge air path, the roof outlet with its rain flap or the roof silencers, the base tank's lugs, fill, gauge and drains, and the frame's earth bonds. | ISO 8528, AS 1940 |
| Road | Limited the end radii to available length so short dead ends fit. | IEC 61936-1 and local road requirements |
| Cable trench | Added adjustable cover thickness and lifting sockets. Carried the cover setting through the connected trench layout. | IEC 61936-1, IEC 60287 |
| Duct crossing | Measured cover to the top duct, exposed clear spacing and centred incomplete rows inside the concrete. | IEC 61936-1, IEC 60287 |

## Close-up geometry

The builder, component viewer and 3D exports share the fittings in `builder/js/parts/detail.js`. A `Detail` writes into its parent geometry with `only3d` set. Use the moving assembly as its parent when adding a fitting to a switch blade. The fitting then follows the blade through rotation and travel. A simple outline marked `only2d` can represent a complex assembly on arrangement drawings. The line trap uses this approach for the winding and bird screen.

The catalogue renders show installed equipment at finished grade, including the recessed stone surface in an oil bund. The downloaded model retains foundations and buried connections. The number of visible turns, fastener patterns, instrument pointers and plate markings illustrate construction. Use the selected manufacturer's drawings for fabrication dimensions and equipment data.

## Reproducing the checks

Run `node substation-designer/_audit/components.mjs` from the repository root. It varies one parameter at a time at each of the ten voltage classes. The sweep covers default values, numerical endpoints and enumerated options. It checks geometry, three orthographic views of each default, linkage lengths, interlocks, carrier mounting, phase counts, duct cover, DXF layers and dimensions across the catalogue. It compares the published default SVG files with the current generator. Testing a parameter at an extreme checks the software's handling of that input. Only an engineering review can establish whether an equipment combination is suitable for service.

Use the [browser harness](README.md) for inspector edits, motion and 3D exports, template drawings, connection rules and road geometry. Regenerate the catalogue with the scripts in `_build` after changing component geometry or defaults.
