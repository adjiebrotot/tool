Solar Farm Site Optimiser: use this tool with an AI assistant
https://tool.adjiebrotots.com/solar-farm-optimiser/builder/

This is the full reference for one page of the skill brotools-solar-farm-optimiser: read SKILL.md first.

For people: Install this tool's skill in your AI assistant (Claude, ChatGPT, Grok and others) and
ask your question. It replies with a link that opens this tool on your scenario and lists what it
assumed, and the tool works out the answer. The rest of this file is written for the assistant.

WHAT THIS TOOL DECIDES
The solar farm layout with the best net present cost on a real piece of land: row spacing, panel to
grid ratio, panel, mounting, inverter, battery and earthworks, with every table, station, cable and
road placed on the ground, the energy worked out hour by hour from that place's weather, and the
drawings and yield report to go with it.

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
https://tool.adjiebrotots.com/solar-farm-optimiser/builder/#load&v=1&qs=<quick start>&<key>=<value>&...&why.<key>=<your reason>&note=<one line>
- After #load come key=value pairs joined by &. Percent-encode each value (a space is %20, & is %26,
  # is %23, + is %2B).
- v=1 is the format version. qs=<key> starts from that Quick Start; without it the tool starts from
  its defaults.
- Then each key in the link is set, in the units its label shows on screen. rate=7 means 7%, not
  0.07. Write numbers plainly (800000, 6.5): a field also takes $, thousands commas and a trailing
  %, but inside a list a comma separates the items, so never put one in a number there. A checkbox
  takes true or false. A select or a choice takes the value listed, or its visible label.
- Anything the link does not name keeps the value it started from, so send only what differs.
- why.<key>=<text>: your reason for that value, shown to the user beside it (200 characters at
  most). note=<text>: one line shown above the list, for example the place and the date.
- A number outside a field's range is pulled into range and the user is told; a key the tool does
  not know is skipped and listed. Never use the keys s, open or embed.

EXAMPLE
Request: Using tool.adjiebrotots.com/solar-farm-optimiser, on the Merredin example, what is the best
layout if daytime power sells for US$45/MWh and evening power for US$220? Size a battery if one
pays.
A reply in that form:
Your inputs:
- Daytime: 45 $/MWh
- Evening: 220 $/MWh
- Battery: Best size
- Beside: Try both
Assumptions:
1. Site: the Merredin Quick Start, 388 ha in Western Australia with a 100 MW grid connection,
   one-sided panels on trackers and central inverters.
2. Prices: US$45/MWh by day and US$220/MWh from 17:00 to 21:00, your figures, unchanged for the
   whole 30 years.
3. Battery: the tool sizes it, or leaves it out if none pays, at US$241/kWh plus US$372/kW, and
   tries it both beside the inverters and at the grid.
4. Money: a 7% discount rate, land bought at US$7,000/ha, and no charge for the grid connection.
https://tool.adjiebrotots.com/solar-farm-optimiser/builder/#load&v=1&qs=merredin&priceDay=45&priceEve=220&battery=best&batPlace=best&why.batPlace=Try%20the%20battery%20beside%20the%20inverters%20and%20at%20the%20grid,%20since%20no%20place%20was%20given&note=Merredin%20example,%20evening%20price%20with%20a%20battery%20sized%20to%20it,%20December%202026
```
https://tool.adjiebrotots.com/solar-farm-optimiser/builder/#load&v=1&qs=merredin&priceDay=45&priceEve=220&battery=best&batPlace=best&why.batPlace=Try%20the%20battery%20beside%20the%20inverters%20and%20at%20the%20grid,%20since%20no%20place%20was%20given&note=Merredin%20example,%20evening%20price%20with%20a%20battery%20sized%20to%20it,%20December%202026
```
Open the link to see the result.

QUICK STARTS (qs)
Three sites with their weather, heights and mapped land stored, so they open without a download:
Merredin (Western Australia, 388 ha, a 100 MW connection, trackers on gently rolling farmland with
some digging), Nyngan (New South Wales, 449 ha, 102 MW, fixed thin film panels, laid out like the
real plant there) and Java (120 ha in West Java, 50 MW, paid Indonesia's ceiling price through two
revenue lines).
Use one when the user asks about that place, wants an example, or has no land yet and wants to see
how a price, a panel or a battery changes the answer. Never pass one off as the user's own site. For
their own land leave qs out and send json with its boundary.
qs takes one of: merredin, nyngan, java.
What each Quick Start sets is listed under QUICK START FIGURES at the end.

FIELDS (key: label on the page)
Most important: gridMW, gridKV, priceDay, priceEve, goal, panelMW, panel, mount, inv, battery, dig,
cLand, rent, rate, life.

[Design: Limits on the ground]
clearEdge: Clear of the boundary
  Number (m after it). 0 to 500. Default 15.
  Kept free inside the boundary for a fence, a firebreak or screening. Use the planning authority's
  figure where the user gives one.
steepTrack: Steepest for trackers
  Number (% after it). 1 to 60. Default 15.
  Ground steeper than this gets no trackers. Under about 10% the open height maps shut out good
  ground.
steepFixed: Steepest for fixed
  Number (% after it). 1 to 60. Default 25.

[Design: Grid connection]
gridMW: Limit  (most important)
  Number (MW after it). 0.1 to 5,000. Default 100.
  The most the grid connection can take, in MW of AC power. The user's own figure where they give
  one. As a rough size for a piece of land, trackers need about 2 ha of usable ground for each MW of
  panels.
gridKV: Voltage  (most important)
  Number (kV after it). 1 to 1,000. Default 132.
  The voltage at the grid connection. It is printed on the drawings and the report and does not
  change the layout.

[Design]
clrPower: Power line
  Number (m after it). 0 to 500. Default 30.
  Kept free on each side of a power line OpenStreetMap shows. Use the network owner's easement when
  it is known.
  Tip on the page: On each side of the line.
clrRoad: Road
  Number (m after it). 0 to 500. Default 10.
clrRail: Railway
  Number (m after it). 0 to 500. Default 20.
clrWater: Water
  Number (m after it). 0 to 500. Default 20.
clrTrees: Trees, scrub
  Number (m after it). 0 to 500. Default 10.
clrReserve: Reserve
  Number (m after it). 0 to 500. Default 0.
clrBuilding: Building
  Number (m after it). 0 to 500. Default 20.
clrBuilt: Houses, works
  Number (m after it). 0 to 500. Default 20.
wxYear: Weather year
  One of: 2025, 2024, 2023, 2022, 2021, 2020, 2019, 2018, 2017, 2016, 2015, 2014, 2013, 2012, 2011,
  2010, 2009, 2008, 2007, 2006, 2005, 2004, 2003, 2002, 2001. Default 2025.
  The year of NASA POWER weather the energy is worked out from. Leave it at the page's year unless
  the user asks for another.

[Design: Goal]
goal: Find  (most important)
  One of: set (Best cost at a set MW), most (Most MW that pays). Default set.
  set finds the best net present cost for a size the user gives (gridMW, or panelMW when count=dc).
  most finds the largest farm whose net present cost stays at or below goalLimit, so it needs a
  price or the answer is that nothing pays.
panelMW: Panels  (most important)
  Number (MW after it). 0.1 to 10,000. Default 120.
  MW of panels (DC). With goal=set and count=ac this is only where the design starts: the search
  picks the best panel power for the grid limit, unless lockRatio=true holds panelMW divided by
  gridMW.
count: Hold
  One of: ac (Grid MW), dc (Panel MW). Default ac.
  Used with goal=set. ac holds the grid limit and searches the panels; dc holds panelMW and searches
  the grid power up to gridMW.
  Tip on the page: The other one is searched, unless its ratio is held under Layout.
goalLimit: Net present cost up to
  Number (US$M after it). -100,000 to 100,000. Default 0.
  Used with goal=most, in millions of US dollars. 0 means the farm at least pays for itself at the
  discount rate; -10 means it earns US$10 million or more over its life in today's money.
  Tip on the page: Below zero, the farm has to earn at least that much over its life.
capOn: Stay within the grid limit
  Checkbox: true or false. Default true.
  Used with goal=most. false lets the farm grow past the grid limit, to see what the land alone
  could hold.

[Design: Technology]
panel: Panel  (most important)
  One of: one (One-sided), two (Two-sided), thin (Thin film), own (My panel), all (Try all). Default
  one.
  one (one-sided), two (two-sided, light on the back counted), thin (thin film), own (the user's own
  panel, needs ownOn=true and its figures), or all to search every panel.
mount: Mounting  (most important)
  One of: track (Tracker), fixed (Fixed), ew (East-west), all (Try all). Default track.
  track (trackers turning east to west), fixed (tables facing the equator), ew (tables facing east
  and west), or all to search every mounting. Use all when the user asks which is best.
inv: Inverter  (most important)
  One of: central (Central), string (String), all (Try both). Default central.
  central (a station of several MW), string (small inverters along the rows), or all.
battery: Battery  (most important)
  One of: none (None), set (Set size), best (Best size). Default none.
  none, set (batMW and batH as given) or best (the search sizes it, and says none when none pays).
  best needs an evening price above the daytime price to find anything.
batMW: Power
  Number (MW after it). 0.1 to 5,000. Default 25.
batH: Hours
  Number (h after it). 0.5 to 24. Default 4.
batPlace: Beside
  One of: best (Try both), inv (Inverters), grid (Grid). Default inv.
  inv puts the battery beside the inverter stations, where it can also store what the inverters
  would waste; grid puts it in a yard at the connection; best tries both.
albedo: Light the ground reflects
  Number (% after it). 10 to 80. Default 20.
  Counts only for two-sided panels.
  Tip on the page: Grass 20, dry pale soil 30, white gravel 50.

[Design: Layout]
cover: Ground covered
  Number (% after it). 10 to 90. Default 28.
  Row spacing as the share of the ground covered by panels. The search picks it, so send it only
  with lockCover=true (hold this spacing and search the rest), or with run=0 to look at one spacing.
  Tip on the page: Panel width as a share of the row spacing.
tilt: Tilt
  Number (° after it). 0 to 60. Default 20.
  For mount=fixed or ew. The search picks it; send it only with lockTilt=true, or with run=0.
slopes: Trackers turn
  One of: flat (As if flat), slope (Allowing for slope). Default flat.
  slope lets the trackers allow for uneven ground when they turn back from their neighbours' shade.
  It gains a little energy on rolling land and needs a controller that knows each row's height.
  Tip on the page: Allowing for slope needs a controller that knows each row’s height.
lockCover: Hold this spacing
  Checkbox: true or false. Default false.
  true holds cover in the search.
lockRatio: Hold this panel to grid ratio
  Checkbox: true or false. Default false.
  true holds panelMW divided by gridMW in the search.
lockTilt: Hold this tilt
  Checkbox: true or false. Default false.
  true holds tilt in the search.

[Design: Ground]
dig: Optimise the cut and fill  (most important)
  Checkbox: true or false. Default false.
  true lets the search dig and fill where that pays for itself. Leave it false on ground the user
  calls flat.
digRule: Rule
  One of: cost (Best for cost), even (Even blocks). Default cost.
  Used with dig=true. cost digs only where it lowers the cost; even levels every block of tables,
  which is usually far more soil and money.
leave: Leave alone, up to
  Number (m after it). 0 to 1. Default 0.1.
  Tip on the page: Height differences smaller than this are not worked.

[Design]
tabL: Length
  Number (m after it). 2 to 200. Default 41.
tabW: Width
  Number (m after it). 0.5 to 10. Default 2.38.
tabKW: Power
  Number (kW after it). 0.1 to 500. Default 21.
  Tip on the page: For one-sided panels. Other types follow their power per m².
tabRows: Rows of panels on a fixed table
  Number. 1 to 4, step 1. Default 1.
rowGap: Gap in a pair
  Number (m after it). 0 to 50. Default 4.
rowRoad: Road between pairs
  Number (m after it). 0 to 50. Default 8.
rowBlock: Rows in a block
  Number (rows after it). 2 to 500, step 1. Default 28.
blockRoad: Extra road after it
  Number (m after it). 0 to 50. Default 6.
turnMax: Trackers turn up to
  Number (° after it). 20 to 90. Default 60.
postN: Posts a table
  Number. 2 to 20, step 1. Default 5.
postGap: Spacing
  Number (m after it). 1 to 30. Default 9.
postLo: Shortest
  Number (m after it). 0.3 to 6. Default 1.4.
postUsual: Usual
  Number (m after it). 0.3 to 6. Default 1.7.
postHi: Longest
  Number (m after it). 0.3 to 8. Default 2.
climbMax: Climb along a table, up to
  Number (% after it). 0 to 30. Default 15.
stMW: Station
  Number (MW after it). 0.1 to 20. Default 5.
circuitMW: Circuit limit
  Number (MW after it). 1 to 200. Default 30.
padL: Pad length
  Number (m after it). 5 to 100. Default 28.
padW: Pad width
  Number (m after it). 3 to 100. Default 16.
mvKV: Cable voltage
  Number (kV after it). 6 to 66. Default 33.
stringKW: String inverter
  Number (kW after it). 10 to 500. Default 250.
cab1MW: 95 mm²
  Number (MW after it). 0.5 to 200. Default 11.
  The most a 95 mm² cable carries.
cab1P: Price
  Number ($/m after it). 0 to 5,000. Default 70.
  Price of the 95 mm² cable, US dollars a metre laid.
cab2MW: 240 mm²
  Number (MW after it). 0.5 to 200. Default 19.
  The most a 240 mm² cable carries.
cab2P: Price
  Number ($/m after it). 0 to 5,000. Default 100.
  Price of the 240 mm² cable, US dollars a metre laid.
cab3MW: 500 mm²
  Number (MW after it). 0.5 to 200. Default 30.
  The most a 500 mm² cable carries.
cab3P: Price
  Number ($/m after it). 0 to 5,000. Default 145.
  Price of the 500 mm² cable, US dollars a metre laid.
feederP: From a switching station to the grid
  Number ($/m after it). 0 to 20,000. Default 300.
wm2One: Power
  Number (W/m² after it). 50 to 400. Default 215.
  One-sided panel's label power for each square metre.
priceOne: Price
  Number ($/W after it). 0 to 5. Default 0.33.
  One-sided panel's price for each watt.
heatOne: Lost per °C
  Number (% after it). 0 to 1. Default 0.35.
backOne: Used on the back
  Number (% after it). 0 to 100. Default 0.
wm2Two: Power
  Number (W/m² after it). 50 to 400. Default 225.
  Two-sided panel's label power for each square metre.
priceTwo: Price
  Number ($/W after it). 0 to 5. Default 0.35.
  Two-sided panel's price for each watt.
heatTwo: Lost per °C
  Number (% after it). 0 to 1. Default 0.3.
backTwo: Used on the back
  Number (% after it). 0 to 100. Default 80.
wm2Thin: Power
  Number (W/m² after it). 50 to 400. Default 190.
  Thin film panel's label power for each square metre.
priceThin: Price
  Number ($/W after it). 0 to 5. Default 0.34.
  Thin film panel's price for each watt.
heatThin: Lost per °C
  Number (% after it). 0 to 1. Default 0.32.
backThin: Used on the back
  Number (% after it). 0 to 100. Default 0.
ownOn: Add a panel of your own
  Checkbox: true or false. Default false.
  true adds a fourth panel of the user's own, from a datasheet: nameOwn, wm2Own, priceOwn, heatOwn,
  backOwn and shadeOwn. Then send panel=own to use it, or panel=all to compare it.
nameOwn: Called
  Text. Default My panel.
wm2Own: Power
  Number (W/m² after it). 50 to 400. Default 230.
  The user's panel: label power divided by its area.
priceOwn: Price
  Number ($/W after it). 0 to 5. Default 0.36.
  The user's panel: price for each watt.
heatOwn: Lost per °C
  Number (% after it). 0 to 1. Default 0.29.
backOwn: Used on the back
  Number (% after it). 0 to 100. Default 0.
shadeOwn: Shaded by the next row
  One of: half (Half at a time), even (By area). Default half.
  half for a panel whose upper and lower halves are wired apart (most of today's), even for one that
  loses power in step with the shaded area (thin film).
effCentral: Central inverter
  Number (% after it). 80 to 100. Default 98.
priceCentral: Price
  Number ($/W after it). 0 to 2. Default 0.053.
  Central inverter station's price for each watt of AC power.
effString: String inverter
  Number (% after it). 80 to 100. Default 98.2.
priceString: Price
  Number ($/W after it). 0 to 2. Default 0.069.
  String inverters' price for each watt of AC power.
unCentral: Unlike, central
  Number (% after it). 0 to 10. Default 1.
  Tip on the page: Lost because unlike panels share one inverter.
unString: Unlike, string
  Number (% after it). 0 to 10. Default 0.4.
lDirt: Dirt
  Number (% after it). 0 to 50. Default 2.
lUnlike: Unlike panels
  Number (% after it). 0 to 20. Default 1.
  Tip on the page: Inside one string. The inverter’s own share is with its record.
lWiring: Wiring
  Number (% after it). 0 to 20. Default 2.
lJoints: Joints
  Number (% after it). 0 to 10. Default 0.5.
lFirst: First light
  Number (% after it). 0 to 10. Default 1.5.
  Tip on the page: A new panel’s drop in its first days in the sun.
lLabel: Label
  Number (% after it). -5 to 10. Default 1.
  Tip on the page: A panel’s real power against its label.
lStation: Station and grid cable
  Number (% after it). 0 to 20. Default 1.5.
lStops: Stops
  Number (% after it). 0 to 50. Default 2.
lReal: What real farms still miss
  Number (% after it). 0 to 50. Default 5.
  What metered farms still fall short of a design figure once every other loss is counted. Set 0
  only when the user wants to compare with a design report.
  Tip on the page: Measured on 1,926 US farms. Set 0 to compare with a design report.
lGlass: Glass, sky light
  Number (% after it). 0 to 20. Default 4.
lSun: Glass, at a slant
  Number. 0 to 0.2, step 0.005. Default 0.05.
  Tip on the page: ASHRAE’s b0 for direct light.
in12: At 1.2
  Number (% after it). 0 to 20. Default 0.9.
  Lost inside the inverter's own limits when the panels are 1.2 times its power.
in13: At 1.3
  Number (% after it). 0 to 20. Default 1.5.
  The same at 1.3 times.
in15: At 1.5
  Number (% after it). 0 to 20. Default 2.5.
  The same at 1.5 times.
in20: At 2.0
  Number (% after it). 0 to 20. Default 3.5.
  The same at 2.0 times.

[Money: Energy price]
priceDay: Daytime  (most important)
  Number ($/MWh after it). -500 to 2000. Default blank.
  What a MWh earns outside the evening hours, in US dollars. Convert the user's currency and say the
  rate in why.priceDay. Left out, the tool ranks layouts by cost alone.
priceEve: Evening  (most important)
  Number ($/MWh after it). -500 to 2000. Default blank.
  What a MWh earns in the evening hours, in US dollars. Left out, it follows priceDay.
eveFrom: Evening from
  Number (h after it). 0 to 24, step 1. Default 17.
  The clock hour the evening price starts, local time.
eveTo: To
  Number (h after it). 0 to 24, step 1. Default 21.
  The clock hour the evening price ends, local time.

[Money]
cFrameTrack: Trackers
  Number ($/W after it). 0 to 5. Default 0.17.
cFrameFixed: Fixed
  Number ($/W after it). 0 to 5. Default 0.13.
cFrameEw: East-west
  Number ($/W after it). 0 to 5. Default 0.13.
cLabour: Labour
  Number ($/W after it). 0 to 5. Default 0.3.
cLand: Land bought  (most important)
  Number ($/ha after it). 0 to 1,000,000. Default 7000.
  Land bought at the start, US dollars a hectare. Set 0 when the land is leased, and give rent
  instead.
cCableA: Cable, fixed part
  Number ($/W after it). 0 to 2. Default 0.05.
cCableB: Spread part
  Number ($/W after it). 0 to 1. Default 0.0175.
  Tip on the page: Divided by the ground covered: wide rows need more cable.
cCableMV: of it, medium voltage
  Number ($/W after it). 0 to 1. Default 0.012.
  Tip on the page: The drawn route’s own length and price take its place.
cGrid: Grid connection
  Number (US$ after it). At least 0. Default 0.
  The connection the user pays for (line, substation bay, studies), in US dollars, not millions. It
  starts at 0 because it depends on the site: say so if you leave it.
cOther: Anything else
  Number (US$ after it). At least 0. Default 0.
  Any other build cost in US dollars, not millions.
bEnergy: Battery, energy
  Number ($/kWh after it). 0 to 2000. Default 241.
bPower: Battery, power
  Number ($/kW after it). 0 to 5,000. Default 372.

[Money: Running and life]
upkeep: Upkeep
  Number ($/MW a year after it). 0 to 1,000,000. Default 17000.
  Running cost, US dollars a year for each MW of panels.
life: Life  (most important)
  Number (years after it). 1 to 60, step 1. Default 30.
rate: Discount  (most important)
  Number (% after it). 0 to 30. Default 7.
fade: Fade
  Number (%/yr after it). 0 to 10. Default 0.7.
  Power the panels lose each year.
firstYear: First year
  Number. 2000 to 2100, step 1. Default 2028.
rent: Land rent  (most important)
  Number ($/ha after it). 0 to 100,000. Default 0.
  Land leased, US dollars a hectare a year.
swapYear: New inverters in
  Number (year after it). 1 to 60, step 1. Default 15.
  The year of running in which the inverters are replaced.
swapShare: At
  Number (% of price after it). 0 to 200. Default 0.
  What the new inverters cost, as a share of today's price. 0 leaves the replacement out.
closing: Closing cost, less resale
  Number (US$ after it). Default 0.
  Cost of taking the farm down less what the parts sell for, in US dollars, not millions.

[Money]
bRoundInv: Round trip, inverters
  Number (% after it). 10 to 100. Default 87.
  Share of stored energy that comes back out of a battery beside the inverters.
bRoundGrid: At the grid
  Number (% after it). 10 to 100. Default 85.
  Share of stored energy that comes back out of a battery at the grid.
bSwapYear: New cells in
  Number (year after it). 1 to 60, step 1. Default 15.
  The year of running in which the battery's cells are replaced.
bSwapShare: At
  Number (% of price after it). 0 to 200. Default 80.
  What the new cells cost, as a share of the battery's energy price today.
bUpkeep: Upkeep
  Number (%/yr after it). 0 to 50. Default 4.
  Battery upkeep a year, as a share of its price.

[Money: Cut and fill, US$]
sCut: Cut and fill
  Number (/m³ after it). 0 to 1,000. Default 11.9.
sTop: Topsoil
  Number (/m² after it). 0 to 100. Default 0.62.
sBring: Brought in
  Number (/m³ after it). 0 to 1,000. Default 52.
sAway: Taken away
  Number (/m³ after it). 0 to 1,000. Default 17.9.
sStrip: Stripped
  Number (m after it). 0 to 1. Default 0.1.
sPack: 1 m³ dug makes
  Number (m³ after it). 0.5 to 1.5. Default 0.9.
  How much compacted fill one cubic metre of dug soil makes.
sBatter: Batter, 1 in
  Number. 1 to 20. Default 4.
postPrice: Longer post
  Number ($/m after it). 0 to 1,000. Default 30.
  What each extra metre of post costs where the ground dips.

[Sheets: Title block]
sheetTitle: Title
  Text. Default Solar farm layout.
project: Project
  Text. Default blank.
  Printed on the drawings and the report. Use the user's own name for the farm.
siteName: Site
  Text. Default blank.
  Printed on the drawings and the report.
sheetNo: Drawing number
  Text. Default SF-GA-001.
revision: Revision
  Text. Default A.
designed: Designed
  Text. Default blank.
checked: Checked
  Text. Default blank.
status: Status
  One of: CONCEPT. Default CONCEPT.
sheetDate: Date
  Date as YYYY-MM-DD. 1900-01-01 to 2199-12-31. Default a day the page sets from today (see below).

[Sheets: Drawing style]
standard: Standard
  One of: iso (ISO), as1100 (AS 1100), bs8888 (BS 8888), asme (ASME Y14), sni (SNI). Default iso.
  The drawing standard for the plan and the cut and fill sheet: match the user's country (as1100
  Australia, bs8888 United Kingdom, asme United States, sni Indonesia, iso elsewhere).
paper: Sheet
  One of: auto (Auto), A1, A0, D (ASME D), E (ASME E). Default auto.
sheetScale: Scale
  One of: auto (Auto), 500 (1:500), 1000 (1:1000), 2000 (1:2000), 5000 (1:5000), 10000 (1:10000),
  20000 (1:20000). Default auto.
contourEvery: Contours every
  Number (m after it). 0.1 to 20. Default 1.

[Sheets]
uKind: Taken from
  One of: whole (Metered farms, as a whole), list (A list of causes). Default whole.
  whole takes the uncertainty measured over metered farms (uAll); list adds up the causes given one
  by one.
uAll: Whole uncertainty
  Number (% after it). 0 to 40. Default 13.
  One standard step of the yearly energy, used for P75 and P90 when uKind=whole.
  Tip on the page: One standard step. 1,926 metered US farms gave 13%, open sunlight included.
uSun: Sunlight
  Number (% after it). 0 to 40. Default 4.
uPlane: Light on the panel
  Number (% after it). 0 to 40. Default 2.5.
uShade: Shade
  Number (% after it). 0 to 40. Default 3.64.
uPanel: Dirt, heat and panels
  Number (% after it). 0 to 40. Default 1.62.
uPower: Inverters and cable
  Number (% after it). 0 to 40. Default 1.94.
uYear: Year to year
  Number (% after it). 0 to 40. Default 0.

JSON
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

QUICK START FIGURES (what each qs sets, as a link would carry them)
A heading line holds what all the Quick Starts under it share; each Quick Start's own line holds the
rest.

Every Quick Start sets: clearEdge=15 steepTrack=15 steepFixed=25 clrPower=30 clrRoad=10 clrRail=20 clrWater=20 clrTrees=10 clrReserve=0 clrBuilding=20 clrBuilt=20 wxYear=2025 goal=set count=ac goalLimit=0 capOn=true inv=central battery=none batMW=25 batH=4 batPlace=inv albedo=20 slopes=flat lockCover=false lockRatio=false lockTilt=false digRule=cost leave=0.1 tabL=41 tabW=2.38 tabKW=21 tabRows=1 rowGap=4 rowRoad=8 rowBlock=28 blockRoad=6 turnMax=60 postN=5 postGap=9 postLo=1.4 postUsual=1.7 postHi=2 climbMax=15 stMW=5 circuitMW=30 padL=28 padW=16 mvKV=33 stringKW=250 cab1MW=11 cab1P=70 cab2MW=19 cab2P=100 cab3MW=30 cab3P=145 feederP=300 wm2One=215 priceOne=0.33 heatOne=0.35 backOne=0 wm2Two=225 priceTwo=0.35 heatTwo=0.3 backTwo=80 wm2Thin=190 priceThin=0.34 heatThin=0.32 backThin=0 ownOn=false nameOwn=My panel wm2Own=230 priceOwn=0.36 heatOwn=0.29 backOwn=0 shadeOwn=half effCentral=98 priceCentral=0.053 effString=98.2 priceString=0.069 unCentral=1 unString=0.4 lDirt=2 lUnlike=1 lWiring=2 lJoints=0.5 lFirst=1.5 lLabel=1 lStation=1.5 lStops=2 lReal=5 lGlass=4 lSun=0.05 in12=0.9 in13=1.5 in15=2.5 in20=3.5 eveFrom=17 eveTo=21 cFrameTrack=0.17 cFrameFixed=0.13 cFrameEw=0.13 cLabour=0.3 cLand=7000 cCableA=0.05 cCableB=0.0175 cCableMV=0.012 cGrid=0 cOther=0 bEnergy=241 bPower=372 upkeep=17000 life=30 rate=7 fade=0.7 firstYear=2028 rent=0 swapYear=15 swapShare=0 closing=0 bRoundInv=87 bRoundGrid=85 bSwapYear=15 bSwapShare=80 bUpkeep=4 sCut=11.9 sTop=0.62 sBring=52 sAway=17.9 sStrip=0.1 sPack=0.9 sBatter=4 postPrice=30 sheetTitle=Solar farm layout project=Example solar farm sheetNo=SF-GA-001 revision=A designed= checked= status=CONCEPT sheetDate= standard=iso paper=auto sheetScale=auto contourEvery=1 uKind=whole uAll=13 uSun=4 uPlane=2.5 uShade=3.64 uPanel=1.62 uPower=1.94 uYear=0

merredin: Merredin, Western Australia. gridMW=100 gridKV=132 panelMW=120 panel=one mount=track cover=28 tilt=20 dig=true priceDay=60 priceEve=60 siteName=Merredin, WA Land: 388 ha, 14 areas kept clear by hand.
nyngan: Nyngan, New South Wales. gridMW=102 gridKV=132 panelMW=135 panel=thin mount=fixed cover=38 tilt=25 dig=false priceDay=60 priceEve=60 siteName=Nyngan, NSW Land: 449 ha.
java: A site in Java, Indonesia. gridMW=50 gridKV=150 panelMW=57.5 panel=two mount=track cover=28 tilt=20 dig=false priceDay=0 priceEve=0 siteName=West Java Land: 120 ha, 2 revenue lines.

Generated by _ref/agent-doc.mjs from the page and its agent-notes.md.
