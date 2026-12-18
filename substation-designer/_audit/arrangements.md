# Quick Builder arrangement checks

Run `node substation-designer/_audit/arrangements.mjs` from the repository root.
The cases exercise generation, save/load normalisation, the geometry shared by the
drawings and 3D scene, and injected faults. Use the component, line, plot, rule
and sheet audits alongside this test.

## Drawing basis

The supplied **33 kV switchyard layout**, figures 1(a) and 1(b), gives a plan
and section A–A through the transformer and feeder rows. Read from the bus
toward the transformer, the section has isolation, breaker, PT, CT, arrester
and transformer. Toward the outgoing gantry the CT precedes the PT. The
builder keeps line isolation, earthing switches and surge protection at the
line end. A dead-tank breaker with bushing CTs does not need another CT row.

The 33 kV starting module uses 1.5 m phase centres, 6.45 m bay centres,
an 8 m line beam and 2 or 2.5 m nominal row pitches. Item lengths, working
space, grounding clearances, bunds and access can increase these dimensions.
The 36.95 m section in the reference is specific to its equipment and site.
For a two-voltage yard the incomers face their transformers. Two 6.45 m
feeders can align with one 12.9 m primary bay.

The supplied eight-bay plan places line bays in pairs at both ends and
transformers beside a central bus coupler. This sets the default double-bus
order. The generator keeps the transformer delivery side separate from
line exits. The supplied 132/33 kV and 230/69 kV plans show the importance of
aligning transformer axes with the next voltage yard and keeping the lower
voltage circuits in their own rows. The indoor GIS drawing is useful for
tracing the switching sequence. Its compact module spacings do not apply
to outdoor AIS.

On a concave plot the builder tries other bay orders even when the first
layout extends far into a cutout. A single bus can run along the base of
a U with outgoing bays at both ends and the main cable trench beside the
bus. The search can insert spare bus spans and shift an indoor switchroom
toward the control building. It keeps the requested electrical scheme and
checks each candidate against the original land boundary. A continuous
bus still needs a clear path, so equal areas need not fit the same yard.

As a second cross-check, see the [220 kV AIS design drawing exports](https://github.com/wzgig/220kv-renewable-energy-substation-design/tree/ead60eac92f4a7797e378509932edde240456d95/drawings/exports).
The sheets `switchyard_plan_a1.png`, `switchyard_section_a1.png` and
`switchyard_line_bay_detail_a1.png` show the centre bus, sectionalising bay,
opposing circuits, bus and line levels, and order of the breaker, CT, line
disconnector, voltage transformer, arrester and gantry. This is an educational
example. Use the project's class and clearance settings for design values.

When a transformer bay or incomer fails a wire clearance check, Quick Builder
retries once before changing the roads or bay order. It allows room along
the tank for the phase spacing and bundled leads. With two open winding
rows, it uses the terminal heights to calculate how much wider the tank
needs to be. The builder refits the whole site and checks the resulting
conductors, including sag. These concept dimensions can exceed the usual
transport width. Confirm the supplier's outline and delivery route.

## What the builder rejects

- Quick Builder checks each candidate after the same normalisation used when
  loading a design. It returns `null` and an explanation in `lastFit.message`
  when no tested arrangement passes. The search is bounded. Failure does not
  establish that every possible engineering solution is infeasible.
- The fence check includes rotated equipment, supporting structures and
  internal conductor routes. Outgoing line stubs and external line spans
  may leave the site. The gate road may reach the land boundary.
- Separate bay and bus foundations have a 200 mm layout allowance. This is a
  modelling allowance. Phase and earth clearances use the yard settings.
  The wire checks measure the drawn segments and their radii, including
  sag, bundles and vertical support columns. The checks also cover
  neighbouring yards and the selected road, building and trench conflicts.
- A feeder selects one of the two buses. Transfer bypasses start open.
  Only a winding with a brought-out neutral has a neutral lead. An assigned
  resistor that goes missing produces a finding and leaves that lead open.
  The SLD and physical model use the same resistor association.

## Limits

This is a static concept model. Check supplier terminal positions and permitted
loads, tube deflection, wind and ice swing, switch travel envelopes, all
grounded steel and maintenance access against project drawings. Confirm the
vector group, protection, fault levels, earthing method, conductor ratings,
grid sizing and touch and step voltages independently. An underground
connection line represents a route, without a detailed duct or cable schedule.
