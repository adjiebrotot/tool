# Wind Farm Site Optimiser: notes for the AI section

Hand-written. `node _ref/agent-doc.mjs` merges these notes with what it reads from the page and
writes the skill reference (`ai/skill/references/`), the AI section in `builder/index.html` and the line in
`llms.txt`. Edit here, never the generated text, then run the generator. Text above the first heading (this) is not published. The
headings are the same as in `rentvsownhouse/agent-notes.md`.

The builder has no form fields that stay put: the design is one saved object, and its panels are drawn from it. A
link names a value by its path in the design (`money.price`, `land.home`), read in `builder/js/agent.js` (KEYS and
PLACES), or replaces part or all of the design with `json`. The list of keys, their ranges and their defaults
is read from the page (`wfReference` in `_ref/agent-lib.mjs`), so it never goes stale.

## Decides

Where the turbines of a wind farm go inside a piece of land, how high their hubs are, and which turbine and battery to buy, so that building and running cost least against what the energy earns (the lowest net present cost). It reads the ground, homes, roads and power lines of the place from open data and the wind's directions from NASA POWER, works out wake losses, yearly energy, access roads, crane pads, medium voltage cable and cut and fill, and draws the result as a map, a plan, an earthworks plan, a section and a 3D view, with PDF and DXF drawings and an energy yield report.

## Most important

- boundary
- connection

## Fields

## Hide

## Quick Starts

Two real farms and a published test case, each with its land and wind stored, so they open without a download: collgar (Merredin, Western Australia, 56.6 km², a 200 MW connection, laid out afresh with 36 turbines), warradarge (Western Australia, the 51 turbines where they really stand) and iea36 (IEA Wind Task 37's 36 turbines in a circle). Their settings are listed under QUICK START FIGURES.

Use one only when the user asks about that farm or wants an example. For the user's own land leave qs out and send boundary, connection, grid.mw, land.home, money.price and, whenever they know it, wind.v with wind.h.

## Example

Request: Using tool.adjiebrotots.com/wind-farm-optimiser, lay out a 50 MW wind farm on our farm near Cunderdin, Western Australia. The corners are -31.62, 117.20; -31.62, 117.26; -31.66, 117.26 and -31.66, 117.20, the grid connection is at the north-east corner, the mast shows 7.4 m/s at 80 m, and we would sell at US$55 a MWh.

Link:
- name=Cunderdin wind farm
- boundary=-31.62,117.20;-31.62,117.26;-31.66,117.26;-31.66,117.20
- connection=-31.621,117.259
- grid.mw=50
- why.grid.mw=The size you asked for
- land.home=1500
- why.land.home=A common distance in Western Australia's planning position statement; your shire may ask for another
- wind.v=7.4
- wind.h=80
- why.wind.v=Your mast's average
- money.price=55
- note=50 MW near Cunderdin at US$55 a MWh

Assumptions:
1. Land: the four corners you gave, with the connection just inside the north-east one. The tool finds the homes, roads and power lines on OpenStreetMap, where farm houses are often missing.
2. Distance to homes: 1,500 m, the distance the state's planning guidance uses; send your shire's own.
3. Wind: 7.4 m/s at 80 m from your mast, with the directions of NASA POWER at the site.
4. Turbine: 5.5 MW with a 175 m rotor, the page's default, with the hub height searched between 100 and 160 m under a 250 m tip.
5. Money: US$55 a MWh for 30 years at a 7% discount rate, with NREL's 2024 costs for land wind; the cost of the grid connection itself is not counted until you give it.

## Compact lists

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

## Json

`json=<design>` changes any part of the design, or replaces it whole, in the form Save writes. Send only what a key cannot carry. An object is merged into the design, and a list replaces the one there:

- Revenue lines besides the energy price: {"money":{"lines":[{"name":"Capacity credit","type":"mwyr","amt":60000,"of":"grid","part":40,"from":1,"to":10,"change":0,"on":true}]}}. type is mwh (US$ per MWh), mwyr (US$ per MW a year), mwup (US$ per MW once), share (% of the building cost, once) or sum (US$ a year). of is farm or grid, and part the share credited in %, both for mwyr.
- Parts replaced during the farm's life: {"money":{"parts":[{"year":15,"usd":9000000}]}}.
- Wind by direction, clockwise from north and evenly spaced: {"wind":{"table":{"h":100,"rows":[{"f":8,"v":7.1,"k":2.1},{"f":12,"v":8.0,"k":2.2},...]}}}, usually twelve rows. h is the height in m, f the share of the time in %, v the average speed in m/s and k the Weibull shape. It takes the place of the open record.
- A turbine of the user's own: {"tech":{"type":"own-a","own":[{"id":"own-a","name":"5 MW, 160 m rotor","mw":5,"rotor":160,"v":[0,1,2,3,...],"kw":[0,0,0,45,...],"ct":[0,0,0,0.85,...],"mine":true}]}}, with v in m/s from 0 past the speed it stops at, in even steps, kw its power and ct its thrust coefficient. Give it only from a published curve.

A whole design has rings (areas of [x, y] in metres, UTM) and at ([latitude, longitude] of the place). Prefer boundary and connection, which take latitude and longitude.
