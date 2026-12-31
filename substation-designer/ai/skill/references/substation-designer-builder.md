Substation Designer: use this tool with an AI assistant
https://tool.adjiebrotots.com/substation-designer/builder/

This is the full reference for one page of the skill brotools-substation-designer: read SKILL.md first.

For people: Install this tool's skill in your AI assistant (Claude, ChatGPT, Grok and others) and
ask your question. It replies with a link that opens this tool on your scenario and lists what it
assumed, and the tool works out the answer. The rest of this file is written for the assistant.

WHAT THIS TOOL DECIDES
How an electrical substation from 33 to 550 kV is laid out, outdoors or in a building: the bays
along the busbars, the breakers, disconnectors, instrument transformers and arresters in each, the
transformers, the LV yard or switchroom, the control building, roads, trenches and fence, and how
much land it all needs. The tool places every piece by the clearances of IEC 61936-1 (or checks them
against AS 2067), checks lightning shielding, conductor heights and the earth grid, and draws the
result as a single line diagram, a plan, sections and a 3D model, with PDF, DXF and GLB files and a
schedule to download.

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
https://tool.adjiebrotots.com/substation-designer/builder/#load&v=1&qs=<quick start>&<key>=<value>&...&why.<key>=<your reason>&note=<one line>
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
Request: Using tool.adjiebrotots.com/substation-designer, lay out a 150/20 kV substation near
Semarang with a double busbar, two overhead lines from the north, two 60 MVA transformers and six 20
kV cable feeders going south. We draw to PLN's practice.
A reply in that form:
Your inputs:
- HV voltage: 150 kV
- LV voltage: 20 kV
- Rating of each transformer: 60 MVA
- Drawing style: pln
Assumptions:
1. Land: sized to fit the design, since you gave no plot. Send its width and depth, or its corners,
   to have the yard fitted into it.
2. Future bays: one, with its space kept along the busbars.
3. Switchgear: live tank breakers and centre break disconnectors outdoors, with the 20 kV panels in
   a building.
4. Clearances: IEC 61936-1.
5. Soil: 100 Ω·m for the earth grid, the page's default, until you have a survey.
https://tool.adjiebrotots.com/substation-designer/builder/#load&v=1&title=Semarang%20150/20%20kV%20substation&kv=150&lv=20&scheme=dbb&circuits=hv:ohl:n:2,lv:cable:s:6&why.circuits=Two%20lines%20from%20the%20north%20and%20six%20feeders%20to%20the%20south,%20as%20you%20said&txs=2&mva=60&spares=1&why.spares=Room%20for%20one%20more%20bay%3B%20send%200%20if%20none%20is%20planned&lvMode=indoor&why.lvMode=20%20kV%20switchgear%20stands%20in%20a%20building&draw=pln&why.draw=SNI%20sheets%20in%20Bahasa%20Indonesia%20with%20R,%20S,%20T%20phases&note=150/20%20kV%20near%20Semarang,%20double%20busbar
```
https://tool.adjiebrotots.com/substation-designer/builder/#load&v=1&title=Semarang%20150/20%20kV%20substation&kv=150&lv=20&scheme=dbb&circuits=hv:ohl:n:2,lv:cable:s:6&why.circuits=Two%20lines%20from%20the%20north%20and%20six%20feeders%20to%20the%20south,%20as%20you%20said&txs=2&mva=60&spares=1&why.spares=Room%20for%20one%20more%20bay%3B%20send%200%20if%20none%20is%20planned&lvMode=indoor&why.lvMode=20%20kV%20switchgear%20stands%20in%20a%20building&draw=pln&why.draw=SNI%20sheets%20in%20Bahasa%20Indonesia%20with%20R,%20S,%20T%20phases&note=150/20%20kV%20near%20Semarang,%20double%20busbar
```
Open the link to see the result.

QUICK STARTS (qs)
Nine worked layouts that pass every check. What each asks the builder for is listed under QUICK
START FIGURES.
Use one when the user wants an example or a substation close to it. For the user's own substation
leave qs out and send kv, lv, circuits, scheme, txs and mva.
qs takes one of: zone132, dist66, sec132, dbb150, mtb220, bh400, dbb220, ren132, gis150. A link that
also names some of the builder's keys has the substation laid out again with them.
What each Quick Start sets is listed under QUICK START FIGURES at the end.

FIELDS (key: label on the page)
Most important: kv, lv, circuits, scheme, txs, mva.

COMPACT LISTS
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

JSON
`json=<design>` replaces the design, in the form Save writes, when it has yards, and then the Quick Builder is not run. Without yards, its site, meta and draw are laid over what the other keys built. Send it only for a design the user already has as a saved file: everything else has a key. Never write the equipment of a yard by hand: the builder places it from the options, and a hand-written one will not pass its checks.

QUICK START FIGURES (what each qs sets, as a link would carry them)
A heading line holds what all the Quick Starts under it share; each Quick Start's own line holds the
rest.

zone132: 132/33 kV zone substation (single busbar, two lines, two 60 MVA transformers, outdoor 33 kV yard). Sets: kv 132, scheme sbb, lines 2, txs 2, mva 60, lv 33, lvMode outdoor, lvFeeders 6, spares 1.
dist66: 66/11 kV distribution substation (single busbar, two lines, two 30 MVA transformers, indoor 11 kV switchgear). Sets: kv 66, scheme sbb, lines 2, txs 2, mva 30, lv 11, lvMode indoor, spares 0.
sec132: 132 kV sectionalised busbar (four lines and two 90 MVA transformers on two bus sections). Sets: kv 132, scheme sbbs, lines 4, txs 2, mva 90, lv 33, lvMode indoor, spares 0.
dbb150: 150/20 kV double busbar (four lines, two 100 MVA transformers, coupler between the busbars). Sets: kv 150, scheme dbb, lines 4, txs 2, mva 100, lv 20, lvMode indoor, spares 1.
mtb220: 220 kV main and transfer (three lines, two 160 MVA transformers, bypass to the transfer busbar). Sets: kv 220, scheme mtb, lines 3, txs 2, mva 160, lv 66, lvMode indoor, spares 0, busType strung.
bh400: 400 kV breaker and a half (three diameters: four lines and two 500 MVA transformers). Sets: kv 400, scheme bh, lines 4, txs 2, mva 500, lv 132, lvMode none, spares 1, busType tubular, dsType db.
dbb220: 220/66 kV double busbar, dead tank (four lines, two 160 MVA transformers, dead tank breakers with bushing CTs). Sets: kv 220, scheme dbb, lines 4, txs 2, mva 160, lv 66, lvMode indoor, spares 1, cbType cbdt, busType tubular, dsType db.
ren132: Renewable connection 132/33 kV (one line out, two 100 MVA transformers for a wind or solar farm). Sets: kv 132, scheme sbb, lines 1, txs 2, mva 100, lv 33, lvMode indoor, spares 1.
gis150: 150/20 kV indoor GIS substation (everything under one roof: a GIS hall, a 20 kV switchroom and control rooms, two 60 MVA transformers behind). Sets: kv 150, hvMode indoor, scheme sbbs, lines 4, txs 2, mva 60, lv 20, lvMode indoor, lvFeeders 12, spares 1.

REFERENCE: KEYS
[What the Quick Builder is asked for]
title: Name. Text.
siteMode: Land. One of auto (Sized to fit the design), fixed (A plot of a given size or outline). Default auto.
W: Plot width, east to west. Number, 30 to 1500 m. Default 140.
D: Plot depth, north to south. Number, 30 to 1500 m. Default 110.
turn: Turn of the yard in the plot. One of auto (The builder’s choice), 0 (0°), 90 (90° anticlockwise), 180 (180°), 270 (270° anticlockwise). auto by default.
kv: HV voltage. Number, 33 to 550 kV. Default 132.
lv: LV voltage. Number, 3 to 522.5 kV. Default 33.
txs: Transformers. Number, 0 to 8. Default 2.
mva: Rating of each transformer. Number, 5 to 1500 MVA. Default 60.
spares: Future bays. Number, 0 to 8. Default 1.
lines: HV overhead lines. Number, 0 to 40. Default 2.
cables: HV cables. Number, 0 to 40. Default 0.
lvFeeders: LV feeders. Number, 0 to 40. Default 6.
feederConn: LV feeders leave by. One of cable (Cable), open (Overhead line). Default cable.
lineFrom: Lines come in from. One of auto (The builder’s choice), n (North), e (East), s (South), w (West). Default auto.
lineOut: Lines go out. One of same (The same side), opposite (The opposite side), left (To the left), right (To the right), both (To both sides). Default same.
hvMode: Substation. One of outdoor (Outdoor, air-insulated), indoor (Indoor, gas-insulated). Default outdoor.
scheme: Busbar scheme. One of sbb (Single busbar), sbbs (Single busbar, sectionalised), dbb (Double busbar), mtb (Main and transfer busbar), bh (Breaker and a half), dbrk (Double breaker), ring (Ring (mesh)). Default sbb.
busType: Busbars. One of strung (Strung conductor), tubular (Tubular, on posts). Default strung.
dsType: Disconnectors. One of cb (Centre break), db (Double break), vb (Vertical break), pg (Pantograph on the busbars), kn (Knee type). Default cb.
cbType: Circuit breakers. One of cb (Live tank), cbdt (Dead tank). Default cb.
hvConn: Transformer HV connection. One of bush (Open bushings), cable (Cable). Default bush.
lvMode: LV switchgear. One of outdoor (Outdoor switchyard), indoor (Indoor switchgear building), none (Not drawn). Default outdoor.
lvConn: Transformer LV connection. One of auto (Cable to 36 kV, else bushings), cable (Cable), bush (Open bushings). Default auto.
lvGear: LV switchgear type. One of auto (Metal-clad to 24 kV, gas-insulated above), mc (Metal-clad, air-insulated), gis (Gas-insulated). Default auto.
building: Control building. true or false. true by default.
masts: Lightning masts. true or false. false by default.
roads: Roads. true or false. true by default.
trenches: Cable trenches. true or false. true by default.

[After it is laid out]
basis: Clearance basis. One of iec (IEC 61936-1), au (AS 2067 (Australia)). Default iec.
nb: Neighbours of a change. One of always (Always move), ask (Ask first), never (Never move). Default always.
site.rho: Soil resistivity. Number, 5 to 10000 Ω·m. Default 100.
site.mesh: Earth grid mesh. Number, 0 to 20 m. Default 0.
site.If: Earth fault current into the grid. Number, 0 to 100 kA. Default 0.
site.ew: Shield wires. One of none (None, or run by hand), each (On each structure), link (Strung between the structures). Default none.
site.peaks: Shield wire peaks on the portals. true or false. true by default.
site.Rs: Rolling sphere radius. Number, 5 to 60 m. Default 24.
site.e0: Site grid, east of the corner. Number, -10000000 to 10000000 m. Default 0.
site.n0: Site grid, north of the corner. Number, -10000000 to 10000000 m. Default 0.

[Title block]
meta.project: Project. Text.
meta.client: Client. Text.
meta.site: Site or location. Text.
meta.dwg: Drawing number. Text.
meta.designed: Designed. Text.
meta.drawn: Drawn. Text.
meta.checked: Checked. Text.
meta.approved: Approved. Text.
meta.date: Date of issue. YYYY-MM-DD, today by default.
meta.status: Status. Text.

[Drawings]
draw: Drawing style. One of abt (Adjie Brotools), au (Australia), uk (United Kingdom), us (United States), pln (Indonesia, PLN), half (Half-size prints). Default abt.
draw.sheet: Sheet. One of auto (Auto), A0, A1, A2, A3, B, C, D, E. Default A1.
draw.scale: Plan scale, 1 to. Number, 0 to 10000. Default 0.
draw.std: Drawing standard. One of iso (ISO 128, 129, 5457 and 7200), as (AS 1100.101 and 1100.301 (Australia)), bs (BS 8888 (United Kingdom)), asme (ASME Y14.1, Y14.2 and Y14.5 (United States)), sni (SNI ISO 128, 5457 and 7200 (Indonesia)). Default iso.
draw.lang: Language of the drawings. One of en-AU (Australian English), en-GB (British English), en-US (American English), id (Bahasa Indonesia). Default en-AU.
draw.units: Units on the drawings. One of metric (Metric), imperial (Imperial, feet and inches). Default metric.
draw.dimu: Dimensions in. One of m (Metres, 12.50), mm (Millimetres, 12500). Default m.
draw.dec: Decimal marker. One of . (Point, 12.50), , (Comma, 12,50). Default ..
draw.date: Date. One of dmon (19 Dec 2026), dmy (19/12/2026), mdy (12/19/2026), iso (2026-12-19 (ISO 8601)). Default dmon.
draw.phases: Phase names. One of L (L1, L2, L3 (IEC)), RWB (R, W, B: red, white, blue (Australia)), RST (R, S, T (PLN)), ABC (A, B, C (North America)). Default L.
draw.font: Font. One of iso (Technical, ISOCPEUR or osifont (ISO 3098)), arial (Arial), calibri (Calibri), verdana (Verdana, wide and open), dm (DM Sans, this site’s font), times (Times New Roman, a serif), mono (Courier New, monospaced). Default iso.
draw.case: Letters. One of upper (Capitals (ISO 3098, AS 1100)), mixed (As written). Default upper.
draw.tsize: Text size. One of 1 (Standard, 2.5 mm notes on A1), 1.2 (Larger, 3 mm notes), 1.4 (One size up, 3.5 mm notes). Default 1.
draw.lw: Line weight. One of 0.7 (Fine), 1 (Standard), 1.4 (Bold). Default 1.
draw.pal: Colours. One of std (Standard), mono (Black and white), vivid (Strong colours), blue (Blueprint). Default std.
draw.term: Dimension line ends. One of arrow (Filled arrow), narrow (Narrow filled arrow (3:1)), open (Open arrow), tick (Oblique tick), dot (Dot). Default arrow.
draw.dimText: Dimension figures. One of aligned (Along the line (ISO 129)), horiz (Always level (unidirectional)). Default aligned.
draw.lvl: Levels. One of plus (+12.500, FGL ±0.000), rl (RL 12.500), el (EL. 12.500). Default plus.
draw.proj: Projection symbol. One of first (First angle), third (Third angle). Default first.
draw.zorder: Grid references read. One of iso (Letters down, numbers across (ISO 5457)), asme (Numbered from the right, lettered from the bottom (ASME Y14.1)). Default iso.
draw.pens: Line weights to. One of iso (ISO 128 series, 0.13 to 0.7 mm), as (Thin, medium and thick, 0.25, 0.35 and 0.5 mm (AS 1100.101)), asme (Two weights, 0.3 and 0.6 mm (ASME Y14.2)). Default iso.
draw.screen: On screen. One of theme (Follow the day and night theme), paper (In the sheet’s own colours). Default theme.
draw.dims: Dimensions. true or false. true by default.
draw.labels: Labels. true or false. true by default.
draw.sheetOn: Frame and title block. true or false. true by default.
draw.egrid: Earth grid. true or false. false by default.
draw.cl: Bay centre lines. true or false. true by default.
draw.tl: Transmission lines outside the fence. true or false. false by default.
draw.levels: Height chain and levels. true or false. true by default.
draw.clear: Clearance line (H). true or false. true by default.
draw.prot: Protection on the SLD. true or false. false by default.
draw.zones: Grid references in the border. true or false. true by default.
draw.north: North point. true or false. true by default.
draw.sbar: Scale bars. true or false. true by default.
draw.legend: Legend. true or false. true by default.
draw.notes: Notes. true or false. true by default.
draw.ctab: Clearance table. true or false. true by default.
draw.etab: Equipment table. true or false. true by default.
draw.kplan: Key plan. true or false. true by default.
draw.refs: Reference drawings. true or false. true by default.
draw.revs: Revision rows. true or false. true by default.

Generated by _ref/agent-doc.mjs from the page and its agent-notes.md.
