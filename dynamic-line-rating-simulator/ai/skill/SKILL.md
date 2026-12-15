---
name: brotools-dynamic-line-rating-simulator
description: "Opens Adjie Brotools' Dynamic Line Rating Simulator (https://tool.adjiebrotots.com/dynamic-line-rating-simulator/) on the user's own scenario with one link, and the tool computes the answer. Use when the user asks about the ampacity (current rating) of an overhead line conductor by IEEE 738 and CIGRE TB 601, and its dynamic line rating (DLR) hour by hour from NASA POWER weather at the line or the user's own CSV: static against dynamic rating, firm rating, hours below static, the duration curve, and the conductor temperature under a load (steady state or transient). Also use when they mention tool.adjiebrotots.com/dynamic-line-rating-simulator."
---

# Dynamic Line Rating Simulator on tool.adjiebrotots.com

Dynamic Line Rating Simulator is a free calculator that runs in the user's browser. This skill turns the user's question into **one link** that opens the tool on their scenario. The tool, not you, works out the result: its figures come from its own model and data, and anything you work out separately can differ from what the user then sees.

## What it decides

- **Dynamic Line Rating Simulator** (`dynamic-line-rating-simulator`): The current an overhead line conductor can carry (its ampacity or thermal rating) by the IEEE 738 and CIGRE TB 601 heat balance, hour by hour in the weather at the line (NASA POWER's hourly air temperature, wind speed and direction and sunlight at the line's midpoint, or the user's own CSV file), against its static rating for one fixed weather. It gives how often the dynamic line rating (DLR) beats the static rating, the firm rating met in 95% of hours, the lowest hour, a duration curve and a table by month or day, and, with a load, the conductor's temperature each hour (steady state or transient), the hours over its maximum temperature and the least headroom.

## Workflow

1. **Pick the page.** Read the user's request and choose the page above that answers it. Open its reference (`references/<page>.md`, listed under Files) and read the LINK FORMAT, the most important keys and the Quick Starts. The reference is long: read the parts you need.
2. **Separate what the user said from what you must choose.** Every figure the user gave goes in as they gave it (convert units or periods only to match the field, and say so).
3. **Fill every other input that matters with a researched assumption.**
   - If you can search the web, do it for figures that change over time or by place. For this tool that usually means the coordinates of the substations or line the user names (OpenStreetMap), the conductor strung on it (the network operator's line data or the conductor maker's datasheet: diameter, AC resistance at two temperatures), its design (maximum) temperature, and the static rating weather the operator uses in that country. Prefer official and primary sources and note each source and its date.
   - If you cannot search, use your own knowledge and say it is an estimate as of your knowledge date.
   - Start from the nearest Quick Start (`qs`) for the user's place and case, and keep its figures unless you have a better one for this user. Send only what differs from it.
   - Prefer what the user said earlier in the conversation over general figures. Never invent a figure the user gave differently.
4. **Build the link with the script** (it checks every key, range and choice, and encodes the link exactly):
   ```bash
   python3 scripts/build_link.py --fields dynamic-line-rating-simulator --find <words>     # look up keys
   python3 scripts/build_link.py --quickstarts dynamic-line-rating-simulator --find <words> # look up Quick Starts
   python3 scripts/build_link.py spec.json                                   # build the link
   ```
   `spec.json` holds `page`, `qs`, `set` (key: value, in the units the field shows on screen, numbers written plainly: `800000`, `6.5`, never `800,000` or `6,5`), `why` (key: your reason, 200 characters at most, shown to the user beside the value; a list key or `json` can have one too), `note` (one line, such as the place and date). If it prints NOT BUILT, fix what it lists and run it again. Use the link it prints exactly as printed.
   The script checks every form field: its key, range, step and choices. List keys and `json` are checked by the tool when the link opens, so write them exactly in the syntax the reference gives (its COMPACT LISTS and JSON sections), with the names it lists. A Quick Start sets only what its line in the reference lists; when a list key (a set of tickers, portfolios or offers) replaces what the Quick Start holds, send every setting you want with it.
   If you cannot run code, build the link by hand from the LINK FORMAT in the reference, using only keys and values listed there, and check each value against its range.
5. **Reply in the format below, and stop.**

## Reply format

Your whole reply has these four parts, in this order, written in the user's language (keys and the link stay as they are):

1. **Your inputs**: a short list of what the user stated, each with the value that goes in the link.
2. **Assumptions**: a numbered list (or a table: Input | Value | Source or rationale), one entry per input you chose, each with its value and its source with the date for anything you looked up, or "estimate" and your reason for anything from your own knowledge. Put the same reason, shortened, in that key's `why`.
3. **The link**, as a clickable Markdown link to tool.adjiebrotots.com/dynamic-line-rating-simulator/..., and again inside a code block so the user can copy it if their chat app breaks a long link.
4. The sentence: **Open the link to see the result.** You may add one line inviting the user to correct any assumption, and then you will send a new link.

**Do not state results.** No verdict, figure, estimate, range, "roughly", "likely", or preview of what the tool will show, not even if the user asks. The only numbers in your reply are the inputs in the link. If the user asks what the answer is, explain that the tool works it out from these inputs and the link opens it, and offer to change any input.

If the request is outside what this tool does, say so, give the tool's address and help the user as you normally would.

## Link format (summary)

```
https://tool.adjiebrotots.com/dynamic-line-rating-simulator/#load&v=1&qs=<quick start>&<key>=<value>&why.<key>=<reason>&note=<one line>
```
- `#load` then `key=value` pairs joined by `&`, each value percent-encoded. `v=1` always.
- Values in the units the field shows: `6.1` for 6.1 %, `800000` for 800,000. A choice takes its listed value.
- The tool starts from the Quick Start (or its defaults) and applies each key. Keys not named keep their base value.
- Out of range numbers are pulled into range and unknown keys are skipped, and the tool tells the user. The script stops you before either happens.
- Never use the keys `s`, `open` or `embed`.

## Worked example

**User:** Using tool.adjiebrotots.com/dynamic-line-rating-simulator, how much more than its static rating could a 132 kV line on one Drake conductor from Bayswater Substation to Singleton substation carry through 2025? It is designed for 75 °C.

**Spec** (`dynamic-line-rating-simulator`):

```json
{
  "page": "dynamic-line-rating-simulator",
  "set": {
    "start": "-32.39912, 150.94525",
    "finish": "-32.53131, 151.07635",
    "dateFrom": "2025-01-01",
    "dateTo": "2025-12-31",
    "conductor": "DRAKE",
    "bundle": "1",
    "tmax": "75",
    "method": "both"
  },
  "why": {
    "dateFrom": "The whole of 2025, as asked",
    "tmax": "The line's design temperature, as the user gave it"
  },
  "note": "Bayswater to Singleton, one Drake at 75 °C, 2025"
}
```

**Reply:**

**Your inputs**

- Type: Drake (ACSR 795 kcmil 26/7)
- Maximum temperature: 75 °C

**Assumptions**

1. Ends: Bayswater Substation at -32.39912, 150.94525 and Singleton substation at -32.53131, 151.07635; the weather is NASA POWER's at their midpoint, from 2025-01-01 to 2025-12-31.
2. Conductor: one Drake (ACSR 795 kcmil 26/7) a phase, rated to 75 °C, absorptivity 0.5 and emissivity 0.5.
3. Static rating: 40 °C air, 0.61 m/s of wind at 90° to the line and 1,000 W/m² of sun, the page's default, a common choice in Australia; send your operator's own if it differs.
4. Wind: NASA POWER's 10 m wind as it is (factor 1); a sheltered span may feel less.

[Open Dynamic Line Rating Simulator on this scenario](https://tool.adjiebrotots.com/dynamic-line-rating-simulator/#load&v=1&start=-32.39912,%20150.94525&finish=-32.53131,%20151.07635&dateFrom=2025-01-01&why.dateFrom=The%20whole%20of%202025,%20as%20asked&dateTo=2025-12-31&conductor=DRAKE&bundle=1&tmax=75&why.tmax=The%20line%27s%20design%20temperature,%20as%20the%20user%20gave%20it&method=both&note=Bayswater%20to%20Singleton,%20one%20Drake%20at%2075%20%C2%B0C,%202025)

```
https://tool.adjiebrotots.com/dynamic-line-rating-simulator/#load&v=1&start=-32.39912,%20150.94525&finish=-32.53131,%20151.07635&dateFrom=2025-01-01&why.dateFrom=The%20whole%20of%202025,%20as%20asked&dateTo=2025-12-31&conductor=DRAKE&bundle=1&tmax=75&why.tmax=The%20line%27s%20design%20temperature,%20as%20the%20user%20gave%20it&method=both&note=Bayswater%20to%20Singleton,%20one%20Drake%20at%2075%20%C2%B0C,%202025
```

Open the link to see the result.

## Files

- `references/dynamic-line-rating-simulator.md`: Dynamic Line Rating Simulator. Every key with its label, unit, range and default, the Quick Starts and what each sets, list and json syntaxes, and an example.
- `references/params.json`: the same keys as data (what the script checks against).
- `scripts/build_link.py`: builds and checks the link. `python3 scripts/build_link.py --help` explains it.

Source: https://tool.adjiebrotots.com/dynamic-line-rating-simulator/ai/ (this skill, kept up to date with the tool).
