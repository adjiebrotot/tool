# Organisation Chart Maker: notes for the AI section

Hand-written. `node _ref/agent-doc.mjs` merges these notes with the fields it reads from the
page and writes the skill reference (`ai/skill/references/`), the AI section in `index.html` and the line in
`llms.txt`. Edit here, never the generated text, then run the generator. Text above the first
heading (this) is not published. Same headings as `rentvsownhouse/agent-notes.md`.

The organisation (its People, Roles and Team sheets, and its name) is not a form field: it is the
tool's state. A link writes it with the list keys under Compact lists, which this tool's adapter reads
(`agentPatch` in `organisation-chart-maker/script.js`), or whole in `json`. Only the view and the chart
options are form fields.

## Decides

Who reports to whom and who does what in an organisation, from a list of its people: each person's title, role, team, whether they lead that team, their line manager, the people they coordinate with, a photo and a location. It draws the reporting lines as a hierarchy (an org chart), each person's card under their line manager, with the people who coordinate joined by dashed lines; and a team and role matrix, the teams across and the roles down (grouped by role group), each person in the cell where their team and role meet, team leaders first. Either chart is coloured by team, role, role group or location, a team or role drawn in its own colour where the user gives one (a hex code) and in the next colour of the style's palette where not, in one of six styles (the site's own, a night version, tinted cards, minimal, a report and a presentation). The hierarchy can draw each team inside a dashed box with its name on the edge, fold any manager's reports away under a count, and compact itself to fit a square, a 4:3 slide, a 16:9 or a 21:9 screen. It works out each team's leaders, members and headcount and how many hold each role, and checks every row: a name, role or team left out, a role or team not on its list, a line manager or coordinator who is not in the organisation, someone who is their own line manager, a duplicate row, and line managers that go round in a circle. A person in two teams, or holding two roles, has a row for each, and appears once for each. The user can download either chart as SVG or PNG, and the organisation as an Excel workbook that checks itself (dropdowns for role, team and line manager, a team leader checkbox, each team's leaders and members filled in by formula).

## Most important

- name
- people
- roles
- teams
- viewSel

## Fields

- viewSel: Which view the tool opens on: tree (the hierarchy, the org chart of reporting lines, which the tool opens on), matrix (teams against roles, who does what) or table (the People, Roles and Team sheets with their checks). Send matrix when the user asks who does what, a matrix organisation, or people by team and role; table when they want to check or fill in the list.
- chartStyle: The look of both charts: brotools (the site's own, which the tool opens with, following the page's day or night), brotools-night (a dark sheet), tinted (cards tinted in their colour), minimal (greys, Arial), report (a print palette, Times) slides (vivid colours, larger text), or a firm style: engineering (purple and turquoise, black keylines, Arial), consulting (electric blue and navy, square cards, Inter), accounting (teal-blue and charcoal, Open Sans) or utilities (an orange hero, purple, rounded cards, Poppins). Send report for a document and slides for a presentation when the user says where the chart is going.
- tColour: What colours the hierarchy's cards: team (which the tool opens with), role (each person's role), group (the role group of their role), loc (their location) or none. Send role, group or loc when the user asks to see jobs, functions or offices at a glance.
- tBoxes: true draws each team inside a dashed box with the team's name on its top edge, and leaves the team off the cards; false (the default) names the team on each card. Send true when the user wants the teams to stand out as groups.
- tFit: Compact: lays the hierarchy out to fit a shape, 1:1, 4:3, 16:9 or 21:9, by stacking reports, putting a large team on both sides of its manager's line, wrapping the tops of the organisation into rows and, with tBoxes, stacking the team boxes under a manager or setting them out in rows. Empty (the default) keeps the chart's own layout. Send it when the user names the page, slide or screen the chart goes on.
- tCoord: true (the default) draws a dashed line between people who coordinate with each other (Coordinates with); false hides them. Leave it out unless the user asks for a cleaner chart without them.
- cPhoto: true (the default) draws each person's picture, or their initials, in a circle on their card and chip; false leaves the circle off. Leave it out unless the user asks for cards without pictures.
- cTitle: true (the default) shows each person's title on their card and chip; false leaves it off, and the role takes its place. Send false when the user wants cards by role alone.
- cRole: true (the default) shows each person's role on their card; false leaves it off. Leave it out unless the user asks for shorter cards.
- cTeam: true (the default) shows each person's team on their card; false leaves it off. Leave it out unless the user asks for shorter cards; tBoxes already takes the team off the cards.
- cLoc: true (the default) shows each person's location at the foot of their card; false leaves it off. Send false when everyone is in one place or the user asks for cards without it.
- cReports: true (the default) shows how many report to each manager at the foot of their card; false leaves the count off.
- cLead: true (the default) puts a Lead badge on a team leader's card and chip; false leaves it off.
- tStack: true (the default) puts a manager's reports who manage no one in a column under them, so a wide team takes less room; false spreads them in a row. Leave it out unless the user asks for a wide layout.
- tLevels: How many levels of the hierarchy to draw, from the top: 1 to 20, or empty (the default) for every level. The cards at the last level drawn carry a count of everyone below them. Send it only when the user asks for the top of a large organisation (the top three levels).
- mAxis: What runs across the matrix: teams (which the tool opens with, roles down) or roles (teams down).
- mColour: What colours the matrix's chips: team (which the tool opens with), role, group, loc or none, as tColour.
- mCell: The most people the matrix shows in one cell, from 1 to 50, team leaders first, the rest counted as more; empty (the default) shows everyone. Send it only when the user asks for a compact matrix of a large organisation.

## Hide

- sideSel

## Quick Starts

Five worked organisations. software: a software company of 17 people in 18 rows, where the leadership team has no team leader and one engineering manager leads two teams (two rows). hospital: a hospital ward with two tops (the nurse unit manager and the head of medicine) and a nurse on both the day and night shift. school: a secondary school on two campuses with a teacher in two departments. projects: a construction company run as a matrix, its engineers and planners reporting to their discipline head and working on two projects, coordinating with each project manager. design: an engineering design project of 30 people under a client project principal and a project manager, with a design manager over six discipline teams (civils, mechanical, structurals, primary and secondary electricals, telecommunications), each a lead, two engineers and a drafter, and a commercial advisor with no line manager who coordinates with the project manager.

The tool opens on the software company. A Quick Start is a whole organisation. Send qs alone only when the user asks to see that example. For the user's own organisation, send name, people, roles and teams (no qs needed): each replaces its sheet whole, never adds to it, and people= without qs starts an organisation of its own. Start from a Quick Start and change it only when the user asks for a variation of that example.

## Example

Request: draw our café's org chart. Ana Costa owns it. Ben Hall is the head chef and runs the kitchen with two cooks, Chris Wu and Dina Patel. Ella Moore manages front of house with two baristas, Finn Lee and Gia Russo. Gia also does the ordering with Ben. Everyone is at the Fremantle shop.

Link:
- name=Harbour Café
- people=Ana Costa:Owner:Owner:Management::::Fremantle;Ben Hall:Head Chef:Chef:Kitchen:1:Ana Costa:Gia Russo:Fremantle;Chris Wu:Cook:Cook:Kitchen::Ben Hall::Fremantle;Dina Patel:Cook:Cook:Kitchen::Ben Hall::Fremantle;Ella Moore:Front of House Manager:Manager:Front of house:1:Ana Costa::Fremantle;Finn Lee:Barista:Barista:Front of house::Ella Moore::Fremantle;Gia Russo:Barista:Barista:Front of house::Ella Moore:Ben Hall:Fremantle
- why.people=The seven people the user named, each with the team they work in and the person they report to
- roles=Owner:Management;Manager:Management;Chef:Kitchen;Cook:Kitchen;Barista:Service
- why.roles=Role groups chosen to separate management, kitchen and service work
- teams=Management;Kitchen;Front of house
- note=Harbour Café org chart

Assumptions:
1. Teams: Management (Ana), Kitchen (Ben, Chris and Dina) and Front of house (Ella, Finn and Gia).
2. Team leaders: Ben leads the kitchen and Ella front of house; Management has no team leader.
3. Line managers: Ben and Ella report to Ana; the cooks to Ben; the baristas to Ella.
4. Coordination: Gia and Ben work together on the ordering, drawn as a dashed line.
5. Role groups: Management, Kitchen and Service, chosen to colour the chart by kind of work.

## Compact lists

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

## Json

json={"name":"...","people":[...],"roles":[...],"teams":[...]} is the whole organisation in the shape the tool saves it. Prefer the list keys above; use json only for what they cannot write, such as a photo. Write it compactly: no spaces or line breaks.

people: a list of {"name","title","role","team","lead","mgr","coord","photo","loc","level"}, one per row: lead is true or false; mgr is the line manager's name; coord the names of the people they coordinate with, separated by "; "; photo a web address (https://...) of their picture, or left out; level the hierarchy row its card is drawn at, as in the people list, or left out.
roles: a list of {"name","group","colour"}, colour a hex code such as "#2563EB" or empty.
teams: a list of {"name","colour"}, colour as in roles.
