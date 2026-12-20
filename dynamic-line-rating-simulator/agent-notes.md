# Dynamic Line Rating Simulator: notes for the AI section

Hand-written. `node _ref/agent-doc.mjs` merges these notes with the fields it reads from the
page and writes the skill reference (`ai/skill/references/`), the AI section in `index.html` and the
line in `llms.txt`. Edit here, never the generated text, then run the generator. Text above the
first heading (this) is not published. Same headings as `rentvsownhouse/agent-notes.md`.

Every input is a form field, so a link names fields only. A Quick Start sets a line's two ends,
2025's dates, the conductor, the bundle, the maximum temperature and, for Hunter Valley, a load.
The line is rated when the link opens (the press of Rate the line), unless run=0: a Quick Start's
weather is baked in, any other line or dates are downloaded from NASA POWER first, a few seconds
for a year. A CSV file of the user's own weather cannot travel in a link.

## Decides

The current an overhead line conductor can carry (its ampacity or thermal rating) by the IEEE 738 and CIGRE TB 601 heat balance, hour by hour in the weather at the line (NASA POWER's hourly air temperature, wind speed and direction and sunlight at the line's midpoint, or the user's own CSV file), against its static rating for one fixed weather. It gives how often the dynamic line rating (DLR) beats the static rating, the firm rating met in 95% of hours, the lowest hour, a duration curve and a table by month or day, and, with a load, the conductor's temperature each hour (steady state or transient), the hours over its maximum temperature and the least headroom.

## Most important

- start
- finish
- dateFrom
- dateTo
- conductor
- bundle
- tmax
- loadMode
- load
- method
- sTa
- sV
- windFactor

## Fields

- start: One end of the line, usually a substation. Write "latitude, longitude" in decimal degrees (-32.39912, 150.94525) when you know the place well enough; otherwise the place's name as OpenStreetMap knows it (Bayswater Substation), which the tool searches when the line is rated and shows under the field. Never guess a coordinate you are unsure of: a name the user can check is better. The two ends give the line's bearing (which sets the angle the wind meets it at) and its midpoint, where the weather is read.
- finish: The other end, in the same form as start. For a long line, rate one section at a time: the weather is read at one point.
- source: Where the weather comes from: nasa (NASA POWER, the default) or csv (the user's own file, which the user opens on the page; a link cannot carry it). Send nasa, or leave it out.
- dateFrom: The first day of the weather, YYYY-MM-DD, on the line's clock. NASA POWER's hourly data runs from 2001-01-01 to a few days ago; its irradiance lags some months, and hours without it take the clear-sky sun.
- dateTo: The last day, YYYY-MM-DD; a year (366 days) at most. A whole year (2025-01-01 to 2025-12-31) shows every season.
- tz: The clock the charts and table use, and the one a CSV's times are read in when they carry no offset of their own: auto (the default, the time zone at the line's midpoint, daylight saving included) or a fixed UTC offset in hours (8, 10, 5.5, -5). Leave it at auto unless the user wants one offset all year, such as a file kept in standard time through summer.
- conductor: The conductor: DRAKE (ACSR 795 kcmil 26/7, 28.1 mm), LA-180, LA-280 (Hawk), HERON, LA-455 (Condor), LA-125, LA-110, or custom with the c fields below. Pick the type the user names; for another type, send custom and its datasheet figures.
- cDiam: A custom conductor's overall diameter, mm.
- cWire: A custom conductor's outer strand diameter, mm (sets the surface roughness in CIGRE TB 601).
- cR25: A custom conductor's AC resistance at 25 °C, Ω/km.
- cR75: A custom conductor's AC resistance at 75 °C, Ω/km. Between and beyond the two the resistance is drawn as a straight line.
- cHeatAl: A custom conductor's aluminium heat capacity, J/(m·°C): its aluminium mass a metre times 897 J/(kg·°C). Used only for a transient temperature.
- cHeatSt: A custom conductor's steel heat capacity, J/(m·°C): its steel mass a metre times 481 J/(kg·°C).
- bundle: Conductors a phase, 1 to 4. Ratings and loads are for the phase: the rating is this many times one conductor's, and the load is shared evenly.
- tmax: The maximum conductor temperature in °C, the line's design temperature (often 50, 65, 75, 85 or 100 °C for ACSR, set by its clearance to the ground). Use the user's figure; otherwise 75 and say so.
- absorp: The conductor's solar absorptivity, 0.2 to 1: 0.5 is the IEEE 738 default for a weathered conductor that is not new; 0.8 to 0.9 for an old, dark one, about 0.3 when new and bright.
- emiss: The conductor's emissivity, 0.2 to 1, usually set equal to absorp (0.5 by default).
- loadMode: The current to test against the rating: none (the default), constant (load, every hour) or file (the CSV's current column; not from a link).
- load: The phase current in A when loadMode is constant. It gives the conductor's temperature each hour, the hours over tmax and the least headroom.
- thermal: How the temperature under a load is found: transient (the default, carried through time in 1 minute steps by the conductor's heat capacity, so a short peak warms it less) or steady (each hour on its own).
- method: The standard: both (the default, IEEE 738 in the figures with CIGRE TB 601 beside it), ieee or cigre.
- solar: The sun's heating: measured (the default, NASA POWER's or the file's irradiance; hours without one take the clear-sky sun), clear (the clear-sky sun every hour, the cautious choice) or off (no sun, as for a night rating).
- atmosphere: IEEE 738's clear-sky sun: clear (the default) or industrial (hazier air, less sun). Used when the clear-sky sun is computed.
- ns: CIGRE TB 601's clearness ratio for its computed sun, 0 to 1.5 (1 by default).
- albedo: CIGRE TB 601's ground reflectance for its computed sun, 0 to 1 (0.1 by default, as for forest; 0.2 for grass, up to 0.8 for snow).
- windFactor: A multiple on the weather's wind speed, 0.2 to 1.5 (1 by default). NASA POWER's wind is for a cell about 50 km across at 10 m; 0.5 to 0.8 suits a span sheltered by a valley, trees or buildings.
- elev: The height of the line above sea level in m, which thins the air. Blank (the default) takes NASA POWER's ground height at the midpoint, or sea level with a file.
- sTa: The static rating's air temperature, °C (40 by default). Use the operator's own static rating weather where the user gives it.
- sV: The static rating's wind speed, m/s (0.61 by default, 2 ft/s).
- sAngle: The static rating's wind angle to the line, degrees (90 by default, across the line).
- sS: The static rating's solar irradiance, W/m² (1,000 by default).

## Hide

## Quick Starts

Three real lines, each with 2025's NASA POWER weather baked in so it rates without a download: bunbury (Picton Substation to Kemerton Terminal, Western Australia, 23 km, one LA-280 at 75 °C, no load), hunter (Bayswater Substation to Singleton Substation, New South Wales, 19 km, twin Drake at 85 °C, absorptivity and emissivity 0.8, a constant 1,600 A, transient) and java (GITET Saguling to Gardu Induk Padalarang Baru, West Java, 15 km at 920 m, twin LA-455 at 75 °C, no load). Send the user's own fields after qs.

Use one only when the user asks about that place or wants an example; otherwise leave qs out and send start, finish, the dates and the conductor. Ends and dates inside a Quick Start's (its line, any days of 2025) use its baked weather; anything else is downloaded from NASA POWER when the line is rated.

## Example

Request: Using tool.adjiebrotots.com/dynamic-line-rating-simulator, how much more than its static rating could a 132 kV line on one Drake conductor from Bayswater Substation to Singleton substation carry through 2025? It is designed for 75 °C.

Link:
- start=-32.39912, 150.94525
- finish=-32.53131, 151.07635
- dateFrom=2025-01-01
- dateTo=2025-12-31
- why.dateFrom=The whole of 2025, as asked
- conductor=DRAKE
- bundle=1
- tmax=75
- why.tmax=The line's design temperature, as the user gave it
- method=both
- note=Bayswater to Singleton, one Drake at 75 °C, 2025

Assumptions:
1. Ends: Bayswater Substation at -32.39912, 150.94525 and Singleton substation at -32.53131, 151.07635; the weather is NASA POWER's at their midpoint, from {dateFrom} to {dateTo}.
2. Conductor: one Drake (ACSR 795 kcmil 26/7) a phase, rated to {tmax} °C, absorptivity {absorp} and emissivity {emiss}.
3. Static rating: {sTa} °C air, {sV} m/s of wind at {sAngle}° to the line and {sS} W/m² of sun, the page's default, a common choice in Australia; send your operator's own if it differs.
4. Wind: NASA POWER's 10 m wind as it is (factor {windFactor}); a sheltered span may feel less.

## Compact lists

(none)
