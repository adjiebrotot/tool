# Transmission Line Optimal Router: notes for the AI section

Hand-written. `node _ref/agent-doc.mjs` merges these notes with the fields it reads from the
page and writes the skill reference (`ai/skill/references/`), the AI section in `index.html` and the
line in `llms.txt`. Edit here, never the generated text, then run the generator. Text above the
first heading (this) is not published. Same headings as `rentvsownhouse/agent-notes.md`.

Every input is a form field, so a link names fields only: the two ends, the search settings, the
line costs, and three fields per land type (fac_<land>, prc_<land>, avd_<land>). A Quick Start
sets the ends, the corridor, the approach zone and the clearance; the land table keeps the page's
defaults. The route is found when the link opens (the press of Find route), unless run=0.

## Decides

The least-cost route for a new overhead power line between two points (usually two substations), over OpenStreetMap land use: each land type costs its building cost times a factor plus its price times the easement width, some land is avoided, and every angle point costs extra. It gives the route's length, cost, angle points and the length and cost on each land type, against the straight line.

## Most important

- start
- finish
- buildCost
- row
- bendCost
- corridor
- clearance
- approach
- currency

## Fields

- start: Where the line starts, usually a substation. Write "latitude, longitude" in decimal degrees (-32.39912, 150.94525) when you know the place well enough; otherwise the place's name as OpenStreetMap knows it (Picton Substation, Bayswater Substation), which the tool searches when the route is found and shows under the field. Never guess a coordinate you are unsure of: a name the user can check is better.
- finish: Where the line ends, in the same form as start. The two ends must be at least 50 m apart.
- corridor: How far either side of the straight line the route may stray, in km. 3 suits most lines up to about 30 km; raise it where the land between is crowded and a detour is likely, lower it to keep a long line's download small. The land use for the whole corridor is fetched from OpenStreetMap: up to 8,000 km² in one download, a longer line in up to 12 parts along it, 60,000 km² at most (Perth to Kalgoorlie, 550 km, takes about a minute). With firstPass at auto, the corridor runs either side of each section of the first pass's path instead of the straight line.
- cell: The grid cell in metres, or 0 for Auto (the finest that keeps the corridor near two million cells). Leave it at 0 unless the user asks.
- moves: The angle resolution, set by how many directions a step may take: 1 is 8 directions (45°), 2 is 16 (26.6°, the default), 3 is 32 (18.4°). Leave it at 2 unless the user asks.
- firstPass: How a line over 60 km is searched. auto (the default) first finds a path round the sea, large lakes and avoided national parks on cells a few km wide, then searches in detail along that path in straight sections, corridor either side of each; this is what lets Perth to Sydney route round the Great Australian Bight. off searches one corridor along the straight line, where the sea counts as open land. Lines up to 60 km and Quick Starts search one corridor either way. Leave it at auto unless the user asks.
- approach: The radius in metres round each end inside which avoided land is crossed at its own cost, so a line can leave a substation in an industrial estate or beside houses. 300 to 500 is typical; raise it if the tool finds no route because an end is boxed in.
- currency: The currency symbol shown with every amount. All amounts are in this currency; nothing is converted.
- buildCost: The cost to build a km of line on open land, in the chosen currency, without land: towers, foundations, conductors, stringing. A 132 kV single circuit is often 0.5 to 1.5 million US dollars a km, 275 to 400 kV double circuits 2 to 4 million; use a figure for the user's voltage, country and year and say where it comes from in why.buildCost.
- row: The easement width in metres, the strip of land bought or leased under the line. Typical: 30 to 40 for 132 kV, 50 to 70 for 275 to 330 kV, 60 to 80 for 400 to 500 kV, or the width the user's utility uses.
- bendCost: What an angle point (a tower that turns the line) costs over a straight tower, in the chosen currency. 50,000 to 300,000 US dollars is typical; it decides how many bends the route keeps.
- clearance: The distance in metres the line must keep from any building. It grows every building by this much on every side; 15 to 30 is typical. A large clearance can close every gap in a town.
- fac_open: Build factor on open land and land with nothing mapped: what building a metre costs there as a multiple of buildCost. The 15 land keys are open, crop, forest, wetland, industrial, water, residential, special (airports, military, cemeteries, golf courses), protected (nature reserves and national parks), minorroad, majorroad, railway, river, powerline (beside an existing line) and building; each has a fac_, a prc_ and an avd_ field. Change a factor only for a reason the user gives (difficult ground, a cheaper corridor beside an existing line).
- prc_open: The price of land a square metre on open land, in the chosen currency; the same for every land key (prc_crop, prc_forest ...). The defaults are placeholders that rank the land; set the user's own land prices where they give them, as the price of the easement (often a share of the freehold value).
- avd_open: Whether the route avoids open land (true or false); the same for every land key. By default residential, special, protected and building are avoided (true) and every other land is not. Avoided land is crossed only inside the approach zone.

## Hide

## Quick Starts

Three real pairs of substations, each with its own baked map data so it solves without a download: Bunbury (Picton Substation to Kemerton Terminal, Western Australia, 23 km), Hunter Valley (Bayswater Substation to Singleton substation, New South Wales, 19 km) and West Java (GITET Saguling to Gardu Induk Padalarang Baru, 15 km). Each sets the ends, the corridor, the approach zone and the clearance; costs stay at the page's defaults.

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
4. From the page's start: the corridor is {corridor} km either side, an angle point costs ${bendCost}, buildings keep {clearance} m of clearance, and houses, airports, military land, nature reserves and buildings are avoided outside {approach} m of each end.

## Compact lists

(none)
