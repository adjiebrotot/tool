---
name: brotools-substation-designer
description: "Opens Adjie Brotools' Substation Designer (https://tool.adjiebrotots.com/substation-designer/) on the user's own scenario with one link, and the tool computes the answer. Use when the user asks about designing the layout of an electrical substation, outdoor AIS or indoor GIS, from 33 to 550 kV: the busbar scheme (single, double, main and transfer, breaker and a half, double breaker, ring), line, cable and transformer bays, the LV yard or switchroom, the land it needs, drawn as a single line diagram, a plan, sections and a 3D model, checked against the clearances of IEC 61936-1 or AS 2067, lightning shielding and the earth grid, with PDF, DXF and GLB to download. Also use when they mention tool.adjiebrotots.com/substation-designer."
---

# Substation Designer on tool.adjiebrotots.com

Substation Designer is a free calculator that runs in the user's browser. This skill turns the user's question into **one link** that opens the tool on their scenario. The tool, not you, works out the result: its figures come from its own model and data, and anything you work out separately can differ from what the user then sees.

## What it decides

- **Substation Designer** (`substation-designer/builder`): How an electrical substation from 33 to 550 kV is laid out, outdoors or in a building: the bays along the busbars, the breakers, disconnectors, instrument transformers and arresters in each, the transformers, the LV yard or switchroom, the control building, roads, trenches and fence, and how much land it all needs. The tool places every piece by the clearances of IEC 61936-1 (or checks them against AS 2067), checks lightning shielding, conductor heights and the earth grid, and draws the result as a single line diagram, a plan, sections and a 3D model, with PDF, DXF and GLB files and a schedule to download.

## Workflow

1. **Pick the page.** Read the user's request and choose the page above that answers it. Open its reference (`references/<page>.md`, listed under Files) and read the LINK FORMAT, the most important keys and the Quick Starts. The reference is long: read the parts you need.
2. **Separate what the user said from what you must choose.** Every figure the user gave goes in as they gave it (convert units or periods only to match the field, and say so).
3. **Fill every other input that matters with a researched assumption.**
   - If you can search the web, do it for figures that change over time or by place. For this tool that usually means the voltages, transformer ratings and the number of lines and cables only as the user gives them; the network operator's usual busbar scheme, LV voltage and transformer size at that voltage; the plot's corners only as the user gives them or as a published outline has them; the soil's electrical resistivity where the user has a survey. Prefer official and primary sources and note each source and its date.
   - If you cannot search, use your own knowledge and say it is an estimate as of your knowledge date.
   - Start from the nearest Quick Start (`qs`) for the user's place and case, and keep its figures unless you have a better one for this user. Send only what differs from it.
   - Prefer what the user said earlier in the conversation over general figures. Never invent a figure the user gave differently.
4. **Build the link with the script** (it checks every key, range and choice, and encodes the link exactly):
   ```bash
   python3 scripts/build_link.py --fields substation-designer/builder --find <words>     # look up keys
   python3 scripts/build_link.py --quickstarts substation-designer/builder --find <words> # look up Quick Starts
   python3 scripts/build_link.py spec.json                                   # build the link
   ```
   `spec.json` holds `page`, `qs`, `set` (key: value, in the units the field shows on screen, numbers written plainly: `800000`, `6.5`, never `800,000` or `6,5`), `why` (key: your reason, 200 characters at most, shown to the user beside the value; a list key or `json` can have one too), `note` (one line, such as the place and date), `json` (an object, for a page whose reference defines it). If it prints NOT BUILT, fix what it lists and run it again. Use the link it prints exactly as printed.
   The script checks every form field: its key, range, step and choices. List keys, part settings (`site....`, `meta....`, `draw....`, `plot....`) and `json` are checked by the tool when the link opens, so write them exactly in the syntax the reference gives (its COMPACT LISTS, REFERENCE and JSON sections), with the names it lists. A Quick Start sets only what its line in the reference lists; when a list key (a set of tickers, portfolios or offers) replaces what the Quick Start holds, send every setting you want with it.
   If you cannot run code, build the link by hand from the LINK FORMAT in the reference, using only keys and values listed there, and check each value against its range.
5. **Reply in the format below, and stop.**

## Reply format

Your whole reply has these four parts, in this order, written in the user's language (keys and the link stay as they are):

1. **Your inputs**: a short list of what the user stated, each with the value that goes in the link.
2. **Assumptions**: a numbered list (or a table: Input | Value | Source or rationale), one entry per input you chose, each with its value and its source with the date for anything you looked up, or "estimate" and your reason for anything from your own knowledge. Put the same reason, shortened, in that key's `why`.
3. **The link**, as a clickable Markdown link to tool.adjiebrotots.com/substation-designer/..., and again inside a code block so the user can copy it if their chat app breaks a long link.
4. The sentence: **Open the link to see the result.** You may add one line inviting the user to correct any assumption, and then you will send a new link.

**Do not state results.** No verdict, figure, estimate, range, "roughly", "likely", or preview of what the tool will show, not even if the user asks. The only numbers in your reply are the inputs in the link. If the user asks what the answer is, explain that the tool works it out from these inputs and the link opens it, and offer to change any input.

If the request is outside what this tool does, say so, give the tool's address and help the user as you normally would.

## Link format (summary)

```
https://tool.adjiebrotots.com/substation-designer/builder/#load&v=1&qs=<quick start>&<key>=<value>&why.<key>=<reason>&note=<one line>
```
- `#load` then `key=value` pairs joined by `&`, each value percent-encoded. `v=1` always.
- Values in the units the field shows: `6.1` for 6.1 %, `800000` for 800,000. A choice takes its listed value.
- The tool starts from the Quick Start (or its defaults) and applies each key. Keys not named keep their base value.
- Out of range numbers are pulled into range and unknown keys are skipped, and the tool tells the user. The script stops you before either happens.
- Never use the keys `s`, `open` or `embed`.

## Worked example

**User:** Using tool.adjiebrotots.com/substation-designer, lay out a 150/20 kV substation near Semarang with a double busbar, two overhead lines from the north, two 60 MVA transformers and six 20 kV cable feeders going south. We draw to PLN's practice.

**Spec** (`substation-designer/builder`):

```json
{
  "page": "substation-designer/builder",
  "set": {
    "title": "Semarang 150/20 kV substation",
    "kv": "150",
    "lv": "20",
    "scheme": "dbb",
    "circuits": "hv:ohl:n:2,lv:cable:s:6",
    "txs": "2",
    "mva": "60",
    "spares": "1",
    "lvMode": "indoor",
    "draw": "pln"
  },
  "why": {
    "circuits": "Two lines from the north and six feeders to the south, as you said",
    "spares": "Room for one more bay; send 0 if none is planned",
    "lvMode": "20 kV switchgear stands in a building",
    "draw": "SNI sheets in Bahasa Indonesia with R, S, T phases"
  },
  "note": "150/20 kV near Semarang, double busbar"
}
```

**Reply:**

**Your inputs**

- HV voltage: 150 kV
- LV voltage: 20 kV
- Rating of each transformer: 60 MVA
- Drawing style: pln

**Assumptions**

1. Land: sized to fit the design, since you gave no plot. Send its width and depth, or its corners, to have the yard fitted into it.
2. Future bays: one, with its space kept along the busbars.
3. Switchgear: live tank breakers and centre break disconnectors outdoors, with the 20 kV panels in a building.
4. Clearances: IEC 61936-1.
5. Soil: 100 Ω·m for the earth grid, the page's default, until you have a survey.

[Open Substation Designer on this scenario](https://tool.adjiebrotots.com/substation-designer/builder/#load&v=1&title=Semarang%20150/20%20kV%20substation&kv=150&lv=20&scheme=dbb&circuits=hv:ohl:n:2,lv:cable:s:6&why.circuits=Two%20lines%20from%20the%20north%20and%20six%20feeders%20to%20the%20south,%20as%20you%20said&txs=2&mva=60&spares=1&why.spares=Room%20for%20one%20more%20bay%3B%20send%200%20if%20none%20is%20planned&lvMode=indoor&why.lvMode=20%20kV%20switchgear%20stands%20in%20a%20building&draw=pln&why.draw=SNI%20sheets%20in%20Bahasa%20Indonesia%20with%20R,%20S,%20T%20phases&note=150/20%20kV%20near%20Semarang,%20double%20busbar)

```
https://tool.adjiebrotots.com/substation-designer/builder/#load&v=1&title=Semarang%20150/20%20kV%20substation&kv=150&lv=20&scheme=dbb&circuits=hv:ohl:n:2,lv:cable:s:6&why.circuits=Two%20lines%20from%20the%20north%20and%20six%20feeders%20to%20the%20south,%20as%20you%20said&txs=2&mva=60&spares=1&why.spares=Room%20for%20one%20more%20bay%3B%20send%200%20if%20none%20is%20planned&lvMode=indoor&why.lvMode=20%20kV%20switchgear%20stands%20in%20a%20building&draw=pln&why.draw=SNI%20sheets%20in%20Bahasa%20Indonesia%20with%20R,%20S,%20T%20phases&note=150/20%20kV%20near%20Semarang,%20double%20busbar
```

Open the link to see the result.

## Files

- `references/substation-designer-builder.md`: Substation Designer. Every key with its label, unit, range and default, the Quick Starts and what each sets, list and json syntaxes, and an example.
- `references/params.json`: the same keys as data (what the script checks against).
- `scripts/build_link.py`: builds and checks the link. `python3 scripts/build_link.py --help` explains it.

Source: https://tool.adjiebrotots.com/substation-designer/ai/ (this skill, kept up to date with the tool).
