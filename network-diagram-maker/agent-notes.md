# Project Schedule Network Diagram Maker: notes for the AI section

Hand-written. `node _ref/agent-doc.mjs` merges these notes with the fields it reads from the
page and writes the skill reference (`ai/skill/references/`), the AI section in `index.html` and the line in
`llms.txt`. Edit here, never the generated text, then run the generator. Text above the first
heading (this) is not published. Same headings as `rentvsownhouse/agent-notes.md`.

The project (its task table, links and resources) is not a form field: it is the tool's state.
A link writes it with the list keys under Compact lists, which this tool's adapter reads
(`agentPatch` in `project-kit/workspace.js`, shared with the Gantt Chart Maker and the S-Curve Generator) the same way an opened Excel workbook is read
(`PSFile.fromTables`), or whole in `json`. Only the view, the time scale and the chart options are form fields. Links written for the
Project Scheduler, before the split, that opened a network diagram (viewSel=arrow or node, or a layout) open here.

## Decides

What depends on what, and which chain sets the finish: from a list of activities with durations and predecessors, the forward and backward passes of the critical path method (CPM), each activity's earliest and latest start and finish, its total float, and the critical path. It draws the project two ways: as an activity on arrow (AOA) diagram, the arrow diagramming method (ADM), where each activity is an arrow between numbered events (the circles where activities meet, with their earliest and latest event times) and dummy activities carry dependencies an arrow cannot; and as an activity on node (AON) diagram, the precedence diagramming method (PDM), a box per activity with its ES, EF, LS, LF and float, joined by finish-to-start, start-to-start, finish-to-finish and start-to-finish links with lags. It flags missed deadlines and over-used resources, shows progress on both diagrams (Actuals), arranges a large network to a slide's shape, and keeps the project as an Excel workbook. The same project opens as a Gantt chart in the Gantt Chart Maker and as an S-curve in the S-Curve Generator (See as).

## Most important

- name
- start
- tasks
- resources
- viewSel
- layout

## Fields

- viewSel: Which view the tool opens on: arrow (the activity on arrow diagram: activities as arrows between numbered events, with dummies), node (the activity on node diagram: a box per activity with its earliest and latest start and finish and its float) or table (the task table with the scheduled dates, float and status). Send arrow for AOA, ADM, events or dummy activities, node for AON, PDM, precedence or a box per activity; leave it out for arrow, which the tool opens on.
- aActual: true writes each task's % complete on its arrow in the arrow diagram, a tick when it is done. Send it with viewSel=arrow only when tasks carry % complete; otherwise leave it out.
- nActual: true puts each task's % complete in its box on the node diagram as a ring that fills clockwise, whole with a tick when done. Send it with viewSel=node only when tasks carry % complete; otherwise leave it out.
- aCodes: true labels each arrow in the arrow diagram with its WBS code beside its name. Leave it out (false) unless the user asks for codes on the arrows.
- scaleSel: How time is drawn and counted on screen: day, week or month. It changes the units the summary shows, never a date or a duration, which are always days. Leave it out unless the project runs for many months (month) or the user asks.

## Hide


## Quick Starts

Four worked projects: a two-storey house build (phases, a crane available only part of the time, a budget and a missed deadline), a mobile app release (design and build overlapping with start-to-start links, a launch date), a conference (two organisers needed in three places at once, a budget that runs over), and the seven activities A to G of a textbook critical path exercise.

The tool opens on the textbook exercise, drawn as an arrow diagram. A Quick Start is a whole project. Send qs alone only when the user asks to see that example. For the user's own project, send name, start, tasks and resources (no qs needed): tasks and resources replace the Quick Start's tables whole, never add to them. Start from a Quick Start and change it only when the user asks for a variation of that example: tasks alone keeps its name and start, resources alone keeps its tasks, and dur.<WBS> changes one task's duration.

## Example

Request: draw the activity on arrow and activity on node diagrams for this project and find the critical path. A takes 3 days, B 5 days, C 2 days. D needs A and takes 4 days. E needs A and B and takes 6 days. F needs C and D and takes 3 days. G needs E and F and takes 2 days.

Link:
- name=Critical path exercise
- tasks=1:A:3;2:B:5;3:C:2;4:D:4:1;5:E:6:1,2;6:F:3:3,4;7:G:2:5,6
- why.tasks=The seven activities, durations and predecessors as given, each by its letter, numbered 1 to 7 in order
- viewSel=arrow
- why.viewSel=The user asked for the activity on arrow diagram first; the node diagram is one click away
- note=CPM exercise A to G

Assumptions:
1. Activities: A to G as given, numbered 1 to 7 in the table so predecessors can name them; their names stay A to G on the diagrams.
2. Dependencies: every one finish-to-start with no lag, as a textbook network means.
3. Start: no date was given, so the project starts today; a start date would change only the calendar dates, never the critical path or the float.
4. The arrow diagram adds a dummy activity wherever two activities would otherwise share both their events, or a dependency cannot be drawn with the arrows alone (here E, which needs both A and B, while D needs only A).

## Compact lists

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

layout: the shape the arrow diagram and the node diagram are arranged to, as their Compact button does: 1:1 (square), 4:3 (a screen or a slide), 16:9 (widescreen) or 21:9 (ultrawide). The tool wraps a long network into bands so the drawing comes close to that shape, with no node on top of another, which suits a diagram the user will put on a slide or a page. auto draws each diagram by itself again, one column per step, which is what happens without the key. It is fitted to the tasks as the rest of the link leaves them. Leave it out unless the user asks for a shape, or for a diagram to fit a slide or a page (4:3 or 16:9). The user can then drag any node to move it, and its arrows follow.
`layout=16:9`

tasks replaces the Quick Start's rows and their links whole; resources replaces its resources list. Send tasks alone and the resources it names keep their type and capacity from the Quick Start; send resources alone and the Quick Start's tasks stay, now using the new list. Without qs, tasks starts a project of its own, with nothing from the page's default example. When the same link sends json as well, json sets the project first and these keys then replace parts of it.

## Json

json={"v":2,"name":"...","start":"YYYY-MM-DD","rows":[...],"links":[...],"res":[...],"nextId":n} is the whole project in the shape the tool saves it. Prefer name, start, tasks and resources; use json only for a project they cannot write. Write it compactly: no spaces or line breaks.

v: send 2. Without it the project is read as one saved before Deadline: a finish beside a dur (or on a milestone) is taken as the deadline.

rows: a list in outline order of {"id","lvl","name","start","finish","deadline","dur","ms","asg","pct","aStart","aFinish"}. id is a whole number unique across rows and resources. lvl is the outline level, 0 for the top. start, finish and deadline are "YYYY-MM-DD" or "": finish is the day the task ends (leave it "" beside a dur unless the task is planned back from it), deadline the target it is flagged late against. dur is a number of days or null. ms is true for a milestone. asg is a list of {"r","q"}: a resource id and its amount (null for 1 a day, or no cost). pct is the % complete, 0 to 100; leave it out when the task has not started, and on a phase. aStart and aFinish are the Actual start and Actual finish, "YYYY-MM-DD"; leave them out when not known.
links: a list of {"from","to","type","lag"}: two row ids, the type FS, SS, FF or SF, and the lag in whole days (negative for a lead). A link to a missing row, a repeated pair or one that closes a circle is left out and reported.
res: a list of {"id","name","type","cap","from","to","price"}, where type is man, machine or money, cap is a number or null, and price is the unit price of a man or machine resource (leave it out for none).
nextId: a whole number above every id. Leave it out.
lay: where the user moved the diagrams' nodes, as the tool saves it. Leave it out: the diagrams then draw themselves, and layout arranges them to a shape.
