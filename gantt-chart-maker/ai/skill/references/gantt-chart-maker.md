Gantt Chart Maker: use this tool with an AI assistant
https://tool.adjiebrotots.com/gantt-chart-maker/

This is the full reference for one page of the skill brotools-gantt-chart-maker: read SKILL.md first.

For people: Install this tool's skill in your AI assistant (Claude, ChatGPT, Grok and others) and
ask your question. It replies with a link that opens this tool on your scenario and lists what it
assumed, and the tool works out the answer. The rest of this file is written for the assistant.

WHAT THIS TOOL DECIDES
When each task happens and when the project finishes, in calendar days or in business days with a
weekend and public holidays: the earliest start and finish of every task from its duration and
dependencies (the critical path method, CPM), drawn as bars on a calendar so what runs at the same
time is plain, the critical path, how much each task can slip (total float), which deadlines are
missed and by how much, and which resources are over their limit on which days. With actuals to a
status date (the Actual start, Actual finish, % complete and Actual resources of each task), it
reschedules the work left: each task's new scheduled start and finish beside its actual dates, the
forecast finish against the plan, the tasks that started late, overran or are behind, and earned
value on the Table's Metrics side: planned value, earned value and actual cost, the schedule and
cost variances and performance indices (SV, SPI, CV, CPI), the estimate to complete and at
completion (ETC, EAC) by the forecast method chosen, the variance at completion (VAC) and the
to-complete performance index (TCPI). The Gantt chart marks the status date, and with Actuals shows
each bar where it really ran or now will, striped where it runs later than planned and with its
links following. The user can download it all as an Excel workbook, its Plan and Actuals sheets
worked out by live formulas. The same project opens as an arrow or node diagram in the Project
Schedule Network Diagram Maker and as an S-curve in the S-Curve Generator (See as).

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
https://tool.adjiebrotots.com/gantt-chart-maker/#load&v=1&qs=<quick start>&<key>=<value>&...&why.<key>=<your reason>&note=<one line>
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
Request: plan our kitchen renovation starting Monday 1 March 2027, working weekdays only. Strip-out
takes 3 days with both builders. Then the plumber (4 days) and the electrician (3 days) do their
rough-in at the same time. Plasterboard follows both, 5 days, then cabinets 4 days. The benchtops
take 2 days and can start 2 days after the cabinets start. Tiling 3 days after the benchtops, then a
final clean of 1 day. We need it done by 2 April. Builders cost $480 a day each.
A reply in that form:
Your inputs:
- name: Kitchen renovation
Assumptions:
1. Tasks: the eight steps you gave, with your durations, grouped into three phases (Preparation,
   Rough-in, Fit-out) and closed by a Handover milestone.
2. Business days: Saturday and Sunday off, with no public holidays; add yours with holidays if any
   fall in March (or pick a region's list, such as nsw-2027).
3. Order: the plumbing and electrical rough-ins both wait for the strip-out and run side by side;
   plasterboard waits for both; the benchtops start 2 days after the cabinets start (start-to-start,
   lag 2).
4. Deadline: Handover is a milestone with a Deadline of 2 April 2027, and the tool flags it if the
   plan runs past it.
5. Cost: only the builders have a rate, so the plumber's and electrician's work shows no cost until
   you give theirs.
https://tool.adjiebrotots.com/gantt-chart-maker/#load&v=1&name=Kitchen%20renovation&start=2027-03-01&days=business&why.days=The%20user%20works%20weekdays%20only,%20so%20durations%20count%20working%20days&tasks=1:Preparation%3B1.1:Strip-out:3::Builders%5B2%5D%3B2:Rough-in%3B2.1:Plumbing%20rough-in:4:1.1:Plumber%3B2.2:Electrical%20rough-in:3:1.1:Electrician%3B3:Fit-out%3B3.1:Plasterboard:5:2.1,2.2:Builders%5B2%5D%3B3.2:Cabinets:4:3.1:Builders%5B2%5D%3B3.3:Benchtops:2:3.2SS%2B2%3B3.4:Tiling:3:3.3:Builders%3B3.5:Final%20clean:1:3.4%3B3.6:Handover:0:3.5::2027-04-02&why.tasks=The%20steps,%20durations%20and%20order%20the%20user%20gave,%20with%20the%20two%20rough-ins%20side%20by%20side%20after%20the%20strip-out%20and%20the%20benchtops%20starting%202%20days%20into%20the%20cabinets&resources=Builders:Man:2:::480%3BPlumber:Man:1%3BElectrician:Man:1&why.resources=The%20two%20builders%20at%20$480%20a%20day%20each,%20and%20the%20plumber%20and%20electrician%20the%20user%20named,%20with%20no%20rate%20given&note=Kitchen%20renovation,%20March%202027
```
https://tool.adjiebrotots.com/gantt-chart-maker/#load&v=1&name=Kitchen%20renovation&start=2027-03-01&days=business&why.days=The%20user%20works%20weekdays%20only,%20so%20durations%20count%20working%20days&tasks=1:Preparation%3B1.1:Strip-out:3::Builders%5B2%5D%3B2:Rough-in%3B2.1:Plumbing%20rough-in:4:1.1:Plumber%3B2.2:Electrical%20rough-in:3:1.1:Electrician%3B3:Fit-out%3B3.1:Plasterboard:5:2.1,2.2:Builders%5B2%5D%3B3.2:Cabinets:4:3.1:Builders%5B2%5D%3B3.3:Benchtops:2:3.2SS%2B2%3B3.4:Tiling:3:3.3:Builders%3B3.5:Final%20clean:1:3.4%3B3.6:Handover:0:3.5::2027-04-02&why.tasks=The%20steps,%20durations%20and%20order%20the%20user%20gave,%20with%20the%20two%20rough-ins%20side%20by%20side%20after%20the%20strip-out%20and%20the%20benchtops%20starting%202%20days%20into%20the%20cabinets&resources=Builders:Man:2:::480%3BPlumber:Man:1%3BElectrician:Man:1&why.resources=The%20two%20builders%20at%20$480%20a%20day%20each,%20and%20the%20plumber%20and%20electrician%20the%20user%20named,%20with%20no%20rate%20given&note=Kitchen%20renovation,%20March%202027
```
Open the link to see the result.

QUICK STARTS (qs)
Five worked projects, each dated from the day it is opened so it is always under way, with its
status date today and actuals up to it: a two-storey house build on business days with Western
Australia's public holidays (a late start, an overrunning task and a missed deadline), an office
fit-out on business days with New South Wales public holidays (its cost tracked as earned value), a
mobile app release (two tasks finished early, one overrunning, design and build overlapping with
start-to-start links), a conference on calendar days weighted by duration (two organisers needed in
three places at once, the venue over budget), and the seven activities A to G of a textbook critical
path exercise, starting next Monday with no progress.
The tool opens on the house build. A Quick Start is a whole project. Send qs alone only when the
user asks to see that example. For the user's own project, send name, start, tasks and resources (no
qs needed): tasks and resources replace the Quick Start's tables whole, never add to them. Start
from a Quick Start and change it only when the user asks for a variation of that example: tasks
alone keeps its name, start and calendar, resources alone keeps its tasks, and dur.<WBS> changes one
task's duration.
qs takes one of: house, fitout, software, event, textbook. Each loads a whole worked project; tasks
and resources in the link replace its tables whole.
What each Quick Start sets is listed under QUICK START FIGURES at the end.

FIELDS (key: label on the page)
Most important: name, start, status, days, tasks, resources, viewSel.

[Other]
viewSel: View  (most important)
  One of: table (Table), gantt (Gantt). Default gantt.
  Which view the tool opens on: gantt (the bar chart against time, which the tool opens on) or table
  (the Plan and Actuals tables, with the scheduled dates, float and what needs a look). Leave it out
  for the Gantt chart; send table when the user asks only for a task list, a schedule table or the
  figures, or will type their progress in. The arrow and node diagrams are drawn by the Project
  Schedule Network Diagram Maker, its own link.
chartStyle: Style
  One of: brotools (Adjie Brotools), engineering (Engineering firm), consulting (Consulting firm),
  accounting (Accounting firm), utilities (Utilities firm). Default brotools.
  The look of the Gantt chart: brotools (the site's own, following the page's day or night, which
  the tool opens with) or a firm style: engineering (purple and turquoise, square bars, Arial),
  consulting (electric blue and navy, square bars, Inter), accounting (teal-blue and charcoal, Open
  Sans) or utilities (an orange hero and deep purple, rounded bars, Poppins). Leave it out unless
  the user asks for a look.
scaleSel: Time scale
  One of: day (Daily), week (Weekly), month (Monthly). Default day.
  How time is drawn on screen: day, week or month. It changes the Gantt chart's grid and the units
  the summary shows, never a date or a duration. Leave it out unless the project runs for many
  months (month) or the user asks.
gCompact: Compact
  One of: off (Full size), 1:1, 4:3, 16:9, 21:9. Default off.
  Fits the whole Gantt chart, every row and the whole span, into one shape on screen and in its SVG
  and PNG: 1:1, 4:3, 16:9 or 21:9. A chart with more rows than the shape holds (23 at 16:9, 33 at
  4:3, 46 at 1:1, 15 at 21:9) is split into pages of that shape, and the reader moves between them;
  an export is the page shown. off (the default) draws it full size at its zoom. Send it when the
  user wants the chart for a slide, a report page or a post, or the whole plan in view at once.
gActual: Actuals
  Checkbox: true or false. Default false.
  true draws the Gantt chart as it stands on the status date: each bar where the work really ran or
  now will, filled solid as far as its % complete, striped where it runs later than planned, its
  links from the actual finish. Send it, with viewSel=gantt, when the tasks carry actuals and the
  user wants to see progress or slippage; otherwise leave it out (false: the plan).
gCrit: Critical path
  Checkbox: true or false. Default true.
  false draws the critical tasks and links in the ordinary colour instead of red. Leave it out
  (true) unless the user asks for a chart without the critical path picked out.
  Tip on the page: Critical tasks and links in red. Off, they are drawn like the rest.
gDur: Duration
  Checkbox: true or false. Default false.
  true writes each task's duration in its bar on the Gantt chart (a bar too short to hold it, and a
  phase, has it just after the bar). Leave it out (false) unless the user asks to see the durations
  on the chart.
  Tip on the page: Written in each bar. A bar too short to hold it, and a phase, has it just after
  its end.
gDurFmt: Unit
  One of: days (Days), weeks (Weeks), months (Months), auto (Weeks if whole), short (Short: 5d, 2w).
  Default days.
  The unit of those durations: days (5 working days, or 7 calendar days in Calendar days, the
  default), weeks (1 week, 1.4 weeks), months (0.3 months), auto (whole weeks as weeks, any other
  length in days) or short (5d, 2w). Send it only with gDur, and only when the user names a unit or
  the chart is crowded (short).
gStatus: Status date
  Checkbox: true or false. Default true.
  false leaves the status date's line and tag off the Gantt chart. Leave it out unless the user asks
  for a clean plan without it.
gDeadline: Deadlines
  Checkbox: true or false. Default true.
  false leaves the Deadline flags off the Gantt chart (work past a deadline stays marked). Leave it
  out unless the user asks.
  Tip on the page: The flag at each task's Deadline. Work past its deadline stays orange either way.
gStartDate: Start date
  Checkbox: true or false. Default false.
  true writes each bar's start date just before it on the Gantt chart. Leave it out (false) unless
  the user asks to see the dates on the chart.
gFinishDate: Finish date
  Checkbox: true or false. Default false.
  true writes each bar's finish date just after it, before the resources. Leave it out (false)
  unless the user asks to see the dates on the chart.
gDeadlineDate: Deadline date
  Checkbox: true or false. Default false.
  true writes each task's Deadline after its finish, with a small flag, orange when the task
  finishes after it. Leave it out (false) unless the user asks.
  Tip on the page: Written after the finish with a small flag, orange when the task finishes after
  it.
gDateFmt: Format
  One of: dm (25/05), dmmm (25 May), dmy2 (25/05/27), dmmmy2 (25 May 27), dmy (25/05/2027), dmmmy
  (25 May 2027), iso (2027-05-25). Default dmmm.
  How those dates are written: dm (25/05), dmmm (25 May, the default), dmy2 (25/05/27), dmmmy2 (25
  May 27), dmy (25/05/2027), dmmmy (25 May 2027) or iso (2027-05-25). Send it only with one of the
  three above, and only when the user names a format or the chart spans more than one year.
gLevels: WBS levels
  Number. 1 to 20, step 1. Default blank.
  How many WBS levels the Gantt chart shows: 1 draws only the top phases, each as one bar, 2 the
  phases and the rows under them, and so on. Leave it out for every row; send it when the user wants
  a summary or a one-page overview of a long plan.
  Tip on the page: How deep the rows go. 1 shows only the top phases, each as one bar; blank shows
  every row.

COMPACT LISTS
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

JSON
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

QUICK START FIGURES (what each qs sets, as a link would carry them)
A heading line holds what all the Quick Starts under it share; each Quick Start's own line holds the
rest.

house: House build. Project: Two-storey house build: 23 rows, 20 links, 4 resources, counted in business days, Saturday and Sunday off, with the WA 2027 public holidays (holidays=wa-2027), weighted by cost. It is dated so that today falls part way through, with actuals to today as its status date. Its plan: tasks=1:Design and approvals;1.1:Architect drawings:10::Budget[12000];1.2:Building permit:15:1.1;1.3:Permit approved:0:1.2;2:Groundworks;2.1:Site clearing:3:1.3:Crew[3], Budget[4000];2.2:Foundations:8:2.1:Crew[4], Budget[22000];2.3:Slab pour:2:2.2:Crew[4], Budget[15000];3:Structure;3.1:Wall framing:12:2.3FS+5:Crew[4], Crane, Budget[30000];3.2:Roof trusses and cover:8:3.1:Crew[3], Crane, Budget[26000];3.3:Windows and doors:5:3.2:Crew[2], Budget[11000];3.4:Lock-up:0:3.3;4:Services;4.1:Plumbing rough-in:6:3.2:Crew[1], Budget[9000];4.2:Electrical rough-in:6:4.1SS+2:Electrician, Budget[8000];5:Finishes;5.1:Insulation and plasterboard:10:3.4, 4.1, 4.2:Crew[3], Budget[14000];5.2:Kitchen and bathrooms:9:5.1:Crew[2], Budget[28000];5.3:Painting:6:5.1:Crew[2], Budget[6000];5.4:Flooring:4:5.3FF+2:Crew[2], Budget[9000];5.5:Final inspection:1:5.2, 5.4;5.6:Handover:0:5.5 resources=Crew:Man:6:::480;Electrician:Man:1:::650;Crane:Machine:1:::1400;Budget:Money:200000.
fitout: Office fit-out. Project: Office fit-out, level 3: 17 rows, 16 links, 1 resources, counted in business days, Saturday and Sunday off, with the NSW 2027 public holidays (holidays=nsw-2027), weighted by cost. It is dated so that today falls part way through, with actuals to today as its status date. Its plan: tasks=1:Pre-construction;1.1:Site survey:3::Budget[6000];1.2:Design and documentation:10:1.1:Budget[38000];1.3:Building approval:8:1.2:Budget[9000];2:Construction;2.1:Strip-out:5:1.3:Budget[24000];2.2:Partitions and framing:10:2.1:Budget[68000];2.3:Ceilings:8:2.2SS+4:Budget[46000];2.4:Electrical and lighting:12:2.2SS+3:Budget[72000];2.5:Data cabling:6:2.4SS+4:Budget[31000];2.6:Air conditioning:10:2.2:Budget[84000];3:Finishes;3.1:Painting:5:2.3, 2.4:Budget[18000];3.2:Flooring:6:3.1:Budget[41000];3.3:Joinery:8:2.3:Budget[52000];3.4:Furniture install:4:3.2, 3.3:Budget[18000];3.5:Practical completion:0:3.4, 2.5 resources=Budget:Money:520000.
software: App release. Project: Mobile app release: 17 rows, 16 links, 4 resources, counted in business days, Saturday and Sunday off, weighted by cost. It is dated so that today falls part way through, with actuals to today as its status date. Its plan: tasks=1:Discovery;1.1:Requirements workshops:5::Product owner, Developers[1];1.2:User research:8:1.1SS+2:Designers;1.3:Scope signed off:0:1.1, 1.2:Product owner;2:Design;2.1:Wireframes and UI:10:1.3:Designers;2.2:Architecture:5:1.3:Developers[2];3:Build;3.1:Backend API:15:2.2:Developers[2];3.2:App screens:14:2.1, 3.1SS+4:Developers[1];3.3:Payments integration:6:3.1:Developers[1];4:Test and launch;4.1:System testing:8:3.2, 3.3:Testers[2];4.2:Bug fixing:7:4.1SS+3:Developers[2];4.3:Release candidate:0:4.1, 4.2;4.4:Store review:4:4.3;4.5:Launch:0:4.4:Product owner resources=Product owner:Man:1:::900;Developers:Man:4:::820;Designers:Man:1:::760;Testers:Man:2:::640.
event: Conference. Project: Industry conference: 15 rows, 13 links, 2 resources, counted in calendar days, weighted by duration. It is dated so that today falls part way through, with actuals to today as its status date. Its plan: tasks=1:Planning;1.1:Set budget and goals:3::Organisers[2];1.2:Book the venue:10:1.1:Organisers, Budget[15000];1.3:Venue confirmed:0:1.2;2:Programme;2.1:Invite speakers:15:1.1:Organisers;2.2:Build the agenda:5:2.1:Organisers;3:Promotion;3.1:Website and tickets:6:1.3:Organisers, Budget[3000];3.2:Marketing campaign:21:3.1SS+2:Organisers, Budget[6000];3.3:Registration opens:0:3.1;4:Delivery;4.1:Catering and AV:5:1.3, 2.2:Budget[12000];4.2:Rehearsal:1:4.1, 2.2:Organisers[2];4.3:Conference days:2:4.2, 3.2 resources=Organisers:Man:2;Budget:Money:35000.
textbook: Textbook A to G. Project: Critical path exercise: 7 rows, 8 links, 0 resources, counted in calendar days, weighted by duration. It starts next Monday, with no progress yet. Its plan: tasks=1:A:4;2:B:3;3:C:5:1;4:D:6:1, 2;5:E:3:3;6:F:3:3, 4;7:G:2:5, 6 (no resources).

Generated by _ref/agent-doc.mjs from the page and its agent-notes.md.
