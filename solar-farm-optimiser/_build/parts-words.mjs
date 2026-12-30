/* The words of the 15 part pages (components/<slug>/), in the palette's order. Written under
 * .claude/skills/adjie-writing-style/. The figures were worked out with the tool's own engine: "at Merredin" is
 * the Merredin Quick Start, 100 MW of grid and 120 MW of panels. Change a default in sf-core.js or sf-layout.js
 * and the tables here change with it (set), the prose does not: read it again.
 *
 *   lead    under the title          what    the paragraphs of What it is
 *   plan    under the small plan     place   under the drawing of where it stands
 *   set     [figure, default, what it does]  faq   [question, answer] */
export const WORDS = {
  track: {
    lead: 'One table of panels that turns east to west to follow the sun, drawn from the figures you set. Drop it into a farm, or let the optimiser fill the land with it.',
    what: ['A tracker table is one long row of panels on a steel tube that runs north to south. A motor turns the tube through the day, so the panels face the sun in the east in the morning and the west in the evening. At Merredin in Western Australia it makes about a quarter more energy than a fixed table with the same panels.',
      'When the sun is low, one row would shade the next. The tracker then turns back towards flat, far enough to stay clear. Wider rows need less of this, but use more land and cable. That is the trade the optimiser works out.',
      'Each table stands at its own height and climb. Its posts take up small bumps in the ground, so most tables need no digging.'],
    plan: 'Tables to scale, 8.50 m apart', place: 'Rows 8.50 m apart, looking north, with the inverter station they feed',
    set: [['Panel', 'One-sided', 'Sets power, heat loss, light on the back and price'], ['Length', '41.0 m', 'With 36 panels side by side, 21 kW'], ['Turns up to', '60° each way', 'Less turn catches less low sun, and suits windy sites'], ['Posts', '1.40 to 2.00 m', 'How much ground shape they take up without digging'], ['Climb along a table', '15%', 'Steeper ground is left out, or graded'], ['Trackers turn', 'As if flat', 'Allowing for slope wins back energy where one row stands above the next']],
    faq: [['How far apart should tracker rows be?', 'For the example farm at Merredin, about 8.5 m, where panels cover 28% of the ground. Every spacing from 7.4 to 9.2 m comes within 1% of the best cost there, so pick the one that suits your trucks and your land. Dear land or a tight site pushes rows together, and sunlight that comes from low in the sky pushes them apart.'],
      ['Do trackers pay for themselves against fixed tables?', 'At Merredin they do: the frames cost US$0.04 more a watt and each MW of panels makes 24% more energy, which lowers the net present cost of a 100 MW farm by US$26 million. Under a cloudy sky the gain is smaller, because diffuse light comes from everywhere. Set Mounting to Try all and the tool compares them on your own land.'],
      ['What happens to a table on a slope?', 'Along its length a table follows the ground, up to the climb you allow, and its posts take up what is left. Across the slope, one row stands higher than the next and shades it earlier in the day. The tool counts that loss for every table and shows it when you select one.']]
  },
  fixed: {
    lead: 'Panels at one tilt all year, facing the equator. Fewer moving parts than a tracker, and a frame that stands on steeper ground.',
    what: ['A fixed table holds its panels at one tilt on driven posts. Its rows run east to west and face north in Australia and south in Europe. Nothing turns, so it needs less looking after and stands on slopes up to 25%, where the limit for a tracker is 15%.',
      'The tilt is a trade. A steeper table catches more of the low winter sun and throws a longer shadow on the row behind it. A flatter one lets the rows close up. The optimiser tries the tilts with the row spacings and keeps the pair with the lowest net present cost.',
      'More rows of panels on one table save posts and cable, and make the table deeper from front to back.'],
    plan: 'Tables to scale, 4.6 m apart', place: 'Rows 4.6 m apart, looking west in the southern hemisphere, with the inverter station behind them',
    set: [['Panel', 'One-sided', 'Sets power, heat loss, light on the back and price'], ['Tilt', 'Searched', 'Type one and Optimise keeps it'], ['Turned from the equator', '0°', 'For a table that has to follow a road or a fence'], ['Rows of panels', '1', 'One row is 21 kW, two are 42 kW'], ['Steepest ground', '25%', 'Steeper ground is left out, or graded'], ['Posts', '1.40 to 2.00 m', 'How much ground shape they take up without digging']],
    faq: [['What tilt is best for a solar farm?', 'Flatter than the latitude, because rows shade each other. At Merredin, 31° south, the best fixed farm tilts its panels 24° and covers half the ground. Near the equator the best tilt falls to about 10°, kept above zero so that rain washes the glass.'],
      ['When is a fixed table better than a tracker?', 'On land steeper than about 15%, on short or odd-shaped plots, in very strong wind, and where the sky is cloudy for much of the year. It also puts more MW on a hectare, which helps where land is scarce or dear.'],
      ['How close together can fixed rows stand?', 'The tool works out the shade on every row for every hour of the year and prices it against land and cable. At Merredin the best fixed farm covers 52% of the ground, nearly twice a tracker farm.']]
  },
  ew: {
    lead: 'Two sides of panels back to back, one for the morning and one for the evening. It fits the most MW on a hectare.',
    what: ['An east-west table is a low roof: one side of panels faces the sunrise and the other the sunset, both at a shallow tilt. The rows run north to south and almost touch, because a low roof throws little shadow.',
      'Each panel makes less than one that faces the equator, 9% less at Merredin. What it buys is ground. The panels can cover 70% of the land, against 28% for trackers, and the output spreads into the morning and evening.',
      'That pays where land is scarce or dear, where the grid connection is small for the site, or where the evening price is high.'],
    plan: 'Tables to scale, 6.8 m apart', place: 'Rows 6.8 m apart, looking north, with the inverter station they feed',
    set: [['Panel', 'One-sided', 'Sets power, heat loss, light on the back and price'], ['Tilt of the two sides', '10°', 'Steeper sides catch more low sun and shade the next row sooner'], ['Length', '41.0 m', 'With 72 panels, 42 kW'], ['Climb along a table', '15%', 'Steeper ground is left out, or graded']],
    faq: [['Does an east-west layout make less energy?', 'For each panel, yes: 1,574 MWh a year for a MW of panels at Merredin, against 1,737 on fixed tables and 2,149 on trackers. For each hectare it makes the most, because twice as many panels fit.'],
      ['When does east-west pay?', 'When the land runs out before the grid connection does. On open land at US$7,000 a hectare the saving on land and cable is smaller than the energy it gives up.'],
      ['Why keep a tilt at all?', 'Water has to run off. Below about 5° dirt gathers along the lower frame, and the panels under it lose more than the tilt would have cost.']]
  },
  block: {
    lead: 'Many tables placed in one go, in rows at one spacing. Use it to fill a corner by hand, or to hold a part of the farm as it is.',
    what: ['A block is a set of rows with a mounting, a spacing and a number of tables in each row. Drop it on the land and it stands as one piece: move it, turn it, copy it or lock it.',
      'The optimiser works round a locked block. It fills the rest of the land and gives the block its own inverter stations and cable, so a part of the site that is settled stays settled while the rest is searched.',
      'Its row spacing starts at the farm’s own. Change it to see what a few rows at another spacing cost.'],
    plan: 'Ten rows of two, 8.50 m apart', place: 'A block of five rows, in green, beside the rows of the farm',
    set: [['Mounting', 'As the farm', 'Tracker, fixed or east-west'], ['Rows', '10', 'Side by side'], ['Tables a row', '2', 'End to end, with a 4 m gap for a truck'], ['Row spacing', 'As the farm', 'From the middle of one row to the next'], ['Panel', 'As the farm', 'A block can carry another panel than the farm']],
    faq: [['Can a block sit on kept-clear ground?', 'Yes, and Checks says so. A block placed by hand is left where you put it. The tables the tool places on its own keep to the usable ground.'],
      ['Which inverter station serves a block?', 'The nearest one with room. If the block carries more panels than the stations around it can take, Optimise adds a station beside it.'],
      ['How do I replace part of the farm with a block?', 'Drop the block over it. Tables that would overlap a part placed by hand move aside, and the energy, the cable and the cost are worked out again.']]
  },
  station: {
    lead: 'The cabin that turns direct current from about 280 tables into alternating current and steps it up to 33 kV.',
    what: ['A central inverter station gathers the cables of many tables. Inside are an inverter, which makes alternating current, a transformer, which raises it to 33 kV, and a switch that lets one station be shut while the rest run.',
      'The tool splits the farm into blocks with one 5 MW station each, sets the station beside the middle of its block to keep the cable short, and shares the tables out evenly. The example farm has 20 stations with 286 tables on each.',
      'A station carries more panel power than its own rating, because panels seldom reach their label. When they do, the inverter holds its output and the rest is lost. The ratio of panels to grid is one of the things the optimiser searches.'],
    plan: 'A 5 MW station on its 28 × 16 m pad, between the rows', place: 'Between two rows, looking north, on a level pad',
    set: [['Rating', '5 MW', 'Fewer, larger stations mean longer cables from the tables'], ['Pad', '28 × 16 m', 'Tables keep off it'], ['Level', 'So cut equals fill', 'Type a level and the soil follows it'], ['Efficiency', '98.0%', 'Under Panel and inverter records'], ['Price', 'US$0.053/W', 'Counted on the grid side']],
    faq: [['How many inverter stations does a solar farm need?', 'Divide the MW of the grid connection by the rating of a station. A 100 MW farm needs 20 stations of 5 MW. The tool places them and joins them in circuits of up to 30 MW.'],
      ['Why are there more panels than the inverter can take?', 'Panels reach their label for a few cool, clear hours a year. The example farm has 1.2 MW of panels for each MW of grid. It gives up 2% of its energy at the top and fills its cable and connection for many more hours.'],
      ['Can I move a station?', 'Yes. Drag it, and the cable, the soil and the cost follow. Lock it, and Optimise keeps it there.']]
  },
  string: {
    lead: 'A small inverter for a few neighbouring tables, on two posts at the end of a row.',
    what: ['String inverters do the work of a central station in many small boxes. Each one takes about 14 tables, close to where they stand, and sends alternating current to a transformer station.',
      'Panels that differ, in shade, dirt or slope, hold each other back less when fewer of them share an inverter. The tool counts 0.4% for that loss against 1.0% with a central inverter. When one box fails, a quarter of a MW stops and not five.',
      'They cost more: US$0.069 a watt against US$0.053. On flat open land the two come out within 1% of each other. On broken ground, where panels differ more, raise the figure for the central inverter and the string inverter can win.'],
    plan: 'At the end of a row, by the track', place: 'On its own posts, under the end of a table',
    set: [['Rating', '250 kW', 'How many tables share one'], ['Efficiency', '98.2%', 'Under Panel and inverter records'], ['Loss between unlike panels', '0.4%', 'Against 1.0% with a central inverter'], ['Price', 'US$0.069/W', 'Counted on the grid side']],
    faq: [['String or central inverters for a large farm?', 'At Merredin they tie: 0.6% more energy with string inverters, and US$1.6 million more to build. Set Inverter to Try both and the tool compares them on your own land and prices.'],
      ['Do string inverters still need a station?', 'Yes. They put out about 800 V, which would lose too much over a kilometre of cable. A transformer station gathers about 20 of them and steps the voltage up to 33 kV.'],
      ['Does each one appear on the drawings?', 'Yes. The plan and the DXF show every string inverter at the end of its row, on a layer of its own.']]
  },
  transformer: {
    lead: 'Gathers the string inverters around it and steps their voltage up to 33 kV.',
    what: ['A farm with string inverters makes its alternating current out among the tables, at about 800 V. That voltage cannot travel far. The transformer station stands in the middle of its block, gathers 20 or so inverters and raises the voltage to 33 kV for the run to the grid.',
      'It is the same idea as a central inverter station without the inverter: a transformer and a switch on a pad, one for each 5 MVA.',
      'When you pick String under Technology, the tool places these in place of the central stations, on the same ground.'],
    plan: 'A 5 MVA station on its 28 × 16 m pad, between the rows', place: 'Between two rows, looking north, on a level pad',
    set: [['Rating', '5 MVA', 'One for each 5 MW of grid connection'], ['Pad', '28 × 16 m', 'Tables keep off it'], ['Level', 'So cut equals fill', 'Type a level and the soil follows it'], ['Cable voltage', '33 kV', 'Of the circuits it joins, for the whole farm']],
    faq: [['How is it different from a central inverter station?', 'The inverter is missing. Alternating current arrives from the string inverters, so the station only changes the voltage and switches the circuit.'],
      ['How many inverters feed one station?', 'Twenty of 250 kW fill a 5 MVA station. Change the size of a string inverter or of a station and the numbers follow.'],
      ['Can a farm mix the two?', 'Place a transformer station by hand in a farm with central inverters, and the tables near it join it. The energy is worked out with the inverter chosen for the farm.']]
  },
  battery: {
    lead: 'Shares a station’s inverter, and stores power the inverter would have to waste.',
    what: ['This battery stands beside an inverter station and joins it on the direct current side, so it needs no inverter of its own. Around noon, when the panels make more than the inverter can pass, the extra goes into the battery and not to waste.',
      'It gives back 87% of what goes in. After sunset it can use the whole inverter, because the panels no longer do.',
      'The tool runs it hour by hour through the year. It charges when power is cheap or would be lost and sells when the price is highest, and never for less than the round trip costs.'],
    plan: '20 MWh beside a station', place: 'Beside its station, looking north, on a pad of its own',
    set: [['Power', '5 MW', 'How fast it fills and empties'], ['Energy', '20 MWh', 'Power times hours: 5 MW for 4 h'], ['Price', 'US$241/kWh and US$372/kW', 'Under Money, Build prices'], ['Round trip', '87%', 'Of the energy that goes in, what comes out'], ['New cells', 'Year 15', 'At 80% of the energy price']],
    faq: [['When is a battery worth it on a solar farm?', 'When the evening price is well above the daytime one. At Merredin, with US$60 a MWh by day, 25 MW and 100 MWh start to pay for themselves a little above US$200 in the evening. With one flat price they add US$54 million to the net present cost.'],
      ['Is it better beside the inverters or at the grid?', 'Beside the inverters it saves an inverter and catches what they would waste. At the grid it can be bought, fenced and serviced as one yard. Set Beside to Try both and the tool compares the two.'],
      ['Can the tool choose the size?', 'Yes. Set Battery to Best size and it tries powers and hours with every layout. When none pays, the answer is no battery.']]
  },
  yard: {
    lead: 'A battery with its own inverters on one pad beside the grid connection.',
    what: ['A battery yard stands at the grid connection and works on the alternating current side. It has its own inverters and transformers, so it can run while the farm’s inverters are full.',
      'It gives back 85% of what goes in, a little less than a battery beside the stations, because the power passes through two more conversions. It shares the limit of the grid connection with the panels: it fills when the farm is over the limit and empties when there is room.',
      'The pad follows the energy, about 15 m² for each MWh with room between the containers for a truck and for fire separation.'],
    plan: '100 MWh beside the grid connection', place: 'Beside the grid connection, looking north',
    set: [['Power', '25 MW', 'How fast it fills and empties'], ['Energy', '100 MWh', 'Power times hours: 25 MW for 4 h'], ['Price', 'US$241/kWh and US$372/kW', 'Under Money, Build prices'], ['Round trip', '85%', 'Of the energy that goes in, what comes out'], ['Upkeep', '4% of its price', 'Each year, with new cells in year 15']],
    faq: [['How much land does a battery yard need?', '100 MWh takes about 1,500 m², a pad of 47 × 32 m. That is less than 0.1% of the land of a 100 MW solar farm.'],
      ['Can it charge from the grid?', 'The tool charges it from the farm’s own power only. A yard that buys from the grid at night is a trading business of its own, with prices the tool doesn’t model.'],
      ['Which is dearer, the power or the energy?', 'The energy, for any battery longer than about an hour and a half. For 25 MW and 100 MWh the energy costs US$24 million and the power US$9 million.']]
  },
  grid: {
    lead: 'Where the farm meets the network. Every circuit ends here, and its limit sets the size of the farm.',
    what: ['The grid connection is the substation at the edge of the site, or a point in an existing one. A transformer raises the farm’s 33 kV to the voltage of the line, and gantries carry the conductors out.',
      'Place it inside the land, on the boundary or outside it. The tool starts the cable there, so its place decides the length: moving it from the north fence to the south at Merredin adds 1.9 km of cable.',
      'Its limit in MW is the most the farm may send in any hour. The tool checks all 8,760 of them and counts what is held back.'],
    plan: 'A 60 × 40 m yard at the boundary', place: 'At the edge of the farm, looking north, with the line it feeds',
    set: [['Limit', '100 MW', 'The most the farm may send, in any hour'], ['Voltage', '132 kV', 'Printed on the drawings'], ['Pad', '60 × 40 m', 'Tables keep off it'], ['Level', 'So cut equals fill', 'Type a level and the soil follows it'], ['Price', 'US$0', 'The network’s own quote goes under Money, Build prices']],
    faq: [['Why is the grid connection free in the example?', 'Because its price depends on the network and the distance, from a few million dollars to more than the panels. The tool leaves it out until you type it, and the results say so. It is the same for every layout, so it does not change which one is best.'],
      ['Should the panels match the grid limit?', 'No. The best farm has more MW of panels than of grid, about 1.2 to 1 at Merredin, because panels seldom reach their label. The tool searches the ratio.'],
      ['Can the connection stand outside my land?', 'Yes. The tool runs the last piece of cable straight to it from the nearest way out. That stretch crosses somebody else’s land, so check the route.']]
  },
  switching: {
    lead: 'Gathers the circuits inside the farm, so that one feeder goes on to the grid.',
    what: ['A switching station is a small building with a row of 33 kV switchgear. The circuits from the inverter stations end here, and one large feeder leaves for the grid connection.',
      'It earns its place when the connection is far from the farm. Without it, every circuit runs the whole way on its own cable. With it, that distance is covered once.',
      'It also gives a place to shut one circuit for work while the others run.'],
    plan: 'A 20 × 12 m yard where the circuits meet', place: 'Among the rows, looking north, with the circuits it gathers',
    set: [['Width and length', '20 × 12 m', 'Tables keep off it'], ['Level', 'So cut equals fill', 'Type a level and the soil follows it'], ['Feeder', 'US$300/m', 'The cable from here to the grid, under Stations and cable'], ['Place', 'By hand', 'Optimise does not add one, and keeps yours']],
    faq: [['When do I need a switching station?', 'When the grid connection is a kilometre or more beyond the farm and several circuits would run there side by side. Drop one near the edge of the farm and compare the cable length and the cost before and after.'],
      ['How is it different from the grid connection?', 'It has no large transformer. Power comes in and leaves at 33 kV, and the voltage goes up at the grid connection.'],
      ['Can a farm have two?', 'The tool takes one. Every circuit ends there.']]
  },
  cable: {
    lead: 'The 33 kV cable in a trench that joins the inverter stations to each other and to the grid.',
    what: ['Stations are joined in chains, called circuits. Each cable carries its own station and every station further out, so the load grows towards the grid. The tool gives each stretch the smallest of three sizes that can carry it.',
      'It routes the cable along the gaps between rows and round kept-clear ground, and joins the stations so that the farm needs the least cable. A circuit stops at 30 MW, the limit of the largest size, so a 100 MW farm needs four.',
      'Draw one by hand to join two stations your own way. The tool keeps your route and works out the rest around it.'],
    plan: 'A circuit in the gap between rows', place: 'In its trench between two rows, looking north',
    set: [['95 mm²', 'Up to 11 MW, US$70/m', 'The outer end of a circuit'], ['240 mm²', 'Up to 19 MW, US$100/m', 'Its middle'], ['500 mm²', 'Up to 30 MW, US$145/m', 'The last stretch to the grid'], ['Circuit limit', '30 MW', 'Six stations of 5 MW'], ['Cable voltage', '33 kV', 'For every circuit on the farm']],
    faq: [['How much medium voltage cable does a solar farm need?', 'The example farm of 100 MW uses 12.0 km, about 120 m for each MW. Long thin sites and a connection in a corner need more. Read the figure as within 20 to 30%, because the trench that is dug goes round things no map shows.'],
      ['Are the cables between the tables counted?', 'Yes, as a price for each watt and not as a drawing. The low voltage cable goes up as rows move apart, which is one of the reasons to keep them close.'],
      ['Why does the cable not take the shortest line?', 'It keeps to the gaps between rows, where a trench can be dug without moving posts, and off the ground you marked. Draw it by hand if you know a better way.']]
  },
  road: {
    lead: 'A gravel road for trucks and cranes. Draw it, and the tables keep off it.',
    what: ['The tool leaves a way through the farm by itself: a 4 m gap between the two tables of a row, 8 m between pairs, and 6 m more after every 28 rows. Those need no drawing.',
      'Draw an access road where the trucks come in, or where a crane has to reach a transformer. Tables move aside, and the MW and the cable are worked out again.',
      'With cut and fill on, the Road strip tool under Draw goes further. It gives the road a steepest climb and grades the ground under it.'],
    plan: 'A 5 m road across the rows', place: 'Between two rows, looking north',
    set: [['Width', '5 m', 'Of the running surface'], ['Cost', 'US$0', 'Goes into the build cost as you type it'], ['Road between pairs', '8 m', 'The gap the tool leaves by itself, under Table and rows'], ['Extra road after a block', '6 m', 'After every 28 rows']],
    faq: [['How wide should an access road be on a solar farm?', 'About 4 to 6 m for trucks, and more in the bends. The delivery of the grid transformer usually decides it, so ask for its truck before you settle.'],
      ['Does the road cost anything in the tool?', 'Only what you type. Gravel roads differ too much with the soil and the distance to a quarry to guess.'],
      ['Can a road leave the boundary?', 'You can draw it there, and Checks points it out. The land outside belongs to somebody else, so the tool counts none of it.']]
  },
  fence: {
    lead: 'A security fence that follows the boundary at the distance you set, with one gate.',
    what: ['The fence is drawn once for the whole farm. It follows the boundary at a set distance inside it and leaves a gate, and its length and gate go on the drawings.',
      'The strip along the boundary is kept clear of tables already, 15 m by default. That leaves room for the fence, a track for a patrol car and a firebreak, so the fence takes no MW away.',
      'Sizes on this page are for a common chain mesh fence. The insurer or the network may ask for another.'],
    plan: 'The fence 3 m inside the boundary', place: 'Between the boundary and the first row, looking north',
    set: [['Inside the boundary', '3 m', 'How far the fence stands back'], ['Gate', '6 m', 'The width of the opening'], ['Cost', 'US$0', 'Goes into the build cost as you type it'], ['Clear of the boundary', '15 m', 'The strip without tables, under Limits on the ground']],
    faq: [['How far from the fence should the panels be?', 'The tool keeps 15 m from the boundary, which leaves about 12 m inside a fence that stands 3 m back. Fire services often ask for a break of 10 m or more, and some councils ask for a screen of trees as well.'],
      ['How long is the fence of a 100 MW farm?', 'For the example farm, about 11 km, because its land is long and notched. A square site of the same area needs 8 km.'],
      ['Does the fence shade the panels?', 'Not at this distance. A fence of 2.1 m throws a 12 m shadow when the sun is 10° up, and mesh lets most of the light through.']]
  },
  weather: {
    lead: 'A mast and sensors that measure sunlight, wind and heat, so the farm’s output can be judged against its weather.',
    what: ['A weather station tells a farm that makes too little from a year with too little sun. It measures sunlight on flat ground and in the plane of the panels, wind, air temperature and the heat of the panels themselves.',
      'Place it where nothing shades it and where a car can reach it. The tables keep off its plot.',
      'One that has stood on the site for a year is worth more than any satellite. Load its record as Your own sunlight, and the energy is worked out from it.'],
    plan: 'A 10 × 10 m plot among the rows', place: 'On its own plot, looking north, clear of the shadow of the rows',
    set: [['Width and length', '10 × 10 m', 'Tables keep off it'], ['Cost', 'US$0', 'Goes into the build cost as you type it'], ['Your own sunlight', 'None', 'A record of 5 minutes to an hour, under Weather and heights']],
    faq: [['How many weather stations does a solar farm need?', 'IEC 61724-1, the standard for monitoring solar farms, sets the number of sensors by the size of the farm. One of 100 MW needs several, spread over the site, because clouds do not cover it evenly.'],
      ['Does my own sunlight record change the energy?', 'Yes, and it is the best thing you can add. The satellite square is about 100 km wide, fair for the total of a year and poor for a single day or hour.'],
      ['Which file can I load?', 'A CSV with a time and a sunlight column in W/m², at steps of 5 minutes to an hour. Say if the sensor lay flat or in the plane of the panels. Days that are missing are filled from the open record.']]
  }
};
