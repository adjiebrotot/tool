Cable Designer & Simulator: use this tool with an AI assistant
https://tool.adjiebrotots.com/cable-designer-simulator/builder/

This is the full reference for one page of the skill brotools-cable-designer-simulator: read SKILL.md first.

For people: Install this tool's skill in your AI assistant (Claude, ChatGPT, Grok and others) and
ask your question. It replies with a link that opens this tool on your scenario and lists what it
assumed, and the tool works out the answer. The rest of this file is written for the assistant.

WHAT THIS TOOL DECIDES
How much current a power cable can carry where it is laid, and how hot it runs at a given current.
The tool holds the cable layer by layer (conductor, insulation, screen, sheath, armour, jacket) and
the cross-section of the route: circuits in flat, trefoil or free formation, ducts, duct banks,
backfill, troughs, earth conductors, steam pipes and other heat sources, in soil, in air, in a
tunnel or in the seabed, with crossings of other circuits and pipes. It solves the magnetic, thermal
and electric fields with finite elements and sets the ampacity beside IEC 60287. It also does a
daily load cycle, an emergency overload and the short-circuit rating.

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
Request: using tool.adjiebrotots.com/cable-designer-simulator, what current can one 132 kV circuit
of 800 mm² copper XLPE cables carry in trefoil, 1.2 m deep, with the sheaths bonded at both ends, in
soil of 1.2 K·m/W at 25 °C?
A reply in that form:
Your inputs:
- Cross-section: 800 mm²
- Formation: Trefoil, touching
- Depth: 1.2 m
- Sheath bonding: Both ends
- Soil resistivity: 1.2 K·m/W
- Soil temperature: 25 °C
Assumptions:
1. Cable: the 132 kV XLPE template with its conductor changed to 800 mm² copper (cable.k1.con.area).
   The insulation, the sheath and the jacket stay as the template has them, so check them against
   the datasheet.
2. Laying: one circuit in touching trefoil, its centre 1.2 m deep (circuit.c1.form, circuit.c1.d).
3. Bonding: both ends, as given (circuit.c1.bond).
4. Soil: 1.2 K·m/W at 25 °C, the same throughout and not drying out (scene.rho, scene.tSoil).
5. Limit: 90 °C continuous, usual for XLPE, at 50 Hz.
https://tool.adjiebrotots.com/cable-designer-simulator/builder/#load&v=1&qs=flat132&cable.k1.con.area=800&why.cable.k1.con.area=The%20conductor%20the%20user%20gave%3B%20its%20diameter%20follows&circuit.c1.form=tre&why.circuit.c1.form=Trefoil,%20the%20cables%20touching&circuit.c1.d=1.2&why.circuit.c1.d=The%20depth%20the%20user%20gave,%20to%20the%20centre%20of%20the%20circuit&circuit.c1.bond=both&why.circuit.c1.bond=Sheaths%20bonded%20at%20both%20ends,%20so%20current%20circulates%20in%20them&scene.rho=1.2&why.scene.rho=The%20user%27s%20soil%20resistivity,%20in%20K%C2%B7m/W&scene.tSoil=25&why.scene.tSoil=The%20user%27s%20soil%20temperature%20at%20that%20depth&note=132%20kV,%20800%20mm%C2%B2%20Cu,%20trefoil%20at%201.2%20m,%20both%20ends%20bonded
```
https://tool.adjiebrotots.com/cable-designer-simulator/builder/#load&v=1&qs=flat132&cable.k1.con.area=800&why.cable.k1.con.area=The%20conductor%20the%20user%20gave%3B%20its%20diameter%20follows&circuit.c1.form=tre&why.circuit.c1.form=Trefoil,%20the%20cables%20touching&circuit.c1.d=1.2&why.circuit.c1.d=The%20depth%20the%20user%20gave,%20to%20the%20centre%20of%20the%20circuit&circuit.c1.bond=both&why.circuit.c1.bond=Sheaths%20bonded%20at%20both%20ends,%20so%20current%20circulates%20in%20them&scene.rho=1.2&why.scene.rho=The%20user%27s%20soil%20resistivity,%20in%20K%C2%B7m/W&scene.tSoil=25&why.scene.tSoil=The%20user%27s%20soil%20temperature%20at%20that%20depth&note=132%20kV,%20800%20mm%C2%B2%20Cu,%20trefoil%20at%201.2%20m,%20both%20ends%20bonded
```
Open the link to see the result.

QUICK STARTS (qs)
A Quick Start opens a ready layout. The ids of its cables, circuits, parts and crossings are listed
with it under QUICK START FIGURES, and the keys name them: cable.k1.con.area, circuit.c1.d,
part.p1.rho, crossing.x1.T. Pick the one laid the way the user describes (in soil, in ducts, in air,
in a tunnel, in the seabed), then change the cable and the figures they gave.
Without qs the builder opens on an empty drawing. To lay out something no Quick Start is near, write
the cables first, then the circuits that use them, then the rest: cable.k1=hv132-630cu,
circuit.c1=k1,trefoil,0,1.2.
The link also starts the simulation, which takes a few seconds. Send run=0 only when the user wants
to look at the layout first; Simulate then waits for them. Never give an ampacity or a temperature
yourself: the tool works it out.
qs takes one of: flat132 (132 kV, flat), trefoil132 (132 kV, two trefoils), bank150 (150 kV duct
bank), trench33 (33 kV three-core in a trench), ladder33 (33 kV on a ladder), tunnel400 (400 kV
tunnel), export220 (220 kV export cable), hvdc320 (±320 kV HVDC pair), crossing (132 kV over a steam
pipe). Each opens a ready layout. Change what differs with the keys of its parts, whose ids the
reference lists.
What each Quick Start sets is listed under QUICK START FIGURES at the end.

FIELDS (key: label on the page)

COMPACT LISTS
- `cable.<id>=<template>`
- `cable.<id>.<setting>=<value>`
- `circuit.<id>=<cable>,<formation>,<x>,<depth>`
- `circuit.<id>.<setting>=<value>`
- `part.<id>=<type>,<x>,<depth>`
- `part.<id>.<setting>=<value>`
- `crossing.<id>=<kind>`
- `crossing.<id>.<setting>=<value>`
- `scene.<setting>=<value>`
- `study.<setting>=<value>`
- `mesh.<setting>=<value>`

Keys are applied in the order of the link, so a cable comes before a circuit that uses it, and a part before its settings. An id is a letter, then letters or digits (k1, c2, p1, x1). x is metres from the centre of the drawing, positive to the right. A depth is metres below the ground (or the seabed) to the centre of the circuit or part; in open air it is a height, written negative: -1 is 1 m above the ground. In a tunnel it is still the depth below the ground, so a circuit at the height of the tunnel's centre has the depth of scene.tun.d. The value is what the panel shows, in the unit its line gives; auto puts a setting back on the usual value of its standard or material.

`cable.<id>=<template>` puts a cable from CABLE TEMPLATES in the design, or replaces the one with that id. `cable.<id>.<setting>` then changes one layer. A new conductor size (con.area) also sets the usual diameter, so write con.d after it when the datasheet gives one. Set ins.t, sh.t and jk.t from the datasheet too: they move the ampacity.

`circuit.<id>=<cable>,<formation>,<x>,<depth>` lays a circuit of three phases, or two poles for a DC cable. The formation is flat, touch (flat, touching), tre or trefoil (touching), tres (trefoil with spacing circuit.<id>.s) or vert. A three-core cable is one cable whatever the formation. circuit.<id>.bond is how the sheaths are earthed: single, both or cross. It can move the ampacity by a third, so ask or say what you assumed.

`part.<id>=<type>,<x>,<depth>` adds a duct, bank (duct bank), fill (backfill), trough, heat (a pipe or another heat source), ecc (earth conductor), plate (shield or raceway), probe or line. A circuit goes into a duct or a bank when its cables stand where the ducts are, so give it the same x and depth, and a spacing equal to the pitch of the ducts.

`crossing.<id>=<kind>` adds what crosses the route: circuit, pipe (a pipe at a temperature) or heat (heat of a given W/m). It counts for buried and subsea cables only. Set its depth d, its angle ang, and T, W or I.

`study.kind` picks the study: amp (the ampacity, the usual one), cur (temperatures at circuit.<id>.load.I), day (a daily cycle), emer (emergency overload) or sc (short circuit). For cur, set circuit.<id>.load.mode=cur and circuit.<id>.load.I. Leave the mesh keys out unless the user asks about them.

`scene.type` is buried, air, tunnel or subsea. Set it before the other scene keys.

JSON
`json=<design>` replaces the whole design, in the form Save writes. Use it only when the keys cannot say it: cables at free positions, or a backfill of any outline. A qs before it is replaced. Write it compactly and leave out every setting that is at its default.

{"name":"<name>","cables":[<cable>,...],"circuits":[<circuit>,...],"parts":[<part>,...],"crossings":[<crossing>,...],"scene":{...},"study":{...}}

- A cable is {"id":"k1","name":"<name>","cores":1,"sys":"ac","U":132,"con":{"mat":"cu","area":630,"shape":"compact","d":30.3},"ins":{"mat":"xlpe","t":16},"sh":{"type":"cal","t":2},"jk":{"mat":"pe","t":4}}. A setting with a dot in the reference is one level down: con.area is {"con":{"area":630}}. Thicknesses and diameters are in mm.
- A circuit is {"id":"c1","name":"Circuit 1","cable":"k1","form":"flat","s":250,"x":0,"d":1,"bond":"single"}. Free positions are "form":"custom" with "pos":[[x,depth],[x,depth],[x,depth]], in metres, phase by phase.
- A part is {"id":"p1","type":"bank","x":0,"d":1.3,...} with the settings of its type. A backfill of any outline takes "pts":[[x,depth],...].
- A crossing is {"id":"x1","kind":"pipe","d":1.8,"ang":60,"T":120,"dia":300}.
- The scene, the study and the mesh take the settings listed for them.
Two 33 kV cables at free positions, one deeper than the other:
{"name":"Two feeders","cables":[{"id":"k1","name":"33 kV 3 x 240 mm² Cu","cores":3,"sys":"ac","U":33,"con":{"mat":"cu","area":240,"shape":"compact","d":18.4},"ins":{"mat":"xlpe","t":8},"ms":{"type":"tape","mat":"cu","t":0.1},"jk":{"mat":"pe","t":3}}],"circuits":[{"id":"c1","name":"Feeder 1","cable":"k1","x":-0.3,"d":0.8,"bond":"both"},{"id":"c2","name":"Feeder 2","cable":"k1","x":0.3,"d":1.1,"bond":"both"}],"scene":{"type":"buried","rho":1.2,"tSoil":25}}

QUICK START FIGURES (what each qs sets, as a link would carry them)
A heading line holds what all the Quick Starts under it share; each Quick Start's own line holds the
rest.

flat132: 132 kV, flat. Holds: cable k1 132 kV XLPE 630 mm² Cu (hv132-630cu).
    circuit c1 "Circuit 1" on k1, form flat, s 250, x 0, d 1, bond single.
trefoil132: 132 kV, two trefoils. Holds: cable k1 132 kV XLPE 630 mm² Cu (hv132-630cu).
    circuit c1 "Circuit 1" on k1, form tre, s 250, x -0.4, d 1, bond both.
    circuit c2 "Circuit 2" on k1, form tre, s 250, x 0.4, d 1, bond both.
bank150: 150 kV duct bank. Holds: cable k1 150 kV XLPE 1000 mm² Cu (hv150-1000cu).
    circuit c1 "Circuit 1" on k1, form flat, s 350, x 0, d 1.125, bond single.
    circuit c2 "Circuit 2" on k1, form flat, s 350, x 0, d 1.475, bond single.
    part p1 "Duct bank" (bank) x 0, d 1.3, rows 2, cols 3, px 0.35, py 0.35, w 1.05, h 0.7, rho 1, cv 2, di 200, do 212, mat pvc, fill air, rest bottom.
trench33: 33 kV three-core in a trench. Holds: cable k1 33 kV XLPE 3 × 300 mm² Cu (mv33-3x300cu).
    circuit c1 "Feeder 1" on k1, form flat, s 250, x -0.2, d 0.85, bond both.
    circuit c2 "Feeder 2" on k1, form flat, s 250, x 0.2, d 0.85, bond both.
    part p1 "Backfill" (fill) x 0, d 0.85, w 0.9, h 0.45, rho 0.8, cv 2, dry false.
    scene rho 1.5, dry true.
ladder33: 33 kV on a ladder. Holds: cable k1 33 kV XLPE 630 mm² Cu (mv33-630cu).
    circuit c1 "Circuit 1" on k1, form tre, s 250, x -0.15, d -1, bond single.
    circuit c2 "Circuit 2" on k1, form tre, s 250, x 0.15, d -1, bond single.
    scene type air, tAir 35.
tunnel400: 400 kV tunnel. Holds: cable k1 400 kV XLPE 2500 mm² Cu (hv400-2500cu).
    circuit c1 "Circuit 1" on k1, form vert, s 500, x -1, d 20, bond cross.
    scene type tunnel, tun.d 20, tun.wall 0.25, tun.tin 25, tun.v 2, tun.L 1000.
export220: 220 kV export cable. Holds: cable k1 220 kV export 3 × 1000 mm² Cu (sub220-3x1000cu).
    circuit c1 "Export 1" on k1, form flat, s 250, x 0, d 1.5, bond both.
    scene type subsea.
hvdc320: ±320 kV HVDC pair. Holds: cable k1 ±320 kV HVDC 2000 mm² Cu (dc320-2000cu).
    circuit c1 "Link 1" on k1, form flat, s 2000, x 0, d 1, bond single.
    scene type subsea, tSea 15, rhoSea 0.8.
crossing: 132 kV over a steam pipe. Holds: cable k1 132 kV XLPE 630 mm² Cu (hv132-630cu).
    circuit c1 "Circuit 1" on k1, form flat, s 250, x 0, d 0.9, bond single.
    crossing x1 "Steam pipe" d 1.8, ang 60, kind pipe, T 120, ins 60.

REFERENCE: CABLE TEMPLATES
The id is what cable.<id>=<template> names.
- lv4-95cu: 0.6/1 kV XLPE 4 × 95 mm² Cu. 4 cores, 95 mm² copper, XLPE 1.1 mm
- lv4-240al: 0.6/1 kV XLPE 4 × 240 mm² Al. 4 cores, 240 mm² aluminium, XLPE 1.7 mm
- mv10-pilc: 10 kV paper 3 × 150 mm² Cu. 3 cores, 150 mm² copper, MI 2.75 mm
- mv11-240al: 11 kV XLPE 240 mm² Al. 1 core, 240 mm² aluminium, XLPE 3.4 mm
- mv20-3x240al: 20 kV XLPE 3 × 240 mm² Al. 3 cores, 240 mm² aluminium, XLPE 5.5 mm
- mv33-240al: 33 kV XLPE 240 mm² Al. 1 core, 240 mm² aluminium, XLPE 8 mm
- mv33-630cu: 33 kV XLPE 630 mm² Cu. 1 core, 630 mm² copper, XLPE 8 mm
- mv33-3x300cu: 33 kV XLPE 3 × 300 mm² Cu. 3 cores, 300 mm² copper, XLPE 8 mm
- hv66-630al: 66 kV XLPE 630 mm² Al. 1 core, 630 mm² aluminium, XLPE 10 mm
- hv132-630cu: 132 kV XLPE 630 mm² Cu. 1 core, 630 mm² copper, XLPE 15.5 mm
- hv132-1200al: 132 kV XLPE 1200 mm² Al. 1 core, 1200 mm² aluminium, XLPE 15 mm
- hv132-oil: 132 kV oil-filled 400 mm² Cu. 1 core, 400 mm² copper, OIL 9.5 mm
- hv150-1000cu: 150 kV XLPE 1000 mm² Cu. 1 core, 1000 mm² copper, XLPE 17 mm
- hv220-1600cu: 220 kV XLPE 1600 mm² Cu. 1 core, 1600 mm² copper, XLPE 22 mm
- hv400-2500cu: 400 kV XLPE 2500 mm² Cu. 1 core, 2500 mm² copper, XLPE 27 mm
- sub66-3x500al: 66 kV array 3 × 500 mm² Al. 3 cores, 500 mm² aluminium, XLPE 9 mm
- sub220-3x1000cu: 220 kV export 3 × 1000 mm² Cu. 3 cores, 1000 mm² copper, XLPE 23 mm
- dc320-2000cu: ±320 kV HVDC 2000 mm² Cu. 1 core, 2000 mm² copper, XLPE 16 mm, DC
- dc525-2500cu: ±525 kV HVDC 2500 mm² Cu. 1 core, 2500 mm² copper, XLPE 26 mm, DC

REFERENCE: CABLE SETTINGS (cable.<id>.<setting>)

[Conductor: Cable]
- cores: Cores. one of 1, 2, 3, 4
- sys: System. one of ac (AC), dc (DC)
- U: Rated voltage U. number 0.1 to 800, kV

[Conductor: Conductor]
- con.mat: Material. one of cu (Copper), al (Aluminium)
- con.area: Cross-section. number 1 to 4000, mm²
- con.shape: Shape. one of solid (Solid), stranded (Round stranded), compact (Compacted), milliken (Milliken), sector (Sector), hollow (Hollow)
- con.d: Diameter. number 0.8 to 120, mm
- con.di: Duct inside. number 0 to 60, mm
- con.r20: DC resistance at 20 °C. number 0.0001 to 50, Ω/km; auto = the usual value
- con.a: Temperature coefficient. number 0 to 0.02, 1/K; auto = the usual value
- con.ks: Skin effect factor ks. number 0 to 1; auto = the usual value
- con.kp: Proximity factor kp. number 0 to 1; auto = the usual value

[Conductor: Tape and screen]
- tape.t: Tape thickness. number 0 to 5, mm
- tape.rho: Tape resistivity. number 0.5 to 30, K·m/W; auto = the usual value
- cs.t: Screen thickness. number 0 to 6, mm
- cs.rho: Screen resistivity. number 0.5 to 30, K·m/W; auto = the usual value

[Insulation: Insulation]
- ins.mat: Material. one of xlpe (XLPE), epr (EPR), pe (PE), pvc (PVC), oil (Oil-filled paper), ppl (PPL), mi (Mass-impregnated paper)
- ins.t: Thickness. number 0.3 to 50, mm
- ins.eps: Relative permittivity. number 1 to 20; auto = the usual value
- ins.tan: Loss factor tan δ. number 0 to 0.2; auto = the usual value
- ins.rho: Thermal resistivity. number 0.5 to 30, K·m/W; auto = the usual value
- ins.cv: Heat capacity. number 0.1 to 10, MJ/m³K; auto = the usual value
- ins.sig: DC conductivity at 0 °C. number 1e-20 to 0.000001, S/m; auto = the usual value
- ins.sa: Rise with temperature. number 0 to 0.3, 1/K; auto = the usual value
- ins.sb: Rise with field. number 0 to 0.5, mm/kV; auto = the usual value

[Insulation: Insulation screen]
- is.t: Thickness. number 0 to 6, mm
- is.rho: Thermal resistivity. number 0.5 to 30, K·m/W; auto = the usual value

[Insulation: Swelling tape]
- wb.t: Thickness. number 0 to 5, mm
- wb.rho: Thermal resistivity. number 0.5 to 30, K·m/W; auto = the usual value

[Screen and sheath: Core lay-up]
- lay.sep: Metal over. one of true (Each core), false (All cores)
- lay.gap: Gap between cores. number 0 to 30, mm
- lay.belt: Belt insulation. number 0 to 10, mm
- lay.fill: Filler resistivity. number 0.5 to 30, K·m/W; auto = the usual value

[Screen and sheath: Metallic screen]
- ms.type: Type. one of none (None), wire (Wires), tape (Tape), foil (Foil)
- ms.mat: Material. one of cu (Copper), al (Aluminium), bronze (Bronze)
- ms.n: Wires. whole number 3 to 300
- ms.d: Wire diameter. number 0.2 to 6, mm
- ms.t: Thickness. number 0.02 to 3, mm
- ms.lay: Lay length. number 0 to 5000, mm

[Screen and sheath: Sheath]
- sh.type: Type. one of none (None), pb (Lead), al (Aluminium), cal (Corrugated aluminium), cu (Copper), ss (Stainless steel)
- sh.t: Thickness. number 0.05 to 12, mm
- sh.cor: Corrugation depth. number 0 to 20, mm
- sh.pitch: Corrugation pitch. number 5 to 100, mm
- sh.rho: Resistivity at 20 °C. number 1e-9 to 0.00001, Ω·m; auto = the usual value
- sh.a: Temperature coefficient. number 0 to 0.02, 1/K; auto = the usual value

[Screen and sheath: Inner jacket]
- ij.t: Thickness. number 0 to 15, mm
- ij.mat: Material. one of pe (PE), pvc (PVC), semi (Semiconducting PE)
- ij.rho: Thermal resistivity. number 0.5 to 30, K·m/W; auto = the usual value

[Armour and jacket: Bedding]
- bed.t: Thickness. number 0 to 15, mm
- bed.rho: Thermal resistivity. number 0.5 to 30, K·m/W; auto = the usual value

[Armour and jacket: Armour]
- arm.type: Type. one of none (None), steel (Steel wires), tape (Steel tape), ss (Stainless steel wires), al (Aluminium wires), cu (Copper wires)
- arm.d: Wire diameter. number 0.1 to 12, mm
- arm.flat: Flat wires. on or off
- arm.two: Two layers. on or off
- arm.n: Wires in a layer. whole number 3 to 400
- arm.w: Wire width. number 0.5 to 30, mm
- arm.lay: Lay length. number 0 to 10000, mm
- arm.mu: Relative permeability. number 1 to 5000; auto = the usual value
- arm.ang: Loss angle. number 0 to 89, °; auto = the usual value
- arm.loss: Armour loss from. one of iec (IEC 60287), fem (The field)

[Armour and jacket: Jacket]
- jk.mat: Material. one of pe (PE), pvc (PVC), cr (Polychloroprene), pp (Polypropylene yarn), semi (Semiconducting PE)
- jk.t: Thickness. number 0 to 20, mm
- jk.rho: Thermal resistivity. number 0.5 to 30, K·m/W; auto = the usual value
- jk.cv: Heat capacity. number 0.1 to 10, MJ/m³K; auto = the usual value

[Limits: Conductor]
- lim.c: Continuous. number 30 to 250, °C; auto = the usual value
- lim.e: Emergency. number 30 to 250, °C; auto = the usual value
- lim.sc: Short circuit. number 50 to 400, °C; auto = the usual value

[Limits: Optional limits]
- lim.s: Jacket surface. number 20 to 150, °C; auto = the usual value
- lim.E: Peak electric field. number 0.5 to 100, kV/mm; auto = the usual value

REFERENCE: CIRCUIT SETTINGS (circuit.<id>.<setting>)
- cable: the id of the cable it is laid with
- name: Name. text; default Circuit 1
- on: In service. on or off; default on
- form: Formation. one of flat (Flat), touch (Flat, touching), vert (Vertical), tre (Trefoil, touching), tres (Trefoil, spaced), custom (Custom); default flat
- s: Axial spacing. number 1 to 50000, mm; default 250
- x: Position x. number -500 to 500, m; default 0
- d: Depth. number -200 to 200, m; default 1
- poles: Poles. one of 1 (One), 2 (Two); default 2
- np: Cables per phase. whole number 1 to 6; default 1
- gs: Between them. number 10 to 50000, mm; default 500
- order: Phase order. one of ABC, ACB, BAC, BCA, CAB, CBA; default ABC
- load.mode: Load. one of amp (Find ampacity), cur (Current), pow (Power); default amp
- load.I: Current. number 0 to 20000, A; default 500
- load.S: Apparent power. number 0 to 50000, MVA; default 100
- share: Parallel cables share. one of equal (Equally), imp (By impedance); default equal
- bond: Sheath bonding. one of single (Single point), both (Both ends), cross (Cross-bonded); default single
- minor.0: Minor section 1. number 1 to 5000, m; default 1
- minor.1: Minor section 2. number 1 to 5000, m; default 1
- minor.2: Minor section 3. number 1 to 5000, m; default 1
- lf: Load factor, the load of a day. number 0.05 to 1; default 1
- curve: Load of each hour instead of a load factor. 24 numbers from 00:00, separated by commas, in % of the highest or in any unit (45,42,40,40,42,50,65,80,90,95,96,95,92,90,90,92,95,100,98,92,82,70,60,50). lf and curve count with study.kind=day

REFERENCE: PART SETTINGS (part.<id>.<setting>), BY TYPE

[duct: Duct]
- name: Name. text; default Duct 1
- x: Position x. number -500 to 500, m; default 0
- d: Depth. number -200 to 200, m; default 1
- di: Inside diameter. number 10 to 5000, mm; default 150
- do: Outside diameter. number 11 to 5500, mm; default 160
- mat: Material. one of pvc (PVC), pe (PE), fibre (Fibre), earth (Earthenware), steel (Steel), ss (Stainless steel), al (Aluminium); default pvc
- rho: Wall resistivity. number 0.001 to 30, K·m/W; auto = the usual value
- mu: Relative permeability. number 1 to 5000; default 200
- fill: Filled with. one of air (Air), bentonite (Bentonite), water (Water), sand (Sand); default air
- rhoFill: Filling resistivity. number 0.05 to 10, K·m/W; auto = the usual value
- rest: Cable lies. one of bottom (On the bottom), centre (In the centre), free (As placed); default bottom

[bank: Duct bank]
- name: Name. text; default Duct bank 1
- x: Position x. number -500 to 500, m; default 0
- d: Depth. number -200 to 200, m; default 1
- rows: Rows. whole number 1 to 8; default 2
- cols: Columns. whole number 1 to 8; default 3
- px: Pitch across. number 0.02 to 5, m; default 0.25
- py: Pitch down. number 0.02 to 5, m; default 0.25
- w: Width. number 0.05 to 20, m; default 0.9
- h: Height. number 0.05 to 20, m; default 0.65
- rho: Concrete resistivity. number 0.1 to 10, K·m/W; default 1
- cv: Heat capacity. number 0.1 to 10, MJ/m³K; default 2
- di: Inside diameter. number 10 to 5000, mm; default 150
- do: Outside diameter. number 11 to 5500, mm; default 160
- mat: Material. one of pvc (PVC), pe (PE), fibre (Fibre), earth (Earthenware), steel (Steel), ss (Stainless steel), al (Aluminium); default pvc
- rhoD: Wall resistivity. number 0.001 to 30, K·m/W; auto = the usual value
- mu: Relative permeability. number 1 to 5000
- fill: Filled with. one of air (Air), bentonite (Bentonite), water (Water), sand (Sand); default air
- rhoFill: Filling resistivity. number 0.05 to 10, K·m/W; auto = the usual value
- rest: Cable lies. one of bottom (On the bottom), centre (In the centre), free (As placed); default bottom

[fill: Backfill]
- name: Name. text; default Backfill 1
- x: Position x. number -500 to 500, m; default 0
- d: Depth. number -200 to 200, m; default 1
- w: Width. number 0.05 to 50, m; default 1
- h: Height. number 0.05 to 50, m; default 0.6
- rho: Thermal resistivity. number 0.1 to 20, K·m/W; default 0.8
- cv: Heat capacity. number 0.1 to 10, MJ/m³K; default 2
- dry: May dry out. on or off; default off

[trough: Trough]
- name: Name. text; default Trough 1
- x: Position x. number -500 to 500, m; default 0
- d: Depth. number -200 to 200, m; default 1
- w: Inside width. number 0.05 to 10, m; default 0.6
- h: Inside height. number 0.05 to 10, m; default 0.3
- wall: Wall. number 0.01 to 1, m; default 0.06
- cover: Cover. number 0.01 to 1, m; default 0.06
- rhoW: Wall resistivity. number 0.05 to 10, K·m/W; default 1
- fill: Filled with. one of air (Air), sand (Sand); default air
- rho: Sand resistivity. number 0.1 to 20, K·m/W; default 1.2

[heat: Heat source]
- name: Name. text; default Heat source 1
- x: Position x. number -500 to 500, m; default 0
- d: Depth. number -200 to 200, m; default 1
- dia: Diameter. number 5 to 5000, mm; default 300
- mode: Set by. one of T (Temperature), W (Heat); default T
- T: Temperature. number -50 to 600, °C; default 90
- W: Heat. number 0 to 5000, W/m; default 50
- ins: Insulation thickness. number 0 to 500, mm; default 0
- rhoIns: Insulation resistivity. number 0.1 to 100, K·m/W; default 25

[ecc: Earth conductor]
- name: Name. text; default Earth conductor 1
- x: Position x. number -500 to 500, m; default 0
- d: Depth. number -200 to 200, m; default 1
- mat: Material. one of cu (Copper), al (Aluminium); default cu
- area: Cross-section. number 1 to 4000, mm²; default 240
- bond: Bonded. one of open (One end), bonded (Both ends); default open

[plate: Shield]
- name: Name. text; default Shield 1
- x: Position x. number -500 to 500, m; default 0
- d: Depth. number -200 to 200, m; default 1
- shape: Shape. one of plate (Plate), channel (Open raceway), box (Closed raceway); default plate
- w: Width. number 0.02 to 20, m; default 1
- h: Height. number 0.02 to 10, m; default 0.1
- t: Thickness. number 0.5 to 50, mm; default 5
- ang: Tilt. number -90 to 90, °; default 0
- mat: Material. one of steel (Steel), ss (Stainless steel), al (Aluminium), cu (Copper); default steel
- mu: Relative permeability. number 1 to 10000; default 200
- rho: Resistivity at 20 °C. number 1e-9 to 0.00001, Ω·m; auto = the usual value

[probe: Probe]
- name: Name. text; default Probe 1
- x: Position x. number -500 to 500, m; default 0
- d: Depth. number -200 to 200, m; default 1

[line: Probe line]
- name: Name. text; default Probe line 1
- x: Position x. number -500 to 500, m; default 0
- d: Depth. number -200 to 200, m; default 1
- w: Length. number 0.01 to 500, m; default 4
- ang: Angle. number -90 to 90, °; default 0

REFERENCE: CROSSING SETTINGS (crossing.<id>.<setting>)
- cable: the id of the crossing cable, when kind is circuit
- name: Name. text
- on: Included. on or off; default on
- z: Along the route. number -1000 to 1000, m; default 0
- d: Depth. number 0.05 to 100, m; default 0.5
- ang: Crossing angle. number 5 to 90, °; default 90
- kind: Kind. one of circuit (Circuit), pipe (Pipe), heat (Heat); default circuit
- form: Formation. one of flat (Flat), touch (Flat, touching), tre (Trefoil, touching); default flat
- s0: Axial spacing. number 1 to 10000, mm; default 250
- I: Current. number 0 to 10000, A; default 300
- bond: Bonding. one of single (Single point), both (Both ends); default single
- T: Temperature. number -50 to 600, °C; default 90
- dia: Pipe diameter. number 5 to 5000, mm; default 300
- ins: Insulation thickness. number 0 to 500, mm; default 50
- rhoIns: Insulation resistivity. number 0.1 to 100, K·m/W; default 25
- W: Heat of each. number 0 to 5000, W/m; default 50
- n: Number side by side. whole number 1 to 20; default 1
- s: Between them. number 0 to 50, m; default 0.5

REFERENCE: SCENE SETTINGS (scene.<setting>)
- type: Installation. one of buried (Buried), air (Air), tunnel (Tunnel), subsea (Subsea); default buried
- f: Frequency. number 1 to 400, Hz; default 50
- tAir: Air temperature. number -60 to 90, °C; default 25
- tSea: Seabed temperature. number -5 to 50, °C; default 10
- rhoSea: Thermal resistivity. number 0.1 to 10, K·m/W; default 0.7
- cvSea: Heat capacity. number 0.1 to 10, MJ/m³K; default 3
- water: Water speed. number 0 to 5, m/s; default 0.1
- tSoil: Soil temperature. number -20 to 60, °C; default 20
- rho: Thermal resistivity. number 0.1 to 20, K·m/W; default 1
- cv: Heat capacity. number 0.1 to 10, MJ/m³K; default 2
- dry: Soil dries out. on or off; default off
- tCrit: Critical temperature. number 20 to 120, °C; default 50
- rhoDry: Dry resistivity. number 0.1 to 20, K·m/W; default 2.5
- surf: Surface. one of iso (At soil temperature), conv (Cooled by air); default iso
- hSurf: Heat transfer. number 1 to 200, W/m²K; default 15
- solar: Solar radiation. number 0 to 1500, W/m²; default 0
- wind: Wind speed. number 0 to 40, m/s; default 0
- absorb: Absorptivity. number 0 to 1; default 0.4
- emis: Emissivity. number 0 to 1; default 0.9
- mount: Mounting. one of free (Free, or on a ladder), wall (Against a wall); default free
- tun.shape: Shape. one of circ (Round), rect (Rectangular); default circ
- tun.w: Diameter. number 0.3 to 30, m; default 3
- tun.h: Height. number 0.3 to 30, m; default 3
- tun.x: Centre x. number -500 to 500, m; default 0
- tun.d: Centre depth. number 0.3 to 500, m; default 10
- tun.wall: Lining. number 0.01 to 3, m; default 0.2
- tun.rho: Lining resistivity. number 0.1 to 10, K·m/W; default 1
- tun.tin: Inlet air. number -40 to 60, °C; default 20
- tun.v: Air speed. number 0 to 30, m/s; default 0
- tun.L: Length. number 1 to 50000, m; default 500
- layers: soil in layers, from the top, each as <down to, m>,<resistivity, K·m/W>, separated by ; (0.6,0.9;1.5,1.4). Below the last one the soil is scene.rho

REFERENCE: STUDY SETTINGS (study.<setting>)
- kind: Study. one of amp (Ampacity), cur (Given currents), day (Daily cycle), emer (Emergency overload), sc (Short circuit); default amp
- lf0: Load before. number 0 to 1.2, of rating; default 0.8
- find: Find. one of time (How long), cur (How much); default time
- over: Overload. number 0.5 to 10, of rating; default 1.3
- hours: Duration. number 0.02 to 2000, h; default 6
- tsc: Duration. number 0.05 to 5, s; default 1
- ti: Conductor before. number 0 to 250, °C; auto = the usual value
- tf: Conductor after. number 50 to 400, °C; auto = the usual value
- ts: Sheath before. number 0 to 250, °C; auto = the usual value

REFERENCE: MESH SETTINGS (mesh.<setting>)
- q: Mesh. one of coarse (Coarse), medium (Medium), fine (Fine), custom (Custom); default medium
- N: Points round a cable. whole number 16 to 160; default 48
- g: Growth. number 0.08 to 0.6; default 0.22
- refine: Refinement passes. whole number 0 to 1; default 0
- size: Width solved. number 0.6 to 4, × usual; default 1
- tol: Tolerance. number 0.0001 to 1, °C; default 0.01
- max: Most passes. whole number 3 to 100; default 30

Generated by _ref/agent-doc.mjs from the page and its agent-notes.md.
