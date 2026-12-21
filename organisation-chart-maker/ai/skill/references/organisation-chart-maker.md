Organisation Chart Maker: use this tool with an AI assistant
https://tool.adjiebrotots.com/organisation-chart-maker/

This is the full reference for one page of the skill brotools-organisation-chart-maker: read SKILL.md first.

For people: Install this tool's skill in your AI assistant (Claude, ChatGPT, Grok and others) and
ask your question. It replies with a link that opens this tool on your scenario and lists what it
assumed, and the tool works out the answer. The rest of this file is written for the assistant.

WHAT THIS TOOL DECIDES
Who reports to whom and who does what in an organisation, from a list of its people: each person's
title, role, team, whether they lead that team, their line manager, the people they coordinate with,
a photo and a location. It draws the reporting lines as a hierarchy (an org chart), each person's
card under their line manager, with the people who coordinate joined by dashed lines; and a team and
role matrix, the teams across and the roles down (grouped by role group), each person in the cell
where their team and role meet, team leaders first. Either chart is coloured by team, role, role
group or location, a team or role drawn in its own colour where the user gives one (a hex code) and
in the next colour of the style's palette where not, in one of six styles (the site's own, a night
version, tinted cards, minimal, a report and a presentation). The hierarchy can draw each team
inside a dashed box with its name on the edge, fold any manager's reports away under a count, and
compact itself to fit a square, a 4:3 slide, a 16:9 or a 21:9 screen. It works out each team's
leaders, members and headcount and how many hold each role, and checks every row: a name, role or
team left out, a role or team not on its list, a line manager or coordinator who is not in the
organisation, someone who is their own line manager, a duplicate row, and line managers that go
round in a circle. A person in two teams, or holding two roles, has a row for each, and appears once
for each. The user can download either chart as SVG or PNG, and the organisation as an Excel
workbook that checks itself (dropdowns for role, team and line manager, a team leader checkbox, each
team's leaders and members filled in by formula).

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
https://tool.adjiebrotots.com/organisation-chart-maker/#load&v=1&qs=<quick start>&<key>=<value>&...&why.<key>=<your reason>&note=<one line>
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
Request: draw our café's org chart. Ana Costa owns it. Ben Hall is the head chef and runs the
kitchen with two cooks, Chris Wu and Dina Patel. Ella Moore manages front of house with two
baristas, Finn Lee and Gia Russo. Gia also does the ordering with Ben. Everyone is at the Fremantle
shop.
A reply in that form:
Assumptions:
1. Teams: Management (Ana), Kitchen (Ben, Chris and Dina) and Front of house (Ella, Finn and Gia).
2. Team leaders: Ben leads the kitchen and Ella front of house; Management has no team leader.
3. Line managers: Ben and Ella report to Ana; the cooks to Ben; the baristas to Ella.
4. Coordination: Gia and Ben work together on the ordering, drawn as a dashed line.
5. Role groups: Management, Kitchen and Service, chosen to colour the chart by kind of work.
https://tool.adjiebrotots.com/organisation-chart-maker/#load&v=1&name=Harbour%20Caf%C3%A9&people=Ana%20Costa:Owner:Owner:Management::::Fremantle%3BBen%20Hall:Head%20Chef:Chef:Kitchen:1:Ana%20Costa:Gia%20Russo:Fremantle%3BChris%20Wu:Cook:Cook:Kitchen::Ben%20Hall::Fremantle%3BDina%20Patel:Cook:Cook:Kitchen::Ben%20Hall::Fremantle%3BElla%20Moore:Front%20of%20House%20Manager:Manager:Front%20of%20house:1:Ana%20Costa::Fremantle%3BFinn%20Lee:Barista:Barista:Front%20of%20house::Ella%20Moore::Fremantle%3BGia%20Russo:Barista:Barista:Front%20of%20house::Ella%20Moore:Ben%20Hall:Fremantle&why.people=The%20seven%20people%20the%20user%20named,%20each%20with%20the%20team%20they%20work%20in%20and%20the%20person%20they%20report%20to&roles=Owner:Management%3BManager:Management%3BChef:Kitchen%3BCook:Kitchen%3BBarista:Service&why.roles=Role%20groups%20chosen%20to%20separate%20management,%20kitchen%20and%20service%20work&teams=Management%3BKitchen%3BFront%20of%20house&note=Harbour%20Caf%C3%A9%20org%20chart
```
https://tool.adjiebrotots.com/organisation-chart-maker/#load&v=1&name=Harbour%20Caf%C3%A9&people=Ana%20Costa:Owner:Owner:Management::::Fremantle%3BBen%20Hall:Head%20Chef:Chef:Kitchen:1:Ana%20Costa:Gia%20Russo:Fremantle%3BChris%20Wu:Cook:Cook:Kitchen::Ben%20Hall::Fremantle%3BDina%20Patel:Cook:Cook:Kitchen::Ben%20Hall::Fremantle%3BElla%20Moore:Front%20of%20House%20Manager:Manager:Front%20of%20house:1:Ana%20Costa::Fremantle%3BFinn%20Lee:Barista:Barista:Front%20of%20house::Ella%20Moore::Fremantle%3BGia%20Russo:Barista:Barista:Front%20of%20house::Ella%20Moore:Ben%20Hall:Fremantle&why.people=The%20seven%20people%20the%20user%20named,%20each%20with%20the%20team%20they%20work%20in%20and%20the%20person%20they%20report%20to&roles=Owner:Management%3BManager:Management%3BChef:Kitchen%3BCook:Kitchen%3BBarista:Service&why.roles=Role%20groups%20chosen%20to%20separate%20management,%20kitchen%20and%20service%20work&teams=Management%3BKitchen%3BFront%20of%20house&note=Harbour%20Caf%C3%A9%20org%20chart
```
Open the link to see the result.

QUICK STARTS (qs)
Five worked organisations. software: a software company of 17 people in 18 rows, where the
leadership team has no team leader and one engineering manager leads two teams (two rows). hospital:
a hospital ward with two tops (the nurse unit manager and the head of medicine) and a nurse on both
the day and night shift. school: a secondary school on two campuses with a teacher in two
departments. projects: a construction company run as a matrix, its engineers and planners reporting
to their discipline head and working on two projects, coordinating with each project manager.
design: an engineering design project of 30 people under a client project principal and a project
manager, with a design manager over six discipline teams (civils, mechanical, structurals, primary
and secondary electricals, telecommunications), each a lead, two engineers and a drafter, and a
commercial advisor with no line manager who coordinates with the project manager.
The tool opens on the software company. A Quick Start is a whole organisation. Send qs alone only
when the user asks to see that example. For the user's own organisation, send name, people, roles
and teams (no qs needed): each replaces its sheet whole, never adds to it, and people= without qs
starts an organisation of its own. Start from a Quick Start and change it only when the user asks
for a variation of that example.
qs takes one of: software, hospital, school, projects, design. Each loads a whole worked
organisation; people, roles and teams in the link replace its sheets whole.
What each Quick Start sets is listed under QUICK START FIGURES at the end.

FIELDS (key: label on the page)
Most important: name, people, roles, teams, viewSel.

[Other]
viewSel: View  (most important)
  One of: table (Table), tree (Hierarchy), matrix (Matrix). Default tree.
  Which view the tool opens on: tree (the hierarchy, the org chart of reporting lines, which the
  tool opens on), matrix (teams against roles, who does what) or table (the People, Roles and Team
  sheets with their checks). Send matrix when the user asks who does what, a matrix organisation, or
  people by team and role; table when they want to check or fill in the list.
chartStyle: Style
  One of: brotools (Adjie Brotools, as the page), brotools-night (Adjie Brotools, night), tinted
  (Tinted cards), minimal (Minimal), report (Report), slides (Presentation), engineering
  (Engineering firm), consulting (Consulting firm), accounting (Accounting firm), utilities
  (Utilities firm). Default brotools.
  The look of both charts: brotools (the site's own, which the tool opens with, following the page's
  day or night), brotools-night (a dark sheet), tinted (cards tinted in their colour), minimal
  (greys, Arial), report (a print palette, Times) slides (vivid colours, larger text), or a firm
  style: engineering (purple and turquoise, black keylines, Arial), consulting (electric blue and
  navy, square cards, Inter), accounting (teal-blue and charcoal, Open Sans) or utilities (an orange
  hero, purple, rounded cards, Poppins). Send report for a document and slides for a presentation
  when the user says where the chart is going.
tFit: Compact to
  One of: (blank) (Automatic layout), 1:1, 4:3, 16:9, 21:9. Default blank.
  Compact: lays the hierarchy out to fit a shape, 1:1, 4:3, 16:9 or 21:9, by stacking reports,
  putting a large team on both sides of its manager's line, wrapping the tops of the organisation
  into rows and, with tBoxes, stacking the team boxes under a manager or setting them out in rows.
  Empty (the default) keeps the chart's own layout. Send it when the user names the page, slide or
  screen the chart goes on.
mAxis: Across
  One of: teams (Teams), roles (Roles). Default teams.
  What runs across the matrix: teams (which the tool opens with, roles down) or roles (teams down).
mCell: Per cell
  Number. 1 to 50, step 1. Default blank.
  The most people the matrix shows in one cell, from 1 to 50, team leaders first, the rest counted
  as more; empty (the default) shows everyone. Send it only when the user asks for a compact matrix
  of a large organisation.
tColour: Colour by
  One of: team (Team), role (Role), group (Role group), loc (Location), none (None). Default team.
  What colours the hierarchy's cards: team (which the tool opens with), role (each person's role),
  group (the role group of their role), loc (their location) or none. Send role, group or loc when
  the user asks to see jobs, functions or offices at a glance.
mColour: Colour by
  One of: team (Team), role (Role), group (Role group), loc (Location), none (None). Default team.
  What colours the matrix's chips: team (which the tool opens with), role, group, loc or none, as
  tColour.
cPhoto: Photo
  Checkbox: true or false. Default true.
  true (the default) draws each person's picture, or their initials, in a circle on their card and
  chip; false leaves the circle off. Leave it out unless the user asks for cards without pictures.
cTitle: Title
  Checkbox: true or false. Default true.
  true (the default) shows each person's title on their card and chip; false leaves it off, and the
  role takes its place. Send false when the user wants cards by role alone.
cRole: Role
  Checkbox: true or false. Default true.
  true (the default) shows each person's role on their card; false leaves it off. Leave it out
  unless the user asks for shorter cards.
cTeam: Team
  Checkbox: true or false. Default true.
  true (the default) shows each person's team on their card; false leaves it off. Leave it out
  unless the user asks for shorter cards; tBoxes already takes the team off the cards.
cLoc: Location
  Checkbox: true or false. Default true.
  true (the default) shows each person's location at the foot of their card; false leaves it off.
  Send false when everyone is in one place or the user asks for cards without it.
cReports: Number of reports
  Checkbox: true or false. Default true.
  true (the default) shows how many report to each manager at the foot of their card; false leaves
  the count off.
cLead: Lead badge
  Checkbox: true or false. Default true.
  true (the default) puts a Lead badge on a team leader's card and chip; false leaves it off.
tCoord: Coordination
  Checkbox: true or false. Default true.
  true (the default) draws a dashed line between people who coordinate with each other (Coordinates
  with); false hides them. Leave it out unless the user asks for a cleaner chart without them.
tStack: Stack reports
  Checkbox: true or false. Default true.
  true (the default) puts a manager's reports who manage no one in a column under them, so a wide
  team takes less room; false spreads them in a row. Leave it out unless the user asks for a wide
  layout.
  Tip on the page: A manager's reports who have no reports of their own go in a column under them,
  so a wide team takes less room.
tBoxes: Team boxes
  Checkbox: true or false. Default false.
  true draws each team inside a dashed box with the team's name on its top edge, and leaves the team
  off the cards; false (the default) names the team on each card. Send true when the user wants the
  teams to stand out as groups.
tLevels: Levels
  Number. 1 to 20, step 1. Default blank.
  How many levels of the hierarchy to draw, from the top: 1 to 20, or empty (the default) for every
  level. The cards at the last level drawn carry a count of everyone below them. Send it only when
  the user asks for the top of a large organisation (the top three levels).

COMPACT LISTS
- `name=<organisation name>`
- `people=<Name>:<Title>:<Role>:<Team>:<Lead>:<Line manager>:<Coordinates with>:<Location>:<Level>;<Name>:...`
- `roles=<Role name>:<Role group>:<Role colour>;<Role name>:...`
- `teams=<Team name>:<Team colour>;<Team name>:...`

name: the organisation's name, as it heads the hierarchy, the downloads and the Excel file. At most 120 characters.
`name=Harbour Café`

people: the People sheet, one row per `;`, its fields separated by `:` in this order. Trailing empty fields may be left off. A row's fields:
  - Name: the person's full name, as their line manager and coordinators name them. Up to 80 characters, with no `:`, `;` or `,`.
  - Title: their job title, as it reads on their card (Chief Financial Officer).
  - Role: what they do, one name from roles (Executive, Engineer, Nurse). Required. Many people share a role.
  - Team: the team they are in, one name from teams. Required.
  - Lead: 1 when they lead that team, else empty. A team may have one leader, two, or none (a leadership team often has none: the hierarchy comes from line managers alone).
  - Line manager: the Name of the person they report to, as written on that person's row. Empty for the top of the organisation; more than one top is allowed (a ward run by a nurse manager and a head of medicine). When the manager has rows in two roles, write their Name, a comma, a space and the Role of the row they report to (`Dinesh Boodhraj, Design Manager`): the card then sits under that row, whatever its team. This is also how one role of a person reports to their other role.
  - Coordinates with: the Names of people they work closely with outside their reporting line (a dotted line), separated by `,`. Each pair is drawn once.
  - Location: their office, site or city, or Remote.
  - Level: the row of the hierarchy their card is drawn at, a whole number from 1 (the top) to 50. Leave it empty, as nearly every row should, and the card sits one below its line manager. Send it only when the user asks for cards to line up: two people drawn side by side though one reports higher up (a design manager at the project manager's level), or a top with no line manager drawn lower down beside the people they coordinate with. A level at or above the line manager's is drawn one below them, and everyone under a card moves down with it.
A person in two teams, or holding two roles, gets a row for each, with the same Name: `Ken Watanabe:Engineering Manager:Engineering manager:Platform:1:Daniel Okafor;Ken Watanabe:Engineering Manager:Engineering manager:Mobile:1:Daniel Okafor`. Their reports sit under the row in the report's own team. The order of the rows is the order the cards stand in under one line manager, the order of the tops of the chart, and the order of the people in a matrix cell. Leave the fields between empty to reach a later one: `Ana Costa:Owner:Owner:Management::::Fremantle`. At most 2,000 rows. A role or team the people name that roles or teams leave out is added to its list.
`people=Ana Costa:Owner:Owner:Management;Ben Hall:Head Chef:Chef:Kitchen:1:Ana Costa`

roles: the Roles sheet, one role per `;`: its name, then `:` and the role group it belongs to (a function such as Engineering, Finance, Clinical), then `:` and the role's colour as a six-digit hex code without its # (2563EB), used when a chart is coloured by role. The matrix lists roles in this order, grouped by role group, and the charts can colour by role or role group. Leave a colour out and the style's palette gives the role one; send colours only when the user names them (a brand's colours, red for nursing). Leave roles out to keep the roles the people name, each in no group.
`roles=Owner:Management;Chef:Kitchen:C2410C;Cook:Kitchen`

teams: the Team sheet, one team per `;`, in the order the matrix shows them across: its name, then `:` and its colour as a six-digit hex code without its # (1F7F63), used when a chart is coloured by team and for its box. Each team's leaders, members and headcount are worked out from people. Leave a colour out and the style's palette gives the team one. Leave teams out to keep the teams the people name, in the order they first appear.
`teams=Management;Kitchen:B45309;Front of house:1F7F63`

JSON
json={"name":"...","people":[...],"roles":[...],"teams":[...]} is the whole organisation in the shape the tool saves it. Prefer the list keys above; use json only for what they cannot write, such as a photo. Write it compactly: no spaces or line breaks.

people: a list of {"name","title","role","team","lead","mgr","coord","photo","loc","level"}, one per row: lead is true or false; mgr is the line manager's name; coord the names of the people they coordinate with, separated by "; "; photo a web address (https://...) of their picture, or left out; level the hierarchy row its card is drawn at, as in the people list, or left out.
roles: a list of {"name","group","colour"}, colour a hex code such as "#2563EB" or empty.
teams: a list of {"name","colour"}, colour as in roles.

QUICK START FIGURES (what each qs sets, as a link would carry them)
A heading line holds what all the Quick Starts under it share; each Quick Start's own line holds the
rest.

software: Software company. Organisation: Software company: 17 people in 18 rows, 5 teams, 8 roles; Maya Thompson at the top. Its sheets: roles=Executive:Leadership;Engineering manager:Engineering;Software engineer:Engineering;Site reliability engineer:Engineering;QA engineer:Engineering;Product manager:Product;Designer:Product;Accountant:Finance teams=Leadership;Platform;Mobile;Design;Finance.
hospital: Hospital ward. Organisation: Ward 4B: 14 people in 15 rows, 5 teams, 10 roles; Rachel Adams and Helen Carter at the top. Its sheets: roles=Nurse unit manager:Nursing;Clinical nurse specialist:Nursing;Registered nurse:Nursing;Enrolled nurse:Nursing;Consultant:Medical;Registrar:Medical;Resident medical officer:Medical;Physiotherapist:Allied health;Pharmacist:Allied health;Ward clerk:Administration teams=Ward leadership;Day shift;Night shift;Medical;Allied health.
school: School. Organisation: Secondary school: 13 people in 14 rows, 5 teams, 7 roles; Margaret Chen at the top. Its sheets: roles=Principal:Leadership;Deputy principal:Leadership;Business manager:Leadership;Head of department:Teaching;Teacher:Teaching;Lab technician:Support;Counsellor:Support teams=Leadership;Mathematics;Science;English;Student support.
projects: Project matrix. Organisation: Construction projects: 11 people in 13 rows, 3 teams, 7 roles; Victoria Hughes at the top. Its sheets: roles=Director:Leadership;Project manager:Project management;Structural engineer:Engineering;Project engineer:Engineering;Planner:Project controls;Cost controller:Project controls;Safety advisor:Health and safety teams=Executive;Harbour bridge upgrade;Riverside hospital.
design: Design project. Organisation: Design project: 30 people in 30 rows, 9 teams, 9 roles; Catherine Doyle and Robert Hayes at the top. Its sheets: roles=Client Project Principal:Client;Project Manager:Project leadership;Design Manager:Project leadership;Project Safety Advisor:Advisory;Technical Advisor:Advisory;Commercial Advisor:Advisory;SME / Team Lead:Design;Engineer:Design;Drafter:Design teams=Client;Project management;Advisory;Civils;Mechanical;Structurals;Electricals - Primary;Electricals - Secondary;Telecommunications.

Generated by _ref/agent-doc.mjs from the page and its agent-notes.md.
