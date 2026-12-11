# S-Curve Generator: notes for the AI section

Hand-written. `node _ref/agent-doc.mjs` merges these notes with the fields it reads from the
page and writes the skill reference (`ai/skill/references/`), the AI section in `index.html` and the line in
`llms.txt`. Edit here, never the generated text, then run the generator. Text above the first
heading (this) is not published. Same headings as `rentvsownhouse/agent-notes.md`.

The page is the shared project workspace (`project-kit/workspace.js`) with an S-curve view: the
project comes in the same list keys as the Gantt Chart Maker's (tasks, resources, status, days, json, dur.), read
by the same adapter, into the project inside this page's saved state (`agentBox` in
`s-curve-generator/script.js`). The curve's settings are form fields. The project's Plan and Actuals are
the curve's only input.

## Decides

How the project is going against its plan, to a status date, as earned value: the planned value (PV, the budget of the work scheduled to date), the earned value (EV, the budget of the work done, from each task's % complete), the actual cost (AC, from what each task really used) and, from the status date on, the forecast of the work left on the rescheduled dates, rising to the estimate at completion (EAC = AC + ETC, where ETC is the work left, BAC - EV, divided by the cost performance index CPI, by CPI x SPI or by 1, as forecast says). From a schedule (the project in the same Plan and Actuals as the Gantt Chart Maker), each task's cost is its budget (BAC), spread evenly over its working days; without costs, or measured as percent complete, each task is weighted by its cost or its duration. It draws the cumulative curves by day, week or month with the status date marked, lists the periods in a table with the curves' values, and downloads the chart and a CSV.

## Most important

- tasks
- resources
- status
- vtype
- start
- days

## Fields

- viewSel: Which view the tool opens on: scurve (the S-curve, the answer) or table (the project's Plan and Actuals tables, where the schedule and progress are typed). Leave it out: the tool opens on the S-curve.
- scaleSel: The periods of the curve: day, week or month. Use week unless the project is under a month long (day) or runs for more than a year (month).
- chartStyle: The look of the S-curve: brotools (the site's own, following the page's day or night, which the tool opens with) or a firm style: engineering (purple and turquoise, square bars, Arial), consulting (electric blue and navy, square bars, Inter), accounting (teal-blue and charcoal, Open Sans) or utilities (an orange hero and deep purple, rounded bars, Poppins). Leave it out unless the user asks for a look.
- vtype: What is measured: nominal (Cost: money, each task's budget from its resources, with the actual cost beside the planned and earned value) or weighted (% complete: the project's percent complete, planned against done, each task weighted as weight says). Send weighted when the user asks for progress in percent, or the tasks have no costs. Or both (Both: the Cost curve with a second axis on the right reading each amount as a percent of the budget, BAC, and every table cell giving the amount over its percent): send both when the user wants to see what a percent is worth in money, or the other way round. With no costs, both draws % complete.
- scActual: false draws the plan alone: the EV and AC curves left off the S-curve. Leave it out (true) unless the user wants only the planned curve.
- scFc: false leaves the forecast curve off. Leave it out unless the user asks.
- scStatus: false leaves the status date's line and tag off the chart. Leave it out unless the user asks.
- scBac: false leaves the dotted BAC line off a cost S-curve. Leave it out unless the user asks.
- scKpi: false hides the metric cards over the chart. Leave it out unless the user wants the chart alone.
- scTable: false hides the Period by period table under the chart. Leave it out unless the user wants the chart alone.

## Hide

- sideSel
- unit
- unitOther

## Quick Starts

Five worked projects, each dated from the day it is opened so it is always under way, with its status date today and actuals up to it: a two-storey house build on business days with Western Australia's public holidays (a late start, an overrunning task and a missed deadline), an office fit-out on business days with New South Wales public holidays (its cost tracked as earned value), a mobile app release (two tasks finished early, one overrunning, design and build overlapping with start-to-start links), a conference on calendar days weighted by duration (two organisers needed in three places at once, the venue over budget), and the seven activities A to G of a textbook critical path exercise, starting next Monday with no progress.

The tool opens on the office fit-out. A Quick Start is a whole project. Send qs alone only when the user asks to see that example. For the user's own project, send name, start, tasks and resources (no qs needed): tasks and resources replace the Quick Start's tables whole, never add to them. Start from a Quick Start and change it only when the user asks for a variation of that example: tasks alone keeps its name, start and calendar, resources alone keeps its tasks, and dur.<WBS> changes one task's duration.

## Example

Request: we have an office refurbishment starting Monday 1 March 2027, working weekdays, budget $200,000. Demolition (10 working days, $20,000) finished on 12 March but cost $23,500. Electrical (15 days, $50,000, after demolition) started on 15 March and is half done. Joinery (20 days, $90,000, after electrical) and painting (10 days, $40,000, after joinery) have not started. Where are we as of 26 March 2027?

Link:
- name=Office refurbishment
- start=2027-03-01
- days=business
- why.days=The user works weekdays, so durations count working days
- status=2027-03-26
- why.status=The date the user asked about, the progress being as of then
- tasks=1:Strip-out;1.1:Demolition:10::Budget[20000]::2027-03-01:2027-03-12:100:Budget[23500];2:Fit-out;2.1:Electrical:15:1.1:Budget[50000]::2027-03-15::50;2.2:Joinery:20:2.1:Budget[90000];2.3:Painting:10:2.2:Budget[40000];2.4:Handover:0:2.3
- why.tasks=The four trades in the order given, in two phases, each with its budget, demolition finished at its real cost and electrical half done since 15 March
- resources=Budget:Money:200000
- why.resources=The $200,000 budget the user gave, as one Money resource the tasks draw their costs from
- note=Office refurbishment, as of 26 March 2027

Assumptions:
1. Planned value: each task's budget spread evenly over its working days, Saturday and Sunday off with no public holidays, so the plan totals $200,000.
2. Earned value: demolition at 100% and electrical at 50% of its budget, as you said; the rest at 0.
3. Actual cost: demolition at the $23,500 it really cost; electrical, with no figure given, in step with its % complete, half of its $50,000. Give its real spend in its Actual resources when you know it.
4. Status date: 26 March 2027, where the actual lines stop and the forecast of the work left begins.

## Compact lists

- `name=<project name>`
- `start=<YYYY-MM-DD>`
- `status=<YYYY-MM-DD>`
- `days=<calendar or business>`
- `weekend=<fri, sat and/or sun>`
- `holidays=<a Quick Start list, or YYYY-MM-DD:Holiday;YYYY-MM-DD:Holiday;...>`
- `lieu=<yes or no>`
- `weight=<cost or duration>`
- `forecast=<budget, cpi or cpi-spi>`
- `currency=<$, A$, S$, €, £, ¥, Rp, ₹, RM, a code such as AUD, your own text, or none>`
- `tasks=<WBS>:<Task name>:<Duration>:<Predecessors>:<Resources>:<Deadline>:<Actual start>:<Actual finish>:<% complete>:<Actual resources>;<WBS>:<Task name>:...`
- `resources=<Name>:<Type>:<Capacity>:<Available from>:<Available to>:<Unit price>;<Name>:...`
- `dur.<WBS>=<days>`

name: the project's name, as it heads the tables, the charts and the Excel file. At most 80 characters.
`name=Office fit-out`

start: the project start, the day every task with no predecessor begins (its first working day, with business days). Write it as YYYY-MM-DD. Leave it out for today. A task has no start date of its own: its dates come from the project start, its Duration and its Predecessors.
`start=2027-03-01`

status: the status date, the day the actuals are true to the end of (also called the data date). Tasks not started are scheduled after it, the charts mark it, and earned value is measured to it. Write it as YYYY-MM-DD. Send it whenever the tasks carry actuals: the date the user's progress is as of, or today's date when they say now. Leave it out for today.
`status=2027-03-26`

days: what a Duration, a lag and float count. calendar (every day, which the tool opens with) or business (working days: no weekend days and no holidays). Send business when the user talks of working days, business days, weekdays or public holidays.
`days=business`

weekend: with business days, the days off each week: any of fri, sat and sun, separated by `,`. Leave it out for sat,sun. Send fri,sat for a Friday and Saturday weekend (as in much of the Middle East), sun for a six-day week. It makes days=business.
`weekend=fri,sat`

holidays: with business days, the public holidays and other days off. Either the key of a Quick Start list, each a region's 2027 public holidays with the extra days it already gives for one on a weekend: wa-2027 (Western Australia), nsw-2027 (New South Wales), vic-2027 (Victoria), qld-2027 (Queensland), id-2027 (Indonesia, with its joint leave days, cuti bersama) or sg-2027 (Singapore); or the days themselves, one per `;`, each a date and a name. none clears the list. It makes days=business.
`holidays=nsw-2027`
`holidays=2027-04-02:Good Friday;2027-04-05:Easter Monday;2027-12-27:Christmas (in lieu)`

lieu: yes gives the next working day off for a holiday that falls on a weekend day (a day in lieu). Leave it out (no) with a Quick Start list, which already holds the days in lieu its region gives; send yes when the user gives the holidays themselves and their region moves weekend holidays to a weekday.
`lieu=yes`

weight: what each task weighs in its phase's and the project's % complete: cost (its share of the total cost, which the tool opens with) or duration (its share of the days). With nothing costed, duration is used. Send duration when the user weighs progress by time, or the tasks have no costs.
`weight=duration`

forecast: how the cost of the work left (the estimate to complete, ETC) is forecast from the progress to date, for the whole project: cpi (the work left runs at the cost efficiency so far, ETC = (BAC - EV) / CPI: PMBOK's usual forecast, which the tool opens with), budget (the work left costs what was planned, ETC = BAC - EV: the variance so far was a one-off) or cpi-spi (being behind schedule costs too, ETC = (BAC - EV) / (CPI x SPI)). Send budget when the user says the overrun will not happen again, cpi-spi when they say the delay will cost more. The Table's Metrics side shows it with SV, SPI, CV, CPI, EAC, VAC and TCPI.
`forecast=budget`

currency: the symbol shown with every cost, the project's own: $, A$, S$, €, £, ¥, Rp, ₹, RM, a currency code that names one of them (USD, AUD, SGD, EUR, GBP, JPY, IDR, INR, MYR), any text of up to 16 characters of the user's own (CHF, NZ$), or none for plain numbers. It only labels the amounts, which are never converted. Leave it out and the tool keeps its default ($ in a project of your own; a Quick Start brings its own, A$ for the Australian ones).
`currency=Rp`

tasks: the task table, one row per `;`, its fields separated by `:` in this order. Trailing empty fields may be left off. Every row is needed in outline order: a phase, then the rows under it. The first six fields are the Plan; the last four are the Actuals, what really happened by the status date. A row's fields:
  - WBS: its code in the outline (1, 1.1, 1.2, 2, 2.1, ...). A row with rows under it is a phase (a summary): give it only its WBS and Task name, as its dates, cost and progress roll up from the rows under it. Codes go one level at a time (1 then 1.1, never 1 then 1.1.1) and are unique.
  - Task name: up to 120 characters, with no `:` or `;`.
  - Duration: how long the task takes, a whole number of days: calendar days, or working days with days=business (so a week is 7 or 5). 0 makes a milestone or deliverable, a point in time drawn as a diamond. Every task needs one.
  - Predecessors: what the task waits for, by WBS code, separated by `,`. A code alone is finish-to-start (the task starts when that one finishes). Add SS (start-to-start), FF (finish-to-finish) or SF (start-to-finish), and a lag in days after `+` or a lead after `-`: `2.1SS+3`, `3.2FF-1`, `1.4+2`. Write `+` as `%2B` when you encode the link. A predecessor may be a phase (the task waits for the whole phase), but a phase and a row inside it cannot be linked. A task with no predecessor starts at the project start.
  - Resources: what the task is planned to use, separated by `,`: a name from resources and, in square brackets, the amount: `Crew[2]` is 2 people a day, `Crane` is 1, `Budget[4500]` is a cost of 4,500 for the task. A name that resources does not list is added as a person (Man) with no limit.
  - Deadline: YYYY-MM-DD, empty for most tasks: the date the task should be done by, a target that never moves the task. If the plan finishes it after the Deadline it is flagged late by the days it runs over, and its float goes negative back along its chain; if the actuals push it past, it is flagged too. Use it for "must be done by", "due", "target" or "handover on".
  - Actual start: YYYY-MM-DD, empty for a task not started: the day the work really began. The tasks after it move to follow it.
  - Actual finish: YYYY-MM-DD, empty until the task is done: the day it really finished. A task with an Actual finish is 100% complete.
  - % complete: how much of the task is done at the end of the status date, a number from 0 to 100 (`45` or `45%`, written `45%25` when encoded). Give it with an Actual start for a task under way: the rest of the task is scheduled after the status date. Empty is not started. Never on a phase: a phase's % complete, and the project's, is worked out from its tasks, weighted as weight says.
  - Actual resources: what the task really used, in the same form as Resources, only resources the plan lists: a Money amount spent so far, Man and Machine an amount a day. Leave it out when it went as planned: a resource not named here is taken as planned. Send it only when the user says what was really spent or used.
Leave the fields between empty to reach a later one: `3.6:Handover:0:3.5::2027-04-02` (a Deadline), `1.1:Survey:3::Surveyor::2027-03-01:2027-03-04` (an Actual start and finish). At most 400 rows, and about 16,000 characters in all. A field that cannot be read is reported and marked in the table, and the rest is used.
`tasks=1:Design;1.1:Survey:3::Surveyor;1.2:Drawings:5:1.1:Architect;2:Build;2.1:Strip-out:4:1.2:Crew[3],Budget[6000];2.2:Partitions:6:2.1SS+2:Crew[2];2.3:Handover:0:2.2::2027-05-07`
`tasks=1:A:3;2:B:5;3:C:2;4:D:4:1;5:E:6:1,2;6:F:3:3,4;7:G:2:5,6`
`tasks=1:Footing:3::Crew[2]::2027-03-01:2027-03-03:100;2:Blockwork:5:1:Crew[2],Blocks[1200]::2027-03-04::40;3:Capping:2:2:Crew;4:Wall done:0:3`
`tasks=1:Demolition:10::Budget[20000]::2027-03-01:2027-03-12:100:Budget[23500];2:Electrical:15:1:Budget[50000]::2027-03-15::50`

resources: the people, machines and money the tasks use, one per `;`, its fields separated by `:`: a name (no `:`, `;`, `,` or brackets), the type, the capacity, optionally the dates it is available from and to (YYYY-MM-DD), and the unit price. Type is Man (people), Machine (equipment) or Money (a budget). Capacity is how many can work at once on any day for Man and Machine (per day whatever the scale, so 2 crew means 2 a day, not 2 a week), and the whole budget for Money, as a plain number; leave it empty for no limit. Use on any day over capacity, spending over the budget and use outside the available dates are flagged. Unit price, for Man and Machine only, is the price of one unit for a day: a task's planned cost is its amount a day times its days times this. If the user gives an hourly rate, multiply it by their working hours a day (8 unless they say). Leave it empty for no cost; a Money resource takes none, as its amounts are costs already. The costs are each task's budget (BAC) for earned value and weigh it in % complete. At most 60 resources.
`resources=Crew:Man:4;Crane:Machine:1:2027-04-19:2027-05-28;Budget:Money:200000`
`resources=Crew:Man:3:::350;Blocks:Money:2000`

dur.<WBS>: one task's duration in days (working days with business days), found by its WBS code in the tasks as they stand after the Quick Start and any tasks in the same link: `dur.1.2=42` makes row 1.2 take 42 days and leaves everything else as it was. Use it for a what-if on a Quick Start ("what if the permit takes six more days?"); for the user's own project, write the durations in tasks. 0 makes the row a milestone. A code with no row, or a phase's code, is reported and skipped. A figure above 3650 days is pulled down to it and reported. Send one key per task, with a why.<key> beside each.
`dur.1.2=42`

tasks replaces the Quick Start's rows and their links whole; resources replaces its resources list. Send tasks alone and the resources it names keep their type and capacity from the Quick Start; send resources alone and the Quick Start's tasks stay, now using the new list. Without qs, tasks starts a project of its own, with nothing from the page's default example. When the same link sends json as well, json sets the project first and these keys then replace parts of it.

## Json

json={"v":3,"name":"...","start":"YYYY-MM-DD","status":"YYYY-MM-DD","cal":{...},"weightBy":"cost","etcBy":"cpi","cur":"$","rows":[...],"links":[...],"res":[...]} is the whole project in the shape the tool saves it. Prefer the list keys above; use json only for a project they cannot write. Write it compactly: no spaces or line breaks.

v: send 3.
start and status: "YYYY-MM-DD", or "" for today.
cal: {"mode","weekend","hol","lieu"}: mode is "calendar" or "business"; weekend a list of day numbers from 5 (Friday), 6 (Saturday) and 0 (Sunday); hol a list of {"date","name"}; lieu true or false.
weightBy: "cost" or "duration".
cur: the currency symbol, "" for none. Leave it out for none.
rows: a list in outline order of {"id","lvl","name","dur","ms","deadline","asg","aStart","aFinish","pct","aAsg"}. id is a whole number unique across rows and resources. lvl is the outline level, 0 for the top. dur is a number of days (null on a phase). ms is true for a milestone. deadline, aStart and aFinish are "YYYY-MM-DD" or left out. asg and aAsg are lists of {"r","q"}: a resource id and its amount (null for 1 a day, or no cost), planned and actual. pct is the % complete, 0 to 100; leave it out when the task has not started, and on a phase.
links: a list of {"from","to","type","lag"}: two row ids, the type FS, SS, FF or SF, and the lag in whole days (negative for a lead). A link to a missing row, a repeated pair or one that closes a circle is left out and reported.
res: a list of {"id","name","type","cap","from","to","price"}, where type is man, machine or money, cap is a number or null, and price is the unit price of a man or machine resource (leave it out for none).
nextId: a whole number above every id. Leave it out.
lay: where the user moved the diagrams' nodes, as the tool saves it. Leave it out: the diagrams then draw themselves.
