# Plan: a downloadable PDF report for the Engineering and Finance tools

Second version, after Adjie's review. The shared report maker and the Capacity Expansion Planner's report
are built from it; the other tools follow.

Contents: A. what every report shares · B. the content, tool by tool · C. the button and the loading card ·
D. how it is built · E. how it is judged and checked · F. decisions.

---

## A. What every report shares

### A1. The page

- A4, always the light theme, whatever theme the reader is on. **No length target**: a report is as long
  as its content, and two tools need not be alike.
- **Page 1 is a cover**: the A mark, the study's title, what it covers, the tool, the date and time, the
  address, and the contents with page numbers.
- **Every section starts on a new page.** Inside a section a heading never stands apart from what it
  introduces, and a short table is never split.
- **Header**, every page but the cover: tool name on the left, date and time of download on the right.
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
> HH:mm:ss (GMT+X)}. It has not been checked by its creator or by anyone else.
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

### 1. Capacity Expansion Planner

1. **Executive Summary.** "A capacity expansion study was carried out with Adjie Brotools' Capacity
   Expansion Planner. It covers a system with a peak demand of 1,000 MW in 2026, growing 3.0% a year,
   and considers new gas, solar, wind and battery capacity over five decision years to 2050. The
   least-cost plan builds 4,409 MW by 2046, led by Solar PV and Wind. Its present cost is $4.76 bn at
   2026 prices and a 7.0% discount rate, a levelised cost of $49.19/MWh. Clean energy reaches 86% in
   2046, and CO2 falls from 4.41 Mt in 2026 to 614 kt in 2046."
2. **Methodology.** Least-cost optimisation of building and running together, solved with PyPSA's
   multi-period formulation (PSA.js) and HiGHS. Formulas: objective, hourly balance, availability,
   storage, build limits and net zero. Then typical days and their weights, the discount factor, the
   yearly charge and the levelised cost.
3. **Assumptions.** Kept: decision years and what each stands for, typical days, demand profile, one
   copper-plate bus, prices and discount rate, annuity, solar and wind source with capacity factors,
   firm availability, storage losses, capital cost change, build limits, load shedding, no reserve
   margin. Left out: the solar panel and wind turbine conversion chain (tracker angle, cell temperature,
   shear, cut-in speed), and the first-payment timing of the annuity.
4. **Input Data.** Demand and planning years · Existing plants (MW, retirement year) · Technologies to
   build (capital cost and its yearly change, fixed and running cost, CO2, capacity factor or
   availability, life, earliest year, most in service) · Policy and economics (VoLL, carbon price,
   net-zero year, discount rate).
5. **Results.**
   - Key figures: present cost, LCOE, clean energy share, CO2 first and last year.
   - Figure 1, Capacity and when to build: total MW first to last year, the technology built most, the
     year with the largest build, what retires and when. Table: new build by decision year.
   - Figure 2, Energy by source: the leading source at the start and at the end, the year it changes.
   - Figure 3, Typical days, last decision year: what serves the peak hour, when storage charges and
     discharges.
   - Figure 4, Cost by year: the largest cost part, the dearest and cheapest year, LCOE first to last.
   - Table: results by decision year.

### 2. Dynamic Line Rating Simulator

1. **Executive Summary.** "A dynamic line rating study was carried out for the 22.8 km line from Picton
   Substation to Kemerton Terminal, with an LA-280 Hawk conductor at a maximum of 75 °C, over the 8,760
   hours of 2025. The dynamic rating is above the 515 A static rating in 99.9% of hours, at a median of
   1,097 A (+113%). The firm dynamic rating is 751 A, 46% above static. The line is below its static
   rating for 12 hours, the lowest being 397 A on 10 Dec 2025 at 13:00. By CIGRE TB 601 the static
   rating is 522 A and the median 1,151 A."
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

1. **Executive Summary.** "An economic dispatch was run on PJM 5-bus, a network of 5 buses, 6 branches,
   5 generators and 3 loads, over 24 hours from 01/01/2026 00:00. Meeting a peak demand of 1,000 MW costs
   $268,001 over the day. The average nodal price is $28.37/MWh, ranging from $10.00 to $39.94 across
   hours and buses. Line D-E is at its 240 MW limit for 18 of the 24 hours."
2. **Methodology.** Least operating cost over the whole horizon, with bus balance, DC power flow, branch
   limits and output limits; commitment and ramp rules only when they are used. The way it was solved
   (one of the four), and how a nodal price is found.
3. **Assumptions.** Kept: hourly steps, lossless DC power flow, units on or committed, prices as the cost
   of one more MW, load shedding value, no reserve and perfect forecasts, storage losses. Left out:
   optimality gap and time limit, unless the solve stopped at the limit, which is then stated here and
   in section 1.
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

1. **Executive Summary.** "An AC load flow study was carried out on WSCC 9-bus, a network of 9 buses, 9
   branches and 6 devices. It converged in 3 iterations. Losses are 4.64 MW, 1.5% of the 319.6 MW
   supplied. Voltages lie between 0.996 p.u. at Bus 5 and 1.040 p.u. at Bus 1. The most loaded branch
   is T2, at 85% of its 192.0 MVA. Every voltage and loading is within the limits set."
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

1. **Executive Summary.** "A least-cost route was searched between Picton Substation and Kemerton
   Terminal, 22.8 km apart, within 3 km either side of the straight line. The route is 24.04 km long,
   5.4% more than the straight line, and is estimated at $27.7M. It keeps clear of 7.9 km of avoided
   land that the straight line would cross, and has 12 angle points, the sharpest at 46°."
2. **Methodology.** The cost of a metre (land factor, terrain factor, easement), how the map becomes a
   grid of costs, the search for the cheapest path, and how the path becomes spans and angle points.
3. **Assumptions.** Kept: construction and easement cost, what is avoided and with what clearance, angle
   point cost, corridor and cell size, land use source, slope factors, towers not placed. Left out: the
   cell count, the 16 neighbours and where the land data is stored.
4. **Input Data.** Ends and corridor · Costs · Land types (factor, price, avoided, gap) · Slope classes.
5. **Results.**
   - Key figures: cost, route length, avoided land bypassed, angle points.
   - Figure 1, Route map (land, route, straight line, scale and north): where the route leaves the
     straight line, the land it uses most. Credited to OpenStreetMap contributors and AWS Terrain Tiles.
   - Table 1, Cost breakdown by land: the land with the most length, the land with the most cost, what
     slope adds.
   - Table 2, Slope by ground.
   - Any avoided land the route still crosses is stated here and in section 1.

### 6. Borrowing Capacity Calculator

1. **Executive Summary.** "A borrowing capacity assessment was carried out for a two-applicant household
   in Perth with an income of $140,000 a year and a $900,000 home. A lender would likely lend up to
   $621,783, which is $118,217 short of what the purchase needs. Serviceability is the binding
   constraint; the next limit, the deposit, is $18,217 above it. The largest price within reach is
   $781,783. The repayment is assessed at $4,958 a month at 8.90%, leaving $250 a month and an income
   cover of 1.03."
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

1. **Executive Summary.** "A dollar-cost averaging study compared S&P500 and Risk-Free 5% from 23 December
   2021 to 23 December 2026, with $500 a month in each. S&P500 ended highest at $40,950, $6,122 more than
   Risk-Free 5%. On $30,500 topped up, it returned 34.26% against 14.19%."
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

1. **Executive Summary.** "…compared 60/40 Balanced and 80/20 Growth… 60/40 Balanced ended highest at
   $307,898, $11,371 more than 80/20 Growth. On $305,000 topped up, the returns are 0.95% and −2.78%."
2. **Methodology.** Adds the method in use (Towards Weight, Constant Weight, Constant Allocation or Trend
   Following), rebalance timing, fees and idle cash.
4. **Input Data.** Adds target weights, contribution, schedule, method, fees and risk-free account.
5. **Results.** Figure 1, Portfolio Value · Figure 2, Composition, one for each portfolio: weights at the
   end against target, largest drift, cash held · Figure 3, Prices normalised to 100 · Table, one row a
   year for each portfolio, with interest and fees.

### 8. Finance vs Cash

1. **Executive Summary.** "A financing comparison was carried out for a $50,000 purchase with $50,000 of
   available cash earning 4.5% a year. Paying cash is the best strategy. The closest offer, 60mo Monthly
   @ 5%, ends $731 short after 5.0 years and pays $6,461 of interest; 36mo Monthly @ 7% ends $2,060 short
   after 3.0 years."
2. **Methodology.** Both paths from the same cash, Net Benefit as a formula, the effective rate, and the
   repayment formula of each loan type in the comparison only.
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

1. **Executive Summary.** "A financial freedom projection was carried out for a person aged 30, saving
   $30,000 a year and planning to spend $60,000 a year in retirement, for the Just Die goal. The plan
   reaches financial freedom at 46 years 4 months (April 2043), when the pot needed is $1.03m in today's
   money. Stopping at 47 works, with $64k more than needed and a 52% chance across possible futures."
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

1. **Executive Summary.** "Take-home pay was compared for two jobs: A$120,000 a year in Australia and
   S$120,000 a year in Singapore. The job in Singapore leaves the most: US$86,231 a year, US$27,020 more
   than Australia, at the exchange rates of 23 Dec 2026. Tax takes 24.1% of gross pay in Australia and
   6.5% in Singapore."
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
   - Tables 2 onwards, take-home breakdown for each job, line by line, with its sources.

### 11. PPh 21 Pisah vs Gabung (English and Indonesian)

1. **Executive Summary.** "The income tax (PPh 21) of a married couple without dependants was worked out
   both ways the law allows, on a household salary of Rp 500 million a year split equally. Gabung Harta
   costs Rp 44.3M a year (8.87%) and Pisah Harta Rp 62.9M (12.57%), so Gabung Harta saves Rp 18.6M a year."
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

1. **Executive Summary.** "A comparison of owning an $800,000 home and renting at $2,800 a month was
   carried out over 30 years, in today's money. Owning ends $1.19m ahead: $1.73m of net equity against
   $542k for renting. Owning overtakes renting for good in year 3. Both start with $192,000 of cash and a
   housing budget of $3k to $4k a month."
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

1. **Executive Summary.** "A price model was fitted to 18 listings of the Toyota Camry Hybrid to judge two items for
   sale. 2021 Ascent Sport, 52,771 km is the best value, asking $2,396 (6.9%) below its fair price of
   $34,765, within a range of $32,903 to $36,628. The model explains 68% of the variation in listed
   prices, with a typical error of $1,863."
2. **Methodology.** Listings lifted to today's money, the regression in use, fair price, gap and range,
   what R² and the typical error mean.
3. **Assumptions.** All five lines kept, reworded.
4. **Input Data.** Items to buy · Listings (up to 30 rows) · Current year, inflation, model.
5. **Results.**
   - Key figures: best value and its gap, fair price range, R², typical error.
   - Figure 1, Price model across the feature on screen: slope of the line, where each item sits against
     it, listings furthest from it.
   - Tables: items to buy, price model terms, listings against the model (largest misses first).

---

## C. The button and the loading card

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

### C3. The loading card

- A small card in the corner, a sheet at the bottom of a phone. It never covers the page or stops the
  reader from using it.
- It draws a page that fills with lines as the work moves, names the step (Reading the results, Drawing the
  figures, Laying out the pages) and shows a bar that follows the real progress.
- Then "Your report is ready", with the pages and size, and Download again in case the browser held the
  file back. A failure says so and offers Try again.
- It is announced to screen readers, can be closed at any time, and stays still for a reader who asked for
  less motion.

---

## D. How it is built

- **Nothing loads with the page but the button** (`report/button.css`, `report/button.js`). The report's
  code, words, formulas, fonts and the PDF library are fetched on the first click.
- **The PDF is laid out in the background**, in a Web Worker, so the page stays free. Where a browser
  refuses one, the same code runs on the page.
- **Files.**
  - `report/button.js`: the button's states, the loading card, the download.
  - `report/compose.js`: numbering, references, the sentence helpers and the disclaimer.
  - `report/pdf.js`: the page, header, footer, contents, tables and figures (pdfmake).
  - `report/fonts/`: DM Sans with the characters it lacks (Greek, ₂, currency signs), made by
    `_ref/report-font.py`.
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
