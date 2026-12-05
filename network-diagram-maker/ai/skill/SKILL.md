---
name: brotools-network-diagram-maker
description: "Opens Adjie Brotools' Project Schedule Network Diagram Maker (https://tool.adjiebrotots.com/network-diagram-maker/) on the user's own scenario with one link, and the tool computes the answer. Use when the user asks about project network diagrams: activity on arrow (AOA, the arrow diagramming method ADM) with numbered events, and activity on node (AON, the precedence diagramming method PDM) with early and late start and finish in each box, the critical path, float, forward and backward passes, from a list of activities with durations and predecessors, including textbook CPM exercises, and progress to a status date with the updated times beside the planned ones. Also use when they mention tool.adjiebrotots.com/network-diagram-maker."
---

# Project Schedule Network Diagram Maker on tool.adjiebrotots.com

Project Schedule Network Diagram Maker is a free calculator that runs in the user's browser. This skill turns the user's question into **one link** that opens the tool on their scenario. The tool, not you, works out the result: its figures come from its own model and data, and anything you work out separately can differ from what the user then sees.

## What it decides

- **Project Schedule Network Diagram Maker** (`network-diagram-maker`): What depends on what, and which chain sets the finish: from a list of activities with durations and predecessors, in calendar days or in business days with a weekend and public holidays, the forward and backward passes of the critical path method (CPM), each activity's earliest and latest start and finish, its total float, and the critical path. It draws the project two ways: as an activity on arrow (AOA) diagram, the arrow diagramming method (ADM), where each activity is an arrow between numbered events (the circles where activities meet, with their earliest and latest event times) and dummy activities carry dependencies an arrow cannot; and as an activity on node (AON) diagram, the precedence diagramming method (PDM), a box per activity with its ES, EF, LS, LF and float, joined by finish-to-start, start-to-start, finish-to-finish and start-to-finish links with lags. With actuals to a status date, it reschedules the work left and shows on both diagrams each task's progress and the times that moved, the planned ones struck through with the new ones beside, and flags the tasks that started late, overran or are behind. It flags missed deadlines and over-used resources, arranges a large network to a slide's shape, and keeps the project as an Excel workbook with Plan and Actuals sheets. The same project opens as a Gantt chart in the Gantt Chart Maker and as an S-curve in the S-Curve Generator (See as).

## Workflow

1. **Pick the page.** Read the user's request and choose the page above that answers it. Open its reference (`references/<page>.md`, listed under Files) and read the LINK FORMAT, the most important keys and the Quick Starts. The reference is long: read the parts you need.
2. **Separate what the user said from what you must choose.** Every figure the user gave goes in as they gave it (convert units or periods only to match the field, and say so).
3. **Fill every other input that matters with a researched assumption.**
   - If you can search the web, do it for figures that change over time or by place. For this tool that usually means the activities, durations and dependencies only as the user gives them (a textbook or exam question as written); where they leave a duration out, a typical one, said in the assumptions; progress only as the user gives it. Prefer official and primary sources and note each source and its date.
   - If you cannot search, use your own knowledge and say it is an estimate as of your knowledge date.
   - Start from the nearest Quick Start (`qs`) for the user's place and case, and keep its figures unless you have a better one for this user. Send only what differs from it.
   - Prefer what the user said earlier in the conversation over general figures. Never invent a figure the user gave differently.
4. **Build the link with the script** (it checks every key, range and choice, and encodes the link exactly):
   ```bash
   python3 scripts/build_link.py --fields network-diagram-maker --find <words>     # look up keys
   python3 scripts/build_link.py --quickstarts network-diagram-maker --find <words> # look up Quick Starts
   python3 scripts/build_link.py spec.json                                   # build the link
   ```
   `spec.json` holds `page`, `qs`, `set` (key: value, in the units the field shows on screen, numbers written plainly: `800000`, `6.5`, never `800,000` or `6,5`), `why` (key: your reason, 200 characters at most, shown to the user beside the value; a list key or `json` can have one too), `note` (one line, such as the place and date), `json` (an object, for a page whose reference defines it). If it prints NOT BUILT, fix what it lists and run it again. Use the link it prints exactly as printed.
   The script checks every form field: its key, range, step and choices. List keys, part settings (`dur....`) and `json` are checked by the tool when the link opens, so write them exactly in the syntax the reference gives (its COMPACT LISTS and JSON sections), with the names it lists. A Quick Start sets only what its line in the reference lists; when a list key (a set of tickers, portfolios or offers) replaces what the Quick Start holds, send every setting you want with it.
   If you cannot run code, build the link by hand from the LINK FORMAT in the reference, using only keys and values listed there, and check each value against its range.
5. **Reply in the format below, and stop.**

## Reply format

Your whole reply has these four parts, in this order, written in the user's language (keys and the link stay as they are):

1. **Your inputs**: a short list of what the user stated, each with the value that goes in the link.
2. **Assumptions**: a numbered list (or a table: Input | Value | Source or rationale), one entry per input you chose, each with its value and its source with the date for anything you looked up, or "estimate" and your reason for anything from your own knowledge. Put the same reason, shortened, in that key's `why`.
3. **The link**, as a clickable Markdown link to tool.adjiebrotots.com/network-diagram-maker/..., and again inside a code block so the user can copy it if their chat app breaks a long link.
4. The sentence: **Open the link to see the result.** You may add one line inviting the user to correct any assumption, and then you will send a new link.

**Do not state results.** No verdict, figure, estimate, range, "roughly", "likely", or preview of what the tool will show, not even if the user asks. The only numbers in your reply are the inputs in the link. If the user asks what the answer is, explain that the tool works it out from these inputs and the link opens it, and offer to change any input.

If the request is outside what this tool does, say so, give the tool's address and help the user as you normally would.

## Link format (summary)

```
https://tool.adjiebrotots.com/network-diagram-maker/#load&v=1&qs=<quick start>&<key>=<value>&why.<key>=<reason>&note=<one line>
```
- `#load` then `key=value` pairs joined by `&`, each value percent-encoded. `v=1` always.
- Values in the units the field shows: `6.1` for 6.1 %, `800000` for 800,000. A choice takes its listed value.
- The tool starts from the Quick Start (or its defaults) and applies each key. Keys not named keep their base value.
- Out of range numbers are pulled into range and unknown keys are skipped, and the tool tells the user. The script stops you before either happens.
- Never use the keys `s`, `open` or `embed`.

## Worked example

**User:** draw the activity on arrow and activity on node diagrams for this project and find the critical path. A takes 3 days, B 5 days, C 2 days. D needs A and takes 4 days. E needs A and B and takes 6 days. F needs C and D and takes 3 days. G needs E and F and takes 2 days.

**Spec** (`network-diagram-maker`):

```json
{
  "page": "network-diagram-maker",
  "set": {
    "name": "Critical path exercise",
    "tasks": "1:A:3;2:B:5;3:C:2;4:D:4:1;5:E:6:1,2;6:F:3:3,4;7:G:2:5,6",
    "viewSel": "arrow"
  },
  "why": {
    "tasks": "The seven activities, durations and predecessors as given, each by its letter, numbered 1 to 7 in order",
    "viewSel": "The user asked for the activity on arrow diagram first; the node diagram is one click away"
  },
  "note": "CPM exercise A to G"
}
```

**Reply:**

**Your inputs**

- View: Arrow (AOA)

**Assumptions**

1. Activities: A to G as given, numbered 1 to 7 in the table so predecessors can name them; their names stay A to G on the diagrams.
2. Dependencies: every one finish-to-start with no lag, as a textbook network means.
3. Days: calendar days, every day counted, and the project starts today; a start date would change only the calendar dates, never the critical path or the float.
4. The arrow diagram adds a dummy activity wherever two activities would otherwise share both their events, or a dependency cannot be drawn with the arrows alone (here E, which needs both A and B, while D needs only A).

[Open Project Schedule Network Diagram Maker on this scenario](https://tool.adjiebrotots.com/network-diagram-maker/#load&v=1&name=Critical%20path%20exercise&tasks=1:A:3%3B2:B:5%3B3:C:2%3B4:D:4:1%3B5:E:6:1,2%3B6:F:3:3,4%3B7:G:2:5,6&why.tasks=The%20seven%20activities,%20durations%20and%20predecessors%20as%20given,%20each%20by%20its%20letter,%20numbered%201%20to%207%20in%20order&viewSel=arrow&why.viewSel=The%20user%20asked%20for%20the%20activity%20on%20arrow%20diagram%20first%3B%20the%20node%20diagram%20is%20one%20click%20away&note=CPM%20exercise%20A%20to%20G)

```
https://tool.adjiebrotots.com/network-diagram-maker/#load&v=1&name=Critical%20path%20exercise&tasks=1:A:3%3B2:B:5%3B3:C:2%3B4:D:4:1%3B5:E:6:1,2%3B6:F:3:3,4%3B7:G:2:5,6&why.tasks=The%20seven%20activities,%20durations%20and%20predecessors%20as%20given,%20each%20by%20its%20letter,%20numbered%201%20to%207%20in%20order&viewSel=arrow&why.viewSel=The%20user%20asked%20for%20the%20activity%20on%20arrow%20diagram%20first%3B%20the%20node%20diagram%20is%20one%20click%20away&note=CPM%20exercise%20A%20to%20G
```

Open the link to see the result.

## Files

- `references/network-diagram-maker.md`: Project Schedule Network Diagram Maker. Every key with its label, unit, range and default, the Quick Starts and what each sets, list and json syntaxes, and an example.
- `references/params.json`: the same keys as data (what the script checks against).
- `scripts/build_link.py`: builds and checks the link. `python3 scripts/build_link.py --help` explains it.

Source: https://tool.adjiebrotots.com/network-diagram-maker/ai/ (this skill, kept up to date with the tool).
