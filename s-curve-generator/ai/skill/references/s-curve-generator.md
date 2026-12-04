S-Curve Generator: use this tool with an AI assistant
https://tool.adjiebrotots.com/s-curve-generator/

This is the full reference for one page of the skill brotools-s-curve-generator: read SKILL.md first.

For people: Install this tool's skill in your AI assistant (Claude, ChatGPT, Grok and others) and
ask your question. It replies with a link that opens this tool on your scenario and lists what it
assumed, and the tool works out the answer. The rest of this file is written for the assistant.

WHAT THIS TOOL DECIDES
How much of a project is done, cumulatively, over time, against the plan: the planned running total
(the S-curve) and the actual one to a status date, the gap between them in value and in time (how
many days or periods ahead or behind the work is), and each period's planned and actual amounts.
From a schedule (the project in the same template as the Gantt Chart Maker), each task's cost is its
planned value, spread over its days evenly, front-loaded, back-loaded or as a bell; its % complete
of that cost is the work done (earned value), from its Actual start to its Actual finish or the
status date. Without costs it weighs each task by its days. It can also measure weighted task
percent complete, or the overall percent complete from readings. From periods, it reads figures
typed in per period (monthly cost, weekly percent, or several weighted work items) as given, per
period or as running totals. It draws the curves with each period's bars, lists the periods in a
table, and downloads the chart and a CSV.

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
https://tool.adjiebrotots.com/s-curve-generator/#load&v=1&qs=<quick start>&<key>=<value>&...&why.<key>=<your reason>&note=<one line>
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
Request: we have a 10-week office refurbishment starting 1 March 2027, budget $200,000. Demolition
(2 weeks, $20,000) is done. Electrical (3 weeks, $50,000, after demolition) is half done. Joinery (4
weeks, $90,000, after electrical) and painting (2 weeks, $40,000, after joinery) have not started.
Where are we as of 26 March 2027?
A reply in that form:
Your inputs:
- name: Office refurbishment
Assumptions:
1. Planned value: each task's cost, spread over its days (calendar days, weekends counted) as a
   bell, slow at its start and end, so the plan totals $200,000.
2. Work done: demolition at 100% and electrical at 50% of its cost, as you said; the rest at 0.
3. Dates: demolition began on 1 March and finished on 14 March; electrical began on 15 March when
   demolition ended. Give the real dates if they differ.
4. Status date: 26 March 2027, where the actual line stops and the gap is measured.
https://tool.adjiebrotots.com/s-curve-generator/#load&v=1&name=Office%20refurbishment&start=2027-03-01&tasks=1:Strip-out%3B1.1:Demolition:14::::Budget%5B20000%5D:100::2027-03-01:2027-03-14%3B2:Fit-out%3B2.1:Electrical:21:1.1:::Budget%5B50000%5D:50::2027-03-15%3B2.2:Joinery:28:2.1:::Budget%5B90000%5D%3B2.3:Painting:14:2.2:::Budget%5B40000%5D%3B2.4:Handover:0:2.3&why.tasks=The%20four%20trades%20in%20the%20order%20given,%20in%20two%20phases,%20each%20with%20its%20cost%20as%20its%20planned%20value,%20demolition%20finished%20and%20electrical%20half%20done%20since%2015%20March&resources=Budget:Money:200000&why.resources=The%20$200,000%20budget%20the%20user%20gave,%20as%20one%20Money%20resource%20the%20tasks%20draw%20their%20costs%20from&statusDate=2027-03-26&why.statusDate=The%20date%20the%20user%20asked%20about,%20the%20progress%20being%20as%20of%20then&note=Office%20refurbishment%20S-curve,%2026%20March%202027
```
https://tool.adjiebrotots.com/s-curve-generator/#load&v=1&name=Office%20refurbishment&start=2027-03-01&tasks=1:Strip-out%3B1.1:Demolition:14::::Budget%5B20000%5D:100::2027-03-01:2027-03-14%3B2:Fit-out%3B2.1:Electrical:21:1.1:::Budget%5B50000%5D:50::2027-03-15%3B2.2:Joinery:28:2.1:::Budget%5B90000%5D%3B2.3:Painting:14:2.2:::Budget%5B40000%5D%3B2.4:Handover:0:2.3&why.tasks=The%20four%20trades%20in%20the%20order%20given,%20in%20two%20phases,%20each%20with%20its%20cost%20as%20its%20planned%20value,%20demolition%20finished%20and%20electrical%20half%20done%20since%2015%20March&resources=Budget:Money:200000&why.resources=The%20$200,000%20budget%20the%20user%20gave,%20as%20one%20Money%20resource%20the%20tasks%20draw%20their%20costs%20from&statusDate=2027-03-26&why.statusDate=The%20date%20the%20user%20asked%20about,%20the%20progress%20being%20as%20of%20then&note=Office%20refurbishment%20S-curve,%2026%20March%202027
```
Open the link to see the result.

QUICK STARTS (qs)
Five examples. Office fit-out (fitout) and House build (house) draw from a schedule: the office
fit-out with a cost on every task, a bell spread and progress to 23 April 2027; the house build the
Gantt Chart Maker opens with, its progress to 10 May 2027, as weighted task percent. Building cost
by month (building), Weighted workstreams (software) and Weekly % report (report) are figures typed
in by period: monthly cost of a building contract seven months in, four weighted workstreams week by
week, and a weekly overall percent as running totals.
A Quick Start sets the curve's fields and its project or its periods. Send qs alone only when the
user asks to see that example. For the user's own figures: from a schedule, send name, start, tasks
(with each task's cost in its Resources, its % complete and its Actual start and finish), resources
and statusDate (no qs needed); from figures per period, send mode=simple, vtype, period,
firstPeriod, entry and periods (and items for weighted work items). Start from a Quick Start and
change it only when the user asks for a variation of that example.
qs takes one of: fitout, house, building, software, report. fitout and house draw from a schedule
(mode=detailed); building, software and report from periods typed in (mode=simple).
What each Quick Start sets is listed under QUICK START FIGURES at the end.

FIELDS (key: label on the page)
Most important: tasks, resources, mode, vtype, statusDate, periods, viewSel.

[Other]
viewSel: View  (most important)
  One of: table (Table), scurve (S-curve). Default scurve.
  Which view the tool opens on: scurve (the S-curve, the answer) or table (the project's task table,
  where the schedule and progress are typed). Leave it out: the tool opens on the S-curve.
scaleSel: Time scale
  One of: day (Daily), week (Weekly), month (Monthly). Default week.
  The periods of the curve From Schedule: day, week or month. Use week unless the project is under a
  month long (day) or runs for more than a year (month).
mode: mode (Schedule or Periods)  (most important)
  One of: detailed (Schedule), simple (Periods). Default detailed.
  Where the curve comes from: detailed (From Schedule, the project's tasks with their costs, %
  complete and actual dates; the default) or simple (From Periods: figures typed in period by period
  in periods=). Send simple only for a request that gives figures per period and no tasks.
vtype: vtype (Value, Task % × weight or Overall %)  (most important)
  One of: nominal (Value), weighted (Task % × weight), overall (Overall %). Default nominal.
  What is measured: nominal (Value: an amount such as cost, hours or tonnes; From Schedule, each
  task's cost from its resources, and its % complete of that as the work done), weighted (Task % ×
  weight: each work item's percent complete weighted by its share; From Schedule, each task's %
  complete weighted by its cost, or its days when nothing has a cost) or overall (Overall %: the
  whole project's percent complete as reported, in periods or readings).
unit: unit
  One of: $, €, £, ¥, Rp, ₹, RM, hours, man-hours, days, m³, tonnes, units, other (Other…). Default
  $.
  The unit of a Value: $, €, £, ¥, Rp, ₹, RM, hours, man-hours, days, m³, tonnes, units, or other
  with unitOther. Only for vtype=nominal.
unitOther: Your unit
  Text. Default blank.
  The unit's name when unit=other, up to 16 characters (km, panels). Leave it out otherwise.
spread: spread (Even, Front-loaded, Back-loaded or Bell (S))
  One of: even (Even), front (Front-loaded), back (Back-loaded), bell (Bell (S)). Default bell.
  How a task's planned value is spread over its days, From Schedule: bell (slow, fast, slow: the
  classic S, which the tool opens with), even (the same each day), front (more at the start) or back
  (more at the end). Leave it out (bell) unless the user says how the work or spending ramps; send
  even for work at a steady rate.
statusDate: Status date  (most important)
  Date as YYYY-MM-DD. 1900-01-01 to 2199-12-31. Default a day the page sets from today (see below).
  YYYY-MM-DD, From Schedule: the date progress is reported to. The actual line stops there, and the
  gap is measured there. Always send it From Schedule: the date the user's % complete and actual
  dates are as of, today's date when they say now. Without it the example's status date (23 April
  2027) stays.
  Tip on the page: The data date: progress is counted up to the end of this day. Leave it blank to
  use the latest Actual finish, or today while work is running.
period: period (Daily, Weekly, Monthly or Numbered)
  One of: day (Daily), week (Weekly), month (Monthly), number (Numbered). Default week.
  From Periods, what each period is: day, week, month or number (Period 1, 2, ... with no dates).
firstPeriod: First period starts
  Date as YYYY-MM-DD. 1900-01-01 to 2199-12-31. Default a day the page sets from today (see below).
  YYYY-MM-DD, From Periods: the day the first period starts (a month's first day for months). Leave
  it out with period=number.
  Tip on the page: The date the first row covers, so the periods are dated. Months run by the
  calendar from that month.
entry: entry (Per period or Cumulative)
  One of: period (Per period), cumulative (Cumulative). Default period.
  From Periods, how the figures are typed: period (each period's own amount, the default) or
  cumulative (running totals, as a progress report gives them).
showBars: Per period bars
  Checkbox: true or false. Default true.
  false hides each period's bars under the curves. Leave it out (true).

COMPACT LISTS
- `name=<project name>`
- `start=<YYYY-MM-DD>`
- `tasks=<WBS>:<Task name>:<Duration>:<Predecessors>:<Start>:<Finish>:<Resources>:<% complete>:<Deadline>:<Actual start>:<Actual finish>;<WBS>:<Task name>:...`
- `resources=<Name>:<Type>:<Capacity>:<Available from>:<Available to>:<Unit price>;<Name>:...`
- `dur.<WBS>=<days>`
- `periods=<planned>:<actual>;<planned>:<actual>;...`
- `items=<Work item>:<weight>;<Work item>:<weight>;...`
- `readings=<YYYY-MM-DD>:<overall %>;<YYYY-MM-DD>:<overall %>;...`

name: the project's name, as it heads the table, the S-curve and the Excel file (and, From Periods, the periods' name). At most 80 characters.
`name=Office fit-out`

start: the project start, the day a task with no Start and no predecessor begins. Write it as YYYY-MM-DD. Leave it out to use the earliest Start in the table, or today when no task has one.
`start=2027-03-01`

tasks: the task table, one row per `;`, its fields separated by `:` in this order. Trailing empty fields may be left off. Every row is needed in outline order: a phase, then the rows under it. A row's fields:
  - WBS: its code in the outline (1, 1.1, 1.2, 2, 2.1, ...). A row with rows under it is a phase (a summary): leave its Duration, Predecessors, Start, Finish, Resources and Deadline empty, as its dates roll up from the rows under it. Codes go one level at a time (1 then 1.1, never 1 then 1.1.1) and are unique.
  - Task name: up to 120 characters, with no `:` or `;`.
  - Duration: in calendar days (weekends count), a whole number. 0 makes a milestone or deliverable, a point in time drawn as a diamond. 2w is 14 days. Leave it empty only when the task's Start and Finish set it, or its Finish alone (see Finish).
  - Predecessors: what the task waits for, by WBS code, separated by `,`. A code alone is finish-to-start (the task starts when that one finishes). Add SS (start-to-start), FF (finish-to-finish) or SF (start-to-finish), and a lag in days after `+` or a lead after `-`: `2.1SS+3`, `3.2FF-1`, `1.4+2`. Write `+` as `%2B` when you encode the link. A predecessor may be a phase (the task waits for the whole phase), but a phase and a row inside it cannot be linked.
  - Start: YYYY-MM-DD, empty for most tasks. With predecessors, a Start is the earliest the task may begin; without, it fixes the start. On a milestone it fixes its date.
  - Finish: YYYY-MM-DD, empty for most tasks: the day the task finishes, never a target. With a Start and no Duration, it sets the duration. Alone, with no Duration and no Start, the task stretches from its predecessors to that date. Leave it empty when you give a Duration: in a link a Finish beside a Duration is read as the Deadline, as links written before Deadline meant. For a target date use Deadline.
  - Resources: what the task uses each day, separated by `,`: a name from resources and, in square brackets, the amount: `Crew[2]` is 2 people a day, `Crane` is 1, `Budget[4500]` is a cost of 4,500 for the task. A name that resources does not list is added as a person (Man) with no limit.
  - % complete: how much of the task is done, a number from 0 to 100 (`45` or `45%`, written `45%25` when encoded). Empty is not started, 0. Only on tasks and milestones, never on a phase: a phase's % complete, and the project's, is worked out from the tasks under it, each weighted by its cost (or by its days when nothing has a cost). Leave it out unless the user says how far the work has got.
  - Deadline: YYYY-MM-DD, empty for most tasks: the date the task should be done by, a target that never moves the task. The task is still scheduled from its Duration and predecessors; if it finishes after the Deadline it is flagged late by the days it runs over, and its float goes negative back along its chain. Use it for "must be done by", "due", "target" or "handover on". Leave the fields between empty to reach it: `3.6:Handover:0:3.5:::::2027-04-02`.
  - Actual start: YYYY-MM-DD, empty for a task not started: the day the work really began, whatever the plan says. It never moves the schedule; it shows on the table and, with Actuals, on the bars, and the S-Curve Generator starts the task's actual line there. Leave it out unless the user says when work began.
  - Actual finish: YYYY-MM-DD, empty until the task is done: the day it really finished. A task with an Actual finish counts as 100% complete in the S-curve whatever its % complete says, so give both. Leave it out unless the user says it is done.
At most 400 rows, and about 16,000 characters in all. A field that cannot be read is reported and marked in the table, and the rest is used.
`tasks=1:Design;1.1:Survey:3;1.2:Drawings:5:1.1:::Architect;2:Build;2.1:Strip-out:4:1.2:::Crew[3],Budget[6000];2.2:Partitions:6:2.1SS+2:::Crew[2];2.3:Handover:0:2.2:::::2027-05-07`
`tasks=1:A:4::2027-01-04;2:B:3::2027-01-04;3:C:5:1;4:D:6:1,2;5:E:3:3;6:F:3:3,4;7:G:2:5,6`
`tasks=1:Footing:3::::Crew[2]:100;2:Blockwork:5:1:::Crew[2],Blocks[1200]:40;3:Capping:2:2:::Crew;4:Wall done:0:3`
`tasks=1:Strip-out:4::::Crew:100::2027-03-01:2027-03-05;2:Partitions:6:1:::Crew:30::2027-03-06`

resources: the people, machines and money the tasks use, one per `;`, its fields separated by `:`: a name (no `:`, `;`, `,` or brackets), the type, the capacity, optionally the dates it is available from and to (YYYY-MM-DD), and the unit price. Type is Man (people), Machine (equipment) or Money (a budget). Capacity is how many can work at once on any day for Man and Machine (per day whatever the scale, so 2 crew means 2 a day, not 2 a week), and the whole budget for Money, as a plain number; leave it empty for no limit. Use on any day over capacity, spending over the budget and use outside the available dates are flagged. Unit price, for Man and Machine only, is the price of one unit in the unit the tasks count: with `Crew[2]` meaning 2 people a day it is the price of a person for a day, so a task's cost is its amount a day times its days times this. If the user gives an hourly rate, multiply it by their working hours a day (8 unless they say), or have the task amounts count hours and keep the hourly rate. Leave it empty for no cost; a Money resource takes none, as its amounts are costs already. The costs weigh each task in its phase's % complete and become the planned values when the file is opened in the S-Curve Generator. At most 60 resources.
`resources=Crew:Man:4;Crane:Machine:1:2027-04-19:2027-05-28;Budget:Money:200000`
`resources=Crew:Man:3:::350;Blocks:Money:2000`

dur.<WBS>: one task's duration in calendar days, found by its WBS code in the tasks as they stand after the Quick Start and any tasks in the same link: `dur.1.2=42` makes the Quick Start's row 1.2 take 42 days and leaves everything else as it was. Use it for a what-if on a Quick Start ("what if the permit takes six weeks?"); for the user's own project, write the durations in tasks. 0 makes the row a milestone. A code with no row, or a phase's code, is reported and skipped. A figure above 3650 days is pulled down to it and reported. Send one key per task, with a why.<key> beside each.
`dur.1.2=42`

periods: From Periods (mode=simple), the figures typed in, one period per `;`, in order from the first period (firstPeriod). Each is the planned figure, `:`, and the actual figure: `120000:95000`. Leave the actual off for a period not reported yet (`160000`), never 0, which means nothing was done. With Measure Value (vtype=nominal) the figures are amounts in the unit; with Overall % (overall) they are the project's percent complete. entry=cumulative reads them as running totals, period (the default) as each period's own. With Task % × weight (weighted), each side holds one figure per work item, in the order of items, separated by `,`: `40,10,0:30,5,0` (a blank between commas for an item with nothing that period). Write numbers without thousands separators. Replaces the periods whole. At most 1000 periods.
`periods=60000:45000;110000:95000;180000:150000;250000`
`periods=2:1;5:4;9:8;14`
`periods=40,0:30,0;40,10:40,5;20,15`

items: With Task % × weight, the work items, one per `;`: a name, `:`, and its weight (its share of the whole, in any units: 15, 35, 30, 20). Each period's figures in periods are its percent of that item planned and done in that period (or to date, with entry=cumulative). Replaces the items whole. At most 30.
`items=Design:15;Backend:35;Frontend:30;Testing:20`

readings: From Schedule with Measure Overall % (mode=detailed, vtype=overall), the project's overall percent complete as reported on dates: a date (YYYY-MM-DD), `:`, and the percent. The planned line comes from the schedule, each task weighted by its days; the actual line joins these readings. Replaces the readings whole.
`readings=2027-03-19:8;2027-04-02:21;2027-04-16:35`

tasks replaces the Quick Start's rows and their links whole; resources replaces its resources list. Send tasks alone and the resources it names keep their type and capacity from the Quick Start; send resources alone and the Quick Start's tasks stay, now using the new list. Without qs, tasks starts a project of its own, with nothing from the page's default example. When the same link sends json as well, json sets the project first and these keys then replace parts of it. periods, items and readings are the curve's own tables and leave the project alone; the project's tables leave them alone.

JSON
json={"v":2,"name":"...","start":"YYYY-MM-DD","rows":[...],"links":[...],"res":[...],"nextId":n} is the whole project in the shape the tool saves it. Prefer name, start, tasks and resources; use json only for a project they cannot write. Write it compactly: no spaces or line breaks.

v: send 2. Without it the project is read as one saved before Deadline: a finish beside a dur (or on a milestone) is taken as the deadline.

rows: a list in outline order of {"id","lvl","name","start","finish","deadline","dur","ms","asg","pct","aStart","aFinish"}. id is a whole number unique across rows and resources. lvl is the outline level, 0 for the top. start, finish and deadline are "YYYY-MM-DD" or "": finish is the day the task ends (leave it "" beside a dur unless the task is planned back from it), deadline the target it is flagged late against. dur is a number of days or null. ms is true for a milestone. asg is a list of {"r","q"}: a resource id and its amount (null for 1 a day, or no cost). pct is the % complete, 0 to 100; leave it out when the task has not started, and on a phase. aStart and aFinish are the Actual start and Actual finish, "YYYY-MM-DD"; leave them out when not known.
links: a list of {"from","to","type","lag"}: two row ids, the type FS, SS, FF or SF, and the lag in whole days (negative for a lead). A link to a missing row, a repeated pair or one that closes a circle is left out and reported.
res: a list of {"id","name","type","cap","from","to","price"}, where type is man, machine or money, cap is a number or null, and price is the unit price of a man or machine resource (leave it out for none).
nextId: a whole number above every id. Leave it out.
lay: leave it out.

The curve's own tables (periods, items, readings) are not part of json: send them in their list keys.

QUICK START FIGURES (what each qs sets, as a link would carry them)
A heading line holds what all the Quick Starts under it share; each Quick Start's own line holds the
rest.

fitout: Office fit-out. statusDate=2027-04-23 spread=bell Project: Office fit-out, level 3, starting  and finishing 2027-06-20: 12 rows, 0 links, 1 resources. tasks=1:Design;1.1:Survey and brief:::2027-03-01:2027-03-12:Budget[18000]:100::2027-03-01:2027-03-12;1.2:Layout and approvals:::2027-03-15:2027-03-26:Budget[24000]:100::2027-03-15:2027-03-31;2:Build;2.1:Strip-out:::2027-03-29:2027-04-09:Budget[30000]:100::2027-04-01:2027-04-14;2.2:Partitions and ceilings:::2027-04-12:2027-05-07:Budget[120000]:30::2027-04-15;2.3:Electrical and data:::2027-04-19:2027-05-14:Budget[85000]:10::2027-04-22;2.4:Mechanical (HVAC):::2027-04-26:2027-05-21:Budget[95000];3:Finish;3.1:Flooring and painting:::2027-05-17:2027-06-04:Budget[60000];3.2:Furniture and fit:::2027-06-07:2027-06-18:Budget[75000];3.3:Handover:0::2027-06-21:2027-06-21 resources=Budget:Money.
house: House build. vtype=weighted statusDate=2027-05-10 Project: Two-storey house build, starting 2027-03-01 and finishing 2027-06-11: 23 rows, 20 links, 4 resources. tasks=1:Design and approvals;1.1:Architect drawings:14::2027-03-01::Budget[12000]:100::2027-03-01:2027-03-16;1.2:Building permit:21:1.1::::100::2027-03-17:2027-04-09;1.3:Permit approved:0:1.2::::100::2027-04-09:2027-04-09;2:Groundworks;2.1:Site clearing:3:1.3:::Crew[3], Budget[4000]:100::2027-04-12:2027-04-14;2.2:Foundations:8:2.1:::Crew[4], Budget[22000]:100::2027-04-15:2027-04-26;2.3:Slab pour:2:2.2:::Crew[4], Budget[15000]:100::2027-04-27:2027-04-28;3:Structure;3.1:Wall framing:12:2.3FS+7:::Crew[4], Crane, Budget[30000]:40::2027-05-05;3.2:Roof trusses and cover:8:3.1:::Crew[3], Crane, Budget[26000];3.3:Windows and doors:5:3.2:::Crew[2], Budget[11000]::2027-05-17;3.4:Lock-up:0:3.3;4:Services;4.1:Plumbing rough-in:6:3.2:::Crew[1], Budget[9000];4.2:Electrical rough-in:6:4.1SS+2:::Electrician, Budget[8000];5:Finishes;5.1:Insulation and plasterboard:10:3.4, 4.1, 4.2:::Crew[3], Budget[14000];5.2:Kitchen and bathrooms:9:5.1:::Crew[2], Budget[28000];5.3:Painting:6:5.1:::Crew[2], Budget[6000];5.4:Flooring:4:5.3FF+2:::Crew[2], Budget[9000];5.5:Final inspection:1:5.2, 5.4;5.6:Handover:0:5.5:::::2027-06-25 resources=Crew:Man:6;Electrician:Man:1;Crane:Machine:1:2027-04-19:2027-05-28;Budget:Money:200000.
building: Building cost by month. mode=simple period=month firstPeriod=2027-01-01 Periods: Warehouse build: 12 periods. periods=60000:45000;110000:95000;180000:150000;250000:230000;300000:270000;320000:300000;310000:290000;280000;220000;160000;100000;60000.
software: Weighted workstreams. mode=simple vtype=weighted firstPeriod=2027-02-01 Periods: Mobile app release: 4 work items, 10 periods. items=Design:15;Backend:35;Frontend:30;Testing:20 periods=40,,,:30,0,0,0;40,10,,:40,5,0,0;20,15,,:30,10,0,0;,15,10,:0,15,5,0;,15,15,:0,15,10,0;,15,15,:0,20,15,0;,15,20,10:,,,;,15,20,20:,,,;,,20,30:,,,;,,,40:,,,.
report: Weekly % report. mode=simple vtype=overall firstPeriod=2027-03-01 entry=cumulative Periods: Substation upgrade: 16 periods. periods=2:1;5:4;9:8;14:12;20:17;27:23;35:30;44:37;53:45;62;70;78;85;91;96;100.

Generated by _ref/agent-doc.mjs from the page and its agent-notes.md.
