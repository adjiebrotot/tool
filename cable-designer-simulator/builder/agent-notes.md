# Cable Designer & Simulator: notes for the AI section

Hand-written. `node _ref/agent-doc.mjs` merges these notes with what it reads from the page and
writes the skill reference (`ai/skill/references/`), the hidden pointer in `builder/index.html` and
the lines in `llms.txt`. Edit here, never the generated text, then run the generator. Text above the
first heading (this) is not published.

The builder has no form fields: the design is one saved document. A link starts from a ready layout
(`qs`), changes one setting with each key (`cable.`, `circuit.`, `part.`, `crossing.`, `scene.`, `study.`,
`mesh.`), or replaces the design whole (`json`). All of it is read in `js/agent.js` and goes through
`model.clean`, as a file does. The settings under REFERENCE are read from `js/schema.js` and the
templates from `js/templates.js`, so they never go stale. A link solves the design as it opens (the
shared code presses Simulate); `run=0` leaves that to the reader.

## Decides

How much current a power cable can carry where it is laid, and how hot it runs at a given current. The tool holds the cable layer by layer (conductor, insulation, screen, sheath, armour, jacket) and the cross-section of the route: circuits in flat, trefoil or free formation, ducts, duct banks, backfill, troughs, earth conductors, steam pipes and other heat sources, in soil, in air, in a tunnel or in the seabed, with crossings of other circuits and pipes. It solves the magnetic, thermal and electric fields with finite elements and sets the ampacity beside IEC 60287. It also does a daily load cycle, an emergency overload and the short-circuit rating.

## Most important

## Fields

## Hide

## Quick Starts

A Quick Start opens a ready layout. The ids of its cables, circuits, parts and crossings are listed with it under QUICK START FIGURES, and the keys name them: cable.k1.con.area, circuit.c1.d, part.p1.rho, crossing.x1.T. Pick the one laid the way the user describes (in soil, in ducts, in air, in a tunnel, in the seabed), then change the cable and the figures they gave.

Without qs the builder opens on an empty drawing. To lay out something no Quick Start is near, write the cables first, then the circuits that use them, then the rest: cable.k1=hv132-630cu, circuit.c1=k1,trefoil,0,1.2.

The link also starts the simulation, which takes a few seconds. Send run=0 only when the user wants to look at the layout first; Simulate then waits for them. Never give an ampacity or a temperature yourself: the tool works it out.

## Example

Request: using tool.adjiebrotots.com/cable-designer-simulator, what current can one 132 kV circuit of 800 mm² copper XLPE cables carry in trefoil, 1.2 m deep, with the sheaths bonded at both ends, in soil of 1.2 K·m/W at 25 °C?

Link:
- qs=flat132
- cable.k1.con.area=800
- why.cable.k1.con.area=The conductor the user gave; its diameter follows
- circuit.c1.form=tre
- why.circuit.c1.form=Trefoil, the cables touching
- circuit.c1.d=1.2
- why.circuit.c1.d=The depth the user gave, to the centre of the circuit
- circuit.c1.bond=both
- why.circuit.c1.bond=Sheaths bonded at both ends, so current circulates in them
- scene.rho=1.2
- why.scene.rho=The user's soil resistivity, in K·m/W
- scene.tSoil=25
- why.scene.tSoil=The user's soil temperature at that depth
- note=132 kV, 800 mm² Cu, trefoil at 1.2 m, both ends bonded

Assumptions:
1. Cable: the 132 kV XLPE template with its conductor changed to 800 mm² copper (cable.k1.con.area). The insulation, the sheath and the jacket stay as the template has them, so check them against the datasheet.
2. Laying: one circuit in touching trefoil, its centre 1.2 m deep (circuit.c1.form, circuit.c1.d).
3. Bonding: both ends, as given (circuit.c1.bond).
4. Soil: 1.2 K·m/W at 25 °C, the same throughout and not drying out (scene.rho, scene.tSoil).
5. Limit: 90 °C continuous, usual for XLPE, at 50 Hz.

## AI page example (id)

Request: Saya mau menggelar satu sirkit kabel tanah 150 kV XLPE tembaga 1.000 mm² dengan formasi trefoil di kedalaman 1,5 m. Selubung logamnya ditanahkan di kedua ujung, suhu tanahnya 30 °C, dan tahanan jenis termalnya 1,2 K·m/W. Berapa KHA-nya?

Link:
- qs=flat132
- cable.k1=hv150-1000cu
- circuit.c1.form=tre
- why.circuit.c1.form=Formasi trefoil, ketiga kabel saling menempel
- circuit.c1.d=1.5
- why.circuit.c1.d=Kedalaman sampai titik tengah sirkit
- circuit.c1.bond=both
- why.circuit.c1.bond=Ditanahkan di kedua ujung, sehingga arus sirkulasi mengalir di selubung logam
- scene.rho=1.2
- why.scene.rho=Tahanan jenis termal tanah yang kamu sebutkan
- scene.tSoil=30
- why.scene.tSoil=Suhu tanah yang kamu sebutkan
- note=150 kV, Cu 1.000 mm², trefoil 1,5 m, selubung ditanahkan di kedua ujung

Assumptions:
1. Kabel: memakai template XLPE 150 kV 1.000 mm² tembaga (cable.k1). Tebal isolasi, selubung logam, dan selubung luarnya mengikuti kabel yang lazim, jadi cocokkan dengan datasheet kabelmu.
2. Penggelaran: satu sirkit trefoil yang rapat, dengan titik tengah di kedalaman 1,5 m (circuit.c1.form, circuit.c1.d).
3. Pentanahan: selubung logam ditanahkan di kedua ujung (circuit.c1.bond).
4. Tanah: 1,2 K·m/W pada 30 °C, seragam, dan tidak mengering (scene.rho, scene.tSoil).
5. Batas suhu konduktor: 90 °C untuk operasi kontinu, dengan frekuensi 50 Hz.

## Compact lists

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

## Json

`json=<design>` replaces the whole design, in the form Save writes. Use it only when the keys cannot say it: cables at free positions, a backfill of any outline, or a daily load curve hour by hour. A qs before it is replaced. Write it compactly and leave out every setting that is at its default.

{"name":"<name>","cables":[<cable>,...],"circuits":[<circuit>,...],"parts":[<part>,...],"crossings":[<crossing>,...],"scene":{...},"study":{...}}

- A cable is {"id":"k1","name":"<name>","cores":1,"sys":"ac","U":132,"con":{"mat":"cu","area":630,"shape":"compact","d":30.3},"ins":{"mat":"xlpe","t":16},"sh":{"type":"cal","t":2},"jk":{"mat":"pe","t":4}}. A setting with a dot in the reference is one level down: con.area is {"con":{"area":630}}. Thicknesses and diameters are in mm.
- A circuit is {"id":"c1","name":"Circuit 1","cable":"k1","form":"flat","s":250,"x":0,"d":1,"bond":"single"}. Free positions are "form":"custom" with "pos":[[x,depth],[x,depth],[x,depth]], in metres, phase by phase.
- A part is {"id":"p1","type":"bank","x":0,"d":1.3,...} with the settings of its type. A backfill of any outline takes "pts":[[x,depth],...].
- A crossing is {"id":"x1","kind":"pipe","d":1.8,"ang":60,"T":120,"dia":300}.
- The scene, the study and the mesh take the settings listed for them.
Two 33 kV cables at free positions, one deeper than the other:
{"name":"Two feeders","cables":[{"id":"k1","name":"33 kV 3 x 240 mm² Cu","cores":3,"sys":"ac","U":33,"con":{"mat":"cu","area":240,"shape":"compact","d":18.4},"ins":{"mat":"xlpe","t":8},"ms":{"type":"tape","mat":"cu","t":0.1},"jk":{"mat":"pe","t":3}}],"circuits":[{"id":"c1","name":"Feeder 1","cable":"k1","x":-0.3,"d":0.8,"bond":"both"},{"id":"c2","name":"Feeder 2","cable":"k1","x":0.3,"d":1.1,"bond":"both"}],"scene":{"type":"buried","rho":1.2,"tSoil":25}}
