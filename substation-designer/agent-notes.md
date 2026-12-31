# Substation Designer: notes for the AI section

Hand-written. `node _ref/agent-doc.mjs` merges these notes with what it reads from the page and
writes the skill reference (`ai/skill/references/`), the AI section in `builder/index.html` and the line in
`llms.txt`. Edit here, never the generated text, then run the generator. Text above the first heading (this) is not published. The
headings are the same as in `rentvsownhouse/agent-notes.md`.

The builder has no form fields that stay put: the design is one saved object. A link carries the Quick Builder's
options by the names `builder/js/generator.js` reads them under (`QB_DEFAULTS`), and `builder/js/agent.js` has the
generator lay the substation out from them when the link opens. The list of keys, their ranges and their defaults is
read from the page (`sdbReference` in `_ref/agent-lib.mjs`), so it never goes stale.

## Decides

How an electrical substation from 33 to 550 kV is laid out, outdoors or in a building: the bays along the busbars, the breakers, disconnectors, instrument transformers and arresters in each, the transformers, the LV yard or switchroom, the control building, roads, trenches and fence, and how much land it all needs. The tool places every piece by the clearances of IEC 61936-1 (or checks them against AS 2067), checks lightning shielding, conductor heights and the earth grid, and draws the result as a single line diagram, a plan, sections and a 3D model, with PDF, DXF and GLB files and a schedule to download.

## Most important

- kv
- lv
- circuits
- scheme
- txs
- mva

## Fields

## Hide

## Quick Starts

Nine worked layouts that pass every check. What each asks the builder for is listed under QUICK START FIGURES.

Use one when the user wants an example or a substation close to it. For the user's own substation leave qs out and send kv, lv, circuits, scheme, txs and mva.

## Example

Request: Using tool.adjiebrotots.com/substation-designer, lay out a 150/20 kV substation near Semarang with a double busbar, two overhead lines from the north, two 60 MVA transformers and six 20 kV cable feeders going south. We draw to PLN's practice.

Link:
- title=Semarang 150/20 kV substation
- kv=150
- lv=20
- scheme=dbb
- circuits=hv:ohl:n:2,lv:cable:s:6
- why.circuits=Two lines from the north and six feeders to the south, as you said
- txs=2
- mva=60
- spares=1
- why.spares=Room for one more bay; send 0 if none is planned
- lvMode=indoor
- why.lvMode=20 kV switchgear stands in a building
- draw=pln
- why.draw=SNI sheets in Bahasa Indonesia with R, S, T phases
- note=150/20 kV near Semarang, double busbar

Assumptions:
1. Land: sized to fit the design, since you gave no plot. Send its width and depth, or its corners, to have the yard fitted into it.
2. Future bays: one, with its space kept along the busbars.
3. Switchgear: live tank breakers and centre break disconnectors outdoors, with the 20 kV panels in a building.
4. Clearances: IEC 61936-1.
5. Soil: 100 Ω·m for the earth grid, the page's default, until you have a survey.

## Compact lists

- `title=<the substation's name>`
- `kv=<kV>`
- `lv=<kV>`
- `scheme=<sbb, sbbs, dbb, mtb, bh, dbrk or ring>`
- `txs=<number>`
- `mva=<MVA>`
- `spares=<number>`
- `circuits=<hv or lv>:<ohl or cable>:<side n, e, s or w>:<how many>,...`
- `lines=<number>`
- `cables=<number>`
- `lvFeeders=<number>`
- `feederConn=<cable or open>`
- `lineFrom=<auto, n, e, s or w>`
- `lineOut=<same, opposite, left, right or both>`
- `hvMode=<outdoor or indoor>`
- `busType=<strung or tubular>`
- `dsType=<cb, db, vb, pg or kn>`
- `cbType=<cb or cbdt>`
- `hvConn=<bush or cable>`
- `lvMode=<outdoor, indoor or none>`
- `lvConn=<auto, cable or bush>`
- `lvGear=<auto, mc or gis>`
- `building=<true or false>`
- `masts=<true or false>`
- `roads=<true or false>`
- `trenches=<true or false>`
- `siteMode=<auto or fixed>`
- `W=<m>`
- `D=<m>`
- `turn=<auto, 0, 90, 180 or 270>`
- `plot=<latitude>,<longitude>;<latitude>,<longitude>;<latitude>,<longitude>;...`
- `plot.access=<the number of the side the road is on>`
- `plot.name=<the place in words>`
- `basis=<iec or au>`
- `nb=<always, ask or never>`
- `draw=<abt, au, uk, us, pln or half>`
- `view=<sld, plan, section or 3d>`

What each choice means, with the ranges and the defaults, is under REFERENCE: KEYS, and so are the keys that start with site., meta. and draw.

`circuits` is every line and cable and the side of the land it crosses, with north up: hv:ohl:n:2 is two overhead lines from the north at the HV voltage, lv:cable:s:6 six cables to the south at the LV voltage. It takes 40 at most. The bays are put in order and the yard is turned to meet them. When the user gives no sides, send lines, cables and lvFeeders instead, which only count them, and the builder picks the sides. lineFrom, lineOut and feederConn go with those three.

The land is sized to fit unless the user has a plot. W and D are the width (east to west) and depth of a rectangular one in metres. `plot` is an outline of any shape, its corners in order round it, each latitude,longitude in decimal degrees. Use only corners the user gave or a published outline has. `plot.access` counts its sides from 1, the one from the first corner to the second. `turn` sets which way the yard faces in a plot.

What goes with what:

- hvMode=indoor is a GIS building, from 33 to 150 kV, with scheme sbb or sbbs, and every circuit enters it by cable.
- lvMode=outdoor needs an lv of 33 kV or more. Below that the LV side is in a building.
- scheme=ring takes six circuits at most, transformers counted, and three transformers at most.
- scheme=mtb, dsType=pg and dsType=kn are for 66 kV and up.
- txs=0 is a switching station, and lv, mva and the LV keys are then left out.

If the builder cannot lay a design out, the page opens with the reason and without the substation (or with the Quick Start alone). The usual cures are a larger plot, fewer spares, or another scheme or disconnector.

The site., meta. and draw. keys go on after the layout: the soil's resistivity and the rolling sphere's radius for the checks, the title block, and how the sheets look. A 0 in site.mesh, site.If or draw.scale leaves that figure to the tool. `basis=au` checks the clearances against AS 2067. The layout is still made to IEC 61936-1, so the Checks panel may then ask for more height or distance. `draw` sets a whole drawing style, and a draw. key one thing of it.

## Json

`json=<design>` replaces the design, in the form Save writes, when it has yards, and then the Quick Builder is not run. Without yards, its site, meta and draw are laid over what the other keys built. Send it only for a design the user already has as a saved file: everything else has a key. Never write the equipment of a yard by hand: the builder places it from the options, and a hand-written one will not pass its checks.
