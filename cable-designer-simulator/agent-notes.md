# Cable Designer & Simulator: notes for the AI section

Hand-written. `node _ref/agent-doc.mjs` merges these notes with what it reads from the page and
writes the skill reference (`ai/skill/references/`), the AI section in `builder/index.html` and the line in
`llms.txt`. Edit here, never the generated text, then run the generator. Text above the first heading (this) is not published. The
headings are the same as in `rentvsownhouse/agent-notes.md`.

The builder has no form fields that stay put: the design is one saved object, and its panels are drawn from it. A
link names an input by its path in the design, with the cables, parts, circuits and crossings numbered from 1
(`cable1.con.area`, `circuit2.d`), read in `builder/js/agent.js` against the tables the panels are drawn from
(`builder/js/schema.js`). The list of keys, their ranges and their defaults is read from the page (`cdsReference` in
`_ref/agent-lib.mjs`), so it never goes stale.

## Decides

How much current a power cable can carry where it is laid, or how hot it gets at the current it has, or which cable is the cheapest that carries it. The cable is built layer by layer, the circuits are laid in soil, ducts, a duct bank, backfill, open air, a tunnel or the seabed, and the tool solves the magnetic field, the losses and the heat of the cross-section by finite elements, with the IEC 60287 answer beside its own. It also finds the rating over a daily load cycle, how long an overload can last, the current a short circuit may reach, the loss in a cable support, the extra heat at a crossing, and the magnetic and electric fields.

## Most important

- cable1
- circuit1
- circuit1.form
- circuit1.d
- circuit1.bond
- scene.rho
- scene.tSoil

## Fields

## Hide

## Quick Starts

Eleven designs, each complete and solved when it opens. What each sets is listed under QUICK START FIGURES.

Use one when the user's case is close to it, and change its cable1, circuit1 and scene keys to theirs. For a case unlike all of them leave qs out and send cable1, circuit1 and scene.

## Example

Request: Using tool.adjiebrotots.com/cable-designer-simulator, how much current can two circuits of 132 kV 800 mm² copper XLPE cable carry? They are in trefoil 1.2 m deep, 0.8 m apart, bonded at both ends, and our survey found 1.2 K·m/W.

Link:
- cable1=hv132-630cu
- why.cable1=The nearest ready cable: 132 kV XLPE with a smooth aluminium sheath
- cable1.con.area=800
- why.cable1.con.area=The size you asked for; the conductor's diameter follows it
- circuit1=cable1
- circuit1.form=tre
- circuit1.x=-0.4
- circuit1.d=1.2
- circuit1.bond=both
- circuit2=cable1
- circuit2.form=tre
- circuit2.x=0.4
- circuit2.d=1.2
- circuit2.bond=both
- scene.rho=1.2
- why.scene.rho=Your survey
- scene.tSoil=20
- why.scene.tSoil=The page's default; put in the figure for your route
- note=Two 132 kV circuits in trefoil, both ends bonded

Assumptions:
1. Cable: the tool's ready 132 kV XLPE cable with its conductor enlarged to 800 mm². Its insulation and sheath are typical, so check them against your maker's data sheet.
2. Limit: 90 °C on the conductor, the usual one for XLPE.
3. Place: the trefoils are centred 0.4 m each side of the route's centre line, which makes the 0.8 m between them.
4. Soil: 1.2 K·m/W from your survey, at the page's default of 20 °C, and it is taken not to dry out near the cables.
5. Load: both circuits carry the same steady current, all day.

## Compact lists

- `name=<the design's name>`
- `layers=<depth in m>:<thermal resistivity in K·m/W>,...`
- `view=<layout, thermal, magnetic, electric, voltage, losses or crossing>`

Every other key names one input of one thing: `scene.rho`, `cable1.con.area`, `part1.rows`, `circuit2.d`, `crossing1.ang`, `study.kind`. They are all listed, with their ranges and defaults, under REFERENCE: KEYS. Where it says cable1, circuit1, part1 or crossing1, any number does: they are counted from 1, and a new one takes the next number.

`cable1=<ready cable>` puts one of the listed cables in the design, and cable1.<key> changes it. Take the one with the voltage, the insulation and the sheath nearest to the user's, then set what their data sheet gives. The conductor's diameter follows cable1.con.area and cable1.con.shape unless cable1.con.d is given. A key with no value of its own in the list takes the standard's figure for the material.

`cable1=optimised` is an Optimised cable: the tool picks the cable itself. Use it when the user knows the load and asks which cable to take. Give its circuit that load, with circuit1.load.I in A or circuit1.load.S in MVA, since an Optimised cable cannot look for an ampacity. The pick is the best for cable1.opt.goal among those that hold every limit that is on. Continuous current is on from the start, and each other limit goes on with its key: `cable1.opt.limit.screen=31.5,0.5` is an earth fault of 31.5 kA for 0.5 s, `on` takes the defaults and `off` takes the limit off.

An Optimised cable builds its candidates from cable1.opt.metal, .size and .screen in the layers of cable1.opt.from, which should have the user's voltage, and cable1.U sets that voltage. The other choice, cable1.opt.method=list, picks out of the user's own list of cables. A link cannot carry that list: the user uploads it in the tool (Upload CSV or Paste from Excel, in the cable's Choose from tab). No layer key (cable1.con.area, cable1.ins.t and so on) works on an Optimised cable, because its layers are picked. The cost counts the cable alone, without trench, joints or terminations. When the link opens, the pick is made with the IEC 60287 formulas and then proved by finite elements.

`circuit1=cable1` lays a circuit of that cable. circuit1.x and circuit1.d are the middle of the circuit in metres: across the route, and below the ground (above it in open air). circuit1.s is the distance between neighbouring cables' centres in mm, for the flat, vert and tres formations. circuit1.np is how many cables each phase has. A three-core cable is laid as one cable, so its circuit has no formation. Without x and d a new circuit goes to the next free place, and inside a duct bank it takes the nearest free ducts.

`circuit1.at=<x>,<depth>,<phase>;<x>,<depth>,<phase>;...` places every cable of the circuit by hand, in metres, with the phases a, b and c (+ and - for DC).

A circuit finds its ampacity unless it is given a load: circuit1.load.I in A for the current, or circuit1.load.S in MVA for the power. `circuit1.lf` is the daily load factor of that circuit, 0.05 to 1. `circuit1.curve` is 24 numbers with commas between, the load of each hour in %. Both are used by study.kind=day.

`circuit1.laid=<in, part or out>` is for a subsea scene: under the seabed, partly sunk into it, or resting on it with water all round. `circuit1.sunk` is how much of a partly sunk cable's height is below the seabed, in %.

`part1=<duct, bank, fill, trough, casing, heat, pipe, ecc, plate, race, probe or line>` puts something round the cables: a duct, a duct bank, a trench with backfill, a trough, a steel casing, a heat source, a steam pipe, an earth conductor, a shield plate, a raceway, a temperature probe or a line of them. The parts are laid before the circuits, whatever order the link has them in, so the circuits find their ducts. A duct bank has part1.rows by part1.cols ducts, part1.px and part1.py apart, and part1.w and part1.h must hold them.

`crossing1=<circuit, pipe or heat>` puts something across the route, for a three-dimensional answer: crossing1.ang is the angle, crossing1.d its depth, and crossing1.T, crossing1.dia or crossing1.I what it carries.

scene.type is buried, air, tunnel or subsea. In open air scene.mount is what holds the cables. `layers` gives soil in layers, each from the depth where it begins, over the soil of scene.rho.

study.kind is amp (the ampacity, the default), cur (the temperature at the currents given), day (the peak rating over a daily cycle), emer (how long an overload can last, or how much for a time), sc (the short circuit current for a time) or sup (supports compared, in open air).

When the link opens, the design is solved by itself in a few seconds and the Thermal view is shown, unless view names another. run=0 opens it unsolved.

## Json

`json=<design>` changes parts of the design, or replaces it whole, in the form Save writes. The keys above say almost everything, so send json only for a design the user already has as a saved file. An object is merged into the design, and a list (cables, circuits, parts, crossings) replaces the one there. A json with both cables and circuits is taken as a whole design.
