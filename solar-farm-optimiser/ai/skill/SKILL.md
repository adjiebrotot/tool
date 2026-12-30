---
name: brotools-solar-farm-optimiser
description: "Opens Adjie Brotools' Solar Farm Site Optimiser (https://tool.adjiebrotots.com/solar-farm-optimiser/) on the user's own scenario with one link, and the tool computes the answer. Use when the user asks about designing a solar farm on a real piece of land: the layout with the best net present cost or the most MW that pays, with row spacing, panel to grid ratio, trackers or fixed or east-west tables, panel type, central or string inverters, battery size, roads, cables and cut and fill, the yearly energy (P50, P75, P90) from NASA POWER weather, and the plan, DXF and yield report. Also use when they mention tool.adjiebrotots.com/solar-farm-optimiser."
---

# Solar Farm Site Optimiser on tool.adjiebrotots.com

Solar Farm Site Optimiser is a free calculator that runs in the user's browser. This skill turns the user's question into **one link** that opens the tool on their scenario. The tool, not you, works out the result: its figures come from its own model and data, and anything you work out separately can differ from what the user then sees.

## What it decides

- **Solar Farm Site Optimiser** (`solar-farm-optimiser/builder`): The solar farm layout with the best net present cost on a real piece of land: row spacing, panel to grid ratio, panel, mounting, inverter, battery and earthworks, with every table, station, cable and road placed on the ground, the energy worked out hour by hour from that place's weather, and the drawings and yield report to go with it.

## Workflow

1. **Pick the page.** Read the user's request and choose the page above that answers it. Open its reference (`references/<page>.md`, listed under Files) and read the LINK FORMAT, the most important keys and the Quick Starts. The reference is long: read the parts you need.
2. **Separate what the user said from what you must choose.** Every figure the user gave goes in as they gave it (convert units or periods only to match the field, and say so).
3. **Fill every other input that matters with a researched assumption.**
   - If you can search the web, do it for figures that change over time or by place. For this tool that usually means the user's land only as they give it (its corners and connection point; never invent a boundary), power purchase prices and support schemes for their country and year, the exchange rate to US dollars, farmland prices or rents nearby, and panel, inverter and battery prices from a dated source where the user asks for their own. Prefer official and primary sources and note each source and its date.
   - If you cannot search, use your own knowledge and say it is an estimate as of your knowledge date.
   - Start from the nearest Quick Start (`qs`) for the user's place and case, and keep its figures unless you have a better one for this user. Send only what differs from it.
   - Prefer what the user said earlier in the conversation over general figures. Never invent a figure the user gave differently.
4. **Build the link with the script** (it checks every key, range and choice, and encodes the link exactly):
   ```bash
   python3 scripts/build_link.py --fields solar-farm-optimiser/builder --find <words>     # look up keys
   python3 scripts/build_link.py --quickstarts solar-farm-optimiser/builder --find <words> # look up Quick Starts
   python3 scripts/build_link.py spec.json                                   # build the link
   ```
   `spec.json` holds `page`, `qs`, `set` (key: value, in the units the field shows on screen, numbers written plainly: `800000`, `6.5`, never `800,000` or `6,5`), `why` (key: your reason, 200 characters at most, shown to the user beside the value; a list key or `json` can have one too), `note` (one line, such as the place and date), `json` (an object, for a page whose reference defines it) and `run` (0 opens the page without solving, as the reference says). If it prints NOT BUILT, fix what it lists and run it again. Use the link it prints exactly as printed.
   The script checks every form field: its key, range, step and choices. List keys and `json` are checked by the tool when the link opens, so write them exactly in the syntax the reference gives (its COMPACT LISTS and JSON sections), with the names it lists. A Quick Start sets only what its line in the reference lists; when a list key (a set of tickers, portfolios or offers) replaces what the Quick Start holds, send every setting you want with it.
   If you cannot run code, build the link by hand from the LINK FORMAT in the reference, using only keys and values listed there, and check each value against its range.
5. **Reply in the format below, and stop.**

## Reply format

Your whole reply has these four parts, in this order, written in the user's language (keys and the link stay as they are):

1. **Your inputs**: a short list of what the user stated, each with the value that goes in the link.
2. **Assumptions**: a numbered list (or a table: Input | Value | Source or rationale), one entry per input you chose, each with its value and its source with the date for anything you looked up, or "estimate" and your reason for anything from your own knowledge. Put the same reason, shortened, in that key's `why`.
3. **The link**, as a clickable Markdown link to tool.adjiebrotots.com/solar-farm-optimiser/..., and again inside a code block so the user can copy it if their chat app breaks a long link.
4. The sentence: **Open the link to see the result.** You may add one line inviting the user to correct any assumption, and then you will send a new link.

**Do not state results.** No verdict, figure, estimate, range, "roughly", "likely", or preview of what the tool will show, not even if the user asks. The only numbers in your reply are the inputs in the link. If the user asks what the answer is, explain that the tool works it out from these inputs and the link opens it, and offer to change any input.

If the request is outside what this tool does, say so, give the tool's address and help the user as you normally would.

## Link format (summary)

```
https://tool.adjiebrotots.com/solar-farm-optimiser/builder/#load&v=1&qs=<quick start>&<key>=<value>&why.<key>=<reason>&note=<one line>
```
- `#load` then `key=value` pairs joined by `&`, each value percent-encoded. `v=1` always.
- Values in the units the field shows: `6.1` for 6.1 %, `800000` for 800,000. A choice takes its listed value.
- The tool starts from the Quick Start (or its defaults) and applies each key. Keys not named keep their base value.
- Out of range numbers are pulled into range and unknown keys are skipped, and the tool tells the user. The script stops you before either happens.
- Never use the keys `s`, `open` or `embed`.

## Worked example

**User:** Using tool.adjiebrotots.com/solar-farm-optimiser, on the Merredin example, what is the best layout if daytime power sells for US$45/MWh and evening power for US$220? Size a battery if one pays.

**Spec** (`solar-farm-optimiser/builder`):

```json
{
  "page": "solar-farm-optimiser/builder",
  "set": {
    "priceDay": "45",
    "priceEve": "220",
    "battery": "best",
    "batPlace": "best"
  },
  "why": {
    "batPlace": "Try the battery beside the inverters and at the grid, since no place was given"
  },
  "qs": "merredin",
  "note": "Merredin example, evening price with a battery sized to it, December 2026"
}
```

**Reply:**

**Your inputs**

- Daytime: 45 $/MWh
- Evening: 220 $/MWh
- Battery: Best size
- Beside: Try both

**Assumptions**

1. Site: the Merredin Quick Start, 388 ha in Western Australia with a 100 MW grid connection, one-sided panels on trackers and central inverters.
2. Prices: US$45/MWh by day and US$220/MWh from 17:00 to 21:00, your figures, unchanged for the whole 30 years.
3. Battery: the tool sizes it, or leaves it out if none pays, at US$241/kWh plus US$372/kW, and tries it both beside the inverters and at the grid.
4. Money: a 7% discount rate, land bought at US$7,000/ha, and no charge for the grid connection.

[Open Solar Farm Site Optimiser on this scenario](https://tool.adjiebrotots.com/solar-farm-optimiser/builder/#load&v=1&qs=merredin&priceDay=45&priceEve=220&battery=best&batPlace=best&why.batPlace=Try%20the%20battery%20beside%20the%20inverters%20and%20at%20the%20grid,%20since%20no%20place%20was%20given&note=Merredin%20example,%20evening%20price%20with%20a%20battery%20sized%20to%20it,%20December%202026)

```
https://tool.adjiebrotots.com/solar-farm-optimiser/builder/#load&v=1&qs=merredin&priceDay=45&priceEve=220&battery=best&batPlace=best&why.batPlace=Try%20the%20battery%20beside%20the%20inverters%20and%20at%20the%20grid,%20since%20no%20place%20was%20given&note=Merredin%20example,%20evening%20price%20with%20a%20battery%20sized%20to%20it,%20December%202026
```

Open the link to see the result.

## Files

- `references/solar-farm-optimiser-builder.md`: Solar Farm Site Optimiser. Every key with its label, unit, range and default, the Quick Starts and what each sets, list and json syntaxes, and an example.
- `references/params.json`: the same keys as data (what the script checks against).
- `scripts/build_link.py`: builds and checks the link. `python3 scripts/build_link.py --help` explains it.

Source: https://tool.adjiebrotots.com/solar-farm-optimiser/ai/ (this skill, kept up to date with the tool).
