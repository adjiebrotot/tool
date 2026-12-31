# Substation Designer — audit harness

[Arrangement checks](arrangements.md) describes the plan and section references, layout
assumptions and limits. Run `node substation-designer/_audit/arrangements.mjs` for the site,
bus selection, shunt taps, neutral assignment and clearance regression cases.

[Component audit](component-review.md) covers the dimensional basis and the checks for all 41 types.
Run `node substation-designer/_audit/components.mjs` from the repo root to test parameters,
orthographic projections, mechanisms, connections and published dimensions without a browser.

Run `node substation-designer/_audit/parts.mjs [type ...]` (no browser, a few seconds) after a change
to any component in `builder/js/parts/`: every parameter must change something in its 3D model, or be
in `parts/says.json` with where it shows instead (a rating plate, a drawing), and each component's own
test in `parts/<type>.mjs` holds what its parameters do to figures (a rated current to its conductor, a
voltage to its number of units). `--list` prints how many primitives each parameter changes.

`node substation-designer/_audit/look.mjs <type>` draws one component close up in a studio, from any side,
near a point (`--at`, `--r`), with a switch part way open (`--pose`) or with one parameter at each of its
values side by side (`--sweep`). `--count` prints the primitives and triangles it takes at every voltage.
A 400 kV yard holds hundreds of these, so build shapes from one `ext`, `rev` or `bolts` primitive
(`builder/js/geo.js`, `parts/shapes.js`), not from stacks of boxes. In the builder, fittings under 70 mm
are drawn only within 45 m of the eye and insulators lose their sheds past it (`NEAR` in `mesh.js`).

The wind and solar farms' 3D views stand some of these components in their own yards, baked into
`farm-kit/plant/`. After changing how a component is drawn run `node farm-kit/_build/plant.mjs`
(`--check` says whether they still match).

Run `node substation-designer/_audit/ui-copy.mjs` (with the static server) after changing any words in
the builder, beside the `ui-copy` skill's checker, which reads the source. It reads every component
tooltip at three voltages and each kind of thing selected, on the IEC 61936-1 and the AS 2067 basis:
none over 150 characters, and none about the basis not chosen. `LONG=1` lists the longest.

The three PDF reports of the Export menu are checked with
`node _ref/report-check.mjs substation-designer/builder` (or `substation-designer/builder#substation-fact-sheet` for one)
after a change to `builder/report-*.js`, `builder/js/report/`, the schedule, the rolling sphere or the 3D model. What each
holds is in `_ref/report-plan.md`, part B, entry 14.

Run `node substation-designer/_audit/quickbuilder.mjs` (no browser) to check the actual line and
cable exits across all seven busbar schemes, through lines over outdoor LV yards, ring capacity,
fixed plots, saved direction settings, Arrange and trench connections. It also checks that each
preset's Quick Builder preview matches an independent layout and that refusals clear the old plan.
On land far bigger than the yard it checks the towers under each long line (`linetowers.js`): every
span within its limit, each tower joined from the gantry on, no findings, and none on the presets.
Add `--bench` for median timings over seven warm runs of generation, generation with a preview
and Arrange on a fresh diagram, for both the default design and a larger yard.

Run `node substation-designer/_audit/autosize.mjs` (no browser) after any change to where the Quick
Builder puts things: on land "Sized to fit the design" every form has a layout, whatever switchgear,
busbars and circuits are picked, so each of its forms (the ones that once had none, and a 500/132 kV
station with lines on every side on each switchgear combination) must build with no error findings.
`--part=0/4` to `3/4` run a quarter each, `--random=30` adds random forms for that many seconds
(`--random=30,7` with a seed), and prints any that fails so it can be added to the list.

[Real substations](real/README.md): seven rebuilt through the builder's own steps from public drawings and
aerial views, each with its sources and what differs. `node substation-designer/_audit/real.mjs` (no browser)
checks that every step is still taken and every piece stands where its source has it; run it after a change to the
builder's steps (`edit.js`, `standalone.js`, `conductors.js`), the layout or a component.

Run `node substation-designer/_audit/plot.mjs` (no browser) after any change to the Quick Builder, the
site layout or the roads: it fits designs into twelve real substation outlines from OpenStreetMap
(`plots.json`, © OpenStreetMap contributors, ODbL). The plots that suit their template must fit with no
findings, the yard square to the plot; every fit must have its gate where the entrance road crosses the
fence and the road open through the boundary, and the land must land back on the drawn outline through
the map reference. `--sides` marks each side of each plot in turn as the road side, and
`--all-templates` puts all nine templates into every plot (most of them too big, which must be reported
and not throw). `--tight` puts each template into five plot shapes (a trapezoid, an L, a cut corner, a
pentagon and a skewed quadrilateral, turned 15° off north) of exactly the land its rectangle needs and
15% more: each must fit with no findings and a road in, whether the ring road, one road along the
transformers or the bays in another order; a gate squeezed into a corner passes only at the smaller size,
and the 400 kV breaker-and-a-half yard is not expected in the L, whose arms are narrower than its
diameters. Each fit must take under 15 seconds. `--circuits` takes the sides the Quick Builder's lines and
cables cross on each plot (one where the outline turns 12° or more, lettered clockwise from the one facing
north) and builds a 132/66 kV substation with two lines on its longest side, two cables on the side square
to it and one line across: every one must leave at its side's bearing, with the 66 kV yard square to the
132 kV one, its first incomer in line at the near end of its busbar and the line going straight on in line
at the far end.

Use `node substation-designer/_audit/plot.mjs --irregular` for the 500/132 kV single-bus
cases. These rotated L and U plots exercise unequal overhead and cable bay lengths, two
and three transformers, and a wide recess. The tests check the actual positions of the
exits in both arms, the gate, the original land corners and the electrical clearances.
Add `--masts` to exercise mast siting near inward corners. Use `--verbose` to see any
remaining lightning shielding warnings. A successful fit still needs a shielding review.

Run `node substation-designer/_audit/drawstyle.mjs` (no browser, about two minutes) after any change to the
drawing style (`builder/js/drawstyle.js`, `drawwords.js`, or the words a sheet prints): a design with no
style keys still draws as before and bad keys are dropped, lengths, levels, scales and dates come out as
each standard and language writes them, every template draws in every look with nothing undefined, and
every text a sheet prints in Bahasa Indonesia has its Indonesian words. A text left in English is listed.
`WORDS=1` runs the last part alone, in seconds. That part also draws the brownfield design and every
busbar arrangement of `brownfield.mjs`, and checks that every rule has its title for the deviation
register (`builder/js/findwords.js`).

Run `node substation-designer/_audit/drive.mjs` (no browser, a few seconds) after any change to the walk's
vehicles (`builder/js/drive.js`, `builder/models/`), the walk grid (`walk.js`) or the car and truck symbols
(`marks.js`): each vehicle is as long as its symbol and its model, a model stays light to fetch, and on every
template it finds room on a road, drives, turns, and stops at kerbs, plinths and shut gates.

Run `node substation-designer/_audit/freedom.mjs` (no browser, about two minutes) after any change to
what a designer may set by hand: pins and what the neighbours of a change do, typed voltages and named
standards, a bay's own width and phase spacing, conductors and their routes, what each connection point
takes, how many circuits it is made for and what may be joined to what (`connect.js`), transmission towers
inside the fence and out with lines and shield wires on both sides, the busbar
arrangements, equipment on its own, switchyards at any angle and bent busbars, what is drawn on the
sheets, and every sheet's DXF. Name a part (`pins`, `standard`, `bays`, `conductors`, `points`, `slots`,
`arrangements`, `ground`, `sheets`, `cad`, `drawn`) to run it alone, in seconds.

Run `node substation-designer/_audit/arrange.mjs` (no browser) after any change to the single line
diagram's editing (`builder/js/sldedit.js`) or to Arrange (`builder/js/arrange.js`, or the generator
steps it borrows): a blank site drawn on the diagram must lay out whole with no error findings; the
same site with its lines from the west and its cables leaving north (an L) or north and south (a T)
must have its 132 kV bays facing west and its 33 kV yard turned square to them, its feeders on the
sides they leave by (one going straight on east in line at the far end of the busbar). A single feeder
on a square side stands in line at that end of the busbar and leaves the yard unturned, and lines from
east and west stand in line at both ends of the 132 kV busbar with the transformers across it. Every
template edited on the diagram (a line bay put in between its first bays, a transformer on its
busbar, an arrester in a line bay) must come out of Arrange with no error the edits did not leave,
what was added placed, and the transformers no edit touched where they stood. The site works are the
reader's pick (`builder/js/ui/works.js`): with none picked nothing but the diagram, the land and the
fence is laid out, each picked alone adds only itself, and an existing plan is offered only kiosks for
its new bays.

Run `node substation-designer/_audit/sldmove.mjs` (no browser, about two minutes; `0/4` to
`3/4` run a quarter each) after a change to how the single line diagram is drawn (`builder/js/sld.js`):
every piece of plant is moved on it (`item.sldAt`) and must keep its symbol and words together, with
conductors that stay square and join what they joined, nothing else on the diagram changed. It also
puts transformers with their resistors side by side and finds no words over others.

Run `node substation-designer/_audit/plant.mjs [template ...] [type ...]` (no browser, about a minute a
template) after a change to a piece of plant's size, to where a new bay goes, or to what the refit and Arrange
do with it: each type of plant (transformers, reactor, capacitor and filter banks, STATCOM, synchronous
condenser) is dropped on the first busbar of every switchyard with a new bay for it, then arranged. It must reach its
bay, add no error finding, stand on ground of its own, and leave no kiosk or pole inside a bay's equipment,
no cable from a switchgear hall running through plant, and nothing on the soakaway.

Run `node substation-designer/_audit/threewinding.mjs` (no browser, about half a minute) after a change
to `builder/js/windings.js`, to `parts/three-winding-transformer.js` or to what Arrange does with a lower
voltage: seven sites of three voltage levels (132/33/11, 220/66/33, 150/20/20 kV and others, each lower
level a yard or a switchboard) are drawn on the diagram and arranged, and must come out with nothing to
put right but the lightning masts a reader places. It then breaks the unit's voltages, ratings,
impedances, bund and spacing one at a time, earths its neutrals and its delta, and drops one on every
template.

Run `node substation-designer/_audit/handbuilt.mjs` (no browser, about four seconds) after the same
changes, or a change to the palette, the bays' equipment (`builder/js/edit.js`) or the Quick
Builder's sizing: every template is drawn again by hand from a blank site, one step at a time as a
designer would take it (a part dropped from the diagram's Components, a wire from a free winding, a
field in Properties, a delete), then laid out by Arrange. A step the tool offers no way to take is a
GAP. The result must have the template's circuit (voltage levels, busbars and sections, bays in
order, their equipment and what each connects to, the plant and its ratings), the layout figures and
busbar spacing the Quick Builder gave the template, the site works the template has and no error
finding. `--verbose` lists the steps that took a rename or a delete, and where equipment stands
along a bay against the template; `HB_DUMP=<folder>` writes each design drawn by hand there.

Run `node substation-designer/_audit/planbuilt.mjs` (no browser, about a minute) after a change to
what a drop on the plan does (`dropTarget` in `builder/js/app.js`), the plan's Components list
(`builder/js/ui/palette.js`) or the same files as above: every template is drawn again plan-first,
each part from the plan's own Components list and dropped as the plan drops it (a bay at its yard's
next column, a diameter's second circuit dropped on the diameter, plant dropped on the bay it ends
at, an earthing resistor on its transformer, what a bay connects to in Properties), then laid out by
Arrange. A step only the diagram offers is a GAP; the rest is held against the template as above.
Each step is followed by the refit the app runs after it (`builder/js/refit.js`).

Run `node substation-designer/_audit/midedit.mjs` (no browser, about a minute) after a change to what
an edit does (`builder/js/edit.js`, `sldedit.js`, `group.js`), to what puts right the rest of the
arrangement after it (`builder/js/refit.js`, `spacing.js`), or to a component's size. It makes one
change at a time on each ready design, the way `app.commit` makes it: every figure, busbar, bay,
component and piece of plant changed, added, copied, moved, turned or deleted. What stood right before
the change must stand right after it: bus disconnectors on the diagonal, the working clearance along a
bay, plant on its bay's column and clear of its last piece, earthing resistors by their transformers,
kiosks by their bays, incomers in line, and no new error of the design checks. A plain run tries one
change in forty; `--every 9 --part 3` tries one in nine (`--part` picks which ninth), `--all` every
one (most of an hour), `--only text` those whose label holds a text, `--list` prints each failure and
`--raw` leaves the refit out, to see what the change alone does.

Run `node substation-designer/_audit/cablerun.mjs` (no browser, a few seconds) after a change to how
cables are routed (`builder/js/cables.js`) or to the trenches the builder lays: every template's
cables must find a route in its trenches and no trench may be more than 40% full.

Run `node substation-designer/_audit/mechanisms.mjs` (no browser, about two minutes) after changing a
switch's parts (`builder/js/parts/disconnector*.js`, `earthing-switch.js`) or how moving parts move
(`movePrim` in `builder/js/geo.js`): every disconnector type and the earthing switch, at every voltage
class, is posed at 21 points from closed to open, and no moving part may pass more than 3 mm into
another part, fixed or moving another way. Integral earthing blades swing through their own stroke
with the main blades open, and every disconnector that can carry arcing horns has them on. A pin or bearing through a part carries `pin` and is a joint, not a clash.
`--kv 132,400` and `--only cb,pg` narrow it; `--verbose` names the parts that meet.

Run `node substation-designer/_audit/fans.mjs` (no browser, about ten seconds) after a change to a
transformer's tank, its cooling (`builder/js/parts/cooling.js`) or any other part with a fan (the control
building, the diesel generator). It builds each at its smallest and largest sizes and most between, and
checks that the blades stay inside their shroud and strike nothing as they turn, that fans on a bank do not
overlap, and that nothing on the tank stands in the radiators, the fans or their cables. `-v` lists the fans
each rating takes. A fan's blades are a `rotor` primitive (`builder/js/geo.js`), which the 3D views turn and
the drawings leave out.

Run `node substation-designer/_audit/lines.mjs` to check phase order, bundled spans, sag, shield
wires and cable transitions on the templates, plus independent bay ends, saved settings, SLD and DXF.

Run `node substation-designer/_audit/joints.mjs [design ...] [--all] [--list]` after a change to how
pieces meet: a component's terminal or fittings (`parts/leads.js`), the conductors and strings
(`layout.js`, `lines.js`), the roads, trenches and paving (`ground.js`). It takes a whole yard apart into
solid pieces (`solid.mjs`) and fails on a piece that touches nothing it could hang from or stand on, two
pieces more than 25 mm into each other that are not meant to be joined there, a strain string flatter
than the conductor it holds, and a conductor that peaks between its supports. Joints that are solid by
design (a cable through its duct, a column two gantries share) are listed in `MEANT`, each with its
reason. The ready designs, two of them bent, two on land big enough for towers under their lines, and a
spread of Quick Builder ones take about a minute and a half; `--all` goes through every voltage, busbar, scheme and disconnector in about fifteen.

The remaining scripts drive the real builder page in headless Chromium. Start a static server over the
repo root first (`python3 -m http.server 8765` from the repo root; set `PORT` for another port).

- `component-browser.mjs` — each property panel, terminal rows, blocked and accepted switch edits, pantograph travel, GLB and 3D DXF. Requires Three.js.
- `checks.mjs [template ...] [--verbose]` — every Quick Builder template generated, laid out,
  checked and drawn (plan, SLD, every section and elevation). Prints the errors and warnings the
  checks find and fails on any exception, empty sheet or page error. Every template is expected
  to come out with no errors, and with no warning but "Conductors outside the shielded zone":
  the templates have no lightning masts (Quick Builder's default), and their earthwires do not
  reach a tubular busbar or a transformer bay with no portal. With masts on (`lines.mjs` lays
  each template out again that way) there is no warning at all.
- `rules.mjs [--verbose]` — the connection and containment rules (`builder/js/rules.js`, `checks.js`): each rule is broken once on a Quick Builder design and its finding (rule id and level) asserted, the untouched design must not show it, and every template must have no block and no warn other than the generator's known `cut-off` cable route gaps. Also covers `eqFits`, `itemFits`, `fitsWhere` and the edit refusals. Fails on any assertion.
- `roads.mjs [--verbose]` — road bends (`builder/js/net.js`): two pieces meeting at 30° to 150° turns, several widths and corner radii, and every template's bends. Each bend must be one arc about one centre, the corner radius inside and that plus the width outside, tangent to both straights, with the paved surface, both kerb lines and the centre line on their own radius all the way round (constant width). Fails on any assertion.
- `render.mjs [template ...] [--views plan,sec,side,sld,3d] [--out dir] [--tl] [--qb '{...}']` — a
  template's sheets as they print (SVG and PNG at 2 px per paper mm) and a 3D screenshot, for looking
  at by eye. `--tl` draws the lines and towers outside the fence; `--qb` lays Quick Builder options
  over the template's (`'{"lvConn":"bush"}'`, `'{"hvConn":"cable"}'`).
- `part.mjs <type> [--kv 132] [--P '{"variant":"double"}'] [--out dir] [--no3d]` — one component
  on its own as a maker's outline drawing (plan, front and side elevation at 1:50) drawn from the
  same primitives as the tool, plus two 3D close-ups from the app (`SDB.view3d.look`).
- `incremental.mjs` — a run of edits on each ready design, laid out, checked and drawn from what is
  kept of the last layout (`builder/js/keep.js`, `project.js`, `sheet.js`) and again from nothing: the
  two must be the same, to the character of the SVG. Every primitive a layout hands out is frozen, so
  a line that writes to one fails here. No browser, about 15 seconds a design; name some to split it.
- `live.mjs` — the page through edits, undo and every sheet, in a browser: the drawing put right
  piece by piece (`builder/js/ui/patch.js`) is the one the design draws, the worker's findings
  (`asideworker.js`) are the ones the checks find on the page, and a part held over the plan is
  allowed or refused as its drop is. A part dropped or a piece let go is on the drawing in the next
  frame and made behind it in steps (`app.soon` in `builder/js/app.js`): the design and the drawing
  must be those of the same change made at one go, also where a key, an undo or another view cuts in.
  Requires Playwright and the static server; about 40 seconds a design, so name one to split it.
- `switch.mjs` — a hurried reader: random runs of parts dropped, views asked for, undo, redo and
  presses, one in the middle of another, held to the same steps made one at a time. A view's button
  is lit at once, no view comes without the part let go before it, a change turned down leaves
  nothing behind, and a page closed straight after a drop has saved it. `--seeds`, `--from` pick the
  runs, `--3d` takes the 3D view in. Requires Playwright and the static server; about 30 seconds a
  design.
- `underlay.mjs` — a picture to trace, in a browser: the diagram and the section answer a press while
  it is measured or moved, its marks stay on it through a scale, a turn, a move, an undo and a redo,
  and the tool ends with another view, another tool, another design or the picture gone. On a phone
  two fingers move the sheet and mark nothing. Requires Playwright and the static server; ten seconds.
- `links.mjs [menu] [chat] [keys]` — a design in an address: the Export menu's Share link and AI link
  open the same design on the same view, and Undo gives back the one they were opened over; the links a
  chatbot writes lay the substation out or say why not; and designs written as a link's keys
  (`builder/js/agent.js`) and laid out again from them are the same. Requires Playwright and the static
  server; about 45 seconds.
- `viewport.mjs` — checks template loading with and without the generated designs, thumbnail reuse,
  one-frame wheel zoom, cursor anchoring and fit at display densities 1 and 2, one set of handles on
  what is selected after each zoom, and plant dragged on the diagram (let go where the pointer is,
  undone, kept over a visit, put back from Properties). Requires Playwright
  on the Node module path. Set `CHROMIUM_PATH` to use a system Chromium. Pass `--3d` to also exercise
  WebGL zoom, geometry reuse during an edit and undo, and PNG capture. Requires Three.js for that mode.

Output goes to `_audit/out/` (ignored by git) unless `--out` names another folder.

After changing Quick Builder generation, refresh the ready-to-open designs with
`node substation-designer/_build/template-designs.mjs`. Pass `--check` to verify that the designs
still match the generator. The open date is supplied by the builder.
