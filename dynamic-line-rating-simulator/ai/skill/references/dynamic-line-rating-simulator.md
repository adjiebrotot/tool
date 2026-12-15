Dynamic Line Rating Simulator: use this tool with an AI assistant
https://tool.adjiebrotots.com/dynamic-line-rating-simulator/

This is the full reference for one page of the skill brotools-dynamic-line-rating-simulator: read SKILL.md first.

For people: Install this tool's skill in your AI assistant (Claude, ChatGPT, Grok and others) and
ask your question. It replies with a link that opens this tool on your scenario and lists what it
assumed, and the tool works out the answer. The rest of this file is written for the assistant.

WHAT THIS TOOL DECIDES
The current an overhead line conductor can carry (its ampacity or thermal rating) by the IEEE 738
and CIGRE TB 601 heat balance, hour by hour in the weather at the line (NASA POWER's hourly air
temperature, wind speed and direction and sunlight at the line's midpoint, or the user's own CSV
file), against its static rating for one fixed weather. It gives how often the dynamic line rating
(DLR) beats the static rating, the firm rating met in 95% of hours, the lowest hour, a duration
curve and a table by month or day, and, with a load, the conductor's temperature each hour (steady
state or transient), the hours over its maximum temperature and the least headroom.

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
https://tool.adjiebrotots.com/dynamic-line-rating-simulator/#load&v=1&qs=<quick start>&<key>=<value>&...&why.<key>=<your reason>&note=<one line>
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
Request: Using tool.adjiebrotots.com/dynamic-line-rating-simulator, how much more than its static
rating could a 132 kV line on one Drake conductor from Bayswater Substation to Singleton substation
carry through 2025? It is designed for 75 °C.
A reply in that form:
Your inputs:
- Type: Drake (ACSR 795 kcmil 26/7)
- Maximum temperature: 75 °C
Assumptions:
1. Ends: Bayswater Substation at -32.39912, 150.94525 and Singleton substation at -32.53131,
   151.07635; the weather is NASA POWER's at their midpoint, from 2025-01-01 to 2025-12-31.
2. Conductor: one Drake (ACSR 795 kcmil 26/7) a phase, rated to 75 °C, absorptivity 0.5 and
   emissivity 0.5.
3. Static rating: 40 °C air, 0.61 m/s of wind at 90° to the line and 1,000 W/m² of sun, the page's
   default, a common choice in Australia; send your operator's own if it differs.
4. Wind: NASA POWER's 10 m wind as it is (factor 1); a sheltered span may feel less.
https://tool.adjiebrotots.com/dynamic-line-rating-simulator/#load&v=1&start=-32.39912,%20150.94525&finish=-32.53131,%20151.07635&dateFrom=2025-01-01&why.dateFrom=The%20whole%20of%202025,%20as%20asked&dateTo=2025-12-31&conductor=DRAKE&bundle=1&tmax=75&why.tmax=The%20line%27s%20design%20temperature,%20as%20the%20user%20gave%20it&method=both&note=Bayswater%20to%20Singleton,%20one%20Drake%20at%2075%20%C2%B0C,%202025
```
https://tool.adjiebrotots.com/dynamic-line-rating-simulator/#load&v=1&start=-32.39912,%20150.94525&finish=-32.53131,%20151.07635&dateFrom=2025-01-01&why.dateFrom=The%20whole%20of%202025,%20as%20asked&dateTo=2025-12-31&conductor=DRAKE&bundle=1&tmax=75&why.tmax=The%20line%27s%20design%20temperature,%20as%20the%20user%20gave%20it&method=both&note=Bayswater%20to%20Singleton,%20one%20Drake%20at%2075%20%C2%B0C,%202025
```
Open the link to see the result.

QUICK STARTS (qs)
Three real lines, each with 2025's NASA POWER weather baked in so it rates without a download:
bunbury (Picton Substation to Kemerton Terminal, Western Australia, 23 km, one LA-280 at 75 °C, no
load), hunter (Bayswater Substation to Singleton substation, New South Wales, 19 km, twin Drake at
85 °C, absorptivity and emissivity 0.8, a constant 1,600 A, transient) and java (GITET Saguling to
Gardu Induk Padalarang Baru, West Java, 15 km at 920 m, twin LA-455 at 75 °C, no load). Send the
user's own fields after qs.
Use one only when the user asks about that place or wants an example; otherwise leave qs out and
send start, finish, the dates and the conductor. Ends and dates inside a Quick Start's (its line,
any days of 2025) use its baked weather; anything else is downloaded from NASA POWER when the line
is rated.
qs takes one of: bunbury, hunter, java.

FIELDS (key: label on the page)
Most important: start, finish, dateFrom, dateTo, conductor, bundle, tmax, loadMode, load, method,
sTa, sV, windFactor.

[Weather: Line]
start: AStart  (most important)
  Text. Default -33.35077, 115.70126.
  One end of the line, usually a substation. Write "latitude, longitude" in decimal degrees
  (-32.39912, 150.94525) when you know the place well enough; otherwise the place's name as
  OpenStreetMap knows it (Bayswater Substation), which the tool searches when the line is rated and
  shows under the field. Never guess a coordinate you are unsure of: a name the user can check is
  better. The two ends give the line's bearing (which sets the angle the wind meets it at) and its
  midpoint, where the weather is read.
finish: BFinish  (most important)
  Text. Default -33.15301, 115.76628.
  The other end, in the same form as start. For a long line, rate one section at a time: the weather
  is read at one point.

[Weather: Weather data]
source: Source
  One of: nasa (NASA POWER), csv (CSV file). Default nasa.
  Where the weather comes from: nasa (NASA POWER, the default) or csv (the user's own file, which
  the user opens on the page; a link cannot carry it). Send nasa, or leave it out.
  Tip on the page: NASA POWER: hourly weather from NASA's MERRA-2 reanalysis and CERES satellites on
  a grid about 50 km across, at the line's midpoint, from 2001 to a few days ago. Irradiance runs
  some months behind.
dateFrom: From  (most important)
  Date as YYYY-MM-DD. 1900-01-01 to 2199-12-31. Default a day the page sets from today (see below).
  The first day of the weather, YYYY-MM-DD, on the line's clock. NASA POWER's hourly data runs from
  2001-01-01 to a few days ago; its irradiance lags some months, and hours without it take the
  clear-sky sun.
dateTo: To  (most important)
  Date as YYYY-MM-DD. 1900-01-01 to 2199-12-31. Default a day the page sets from today (see below).
  The last day, YYYY-MM-DD; a year (366 days) at most. A whole year (2025-01-01 to 2025-12-31) shows
  every season.
tz: Time zone
  One of: auto (Auto (Australia/Perth)), -12 (UTC−12:00), -11 (UTC−11:00), -10 (UTC−10:00), -9.5
  (UTC−09:30), -9 (UTC−09:00), -8 (UTC−08:00), -7 (UTC−07:00), -6 (UTC−06:00), -5 (UTC−05:00), -4
  (UTC−04:00), -3.5 (UTC−03:30), -3 (UTC−03:00), -2 (UTC−02:00), -1 (UTC−01:00), 0 (UTC+00:00), 1
  (UTC+01:00), 2 (UTC+02:00), 3 (UTC+03:00), 3.5 (UTC+03:30), 4 (UTC+04:00), 4.5 (UTC+04:30), 5
  (UTC+05:00), 5.5 (UTC+05:30), 5.75 (UTC+05:45), 6 (UTC+06:00), 6.5 (UTC+06:30), 7 (UTC+07:00), 8
  (UTC+08:00), 8.75 (UTC+08:45), 9 (UTC+09:00), 9.5 (UTC+09:30), 10 (UTC+10:00), 10.5 (UTC+10:30),
  11 (UTC+11:00), 12 (UTC+12:00), 12.75 (UTC+12:45), 13 (UTC+13:00), 14 (UTC+14:00). Default auto.
  The clock the charts and table use, and the one a CSV's times are read in when they carry no
  offset of their own: auto (the default, the time zone at the line's midpoint, daylight saving
  included) or a fixed UTC offset in hours (8, 10, 5.5, -5). Leave it at auto unless the user wants
  one offset all year, such as a file kept in standard time through summer.
  Tip on the page: The clock the charts and tables are read in, and the one a CSV file's times are
  written in unless they carry their own offset. Auto takes the time zone at the line, daylight
  saving included.

[Conductor: Conductor]
conductor: Type  (most important)
  One of: DRAKE (Drake (ACSR 795 kcmil 26/7)), LA-180 (ACSR 147-AL1/34-ST1A), LA-280 Hawk (ACSR
  242-AL1/39-ST1A), HERON (Heron (ACSR)), LA-455 Condor (ACSR 402-AL1/52-ST1A), LA-125 (ACSR),
  LA-110 (ACSR 94-AL1/22-ST1A), custom (Custom). Default LA-280.
  The conductor: DRAKE (ACSR 795 kcmil 26/7, 28.1 mm), LA-180, LA-280 (Hawk), HERON, LA-455
  (Condor), LA-125, LA-110, or custom with the c fields below. Pick the type the user names; for
  another type, send custom and its datasheet figures.
  Tip on the page: Seven ACSR conductors from pypacity's table, with their diameter, resistance at
  two temperatures and heat capacity. Custom takes your own datasheet.
cDiam: Outside diameter
  Number (mm after it). 3 to 80, step 0.01. Default 28.12.
  A custom conductor's overall diameter, mm.
cWire: Outer wire diameter
  Number (mm after it). 0.5 to 10, step 0.01. Default 4.44.
  A custom conductor's outer strand diameter, mm (sets the surface roughness in CIGRE TB 601).
  Tip on the page: One strand of the outside layer. With the outside diameter it gives the surface
  roughness that TB 601's forced convection reads.
cR25: AC resistance at 25 °C
  Number (Ω/km after it). 0.001 to 5, step 0.00001. Default 0.07284.
  A custom conductor's AC resistance at 25 °C, Ω/km.
  Tip on the page: From the datasheet, a kilometre of one conductor. The resistance at any other
  temperature is drawn straight through this and the 75 °C figure.
cR75: AC resistance at 75 °C
  Number (Ω/km after it). 0.001 to 5, step 0.00001. Default 0.08689.
  A custom conductor's AC resistance at 75 °C, Ω/km. Between and beyond the two the resistance is
  drawn as a straight line.
cHeatAl: Heat capacity, aluminium
  Number (J/(m·°C) after it). 0 to 20,000, step 1. Default 1139.5.
  A custom conductor's aluminium heat capacity, J/(m·°C): its aluminium mass a metre times 897
  J/(kg·°C). Used only for a transient temperature.
  Tip on the page: Mass a metre times specific heat for the aluminium strands. Only a transient
  conductor temperature reads it.
cHeatSt: Heat capacity, steel
  Number (J/(m·°C) after it). 0 to 20,000, step 1. Default 351.7.
  A custom conductor's steel heat capacity, J/(m·°C): its steel mass a metre times 481 J/(kg·°C).
bundle: Conductors a phase  (most important)
  One of: 1, 2, 3, 4. Default 1.
  Conductors a phase, 1 to 4. Ratings and loads are for the phase: the rating is this many times one
  conductor's, and the load is shared evenly.
  Tip on the page: A bundle of two to four conductors a phase carries that many times one
  conductor's rating, each in the same weather.
tmax: Maximum temperature  (most important)
  Number (°C after it). 30 to 250, step 1. Default 75.
  The maximum conductor temperature in °C, the line's design temperature (often 50, 65, 75, 85 or
  100 °C for ACSR, set by its clearance to the ground). Use the user's figure; otherwise 75 and say
  so.
  Tip on the page: The hottest the conductor may run: the line's design temperature, set by sag
  clearance or the conductor's annealing. The rating is the current that holds it here.
absorp: Absorptivity
  Slider. 0.2 to 1. Default 0.5.
  The conductor's solar absorptivity, 0.2 to 1: 0.5 is the IEEE 738 default for a weathered
  conductor that is not new; 0.8 to 0.9 for an old, dark one, about 0.3 when new and bright.
  Tip on the page: The share of sunlight the surface takes in: about 0.3 new and bright, 0.9
  weathered and dark. TB 601 suggests 0.8 where it is unknown.
emiss: Emissivity
  Slider. 0.2 to 1. Default 0.5.
  The conductor's emissivity, 0.2 to 1, usually set equal to absorp (0.5 by default).
  Tip on the page: How well the surface radiates heat away, from 0.2 new to 0.9 weathered. IEEE
  738's examples take 0.5; TB 601 suggests 0.8 where it is unknown.

[Conductor: Load]
loadMode: Current  (most important)
  One of: none (None), constant (Constant), file (From the file). Default none.
  The current to test against the rating: none (the default), constant (load, every hour) or file
  (the CSV's current column; not from a link).
  Tip on the page: None: the rating alone, with no current to compare it to.
load: Phase current  (most important)
  Number (A after it). 0 to 20,000, step 1. Default 800.
  The phase current in A when loadMode is constant. It gives the conductor's temperature each hour,
  the hours over tmax and the least headroom.
  Tip on the page: The current in each phase, shared evenly by the conductors of its bundle.
thermal: Conductor temperature
  One of: transient (Transient), steady (Steady state). Default transient.
  How the temperature under a load is found: transient (the default, carried through time in 1
  minute steps by the conductor's heat capacity, so a short peak warms it less) or steady (each hour
  on its own).
  Tip on the page: Transient: the temperature carried through time by the conductor's heat capacity,
  so a short peak warms it less than its steady state. Time constants run 5 to 20 minutes.

[Assumptions: Method]
method: Standard  (most important)
  One of: both (Both), ieee (IEEE 738), cigre (CIGRE TB 601). Default both.
  The standard: both (the default, IEEE 738 in the figures with CIGRE TB 601 beside it), ieee or
  cigre.
  Tip on the page: Both: each hour rated by IEEE 738 and by CIGRE TB 601, drawn side by side. The
  figures in the cards are IEEE 738's, with CIGRE's under them.
solar: Solar heating
  One of: measured (Measured), clear (Clear sky), off (None). Default measured.
  The sun's heating: measured (the default, NASA POWER's or the file's irradiance; hours without one
  take the clear-sky sun), clear (the clear-sky sun every hour, the cautious choice) or off (no sun,
  as for a night rating).
  Tip on the page: Measured: each hour's sunlight on the ground, from NASA POWER or the file, times
  absorptivity and diameter. An hour without one takes the clear-sky sun.
atmosphere: Atmosphere
  One of: clear (Clear air), industrial (Industrial). Default clear.
  IEEE 738's clear-sky sun: clear (the default) or industrial (hazier air, less sun). Used when the
  clear-sky sun is computed.
  Tip on the page: IEEE 738's clear-sky sun: a clear atmosphere lets through more than an industrial
  one, whose haze takes about a fifth off at noon.
ns: Clearness ratio
  Number. 0 to 1.5, step 0.05. Default 1.
  CIGRE TB 601's clearness ratio for its computed sun, 0 to 1.5 (1 by default).
  Tip on the page: TB 601's clear-sky sun times this: 1.0 for a clear sky, about 0.8 for an
  industrial or hazy one.
albedo: Ground albedo
  Number. 0 to 1, step 0.05. Default 0.1.
  CIGRE TB 601's ground reflectance for its computed sun, 0 to 1 (0.1 by default; 0.2 for grass, up
  to 0.8 for snow).
  Tip on the page: The sunlight the ground reflects up onto the conductor, in TB 601's clear-sky
  sun: about 0.1 for grass and forest, 0.3 for dry sand, 0.6 to 0.8 for snow.

[Assumptions: Site]
windFactor: Wind factor  (most important)
  Slider (×). 0.2 to 1.5. Default 1.
  A multiple on the weather's wind speed, 0.2 to 1.5 (1 by default). NASA POWER's wind is for a cell
  about 50 km across at 10 m; 0.5 to 0.8 suits a span sheltered by a valley, trees or buildings.
  Tip on the page: Every hour's wind speed times this. Below 1 for a line sheltered by trees or
  terrain, or lower than the 10 m the data is read at; above 1 for an exposed ridge.
elev: Elevation
  Number (m after it). -400 to 6,000, step 1. Default blank.
  The height of the line above sea level in m, which thins the air. Blank (the default) takes NASA
  POWER's ground height at the midpoint, or sea level with a file.
  Tip on the page: The conductor's height above sea level, which thins the air that cools it. Left
  blank, it is NASA POWER's ground height at the midpoint, or sea level for a CSV file.

[Assumptions: Static rating]
sTa: Air temperature  (most important)
  Number (°C after it). -40 to 60, step 0.5. Default 40.
  The static rating's air temperature, °C (40 by default). Use the operator's own static rating
  weather where the user gives it.
sV: Wind speed  (most important)
  Number (m/s after it). 0 to 30, step 0.01. Default 0.61.
  The static rating's wind speed, m/s (0.61 by default, 2 ft/s).
sAngle: Wind angle to the line
  Number (° after it). 0 to 90, step 1. Default 90.
  The static rating's wind angle to the line, degrees (90 by default, across the line).
  Tip on the page: 90° blows straight across the conductor and cools it most; 0° runs along it.
sS: Solar irradiance
  Number (W/m² after it). 0 to 1,400, step 10. Default 1000.
  The static rating's solar irradiance, W/m² (1,000 by default).

Generated by _ref/agent-doc.mjs from the page and its agent-notes.md.
