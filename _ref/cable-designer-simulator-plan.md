# Plan: Cable Designer & Simulator

Status: approved and built, December 2026. A simplified CYMCAP in the browser: draw a cable, lay cables
out in the ground, in air or under the sea, and solve the magnetic, thermal and electric fields by the
Finite Element Method (FEM). Where the build departs from the plan below, "As built" is right.

## As built

- **Engine.** Nothing from Gmsh or scikit-fem ships. `builder/js/engine/` holds the mesher (rings on every
  layer, graded soil, constrained Delaunay in `vendor/cdt.js`), six-node triangles, and a sparse LDLᵀ solver
  ordered by approximate minimum degree (`vendor/amd.js`, a port of CSparse, LGPL 2.1 or later, kept in a
  file of its own; licences in `vendor/LICENSES.txt`). It runs in a Web Worker.
- **Accuracy.** The largest difference in current from Gmsh and scikit-fem is 0.11% over 16 scenes (`ref`), and
  seventy published runs by CYMCAP, Cableizer and others are compared figure by figure (`studies`). The IEC 60287
  column is within 0.8% on 26 of the 41 published ratings, and `WHY` in `_audit/studies.mjs` says what
  makes each wider gap. The field parts from them where the standard simplifies: three-core armoured cables (-6 to
  -7%), an unfilled trough (+6%), thick touching sheaths (+7%).
- **TB 880 cases left out.** Case 3 is three 230 kV cables in an oil-filled steel pipe: the tool has no oil
  filling and no convection in a liquid.
- **Corrugated sheath.** One layer to the reader, three rings to the solver (`rings` in `build.js`): the space under
  the waves at 6 K·m/W, the metal at its mean diameter, and the next layer in the waves outside. Its path is a sine.
- **Hollow conductor.** The mesh has the hole, so ks loses the part of IEC 60287-1-1 table 2 that stands for it.
- **What the IEC column takes from CIGRE TB 880:** eddy loss with both ends bonded, F of it for every conductor
  (`left`); 1 + 1.5 (ys + yp) inside steel armour, one core or three; cores with their own jackets as three
  resistances side by side before the G curve. The factor 1.5 on the sheath loss of such cores is for steel armour.
- **Backfill past 3 to 1.** IEC's equivalent radius ends there (`blockG`). The 2023 edition has a table for it (Table 2),
  which could not be read. El-Kady and Horrocks (1985), and CYMCAP after them, hold the sides of the block at one
  temperature: right for a wide block, 5 to 10% too high for a tall one (de Leon and Anders, IEEE Trans. Power Delivery
  23(2), 2008). Carrying the formula on does well for a tall block with its cables close together, and is 5 to 12% low
  for cables spread along a block, or up to 24% high where the fill is worse than the soil. `blockC` therefore solves
  the block with its two resistivities and no assumption about its sides. It is within 2% of the finite elements on
  every shape tried, and grows with the height and width of the block as de Leon and Anders' own finite elements do, to
  0.3%. CYMCAP's ratings of such blocks (FKH 01, 04, 06, EirGrid's 2.5 m bank) are 1 to 2% above it. The formula and the
  solve do not quite meet at 3 to 1: the IEC column steps there by about 2% at most in a common fill, and by 6% in one of
  2.5 times the soil's resistivity, where the formula itself is that far off.
- **Resting on TB 880 alone.** The 1.5 for one core inside steel armour: IEC 60287-1-1 gives it to pipes, and the
  field finds it for three cores but not for one (case 6). The plain mean of the screen's and the sheath's diameter
  in their reactance (case 1).
- **An unfilled trough** counts no heat through its cover, taking it for sunlit. Under soil the formula has no rule: the
  cover stays out there too, and the results say that the soil over the trough is not counted.
- **Referee scenes.** 16, not the 40 of F4: one for each kind of layout.
- **Crossings** are held against a three-dimensional solution by Fourier transform along the route, not a
  3D Gmsh model (F5). Both need one uniform soil, and the transform has no mesh error of its own.
- **Subsea.** A cable, duct, pipe or earth conductor may be buried, partly buried or in the water (`cutCircle` in
  `mesh.js` puts nodes where the seabed meets it). The seabed is held at sea temperature; the film round what stands
  in the water is the larger of forced and natural convection. Five formulas stand beside the answer (`seabed.js`):
  IEC 60287, Carslaw & Jaeger, Morud & Simonsen, Ovuworie and OTC 23033. The last two were taken from Cableizer's
  documentation, not from the papers, and checked against `_audit/strip.mjs` (`sea`, `seamesh`). Water depth was not
  built: no figure depends on it.
- **Cable editor.** One 3D view under every tab (`cable3d.js`, three.js): cut flat at one end, which is the
  cross section, and each layer stripped back at the other. 19 templates, not every one listed in C5.
- **No rating to give.** A given current that would take a conductor past 600 °C stops the run and says so. A
  cable over its limit before any current flows gets 0 A, and the rest of the layout keeps its rating (`edge`).
- **Touching trefoil in soil** takes T3 × 1.6 in the IEC 60287 column, and T1 × 1.07 (to 35 kV) or 1.16 under a
  screen of wires over no more than half the girth, as TB 880 does.
- **Pictures.** Every view exports as PNG and SVG, the Crossing view included, and each chart in the results as PNG.
  The charts have no Share or embed button.
- **Simulate** is in the Simulation tab, on the card over a field that has to be solved, and on S. The toolbar
  ends with Export, as the Substation Designer's does.
- **The settings and the results share one tab, always named Simulation** (`syncTabs` in `js/app.js`): the settings
  until the layout is solved, the results after, the settings again when the layout changes. Simulation settings,
  at the top of the results, opens the study.
- **Carrying from the left.** A card with the picture and the name follows the pointer, and the thing itself is
  drawn, to scale, where it would land.
- **Quick starts** and templates are modules (`js/templates.js`, `js/model.js`), not JSON files.
- **Language.** English only, the about page and the guide included.
- **Ready layouts by link.** `builder/#start=<key>`, from the about page's pictures, opens one over the kept
  design, and Undo brings that back. It is the only link the builder reads.
- **Cable Study Report.** Export, Reports: a PDF of the run on screen (`_ref/report-plan.md`, 15). The facts and the
  pictures are worked out in `builder/js/report/`, the words in `builder/report.js`.
- **Not built:** Indonesian pages, AI support (AI page, skill, AI links), Share links, and a card on the home page.
  They wait until asked for. The first two were built, then dropped on 27 December 2026: commit
  `83b1e75` has them. Share links went the same day: the design format may still change while the tool is in
  development, and a link would have to keep opening.

Contents: A. decisions · B. engine · C. UI · D. modifiable variables · E. physics · F. test plan ·
G. files and build order · H. limits and risks.

---

## A. Decisions to confirm

1. **Engine.** The page solves with its own JavaScript FEM. Gmsh and scikit-fem run offline in `_audit/`
   as the independent referee. Section B says why, with measurements.
2. **Address.** `cable-designer-simulator/` is the about page and `cable-designer-simulator/builder/` is
   the full-screen app, the same split as the Substation Designer.
3. **Crossings** are solved as a 2D section coupled to a heat balance along the cable (the IEC 60287-3-3
   approach), not as a 3D mesh in the browser. A 3D Gmsh and scikit-fem model checks it offline.
4. **Home page.** No card on `index.html` until asked, as the new-tool rules say.

---

## B. Engine

### B1. Can Gmsh and scikit-fem run on the page?

The site is static, so there is no server to run Python on. Both were tried in headless Chromium.

| Option | Download | Start | One solve | Verdict |
| --- | --- | --- | --- | --- |
| Gmsh as WebAssembly (`@loumalouomega/gmsh-wasm` 0.4.0) | 11.6 MB gzipped | fails | | It needs a cross-origin isolated page. GitHub Pages cannot send those headers, and Google says its ad tags do not support such pages. |
| scikit-fem in Pyodide (NumPy, SciPy) | about 25 MB | 4.3 s, after the download | 1.6 s per magnetic solve, 35,600 nodes | Works, but still has no mesher, and the first visit is slow. |
| **Own JavaScript FEM, in a worker** | small | none | 1.3 to 2.8 s for a whole ampacity, 12,000 to 16,000 nodes | **Recommended.** Also works offline. |

This is how the site already does it: Dynamic Line Rating and Load Flow solve in JavaScript and are audited
against Python references kept in `_audit/`.

### B2. Accuracy already measured

A prototype solved coupled magnetic losses and heat, at 90 °C on the conductor, 1 m deep, 1.0 K·m/W,
20 °C soil. "Referee" is Gmsh 5.0 with scikit-fem 13.0 on a fine mesh.

| Case | IEC 60287 | Referee | Referee vs IEC | JavaScript, own mesh |
| --- | --- | --- | --- | --- |
| Flat, 250 mm apart, single-point bonded | 1,078.1 A | 1,080.2 A | +0.20% | 1,082.2 A |
| Flat, 250 mm apart, bonded both ends | 935.1 A | 935.3 A | +0.02% | 936.6 A |
| Trefoil touching, single-point bonded | 966.2 A | 955.4 A | -1.12% | 957.0 A |
| Trefoil touching, bonded both ends | 949.7 A | 934.6 A | -1.59% | 936.2 A |
| CIGRE TB 880 case 0-1 (132 kV, 630 mm² Cu) | 886.17 A published | 885.2 A | -0.11% | not run yet |

- On the same mesh, JavaScript and scikit-fem agree to 0.1 A in the three cases compared.
- The browser mesher took 35 to 70 ms and landed within 0.2% of the referee.
- The touching trefoil gap is expected. IEC leaves out sheath eddy loss when both ends are bonded, and its
  trefoil formula likely suits a well conducting sheath better than the thin lead one used here.
- The TB 880 layer sizes were rebuilt from areas quoted on a public page, so confirm them in the brochure.

### B3. How it solves

1. **Mesh.** Rings of nodes follow every cable layer, a graded quadtree fills the soil, and a constrained
   Delaunay step joins them (`delaunator` and `constrainautor`, both ISC). Triangle is left out: its
   licence restricts commercial use.
2. **Elements.** Six-node (quadratic) triangles, with a sparse direct solver.
3. **Loop.** Magnetic field → losses → temperature → resistances → repeat. In ampacity mode the current is
   corrected on each pass, so it settled in 3 to 4 passes in the prototype.
4. **Where.** In a Web Worker with a progress line and Cancel, so the canvas never freezes.

---

## C. UI plan

The shell follows `substation-designer/builder`: a full-screen canvas, floating docks that fold and drag,
one toolbar on top. Three mockups came with this plan (thermal view, before a run, cable editor).

### C1. Toolbar

Undo, redo · **view switch** · zoom out, zoom in, fit · Quick start · save, open, clear · **⬇ Export** ·
Other Tools · theme.

### C2. Views (keys 1 to 6)

| View | Shows | View bar |
| --- | --- | --- |
| Layout | The scene to scale, with dimensions. Needs no run. | Snap step, grid, dimensions |
| Thermal | Temperature, isotherms, heat flow, the dry zone's edge | Isotherm step, flow arrows, mesh, time slider (transient) |
| Magnetic | Flux density in µT, flux lines, and a profile along a line above ground | Profile height, limit line, scale (log or linear), phase animation |
| Electric | Field in kV/mm inside the selected cable, voltage contours | Cable, voltage or field, phase animation |
| Losses | Current density and W/m in conductors, sheaths, armour, pipes and plates | Density or loss |
| Crossing | The crossing in 3D above, conductor temperature along the same metres of the route below | Rolled round the route, moved along it and zoomed, both at once |

**Before a run, or after any input changes**, every view but Layout hides its field and says
"Press Simulate to see the magnetic field" (or temperature, and so on) with the button in the message.
The drawing stays visible and editable. After a change it says "The layout changed. Press Simulate to
update". Renaming, zooming, switching view and recolouring never make a result out of date.

### C3. Left dock

- **Cables.** Search, + New cable, My cables, then templates by voltage. Drag one on for a single cable, or
  use its formation buttons (flat, trefoil, vertical) to drop a whole circuit.
- **Components.** Duct · duct bank · trench and backfill · trough · casing · heat source · water or steam
  pipe · earth continuity conductor · shield plate or raceway · tunnel · crossing · probe point · probe line.

### C4. Right dock

- **Properties.** The selected object: a cable, a circuit, a component or a crossing.
- **Scene.** Buried, Air, Tunnel or Subsea, and its environment.
- **Simulation**, until the layout is solved. Simulate, study, load, mesh, solver, and findings that block a run (an overlap, a cable above ground).
- **The results**, in the same tab once it is. The tab is still named Simulation. Ampacity, hottest conductor, power; a table by cable; FEM beside IEC 60287 with the
  difference; what limits the rating. Where the standard has no formula for the layout, it says so.

### C5. Cable editor

Opens from + New cable or by double-clicking a cable. Templates on the left, fields on the right in five
tabs (Conductor, Insulation, Sheath and screen, Armour and jacket, Ratings). The **cross section stays at the
bottom on every tab**, to scale, redrawn on each keystroke, with the edited layer highlighted and every
diameter labelled. Below it: overall diameter, capacitance, peak field. Edits apply as they are made, with undo.

**Templates**, typical constructions rather than any maker's catalogue: 0.6/1 kV 4-core; 11 kV and 33 kV
single-core; 20 kV and 33 kV three-core armoured; 66, 132, 150, 220 and 400 kV single-core XLPE; 10 kV
paper lead; 33, 66 and 220 kV three-core subsea; 320 kV and 525 kV HVDC.

### C6. Laying cables out

- Coordinates in metres, x across and depth down from ground level or seabed. Drag, arrow keys, or type x and
  depth. Snap to a step, to touching, and to a duct's centre.
- **Circuits.** Select cables and group them (Ctrl+G), or drop a formation. Dragging moves the whole circuit.
  Double-click to enter it and move one cable, after which its formation reads Custom. Ungroup at any time.
- **Formations.** Flat, touching flat, vertical, trefoil touching, trefoil spaced, two circuits side by side,
  duct bank rows by columns. Each is a starting point to edit.
- **Quick starts.** 132 kV flat and trefoil, 2 × 3 duct bank, 33 kV three-core in a trench, cables on a
  ladder, tunnel, 220 kV export cable, HVDC pair, 132 kV over a steam pipe crossing.

### C7. Crossings

Drop Crossing on the canvas. In the section it appears as a band at its depth, because it is seen from the
side. In the Crossing view it lies in a block of ground in 3D that stands on the chart: one scale of metres, whose
lines run through both. The block only rolls round the route, because a turn to the side would move what is near or far
off its own metre (`crossing-scene.js`, `crossing3d.js`): drag its angle, set its depth, and choose what crosses (a
circuit, a steam pipe or a heat source). The chart shows conductor temperature along the route and the
derating at the crossing. Several crossings add up.

### C8. Phone and save

On a phone the docks become bottom sheets, and the default mesh is coarser. The design is kept in the mini
cache and a file. Results are recomputed, not stored.

---

## D. Modifiable variables

Defaults are proposals. T, M and E mark the physics a variable feeds: thermal, magnetic, electric.

### D1. Cable: conductor

| Variable | Unit | Default | Range or options | Feeds |
| --- | --- | --- | --- | --- |
| Name | | from template | text | |
| Cores | | 1 | 1, 2, 3, 4 | T M E |
| System | | AC | AC, DC | T M E |
| Rated voltage U | kV | 132 | 0.4 to 550 | E T |
| Material | | Copper | Copper, Aluminium, Custom | T M |
| Cross-section | mm² | 630 | 1.5 to 3,500 | T M |
| Shape | | Round stranded | Solid, Round stranded, Compacted, Milliken, Sector, Hollow | T M E |
| Diameter | mm | 30.3 | 1 to 90 | T M E |
| Inner duct diameter (Hollow) | mm | 0 | 0 to 40 | T M |
| DC resistance at 20 °C | Ω/km | from IEC 60228 | typed or from resistivity | M T |
| Temperature coefficient | 1/K | 0.00393 | 0 to 0.01 | M T |
| Skin and proximity factors ks, kp | | by shape | 0 to 1 | M |

### D2. Cable: insulation and screens

| Variable | Unit | Default | Range or options | Feeds |
| --- | --- | --- | --- | --- |
| Conductor screen thickness | mm | 1.5 | 0 to 5 | T E |
| Insulation material | | XLPE | XLPE, EPR, PE, PVC, Oil paper, PPL, Mass impregnated, Custom | T E |
| Insulation thickness | mm | 15.5 | 0.5 to 40 | T E |
| Relative permittivity | | 2.5 | 1 to 10 | E T |
| Loss factor tan δ | | 0.001 | 0 to 0.1 | T |
| Insulation thermal resistivity | K·m/W | 3.5 | 1 to 10 | T |
| Insulation screen thickness | mm | 1.3 | 0 to 5 | T E |
| Screen thermal resistivity | K·m/W | 2.5 | 1 to 10 | T |
| DC conductivity, its temperature and field coefficients (DC) | S/m, 1/K, mm/kV | by material | typed | E |

### D3. Cable: metallic screen, sheath, armour, jacket

| Variable | Unit | Default | Range or options | Feeds |
| --- | --- | --- | --- | --- |
| Screen type | | None | None, Copper wires, Copper tape, Foil laminate | T M |
| Screen wires, wire diameter, lay length | , mm, mm | 60, 1.0, 600 | typed | M |
| Sheath type | | Aluminium | None, Lead, Aluminium, Corrugated aluminium, Copper | T M |
| Sheath thickness | mm | 0.8 | 0.1 to 10 | T M |
| Corrugation depth and pitch | mm | 5, 25 | typed | T M |
| Sheath resistivity and temperature coefficient | Ω·m, 1/K | by material | typed | M |
| Core lay-up: gap, filler resistivity, belt thickness (multicore) | mm, K·m/W, mm | 0, 6.0, 0 | typed | T M E |
| Common or separate sheaths (multicore) | | Separate | Common, Separate | T M |
| Bedding thickness and thermal resistivity | mm, K·m/W | 2, 6.0 | typed | T |
| Armour type | | None | None, Steel wire, Double steel wire, Steel tape, Aluminium wire, Copper wire | T M |
| Armour wires, wire diameter, lay length | , mm, mm | by size | typed | T M |
| Armour permeability and loss angle | , ° | 400, 45 | 1 to 2,000, 0 to 90 | M |
| Jacket material | | PE | PE, PVC, Polypropylene yarn, Custom | T |
| Jacket thickness | mm | 3.5 | 0 to 15 | T |
| Jacket thermal resistivity | K·m/W | 3.5 | 1 to 10 | T |
| Volumetric heat capacity of each layer (transient) | MJ/m³K | by material | typed | T |

### D4. Cable: ratings

| Variable | Unit | Default | Range |
| --- | --- | --- | --- |
| Continuous conductor limit | °C | 90 | 50 to 250 |
| Emergency conductor limit | °C | 105 | 50 to 250 |
| Jacket surface limit (optional) | °C | off | 30 to 90 |
| Peak electric field limit (optional) | kV/mm | off | 1 to 60 |

### D5. Circuit

| Variable | Unit | Default | Range or options | Feeds |
| --- | --- | --- | --- | --- |
| Cable design | | from library | any | T M E |
| Cables per phase | | 1 | 1 to 4 | T M |
| Formation | | Flat | Flat, Touching flat, Vertical, Trefoil, Spaced trefoil, Custom | T M |
| Axial spacing | mm | 250 | overall diameter to 5,000 | T M |
| Position x and depth; each cable's own when Custom | m | 0, 1.0 | in the scene | T M |
| Phase order, and each cable's phase | | ABC | any | M |
| Load | | Find ampacity | Find ampacity, Current (A), Power (MVA) | T M |
| Load factor or 24 h curve | | 1.0 | 0 to 1, or 24 values | T |
| Sheath bonding | | Single-point | Single-point, Both ends, Cross-bonded | M T |
| Minor section lengths (cross-bonded) | m | equal | typed | M T |
| In service | | On | On, Off | T M |

### D6. Scene

| Scene | Variables (default) |
| --- | --- |
| All | Frequency (50 Hz; 60 or typed) · air temperature (25 °C) · width and depth solved (automatic) |
| Buried | Soil temperature (20 °C) · thermal resistivity (1.0 K·m/W) · heat capacity (2.0 MJ/m³K) · soil layers, each with depth and resistivity · dry-out off or two-zone, with critical temperature (50 °C) and dry resistivity (2.5 K·m/W) · ground surface isothermal or convective, with its coefficient |
| Air | Solar radiation (0 W/m²) · wind speed (0 m/s) · absorptivity (0.4) · emissivity (0.9) · mounting: free, ladder, wall, cleats · distance from the wall |
| Tunnel | Shape, width, height · wall thickness and resistivity · inlet air temperature · air speed · length · depth and soil as Buried |
| Subsea | Laid on or buried under the seabed · burial depth (1.0 m) · seabed temperature (10 °C) · seabed resistivity (0.7 K·m/W) · water speed · water depth (for the drawing) |

### D7. Components

| Component | Variables |
| --- | --- |
| Duct | Inner and outer diameter · material (PVC, PE, Fibre, Steel) · thermal resistivity · filling (Air, Bentonite, Water) · cable resting on the bottom or centred · permeability and conductivity when steel |
| Duct bank | Rows, columns, pitch · width, height, depth · concrete resistivity · the duct it uses · which cable is in which duct |
| Trench and backfill | Rectangle or polygon · resistivity, heat capacity · may dry out or not |
| Trough, casing | Size, wall, cover · filled or unfilled · vented or not |
| Heat source, pipe | Diameter · heat (W/m) or fixed temperature · insulation thickness and resistivity |
| Earth continuity conductor | Material, size, position · bonded or open |
| Shield plate or raceway | Material · shape and size · thickness · permeability, conductivity |
| Probe point, probe line | Position · quantity plotted |
| Crossing | What crosses · angle (90°, 15 to 90) · depth · load or heat · spacing between parallel sources · position along the route |

### D8. Study, mesh and solver

| Group | Variables (default) |
| --- | --- |
| Study | Ampacity (default) · Given current · Daily cycle · Emergency overload · Short circuit |
| Ampacity | Which circuits share the search, and which stay at a set current |
| Time studies | Starting load · overload current or duration (either one is solved for the other) · time step (automatic) · days to repeat |
| Short circuit | Duration (1 s) · starting and final temperature (90 °C, 250 °C), conductor and sheath |
| Mesh | Coarse, Medium (default), Fine, Custom · points round a cable (48) · growth (0.22) · refinement passes (0) |
| Solver | Temperature tolerance (0.01 °C) · most passes (30) · physics to solve (thermal, magnetic, electric) |

---

## E. Physics

- **Magnetic.** Time-harmonic vector potential with eddy currents. Each conductor carries its set current;
  each sheath, plate and pipe carries what its bonding allows. This gives AC resistance, skin and proximity
  effect, sheath, armour and pipe loss, and flux density. ks below 1 weakens the eddy term, so Milliken
  conductors are not modelled as solid copper.
- **Thermal.** Conduction with the losses above and dielectric loss. The air inside a duct is an equivalent
  conductivity from the IEC 60287-2-1 duct constants. In air and tunnels, convection and radiation act on the
  jacket. Dry-out switches the soil's resistivity where it passes the critical temperature.
- **Electric.** Electrostatic field from phase voltages. For DC, the conductivity depends on temperature and
  field, so the thermal result feeds it and shows field inversion.
- **Time.** Implicit steps on the same mesh.
- **Crossing.** A heat balance along the conductor, with the crossing source and its image in the ground
  surface, on thermal resistances taken from the 2D solution.

Standards used beside the FEM: IEC 60287-1-1:2023 and 60287-2-1:2023 (rating), 60287-3-3:2007 (crossings),
60853 (cyclic and emergency), 60949 (short circuit), 60228 (conductors).

---

## F. Test plan

Pass bands are set before building. A band is widened only with its reason written beside it.

### F1. Against exact answers (`_audit/run.mjs exact`)

| Check | Exact answer | Pass |
| --- | --- | --- |
| Heat through concentric layers | Logarithmic formula | 0.1% |
| One buried cable | Kennelly image formula | 0.3% |
| Skin effect, solid and tubular conductor | Bessel functions | 0.3% |
| Flux density of 1, 3 and 6 line currents | Biot-Savart | 1% |
| Field and capacitance of a coaxial cable | Closed form | 0.1% capacitance, 0.5% peak field |
| Step response of a buried line source | Exponential integral | 1% |
| Heat out equals losses in; currents sum as set | Conservation | 0.1% |
| Error against mesh size | Falls at the expected order | slope checked |

### F2. Against IEC 60287 (`_audit/run.mjs iec`)

An independent script, sharing no code with the page, replays the standard over a grid: 11 to 400 kV, 95 to
2,500 mm², copper and aluminium, flat and trefoil, 0.5 to 3 m deep, 0.7 to 2.5 K·m/W, each bonding.

| Quantity | Pass |
| --- | --- |
| Ampacity, spaced cables | 1% |
| Ampacity, touching trefoil | 3%, gap explained (B2) |
| Ampacity, in ducts and in air | 3% |
| AC resistance | 1%, solid and stranded |
| Sheath loss, bonded both ends | 3% of the standard, plus its missing eddy part |

### F3. Against published cases

CIGRE TB 880 is the industry's set for checking such tools. Case 0-1 is in hand (886.17 A). The rest need the
brochure: 132 kV in ducts and in air, 33 kV land, 400 kV land and subsea, 220 kV three-core subsea, 110 kV
pipe type, 10 kV paper, 320 kV DC. Pass: 1% where the brochure uses plain IEC formulas, 3% elsewhere.

### F4. Against Gmsh and scikit-fem (`_audit/ref.py` → `ref.json`)

About 40 cases, most of them ones IEC has no formula for: unequal loads, mixed cable sizes, layered soil,
offset backfill, duct banks with empty ducts, dry-out, steel pipe, shield plates, a steam pipe alongside,
three-core armoured cables, DC field inversion, a daily cycle. Pass: ampacity 0.5%, temperature 0.5 °C, losses
1%, flux density 1%. The JSON is committed, so the audit runs without Python.

### F5. Crossings

IEC 60287-3-3 for single and multiple crossings at 15° to 90° (pass 1% on the derating factor), then a 3D
Gmsh and scikit-fem model of four crossings (pass 1 °C at the crossing).

### F6. Mesher

500 seeded random scenes, touching cables, a cable 1 mm from a duct wall, very thin sheaths, cables near the
surface. Pass: no inverted or missing triangle, every layer's area within 0.1%, smallest soil angle reported,
under 500 ms each.

### F7. The app, in headless Chromium (`_audit/ui.mjs`)

- Before a run, every field view shows its message. Simulate clears it. **Each variable in section D is changed
  once**, and must bring the message back; renaming, zooming and switching view must not.
- Each variable changes at least one result, or is listed with the reason it does not.
- The cross section follows each cable field: its drawn diameters are measured against the numbers typed.
- Drag, snap, group, ungroup, enter a circuit, formations, undo and redo. Overlaps block a run and name both parts.
- Crossing angle and depth change the route chart.
- Cancel stops a run. A failed solve leaves a message, never a blank view or an old result.
- Save and open bring back the same design and the same ampacity.
- Phone width, day and night, keyboard only.
- **Speed.** Three cables under 3 s, twelve under 10 s on a desktop, and the canvas stays responsive.

### F8. Site checks, this tool only

`share-check`, `scenario-check`, `button-check`, `dropdown-check`, `layout-check`, `theme-check`,
`tip-check`, `abbr-check`, `guide-check`, `hreflang --check`, and the `ui-copy` and `check-copy.py` checkers.
Then the `tool-auditor` agent audits it without having seen it built.

---

## G. Files and build order

```
cable-designer-simulator/
  index.html  style.css  abbr.js  faq.json  img/  guides/
  builder/
    index.html  style.css
    js/  app  model  schema  templates  stage  palette  inspector  cable-editor  section  field
         crossing-view  crossing-scene  crossing3d  charts  results  assumes  project  dom
    js/engine/  build  mesh  fem  sparse  magnetic  electric  thermal  rating  studies  crossing  cable
                materials  iec60287  run  worker  vendor/
  _audit/  run.mjs  ui.mjs  iec-replay.mjs  ref.py  ref.json  tb880.json  README.md
```

| Step | Builds | Done when |
| --- | --- | --- |
| 1. Engine | Mesh, magnetic, thermal, electric, IEC 60287, worker, referee | F1, F2, F4 and F6 pass for buried cables |
| 2. Builder | Canvas, docks, cable editor, templates, circuits, ducts, backfill, heat sources; buried and subsea; five views | F7 passes for them, and you have tried it |
| 3. The rest | Air, tunnel, trough, crossings, dry-out, daily cycle, emergency, short circuit, DC | F3 and F5 pass, F4 in full |
| 4. Site | About page, guide, FAQ, social card, sitemap | F8 passes and the audit is clean |

Download Report (the PDF study) comes after step 4, if you want it.

---

## H. Limits and risks

- **Three-core steel armour** is the least certain result. The wires are twisted, which a 2D section cannot
  show. The tool will show the FEM and IEC values together, and say which it used.
- **Air and tunnels** use correlations for the air, not a flow simulation.
- **Crossings** assume one uniform soil around the crossing, as IEC 60287-3-3 does.
- **Large scenes.** Twelve cables or more need the solver tuned (better ordering, magnetic solve kept to a
  smaller region). The 10 s target is not yet proven.
- **Templates** are typical constructions. A real rating needs the maker's data sheet, and the tool says so.
- **Not in this version:** a 3D mesh in the browser, moisture migration beyond two zones, cable forces and
  pulling, joints and terminations, imperial units.
