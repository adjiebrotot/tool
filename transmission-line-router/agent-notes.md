# Transmission Line Optimal Router: notes for the AI section

Hand-written. `node _ref/agent-doc.mjs` merges these notes with the fields it reads from the
page and writes the skill reference (`ai/skill/references/`), the AI section in `index.html` and the
line in `llms.txt`. Edit here, never the generated text, then run the generator. Text above the
first heading (this) is not published. Same headings as `rentvsownhouse/agent-notes.md`.

Every input but one is a form field, so a link names fields: the two ends, the search settings,
the slope settings, the line costs, and four fields per land type (fac_<land>, prc_<land>,
avd_<land> and clr_<land>, whose building field is clearance). The reader's own land types (+ Add land type, drawn on a map) are not fields: they
travel in the save's extra as custom, and a link sets them with json (the adapter in script.js).
A Quick Start sets the ends, the corridor, the approach zone and the clearance, and clears any land
types of the reader's own; the land table keeps the page's defaults. The route is found when the
link opens (the press of Find route), unless run=0.

## Decides

The least-cost route for a new overhead power line between two points (usually two substations), over OpenStreetMap land use and the slope of the ground: each land type costs its building cost times a factor (and times a terrain factor on rolling, hilly and mountainous ground) plus its price times the easement width, some land and ground that is too steep are avoided (crossed only where nothing goes round it, drawn red on the map and priced as built), and every angle point costs extra. It gives the route's length, cost, angle points and a cost breakdown by land type (construction, slope, easement and angle points) against the straight line. With towersOn it also places the towers: the cheapest sites and heights that keep the conductor's clearance over the ground and each tower's wind and weight spans, with the tower count by type, the spans, the lowest clearance, a profile, a tower schedule and any limit no line could keep.

## Most important

- start
- finish
- buildCost
- row
- bendCost
- corridor
- clearance
- approach
- slope
- maxSlope
- currency
- towersOn

## Fields

- start: Where the line starts, usually a substation. Write "latitude, longitude" in decimal degrees (-32.39912, 150.94525) when you know the place well enough; otherwise the place's name as OpenStreetMap knows it (Picton Substation, Bayswater Substation), which the tool searches when the route is found and shows under the field. Never guess a coordinate you are unsure of: a name the user can check is better.
- finish: Where the line ends, in the same form as start. The two ends must be at least 50 m apart.
- corridor: How far either side of the straight line the route may stray, in km. 3 suits most lines up to about 30 km; raise it where the land between is crowded and a detour is likely, lower it to keep a long line's download small. The land use for the whole corridor is fetched from OpenStreetMap: up to 8,000 km² in one download, a longer line in up to 12 parts along it, 60,000 km² at most (Perth to Kalgoorlie, 550 km, takes about a minute). With firstPass at auto, the corridor runs either side of each section of the first pass's path instead of the straight line.
- cell: The grid cell in metres, or 0 for Auto (the finest that keeps the corridor near two million cells). Leave it at 0 unless the user asks.
- moves: The angle resolution, set by how many directions a step may take: 1 is 8 directions (45°), 2 is 16 (26.6°, the default), 3 is 32 (18.4°). Leave it at 2 unless the user asks.
- firstPass: How a line over 60 km is searched. auto (the default) first finds a path round the sea, large lakes and avoided national parks on cells a few km wide, then searches in detail along that path in straight sections, corridor either side of each; this is what lets Perth to Sydney route round the Great Australian Bight. When a section has to cross avoided land the first pass did not know, it learns that land from the section and searches again, up to three tries. off searches one corridor along the straight line, where the sea counts as open land. Lines up to 60 km and Quick Starts search one corridor either way. Leave it at auto unless the user asks.
- approach: The radius in metres round each end inside which avoided land is crossed freely, at its own cost, so a line can leave a substation in an industrial estate or beside houses. 300 to 500 is typical; raise it if the route crosses avoided land near an end.
- slope: on (the default) reads the height of the ground from AWS Terrain Tiles (about 30 m a pixel; baked into the Quick Starts) and raises the building cost on steep ground; off treats the ground as flat. Leave it on unless the user asks for flat ground.
- slopeRolling: The slope in percent (rise over run) where rolling terrain starts, 8 by default (4.6°). Ground below it is flat, at factor 1. Each terrain class runs from its own slope up to the next class's; a class that does not start above the one before is left out.
- factorRolling: The building cost on rolling terrain as a multiple of flat ground, 1.2 by default (ESMAP's planning model uses 1.2 for difficult terrain). It multiplies the land type's own factor; the land price is not changed. Change a terrain factor only for a reason the user gives (their contractor's rates, no access roads).
- slopeHilly: The slope in percent where hilly terrain starts, 15 by default (8.5°).
- factorHilly: The building cost on hilly terrain as a multiple of flat ground, 1.35 by default.
- slopeMountain: The slope in percent where mountainous terrain starts, 25 by default (14°). It runs up to maxSlope.
- factorMountain: The building cost on mountainous terrain as a multiple of flat ground, 1.5 by default (ESMAP's figure for mountainous terrain).
- maxSlope: Too steep: the steepest ground the route may cross, in percent (rise over run); steeper ground is avoided outside the approach zone (crossed only where nothing goes round it, like avoided land). 40 (about 22°) by default, pyorps's limit for overhead lines; 0 sets no limit. Raise it, or set 0, if the route in mountains crosses ground over it.
- currency: The currency symbol shown with every amount. All amounts are in this currency; nothing is converted.
- buildCost: The cost to build a km of line on open land, in the chosen currency, without land: towers, foundations, conductors, stringing. A 132 kV single circuit is often 0.5 to 1.5 million US dollars a km, 275 to 400 kV double circuits 2 to 4 million; use a figure for the user's voltage, country and year and say where it comes from in why.buildCost.
- row: The easement width in metres, the strip of land bought or leased under the line. Typical: 30 to 40 for 132 kV, 50 to 70 for 275 to 330 kV, 60 to 80 for 400 to 500 kV, or the width the user's utility uses.
- bendCost: What an angle point (a tower that turns the line) costs over a straight tower, in the chosen currency. 50,000 to 300,000 US dollars is typical; it decides how many bends the route keeps.
- clearance: The distance in metres the line must keep from any building. It grows every building by this much on every side; 15 to 30 is typical. A large clearance can close every gap in a town. It is the building row's clearance and counts only while avd_building is true; every other land type has its own, clr_<land>.
- fac_open: Build factor on open land and land with nothing mapped: what building a metre costs there as a multiple of buildCost. The 18 land keys are open, crop, forest, wetland, rock (bare rock), scree, sand, industrial, water, residential, special (airports, military, cemeteries, golf courses), protected (nature reserves and national parks), minorroad, majorroad, railway, river, powerline (beside an existing line) and building; each has a fac_, a prc_ and an avd_ field, and each but building a clr_ field. Change a factor only for a reason the user gives (difficult ground, a cheaper corridor beside an existing line).
- prc_open: The price of land a square metre on open land, in the chosen currency; the same for every land key (prc_crop, prc_forest ...). The defaults are placeholders that rank the land; set the user's own land prices where they give them, as the price of the easement (often a share of the freehold value).
- avd_open: Whether the route avoids open land (true or false); the same for every land key. By default residential, special, protected and building are avoided (true) and every other land is not. Avoided land is crossed at its own cost inside the approach zone; elsewhere only where nothing in the corridor goes round it, drawn red on the map; the estimated cost prices it as built.
- clr_open: The margin kept round open land while it is avoided, in metres (0 to 500, 0 by default: none); the same for every land key but building, whose clearance is the clearance field (clr_forest, clr_railway, clr_water ...). The strip within this distance of the land's edge is avoided like the land itself. It counts only with avd_<land>=true: land that is not avoided keeps no clearance (the page shows the field only on an avoided row), so send both. Set one only where the user asks for a margin (50 m from a nature reserve, 30 m from a railway).
- towersOn: Also optimise tower placement, false by default. true places a tower at both ends, at every angle point and wherever else the line needs one, moves angle points where the line with its towers comes out cheaper, and splits the cost into wires, easement and towers (buildCost already includes the towers). Set it when the user asks how many towers, how tall, what spans or what clearance. The ground's height comes from elevation of about 30 m a pixel, even with slope off: say that it suits tower counts and cost, not final tower heights. The tw fields below count only while it is true; their defaults are planning figures for one 132 kV family with ACSR Drake conductor, so change them for another voltage or conductor, or say that they were kept.
- twClear: The clearance the conductor must keep over the ground at its hottest, in metres. 7.5 by default for 132 kV; a higher voltage needs more. Use the user's own standard where they name it.
- twMargin: Metres added to twClear for the error in the elevation data, 4 by default. Lower it only where the user has better ground data.
- twWeight: The weight of a metre of conductor in N/m, 15.97 by default (ACSR Drake). Multiply kg/m by 9.81. twWeight, twArea, twModulus, twExpansion and twStrength describe one conductor: change them together.
- twArea: The conductor's whole cross-section in mm², steel core included, 468.6 by default.
- twModulus: The conductor's final modulus of elasticity in GPa, 69.6 by default.
- twExpansion: The conductor's linear thermal expansion in millionths per °C, 18.8 by default.
- twStrength: The conductor's rated breaking strength in kN, 140.1 by default.
- twEveryday: The everyday tension at 15 °C, in percent of twStrength, 20 by default.
- twHot: The hottest the conductor gets in °C, which sets the sag, 75 by default: the line's design temperature.
- twCold: The coldest the conductor gets in °C, 0 by default. It sets the uplift on a tower in a dip.
- twSpanMin: The shortest span allowed in metres, 100 by default.
- twSpanMax: The longest span allowed in metres, 500 by default.
- twWindS: The longest wind span of a straight tower in metres (half the two spans beside it, added), 352 by default.
- twWtMinS: The least weight span of a straight tower in metres, 100 by default.
- twWtMaxS: The most weight span of a straight tower in metres, 500 by default.
- twWindT: The longest wind span of an angle or tension tower in metres, 352 by default.
- twWtMinT: The least weight span of an angle or tension tower in metres, -200 by default. Below zero the wires pull the tower up.
- twWtMaxT: The most weight span of an angle or tension tower in metres, 600 by default.
- twHMin: The lowest the conductor may be held at a tower, in metres above the ground, 12 by default. twHMin, twHMax and twHStep give the tower heights tried, measured to the lowest conductor, not to the top of the tower.
- twHMax: The highest the lowest conductor may be held at a tower in metres, 39 by default.
- twHStep: The step between those heights in metres, 3 by default. At most 16 heights are tried.
- twCost: The cost of a straight tower whose lowest conductor is 24 m up, in the chosen currency, 66,500 by default. It is part of buildCost, not on top of it, so keep it in proportion when buildCost changes. An angle or tension tower costs bendCost more. It is multiplied by the land and slope factors of the tower's site.
- twCostPct: What each metre of height over or under 24 m adds to or takes off twCost, in percent, 1.76 by default.
- twAvoidWire: The price of a metre of wires passing over avoided land, in the chosen currency, 20,000 by default. It is used only when no towers on the first route keep every limit; towers never stand on that land.

## Hide

## Quick Starts

Three real pairs of substations, each with its own baked map data so it solves without a download: Bunbury (Picton Substation to Kemerton Terminal, Western Australia, 23 km), Hunter Valley (Bayswater Substation to Singleton substation, New South Wales, 19 km) and West Java (GITET Saguling to Gardu Induk Padalarang Baru, 15 km). Each sets the ends, the corridor, the approach zone and the clearance. Bunbury and Hunter Valley keep the page's costs in dollars; West Java is in rupiah (currency Rp), every cost and land price the page's default times 16,000: a building cost of Rp16,000,000,000 a km and an angle point of Rp1,600,000,000 (twCost and twAvoidWire too: Rp1,064,000,000 and Rp320,000,000). With any other pair of ends in rupiah, send twCost and twAvoidWire in rupiah as well when towersOn is true. Send the user's own costs after qs when they give them.

Use one only when the user asks about that place or wants an example; otherwise leave qs out and send start, finish and the user's costs. Ends inside a Quick Start's area use its baked data; anywhere else the tool downloads the land use from OpenStreetMap, which takes from a few seconds to a minute or two for a long line.

## Example

Request: Using tool.adjiebrotots.com/transmission-line-router, route a new 132 kV line from Bayswater Substation to Singleton substation. Land there is about A$3 a square metre for the easement.

Link:
- start=-32.39912, 150.94525
- finish=-32.53131, 151.07635
- currency=$
- why.currency=Australian dollars, shown with the dollar sign
- buildCost=1200000
- why.buildCost=A typical 132 kV single circuit in New South Wales, without land
- row=40
- why.row=A common easement width for 132 kV
- prc_open=3
- why.prc_open=The user's figure for the easement on open land
- prc_crop=3
- why.prc_crop=Farmland, taken at the user's figure too
- corridor=4
- why.corridor=The Hunter Valley Quick Start's corridor, which leaves room round the mines
- note=Bayswater to Singleton, 132 kV, December 2026

Assumptions:
1. Ends: Bayswater Substation at -32.39912, 150.94525 and Singleton substation at -32.53131, 151.07635.
2. Currency: Australian dollars, shown as $. Building cost: ${buildCost} a km on open land for a 132 kV single circuit, a typical figure, not a quote.
3. Easement: {row} m wide; open land and farmland at $3 a square metre, the user's figure. Other land keeps the page's prices.
4. Slope: from the ground's elevation; building ×{factorRolling} on rolling ground from {slopeRolling}%, ×{factorHilly} on hilly from {slopeHilly}%, ×{factorMountain} on mountainous from {slopeMountain}%, and ground steeper than {maxSlope}% avoided.
5. From the page's start: the corridor is {corridor} km either side, an angle point costs ${bendCost}, buildings keep {clearance} m of clearance, and houses, airports, military land, nature reserves and buildings are avoided outside {approach} m of each end (crossed only where nothing goes round).

## Compact lists

(none)

## Json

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
