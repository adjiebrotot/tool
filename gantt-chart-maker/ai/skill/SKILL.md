---
name: brotools-gantt-chart-maker
description: "Opens Adjie Brotools' Gantt Chart Maker (https://tool.adjiebrotots.com/gantt-chart-maker/) on the user's own scenario with one link, and the tool computes the answer. Use when the user asks about making a Gantt chart and scheduling a project: when each task happens on a calendar, what overlaps, the critical path (CPM), total float, missed deadlines, resource conflicts and progress, for tasks with durations, dependencies (finish-to-start, start-to-start and the others, with lags), milestones, a WBS and resources, opened in the browser and kept as an Excel workbook. Formerly the Project Scheduler. Also use when they mention tool.adjiebrotots.com/gantt-chart-maker."
---

# Gantt Chart Maker on tool.adjiebrotots.com

Gantt Chart Maker is a free calculator that runs in the user's browser. This skill turns the user's question into **one link** that opens the tool on their scenario. The tool, not you, works out the result: its figures come from its own model and data, and anything you work out separately can differ from what the user then sees.

## What it decides

- **Gantt Chart Maker** (`gantt-chart-maker`): When each task happens and when the project finishes: the earliest start and finish of every task from its durations, dependencies and dates (the critical path method, CPM), drawn as bars on a calendar so what runs at the same time and what overlaps is plain, the critical path, how much each task can slip (total float), which deadlines (a target date on a task, kept apart from its Finish) are missed and by how much, and which resources are over their limit on which days. It also works out what each task costs (its Money amounts, plus its Man and Machine at their unit prices), each task's weight as its share of that cost, and from the % complete, Actual start and Actual finish typed on the tasks, each phase's and the whole project's progress. It shows the plan as a table and a Gantt chart (the bars filled as far as each task is done with Actuals), and the user can download it as an Excel workbook whose schedule, cost and weight columns are live formulas. The same project opens as an arrow or node diagram in the Project Schedule Network Diagram Maker and as an S-curve in the S-Curve Generator (See as).

## Workflow

1. **Pick the page.** Read the user's request and choose the page above that answers it. Open its reference (`references/<page>.md`, listed under Files) and read the LINK FORMAT, the most important keys and the Quick Starts. The reference is long: read the parts you need.
2. **Separate what the user said from what you must choose.** Every figure the user gave goes in as they gave it (convert units or periods only to match the field, and say so).
3. **Fill every other input that matters with a researched assumption.**
   - If you can search the web, do it for figures that change over time or by place. For this tool that usually means the tasks, durations, dependencies, dates and resources only as the user gives them; where they leave a duration out, a typical one for that kind of work, said in the assumptions. Prefer official and primary sources and note each source and its date.
   - If you cannot search, use your own knowledge and say it is an estimate as of your knowledge date.
   - Start from the nearest Quick Start (`qs`) for the user's place and case, and keep its figures unless you have a better one for this user. Send only what differs from it.
   - Prefer what the user said earlier in the conversation over general figures. Never invent a figure the user gave differently.
4. **Build the link with the script** (it checks every key, range and choice, and encodes the link exactly):
   ```bash
   python3 scripts/build_link.py --fields gantt-chart-maker --find <words>     # look up keys
   python3 scripts/build_link.py --quickstarts gantt-chart-maker --find <words> # look up Quick Starts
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
3. **The link**, as a clickable Markdown link to tool.adjiebrotots.com/gantt-chart-maker/..., and again inside a code block so the user can copy it if their chat app breaks a long link.
4. The sentence: **Open the link to see the result.** You may add one line inviting the user to correct any assumption, and then you will send a new link.

**Do not state results.** No verdict, figure, estimate, range, "roughly", "likely", or preview of what the tool will show, not even if the user asks. The only numbers in your reply are the inputs in the link. If the user asks what the answer is, explain that the tool works it out from these inputs and the link opens it, and offer to change any input.

If the request is outside what this tool does, say so, give the tool's address and help the user as you normally would.

## Link format (summary)

```
https://tool.adjiebrotots.com/gantt-chart-maker/#load&v=1&qs=<quick start>&<key>=<value>&why.<key>=<reason>&note=<one line>
```
- `#load` then `key=value` pairs joined by `&`, each value percent-encoded. `v=1` always.
- Values in the units the field shows: `6.1` for 6.1 %, `800000` for 800,000. A choice takes its listed value.
- The tool starts from the Quick Start (or its defaults) and applies each key. Keys not named keep their base value.
- Out of range numbers are pulled into range and unknown keys are skipped, and the tool tells the user. The script stops you before either happens.
- Never use the keys `s`, `open` or `embed`.

## Worked example

**User:** plan our kitchen renovation starting 1 March 2027. Strip-out takes 3 days with both builders. Then the plumber (4 days) and the electrician (3 days) do their rough-in at the same time. Plasterboard follows both, 5 days, then cabinets 4 days. The benchtops take 2 days and can start 2 days after the cabinets start. Tiling 3 days after the benchtops, then a final clean of 1 day. We need it done by 2 April. Budget $30,000.

**Spec** (`gantt-chart-maker`):

```json
{
  "page": "gantt-chart-maker",
  "set": {
    "name": "Kitchen renovation",
    "start": "2027-03-01",
    "tasks": "1:Preparation;1.1:Strip-out:3::::Builders[2];2:Rough-in;2.1:Plumbing rough-in:4:1.1:::Plumber;2.2:Electrical rough-in:3:1.1:::Electrician;3:Fit-out;3.1:Plasterboard:5:2.1,2.2:::Builders[2];3.2:Cabinets:4:3.1:::Builders[2];3.3:Benchtops:2:3.2SS+2;3.4:Tiling:3:3.3:::Builders;3.5:Final clean:1:3.4;3.6:Handover:0:3.5:::::2027-04-02",
    "resources": "Builders:Man:2;Plumber:Man:1;Electrician:Man:1;Budget:Money:30000"
  },
  "why": {
    "tasks": "The steps, durations and order the user gave, with the two rough-ins side by side after the strip-out and the benchtops starting 2 days into the cabinets",
    "resources": "The two builders, the plumber and the electrician the user named, and their budget of $30,000 with no costs assigned yet"
  },
  "note": "Kitchen renovation, March 2027"
}
```

**Reply:**

**Your inputs**

- name: Kitchen renovation

**Assumptions**

1. Tasks: the eight steps you gave, with your durations, grouped into three phases (Preparation, Rough-in, Fit-out) and closed by a Handover milestone.
2. Calendar days: every duration counts weekends, as the tool does, so the plan runs seven days a week.
3. Order: the plumbing and electrical rough-ins both wait for the strip-out and run side by side; plasterboard waits for both; the benchtops start 2 days after the cabinets start (start-to-start, lag 2).
4. Deadline: Handover is a milestone with a Deadline of 2 April 2027, and the tool flags it if the plan runs past it.
5. Budget: $30,000 is listed as the budget, but no task carries a cost yet, so the tool cannot say whether it is enough until costs are added (for example Budget[4500] on a task).

[Open Gantt Chart Maker on this scenario](https://tool.adjiebrotots.com/gantt-chart-maker/#load&v=1&name=Kitchen%20renovation&start=2027-03-01&tasks=1:Preparation%3B1.1:Strip-out:3::::Builders%5B2%5D%3B2:Rough-in%3B2.1:Plumbing%20rough-in:4:1.1:::Plumber%3B2.2:Electrical%20rough-in:3:1.1:::Electrician%3B3:Fit-out%3B3.1:Plasterboard:5:2.1,2.2:::Builders%5B2%5D%3B3.2:Cabinets:4:3.1:::Builders%5B2%5D%3B3.3:Benchtops:2:3.2SS%2B2%3B3.4:Tiling:3:3.3:::Builders%3B3.5:Final%20clean:1:3.4%3B3.6:Handover:0:3.5:::::2027-04-02&why.tasks=The%20steps,%20durations%20and%20order%20the%20user%20gave,%20with%20the%20two%20rough-ins%20side%20by%20side%20after%20the%20strip-out%20and%20the%20benchtops%20starting%202%20days%20into%20the%20cabinets&resources=Builders:Man:2%3BPlumber:Man:1%3BElectrician:Man:1%3BBudget:Money:30000&why.resources=The%20two%20builders,%20the%20plumber%20and%20the%20electrician%20the%20user%20named,%20and%20their%20budget%20of%20$30,000%20with%20no%20costs%20assigned%20yet&note=Kitchen%20renovation,%20March%202027)

```
https://tool.adjiebrotots.com/gantt-chart-maker/#load&v=1&name=Kitchen%20renovation&start=2027-03-01&tasks=1:Preparation%3B1.1:Strip-out:3::::Builders%5B2%5D%3B2:Rough-in%3B2.1:Plumbing%20rough-in:4:1.1:::Plumber%3B2.2:Electrical%20rough-in:3:1.1:::Electrician%3B3:Fit-out%3B3.1:Plasterboard:5:2.1,2.2:::Builders%5B2%5D%3B3.2:Cabinets:4:3.1:::Builders%5B2%5D%3B3.3:Benchtops:2:3.2SS%2B2%3B3.4:Tiling:3:3.3:::Builders%3B3.5:Final%20clean:1:3.4%3B3.6:Handover:0:3.5:::::2027-04-02&why.tasks=The%20steps,%20durations%20and%20order%20the%20user%20gave,%20with%20the%20two%20rough-ins%20side%20by%20side%20after%20the%20strip-out%20and%20the%20benchtops%20starting%202%20days%20into%20the%20cabinets&resources=Builders:Man:2%3BPlumber:Man:1%3BElectrician:Man:1%3BBudget:Money:30000&why.resources=The%20two%20builders,%20the%20plumber%20and%20the%20electrician%20the%20user%20named,%20and%20their%20budget%20of%20$30,000%20with%20no%20costs%20assigned%20yet&note=Kitchen%20renovation,%20March%202027
```

Open the link to see the result.

## Files

- `references/gantt-chart-maker.md`: Gantt Chart Maker. Every key with its label, unit, range and default, the Quick Starts and what each sets, list and json syntaxes, and an example.
- `references/params.json`: the same keys as data (what the script checks against).
- `scripts/build_link.py`: builds and checks the link. `python3 scripts/build_link.py --help` explains it.

Source: https://tool.adjiebrotots.com/gantt-chart-maker/ai/ (this skill, kept up to date with the tool).
