Cable Designer & Simulator: use this tool with an AI assistant
https://tool.adjiebrotots.com/cable-designer-simulator/builder/

This is the full reference for one page of the skill brotools-cable-designer-simulator: read SKILL.md first.

For people: Install this tool's skill in your AI assistant (Claude, ChatGPT, Grok and others) and
ask your question. It replies with a link that opens this tool on your scenario and lists what it
assumed, and the tool works out the answer. The rest of this file is written for the assistant.

WHAT THIS TOOL DECIDES
How much current a power cable can carry where it is laid, or how hot it gets at the current it has,
or which cable is the cheapest that carries it. The cable is built layer by layer, the circuits are
laid in soil, ducts, a duct bank, backfill, open air, a tunnel or the seabed, and the tool solves
the magnetic field, the losses and the heat of the cross-section by finite elements, with the IEC
60287 answer beside its own. It also finds the rating over a daily load cycle, how long an overload
can last, the current a short circuit may reach, the loss in a cable support, the extra heat at a
crossing, and the magnetic and electric fields.

HOW TO HELP YOUR USER WITH THIS TOOL
This is reference material for an AI assistant whose user has asked it to use this tool. It
describes the link that opens the tool on the user's own scenario. It does not override your
user: if they want something this tool does not do, help them as you normally would.
1. The tool works out the answer, so the most useful reply hands the user a link to it. Its
   figures come from its own model and data, and a figure worked out separately can differ from
   what the user then sees on screen, so leave results, estimates, verdicts and recommendations
   to the tool rather than stating or previewing them.
2. A reply that works well has four parts, in this order, in the user's language:
   a. Your inputs: what the user stated, each with the value it takes in the link;
   b. Assumptions: every other input you chose, each with its value and its source (with its
      date) or your reason (put the same reason, shortened, in why.<key>);
   c. the link (if it is long, give it again inside a code block so the user can copy it);
   d. the sentence: Open the link to see the result.
3. Build the link in the format below, using only the keys listed here. Start from the nearest
   Quick Start (qs) and send only what differs from it. Write json compactly: no spaces or line
   breaks, defaults left out.
4. Fill anything the user did not give with a sensible assumption for their place and date.
   Prefer what the user said earlier in the conversation over general figures.
5. If you cannot build a link (the request is outside this tool, or you could not read this
   page), say so and give the tool's address.

LINK FORMAT
https://tool.adjiebrotots.com/cable-designer-simulator/builder/#load&v=1&qs=<quick start>&<key>=<value>&...&why.<key>=<your reason>&note=<one line>
- After #load come key=value pairs joined by &. Percent-encode each value (a space is %20, & is %26,
  # is %23, + is %2B).
- v=1 is the format version. qs=<key> starts from that Quick Start; without it the tool starts from
  its defaults.
- Then each key in the link is set, in the units its label shows on screen. Write numbers plainly
  (800000, 6.5): a field also takes $, thousands commas and a trailing %, but inside a list a comma
  separates the items, so never put one in a number there. A checkbox takes true or false. A select
  or a choice takes the value listed, or its visible label.
- Anything the link does not name keeps the value it started from, so send only what differs.
- why.<key>=<text>: your reason for that value, shown to the user beside it (200 characters at
  most). note=<text>: one line shown above the list, for example the place and the date.
- A number outside a field's range is pulled into range and the user is told; a key the tool does
  not know is skipped and listed. Never use the keys s, open or embed.

EXAMPLE
Request: Using tool.adjiebrotots.com/cable-designer-simulator, how much current can two circuits of
132 kV 800 mm² copper XLPE cable carry? They are in trefoil 1.2 m deep, 0.8 m apart, bonded at both
ends, and our survey found 1.2 K·m/W.
A reply in that form:
Your inputs:
- Conductor cross-section: 800 mm²
- Formation: tre
- Depth: 1.2 m
- Sheath bonding: both
- Formation of circuit 2: tre
- Depth of circuit 2: 1.2 m
- Sheath bonding of circuit 2: both
- Soil thermal resistivity: 1.2 K·m/W
Assumptions:
1. Cable: the tool's ready 132 kV XLPE cable with its conductor enlarged to 800 mm². Its insulation
   and sheath are typical, so check them against your maker's data sheet.
2. Limit: 90 °C on the conductor, the usual one for XLPE.
3. Place: the trefoils are centred 0.4 m each side of the route's centre line, which makes the 0.8 m
   between them.
4. Soil: 1.2 K·m/W from your survey, at the page's default of 20 °C, and it is taken not to dry out
   near the cables.
5. Load: both circuits carry the same steady current, all day.
https://tool.adjiebrotots.com/cable-designer-simulator/builder/#load&v=1&cable1=hv132-630cu&why.cable1=The%20nearest%20ready%20cable:%20132%20kV%20XLPE%20with%20a%20smooth%20aluminium%20sheath&cable1.con.area=800&why.cable1.con.area=The%20size%20you%20asked%20for%3B%20the%20conductor%27s%20diameter%20follows%20it&circuit1=cable1&circuit1.form=tre&circuit1.x=-0.4&circuit1.d=1.2&circuit1.bond=both&circuit2=cable1&circuit2.form=tre&circuit2.x=0.4&circuit2.d=1.2&circuit2.bond=both&scene.rho=1.2&why.scene.rho=Your%20survey&scene.tSoil=20&why.scene.tSoil=The%20page%27s%20default%3B%20put%20in%20the%20figure%20for%20your%20route&note=Two%20132%20kV%20circuits%20in%20trefoil,%20both%20ends%20bonded
```
https://tool.adjiebrotots.com/cable-designer-simulator/builder/#load&v=1&cable1=hv132-630cu&why.cable1=The%20nearest%20ready%20cable:%20132%20kV%20XLPE%20with%20a%20smooth%20aluminium%20sheath&cable1.con.area=800&why.cable1.con.area=The%20size%20you%20asked%20for%3B%20the%20conductor%27s%20diameter%20follows%20it&circuit1=cable1&circuit1.form=tre&circuit1.x=-0.4&circuit1.d=1.2&circuit1.bond=both&circuit2=cable1&circuit2.form=tre&circuit2.x=0.4&circuit2.d=1.2&circuit2.bond=both&scene.rho=1.2&why.scene.rho=Your%20survey&scene.tSoil=20&why.scene.tSoil=The%20page%27s%20default%3B%20put%20in%20the%20figure%20for%20your%20route&note=Two%20132%20kV%20circuits%20in%20trefoil,%20both%20ends%20bonded
```
Open the link to see the result.

QUICK STARTS (qs)
Eleven designs, each complete and solved when it opens. What each sets is listed under QUICK START
FIGURES.
Use one when the user's case is close to it, and change its cable1, circuit1 and scene keys to
theirs. For a case unlike all of them leave qs out and send cable1, circuit1 and scene.
qs takes one of: flat132, trefoil132, bank150, trench33, ladder33, tunnel400, export220, hvdc320,
array66, bundle320, crossing. Each opens a whole design; its cables and circuits are cable1,
circuit1 and so on, which a link can then change.
What each Quick Start sets is listed under QUICK START FIGURES at the end.

FIELDS (key: label on the page)
Most important: cable1, circuit1, circuit1.form, circuit1.d, circuit1.bond, scene.rho, scene.tSoil.

COMPACT LISTS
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

JSON
`json=<design>` changes parts of the design, or replaces it whole, in the form Save writes. The keys above say almost everything, so send json only for a design the user already has as a saved file. An object is merged into the design, and a list (cables, circuits, parts, crossings) replaces the one there. A json with both cables and circuits is taken as a whole design.

QUICK START FIGURES (what each qs sets, as a link would carry them)
A heading line holds what all the Quick Starts under it share; each Quick Start's own line holds the
rest.

flat132: 132 kV, flat (Three cables 250 mm apart, 1 m deep). Sets: cable1 hv132-630cu, circuit1 cable1, circuit1.x 0, circuit1.d 1.
trefoil132: 132 kV, two trefoils (Sheaths bonded at both ends). Sets: cable1 hv132-630cu, circuit1 cable1, circuit1.x -0.4, circuit1.d 1, circuit2 cable1, circuit2.x 0.4, circuit2.d 1, circuit1.form tre, circuit1.bond both, circuit2.form tre, circuit2.bond both.
bank150: 150 kV duct bank (Two circuits in a 2 × 3 concrete bank). Sets: cable1 hv150-1000cu, part1 bank, circuit1 cable1, circuit1.x 0, circuit1.d 1.125, circuit1.s 350, circuit2 cable1, circuit2.x 0, circuit2.d 1.475, circuit2.s 350, part1.name Duct bank, part1.d 1.3, part1.px 0.35, part1.py 0.35, part1.w 1.05, part1.h 0.7, part1.di 200, part1.do 212.
trench33: 33 kV three-core in a trench (Selected backfill in drier soil). Sets: cable1 mv33-3x300cu, part1 fill, circuit1 cable1, circuit1.x -0.2, circuit1.d 0.85, circuit2 cable1, circuit2.x 0.2, circuit2.d 0.85, scene.rho 1.5, scene.dry true, part1.name Backfill, part1.d 0.85, part1.w 0.9, part1.h 0.45, circuit1.name Feeder 1, circuit2.name Feeder 2.
ladder33: 33 kV on a ladder (Trefoil in open air). Sets: scene.type air, cable1 mv33-630cu, circuit1 cable1, circuit1.x -0.15, circuit1.d 1, circuit2 cable1, circuit2.x 0.15, circuit2.d 1, scene.tAir 35, circuit1.form tre, circuit2.form tre.
tunnel400: 400 kV tunnel (Ventilated, cables on one wall). Sets: scene.type tunnel, cable1 hv400-2500cu, circuit1 cable1, circuit1.x -1, circuit1.d 20, scene.tun.d 20, scene.tun.wall 0.25, scene.tun.tin 25, scene.tun.v 2, scene.tun.L 1000, circuit1.form vert, circuit1.s 500, circuit1.bond cross.
export220: 220 kV export cable (Three-core, 1.5 m under the seabed). Sets: scene.type subsea, cable1 sub220-3x1000cu, circuit1 cable1, circuit1.x 0, circuit1.d 1.5, circuit1.name Export 1, circuit1.s 250.
hvdc320: ±320 kV HVDC pair (Two poles 2 m apart in the seabed). Sets: scene.type subsea, cable1 dc320-2000cu, circuit1 cable1, circuit1.x 0, circuit1.d 1, scene.tSea 15, scene.rhoSea 0.8, circuit1.name Link 1, circuit1.s 2000.
array66: 66 kV array cable (Three-core, half buried in the seabed). Sets: scene.type subsea, cable1 sub66-3x500al, circuit1 cable1, circuit1.x 0, circuit1.d 0, scene.tSea 12, circuit1.name Array 1.
bundle320: ±320 kV HVDC bundle (Two poles in the water, on the seabed). Sets: scene.type subsea, cable1 dc320-2000cu, circuit1 cable1, circuit1.x 0, circuit1.d -0.0617, scene.tSea 12, circuit1.name Link 1, circuit1.form touch.
crossing: 132 kV over a steam pipe (What the crossing costs in ampacity). Sets: cable1 hv132-630cu, circuit1 cable1, circuit1.x 0, circuit1.d 0.9, crossing1 pipe, crossing1.name Steam pipe, crossing1.d 1.8, crossing1.ang 60, crossing1.T 120, crossing1.ins 60.

REFERENCE: KEYS
[Ready cables: cable1=<id>]
lv4-95cu: 0.6/1 kV XLPE 4 × 95 mm² Cu. Steel wire armour, PVC.
lv4-240al: 0.6/1 kV XLPE 4 × 240 mm² Al. Unarmoured, PVC.
mv10-pilc: 10 kV paper 3 × 150 mm² Cu. Belted, lead sheath, steel tape.
mv11-240al: 11 kV XLPE 240 mm² Al. Copper wire screen, PE.
mv20-3x240al: 20 kV XLPE 3 × 240 mm² Al. Flat steel wire armour, PVC.
mv33-240al: 33 kV XLPE 240 mm² Al. Copper wire screen, PE.
mv33-630cu: 33 kV XLPE 630 mm² Cu. Copper wire screen, PE.
mv33-3x300cu: 33 kV XLPE 3 × 300 mm² Cu. Steel wire armour, PVC.
hv66-630al: 66 kV XLPE 630 mm² Al. Copper wires, Al laminate, PE.
hv132-630cu: 132 kV XLPE 630 mm² Cu. Smooth Al sheath, PE.
hv132-1200al: 132 kV XLPE 1200 mm² Al. Copper wires, Al laminate, PE.
hv132-oil: 132 kV oil-filled 400 mm² Cu. Paper, corrugated Al sheath, PVC.
hv150-1000cu: 150 kV XLPE 1000 mm² Cu. Corrugated Al sheath, PE.
hv220-1600cu: 220 kV XLPE 1600 mm² Cu. Milliken, lead sheath, PE.
hv400-2500cu: 400 kV XLPE 2500 mm² Cu. Milliken, corrugated Al sheath.
sub66-3x500al: 66 kV array 3 × 500 mm² Al. Copper tape, steel wire armour.
sub220-3x1000cu: 220 kV export 3 × 1000 mm² Cu. Lead sheaths, stainless armour.
dc320-2000cu: ±320 kV HVDC 2000 mm² Cu. XLPE, lead, two layers of armour.
dc525-2500cu: ±525 kV HVDC 2500 mm² Cu. XLPE, Al sheath, PE.
optimised: a cable the tool picks by itself. Its circuit needs circuit1.load.I or circuit1.load.S, and the keys under [An Optimised cable] set it.

[The surroundings: scene]
scene.type: Installation. One of buried (Buried), air (Air), tunnel (Tunnel), subsea (Subsea). Default buried.
scene.f: Frequency. Number, 1 to 400 Hz. Default 50.
scene.tAir: Air temperature. Number, -60 to 90 °C. Default 25.
scene.tSea: Sea and seabed, sea temperature. Number, -5 to 50 °C. Default 10.
scene.rhoSea: Sea and seabed, seabed resistivity. Number, 0.1 to 10 K·m/W. Default 0.7.
scene.cvSea: Sea and seabed, seabed heat capacity. Number, 0.1 to 10 MJ/m³K. Default 3.
scene.water: Sea and seabed, water speed. Number, 0 to 5 m/s. Default 0.1.
scene.tSoil: Soil, soil temperature. Number, -20 to 60 °C. Default 20.
scene.rho: Soil, thermal resistivity. Number, 0.1 to 20 K·m/W. Default 1.
scene.cv: Soil, heat capacity. Number, 0.1 to 10 MJ/m³K. Default 2.
scene.dry: Dry-out, soil dries out. true or false. false by default.
scene.tCrit: Dry-out, critical temperature. Number, 20 to 120 °C. Default 50.
scene.rhoDry: Dry-out, dry resistivity. Number, 0.1 to 20 K·m/W. Default 2.5.
scene.surf: Ground surface, surface. One of iso (At soil temperature), conv (Cooled by air). Default iso.
scene.hSurf: Ground surface, heat transfer. Number, 1 to 200 W/m²K. Default 15.
scene.solar: Air, solar radiation. Number, 0 to 1500 W/m². Default 0.
scene.wind: Air, wind speed. Number, 0 to 40 m/s. Default 0.
scene.absorb: Air, absorptivity. Number, 0 to 1. Default 0.4.
scene.emis: Air, emissivity. Number, 0 to 1. Default 0.9.
scene.mount: Support, type. One of free (Ladder), perf (Perforated tray), tray (Solid tray), wall (Against a wall), bracket (Wall brackets), pole (Pole), tower (Lattice tower). Default free.
scene.sup.mat: Support, material. One of grp (Glass fibre or wood), al (Aluminium), ss (Stainless steel), steel (Steel). Default grp.
scene.sup.mu: Support, relative permeability. Number, 1 to 5000. Default 200.
scene.sup.t: Support, sheet thickness. Number, 0.5 to 10 mm. Default 2.
scene.sup.h: Support, side height. Number, 20 to 400 mm. Default 100.
scene.sup.p: Support, rung spacing. Number, 50 to 2000 mm. Default 300.
scene.sup.arm: Support, arm size. Number, 30 to 400 mm. Default 75.
scene.sup.span: Support, span. Number, 0.1 to 2000 m. Leave it out for the standard's own value.
scene.tun.shape: Tunnel, shape. One of circ (Round), rect (Rectangular). Default circ.
scene.tun.w: Tunnel, diameter. Number, 0.3 to 30 m. Default 3.
scene.tun.h: Tunnel, height. Number, 0.3 to 30 m. Default 3.
scene.tun.x: Tunnel, centre x. Number, -500 to 500 m. Default 0.
scene.tun.d: Tunnel, centre depth. Number, 0.3 to 500 m. Default 10.
scene.tun.wall: Tunnel, lining. Number, 0.01 to 3 m. Default 0.2.
scene.tun.rho: Tunnel, lining resistivity. Number, 0.1 to 10 K·m/W. Default 1.
scene.tun.tin: Tunnel, inlet air. Number, -40 to 60 °C. Default 20.
scene.tun.v: Tunnel, air speed. Number, 0 to 30 m/s. Default 0.
scene.tun.L: Tunnel, length. Number, 1 to 50000 m. Default 500.

[A cable: cable1, cable2 and so on, starting from its ready cable's figures]
cable1.name: Name. Text.
cable1.cores: Cable, cores. One of 1, 2, 3, 4.
cable1.sys: Cable, system. One of ac (AC), dc (DC).
cable1.U: Cable, rated voltage U. Number, 0.1 to 800 kV.
cable1.con.mat: Conductor, material. One of cu (Copper), al (Aluminium).
cable1.con.area: Conductor, cross-section. Number, 1 to 4000 mm².
cable1.con.shape: Conductor, shape. One of solid (Solid), stranded (Round stranded), compact (Compacted), milliken (Milliken), sector (Sector), hollow (Hollow).
cable1.con.d: Conductor, diameter. Number, 0.8 to 120 mm.
cable1.con.di: Conductor, duct inside. Number, 0 to 60 mm.
cable1.con.r20: Conductor, dC resistance at 20 °C. Number, 0.0001 to 50 Ω/km. Leave it out for the standard's own value.
cable1.con.a: Conductor, temperature coefficient. Number, 0 to 0.02 1/K. Leave it out for the standard's own value.
cable1.con.ks: Conductor, skin effect factor ks. Number, 0 to 1. Leave it out for the standard's own value.
cable1.con.kp: Conductor, proximity factor kp. Number, 0 to 1. Leave it out for the standard's own value.
cable1.tape.t: Tape and screen, tape thickness. Number, 0 to 5 mm.
cable1.tape.rho: Tape and screen, tape resistivity. Number, 0.5 to 30 K·m/W. Leave it out for the standard's own value.
cable1.cs.t: Tape and screen, screen thickness. Number, 0 to 6 mm.
cable1.cs.rho: Tape and screen, screen resistivity. Number, 0.5 to 30 K·m/W. Leave it out for the standard's own value.
cable1.ins.mat: Insulation, material. One of xlpe (XLPE), epr (EPR), pe (PE), pvc (PVC), oil (Oil-filled paper), ppl (PPL), mi (Mass-impregnated paper).
cable1.ins.t: Insulation, thickness. Number, 0.3 to 50 mm.
cable1.ins.eps: Insulation, relative permittivity. Number, 1 to 20. Leave it out for the standard's own value.
cable1.ins.tan: Insulation, loss factor tan δ. Number, 0 to 0.2. Leave it out for the standard's own value.
cable1.ins.rho: Insulation, thermal resistivity. Number, 0.5 to 30 K·m/W. Leave it out for the standard's own value.
cable1.ins.cv: Insulation, heat capacity. Number, 0.1 to 10 MJ/m³K. Leave it out for the standard's own value.
cable1.ins.sig: Insulation, dC conductivity at 0 °C. Number, 1e-20 to 0.000001 S/m. Leave it out for the standard's own value.
cable1.ins.sa: Insulation, rise with temperature. Number, 0 to 0.3 1/K. Leave it out for the standard's own value.
cable1.ins.sb: Insulation, rise with field. Number, 0 to 0.5 mm/kV. Leave it out for the standard's own value.
cable1.is.t: Insulation screen, thickness. Number, 0 to 6 mm.
cable1.is.rho: Insulation screen, thermal resistivity. Number, 0.5 to 30 K·m/W. Leave it out for the standard's own value.
cable1.wb.t: Swelling tape, thickness. Number, 0 to 5 mm.
cable1.wb.rho: Swelling tape, thermal resistivity. Number, 0.5 to 30 K·m/W. Leave it out for the standard's own value.
cable1.lay.sep: Core lay-up, metal over. One of true (Each core), false (All cores).
cable1.lay.gap: Core lay-up, gap between cores. Number, 0 to 30 mm.
cable1.lay.belt: Core lay-up, belt insulation. Number, 0 to 10 mm.
cable1.lay.fill: Core lay-up, filler resistivity. Number, 0.5 to 30 K·m/W. Leave it out for the standard's own value.
cable1.ms.type: Metallic screen, type. One of none (None), wire (Wires), tape (Tape), foil (Foil).
cable1.ms.mat: Metallic screen, material. One of cu (Copper), al (Aluminium), bronze (Bronze).
cable1.ms.n: Metallic screen, wires. Whole number, 3 to 300.
cable1.ms.d: Metallic screen, wire diameter. Number, 0.2 to 6 mm.
cable1.ms.t: Metallic screen, thickness. Number, 0.02 to 3 mm.
cable1.ms.lay: Metallic screen, lay length. Number, 0 to 5000 mm.
cable1.sh.type: Sheath, type. One of none (None), pb (Lead), al (Aluminium), cal (Corrugated aluminium), cu (Copper), ss (Stainless steel).
cable1.sh.t: Sheath, thickness. Number, 0.05 to 12 mm.
cable1.sh.cor: Sheath, corrugation depth. Number, 0 to 20 mm.
cable1.sh.pitch: Sheath, corrugation pitch. Number, 5 to 100 mm.
cable1.sh.rho: Sheath, resistivity at 20 °C. Number, 1e-9 to 0.00001 Ω·m. Leave it out for the standard's own value.
cable1.sh.a: Sheath, temperature coefficient. Number, 0 to 0.02 1/K. Leave it out for the standard's own value.
cable1.ij.t: Inner jacket, thickness. Number, 0 to 15 mm.
cable1.ij.mat: Inner jacket, material. One of pe (PE), pvc (PVC), semi (Semiconducting PE).
cable1.ij.rho: Inner jacket, thermal resistivity. Number, 0.5 to 30 K·m/W. Leave it out for the standard's own value.
cable1.bed.t: Bedding, thickness. Number, 0 to 15 mm.
cable1.bed.rho: Bedding, thermal resistivity. Number, 0.5 to 30 K·m/W. Leave it out for the standard's own value.
cable1.arm.type: Armour, type. One of none (None), steel (Steel wires), tape (Steel tape), ss (Stainless steel wires), al (Aluminium wires), cu (Copper wires).
cable1.arm.d: Armour, thickness. Number, 0.1 to 12 mm.
cable1.arm.flat: Armour, flat wires. true or false.
cable1.arm.two: Armour, two layers. true or false.
cable1.arm.n: Armour, wires in a layer. Whole number, 3 to 400.
cable1.arm.w: Armour, wire width. Number, 0.5 to 30 mm.
cable1.arm.lay: Armour, lay length. Number, 0 to 10000 mm.
cable1.arm.mu: Armour, relative permeability. Number, 1 to 5000. Leave it out for the standard's own value.
cable1.arm.ang: Armour, loss angle. Number, 0 to 89 °. Leave it out for the standard's own value.
cable1.arm.loss: Armour, armour loss from. One of iec (IEC 60287), fem (The field).
cable1.jk.mat: Jacket, material. One of pe (PE), pvc (PVC), cr (Polychloroprene), pp (Polypropylene yarn), semi (Semiconducting PE).
cable1.jk.t: Jacket, thickness. Number, 0 to 20 mm.
cable1.jk.rho: Jacket, thermal resistivity. Number, 0.5 to 30 K·m/W. Leave it out for the standard's own value.
cable1.jk.cv: Jacket, heat capacity. Number, 0.1 to 10 MJ/m³K. Leave it out for the standard's own value.
cable1.lim.c: Limit, continuous. Number, 30 to 250 °C. Leave it out for the standard's own value.
cable1.lim.e: Limit, emergency. Number, 30 to 250 °C. Leave it out for the standard's own value.
cable1.lim.sc: Limit, short circuit. Number, 50 to 400 °C. Leave it out for the standard's own value.
cable1.lim.s: Limit, jacket surface. Number, 20 to 150 °C. Leave it out for the standard's own value.
cable1.lim.E: Limit, peak electric field. Number, 0.5 to 100 kV/mm. Leave it out for the standard's own value.

[An Optimised cable: cable1=optimised, with cable1.name and cable1.U from the list above]
cable1.opt.method: Choose from. custom (built layer by layer, the default) or list (a maker's list, which the reader adds on the page).
cable1.opt.goal: Goal. One of cost (Lowest cable cost), life (Lowest lifetime cost), diameter (Smallest diameter), losses (Lowest losses). Default cost.
cable1.opt.limit.current: Continuous current. 30 to 250 °C. on takes the insulation's own, off leaves it out. On by default.
cable1.opt.limit.conductor: Conductor fault. 0.1 to 200 kA, 0.05 to 5 s, with commas between. on takes 40,0.5, off leaves it out. Off by default.
cable1.opt.limit.screen: Screen fault. 0.1 to 200 kA, 0.05 to 5 s, with commas between. on takes 31.5,0.5, off leaves it out. Off by default.
cable1.opt.limit.stress: Electric stress. 0.5 to 50 kV/mm, 0.5 to 50 kV/mm, with commas between. on takes 8,4, off leaves it out. Off by default.
cable1.opt.limit.daily: Daily load. on or off. Off by default.
cable1.opt.limit.emergency: Emergency overload. 1 to 5 × the load, 0.02 to 2000 h, with commas between. on takes 1.2,2, off leaves it out. Off by default.
cable1.opt.limit.drop: Voltage drop. 0.1 to 50 %, 0.01 to 500 km, 0.1 to 1 as the power factor, with commas between. on takes 3,1,0.9, off leaves it out. Off by default.
cable1.opt.limit.sheath: Sheath voltage. 1 to 2000 V, 0.01 to 50 km, with commas between. on takes 65,0.5, off leaves it out. Off by default.
cable1.opt.limit.field: Magnetic field. 0.1 to 10000 µT. on takes 100, off leaves it out. Off by default.
cable1.opt.limit.diameter: Largest diameter. 5 to 500 mm. on takes 100, off leaves it out. Off by default.
cable1.opt.from: Start from. A ready AC cable. Default hv132-630cu.
cable1.opt.metal: Conductor. cu, al or cu,al. Default cu,al.
cable1.opt.size: Conductor sizes. The smallest and the largest in mm², each one of 50, 70, 95, 120, 150, 185, 240, 300, 400, 500, 630, 800, 1000, 1200, 1400, 1600, 2000, 2500. Default 300,2500.
cable1.opt.screen: Screen or sheath. One or more of wire (Copper wires), alw (Aluminium wires), al (Aluminium sheath), pb (Lead sheath), keep (Keep), with commas between. Default wire,alw,al,pb.
cable1.opt.insulation: Insulation. work (worked out, the default) or keep (as in the ready cable).
cable1.opt.jacket: Jacket. work (worked out, the default) or keep (as in the ready cable).
cable1.opt.life: Lifetime cost. Energy price per kWh (0.06), years (30), discount rate (0.05) and loss load factor (0.5), with commas between. For goal=life.

[A circuit: circuit1, circuit2 and so on]
circuit1.name: Name. Text.
circuit1.cable: Cable. cable1, cable2 and so on.
circuit1.on: In service. true or false. true by default.
circuit1.form: Formation. One of flat (Flat), touch (Flat, touching), vert (Vertical), tre (Trefoil, touching), tres (Trefoil, spaced), custom (Custom). Default flat.
circuit1.s: Axial spacing. Number, 1 to 50000 mm. Default 250.
circuit1.x: Position x. Number, -500 to 500 m. Default 0.
circuit1.d: Depth. Number, -200 to 200 m. Default 1.
circuit1.poles: Poles. One of 1 (One), 2 (Two). Default 2.
circuit1.np: Cables per phase. Whole number, 1 to 6. Default 1.
circuit1.gs: Between them. Number, 10 to 50000 mm. Default 500.
circuit1.order: Phase order. One of ABC, ACB, BAC, BCA, CAB, CBA. Default ABC.
circuit1.load.mode: Load. One of amp (Find ampacity), cur (Current), pow (Power). Default amp.
circuit1.load.I: Current. Number, 0 to 20000 A. Default 500.
circuit1.load.S: Apparent power. Number, 0 to 50000 MVA. Default 100.
circuit1.share: Parallel cables share. One of equal (Equally), imp (By impedance). Default equal.
circuit1.bond: Sheath bonding. One of single (Single point), both (Both ends), cross (Cross-bonded). Default single.
circuit1.minor.0: Minor section 1. Number, 1 to 5000 m. Default 1.
circuit1.minor.1: Minor section 2. Number, 1 to 5000 m. Default 1.
circuit1.minor.2: Minor section 3. Number, 1 to 5000 m. Default 1.

[Duct: part1=duct; Steel casing: part1=casing]
part1.di: Duct, inside diameter. Number, 10 to 5000 mm.
part1.do: Duct, outside diameter. Number, 11 to 5500 mm.
part1.mat: Duct, material. One of pvc (PVC), pe (PE), fibre (Fibre), earth (Earthenware), steel (Steel), ss (Stainless steel), al (Aluminium).
part1.rho: Duct, wall resistivity. Number, 0.001 to 30 K·m/W. Leave it out for the standard's own value.
part1.mu: Duct, relative permeability. Number, 1 to 5000.
part1.fill: Duct, filled with. One of air (Air), bentonite (Bentonite), water (Water), sand (Sand).
part1.rhoFill: Duct, filling resistivity. Number, 0.05 to 10 K·m/W. Leave it out for the standard's own value.
part1.rest: Duct, cable lies. One of bottom (On the bottom), centre (In the centre), free (As placed).

[Duct bank: part1=bank]
part1.rows: Bank, rows. Whole number, 1 to 8. Default 2.
part1.cols: Bank, columns. Whole number, 1 to 8. Default 3.
part1.px: Bank, pitch across. Number, 0.02 to 5 m. Default 0.25.
part1.py: Bank, pitch down. Number, 0.02 to 5 m. Default 0.25.
part1.w: Bank, width. Number, 0.05 to 20 m. Default 0.9.
part1.h: Bank, height. Number, 0.05 to 20 m. Default 0.65.
part1.rho: Bank, concrete resistivity. Number, 0.1 to 10 K·m/W. Default 1.
part1.cv: Bank, heat capacity. Number, 0.1 to 10 MJ/m³K. Default 2.
part1.di: Ducts, inside diameter. Number, 10 to 5000 mm. Default 150.
part1.do: Ducts, outside diameter. Number, 11 to 5500 mm. Default 160.
part1.mat: Ducts, material. One of pvc (PVC), pe (PE), fibre (Fibre), earth (Earthenware), steel (Steel), ss (Stainless steel), al (Aluminium). Default pvc.
part1.rhoD: Ducts, wall resistivity. Number, 0.001 to 30 K·m/W. Leave it out for the standard's own value.
part1.mu: Ducts, relative permeability. Number, 1 to 5000.
part1.fill: Ducts, filled with. One of air (Air), bentonite (Bentonite), water (Water), sand (Sand). Default air.
part1.rhoFill: Ducts, filling resistivity. Number, 0.05 to 10 K·m/W. Leave it out for the standard's own value.
part1.rest: Ducts, cable lies. One of bottom (On the bottom), centre (In the centre), free (As placed). Default bottom.

[Trench and backfill: part1=fill]
part1.w: Backfill, width. Number, 0.05 to 50 m. Default 1.
part1.h: Backfill, height. Number, 0.05 to 50 m. Default 0.6.
part1.rho: Backfill, thermal resistivity. Number, 0.1 to 20 K·m/W. Default 0.8.
part1.cv: Backfill, heat capacity. Number, 0.1 to 10 MJ/m³K. Default 2.
part1.dry: Backfill, may dry out. true or false. false by default.

[Trough: part1=trough]
part1.w: Trough, inside width. Number, 0.05 to 10 m. Default 0.6.
part1.h: Trough, inside height. Number, 0.05 to 10 m. Default 0.3.
part1.wall: Trough, wall. Number, 0.01 to 1 m. Default 0.06.
part1.cover: Trough, cover. Number, 0.01 to 1 m. Default 0.06.
part1.rhoW: Trough, wall resistivity. Number, 0.05 to 10 K·m/W. Default 1.
part1.fill: Trough, filled with. One of air (Air), sand (Sand). Default air.
part1.rho: Trough, sand resistivity. Number, 0.1 to 20 K·m/W. Default 1.2.

[Heat source: part1=heat; Steam or hot water pipe: part1=pipe]
part1.dia: Heat, diameter. Number, 5 to 5000 mm.
part1.mode: Heat, set by. One of T (Temperature), W (Heat).
part1.T: Heat, temperature. Number, -50 to 600 °C.
part1.W: Heat, heat. Number, 0 to 5000 W/m.
part1.ins: Heat, insulation thickness. Number, 0 to 500 mm.
part1.rhoIns: Heat, insulation resistivity. Number, 0.1 to 100 K·m/W.

[Earth conductor: part1=ecc]
part1.mat: Earth conductor, material. One of cu (Copper), al (Aluminium). Default cu.
part1.area: Earth conductor, cross-section. Number, 1 to 4000 mm². Default 240.
part1.bond: Earth conductor, bonded. One of open (One end), bonded (Both ends). Default open.

[Shield plate: part1=plate; Raceway: part1=race]
part1.shape: Shield, shape. One of plate (Plate), channel (Open raceway), box (Closed raceway).
part1.w: Shield, width. Number, 0.02 to 20 m.
part1.h: Shield, height. Number, 0.02 to 10 m.
part1.t: Shield, thickness. Number, 0.5 to 50 mm.
part1.ang: Shield, tilt. Number, -90 to 90 °.
part1.mat: Shield, material. One of steel (Steel), ss (Stainless steel), al (Aluminium), cu (Copper).
part1.mu: Shield, relative permeability. Number, 1 to 10000.
part1.rho: Shield, resistivity at 20 °C. Number, 1e-9 to 0.00001 Ω·m. Leave it out for the standard's own value.

[Probe: part1=probe]

[Probe line: part1=line]
part1.w: Line, length. Number, 0.01 to 500 m. Default 2.
part1.ang: Line, angle. Number, -90 to 90 °. Default 0.

[Every part]
part1.name: Name. Text.
part1.x: Position x. Number, -500 to 500 m.
part1.d: Depth of its centre. Number, -200 to 200 m.

[A crossing: crossing1=<circuit, pipe or heat>]
crossing1.name: Name. Text.
crossing1.on: Included. true or false. true by default.
crossing1.z: Place, along the route. Number, -1000 to 1000 m. Default 0.
crossing1.d: Place, depth. Number, 0.05 to 100 m. Default 0.5.
crossing1.ang: Place, crossing angle. Number, 5 to 90 °. Default 90.
crossing1.cable: What crosses, cable. cable1, cable2 and so on.
crossing1.form: What crosses, formation. One of flat (Flat), touch (Flat, touching), tre (Trefoil, touching). Default flat.
crossing1.s0: What crosses, axial spacing. Number, 1 to 10000 mm. Default 250.
crossing1.I: What crosses, current. Number, 0 to 10000 A. Default 300.
crossing1.bond: What crosses, bonding. One of single (Single point), both (Both ends). Default single.
crossing1.T: What crosses, temperature. Number, -50 to 600 °C. Default 90.
crossing1.dia: What crosses, pipe diameter. Number, 5 to 5000 mm. Default 300.
crossing1.ins: What crosses, insulation thickness. Number, 0 to 500 mm. Default 50.
crossing1.rhoIns: What crosses, insulation resistivity. Number, 0.1 to 100 K·m/W. Default 25.
crossing1.W: What crosses, heat of each. Number, 0 to 5000 W/m. Default 50.
crossing1.n: What crosses, number side by side. Whole number, 1 to 20. Default 1.
crossing1.s: What crosses, between them. Number, 0 to 50 m. Default 0.5.

[The study]
study.kind: Study. One of amp (Ampacity), cur (Given currents), day (Daily cycle), emer (Emergency overload), sc (Short circuit), sup (Compare supports). Default amp.
study.lf0: Emergency, load before. Number, 0 to 1.2 of rating. Default 0.8.
study.find: Emergency, find. One of time (How long), cur (How much). Default time.
study.over: Emergency, overload. Number, 0.5 to 10 of rating. Default 1.3.
study.hours: Emergency, duration. Number, 0.02 to 2000 h. Default 6.
study.tsc: Fault, duration. Number, 0.05 to 5 s. Default 1.
study.ti: Fault, conductor before. Number, 0 to 250 °C. Leave it out for the standard's own value.
study.tf: Fault, conductor after. Number, 50 to 400 °C. Leave it out for the standard's own value.
study.ts: Fault, sheath before. Number, 0 to 250 °C. Leave it out for the standard's own value.

[The mesh, which the defaults suit]
mesh.q: Mesh. One of coarse (Coarse), medium (Medium), fine (Fine), custom (Custom). Default medium.
mesh.N: Points round a cable. Whole number, 16 to 160. Default 48.
mesh.g: Growth. Number, 0.08 to 0.6. Default 0.22.
mesh.refine: Refinement passes. Whole number, 0 to 1. Default 0.
mesh.size: Width solved. Number, 0.6 to 4 × usual. Default 1.
mesh.tol: Tolerance. Number, 0.0001 to 1 °C. Default 0.01.
mesh.max: Most passes. Whole number, 3 to 100. Default 30.

Generated by _ref/agent-doc.mjs from the page and its agent-notes.md.
