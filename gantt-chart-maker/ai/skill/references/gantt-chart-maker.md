Gantt Chart Maker: use this tool with an AI assistant
https://tool.adjiebrotots.com/gantt-chart-maker/

This is the full reference for one page of the skill brotools-gantt-chart-maker: read SKILL.md first.

For people: Install this tool's skill in your AI assistant (Claude, ChatGPT, Grok and others) and
ask your question. It replies with a link that opens this tool on your scenario and lists what it
assumed, and the tool works out the answer. The rest of this file is written for the assistant.

WHAT THIS TOOL DECIDES
When each task happens and when the project finishes: the earliest start and finish of every task
from its durations, dependencies and dates (the critical path method, CPM), drawn as bars on a
calendar so what runs at the same time and what overlaps is plain, the critical path, how much each
task can slip (total float), which deadlines (a target date on a task, kept apart from its Finish)
are missed and by how much, and which resources are over their limit on which days. It also works
out what each task costs (its Money amounts, plus its Man and Machine at their unit prices), each
task's weight as its share of that cost, and from the % complete, Actual start and Actual finish
typed on the tasks, each phase's and the whole project's progress. It shows the plan as a table and
a Gantt chart (the bars filled as far as each task is done with Actuals), and the user can download
it as an Excel workbook whose schedule, cost and weight columns are live formulas. The same project
opens as an arrow or node diagram in the Project Schedule Network Diagram Maker and as an S-curve in
the S-Curve Generator (See as).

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
Request: plan our kitchen renovation starting 1 March 2027. Strip-out takes 3 days with both
builders. Then the plumber (4 days) and the electrician (3 days) do their rough-in at the same time.
Plasterboard follows both, 5 days, then cabinets 4 days. The benchtops take 2 days and can start 2
days after the cabinets start. Tiling 3 days after the benchtops, then a final clean of 1 day. We
need it done by 2 April. Budget $30,000.
A reply in that form:
Your inputs:
- name: Kitchen renovation
Assumptions:
1. Tasks: the eight steps you gave, with your durations, grouped into three phases (Preparation,
   Rough-in, Fit-out) and closed by a Handover milestone.
2. Calendar days: every duration counts weekends, as the tool does, so the plan runs seven days a
   week.
3. Order: the plumbing and electrical rough-ins both wait for the strip-out and run side by side;
   plasterboard waits for both; the benchtops start 2 days after the cabinets start (start-to-start,
   lag 2).
4. Deadline: Handover is a milestone with a Deadline of 2 April 2027, and the tool flags it if the
   plan runs past it.
5. Budget: $30,000 is listed as the budget, but no task carries a cost yet, so the tool cannot say
   whether it is enough until costs are added (for example Budget[4500] on a task).
https://tool.adjiebrotots.com/gantt-chart-maker/#load&v=1&name=Kitchen%20renovation&start=2027-03-01&tasks=1:Preparation%3B1.1:Strip-out:3::::Builders%5B2%5D%3B2:Rough-in%3B2.1:Plumbing%20rough-in:4:1.1:::Plumber%3B2.2:Electrical%20rough-in:3:1.1:::Electrician%3B3:Fit-out%3B3.1:Plasterboard:5:2.1,2.2:::Builders%5B2%5D%3B3.2:Cabinets:4:3.1:::Builders%5B2%5D%3B3.3:Benchtops:2:3.2SS%2B2%3B3.4:Tiling:3:3.3:::Builders%3B3.5:Final%20clean:1:3.4%3B3.6:Handover:0:3.5:::::2027-04-02&why.tasks=The%20steps,%20durations%20and%20order%20the%20user%20gave,%20with%20the%20two%20rough-ins%20side%20by%20side%20after%20the%20strip-out%20and%20the%20benchtops%20starting%202%20days%20into%20the%20cabinets&resources=Builders:Man:2%3BPlumber:Man:1%3BElectrician:Man:1%3BBudget:Money:30000&why.resources=The%20two%20builders,%20the%20plumber%20and%20the%20electrician%20the%20user%20named,%20and%20their%20budget%20of%20$30,000%20with%20no%20costs%20assigned%20yet&note=Kitchen%20renovation,%20March%202027
```
https://tool.adjiebrotots.com/gantt-chart-maker/#load&v=1&name=Kitchen%20renovation&start=2027-03-01&tasks=1:Preparation%3B1.1:Strip-out:3::::Builders%5B2%5D%3B2:Rough-in%3B2.1:Plumbing%20rough-in:4:1.1:::Plumber%3B2.2:Electrical%20rough-in:3:1.1:::Electrician%3B3:Fit-out%3B3.1:Plasterboard:5:2.1,2.2:::Builders%5B2%5D%3B3.2:Cabinets:4:3.1:::Builders%5B2%5D%3B3.3:Benchtops:2:3.2SS%2B2%3B3.4:Tiling:3:3.3:::Builders%3B3.5:Final%20clean:1:3.4%3B3.6:Handover:0:3.5:::::2027-04-02&why.tasks=The%20steps,%20durations%20and%20order%20the%20user%20gave,%20with%20the%20two%20rough-ins%20side%20by%20side%20after%20the%20strip-out%20and%20the%20benchtops%20starting%202%20days%20into%20the%20cabinets&resources=Builders:Man:2%3BPlumber:Man:1%3BElectrician:Man:1%3BBudget:Money:30000&why.resources=The%20two%20builders,%20the%20plumber%20and%20the%20electrician%20the%20user%20named,%20and%20their%20budget%20of%20$30,000%20with%20no%20costs%20assigned%20yet&note=Kitchen%20renovation,%20March%202027
```
Open the link to see the result.

QUICK STARTS (qs)
Four worked projects: a two-storey house build (phases, a crane available only part of the time, a
budget and a missed deadline), a mobile app release (design and build overlapping with
start-to-start links, a launch date), a conference (two organisers needed in three places at once, a
budget that runs over), and the seven activities A to G of a textbook critical path exercise.
A Quick Start is a whole project. Send qs alone only when the user asks to see that example. For the
user's own project, send name, start, tasks and resources (no qs needed): tasks and resources
replace the Quick Start's tables whole, never add to them. Start from a Quick Start and change it
only when the user asks for a variation of that example: tasks alone keeps its name and start,
resources alone keeps its tasks, and dur.<WBS> changes one task's duration.
qs takes one of: house, software, event, textbook. Each loads a whole worked project; tasks and
resources in the link replace its tables whole.
What each Quick Start sets is listed under QUICK START FIGURES at the end.

FIELDS (key: label on the page)
Most important: name, start, tasks, resources, viewSel.

[Other]
viewSel: View  (most important)
  One of: table (Table), gantt (Gantt). Default gantt.
  Which view the tool opens on: table (the task table with the scheduled dates, float and status) or
  gantt (the bar chart against time). Send gantt when the user asks for a Gantt chart, a timeline or
  a chart to share; leave it out (the table, where the user checks what the link set up) when they
  ask only for a plan, a schedule or a finish date. The arrow and node diagrams are drawn by the
  Project Schedule Network Diagram Maker, its own link.
scaleSel: Time scale
  One of: day (Daily), week (Weekly), month (Monthly). Default day.
  How time is drawn and counted on screen: day, week or month. It changes the Gantt chart's grid and
  the units the summary shows, never a date or a duration, which are always days. Leave it out
  unless the project runs for many months (month) or the user asks.
gActual: Actuals
  Checkbox: true or false. Default false.
  true draws the Gantt chart's bars hollow, as planned, each filled solid from its start as far as
  its % complete (a phase's from its tasks). Send it, with viewSel=gantt, only when tasks carry %
  complete and the user wants to see progress; otherwise leave it out (false).

COMPACT LISTS
- `name=<project name>`
- `start=<YYYY-MM-DD>`
- `tasks=<WBS>:<Task name>:<Duration>:<Predecessors>:<Start>:<Finish>:<Resources>:<% complete>:<Deadline>:<Actual start>:<Actual finish>;<WBS>:<Task name>:...`
- `resources=<Name>:<Type>:<Capacity>:<Available from>:<Available to>:<Unit price>;<Name>:...`
- `dur.<WBS>=<days>`
- `layout=<1:1, 4:3, 16:9, 21:9 or auto>`

name: the project's name, as it heads the table, the charts and the Excel file. At most 80 characters.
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

layout: the shape the arrow diagram and the node diagram (drawn in the Project Schedule Network Diagram Maker) are arranged to, as their Compact button does: 1:1 (square), 4:3 (a screen or a slide), 16:9 (widescreen) or 21:9 (ultrawide). The tool wraps a long network into bands so the drawing comes close to that shape, with no node on top of another, which suits a diagram the user will put on a slide or a page. auto draws each diagram by itself again, one column per step, which is what happens without the key. It is fitted to the tasks as the rest of the link leaves them. Leave it out here: a request for a diagram's shape belongs in a Project Schedule Network Diagram Maker link. The user can then drag any node to move it, and its arrows follow.
`layout=16:9`

tasks replaces the Quick Start's rows and their links whole; resources replaces its resources list. Send tasks alone and the resources it names keep their type and capacity from the Quick Start; send resources alone and the Quick Start's tasks stay, now using the new list. Without qs, tasks starts a project of its own, with nothing from the page's default example. When the same link sends json as well, json sets the project first and these keys then replace parts of it.

JSON
json={"v":2,"name":"...","start":"YYYY-MM-DD","rows":[...],"links":[...],"res":[...],"nextId":n} is the whole project in the shape the tool saves it. Prefer name, start, tasks and resources; use json only for a project they cannot write. Write it compactly: no spaces or line breaks.

v: send 2. Without it the project is read as one saved before Deadline: a finish beside a dur (or on a milestone) is taken as the deadline.

rows: a list in outline order of {"id","lvl","name","start","finish","deadline","dur","ms","asg","pct","aStart","aFinish"}. id is a whole number unique across rows and resources. lvl is the outline level, 0 for the top. start, finish and deadline are "YYYY-MM-DD" or "": finish is the day the task ends (leave it "" beside a dur unless the task is planned back from it), deadline the target it is flagged late against. dur is a number of days or null. ms is true for a milestone. asg is a list of {"r","q"}: a resource id and its amount (null for 1 a day, or no cost). pct is the % complete, 0 to 100; leave it out when the task has not started, and on a phase. aStart and aFinish are the Actual start and Actual finish, "YYYY-MM-DD"; leave them out when not known.
links: a list of {"from","to","type","lag"}: two row ids, the type FS, SS, FF or SF, and the lag in whole days (negative for a lead). A link to a missing row, a repeated pair or one that closes a circle is left out and reported.
res: a list of {"id","name","type","cap","from","to","price"}, where type is man, machine or money, cap is a number or null, and price is the unit price of a man or machine resource (leave it out for none).
nextId: a whole number above every id. Leave it out.
lay: where the user moved the diagrams' nodes, as the tool saves it. Leave it out: the diagrams then draw themselves, and layout arranges them to a shape.

QUICK START FIGURES (what each qs sets, as a link would carry them)
A heading line holds what all the Quick Starts under it share; each Quick Start's own line holds the
rest.

house: House build. Project: Two-storey house build, starting 2027-03-01 and finishing 2027-06-11: 23 rows, 20 links, 4 resources. tasks=1:Design and approvals;1.1:Architect drawings:14::2027-03-01::Budget[12000];1.2:Building permit:21:1.1;1.3:Permit approved:0:1.2;2:Groundworks;2.1:Site clearing:3:1.3:::Crew[3], Budget[4000];2.2:Foundations:8:2.1:::Crew[4], Budget[22000];2.3:Slab pour:2:2.2:::Crew[4], Budget[15000];3:Structure;3.1:Wall framing:12:2.3FS+7:::Crew[4], Crane, Budget[30000];3.2:Roof trusses and cover:8:3.1:::Crew[3], Crane, Budget[26000];3.3:Windows and doors:5:3.2:::Crew[2], Budget[11000]::2027-05-17;3.4:Lock-up:0:3.3;4:Services;4.1:Plumbing rough-in:6:3.2:::Crew[1], Budget[9000];4.2:Electrical rough-in:6:4.1SS+2:::Electrician, Budget[8000];5:Finishes;5.1:Insulation and plasterboard:10:3.4, 4.1, 4.2:::Crew[3], Budget[14000];5.2:Kitchen and bathrooms:9:5.1:::Crew[2], Budget[28000];5.3:Painting:6:5.1:::Crew[2], Budget[6000];5.4:Flooring:4:5.3FF+2:::Crew[2], Budget[9000];5.5:Final inspection:1:5.2, 5.4;5.6:Handover:0:5.5:::::2027-06-25 resources=Crew:Man:6;Electrician:Man:1;Crane:Machine:1:2027-04-19:2027-05-28;Budget:Money:200000.
software: App release. Project: Mobile app release, starting 2027-02-01 and finishing 2027-03-22: 17 rows, 16 links, 4 resources. tasks=1:Discovery;1.1:Requirements workshops:5::2027-02-01::Product owner, Developers[1];1.2:User research:8:1.1SS+2:::Designers;1.3:Scope signed off:0:1.1, 1.2:::Product owner;2:Design;2.1:Wireframes and UI:10:1.3:::Designers;2.2:Architecture:5:1.3:::Developers[2];3:Build;3.1:Backend API:15:2.2:::Developers[2];3.2:App screens:14:2.1, 3.1SS+4:::Developers[1];3.3:Payments integration:6:3.1:::Developers[1];4:Test and launch;4.1:System testing:8:3.2, 3.3:::Testers[2];4.2:Bug fixing:7:4.1SS+3:::Developers[2];4.3:Release candidate:0:4.1, 4.2;4.4:Store review:4:4.3;4.5:Launch:0:4.4:::Product owner::2027-04-30 resources=Product owner:Man:1;Developers:Man:4;Designers:Man:1;Testers:Man:2.
event: Conference. Project: Industry conference, starting 2027-05-03 and finishing 2027-06-09: 15 rows, 13 links, 2 resources. tasks=1:Planning;1.1:Set budget and goals:3::2027-05-03::Organisers[2];1.2:Book the venue:10:1.1:::Organisers, Budget[15000];1.3:Venue confirmed:0:1.2;2:Programme;2.1:Invite speakers:15:1.1:::Organisers;2.2:Build the agenda:5:2.1:::Organisers;3:Promotion;3.1:Website and tickets:6:1.3:::Organisers, Budget[3000];3.2:Marketing campaign:21:3.1SS+2:::Organisers, Budget[6000];3.3:Registration opens:0:3.1;4:Delivery;4.1:Catering and AV:5:1.3, 2.2:::Budget[12000];4.2:Rehearsal:1:4.1, 2.2:::Organisers[2];4.3:Conference days:2:4.2, 3.2:::::2027-06-17 resources=Organisers:Man:2;Budget:Money:35000.
textbook: Textbook A to G. Project: Critical path exercise, starting 2027-01-04 and finishing 2027-01-18: 7 rows, 8 links, 0 resources. tasks=1:A:4::2027-01-04;2:B:3::2027-01-04;3:C:5:1;4:D:6:1, 2;5:E:3:3;6:F:3:3, 4;7:G:2:5, 6 (no resources).

Generated by _ref/agent-doc.mjs from the page and its agent-notes.md.
