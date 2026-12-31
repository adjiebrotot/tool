Transmission Line Optimal Router: use this tool with an AI assistant
https://tool.adjiebrotots.com/transmission-line-router/

This is the full reference for one page of the skill brotools-transmission-line-router: read SKILL.md first.

For people: Install this tool's skill in your AI assistant (Claude, ChatGPT, Grok and others) and
ask your question. It replies with a link that opens this tool on your scenario and lists what it
assumed, and the tool works out the answer. The rest of this file is written for the assistant.

WHAT THIS TOOL DECIDES
The least-cost route for a new overhead power line between two points (usually two substations),
over OpenStreetMap land use and the slope of the ground: each land type costs its building cost
times a factor (and times a terrain factor on rolling, hilly and mountainous ground) plus its price
times the easement width, some land and ground that is too steep are avoided (crossed only where
nothing goes round it, drawn red on the map and priced as built), and every angle point costs extra.
It gives the route's length, cost, angle points and a cost breakdown by land type (construction,
slope, easement and angle points) against the straight line. With towersOn it also places the
towers: the cheapest sites and heights that keep the conductor's clearance over the ground and each
tower's wind and weight spans, with the tower count by type, the spans, the lowest clearance, a
profile, a tower schedule and any limit no line could keep.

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
https://tool.adjiebrotots.com/transmission-line-router/#load&v=1&qs=<quick start>&<key>=<value>&...&why.<key>=<your reason>&note=<one line>
- After #load come key=value pairs joined by &. Percent-encode each value (a space is %20, & is %26,
  # is %23, + is %2B).
- v=1 is the format version. qs=<key> starts from that Quick Start; without it the tool starts from
  its defaults.
- Then each key in the link is set, in the units its label shows on screen. maxSlope=40 means 40%,
  not 0.4. Write numbers plainly (800000, 6.5): a field also takes $, thousands commas and a
  trailing %, but inside a list a comma separates the items, so never put one in a number there. A
  checkbox takes true or false. A select or a choice takes the value listed, or its visible label.
- Anything the link does not name keeps the value it started from, so send only what differs.
- why.<key>=<text>: your reason for that value, shown to the user beside it (200 characters at
  most). note=<text>: one line shown above the list, for example the place and the date.
- A number outside a field's range is pulled into range and the user is told; a key the tool does
  not know is skipped and listed. Never use the keys s, open or embed.

EXAMPLE
Request: Using tool.adjiebrotots.com/transmission-line-router, route a new 132 kV line from
Bayswater Substation to Singleton substation. Land there is about A$3 a square metre for the
easement.
A reply in that form:
Assumptions:
1. Ends: Bayswater Substation at -32.39912, 150.94525 and Singleton substation at -32.53131,
   151.07635.
2. Currency: Australian dollars, shown as $. Building cost: $1,200,000 a km on open land for a 132
   kV single circuit, a typical figure, not a quote.
3. Easement: 40 m wide; open land and farmland at $3 a square metre, the user's figure. Other land
   keeps the page's prices.
4. Slope: from the ground's elevation; building ×1.2 on rolling ground from 8%, ×1.35 on hilly from
   15%, ×1.5 on mountainous from 25%, and ground steeper than 40% avoided.
5. From the page's start: the corridor is 4 km either side, an angle point costs $100,000, buildings
   keep 15 m of clearance, and houses, airports, military land, nature reserves and buildings are
   avoided outside 300 m of each end (crossed only where nothing goes round).
https://tool.adjiebrotots.com/transmission-line-router/#load&v=1&start=-32.39912,%20150.94525&finish=-32.53131,%20151.07635&currency=$&why.currency=Australian%20dollars,%20shown%20with%20the%20dollar%20sign&buildCost=1200000&why.buildCost=A%20typical%20132%20kV%20single%20circuit%20in%20New%20South%20Wales,%20without%20land&row=40&why.row=A%20common%20easement%20width%20for%20132%20kV&prc_open=3&why.prc_open=The%20user%27s%20figure%20for%20the%20easement%20on%20open%20land&prc_crop=3&why.prc_crop=Farmland,%20taken%20at%20the%20user%27s%20figure%20too&corridor=4&why.corridor=The%20Hunter%20Valley%20Quick%20Start%27s%20corridor,%20which%20leaves%20room%20round%20the%20mines&note=Bayswater%20to%20Singleton,%20132%20kV,%20December%202026
```
https://tool.adjiebrotots.com/transmission-line-router/#load&v=1&start=-32.39912,%20150.94525&finish=-32.53131,%20151.07635&currency=$&why.currency=Australian%20dollars,%20shown%20with%20the%20dollar%20sign&buildCost=1200000&why.buildCost=A%20typical%20132%20kV%20single%20circuit%20in%20New%20South%20Wales,%20without%20land&row=40&why.row=A%20common%20easement%20width%20for%20132%20kV&prc_open=3&why.prc_open=The%20user%27s%20figure%20for%20the%20easement%20on%20open%20land&prc_crop=3&why.prc_crop=Farmland,%20taken%20at%20the%20user%27s%20figure%20too&corridor=4&why.corridor=The%20Hunter%20Valley%20Quick%20Start%27s%20corridor,%20which%20leaves%20room%20round%20the%20mines&note=Bayswater%20to%20Singleton,%20132%20kV,%20December%202026
```
Open the link to see the result.

QUICK STARTS (qs)
Three real pairs of substations, each with its own baked map data so it solves without a download:
Bunbury (Picton Substation to Kemerton Terminal, Western Australia, 23 km), Hunter Valley (Bayswater
Substation to Singleton substation, New South Wales, 19 km) and West Java (GITET Saguling to Gardu
Induk Padalarang Baru, 15 km). Each sets the ends, the corridor, the approach zone and the
clearance. Bunbury and Hunter Valley keep the page's costs in dollars; West Java is in rupiah
(currency Rp), every cost and land price the page's default times 16,000: a building cost of
Rp16,000,000,000 a km and an angle point of Rp1,600,000,000 (twCost and twAvoidWire too:
Rp1,064,000,000 and Rp320,000,000). With any other pair of ends in rupiah, send twCost and
twAvoidWire in rupiah as well when towersOn is true. Send the user's own costs after qs when they
give them.
Use one only when the user asks about that place or wants an example; otherwise leave qs out and
send start, finish and the user's costs. Ends inside a Quick Start's area use its baked data;
anywhere else the tool downloads the land use from OpenStreetMap, which takes from a few seconds to
a minute or two for a long line.
qs takes one of: bunbury, hunter, java.

FIELDS (key: label on the page)
Most important: start, finish, buildCost, row, bendCost, corridor, clearance, approach, slope,
maxSlope, currency, towersOn.

[Route: Ends]
start: AStart  (most important)
  Text. Default -33.35077, 115.70126.
  Where the line starts, usually a substation. Write "latitude, longitude" in decimal degrees
  (-32.39912, 150.94525) when you know the place well enough; otherwise the place's name as
  OpenStreetMap knows it (Picton Substation, Bayswater Substation), which the tool searches when the
  route is found and shows under the field. Never guess a coordinate you are unsure of: a name the
  user can check is better.
finish: BFinish  (most important)
  Text. Default -33.15301, 115.76628.
  Where the line ends, in the same form as start. The two ends must be at least 50 m apart.

[Route: Search]
corridor: Corridor width  (most important)
  Slider (km). 0.5 to 15. Default 3.
  How far either side of the straight line the route may stray, in km. 3 suits most lines up to
  about 30 km; raise it where the land between is crowded and a detour is likely, lower it to keep a
  long line's download small. The land use for the whole corridor is fetched from OpenStreetMap: up
  to 8,000 km² in one download, a longer line in up to 12 parts along it, 60,000 km² at most (Perth
  to Kalgoorlie, 550 km, takes about a minute). With firstPass at auto, the corridor runs either
  side of each section of the first pass's path instead of the straight line.
  Tip on the page: How far either side of the straight line the route may stray. A wider corridor
  finds detours a narrow one cannot, and takes longer.
cell: Grid cell
  One of: 0 (Auto), 5 m, 10 m, 15 m, 20 m, 25 m, 30 m, 40 m, 50 m, 75 m, 100 m, 150 m, 200 m.
  Default 0.
  The grid cell in metres, or 0 for Auto (the finest that keeps the corridor near two million
  cells). Leave it at 0 unless the user asks.
  Tip on the page: The side of each square the land is cut into. Auto picks the finest that keeps
  the corridor near two million cells.
moves: Angle resolution
  One of: 1 (45°), 2 (26.6°), 3 (18.4°). Default 2.
  The angle resolution, set by how many directions a step may take: 1 is 8 directions (45°), 2 is 16
  (26.6°, the default), 3 is 32 (18.4°). Leave it at 2 unless the user asks.
  Tip on the page: 26.6°: 16 ways, adding the knight’s moves (two across, one up), so no turn step
  is coarser than 26.6°. pyorps’s default.
firstPass: First pass round sea and parks
  One of: auto (Auto), off (Off). Default auto.
  How a line over 60 km is searched. auto (the default) first finds a path round the sea, large
  lakes and avoided national parks on cells a few km wide, then searches in detail along that path
  in straight sections, corridor either side of each; this is what lets Perth to Sydney route round
  the Great Australian Bight. When a section has to cross avoided land the first pass did not know,
  it learns that land from the section and searches again, up to three tries. off searches one
  corridor along the straight line, where the sea counts as open land. Lines up to 60 km and Quick
  Starts search one corridor either way. Leave it at auto unless the user asks.
  Tip on the page: Auto: on a line over 60 km, a quick coarse search first finds a way round the
  sea, large lakes and national parks, and the detailed search follows it.
approach: Approach zone  (most important)
  Number (m after it). 0 to 3,000, step 1. Default 300.
  The radius in metres round each end inside which avoided land is crossed freely, at its own cost,
  so a line can leave a substation in an industrial estate or beside houses. 300 to 500 is typical;
  raise it if the route crosses avoided land near an end.
  Tip on the page: Within this distance of each end, avoided land is crossed freely, so a line can
  reach a substation that stands in a town.

[Land: Ground]
slope: Slope  (most important)
  One of: on (From elevation), off (Flat). Default on.
  on (the default) reads the height of the ground from AWS Terrain Tiles (about 30 m a pixel; baked
  into the Quick Starts) and raises the building cost on steep ground; off treats the ground as
  flat. Leave it on unless the user asks for flat ground.
  Tip on the page: From elevation: ground heights from AWS Terrain Tiles, about 30 m a pixel, so
  steep ground costs more to build on.
slopeRolling: Flat ground: up to this slope, where rolling ground starts
  Number (% after it). 0 to 200, step 1. Default 8.
  The slope in percent (rise over run) where rolling terrain starts, 8 by default (4.6°). Ground
  below it is flat, at factor 1. Each terrain class runs from its own slope up to the next class's;
  a class that does not start above the one before is left out.
slopeHilly: Rolling ground: up to this slope, where hilly ground starts
  Number (% after it). 0 to 200, step 1. Default 15.
  The slope in percent where hilly terrain starts, 15 by default (8.5°).
factorRolling: Rolling ground: build factor
  Number (× after it). 0 to 20, step 0.05. Default 1.2.
  The building cost on rolling terrain as a multiple of flat ground, 1.2 by default (ESMAP's
  planning model uses 1.2 for difficult terrain). It multiplies the land type's own factor; the land
  price is not changed. Change a terrain factor only for a reason the user gives (their contractor's
  rates, no access roads).
slopeMountain: Hilly ground: up to this slope, where mountainous ground starts
  Number (% after it). 0 to 200, step 1. Default 25.
  The slope in percent where mountainous terrain starts, 25 by default (14°). It runs up to
  maxSlope.
factorHilly: Hilly ground: build factor
  Number (× after it). 0 to 20, step 0.05. Default 1.35.
  The building cost on hilly terrain as a multiple of flat ground, 1.35 by default.
maxSlope: Mountainous ground: up to this slope, where ground is too steep; 0 for no limit  (most important)
  Number (% after it). 0 to 200, step 1. Default 40.
  Too steep: the steepest ground the route may cross, in percent (rise over run); steeper ground is
  avoided outside the approach zone (crossed only where nothing goes round it, like avoided land).
  40 (about 22°) by default, pyorps's limit for overhead lines; 0 sets no limit. Raise it, or set 0,
  if the route in mountains crosses ground over it.
factorMountain: Mountainous ground: build factor
  Number (× after it). 0 to 20, step 0.05. Default 1.5.
  The building cost on mountainous terrain as a multiple of flat ground, 1.5 by default (ESMAP's
  figure for mountainous terrain).

[Land: Land types]
avd_open: Avoid open land
  Checkbox: true or false. Default false.
  Whether the route avoids open land (true or false); the same for every land key. By default
  residential, special, protected and building are avoided (true) and every other land is not.
  Avoided land is crossed at its own cost inside the approach zone; elsewhere only where nothing in
  the corridor goes round it, drawn red on the map; the estimated cost prices it as built.
fac_open: Open land: build factor
  Number. 0 to 20, step 0.05. Default 1.
  Build factor on open land and land with nothing mapped: what building a metre costs there as a
  multiple of buildCost. The 18 land keys are open, crop, forest, wetland, rock (bare rock), scree,
  sand, industrial, water, residential, special (airports, military, cemeteries, golf courses),
  protected (nature reserves and national parks), minorroad, majorroad, railway, river, powerline
  (beside an existing line) and building; each has a fac_, a prc_ and an avd_ field, and each but
  building a clr_ field. Change a factor only for a reason the user gives (difficult ground, a
  cheaper corridor beside an existing line).
prc_open: Open land: land price a square metre
  Number ($ before it). 0 to 1,000,000. Default 3.
  The price of land a square metre on open land, in the chosen currency; the same for every land key
  (prc_crop, prc_forest ...). The defaults are placeholders that rank the land; set the user's own
  land prices where they give them, as the price of the easement (often a share of the freehold
  value).
clr_open: Open land: clearance kept round it, in metres
  Number (m after it). 0 to 500, step 5. Default blank.
  The margin kept round open land while it is avoided, in metres (0 to 500, 0 by default: none); the
  same for every land key but building, whose clearance is the clearance field (clr_forest,
  clr_railway, clr_water ...). The strip within this distance of the land's edge is avoided like the
  land itself. It counts only with avd_<land>=true: land that is not avoided keeps no clearance (the
  page shows the field only on an avoided row), so send both. Set one only where the user asks for a
  margin (50 m from a nature reserve, 30 m from a railway).
avd_crop: Avoid orchards and plantations
  Checkbox: true or false. Default false.
fac_crop: Orchards and plantations: build factor
  Number. 0 to 20, step 0.05. Default 1.1.
prc_crop: Orchards and plantations: land price a square metre
  Number ($ before it). 0 to 1,000,000. Default 6.
clr_crop: Orchards and plantations: clearance kept round it, in metres
  Number (m after it). 0 to 500, step 5. Default blank.
avd_forest: Avoid forest
  Checkbox: true or false. Default false.
fac_forest: Forest: build factor
  Number. 0 to 20, step 0.05. Default 1.5.
prc_forest: Forest: land price a square metre
  Number ($ before it). 0 to 1,000,000. Default 2.
clr_forest: Forest: clearance kept round it, in metres
  Number (m after it). 0 to 500, step 5. Default blank.
avd_wetland: Avoid wetland
  Checkbox: true or false. Default false.
fac_wetland: Wetland: build factor
  Number. 0 to 20, step 0.05. Default 2.
prc_wetland: Wetland: land price a square metre
  Number ($ before it). 0 to 1,000,000. Default 1.
clr_wetland: Wetland: clearance kept round it, in metres
  Number (m after it). 0 to 500, step 5. Default blank.
avd_rock: Avoid bare rock
  Checkbox: true or false. Default false.
fac_rock: Bare rock: build factor
  Number. 0 to 20, step 0.05. Default 1.3.
prc_rock: Bare rock: land price a square metre
  Number ($ before it). 0 to 1,000,000. Default 1.
clr_rock: Bare rock: clearance kept round it, in metres
  Number (m after it). 0 to 500, step 5. Default blank.
avd_scree: Avoid scree
  Checkbox: true or false. Default false.
fac_scree: Scree: build factor
  Number. 0 to 20, step 0.05. Default 1.5.
prc_scree: Scree: land price a square metre
  Number ($ before it). 0 to 1,000,000. Default 1.
clr_scree: Scree: clearance kept round it, in metres
  Number (m after it). 0 to 500, step 5. Default blank.
avd_sand: Avoid sand
  Checkbox: true or false. Default false.
fac_sand: Sand: build factor
  Number. 0 to 20, step 0.05. Default 1.2.
prc_sand: Sand: land price a square metre
  Number ($ before it). 0 to 1,000,000. Default 2.
clr_sand: Sand: clearance kept round it, in metres
  Number (m after it). 0 to 500, step 5. Default blank.
avd_industrial: Avoid industrial and commercial
  Checkbox: true or false. Default false.
fac_industrial: Industrial and commercial: build factor
  Number. 0 to 20, step 0.05. Default 1.3.
prc_industrial: Industrial and commercial: land price a square metre
  Number ($ before it). 0 to 1,000,000. Default 40.
clr_industrial: Industrial and commercial: clearance kept round it, in metres
  Number (m after it). 0 to 500, step 5. Default blank.
avd_water: Avoid lakes and rivers
  Checkbox: true or false. Default false.
fac_water: Lakes and rivers: build factor
  Number. 0 to 20, step 0.05. Default 2.5.
prc_water: Lakes and rivers: land price a square metre
  Number ($ before it). 0 to 1,000,000. Default 0.
clr_water: Lakes and rivers: clearance kept round it, in metres
  Number (m after it). 0 to 500, step 5. Default blank.
avd_residential: Avoid residential
  Checkbox: true or false. Default true.
fac_residential: Residential: build factor
  Number. 0 to 20, step 0.05. Default 1.5.
prc_residential: Residential: land price a square metre
  Number ($ before it). 0 to 1,000,000. Default 60.
clr_residential: Residential: clearance kept round it, in metres
  Number (m after it). 0 to 500, step 5. Default blank.
avd_special: Avoid airports, military, cemeteries
  Checkbox: true or false. Default true.
fac_special: Airports, military, cemeteries: build factor
  Number. 0 to 20, step 0.05. Default 2.
prc_special: Airports, military, cemeteries: land price a square metre
  Number ($ before it). 0 to 1,000,000. Default 20.
clr_special: Airports, military, cemeteries: clearance kept round it, in metres
  Number (m after it). 0 to 500, step 5. Default blank.
avd_protected: Avoid nature reserves
  Checkbox: true or false. Default true.
fac_protected: Nature reserves: build factor
  Number. 0 to 20, step 0.05. Default 2.
prc_protected: Nature reserves: land price a square metre
  Number ($ before it). 0 to 1,000,000. Default 5.
clr_protected: Nature reserves: clearance kept round it, in metres
  Number (m after it). 0 to 500, step 5. Default blank.
avd_minorroad: Avoid minor roads
  Checkbox: true or false. Default false.
fac_minorroad: Minor roads: build factor
  Number. 0 to 20, step 0.05. Default 1.1.
prc_minorroad: Minor roads: land price a square metre
  Number ($ before it). 0 to 1,000,000. Default 5.
clr_minorroad: Minor roads: clearance kept round it, in metres
  Number (m after it). 0 to 500, step 5. Default blank.
avd_majorroad: Avoid major roads
  Checkbox: true or false. Default false.
fac_majorroad: Major roads: build factor
  Number. 0 to 20, step 0.05. Default 1.3.
prc_majorroad: Major roads: land price a square metre
  Number ($ before it). 0 to 1,000,000. Default 10.
clr_majorroad: Major roads: clearance kept round it, in metres
  Number (m after it). 0 to 500, step 5. Default blank.
avd_railway: Avoid railways
  Checkbox: true or false. Default false.
fac_railway: Railways: build factor
  Number. 0 to 20, step 0.05. Default 1.6.
prc_railway: Railways: land price a square metre
  Number ($ before it). 0 to 1,000,000. Default 10.
clr_railway: Railways: clearance kept round it, in metres
  Number (m after it). 0 to 500, step 5. Default blank.
avd_river: Avoid river channels
  Checkbox: true or false. Default false.
fac_river: River channels: build factor
  Number. 0 to 20, step 0.05. Default 2.5.
prc_river: River channels: land price a square metre
  Number ($ before it). 0 to 1,000,000. Default 0.
clr_river: River channels: clearance kept round it, in metres
  Number (m after it). 0 to 500, step 5. Default blank.
avd_powerline: Avoid existing power lines
  Checkbox: true or false. Default false.
fac_powerline: Existing power lines: build factor
  Number. 0 to 20, step 0.05. Default 0.9.
prc_powerline: Existing power lines: land price a square metre
  Number ($ before it). 0 to 1,000,000. Default 1.
clr_powerline: Existing power lines: clearance kept round it, in metres
  Number (m after it). 0 to 500, step 5. Default blank.
avd_building: Avoid buildings
  Checkbox: true or false. Default true.
fac_building: Buildings: build factor
  Number. 0 to 20, step 0.05. Default 1.5.
prc_building: Buildings: land price a square metre
  Number ($ before it). 0 to 1,000,000. Default 60.
clearance: Buildings: clearance kept round it, in metres  (most important)
  Number (m after it). 0 to 500, step 5. Default 15.
  The distance in metres the line must keep from any building. It grows every building by this much
  on every side; 15 to 30 is typical. A large clearance can close every gap in a town. It is the
  building row's clearance and counts only while avd_building is true; every other land type has its
  own, clr_<land>.

[Costs]
currency: Currency Symbol  (most important)
  One of: $ Dollar, € Euro, £ Pound, ¥ Yen / Yuan, ₹ Rupee (India), Rs Rupee (Pakistan, Sri Lanka),
  Rp Rupiah, RM Ringgit, ₱ Peso (Philippines), ฿ Baht, ₫ Dong, ₩ Won, CHF Swiss Franc, Dh Dirham
  (UAE), kr Krona / Krone, zł Złoty, ₺ Lira, ₽ Ruble, ₪ Shekel, R Rand, R$ Real, ₦ Naira, ₿ Bitcoin.
  Default $.
  The currency symbol shown with every amount. All amounts are in this currency; nothing is
  converted.

[Costs: Line]
buildCost: Construction cost  (most important)
  Number ($ before it, /km after it). 0 to 1,000,000,000,000. Default 1,000,000.
  The cost to build a km of line on open land, in the chosen currency, without land: towers,
  foundations, conductors, stringing. A 132 kV single circuit is often 0.5 to 1.5 million US dollars
  a km, 275 to 400 kV double circuits 2 to 4 million; use a figure for the user's voltage, country
  and year and say where it comes from in why.buildCost.
  Tip on the page: A kilometre of line on open, flat land: towers, conductor and building it. Land
  and slope factors multiply it.
row: Easement width  (most important)
  Number (m after it). 0 to 200, step 1. Default 40.
  The easement width in metres, the strip of land bought or leased under the line. Typical: 30 to 40
  for 132 kV, 50 to 70 for 275 to 330 kV, 60 to 80 for 400 to 500 kV, or the width the user's
  utility uses.
  Tip on the page: The strip of land the line needs, its right of way. The land a metre of line
  takes is this width times one metre.
bendCost: Cost of an angle point  (most important)
  Number ($ before it). 0 to 1,000,000,000,000. Default 100,000.
  What an angle point (a tower that turns the line) costs over a straight tower, in the chosen
  currency. 50,000 to 300,000 US dollars is typical; it decides how many bends the route keeps.
  Tip on the page: What an angle tower costs over a straight-line tower. The route keeps a bend only
  where it saves more than this.

[Towers]
towersOn: Also optimise tower placement  (most important)
  Checkbox: true or false. Default false.
  Also optimise tower placement, false by default. true places a tower at both ends, at every angle
  point and wherever else the line needs one, moves angle points where the line with its towers
  comes out cheaper, and splits the cost into wires, easement and towers (buildCost already includes
  the towers). Set it when the user asks how many towers, how tall, what spans or what clearance.
  The ground's height comes from elevation of about 30 m a pixel, even with slope off: say that it
  suits tower counts and cost, not final tower heights. The tw fields below count only while it is
  true; their defaults are planning figures for one 132 kV family with ACSR Drake conductor, so
  change them for another voltage or conductor, or say that they were kept.

[Towers: Clearance]
twClear: Over the ground
  Number (m after it). 3 to 30, step 0.1. Default 7.5.
  The clearance the conductor must keep over the ground at its hottest, in metres. 7.5 by default
  for 132 kV; a higher voltage needs more. Use the user's own standard where they name it.
  Tip on the page: From the conductor at its hottest down to the ground.
twMargin: Margin
  Number (m after it). 0 to 20, step 0.5. Default 4.
  Metres added to twClear for the error in the elevation data, 4 by default. Lower it only where the
  user has better ground data.
  Tip on the page: Added to the clearance for the error in 30 m elevation data.

[Towers: Conductor]
twWeight: Weight
  Number (N/m after it). 1 to 100, step 0.01. Default 15.97.
  The weight of a metre of conductor in N/m, 15.97 by default (ACSR Drake). Multiply kg/m by 9.81.
  twWeight, twArea, twModulus, twExpansion and twStrength describe one conductor: change them
  together.
  Tip on the page: Of a metre of conductor, without ice or wind.
twArea: Area
  Number (mm² after it). 20 to 2,500, step 0.1. Default 468.6.
  The conductor's whole cross-section in mm², steel core included, 468.6 by default.
  Tip on the page: The whole cross-section, steel core included.
twModulus: Modulus
  Number (GPa after it). 30 to 220, step 0.1. Default 69.6.
  The conductor's final modulus of elasticity in GPa, 69.6 by default.
  Tip on the page: Final modulus of elasticity of the whole conductor.
twExpansion: Expansion
  Number (10⁻⁶/°C after it). 5 to 30, step 0.1. Default 18.8.
  The conductor's linear thermal expansion in millionths per °C, 18.8 by default.
  Tip on the page: Linear thermal expansion of the whole conductor.
twStrength: Strength
  Number (kN after it). 5 to 1,000, step 0.1. Default 140.1.
  The conductor's rated breaking strength in kN, 140.1 by default.
  Tip on the page: Rated breaking strength.
twEveryday: Everyday tension
  Number (% after it). 5 to 40, step 1. Default 20.
  The everyday tension at 15 °C, in percent of twStrength, 20 by default.
  Tip on the page: Share of the strength the conductor is strung to, at 15 °C.
twHot: Hottest
  Number (°C after it). 20 to 250, step 1. Default 75.
  The hottest the conductor gets in °C, which sets the sag, 75 by default: the line's design
  temperature.
  Tip on the page: Sets the sag, so the clearance.
twCold: Coldest
  Number (°C after it). -60 to 15, step 1. Default 0.
  The coldest the conductor gets in °C, 0 by default. It sets the uplift on a tower in a dip.
  Tip on the page: Sets the uplift on a tower in a dip.

[Towers: Spans]
twSpanMin: Shortest
  Number (m after it). 20 to 1,000, step 10. Default 100.
  The shortest span allowed in metres, 100 by default.
  Tip on the page: Two angle points closer than this cannot both carry a tower.
twSpanMax: Longest
  Number (m after it). 60 to 1,500, step 10. Default 500.
  The longest span allowed in metres, 500 by default.

[Towers: Straight tower]
twWindS: Longest wind span
  Number (m after it). 50 to 1,500, step 1. Default 352.
  The longest wind span of a straight tower in metres (half the two spans beside it, added), 352 by
  default.
  Tip on the page: Half the two spans beside the tower, added: the wind on that much wire.
twWtMinS: Weight span, least
  Number (m after it). -1,000 to 2000, step 10. Default 100.
  The least weight span of a straight tower in metres, 100 by default.
  Tip on the page: The length of wire the tower holds up, between the low points of its two spans.
twWtMaxS: Weight span, most
  Number (m after it). 0 to 3,000, step 10. Default 500.
  The most weight span of a straight tower in metres, 500 by default.

[Towers: Angle or tension tower]
twWindT: Longest wind span
  Number (m after it). 50 to 1,500, step 1. Default 352.
  The longest wind span of an angle or tension tower in metres, 352 by default.
  Tip on the page: A straight tower over its own limits becomes a tension tower where these allow
  it.
twWtMinT: Weight span, least
  Number (m after it). -3,000 to 2000, step 10. Default -200.
  The least weight span of an angle or tension tower in metres, -200 by default. Below zero the
  wires pull the tower up.
  Tip on the page: Below zero, the wires pull the tower up.
twWtMaxT: Weight span, most
  Number (m after it). 0 to 5,000, step 10. Default 600.
  The most weight span of an angle or tension tower in metres, 600 by default.

[Towers: Lowest conductor at the tower]
twHMin: Shortest
  Number (m after it). 5 to 80, step 0.5. Default 12.
  The lowest the conductor may be held at a tower, in metres above the ground, 12 by default.
  twHMin, twHMax and twHStep give the tower heights tried, measured to the lowest conductor, not to
  the top of the tower.
twHMax: Tallest
  Number (m after it). 5 to 120, step 0.5. Default 39.
  The highest the lowest conductor may be held at a tower in metres, 39 by default.
twHStep: Step
  Number (m after it). 0.5 to 20, step 0.5. Default 3.
  The step between those heights in metres, 3 by default. At most 16 heights are tried.
  Tip on the page: At most 16 heights are tried; a finer step is widened to fit.

[Towers: Tower cost]
twCost: Straight tower, 24 m
  Number ($ before it). 0 to 1,000,000,000,000. Default 66,500.
  The cost of a straight tower whose lowest conductor is 24 m up, in the chosen currency, 66,500 by
  default. It is part of buildCost, not on top of it, so keep it in proportion when buildCost
  changes. An angle or tension tower costs bendCost more. It is multiplied by the land and slope
  factors of the tower's site.
  Tip on the page: Part of the construction cost, never added to it. Its land and slope factors
  multiply it. Angle towers add the Cost of an angle point.
twCostPct: Each metre of height
  Number (% after it). 0 to 20, step 0.01. Default 1.76.
  What each metre of height over or under 24 m adds to or takes off twCost, in percent, 1.76 by
  default.
  Tip on the page: Added to or taken off that cost for each metre over or under 24 m.
twAvoidWire: Wires over avoided land
  Number ($ before it, /m after it). 0 to 1,000,000,000,000. Default 20,000.
  The price of a metre of wires passing over avoided land, in the chosen currency, 20,000 by
  default. It is used only when no towers on the first route keep every limit; towers never stand on
  that land.
  Tip on the page: Used only when no towers on the route keep every limit: the wires may then cross
  avoided land at this price.

JSON
`json=<land>` gives the route land types of the user's own, each drawn as areas on the map, in place of any the page had. Use it only when the user names an area that OpenStreetMap does not show as it should be priced or avoided: a mine lease, a farm whose owner refuses an easement, a planned housing estate, a corridor already bought. Where an area lies it takes the place of whatever the map shows under it (land, roads and buildings alike) at its own factor and price; where two overlap, the later one in the list wins. The reader can see each area on the map and change it with the pencil beside its row on the Land tab.

{"land":[<land type>,<land type>,...]}

Each land type is {"name":"<name>","factor":<factor>,"price":<price>,"avoid":<true or false>,"clear":<clearance>,"areas":[<area>,<area>,...]}, and each area is a list of its corners as [latitude, longitude] in decimal degrees, three or more, not closed: [[-33.25,115.70],[-33.25,115.76],[-33.245,115.76]].
- name: up to 60 characters, shown in the land table, on the map's key and in the cost breakdown.
- factor: the build factor, as for fac_<land>, 0 to 20; 1 when left out.
- price: the land price a square metre in the chosen currency, as for prc_<land>, 0 to 1,000,000; 0 when left out.
- avoid: true to keep the route off it, as for avd_<land>; false when left out.
- clear: the margin kept round its areas in metres while it is avoided, as for clr_<land>, 0 to 500; 0 when left out, and ignored unless avoid is true.
- areas: up to 50 a land type and 400 corners an area; up to 20 land types. Only the part inside the corridor changes the route.
Never invent an outline. Use corners the user gives, or a boundary you know well enough to give to four decimal places; otherwise send the land type with no areas ("areas":[]) and tell the user to draw it with the pencil on the Land tab. A number out of range is pulled into range and reported, and an area with fewer than three readable corners is skipped and reported.
A mine lease kept clear of the Bunbury route by 100 m, beside the Quick Start (send qs=bunbury first):
{"land":[{"name":"Mine lease","avoid":true,"clear":100,"areas":[[[-33.25,115.70],[-33.25,115.76],[-33.245,115.76],[-33.245,115.70]]]}]}

Generated by _ref/agent-doc.mjs from the page and its agent-notes.md.
