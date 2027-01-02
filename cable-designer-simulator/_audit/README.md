# Audit of the Cable Designer & Simulator

The engine (`../builder/js/engine/`) is plain JavaScript, so Node runs the same files the page runs.

```bash
node cable-designer-simulator/_audit/run.mjs            # everything, about two minutes
node cable-designer-simulator/_audit/run.mjs exact iec  # the sections you need
```

| Section | Held against | Band |
| --- | --- | --- |
| `exact` | Closed forms: ring and buried-line resistance, Bessel skin effect, field of three wires, coax field for AC and for DC with heated insulation | 0.1 to 1% |
| `iec` | The page's IEC 60287 calculator against `iec-replay.mjs`, written from the clauses on their own; then the engine against the standard where both apply; blocks of backfill past 3 to 1 against the engine and against the finite elements of de Leon and Anders (2008), and level with the ground | 0.01%; 0.5 to 4%; 1%, 0.6% and 0.2% |
| `tb880` | Published results of CIGRE TB 880 (`tb880.json`, with the sources) | 3%; 6% in an unfilled trough, where the standard and the field differ |
| `studies` | Seventy published runs by CYMCAP, Cableizer and others (`studies.mjs`: the layouts, the printed figures, what each study leaves out, and why a gap is there), figure by figure | 0.8% on current by the formulas and 1.2% by finite elements; wider where `WHY` gives the reason |
| `ref` | Sixteen scenes solved by Gmsh and scikit-fem (`ref.json`) | 0.25% on current |
| `cross` | Crossings against a three-dimensional solution (Fourier transform along the route) and IEC 60287-3-3 | 6%; 0.5% |
| `time` | Step response against the exponential integral, daily factor against IEC 60853-1 | 3%; 6% |
| `sea` | A cable buried, half in the seabed and in the water, against `strip.mjs` (the same soil mapped onto a strip and solved by finite differences); each of the five subsea formulas against it too | 2.5% on the engine; 2 to 15% on the formulas, which are approximations |
| `seamesh` | 60 random scenes of cables, ducts and pipes half in the seabed: all mesh, soil below the seabed and water above it | none may fail |
| `mesh1` to `mesh4` | 500 random scenes: all mesh, no lost region | none may fail |
| `support` | What holds cables up in open air: rungs, brackets and cross-arms against `members.mjs`, which solves them as sources on their own surface; the current round the rails against their resistance and inductance; the field metres away against the three currents; the results from before there were supports; 60 random layouts, each on a support of its own | 1 to 3%; the old results to 1e-9 |
| `edge` | Layouts with no rating: a current no cable survives, a cable over its limit when cold, a cable that cannot be made | said in words, never as a figure |
| `balance` | Heat out equals heat made; deeper carries less; a shifted layout is the same layout | 0.1% |

`ref.json` is made by `ref.py`, which shares no code with the page. To make it again:

```bash
pip install gmsh scikit-fem scipy
node -e "import('./cases.mjs').then(m=>fs.writeFileSync('cases.json',JSON.stringify(m.FEM)))"
python ref.py cases.json out flat1 flat2 tre1 tre2 mixed soil dry plate steam three export ducts pipe milliken hvdc film
```

`optimised/run.mjs` holds the engine of the Optimised cable (`../builder/js/engine/optimise.js` and its helpers) to makers' lists, full solves and worked examples: thirteen sections, about eight minutes. `optimised/README.md` has each of them, and the rows that are known to miss.

`ui.mjs` drives the builder in a browser, as a reader does. It takes section names too:

| Section | Checks |
| --- | --- |
| `vars` | Every variable, changed once, asks for a new run; put back, it does not. The settings of an Optimised cable too, and what only names something asks for nothing |
| `run` `big` | The message before a run, Simulate, Cancel, and the speed of 3 and 12 cables. Run them alone: they time the machine |
| `net` | The mesh over a field against the browser's own stroke of the same sides, and the time it adds to a frame of 30,000 triangles. Run it alone too |
| `tabs` | The Simulation tab, by one name: its settings until the layout is solved, the results after, and the way between them |
| `edit` `draw` | The cable editor, its 3D view turned and zoomed, the flat drawing that stands in without it, and the drawings measured against the numbers typed. The 3D view needs three.js, as `cross` and `files` do: from its CDN, or `THREE=<folder of three@0.170.0>` |
| `cross` | The crossing in 3D standing on its graph: one line for each metre through both, every part of the block in the column of its own metre and the same dots on the cables and on their lines, rolled, zoomed and moved; how far it rolls; each cable hottest where the pipe is drawn across it; its grips; the flat drawing without WebGL |
| `group` `lay` `keys` | Dragging, snap, grouping, overlaps, undo and shortcuts |
| `nothing` | The same layouts in the builder, and the keyboard in the cable editor after a reset |
| `widths` | The top row at 14 widths, 390 to 1920 px |
| `ghost` | A cable and every component, drawn where it would land while it is carried, and laid there |
| `files` `links` | Save and open bring back the same design and ampacity; the pictures of a chart and of the Crossing view; the about page's links to the ready layouts; the Share link and the AI link, opened again and undone |
| `keysof` | 300 designs, each written as an AI link's keys and laid out again from them |
| `sea` | A circuit laid buried, partly buried and in the water, the table of formulas beside each answer, a design from before opening unchanged |
| `hold` | The supports of open air: picked, drawn down to the ground, solved and compared, and a design from before them |
| `phone` | 390 px wide |
| `optimised` | The Optimised cable, by the numbers of `optimised/browser-checks.md`: laid, estimated, proved and kept, a list uploaded and pasted, nothing that passes, links, files and the report, the keyboard, both themes, and two phones. `PART=lay,list` runs those groups of it alone |
| `starts1` to `starts3` | Every Quick start, solved |

`../guides/_sensitivity.mjs` works out the guide's bar chart.
