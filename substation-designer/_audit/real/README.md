# Real substations, rebuilt

Seven real substations rebuilt in the Substation Designer from public drawings and aerial views: six built or
under construction, and Walterstown, which was before the planning commission in December 2026. Each `<name>.mjs` takes the builder's own steps one after another (`hand.mjs`), and
`designs/<name>.json` is the design it makes: open it with the builder's Open button.

`node substation-designer/_audit/real.mjs [name ...]` (no browser, about 30 seconds) takes every step again and fails when
one is refused, when a piece stands more than 50 mm from where it was read off its source (`places.json`),
when a figure of the drawing is not a number, or when the error findings change. After reading a source
again, `--places` writes `places.json` and the designs afresh.

No drawing or aerial is kept here. They belong to their owners: follow the links.

## Vine, 69/12 kV

San Diego Gas & Electric, San Diego, California. [Proponent's Environmental Assessment, part I](https://ia.cpuc.ca.gov/environment/info/aspen/vine/files/PEA%20Part%20I.pdf):
the initial arrangement on page 69 of the file, the ultimate one on page 71, a section and an elevation on page 75.

- Measured or dimensioned: the wall, 30 ft bays and the 25 ft section between them, the rack 30 ft square with its
  busbars at 30 ft, its line conductors at 25 ft and the disconnectors on trusses, the transformers and their walls, the
  switchgear, the enclosures and the roads.
- Read: the order of the breaker and the disconnector in the rack. Assumed: 10 ft to the property line at the bottom of the sheet.
- Differences: the sheet's 43 ft 1 in dimension does not fit its own scale, so the scale was followed; the enclosures are
  small buildings; the road's corners have one radius; a line's dead end has columns of its own beside the busbar's,
  where the rack has one. It was built with a fourth transformer, which the drawing leaves for later.
- Findings: a fire wall in a bay's area, and those columns' foundations.

## Bicker Fen, 400 kV

National Grid, Lincolnshire, England: a double busbar with two couplers and a section in each busbar.
[A bay in plan and section](https://nsip-documents.planninginspectorate.gov.uk/published-documents/EN010123-000564-Pre-ExA.ChangeApp.ESFIG4.26.V1%20-%20ES%20Figure%204.26%20400kV%20Bicker%20Fen%20NG%20Substation%20Layout%20and%20Section%20Details%20-%20Rev%202.pdf)
(page 2), and the aerial at 52.9309, -0.2212.

- Dimensioned on the drawing: every piece along a bay, 5 m between phases, busbars at 12.225 m. Measured on the aerial: the
  bays, about 19.3 m apart, the busbars 22.5 m apart, the couplers, the transformers, the gantries and the relay rooms.
- Assumed: the insulation level, 1300/950 kV, whose 3.6 m between phases the 5 m spacing fits.
- Differences: the feeder at the west end, which leaves at an angle, is left out; the busbars run about 18 m further at the
  east end; the second coupler's first leg ends short; the turned line gantries stand as groups of their own; the busbar's
  posts stand at the bays' edges.
- Findings: the line disconnectors' open blades, as drawn; relay rooms at the edge of three bays; the couplers' loops and
  a turned gantry's leads, which run closer together than the real ones; steel beside the narrow coupler bay.

## Twinstead, 400/132 kV

National Grid, Essex, England, the grid supply point at Butler's Wood. [The approved plans](https://nsip-documents.planninginspectorate.gov.uk/published-documents/EN020002-001131-8.5.6%20Extant%20Grid%20Supply%20Point%20Substation%20Consent%20Approved%20Plans.pdf):
sections on page 11 of the file, the layout on page 13, the floor plan on page 15.

- Measured on the floor plan: both 400 kV compounds, the transformers and their coolers, the 132 kV busbar, the fence, the
  gates and the roads. Assumed: the 400 kV insulation level, as at Bicker Fen.
- Differences: the site falls 1 in 60 and the tool's is level; the trenches to the east are not all drawn; the bunds are
  rectangles rather than stepped.
- Findings: open blades as drawn, a road under the 132 kV busbar as drawn, and a line gantry near the fence.

## Neerabup Terminal, 330 kV

Western Power, Pinjar, Western Australia: a breaker and a half, from the aerial alone (-31.679, 115.8235).

- Measured: the busbars 105.8 m apart, the diameters 21.87 m wide, 5 m between phases, every piece along a diameter, the
  gantries, the masts, the control building and the fence.
- Assumed: every height, the insulation level and the kind of disconnector. Which piece is a current or a voltage transformer is read from its shape.
- Differences: the plant west of the west busbar could not be named and is left out.
- Findings: open blades of the assumed kind, and gantries that share one foundation.

## Black Walnut, 230 kV

Dominion Energy, Virginia: three breakers in a ring for a solar farm. [PJM facilities study AD2-202](https://www.pjm.com/pjmfiles/pub/planning/project-queues/facilities/ad2202_fac.pdf), page 12.

- Measured on the general arrangement: the 240 by 300 ft fence and everything in it. Assumed: heights.
- Differences: the drawing turns the ring's corners at one height, each phase inside the next, where the tool passes its
  busbar over the sides, so the busbars stand higher here and run a little past the corners; the outer phases of the lines
  land on the H-frame's poles themselves; the station service transformers are three-phase where two are drawn.
- Findings: those conductors at the poles, and a road that passes under the busbar and by the fence, as drawn.

## Walterstown, 110/38/20 kV

ESB Networks, County Meath, Ireland: gas-insulated switchgear, two transformers and two arc suppression coils.
Planning case 324031: drawings [0121](https://www.pleanala.ie/publicaccess/Case%20Documentation/324031/Applicant%20Documents/Planning%20Drawings/229101684-MMD-00-XX-DR-C-0121-PL1%20Site%20Layout%20-%20Sheet%201.pdf)
(the site), [0140](https://www.pleanala.ie/publicaccess/Case%20Documentation/324031/Applicant%20Documents/Planning%20Drawings/229101684-MMD-00-XX-DR-C-0140-PL1%20110%20kV%20GIS%20Substation%20Building%20-%20Floor%20Plans.pdf)
(the 110 kV building), 0142 (its section) and 0145 (the 38 kV building).

- Measured: the 74 m square compound, the 50.5 by 14 m hall with its switchgear 4.11 m up, the 38 kV building with its 16 panels,
  and the two 20 kV switchboards face to face.
- Assumed: which feeder serves which transformer, the ratings, and that the short bays at the ends are couplers.
- Differences: the ground floor's rooms and the coils' disconnectors are not drawn; the stair stands outside; units west
  and north of the hall that the drawings do not name are left out; the cables take the tool's routes.
- Findings: none.

## Triton, 115/12 kV

Southern California Edison, Riverside County, California: a main and transfer busbar with the transfer busbar past the bays.
[Proponent's Environmental Assessment](https://ia.cpuc.ca.gov/Environment/info/ene/triton/A_08-11-XXX-Triton_PEA.pdf), pages 55 and 75 of the file, and the aerial
at 33.5421, -117.1148, which shows it as built.

- Measured on the aerial: the wall, the 9.17 m bays, both busbars, every disconnector and breaker, the transformers, the
  capacitor banks, the control building and the roads. From the document: the racks' heights and what each position holds.
- Assumed: the heights of the stacked busbars and of the poles, the order of the circuits in the 12 kV rack, and the 115 kV bank's 46 Mvar.
- Differences: the 115 kV bank's reactors stand on its line side; the end that wraps round the 12 kV rack is not drawn; the two
  lines go straight out rather than to the pole outside the wall.
- Findings: 10 ft between phases in 30 ft bays leaves 0.99 m to the girder's columns, and the tap to the busbar's voltage transformers passes the phase below.

## What rebuilding them added to the builder

| Step that was missing | Needed by |
| --- | --- |
| Trace a drawing or an aerial view under the plan, to scale | all seven |
| Two bays back to back on one busbar | Vine |
| A length for a bus section | Vine |
| Disconnectors and post insulators overhead on a beam, sharing the columns beside them | Vine |
| A section in either busbar of a double busbar | Bicker Fen |
| A bay with its phases the other way round | Bicker Fen |
| Busbar disconnectors joined straight along each phase where phases are close | Bicker Fen |
| Transformer coolers at one end | Vine, Twinstead |
| A cooler bank on its own feet beside the tank | Twinstead, Bicker Fen |
| Two spans that end on one gantry | Neerabup |
| A circuit in line from the corner of a ring | Black Walnut |
| Two busbars in a switchgear hall, with couplers and sections | Walterstown |
| Bay spacing, bay depth and low busbars in the hall | Walterstown |
| A hall over a cable room, with a hoist hatch and escape stairs | Walterstown |
| Two switchboards face to face in one room | Walterstown |
| Arc suppression coils | Walterstown |
| A transfer busbar past the bays | Triton |
| A strung busbar with its phases stacked on poles | Triton |
| A gantry on one column | Triton |
| Equipment tapped off a strung span | Triton |
| One steel frame over a medium voltage yard | Triton |

## Looked at and left out

| Substation | Why |
| --- | --- |
| [Lakeview 115/12 kV](https://ia.cpuc.ca.gov/environment/info/esa/lakeview/PEA/LV_PEA_Vol_1.pdf), California | A block layout, of Triton's design |
| [New Downs 115/12 kV](https://ia.cpuc.ca.gov/environment/info/aspen/downs_sub/FinalMNDIS/MND-IS/Figures/FigB.1-2_NewDowns115-12kVSub_Looped._sm.pdf), California | Triton's design |
| Presidential and Cal City, California | Less detail, of the same kind |
| [Jacumba 500/230/69 kV](https://ia.cpuc.ca.gov/Environment/info/aspen/sunrise/rdeir/figs/fig_2-5_jacumba_substation_general_arrangement.pdf), California | A breaker and a half, as Neerabup |
| Killingly 345/115 kV, Connecticut | A breaker and a half, as Neerabup |
| [AE2-033 230 kV](https://www.pjm.com/pjmfiles/pub/planning/project-queues/facilities/ae2033_fac.pdf), PJM | A ring, as Black Walnut |
| Oak Grove 230 kV, West Hempfield 230/69 kV, Lowes Creek 132/11 kV | No layout drawing in the public file |
| Cressey-Gallo 115 kV, California | Route maps only |
| Dadeville Road 115/12.47 kV, SP Energy CT2978, Pequonnock 115 kV | The document is no longer on its site |
