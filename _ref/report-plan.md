# Plan: a downloadable PDF report for the Engineering and Finance tools

Second version, after Adjie's review, and built: every tool in part B has its report. How a report is written,
changed and checked is in `_ref/report-guide.md`; where the two differ, the guide is newer.

Contents: A. what every report shares · B. the content, tool by tool · C. the button and the dialog ·
D. how it is built · E. how it is judged and checked · F. decisions.

---

## A. What every report shares

### A1. The page

- A4, always the light theme, whatever theme the reader is on. **No length target**: a report is as long
  as its content, and two tools need not be alike.
- **Page 1 is a cover**: the A mark, the study's title, what it covers, the tool, the date and time, the
  address, and the contents with page numbers.
- **Every section starts on a new page.** Inside a section a heading never stands apart from what it
  introduces, a figure stays with the sentence that brings it in, and a short table is never split. A table of
  more than eleven years (eight, where the figures are long) carries on in even parts under the same number.
- A section whose last page would hold only a line or two is set a little closer, so that the page is not needed.
- Body text is 9.9 pt. The figures of a table line up digit under digit, and a unit such as 25 m/s is never
  split across two lines.
- **Header**, every page but the cover: the study's title on the left, date and time of download on the right.
- **Footer**, every page: the tool's address on the left, `page / total` on the right.
- Date and time: `Wednesday, 23 December 2026, 20:53:07 (GMT+8)`, on the reader's own clock.
- File name: `capacity-expansion-planner-report-20261223-2053.pdf`.
- Figures, tables and equations are numbered, so the text can point at them.

### A2. The six sections

| # | Section | What it holds |
| --- | --- | --- |
| 1 | Executive Summary | The study as a short account (A3) |
| 2 | Methodology | "How the numbers work" from the guide, reworded for a report, with its main formulas and their symbols. No field tables, no worked example, no "What moves it most" |
| 3 | Assumptions | An introductory sentence, then the lines of "What this assumes" for this very run, reworded and grouped. Nothing about the engine: no run time, no solver or library name, no source repository, no hardware, no tolerance |
| 4 | Input Data | An introductory sentence, then the reader's inputs in grouped tables with units. Only inputs that count in this run: a feature that is off is not listed |
| 5 | Results | An introductory sentence, a strip of key figures, then each figure with its insights under it and its table |
| 6 | Disclaimer | The text in A6 |

### A3. The Executive Summary

It is written to be enjoyed by someone who has not seen the tool, and it reads as one account. Each
paragraph has one job:

1. **The situation and the question.** Who or what is studied, what is about to change for them, and what
   the study sets out to answer.
2. **The answer**, in a sentence, then the one or two facts that make it understandable.
3. **What it means or changes.** The trade-off, the turning point or the runner-up.
4. **What it costs or is worth**, where the first three have not said so.
5. **How to read it.** The one or two simplifications that matter most, and where the detail is.

Rules:

- A paragraph opens by linking to the one before it, and an opening or a bridge always carries a fact of
  this run. A sentence that could be taken out without losing anything is filler and is not written.
- At most two or three figures a paragraph, rounded the way people say them (about 4,400 MW, a third,
  $4.8 billion). Section 5 gives them in full.
- A paragraph whose subject is absent from this run is left out, and its bridge with it.

### A4. Voice

- Third person: "the study", "the plan", "the $640,000 loan". Never "you" or "your".
- Only the option in use is described: an economic dispatch says nothing about unit commitment.
- The words follow `adjie-writing-style` (its blog original included), and verbs agree with whatever a
  reader has named their plant, loan or asset.

### A5. Insights under a figure

Two to four sentences a figure, written by rules from the very series drawn in it:

- where a series starts and ends, its highest and lowest point and when;
- where two series cross, and which leads after that;
- the largest share, and how it changes from first to last;
- how long something stays above or below a limit.

Every number in an insight is a point, a sum or a difference of what the figure draws. No cause the
model does not hold, no forecast, no recommendation. Ties, single series and flat lines have wording
of their own.

**Long tables** keep the rows that matter (rule named per tool in B) and say how many are left out. The
full table stays in the tool's `⬇ CSV`.

### A6. Disclaimer page

> This report was generated automatically from tool.adjiebrotots.com/{tool} on {DDDD, D MMMM YYYY,
> HH:mm:ss (GMT+X)}. It has not been reviewed by the creator of the tool.
>
> The results follow from the inputs in section 4 and from the simplified model in sections 2 and 3.
> The tool and this report are free and provided as is. They are general information and not
> {financial, investment, tax, credit, legal, property / engineering} advice.
>
> {The part for this tool, below.}
>
> To the maximum extent the law allows, Adjie Brotosukmono, the creator of the tool, takes no
> responsibility and accepts no liability for the results shown by the tool or this report, or for any
> loss from relying on them. The person who generated this report is solely responsible for checking its
> inputs and results, and for any decision made with it.
>
> Rights that the law does not allow to be excluded, including under the Australian Consumer Law, are
> not affected. Full terms: tool.adjiebrotots.com/disclaimer.

| Tools | The part for this tool |
| --- | --- |
| Capacity Expansion, Dynamic Line Rating, ED/UC, Load Flow, Transmission Line Router | Indicative results from a simplified model. Not a substitute for a validated study tool, official market or network data, or a qualified engineer's judgement. Not to be used alone for any design, operating, safety, trading, investment or policy decision |
| Substation Designer: lightning | A concept check of the layout by a simplified model, not a substitute for a shielding study in a validated program or a qualified engineer. No shielding stops every stroke |
| Substation Designer: fact sheet | A concept: sizes, heights and looks change with the equipment bought and the detailed design. Not a commitment to what will be built, a survey, a safety assessment or a planning application |
| Substation Designer: schedule | For planning at the concept stage. Not a bill of quantities for a tender, an order or construction |
| Wind Farm Site Optimiser: energy yield | A concept on open data. Not an energy yield assessment for a lender, a buyer of the energy or a permit, and not a substitute for wind measured on the site or a qualified engineer |
| Cable Designer & Simulator | A simplified model of a cross-section, for study and comparison. Not a substitute for the cable's data sheet, a validated program or a qualified engineer |
| Borrowing Capacity | An estimate, not a credit assessment, a pre-approval or an offer of finance. Only a lender can say what it will lend |
| DCA Scenario Explorer, Portfolio | Past performance is not a reliable indicator of future performance. Prices come from Yahoo Finance, or Stooq as a fallback, and may be delayed, incomplete or wrong. A simulated asset is one random path |
| Global Income Tax, Pisah vs Gabung | Tax rules change and differ by country. The estimate is not a tax return or a tax agent's advice |
| Finance vs Cash, Financial Freedom, Rent vs Own | An estimate under the assumptions in section 3. A projection is not a prediction |
| Valuate Everything | A fair price here is what similar listings ask, not a professional valuation |

`disclaimer/` (and its Indonesian page) gains one line saying that reports are covered, and its
Engineering note gains the Dynamic Line Rating Simulator and the Transmission Line Optimal Router,
which it does not name today.

---

## B. Content, tool by tool

The summaries below are models of the voice, written from each tool's own Quick Start. The program builds
its own from the run in hand, under A3.

### 1. Capacity Expansion Planner (built)

1. **Executive Summary.** As the program writes it today for Growing grid: "This study plans a growing power
   system that loses its main source of energy along the way. Peak demand rises from 1,000 MW in 2026 to
   about 1,800 MW by 2046, while Coal, which supplies 73% of generation at the start, leaves service in
   2036. The question is what to build, how much of it and when, so that demand is met at the lowest total
   cost to 2050." Then the answer (with any demand it leaves unserved), what it changes in energy and CO₂, what it
   costs and when that moves, and the simplification that matters most for this plan: how far it
   leans on sun and wind, given average days. A plan without them names the single-point grid and the
   missing reserve instead.
2. **Methodology.** The least-cost plan (the total, then the cost of one year) · What every plan must respect (balance, availability,
   capacity carried over between years, storage, and build limits, unit sizes and net zero only when in
   use) · A year in a few typical days (weights) · Money across the years (yearly amount, discount factor,
   present cost and levelised cost).
3. **Assumptions.** Years and money · Demand · Generation and storage · The system as a whole. Left out:
   the solar panel and wind turbine conversion chain, and the first-payment timing of the yearly amounts.
   Where typical days stand for different numbers of days, the section says that storage can give back more
   than its efficiency implies.
4. **Input Data.** Every input as it was typed. Demand and planning years (an edited load profile hour by
   hour) · Policy and economics · Plant in service today · Technologies
   that can be built (cost, then performance and limits) · Where the solar and wind data come from · Weather
   within a week, where it varies.
5. **Results.**
   - Key figures: present cost, levelised cost, generation without CO₂, new capacity.
   - Capacity: Figure 1, then capacity added and retired, and capacity in service.
   - Energy: Figure 2, who leads and when that changes, and energy by source. Where solar and wind are
     curtailed in the same hour, which of them is cut makes no difference to the cost, so two close leaders
     are given together.
     The text says when storage gives back more over the year than it takes in.
   - Typical days: the first and the last decision year side by side in Figures 3 and 4, read at the hour of
     highest demand (where several days share it, the one with the least sun and wind), with the hours storage fills and empties and what is curtailed.
   - Cost: Figure 5, how much of the change is growth and how much dearer energy, the largest move from one
     decision year to the next, and what the money pays for.
   - The decision years side by side: emissions, and firm plant against the peak.
   - A one-year study has no energy figure and its tables merge.

### 2. Dynamic Line Rating Simulator

1. **Executive Summary.** "The 22.8 km line from Picton Substation to Kemerton Terminal is operated to a
   fixed limit of 515 A, set for a hot, still day. Most days are neither. This study asks how much current
   the line could have carried in each of the 8,760 hours of 2025, given the weather it stood in. / In
   nearly every hour, the answer is more than the fixed limit: about 1,100 A in the middle hour of the year,
   a little over twice the static rating. That extra room is not there every hour, though, and a limit that
   can be counted on is lower, at about 750 A. / For 12 hours the weather was harsher than the fixed limit
   assumes. The worst of them came on 10 December at 13:00, when the line could carry about 400 A." Then how
   far the second standard agrees, and that the weather is that of a 50 km cell and not of the span.
2. **Methodology.** The heat balance and its rating formula, how weather enters it, how static, dynamic
   and firm ratings differ, and the standard in use (both, when both are chosen: where they part on
   convection and clear-sky sun). With a load: how the conductor temperature is found.
3. **Assumptions.** Kept: line bearing and wind angle, weather source and its 50 km cell, wind factor,
   solar heating, conductor limits, elevation, steady state each hour, static weather. Left out: the
   straight-line resistance fit and the minute-by-minute stepping.
4. **Input Data.** Line and weather (both ends, length, bearing, source, period, time zone) · Conductor
   (type, diameter, resistances, conductors a phase, maximum temperature, absorptivity, emissivity) ·
   Load, when there is one · Method and static weather.
5. **Results.**
   - Key figures: static, median and firm rating, hours below static; with a load, hottest conductor,
     hours over the maximum and lowest headroom.
   - Figure 1, Rating duration curve: rating met in 95%, 50% and 5% of hours, where the curve meets the
     static line, the gap between the two standards.
   - Figure 2, Rating over time: lowest and highest day, the days that dip under static.
   - Figure 3, Conductor temperature (only with a load): hottest day against the maximum.
   - Figure 4, Weather: wind speed, the period's lowest and highest.
   - Table: by month, with the best and weakest month named.
   - The line's map is not printed: its background tiles cannot be exported. Both ends are given as
     coordinates.

### 3. ED/UC Simulator

1. **Executive Summary.** "PJM 5-bus is a small network of five generators serving three loads. This study
   asks which of them should run in each of 24 hours, so that a demand that peaks at 1,000 MW is met at the
   lowest cost. / Running it that way costs about $268,000 over the day. The cheapest units run first, but
   the network does not let them all through: line D-E is at its limit for 18 of the 24 hours, and dearer
   plant has to run on the far side of it. / That is why the price depends on where power is used. It
   averages about $28 a megawatt-hour, and across buses and hours it goes from $10 to $40."
2. **Methodology.** Least operating cost over the whole horizon, with bus balance, DC power flow, branch
   limits and output limits; commitment and ramp rules only when they are used, and how a nodal price is
   found. Which engine solved it is left out.
3. **Assumptions.** Kept: hourly steps, lossless DC power flow, units on or committed, prices as the cost
   of one more MW, load shedding value, no reserve and perfect forecasts, storage losses. Left out:
   optimality gap and time limit. A run that stopped before the best answer was proven says so in section 1,
   since that bears on the result.
4. **Input Data.** Units (kind, bus, rating, minimum, marginal cost; start-up, no-load, up and down times
   and ramps when committed) · Loads (bus, peak, profile) · Branches (from, to, reactance, rating) ·
   Storage and HVDC links when there are any · Dispatch settings.
5. **Results.**
   - Key figures: operating cost, average price, units running, congestion.
   - Figure 1, Single-line diagram at the peak-demand hour: the fullest branch, the dearest and cheapest bus.
   - Figure 2, Dispatch: largest supplier and its share, demand peak and trough, curtailed or shed hours.
   - Figure 3, Nodal prices: highest and lowest and when, the hours in which the buses part.
   - Figure 4, Unit commitment (only when units are committed): starts, units on all day, units never on.
   - Figure 5, Storage (only with storage): hours charging and discharging, highest state of charge.
   - Tables: units, buses, branches. Hours: every hour for a day, one row a day beyond that.

### 4. Load Flow Simulator

1. **Executive Summary.** "This study takes one operating moment of WSCC 9-bus, a network of nine buses
   supplied by three generators, and asks how the power flows through it and whether anything is pushed past
   its limits. / Nothing is. Every voltage and every loading stays within the limits set. The tightest point
   is transformer T2, which carries 85% of its rating, while every other branch has more room. / Voltages
   stay close to nominal, lowest at Bus 5 and highest at Bus 1. Moving the power costs 4.6 MW in losses,
   about 1.5% of what is supplied." A run with violations names the worst first, and a run that did not
   converge has no report.
2. **Methodology.** AC: power balance at each bus, the mismatch and the Newton-Raphson step, slack, PV
   and PQ buses, distributed slack when it is on. DC: the linear flow and what it leaves out.
3. **Assumptions.** Kept: balanced three-phase steady state, constant power loads, no generator reactive
   limits, which unit is the slack, the limits checked against. Left out: tolerance, iteration cap,
   starting guess and the 1 MVA per-unit base.
4. **Input Data.** Buses · Lines · Transformers · Generators and grids · Loads · Shunts, storage and HVDC
   links when there are any · Method and limits.
5. **Results.**
   - Key figures: convergence, losses, voltage range, highest loading.
   - Figure 1, Single-line diagram with flows and voltages: where power comes from and goes to, the most
     loaded branches, the lowest and highest bus.
   - Limits check: each voltage and loading outside its limit, or one sentence that there is none.
   - Tables: buses, branches, devices. Past 30 rows: those outside or nearest their limits first.

### 5. Transmission Line Optimal Router

1. **Executive Summary.** "Picton Substation and Kemerton Terminal stand 22.8 km apart, with towns, reserves
   and water between them. This study looks for the path of a new line that costs the least, while staying
   clear of the land to be avoided. / The path it finds is 24 km long, only about 5% more than the straight
   line. The detour is what keeps the line off nearly 8 km of land to avoid that the straight line would
   have crossed. / It is estimated at about $28 million. Most of that is the line itself, and its 12 angle
   points, the sharpest at 46°, account for the rest of the difference." Then that towers are not placed and
   that the land comes from map data. With the towers on: how many, how far apart, how many limits are broken, and
   that 30 m elevation suits their number and cost, not their final heights.
2. **Methodology.** The cost of a metre (land factor, terrain factor, easement), how the map becomes a
   grid of costs, the search for the cheapest path, and how the path becomes spans and angle points. With the
   towers on, how they are placed: clearance, tension and ruling span, wind and weight span, the split of the
   building cost, and the joint search only when this run needed it.
3. **Assumptions.** Kept: construction and easement cost, what is avoided and with what clearance, angle
   point cost, corridor and cell size, land use source, slope factors, towers not placed. With the
   towers on: the elevation, the planning defaults while untouched, where no tower stands, what is left to the design. Left out: the
   cell count, the 16 neighbours and where the land data is stored.
4. **Input Data.** Ends and corridor · Costs · Land types (factor, price, avoided, gap) · Slope classes. With
   the towers on: Towers and conductor.
5. **Results.**
   - Key figures: cost, route length, avoided land bypassed, angle points.
   - Figure 1, Route map: OpenStreetMap's map of the whole surroundings, with the edge of the search corridor
     outlined, the land coloured inside it, the route, the straight line, scale and north. Then where the route
     leaves the straight line. Credited to OpenStreetMap contributors and AWS Terrain Tiles. Without the tiles it
     is drawn on a plain field and the sentence does not name the map.
   - Figure 2, Location: the country in its part of the world, the state or province in the country, and the route
     on it. A province too small to see in the whole country is shown closer, with a box on the first panel. Borders
     from Natural Earth, or BPS for Indonesia, each cited only where drawn (`borders/`, `_build/borders.mjs`). Left
     out where the route is at sea or the borders do not load.
   - Table 1, Cost breakdown by land: the land with the most length, the land with the most cost, what
     slope adds.
   - Table 2, Slope by ground.
   - With the towers on, before the costs: count, average span, lowest clearance and cost; the elevation map with the
     towers; the profile of the line in strips of about fifteen spans, five to a figure, at one scale; every broken limit in a table; the tower schedule in
     two halves. Past 160 towers the ordinary straight ones are left out and counted. The cost table has Wires and Towers
     in place of Construction and the angle points.
   - Without elevation no tower is placed, and the report says why.
   - Any avoided land the route still crosses is stated here and in section 1.

### 6. Borrowing Capacity Calculator

1. **Executive Summary.** "A two-applicant household in Perth earning $140,000 a year hopes to buy a
   $900,000 home. This study works out how much a lender would be likely to lend it, and which of the
   lender's rules decides that. / The answer is about $620,000, which leaves the purchase nearly $120,000
   short. What holds it back is serviceability, the monthly budget left after living costs and repayments at
   the assessed rate. / The deposit is close behind: it would stop the loan only about $18,000 higher.
   Raising one without the other would therefore change little. On these figures the highest price within
   reach is about $780,000."
2. **Methodology.** The lowest of four caps: serviceability, debt to income, loan to value, deposit.
   Counted income and tax, living costs against HEM, commitments, the assessment rate.
3. **Assumptions.** All eight lines kept, reworded.
4. **Input Data.** Income · Household · Debts (only those ticked) · Loan and lender policy · Purchase.
5. **Results.**
   - Key figures: capacity, binding constraint, maximum price, assessed repayment, NSR, UMI.
   - Figure 1, Capacity across the income range: the cap that binds at this income, the income at which
     another takes over, capacity at both ends of the range.
   - Tables: the four caps, serviceability build-up, monthly commitments, income shading (Detailed only).

### 7. DCA Scenario Explorer

1. **Executive Summary.** "Two savers each put away $500 a month for five years, one into S&P500 and the
   other into a risk-free account at 5%. This study asks what each would hold at the end of 2026, and how
   rough the way there was. / S&P500 ends ahead, at about $41,000 against $35,000, on the same $30,500 put
   in. / The lead was not there all along. It fell behind the risk-free account in {months}, and its value
   was below the money put in for {months}." The last paragraph says that prices are real, and past.
2. **Methodology.** Units bought, final value and ROI, the buy rule in use, how a simulated path is drawn
   (only when there is one), CAGR (TWR), CAGR (MWR), Sharpe and Sortino.
3. **Assumptions.** Kept: real or simulated prices, shared trading days, when an order fills, fees and
   tax, dividends, currency conversion, inflation when it is on. Left out: the seed, which goes to Input
   Data since it is what repeats the run.
4. **Input Data.** Assets (ticker or simulated, return, standard deviation) · Period, currency, fill,
   risk-free rate, seed · Scenarios (asset, style and its settings, amount, yearly increase).
5. **Results.**
   - Table 1, Summary: final value, topped up, ROI, trades, CAGR (TWR), CAGR (MWR), Sharpe, Sortino.
   - Figure 1, Portfolio Value Over Time: leader at the end, when it took the lead, highest value,
     time spent under the money put in.
   - Figure 2, Security Prices: start to end, highest and lowest and when.
   - Table 2, one row a year for each scenario. The list of every buy stays in the CSV.
   - After an Optimise run: the sweep's chart with the best, current and worst setting, in place of these.

### 7b. DCA Portfolio

Same sections, with these differences:

1. **Executive Summary.** "60/40 Balanced and 80/20 Growth receive the same money on the same days and
   differ only in how much of it goes into shares. This study asks which of the two mixes served its owner
   better. / 60/40 Balanced ends ahead, though by little: about $308,000 against $297,000, on $305,000 put
   in. / Both spent {months} below the money put in, and the mix with more shares fell further." Portfolio
   values are simulated or real as the run has them.
2. **Methodology.** Adds the method in use (Towards Weight, Constant Weight, Constant Allocation or Trend
   Following), rebalance timing, fees and idle cash.
4. **Input Data.** Adds target weights, contribution, schedule, method, fees and risk-free account.
5. **Results.** Figure 1, Portfolio Value · Figure 2, Composition, one for each portfolio: weights at the
   end against target, largest drift, cash held · Figure 3, Prices normalised to 100 · Table, one row a
   year for each portfolio, with interest and fees.

### 8. Finance vs Cash

1. **Executive Summary.** "A $50,000 purchase can be paid for in full today, or financed while the cash
   stays invested at 4.5% a year. This study compares paying cash with each of the loan offers at hand. /
   Paying cash comes out best. Every offer charges more than the money left invested earns, so none of them
   catches up. / The closest is 60mo Monthly @ 5%, which ends about $730 behind after five years. The
   difference is small next to the $6,500 of interest it pays, because the cash it leaves free keeps
   earning."
2. **Methodology.** Both paths from the same cash, Net Benefit as a formula, then Loan type calculation: the
   amount borrowed (and a fee inside it), the debt from one repayment to the next, the yearly rate turned into a
   rate per period, and a subsection (2.3.1, 2.3.2, …) for each loan type in the comparison and no other, which a
   sentence before them points to. A subsection is that type's card on
   `financingvscash/loan-types/` written for a study: how it works, its formulas, and every offer of that type
   put through them and drawn under its own name, what each repayment is made of beside the debt still owed, in the
   page's colours. No loan is made up as an example. A loan of a single payment has no figure. Its markets, Quick Starts, comparisons and advice stay
   on the page. The effective rate closes it.
3. **Assumptions.** Kept: starting cash and its return, same price either way, each offer scored at the
   end of its own term, future or today's money. Left out: the per-period rate conversion.
4. **Input Data.** Purchase · Loan offers, one column each (type, term, frequency, rate, down payment,
   fees) · Cash and rates.
5. **Results.**
   - Key figures: best strategy, effective rate, total interest, cash purchase wealth.
   - Figure 1, Ending Wealth Over Time: who leads and until when, the gap at the end of each term.
   - Figure 2, Loan Balance Over Time: when half of each loan is repaid.
   - Table 1, Scenario Comparison, in full. Table 2, repayments summed by year for each offer.
   - After an Optimise run: the sweep's chart with the best, current and worst setting.

### 9. Financial Freedom Calculator

1. **Executive Summary.** "A person of 30 saves $30,000 a year and plans to live on $60,000 a year once work
   is optional. This study asks at what age that becomes possible, for the goal of having the money last to
   the end of the plan. / It becomes possible at 46, in 2043, when the pot reaches about $1 million in
   today's money. / Stopping at 47, as planned, leaves a small margin of $64,000. It is a margin on the
   average path only: across the range of possible markets, the plan works in about half of them."
2. **Methodology.** Freedom age as the first age the investment reaches the pot needed, real return, the
   savings model in use, the pot for the goal in use, the range of outcomes, chance it works.
3. **Assumptions.** All six lines kept, with the explanation behind each (i) folded in where it changes
   a number.
4. **Input Data.** Ages · Money in and money out (or life stages) · Pension, when there is one ·
   Investment · Goal · Inflation and confidence.
5. **Results.**
   - Key figures: freedom age, pot needed, balance at the retirement age, chance it works, left at the end.
   - Figure 1, Path to freedom: where the two lines meet, the gap ten years before, the range of outcomes
     at that age.
   - Figure 2, Cashflows and balance: peak balance and its age, first year of withdrawals, balance at the end.
   - Table: every fifth year, plus the freedom and retirement ages.

### 10. Global Income Tax Calculator (English and Indonesian)

1. **Executive Summary.** "Two jobs pay the same number in two currencies: A$120,000 a year in Australia and
   S$120,000 a year in Singapore. This study asks which of them leaves more to live on once tax and
   compulsory contributions are taken, at the exchange rates of 23 December 2026. / The job in Singapore
   does, by about US$27,000 a year. / Part of that is the currency, since its pay is worth more to begin
   with. The rest is tax, which takes about a quarter of gross pay in Australia and less than a tenth in
   Singapore."
2. **Methodology.** Taxable income and take-home formulas, take-home to gross when it was used, then a
   short paragraph for each country in the comparison: tax year, bands, allowances and contributions
   applied. Countries not chosen are not mentioned.
3. **Assumptions.** All kept: tax year and residency of each job, exchange rate date, employment income only.
4. **Input Data.** One column a job: country and region, pay, gross or take-home, residency, household,
   details that count in that country.
5. **Results.**
   - Key figures: take-home of each job, tax and contributions as a share.
   - Table 1, Where the pay goes.
   - Figure 1, Take-home share across the pay range: share kept at this pay, where the lines cross, how
     fast each falls.
   - For each job, a Sankey diagram of a year of its pay in its own currency, then its breakdown line by line
     with the sources. Gross pay is on the left, take-home pay and every single tax and contribution on the
     right, and a group with several parts (income tax, social contributions, other deductions) stands between
     them. The insight under it is the largest single deduction, as a share of gross pay and of everything taken.
     Tax-free cash (Italy's cuneo fiscale bonus) comes in beside the gross pay. There is no diagram where nothing
     is taken, or where more is taken than the pay (a full year of flat contributions on almost no pay): the
     table's sentence says so.

### 11. PPh 21 Pisah vs Gabung (English and Indonesian)

1. **Executive Summary.** "A married couple may be taxed together (Gabung Harta) or apart (Pisah Harta). For
   a couple without dependants earning Rp 500 million a year, split equally, this study works out which
   costs less. / Together does, by nearly Rp 19 million a year. / The reason is the way the tax is worked
   out when they are apart: the two incomes are first added up and taxed as one, and the higher brackets
   then apply to both. The gap changes with income, and {the crossover, where there is one}."
2. **Methodology.** Net income and biaya jabatan, PTKP each way, the two tax formulas, the Pasal 17
   brackets, the legal basis (UU PPh Pasal 8).
3. **Assumptions.** Kept: salary income only, biaya jabatan, both ways and their PTKP. Moved to the note
   under Figure 1: the wife's share stays fixed across the chart.
4. **Input Data.** Household · Each spouse's salary and deductions · PTKP amounts · Tax brackets.
5. **Results.**
   - Key figures: tax each way, effective rates, saving.
   - Figure 1, Total tax by household salary: which way is lower at this salary, the gap at both ends.
   - Figure 2, Tax difference: the crossover salary, the largest saving and where it levels off.
   - Tables: summary at the current salary, detailed breakdown by salary.

### 12. Rent vs Own Home (English and Indonesian)

1. **Executive Summary.** "A household can buy an $800,000 home or rent one like it at $2,800 a month. Both
   start with the same cash and the same housing budget, and whatever is not spent is saved. This study
   follows the two paths over 30 years, in today's money. / Owning ends well ahead, with about $1.7 million
   against $540,000. / Renting leads only at the start, while the cost of buying is still being recovered.
   Owning passes it for good in year 3, and the gap widens from then on as the loan is paid down and the
   home grows in value."
2. **Methodology.** Net equity of each path, cash month by month, the loan and its repayment, home value,
   owning and renting costs, today's money. Rent-Then-Buy only when it is on.
3. **Assumptions.** All nine lines kept, shortened: automatic budget and cash, savings rate, growth of
   home and rent, today's money, loan, costs of each side, selling cost.
4. **Input Data.** Home and mortgage · Costs of owning · Rent and costs of renting · Growth, savings,
   inflation, budget and cash.
5. **Results.**
   - Key figures: lead at the end, breakeven year, starting cash, housing budget.
   - Figure 1, Net equity: the crossover year, the widest gap, each path at the end.
   - Figure 2, Accumulated cost: which path costs less and until when.
   - Table 1, Own, Rent and Rent-Then-Buy side by side at the horizon.
   - Table 2, cashflow every fifth year (cash, loan left, home value, net equity).

### 12b. Rent vs Own: Sensitivity (English and Indonesian)

1. **Executive Summary.** How many scenarios were compared, over how long, which leads on net equity by
   how much, and in how many of them owning ends ahead of renting.
2. **Methodology** and 3. **Assumptions.** As Rent vs Own, plus one budget and one starting cash shared by
   every scenario, and exchange rates when several currencies are on.
4. **Input Data.** Two tables, to stay light: inputs that are the same in every scenario, then only the
   rows that differ, one column a scenario. More than five scenarios continue on the next page.
5. **Results.** Table 1, Own, Rent and Own minus Rent for each scenario, best first · Figure 1, Net equity,
   every scenario: widest spread, breakeven year of each · Figure 2, Accumulated cost.

### 13. Valuate Everything

1. **Executive Summary.** "Two used Toyota Camry Hybrids are on offer, and 18 similar listings show what the
   market asks. This study uses those listings to work out what each car should cost for its age and
   mileage, and which is the better buy. / The better buy is the 2021 Ascent Sport with 52,771 km. It is
   offered for about $2,400 less than cars like it usually ask. / A price model is never exact. This one
   explains about two thirds of the differences between listings, and is typically out by about $1,900, so
   the saving is a little larger than the error."
2. **Methodology.** Listings lifted to today's money, the regression in use, fair price, gap and range,
   what R² and the typical error mean.
3. **Assumptions.** All five lines kept, reworded.
4. **Input Data.** Items to buy · Listings (up to 30 rows) · Current year, inflation, model.
5. **Results.**
   - Key figures: best value and its gap, fair price range, R², typical error.
   - Figure 1, Price model across the feature on screen: slope of the line, where each item sits against
     it, listings furthest from it.
   - Tables: items to buy, price model terms, listings against the model (largest misses first).

### 14. Substation Designer (three reports, built)

They stand in the builder's Export menu under Reports, beside the CSV of the schedule, and are made from the design
as it is drawn at the click. The facts and the pictures are worked out in `builder/js/report/`; `builder/report-*.js`
only write. A cover carries a 3D view of the design.

**Lightning Protection Report** (the six sections)

1. **Executive Summary.** "The substation has 1,072 m of busbar and overhead conductor in the open, in the 132 kV
   switchyard and the 33 kV switchyard. … The sphere reaches 422 m of the conductor, 39% of it, in 144 separate
   stretches. … For the 132 kV switchyard and the 33 kV switchyard, 24 m is too large. The largest strokes that their
   insulation stands, 3.8 and 0.9 kA, make spheres of 18.9 and 7.6 m, which reach 31% and 93% of their conductors."
2. **Methodology.** The rolling sphere with a drawing of its principle, the stroke behind the radius (IEEE 998: striking
   distance, allowable stroke, surge impedance with corona), what was tested.
3. **Assumptions.** One radius for all, centre lines, what counts as earthed, what is left out. A line only where the
   design has the thing (masts, buildings, lines, indoor switchgear).
4. **Input Data.** The sphere · each outdoor switchyard (LIWV, highest live part, thinnest conductor, length) · what holds the
   sphere up.
5. **Results.** Key figures · the plan with its shielded zones and what is reached in red · a section of each switchyard · the busbars
   and bays reached · the radius against each insulation · the share reached from 10 to 60 m · what one mast holds clear.
   A design with nothing live outdoors has no such report, and the button says so.
   Western Power and Horizon Power are cited while the radius is their 24 m.

**Substation Fact Sheet** (its own sections: The Substation in Brief, What It Will Look Like, What Sets It Apart, How It Works,
The Site and Its Surroundings). For technical readers who are not of the trade: no equation, and what a thing does is said where
it is shown, so there is no list of terms. A picture that is about something lights it up and darkens the rest a little: the whole
site once for each kind of thing on it, with the number it has on the side views and the plan, then up to six close-ups of what
other substations do differently. Those are picked by `builder/js/report/apart.js`, the least common first and always a type of
disconnector: centre break or pantograph, dead tank or live tank, the busbar arrangement, gas-insulated switchgear, line traps
and so on, each with a sentence or two worth knowing that is true of the kind wherever it is used. Then one bay from the side
with its parts, a transformer, the land, the oil, water, fire and noise measures the design has, and the clearances to the fence.
IEC 61936-1 or AS 2067 is cited while the clearances are its own. No claim about cost, dates, jobs, fields or noise levels: the
design does not hold them.

**Substation Schedule** (its own sections: Summary, Equipment and Works, Cables, Accepted Deviations, How the Quantities Are Made). The
rows of the CSV, group by group, with the plan and its bay tags, the cables through the trenches and the findings accepted with
their reasons. No source.

### 15. Cable Designer & Simulator (Cable Study Report, built)

It stands in the builder's Export menu under Reports and is made from the run on screen, so the button is off until the
layout is solved. The facts and the pictures are worked out in `builder/js/report/` (`input.js`, `drawn.js`);
`builder/report.js` only writes. The cover carries the temperature field.

1. **Executive Summary.** "A 132 kV circuit lies in the ground, 1 m deep. Each of its three cables has a copper conductor of
   630 mm², insulated with XLPE. … The circuit can carry 1,011 A continuously, or 231 MVA. It is stopped there by the conductor
   of phase B, which reaches its limit of 90 °C first. … The formulas of IEC 60287 give 1,010 A." What is asked follows the
   study: an ampacity, the temperatures of a given load, a day, an overload, a short circuit or the supports of open air set
   side by side. A crossing gets a paragraph, and a support of metal its loss.
2. **Methodology.** Losses · heat · current rating (only where an ampacity is asked) · the daily cycle, the overload, the short
   circuit, crossings (each only when it ran) · the support, in open air, where it has metal or stops the air · electric field ·
   IEC 60287, or the published formulas for a cable at sea.
3. **Assumptions.** Only what this layout rests on: one soil or its dry zone, the ground surface, wind and sun, the water, circuits
   out of service, how a given load, a day, an overload or a fault is read.
4. **Input Data.** With several designs, a table that sets them side by side, and one each for the data of the AC and the DC
   cables · each design with its layers cut back, in isometric view on a transparent ground (`cable3d.js`, the editor's own 3D
   model; the flat section where three.js or WebGL is missing), over the table of its layers · the circuits, the layout, the
   position of each cable · the surroundings, soil layers, components, crossings · the day, the overload or the fault.
5. **Results.** Key figures · the study that was asked for · what each circuit can carry and which conductor or jacket sets it ·
   temperatures · where the heat arises, resistances and loss factors · screens and sheaths · crossings, in 3D and the temperature
   under them in one figure with one scale of metres (`crossing3d.js`, the Crossing view's own from where it opens; flat, from above,
   where three.js or WebGL is missing; with crossings more than 40 m apart, around the one where a conductor is warmest) · beside IEC 60287, with
   its thermal resistances, and beside the formulas for the sea · how the ground moves the ampacity (by IEC 60287, where its
   formulas hold) · electric field · magnetic field · other metal and enclosed air.

Many cables and systems at once: every design, circuit and crossing has a name of its own (a blank one a number, a repeated
one "(2)"), more than eight cables are labelled circuit by circuit, and past three or four circuits what a list would say of
each goes into a table with one row a circuit. The runs under "Several cable designs and systems at once" in
`_ref/report-check/cable-study-report.mjs` hold it to that, up to all 19 designs in one layout.

Sources: IEC 60287-1-1 and 2-1 where their formulas are used, 60287-3-3 with a crossing, 60853-2 with an overload, 60949 with
a fault, 60364-5-52 with a solid tray or the supports compared, 60228 while a design keeps the resistance of that table, Morud and Simonsen and Cableizer for a cable at sea.
A run may lack: the standard (a tunnel, a cable that lies on the seabed), an ampacity (loads given), any current at all (a
circuit over its limit without a load), a metal screen, a magnetic field above the ground (in air).

### 16. Wind Farm Site Optimiser (Energy Yield Report, built)

It stands in the builder's Export menu and on the Sheets tab, and is off until there are turbines and wind. Every figure comes
from `builder/js/yield.js`, which the CSV beside it reads too; `builder/report-yield.js` only writes. The sections are its own:

1. **Summary.** "Collgar is a concept for a wind farm of 36 turbines at Merredin, Western Australia, 198 MW behind a grid
   connection of 200 MW. … The middle estimate, P50, is about 840 GWh a year. … Between the free wind and the meter, 16% of the
   energy is lost." P50, P75, P90 and the capacity factor as key figures, then a table that names the source behind each part.
2. **Wind.** The record, its years and height · the typed average and what it does to the record · a rose and the hours at each
   speed · a table by direction · how the wind rises with height · turbulence and the weight of the air.
3. **Turbine and Layout.** Power and thrust curves · a map · the closest pair, the closest home, road, cable, cut and fill, as on
   the drawings · the place of each turbine.
4. **Losses Step by Step.** Bars that shorten loss by loss and multiply to the final energy · both wake methods · the formulas.
5. **Energy of Each Turbine.** By direction, by turbine, and the battery where there is one.
6. **How Sure It Is.** The bell curve, 15% or the reader's own list of doubts added as squares, and the farms the method was
   held against (`builder/js/checked.js`, which `_audit/run.mjs` works out again).
7. **What It Cannot Do.** Lenders, hills, single years, survey, noise and wildlife, neighbours, profit.

Without a typed average speed there is a range of a third either way and no P50, P75 or P90, and the report says why. On hills or
near the sea with the open record alone there is no energy at all, only shares. The IEA test case uses its own wake rule, so the
formulas of the main method and the upper figure go.

Sources: NASA POWER, Mapterhorn, OpenStreetMap and the NREL curves only while their own data are in use, IEC 61400-12-1 where the
air is not standard, Bastankhah and Porté-Agel and TurbOPark while their formulas run, Lee and Fields with losses or a list of
doubts, and the published output of each farm in the two tables of checks.

---

## C. The button and the dialog

### C1. Where it sits

- **Tools with a run button**: `Download Report`, a plain link centred under it, in the panel's pinned
  bottom row.
- **Tools that answer live** (Borrowing Capacity, Global Income Tax, Pisah vs Gabung, Rent vs Own):
  `Download Report` at the bottom of `.ctrl-panel`. They keep answering live. No run button is added.
- **Rent vs Own Sensitivity**: `⬇ Report` beside `⬇ CSV`, in the same shape and in the primary colour.

### C2. When each one works

| State | Run button | Download Report |
| --- | --- | --- |
| No result yet | on | not shown |
| Running | off, with its progress words as today | off |
| Result on screen, inputs unchanged | off | on |
| An input changed | on, results dimmed as today | off |
| Changed back to exactly what was run | off | on |
| Failed for a reason outside the inputs (weather, prices or engine did not load) | on, to try again | off |
| No valid answer (infeasible, not converged, no route) | off until an input changes | not shown |

- In a tool that answers live, Download Report is on whenever there is a valid answer on screen.
- Ctrl+Enter follows the run button.
- What only changes how a result reads does not count as an input: chart metric, zoom, colours, a renamed
  scenario, today's money, Colour by, style template, day and night. The report takes today's money and
  the display currency as they are on screen.
- While a tool works its run button says `aria-busy`. Guides and checks wait on that, since "the run button
  is on" no longer means "it has finished".

### C3. The dialog

- The site's Saved dialog, the one after every download, open from the click with its ad below. One dialog
  from start to end: no card in the corner first.
- While the report is made it draws a page that fills with lines as the work moves, names the step (Reading the results, Drawing the
  figures, Laying out the pages) and shows a bar that follows the real progress.
- Close is off until the file has been handed to the browser, and so are Esc and a click outside. No time is
  added: the wait is the report's own. Where nothing has moved for a minute (a dead connection) Close comes on.
- Then "✓ Saved", with the file's name, its pages and size, and Download again in case the browser held the
  file back. The work is shown over the room these words take, so Close and the ad do not move under the
  pointer. A failure says so and offers Try again.
- It is announced to screen readers, and stays still for a reader who asked for less motion.

---

## D. How it is built

- **Nothing loads with the page but the button** (`report/button.css`, `report/button.js`). The report's
  code, words, formulas, fonts and the PDF library are fetched on the first click.
- **The PDF is laid out in the background**, in a Web Worker, so the page stays free. Where a browser
  refuses one, the same code runs on the page.
- **Files.**
  - `report/button.js`: the button's states, the work shown in the Saved dialog, the download.
  - `report/compose.js`: numbering, references, the sentence helpers and the disclaimer.
  - `report/pdf.js`: the page, header, footer, contents, tables and figures (pdfmake).
  - `report/fonts/`: DM Sans with the characters it lacks (Greek, ₂, currency signs) and digits of one
    width for the tables, made by `_ref/report-font.py`.
  - `<tool>/report.js`: that tool's words, tables and figures.
  - `<tool>/report-eq.json`: its formulas, drawn ahead of time as vectors into `report-eq.js` by
    `_ref/report-eq.mjs`, so no maths library is loaded.
- **Charts** are drawn afresh on a hidden stage, in the light theme, at one size and at full range. What
  is on the reader's screen is not touched.
- **Diagrams and the route map** go in as vectors. The PDF library paints a label's white outline over the
  label, so each label is drawn twice, outline first. A tall route map is fitted to one page.
- **Indonesian.** The Indonesian pages give an Indonesian report. Its words are written from the meaning
  and reviewed under `bahasa-indonesia`, never translated line by line.
- **Nothing saved changes.** No input, field name, Share link or AI link is renamed.

---

## E. How it is judged and checked

**The loop, for each tool.** (1) Make reports from every Quick Start and from unusual runs: one scenario
only, a tie, nothing to build, a failure, a very long name. (2) AI judges read the PDFs apart from one
another: one for the truth of every sentence against its table and figure, one for the language under the
writing skill, one for the layout. (3) Fix the program, never the one report. (4) Make them again and have
them judged again, until no judge finds a wrong statement or a broken page.

**The check**, `_ref/report-check.mjs <tool>`: presses the button on every Quick Start; nothing of the
report is loaded before the click; every number in sections 1 and 5 can be traced to the tool's own result;
no "you", no engine name, no unfilled word; header, footer, date and page count on every page; each section
starts on its own page; each row of C2 holds.

**Order of work.** (1) The shared parts and the Capacity Expansion Planner. (2) The other engineering
tools. (3) Finance tools with a run button. (4) Finance tools that answer live, and Sensitivity. (5) The
Indonesian reports.

---

## F. Decisions

1. The worked example and "What moves it most" are left out.
2. Assumptions about the engine are left out.
3. The time is `HH:mm:ss`.
4. No new run buttons: tools that answer live get Download Report at the bottom of `.ctrl-panel`.
5. Tools with an Indonesian page get an Indonesian report there.
