Wind Farm Site Optimiser: use this tool with an AI assistant
https://tool.adjiebrotots.com/wind-farm-optimiser/builder/

This is the full reference for one page of the skill brotools-wind-farm-optimiser: read SKILL.md first.

For people: Install this tool's skill in your AI assistant (Claude, ChatGPT, Grok and others) and
ask your question. It replies with a link that opens this tool on your scenario and lists what it
assumed, and the tool works out the answer. The rest of this file is written for the assistant.

WHAT THIS TOOL DECIDES
Where the turbines of a wind farm go inside a piece of land, how high their hubs are, and which
turbine and battery to buy, so that building and running cost least against what the energy earns
(the lowest net present cost). It reads the ground, homes, roads and power lines of the place from
open data and the wind's directions from NASA POWER, works out wake losses, yearly energy, access
roads, crane pads, medium voltage cable and cut and fill, and draws the result as a map, a plan, an
earthworks plan, a section and a 3D view, with PDF and DXF drawings and an energy yield report.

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
https://tool.adjiebrotots.com/wind-farm-optimiser/builder/#load&v=1&qs=<quick start>&<key>=<value>&...&why.<key>=<your reason>&note=<one line>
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
Request: Using tool.adjiebrotots.com/wind-farm-optimiser, lay out a 50 MW wind farm on our farm near
Cunderdin, Western Australia. The corners are -31.62, 117.20; -31.62, 117.26; -31.66, 117.26 and
-31.66, 117.20, the grid connection is at the north-east corner, the mast shows 7.4 m/s at 80 m, and
we would sell at US$55 a MWh.
A reply in that form:
Your inputs:
- Grid connection: 50 MW
- Average wind speed: 7.4 m/s
- Measured at: 80 m
- Energy price: 55 US$/MWh
Assumptions:
1. Land: the four corners you gave, with the connection just inside the north-east one. The tool
   finds the homes, roads and power lines on OpenStreetMap, where farm houses are often missing.
2. Distance to homes: 1,500 m, the distance the state's planning guidance uses; send your shire's
   own.
3. Wind: 7.4 m/s at 80 m from your mast, with the directions of NASA POWER at the site.
4. Turbine: 5.5 MW with a 175 m rotor, the page's default, with the hub height searched between 100
   and 160 m under a 250 m tip.
5. Money: US$55 a MWh for 30 years at a 7% discount rate, with NREL's 2024 costs for land wind; the
   cost of the grid connection itself is not counted until you give it.
https://tool.adjiebrotots.com/wind-farm-optimiser/builder/#load&v=1&name=Cunderdin%20wind%20farm&boundary=-31.62,117.20%3B-31.62,117.26%3B-31.66,117.26%3B-31.66,117.20&connection=-31.621,117.259&grid.mw=50&why.grid.mw=The%20size%20you%20asked%20for&land.home=1500&why.land.home=A%20common%20distance%20in%20Western%20Australia%27s%20planning%20position%20statement%3B%20your%20shire%20may%20ask%20for%20another&wind.v=7.4&why.wind.v=Your%20mast%27s%20average&wind.h=80&money.price=55&note=50%20MW%20near%20Cunderdin%20at%20US$55%20a%20MWh
```
https://tool.adjiebrotots.com/wind-farm-optimiser/builder/#load&v=1&name=Cunderdin%20wind%20farm&boundary=-31.62,117.20%3B-31.62,117.26%3B-31.66,117.26%3B-31.66,117.20&connection=-31.621,117.259&grid.mw=50&why.grid.mw=The%20size%20you%20asked%20for&land.home=1500&why.land.home=A%20common%20distance%20in%20Western%20Australia%27s%20planning%20position%20statement%3B%20your%20shire%20may%20ask%20for%20another&wind.v=7.4&why.wind.v=Your%20mast%27s%20average&wind.h=80&money.price=55&note=50%20MW%20near%20Cunderdin%20at%20US$55%20a%20MWh
```
Open the link to see the result.

QUICK STARTS (qs)
Two real farms and a published test case, each with its land and wind stored, so they open without a
download: collgar (Merredin, Western Australia, 56.6 km², a 200 MW connection, laid out afresh with
36 turbines), warradarge (Western Australia, the 51 turbines where they really stand) and iea36 (IEA
Wind Task 37's 36 turbines in a circle). Their settings are listed under QUICK START FIGURES.
Use one only when the user asks about that farm or wants an example. For the user's own land leave
qs out and send boundary, connection, grid.mw, land.home, money.price and, whenever they know it,
wind.v with wind.h.
qs takes one of: collgar, warradarge, iea36. Each opens a stored site with its layout; a link sends
only what differs from it.
What each Quick Start sets is listed under QUICK START FIGURES at the end.

FIELDS (key: label on the page)
Most important: boundary, connection.

COMPACT LISTS
- `boundary=<latitude>,<longitude>;<latitude>,<longitude>;...`
- `connection=<latitude>,<longitude>`
- `homes=<latitude>,<longitude>;...`
- `keep=<latitude>,<longitude>;<latitude>,<longitude>;<latitude>,<longitude>|...`
- `turbines=<latitude>,<longitude>;...`
- `view=<map, plan, earth, section or 3d>`
- `name=<the farm's name>`
- `place=<the place in words>`
- `tip=<m>`
- `clear=<m>`
- `near=<rotors>`
- `along=<rotors>`
- `rows=<true or false>`
- `tech.price.<turbine id>=<US$>`

Every other key is a path in the design with a dot in it (grid.mw, land.home, money.price). They are all listed, with their ranges and defaults, under REFERENCE: KEYS.

`boundary` is the land: three corners or more, in order round it, each latitude,longitude in decimal degrees. Several pieces of land are parted by |. It starts a new design on that land. Use only corners the user gave or a named property whose outline you can look up, and say where they came from: a boundary made up around a point is a guess the user must know about.

`connection` is where the farm meets the grid, and every cable runs to it. `homes` adds homes the map may lack, `keep` adds areas no turbine may stand on (each three corners or more, areas parted by |). `turbines` places the turbines by hand, for a layout that already exists: the tool then works out its energy and cost and does not search.

Send grid.mw (the size of the connection), land.home (the distance to homes, which only the user or their planning authority knows) and money.price (the price of the energy) with every new site: Optimise asks for them if they are missing. wind.v is the average wind speed at the height wind.h, from a mast or a wind atlas. Without it the tool has only open reanalysis data, and shows energy as a range a third either way.

goal.kind=set finds the best layout for the MW in goal.mw (the connection's MW when it is left out); goal.kind=most finds the most MW whose net present cost stays under goal.limit (US$ million, 0 by default). tech.type is the turbine and tech.all=true tries every one in the list. hubs.opt=true searches the hub height between hubs.lo and hubs.hi, left out for all the tip limit allows; hubs.opt=false holds hubs.at.

The unit costs money.rotor, money.nacelle, money.tower, money.base, money.erect, money.transport and money.pad are for one 3.3 MW turbine with a 148 m rotor and a 100 m tower, and other sizes are scaled from them. tech.price.<turbine id> replaces the rotor and the nacelle of one turbine with a quoted price, for example tech.price.nrel-5.5-175=3200000.

When the link opens, the search starts by itself if the design has everything it needs and has no layout for these inputs yet. It takes from half a minute to a few minutes, and the best designs are then listed. run=0 opens the design without searching.

JSON
`json=<design>` changes any part of the design, or replaces it whole, in the form Save writes. Send only what a key cannot carry. An object is merged into the design, and a list replaces the one there:

- Revenue lines besides the energy price: {"money":{"lines":[{"name":"Capacity credit","type":"mwyr","amt":60000,"of":"grid","part":40,"from":1,"to":10,"change":0,"on":true}]}}. type is mwh (US$ per MWh), mwyr (US$ per MW a year), mwup (US$ per MW once), share (% of the building cost, once) or sum (US$ a year). of is farm or grid, and part the share credited in %, both for mwyr.
- Parts replaced during the farm's life: {"money":{"parts":[{"year":15,"usd":9000000}]}}.
- Wind by direction, clockwise from north and evenly spaced: {"wind":{"table":{"h":100,"rows":[{"f":8,"v":7.1,"k":2.1},{"f":12,"v":8.0,"k":2.2},...]}}}, usually twelve rows. h is the height in m, f the share of the time in %, v the average speed in m/s and k the Weibull shape. It takes the place of the open record.
- A turbine of the user's own: {"tech":{"type":"own-a","own":[{"id":"own-a","name":"5 MW, 160 m rotor","mw":5,"rotor":160,"v":[0,1,2,3,...],"kw":[0,0,0,45,...],"ct":[0,0,0,0.85,...],"mine":true}]}}, with v in m/s from 0 past the speed it stops at, in even steps, kw its power and ct its thrust coefficient. Give it only from a published curve.

A whole design has rings (areas of [x, y] in metres, UTM) and at ([latitude, longitude] of the place). Prefer boundary and connection, which take latitude and longitude.

QUICK START FIGURES (what each qs sets, as a link would carry them)
A heading line holds what all the Quick Starts under it share; each Quick Start's own line holds the
rest.

collgar: Collgar (Merredin, Western Australia). Sets: grid.mw 200, land.home 1000, hubs.lo 100, hubs.at 145, wind.v 7.6, earth.on true, money.price 60.
warradarge: Warradarge (Warradarge, Western Australia). Sets: grid.mw 183.6, grid.kv 330, land.home 1000, tech.type v136-3.6, hubs.opt false, hubs.at 84, tip 160, money.price 60.
iea36: IEA case (Made-up site). Sets: grid.mw 120.6, grid.kv 132, land.home 0, tech.type iea-3.35-130, hubs.opt false, hubs.at 110, near 2, money.price 60, money.road 0, money.cable 0, loss.run 0, loss.elec 0, loss.blade 0, loss.curve 0, loss.stop 0.

REFERENCE: KEYS

[The farm]
name: Name. Text, 80 characters at most. Empty by default.
place: Place. Text, 80 characters at most. Empty by default.

[Grid connection]
grid.mw: Grid connection. Number, 0.1 to 5000 MW. Empty by default.
grid.kv: Grid voltage. Number, 1 to 800 kV. Default 220.

[Goal]
goal.kind: Goal. One of set (best cost at a set MW), most (most MW that pays). Default set.
goal.mw: Turbines, MW. Number, 0.1 to 5000 MW. Empty by default.
goal.limit: Net cost at most. Number, -100000 to 100000 US$ million. Default 0.

[Land and what turbines keep away from]
land.home: Distance to homes. Number, 0 to 20000 m, or tip heights. Empty by default.
land.by: Distance to homes counted in. One of m (metres), tip (tip heights). Default m.
land.road: Distance to roads. Number, 0 to 5000 m. Default 250.
land.line: Distance to power lines. Number, 0 to 5000 m. Default 250.
land.rail: Distance to the railway. Number, 0 to 5000 m. Default 250.
land.steep: Steepest ground. Number, 1 to 100 %. Default 15.
land.homes: Homes on the map. true or false. Default true.
land.nature: Reserve, trees and scrub kept clear. true or false. Default true.
land.there: Wakes of turbines already there. true or false. Default false.

[Turbine]
tech.type: Turbine. One of nrel-3.3-148 (3.3 MW, 148 m rotor), nrel-4-150 (4 MW, 150 m rotor), nrel-5.5-175 (5.5 MW, 175 m rotor), nrel-6-170 (6 MW, 170 m rotor). Default nrel-5.5-175.
tech.all: Try every turbine. true or false. Default false.

[Hub height]
hubs.opt: Optimise the hub height. true or false. Default true.
hubs.lo: Hub height, lowest. Number, 40 to 250 m. Empty by default.
hubs.hi: Hub height, highest. Number, 40 to 250 m. Empty by default.
hubs.at: Hub height. Number, 40 to 250 m. Default 130.
hubs.two: Two hub heights. true or false. Default false.
tip: Highest tip. Number, 30 to 500 m. Default 250.
clear: Lowest blade. Number, 0 to 200 m. Default 12.

[Between turbines]
near: Keep apart. Number, 2 to 20 rotors. Default 3.
along: Keep apart along the wind. Number, 0 to 30 rotors. Default 0.
rows: Straight rows. true or false. Default false.

[Wind]
wind.v: Average speed. Number, 2 to 15 m/s. Empty by default.
wind.h: Measured at. Number, 5 to 200 m. Default 80.
wind.shear: Rise with height. Number, 0 to 0.6. Empty by default.
wind.ti: Turbulence. Number, 0.03 to 0.3. Default 0.1.
wind.rho: Air density. Number, 0.7 to 1.5 kg/m³. Empty by default.

[Battery]
battery.mode: Battery. One of none, set, best. Default none.
battery.mw: Battery power. Number, 0.1 to 5000 MW. Default 50.
battery.h: Battery runs for. Number, 0.25 to 24 h. Default 4.
battery.usd: Battery cost. Number, 0 to 5000 US$/kWh. Default 334.
battery.eff: Battery round trip. Number, 10 to 100 %. Default 85.
battery.upkeep: Battery upkeep. Number, 0 to 50 % a year. Default 2.5.
battery.renewYear: Battery renewed every. Number, 1 to 100 years. Default 15.
battery.renew: Battery renewal, share of its cost. Number, 0 to 100 %. Default 50.

[Roads]
road.w: Road width. Number, 2 to 30 m. Default 5.
road.climb: Steepest road. Number, 1 to 30 %. Default 14.
road.tilt: Tilt across a road. Number, 0 to 10 °. Default 2.
road.bend: Tightest bend. Number, 5 to 500 m. Default 40.

[Cable]
cable.cap: A cable takes. Number, 1 to 500 MW. Default 33.
cable.kv: Cable voltage. Number, 1 to 132 kV. Default 33.

[Crane pads]
pad.l: Pad length. Number, 5 to 300 m. Default 60.
pad.w: Pad width. Number, 5 to 300 m. Default 40.
pad.slope: Pad slope. Number, 0 to 10 %. Default 1.

[Foundations]
base.w: Foundation width. Number, 1 to 60 m. Default 24.
base.d: Foundation depth. Number, 0.5 to 20 m. Default 3.

[Cut and fill]
earth.on: Optimise the cut and fill. true or false. Default false.
earth.dig: Cut and fill. Number, 0 to 1000 US$/m³. Default 11.9.
earth.bring: Soil brought in. Number, 0 to 1000 US$/m³. Default 52.
earth.take: Soil taken away. Number, 0 to 1000 US$/m³. Default 17.9.
earth.top: Topsoil. Number, 0 to 100 US$/m². Default 0.62.
earth.keep: Soil kept after compacting. Number, 0.3 to 1.3. Default 0.9.
earth.batter: Sides, 1 in. Number, 0.5 to 10. Default 4.

[Money]
money.price: Energy price, day. Number, 0 to 1000 US$/MWh. Empty by default.
money.eve: Energy price, 5 to 9 pm. Number, 0 to 5000 US$/MWh. Empty by default.
money.priceOn: Energy price counted. true or false. Default true.
money.priceFrom: Energy price from year. Number, 1 to 100. Default 1.
money.priceTo: Energy price to year. Number, 1 to 100. Empty by default.
money.priceChange: Energy price, yearly change. Number, -20 to 20 %. Default 0.
money.life: Life. Number, 1 to 60 years. Default 30.
money.disc: Discount. Number, 0 to 40 %. Default 7.
money.fade: Fade. Number, 0 to 10 % a year. Default 0.
money.upkeep: Upkeep. Number, 0 to 500000 US$/MW a year. Default 43000.
money.rent: Land rent. Number, 0 to 1000000000 US$ a year. Empty by default.
money.grid: Grid connection cost. Number, 0 to 10000000000 US$. Empty by default.
money.close: Closing down. Number, 0 to 10000000000 US$. Empty by default.
money.rotor: Rotor. Number, 0 to 100000000 US$. Default 1112000.
money.nacelle: Nacelle. Number, 0 to 100000000 US$. Default 1574000.
money.tower: Tower. Number, 0 to 100000000 US$. Default 911000.
money.base: Foundation. Number, 0 to 100000000 US$. Default 396000.
money.erect: Putting it up. Number, 0 to 100000000 US$. Default 330000.
money.transport: Transport, finance. Number, 0 to 100000000 US$. Default 1779000.
money.pad: Pad and transformer. Number, 0 to 10000000 US$. Default 310000.
money.road: Road. Number, 0 to 100000 US$/m. Default 200.
money.cable: Cable. Number, 0 to 100000 US$/m. Default 120.

[Losses besides wakes]
loss.run: Loss, standing still. Number, 0 to 60 %. Default 6.
loss.elec: Loss, electrical. Number, 0 to 60 %. Default 2.
loss.blade: Loss, dirty blades. Number, 0 to 60 %. Default 2.1.
loss.curve: Loss, below the curve. Number, 0 to 60 %. Default 2.
loss.stop: Loss, told to stop. Number, 0 to 60 %. Default 1.5.
loss.past: Loss, against the promise. Number, 0 to 60 %. Default 0.

[How sure the energy is (one standard deviation)]
unc.wind: Uncertainty, measured wind speed. Number, 0 to 60 %. Empty by default.
unc.years: Uncertainty, good and poor years. Number, 0 to 60 %. Empty by default.
unc.height: Uncertainty, wind rising with height. Number, 0 to 60 %. Empty by default.
unc.site: Uncertainty, wind across the site. Number, 0 to 60 %. Empty by default.
unc.wake: Uncertainty, wakes. Number, 0 to 60 %. Empty by default.
unc.loss: Uncertainty, power curve and other losses. Number, 0 to 60 %. Empty by default.

[Drawings]
sheet.title: Drawing title. Text, 80 characters at most. Default Wind farm layout.
sheet.project: Project. Text, 80 characters at most. Empty by default.
sheet.site: Site. Text, 80 characters at most. Empty by default.
sheet.no: Drawing number. Text, 40 characters at most. Default WF-GA-001.
sheet.rev: Revision. Text, 8 characters at most. Default A.
sheet.by: Designed. Text, 40 characters at most. Empty by default.
sheet.chk: Checked. Text, 40 characters at most. Empty by default.
sheet.date: Date. Text, 10 characters at most. YYYY-MM-DD, today by default.
sheet.size: Sheet. One of auto, A0, A1, A2, A3. Default auto.
sheet.std: Drawing standard. One of iso (ISO), iec (IEC), ansi (ANSI). Default iso.
sheet.scale: Scale, 1 to. One of 1000, 2000, 2500, 5000, 10000, 20000, 25000, 50000, 100000, auto. Default auto.
sheet.contour: Heights every, m. One of 1, 2, 5, 10, 20, auto, 0.5. Default auto.
sheet.status: Status. One of CONCEPT, PRELIMINARY. Default CONCEPT.

Generated by _ref/agent-doc.mjs from the page and its agent-notes.md.
