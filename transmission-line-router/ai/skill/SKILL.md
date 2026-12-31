---
name: brotools-transmission-line-router
description: "Opens Adjie Brotools' Transmission Line Optimal Router (https://tool.adjiebrotots.com/transmission-line-router/) on the user's own scenario with one link, and the tool computes the answer. Use when the user asks about routing a new overhead transmission or power line between two substations or points at least cost: the corridor, route length, angle points and cost over land use (farmland, forest, towns, roads, existing lines) from OpenStreetMap, with land prices, an easement width and avoided areas. Also use when they mention tool.adjiebrotots.com/transmission-line-router."
---

# Transmission Line Optimal Router on tool.adjiebrotots.com

Transmission Line Optimal Router is a free calculator that runs in the user's browser. This skill turns the user's question into **one link** that opens the tool on their scenario. The tool, not you, works out the result: its figures come from its own model and data, and anything you work out separately can differ from what the user then sees.

## What it decides

- **Transmission Line Optimal Router** (`transmission-line-router`): The least-cost route for a new overhead power line between two points (usually two substations), over OpenStreetMap land use and the slope of the ground: each land type costs its building cost times a factor (and times a terrain factor on rolling, hilly and mountainous ground) plus its price times the easement width, some land and ground that is too steep are avoided (crossed only where nothing goes round it, drawn red on the map and priced as built), and every angle point costs extra. It gives the route's length, cost, angle points and a cost breakdown by land type (construction, slope, easement and angle points) against the straight line. With towersOn it also places the towers: the cheapest sites and heights that keep the conductor's clearance over the ground and each tower's wind and weight spans, with the tower count by type, the spans, the lowest clearance, a profile, a tower schedule and any limit no line could keep.

## Workflow

1. **Pick the page.** Read the user's request and choose the page above that answers it. Open its reference (`references/<page>.md`, listed under Files) and read the LINK FORMAT, the most important keys and the Quick Starts. The reference is long: read the parts you need.
2. **Separate what the user said from what you must choose.** Every figure the user gave goes in as they gave it (convert units or periods only to match the field, and say so).
3. **Fill every other input that matters with a researched assumption.**
   - If you can search the web, do it for figures that change over time or by place. For this tool that usually means the line's voltage and the user's country and year: typical overhead line building costs a km, easement widths and angle tower costs (utility and regulator cost reports, the network operator's design standards), land or easement prices where the user gives none, and the coordinates of the substations the user names (OpenStreetMap). Prefer official and primary sources and note each source and its date.
   - If you cannot search, use your own knowledge and say it is an estimate as of your knowledge date.
   - Start from the nearest Quick Start (`qs`) for the user's place and case, and keep its figures unless you have a better one for this user. Send only what differs from it.
   - Prefer what the user said earlier in the conversation over general figures. Never invent a figure the user gave differently.
4. **Build the link with the script** (it checks every key, range and choice, and encodes the link exactly):
   ```bash
   python3 scripts/build_link.py --fields transmission-line-router --find <words>     # look up keys
   python3 scripts/build_link.py --quickstarts transmission-line-router --find <words> # look up Quick Starts
   python3 scripts/build_link.py spec.json                                   # build the link
   ```
   `spec.json` holds `page`, `qs`, `set` (key: value, in the units the field shows on screen, numbers written plainly: `800000`, `6.5`, never `800,000` or `6,5`), `why` (key: your reason, 200 characters at most, shown to the user beside the value; a list key or `json` can have one too), `note` (one line, such as the place and date), `json` (an object, for a page whose reference defines it). If it prints NOT BUILT, fix what it lists and run it again. Use the link it prints exactly as printed.
   The script checks every form field: its key, range, step and choices. List keys and `json` are checked by the tool when the link opens, so write them exactly in the syntax the reference gives (its COMPACT LISTS and JSON sections), with the names it lists. A Quick Start sets only what its line in the reference lists; when a list key (a set of tickers, portfolios or offers) replaces what the Quick Start holds, send every setting you want with it.
   If you cannot run code, build the link by hand from the LINK FORMAT in the reference, using only keys and values listed there, and check each value against its range.
5. **Reply in the format below, and stop.**

## Reply format

Your whole reply has these four parts, in this order, written in the user's language (keys and the link stay as they are):

1. **Your inputs**: a short list of what the user stated, each with the value that goes in the link.
2. **Assumptions**: a numbered list (or a table: Input | Value | Source or rationale), one entry per input you chose, each with its value and its source with the date for anything you looked up, or "estimate" and your reason for anything from your own knowledge. Put the same reason, shortened, in that key's `why`.
3. **The link**, as a clickable Markdown link to tool.adjiebrotots.com/transmission-line-router/..., and again inside a code block so the user can copy it if their chat app breaks a long link.
4. The sentence: **Open the link to see the result.** You may add one line inviting the user to correct any assumption, and then you will send a new link.

**Do not state results.** No verdict, figure, estimate, range, "roughly", "likely", or preview of what the tool will show, not even if the user asks. The only numbers in your reply are the inputs in the link. If the user asks what the answer is, explain that the tool works it out from these inputs and the link opens it, and offer to change any input.

If the request is outside what this tool does, say so, give the tool's address and help the user as you normally would.

## Link format (summary)

```
https://tool.adjiebrotots.com/transmission-line-router/#load&v=1&qs=<quick start>&<key>=<value>&why.<key>=<reason>&note=<one line>
```
- `#load` then `key=value` pairs joined by `&`, each value percent-encoded. `v=1` always.
- Values in the units the field shows: `6.1` for 6.1 %, `800000` for 800,000. A choice takes its listed value.
- The tool starts from the Quick Start (or its defaults) and applies each key. Keys not named keep their base value.
- Out of range numbers are pulled into range and unknown keys are skipped, and the tool tells the user. The script stops you before either happens.
- Never use the keys `s`, `open` or `embed`.

## Worked example

**User:** Using tool.adjiebrotots.com/transmission-line-router, route a new 132 kV line from Bayswater Substation to Singleton substation. Land there is about A$3 a square metre for the easement.

**Spec** (`transmission-line-router`):

```json
{
  "page": "transmission-line-router",
  "set": {
    "start": "-32.39912, 150.94525",
    "finish": "-32.53131, 151.07635",
    "currency": "$",
    "buildCost": "1200000",
    "row": "40",
    "prc_open": "3",
    "prc_crop": "3",
    "corridor": "4"
  },
  "why": {
    "currency": "Australian dollars, shown with the dollar sign",
    "buildCost": "A typical 132 kV single circuit in New South Wales, without land",
    "row": "A common easement width for 132 kV",
    "prc_open": "The user's figure for the easement on open land",
    "prc_crop": "Farmland, taken at the user's figure too",
    "corridor": "The Hunter Valley Quick Start's corridor, which leaves room round the mines"
  },
  "note": "Bayswater to Singleton, 132 kV, December 2026"
}
```

**Reply:**

**Assumptions**

1. Ends: Bayswater Substation at -32.39912, 150.94525 and Singleton substation at -32.53131, 151.07635.
2. Currency: Australian dollars, shown as $. Building cost: $1,200,000 a km on open land for a 132 kV single circuit, a typical figure, not a quote.
3. Easement: 40 m wide; open land and farmland at $3 a square metre, the user's figure. Other land keeps the page's prices.
4. Slope: from the ground's elevation; building ×1.2 on rolling ground from 8%, ×1.35 on hilly from 15%, ×1.5 on mountainous from 25%, and ground steeper than 40% avoided.
5. From the page's start: the corridor is 4 km either side, an angle point costs $100,000, buildings keep 15 m of clearance, and houses, airports, military land, nature reserves and buildings are avoided outside 300 m of each end (crossed only where nothing goes round).

[Open Transmission Line Optimal Router on this scenario](https://tool.adjiebrotots.com/transmission-line-router/#load&v=1&start=-32.39912,%20150.94525&finish=-32.53131,%20151.07635&currency=$&why.currency=Australian%20dollars,%20shown%20with%20the%20dollar%20sign&buildCost=1200000&why.buildCost=A%20typical%20132%20kV%20single%20circuit%20in%20New%20South%20Wales,%20without%20land&row=40&why.row=A%20common%20easement%20width%20for%20132%20kV&prc_open=3&why.prc_open=The%20user%27s%20figure%20for%20the%20easement%20on%20open%20land&prc_crop=3&why.prc_crop=Farmland,%20taken%20at%20the%20user%27s%20figure%20too&corridor=4&why.corridor=The%20Hunter%20Valley%20Quick%20Start%27s%20corridor,%20which%20leaves%20room%20round%20the%20mines&note=Bayswater%20to%20Singleton,%20132%20kV,%20December%202026)

```
https://tool.adjiebrotots.com/transmission-line-router/#load&v=1&start=-32.39912,%20150.94525&finish=-32.53131,%20151.07635&currency=$&why.currency=Australian%20dollars,%20shown%20with%20the%20dollar%20sign&buildCost=1200000&why.buildCost=A%20typical%20132%20kV%20single%20circuit%20in%20New%20South%20Wales,%20without%20land&row=40&why.row=A%20common%20easement%20width%20for%20132%20kV&prc_open=3&why.prc_open=The%20user%27s%20figure%20for%20the%20easement%20on%20open%20land&prc_crop=3&why.prc_crop=Farmland,%20taken%20at%20the%20user%27s%20figure%20too&corridor=4&why.corridor=The%20Hunter%20Valley%20Quick%20Start%27s%20corridor,%20which%20leaves%20room%20round%20the%20mines&note=Bayswater%20to%20Singleton,%20132%20kV,%20December%202026
```

Open the link to see the result.

## Files

- `references/transmission-line-router.md`: Transmission Line Optimal Router. Every key with its label, unit, range and default, the Quick Starts and what each sets, list and json syntaxes, and an example.
- `references/params.json`: the same keys as data (what the script checks against).
- `scripts/build_link.py`: builds and checks the link. `python3 scripts/build_link.py --help` explains it.

Source: https://tool.adjiebrotots.com/transmission-line-router/ai/ (this skill, kept up to date with the tool).
