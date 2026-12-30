# Solar Farm Site Optimiser: notes for the AI section

Hand-written. `node _ref/agent-doc.mjs` merges these notes with the fields it reads from the
builder and writes the skill reference (`ai/skill/references/`), the AI section in
`builder/index.html` and the AI page. Edit here, never the generated text, then run the generator.
Text above the first heading (this) is not published. Same headings as
`rentvsownhouse/agent-notes.md`.

The land is not a field: it travels in json (the adapter in `builder/js/agent.js`), as do the
revenue lines, the parts placed by hand and the earthworks. A link that brings land without a
layout searches on opening; one on a Quick Start searches only when it asks a different question
(a price, a technology, a limit), unless run=0. A sunlight file and a survey file cannot travel in
a link. The tool is not listed on `/ai/` or in `llms.txt` until its home page release (`unlisted`
in `_ref/ai-skill.mjs`).

## Decides

The solar farm layout with the best net present cost on a real piece of land: row spacing, panel to grid ratio, panel, mounting, inverter, battery and earthworks, with every table, station, cable and road placed on the ground, the energy worked out hour by hour from that place's weather, and the drawings and yield report to go with it.

## Most important

- gridMW
- gridKV
- priceDay
- priceEve
- goal
- panelMW
- panel
- mount
- inv
- battery
- dig
- cLand
- rent
- rate
- life

## Fields

- gridMW: The most the grid connection can take, in MW of AC power. The user's own figure where they give one. As a rough size for a piece of land, trackers need about 2 ha of usable ground for each MW of panels.
- gridKV: The voltage at the grid connection. It is printed on the drawings and the report and does not change the layout.
- goal: set finds the best net present cost for a size the user gives (gridMW, or panelMW when count=dc). most finds the largest farm whose net present cost stays at or below goalLimit, so it needs a price or the answer is that nothing pays.
- panelMW: MW of panels (DC). With goal=set and count=ac this is only where the design starts: the search picks the best panel power for the grid limit, unless lockRatio=true holds panelMW divided by gridMW.
- count: Used with goal=set. ac holds the grid limit and searches the panels; dc holds panelMW and searches the grid power up to gridMW.
- goalLimit: Used with goal=most, in millions of US dollars. 0 means the farm at least pays for itself at the discount rate; -10 means it earns US$10 million or more over its life in today's money.
- capOn: Used with goal=most. false lets the farm grow past the grid limit, to see what the land alone could hold.
- panel: one (one-sided), two (two-sided, light on the back counted), thin (thin film), own (the user's own panel, needs ownOn=true and its figures), or all to search every panel.
- mount: track (trackers turning east to west), fixed (tables facing the equator), ew (tables facing east and west), or all to search every mounting. Use all when the user asks which is best.
- inv: central (a station of several MW), string (small inverters along the rows), or all.
- battery: none, set (batMW and batH as given) or best (the search sizes it, and says none when none pays). best needs an evening price above the daytime price to find anything.
- batPlace: inv puts the battery beside the inverter stations, where it can also store what the inverters would waste; grid puts it in a yard at the connection; best tries both.
- albedo: Counts only for two-sided panels.
- cover: Row spacing as the share of the ground covered by panels. The search picks it, so send it only with lockCover=true (hold this spacing and search the rest), or with run=0 to look at one spacing.
- tilt: For mount=fixed or ew. The search picks it; send it only with lockTilt=true, or with run=0.
- lockCover: true holds cover in the search.
- lockRatio: true holds panelMW divided by gridMW in the search.
- lockTilt: true holds tilt in the search.
- slopes: slope lets the trackers allow for uneven ground when they turn back from their neighbours' shade. It gains a little energy on rolling land and needs a controller that knows each row's height.
- dig: true lets the search dig and fill where that pays for itself. Leave it false on ground the user calls flat.
- digRule: Used with dig=true. cost digs only where it lowers the cost; even levels every block of tables, which is usually far more soil and money.
- clearEdge: Kept free inside the boundary for a fence, a firebreak or screening. Use the planning authority's figure where the user gives one.
- steepTrack: Ground steeper than this gets no trackers. Under about 10% the open height maps shut out good ground.
- clrPower: Kept free on each side of a power line OpenStreetMap shows. Use the network owner's easement when it is known.
- wxYear: The year of NASA POWER weather the energy is worked out from. Leave it at the page's year unless the user asks for another.
- priceDay: What a MWh earns outside the evening hours, in US dollars. Convert the user's currency and say the rate in why.priceDay. Left out, the tool ranks layouts by cost alone.
- priceEve: What a MWh earns in the evening hours, in US dollars. Left out, it follows priceDay.
- eveFrom: The clock hour the evening price starts, local time.
- eveTo: The clock hour the evening price ends, local time.
- cLand: Land bought at the start, US dollars a hectare. Set 0 when the land is leased, and give rent instead.
- rent: Land leased, US dollars a hectare a year.
- cGrid: The connection the user pays for (line, substation bay, studies), in US dollars, not millions. It starts at 0 because it depends on the site: say so if you leave it.
- cOther: Any other build cost in US dollars, not millions.
- closing: Cost of taking the farm down less what the parts sell for, in US dollars, not millions.
- upkeep: Running cost, US dollars a year for each MW of panels.
- fade: Power the panels lose each year.
- swapYear: The year of running in which the inverters are replaced.
- swapShare: What the new inverters cost, as a share of today's price. 0 leaves the replacement out.
- bSwapYear: The year of running in which the battery's cells are replaced.
- bSwapShare: What the new cells cost, as a share of the battery's energy price today.
- bUpkeep: Battery upkeep a year, as a share of its price.
- bRoundInv: Share of stored energy that comes back out of a battery beside the inverters.
- bRoundGrid: Share of stored energy that comes back out of a battery at the grid.
- cab1P: Price of the 95 mm² cable, US dollars a metre laid.
- cab2P: Price of the 240 mm² cable, US dollars a metre laid.
- cab3P: Price of the 500 mm² cable, US dollars a metre laid.
- cab1MW: The most a 95 mm² cable carries.
- cab2MW: The most a 240 mm² cable carries.
- cab3MW: The most a 500 mm² cable carries.
- wm2One: One-sided panel's label power for each square metre.
- priceOne: One-sided panel's price for each watt.
- wm2Two: Two-sided panel's label power for each square metre.
- priceTwo: Two-sided panel's price for each watt.
- wm2Thin: Thin film panel's label power for each square metre.
- priceThin: Thin film panel's price for each watt.
- ownOn: true adds a fourth panel of the user's own, from a datasheet: nameOwn, wm2Own, priceOwn, heatOwn, backOwn and shadeOwn. Then send panel=own to use it, or panel=all to compare it.
- wm2Own: The user's panel: label power divided by its area.
- priceOwn: The user's panel: price for each watt.
- shadeOwn: half for a panel whose upper and lower halves are wired apart (most of today's), even for one that loses power in step with the shaded area (thin film).
- priceCentral: Central inverter station's price for each watt of AC power.
- priceString: String inverters' price for each watt of AC power.
- lReal: What metered farms still fall short of a design figure once every other loss is counted. Set 0 only when the user wants to compare with a design report.
- in12: Lost inside the inverter's own limits when the panels are 1.2 times its power.
- in13: The same at 1.3 times.
- in15: The same at 1.5 times.
- in20: The same at 2.0 times.
- uKind: whole takes the uncertainty measured over metered farms (uAll); list adds up the causes given one by one.
- uAll: One standard step of the yearly energy, used for P75 and P90 when uKind=whole.
- project: Printed on the drawings and the report. Use the user's own name for the farm.
- siteName: Printed on the drawings and the report.
- standard: The drawing standard for the plan and the cut and fill sheet: match the user's country (as1100 Australia, bs8888 United Kingdom, asme United States, sni Indonesia, iso elsewhere).
- postPrice: What each extra metre of post costs where the ground dips.
- sPack: How much compacted fill one cubic metre of dug soil makes.

## Hide

## Quick Starts

Three sites with their weather, heights and mapped land stored, so they open without a download: Merredin (Western Australia, 388 ha, a 100 MW connection, trackers on gently rolling farmland with some digging), Nyngan (New South Wales, 449 ha, 102 MW, fixed thin film panels, laid out like the real plant there) and Java (120 ha in West Java, 50 MW, paid Indonesia's ceiling price through two revenue lines).

Use one when the user asks about that place, wants an example, or has no land yet and wants to see how a price, a panel or a battery changes the answer. Never pass one off as the user's own site. For their own land leave qs out and send json with its boundary.

## Example

Request: Using tool.adjiebrotots.com/solar-farm-optimiser, on the Merredin example, what is the best layout if daytime power sells for US$45/MWh and evening power for US$220? Size a battery if one pays.

Link:
- qs=merredin
- priceDay=45
- priceEve=220
- battery=best
- batPlace=best
- why.batPlace=Try the battery beside the inverters and at the grid, since no place was given
- note=Merredin example, evening price with a battery sized to it, December 2026

Assumptions:
1. Site: the Merredin Quick Start, 388 ha in Western Australia with a {gridMW} MW grid connection, one-sided panels on trackers and central inverters.
2. Prices: US${priceDay}/MWh by day and US${priceEve}/MWh from {eveFrom}:00 to {eveTo}:00, your figures, unchanged for the whole {life} years.
3. Battery: the tool sizes it, or leaves it out if none pays, at US${bEnergy}/kWh plus US${bPower}/kW, and tries it both beside the inverters and at the grid.
4. Money: a {rate}% discount rate, land bought at US${cLand}/ha, and no charge for the grid connection.

## AI page example

Request: We have about 59 ha near Merredin, Western Australia. The corners are 31.550 S 118.226 E, 31.550 S 118.234 E, 31.543 S 118.234 E and 31.543 S 118.226 E, and the network will take 20 MW at 31.546 S 118.225 E. Power would sell for about A$90/MWh. Which solar farm layout costs us least?

Searches:
- Australian dollar US dollar exchange rate December 2026
- Merredin Western Australia farmland price per hectare

Link:
- gridMW=20
- panelMW=24
- why.panelMW=A start of 1.2 MW of panels for each MW of grid; the search picks the final figure
- mount=all
- why.mount=The question is which layout costs least, so every mounting is tried
- priceDay=58.5
- why.priceDay=A$90/MWh at A$1 = US$0.65
- priceEve=58.5
- why.priceEve=The same price in the evening, since only one was given
- standard=as1100
- why.standard=Australian drawing standard
- json={"boundary":[[118.226,-31.55],[118.234,-31.55],[118.234,-31.543],[118.226,-31.543]],"grid":[118.225,-31.546],"name":"Our land near Merredin"}
- note=59 ha near Merredin, 20 MW connection, A$90/MWh, December 2026

Assumptions:
1. Land: the four corners you gave, about 59 ha, with {clearEdge} m kept clear inside the boundary. Power lines, roads, trees and houses OpenStreetMap shows there are kept clear too.
2. Grid: {gridMW} MW at the point you gave, just west of the boundary. The connection itself is priced at US${cGrid}, so add your own quote.
3. Price: US${priceDay}/MWh all day, your A$90 at A$1 = US$0.65, for {life} years at a {rate}% discount rate.
4. Technology: one-sided panels and central inverters, with trackers, fixed and east-west tables all tried.
5. Land price: US${cLand}/ha, the tool's own figure for bought land. Set it to 0 and give a rent if you lease.

## Compact lists

(none)

## Json

`json=<land>` gives the tool the user's own land, and anything else that is drawn on it. Every place is [longitude, latitude] in decimal degrees, east and north positive, in that order. A link with a boundary replaces the whole design with this land; its weather, heights and mapped land are then downloaded, and the search starts on its own. Without a boundary (and with a Quick Start in qs) the rest is added to that site.

{"boundary":[<corner>,...],"grid":<place>,"keep":[<area>,...],"buildOver":[...],"lines":[<line>,...],"price":{...},"parts":[...],"earthworks":[...],"name":"<name>"}

- boundary: the corners in order, three or more, not closed. For land in several pieces, a list of such lists. Five decimal places are about a metre.
- grid: where the farm connects. Without it no cable is drawn to the grid and Checks says so.
- keep: areas nothing may be built on, each {"name":"Wetland","area":[<corner>,...]}. Use it for what the map misses: a creek, scrub, a heritage site, a neighbour's view.
- buildOver: kinds of mapped land to build on all the same, from power, reserve, trees, water, road, rail, building, built. Send "trees" only when the user says the scrub will be cleared.
- lines: money besides the energy price. Either {"scheme":"<key>"}, with a stored rate and its source, from au-lgc (large-scale certificates, Australia, to 2030), au-stc (small-scale certificates, 1 MW or less, Australia), wa-cap (capacity credits, Western Australia), us-ptc (production credit, United States), us-itc (investment credit, United States), id-10 and id-30 (Indonesia's ceiling price, years 1 to 10 and 11 to 30); or one of the user's own, {"type":"<type>","name":"<name>","amount":<US dollars>,"from":<first year>,"end":<end>,"change":<% a year>}.
  Types: perMWh (a MWh), perMWyear (a MW a year), perMWonce (a MW, upfront), share (% of the build cost, upfront), yearly (a fixed sum a year), once (a fixed sum, upfront), deemed (upfront on deemed energy, with "deemed" MWh a MW a year and "years"). The MW types also take "counts":"ac" or "dc" and "share", the % of those MW that counts.
  from is 1 for the first year of running; end is {"kind":"life"}, {"kind":"years","n":10} or {"kind":"date","date":"2030-12-31"}. us-ptc and us-itc cannot both be claimed.
- price: the shape of the energy price. {"hours":[24 numbers],"months":[12 numbers]} multiply priceDay and priceEve by the hour of the day and the month (1 leaves a price as it is); "stop":{"from":11,"to":13,"months":[9,10]} makes the farm stop in those hours, every month when months is left out (0 is January).
- parts: things the user has already placed, kept by the search when "lock":true. Each is {"kind":"<kind>","at":<place>,"turn":<degrees>} or {"kind":"<kind>","line":[<place>,...]}: track, fixed, ew (one table each), block (rows, per, pitch, mount), station, transformer (mw), string, battery, yard (mw, mwh), switching, weather, fence, and with a line road (width) and cable.
- earthworks: ground the user has decided on, each {"kind":"<kind>","area":[<corner>,...]} or with a "line": level (level in metres above sea level, or "auto":true to balance cut and fill), slope (fall in %, dir in degrees from north), shift (by, metres up or down), road (line, width, steepest %), drain (depth; a line needs width), decide (the search may dig here), lock (the search leaves this ground alone).
- name: a name for the design, up to 80 characters.

Never invent a boundary. Use corners the user gives, or ask for them. If they have none to hand, send the other settings with no json and tell the user to find the place in the tool and draw the boundary there, or to open a KML or GeoJSON file with Open.
Land leased for a 50 MW farm, with a creek kept clear and Australian certificates added:
{"boundary":[[147.07,-31.565],[147.09,-31.565],[147.09,-31.55],[147.07,-31.55]],"grid":[147.069,-31.56],"keep":[{"name":"Creek","area":[[147.078,-31.565],[147.08,-31.565],[147.082,-31.55],[147.08,-31.55]]}],"lines":[{"scheme":"au-lgc"}]}
