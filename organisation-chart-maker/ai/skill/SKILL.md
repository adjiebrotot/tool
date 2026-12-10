---
name: brotools-organisation-chart-maker
description: "Opens Adjie Brotools' Organisation Chart Maker (https://tool.adjiebrotots.com/organisation-chart-maker/) on the user's own scenario with one link, and the tool computes the answer. Use when the user asks about making an organisation chart (org chart): who reports to whom as a hierarchy of line managers, with dotted-line coordination, and who does what as a team and role matrix (a matrix organisation, people by department and function), from a list of people with their title, role, team, team leader and line manager, coloured by team, role group or location, opened in the browser and kept as an Excel workbook that checks itself. Also use when they mention tool.adjiebrotots.com/organisation-chart-maker."
---

# Organisation Chart Maker on tool.adjiebrotots.com

Organisation Chart Maker is a free calculator that runs in the user's browser. This skill turns the user's question into **one link** that opens the tool on their scenario. The tool, not you, works out the result: its figures come from its own model and data, and anything you work out separately can differ from what the user then sees.

## What it decides

- **Organisation Chart Maker** (`organisation-chart-maker`): Who reports to whom and who does what in an organisation, from a list of its people: each person's title, role, team, whether they lead that team, their line manager, the people they coordinate with, a photo and a location. It draws the reporting lines as a hierarchy (an org chart), each person's card under their line manager, with the people who coordinate joined by dashed lines; and a team and role matrix, the teams across and the roles down (grouped by role group), each person in the cell where their team and role meet, team leaders first. Either chart is coloured by team, role, role group or location, a team or role drawn in its own colour where the user gives one (a hex code) and in the next colour of the style's palette where not, in one of six styles (the site's own, a night version, tinted cards, minimal, a report and a presentation). The hierarchy can draw each team inside a dashed box with its name on the edge, fold any manager's reports away under a count, and compact itself to fit a square, a 4:3 slide, a 16:9 or a 21:9 screen. It works out each team's leaders, members and headcount and how many hold each role, and checks every row: a name, role or team left out, a role or team not on its list, a line manager or coordinator who is not in the organisation, someone who is their own line manager, a duplicate row, and line managers that go round in a circle. A person in two teams, or holding two roles, has a row for each, and appears once for each. The user can download either chart as SVG or PNG, and the organisation as an Excel workbook that checks itself (dropdowns for role, team and line manager, a team leader checkbox, each team's leaders and members filled in by formula).

## Workflow

1. **Pick the page.** Read the user's request and choose the page above that answers it. Open its reference (`references/<page>.md`, listed under Files) and read the LINK FORMAT, the most important keys and the Quick Starts. The reference is long: read the parts you need.
2. **Separate what the user said from what you must choose.** Every figure the user gave goes in as they gave it (convert units or periods only to match the field, and say so).
3. **Fill every other input that matters with a researched assumption.**
   - If you can search the web, do it for figures that change over time or by place. For this tool that usually means the people, titles, roles, teams, team leaders, line managers and locations only as the user gives them; where they leave a role group or a team out, a plain one for that kind of work, said in the assumptions; never invent a person. Prefer official and primary sources and note each source and its date.
   - If you cannot search, use your own knowledge and say it is an estimate as of your knowledge date.
   - Start from the nearest Quick Start (`qs`) for the user's place and case, and keep its figures unless you have a better one for this user. Send only what differs from it.
   - Prefer what the user said earlier in the conversation over general figures. Never invent a figure the user gave differently.
4. **Build the link with the script** (it checks every key, range and choice, and encodes the link exactly):
   ```bash
   python3 scripts/build_link.py --fields organisation-chart-maker --find <words>     # look up keys
   python3 scripts/build_link.py --quickstarts organisation-chart-maker --find <words> # look up Quick Starts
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
3. **The link**, as a clickable Markdown link to tool.adjiebrotots.com/organisation-chart-maker/..., and again inside a code block so the user can copy it if their chat app breaks a long link.
4. The sentence: **Open the link to see the result.** You may add one line inviting the user to correct any assumption, and then you will send a new link.

**Do not state results.** No verdict, figure, estimate, range, "roughly", "likely", or preview of what the tool will show, not even if the user asks. The only numbers in your reply are the inputs in the link. If the user asks what the answer is, explain that the tool works it out from these inputs and the link opens it, and offer to change any input.

If the request is outside what this tool does, say so, give the tool's address and help the user as you normally would.

## Link format (summary)

```
https://tool.adjiebrotots.com/organisation-chart-maker/#load&v=1&qs=<quick start>&<key>=<value>&why.<key>=<reason>&note=<one line>
```
- `#load` then `key=value` pairs joined by `&`, each value percent-encoded. `v=1` always.
- Values in the units the field shows: `6.1` for 6.1 %, `800000` for 800,000. A choice takes its listed value.
- The tool starts from the Quick Start (or its defaults) and applies each key. Keys not named keep their base value.
- Out of range numbers are pulled into range and unknown keys are skipped, and the tool tells the user. The script stops you before either happens.
- Never use the keys `s`, `open` or `embed`.

## Worked example

**User:** draw our café's org chart. Ana Costa owns it. Ben Hall is the head chef and runs the kitchen with two cooks, Chris Wu and Dina Patel. Ella Moore manages front of house with two baristas, Finn Lee and Gia Russo. Gia also does the ordering with Ben. Everyone is at the Fremantle shop.

**Spec** (`organisation-chart-maker`):

```json
{
  "page": "organisation-chart-maker",
  "set": {
    "name": "Harbour Café",
    "people": "Ana Costa:Owner:Owner:Management::::Fremantle;Ben Hall:Head Chef:Chef:Kitchen:1:Ana Costa:Gia Russo:Fremantle;Chris Wu:Cook:Cook:Kitchen::Ben Hall::Fremantle;Dina Patel:Cook:Cook:Kitchen::Ben Hall::Fremantle;Ella Moore:Front of House Manager:Manager:Front of house:1:Ana Costa::Fremantle;Finn Lee:Barista:Barista:Front of house::Ella Moore::Fremantle;Gia Russo:Barista:Barista:Front of house::Ella Moore:Ben Hall:Fremantle",
    "roles": "Owner:Management;Manager:Management;Chef:Kitchen;Cook:Kitchen;Barista:Service",
    "teams": "Management;Kitchen;Front of house"
  },
  "why": {
    "people": "The seven people the user named, each with the team they work in and the person they report to",
    "roles": "Role groups chosen to separate management, kitchen and service work"
  },
  "note": "Harbour Café org chart"
}
```

**Reply:**

**Assumptions**

1. Teams: Management (Ana), Kitchen (Ben, Chris and Dina) and Front of house (Ella, Finn and Gia).
2. Team leaders: Ben leads the kitchen and Ella front of house; Management has no team leader.
3. Line managers: Ben and Ella report to Ana; the cooks to Ben; the baristas to Ella.
4. Coordination: Gia and Ben work together on the ordering, drawn as a dashed line.
5. Role groups: Management, Kitchen and Service, chosen to colour the chart by kind of work.

[Open Organisation Chart Maker on this scenario](https://tool.adjiebrotots.com/organisation-chart-maker/#load&v=1&name=Harbour%20Caf%C3%A9&people=Ana%20Costa:Owner:Owner:Management::::Fremantle%3BBen%20Hall:Head%20Chef:Chef:Kitchen:1:Ana%20Costa:Gia%20Russo:Fremantle%3BChris%20Wu:Cook:Cook:Kitchen::Ben%20Hall::Fremantle%3BDina%20Patel:Cook:Cook:Kitchen::Ben%20Hall::Fremantle%3BElla%20Moore:Front%20of%20House%20Manager:Manager:Front%20of%20house:1:Ana%20Costa::Fremantle%3BFinn%20Lee:Barista:Barista:Front%20of%20house::Ella%20Moore::Fremantle%3BGia%20Russo:Barista:Barista:Front%20of%20house::Ella%20Moore:Ben%20Hall:Fremantle&why.people=The%20seven%20people%20the%20user%20named,%20each%20with%20the%20team%20they%20work%20in%20and%20the%20person%20they%20report%20to&roles=Owner:Management%3BManager:Management%3BChef:Kitchen%3BCook:Kitchen%3BBarista:Service&why.roles=Role%20groups%20chosen%20to%20separate%20management,%20kitchen%20and%20service%20work&teams=Management%3BKitchen%3BFront%20of%20house&note=Harbour%20Caf%C3%A9%20org%20chart)

```
https://tool.adjiebrotots.com/organisation-chart-maker/#load&v=1&name=Harbour%20Caf%C3%A9&people=Ana%20Costa:Owner:Owner:Management::::Fremantle%3BBen%20Hall:Head%20Chef:Chef:Kitchen:1:Ana%20Costa:Gia%20Russo:Fremantle%3BChris%20Wu:Cook:Cook:Kitchen::Ben%20Hall::Fremantle%3BDina%20Patel:Cook:Cook:Kitchen::Ben%20Hall::Fremantle%3BElla%20Moore:Front%20of%20House%20Manager:Manager:Front%20of%20house:1:Ana%20Costa::Fremantle%3BFinn%20Lee:Barista:Barista:Front%20of%20house::Ella%20Moore::Fremantle%3BGia%20Russo:Barista:Barista:Front%20of%20house::Ella%20Moore:Ben%20Hall:Fremantle&why.people=The%20seven%20people%20the%20user%20named,%20each%20with%20the%20team%20they%20work%20in%20and%20the%20person%20they%20report%20to&roles=Owner:Management%3BManager:Management%3BChef:Kitchen%3BCook:Kitchen%3BBarista:Service&why.roles=Role%20groups%20chosen%20to%20separate%20management,%20kitchen%20and%20service%20work&teams=Management%3BKitchen%3BFront%20of%20house&note=Harbour%20Caf%C3%A9%20org%20chart
```

Open the link to see the result.

## Files

- `references/organisation-chart-maker.md`: Organisation Chart Maker. Every key with its label, unit, range and default, the Quick Starts and what each sets, list and json syntaxes, and an example.
- `references/params.json`: the same keys as data (what the script checks against).
- `scripts/build_link.py`: builds and checks the link. `python3 scripts/build_link.py --help` explains it.

Source: https://tool.adjiebrotots.com/organisation-chart-maker/ai/ (this skill, kept up to date with the tool).
