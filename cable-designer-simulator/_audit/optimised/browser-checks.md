# Browser checks for the Optimised cable

The section `optimised` of `../ui.mjs` holds each of these by its number. The designs are in `designs/`, opened with `CDS.openText(text, name)`. The figures come from the engine in Node.

Each figure on the screen is rounded as written here. Every check also holds that the console shows no error.

## Desktop, 1440 × 900

| No. | Do this | What has to show |
| --- | --- | --- |
| 1 | Open the builder on a blank design, look at Cables | The heading `Optimised` is above `Low voltage`, with one item `Optimised cable` and `From a list, or built to fit` under it |
| 2 | Type `optim` in the search box | The item stays. Type `zzz`: it goes |
| 3 | Click the item | One circuit is laid, `Optimised cable 1` is under In this design, its load is on Current at 500 A, and `Find ampacity` cannot be pressed and says why |
| 4 | Undo, then drag the item onto the drawing | A circuit lands where it is let go, with its outline following the pointer |
| 5 | Open `designs/list.json` | Within a second the row under In this design says `800 mm² Al, about 909 A`, the card on the drawing says `Carries about 909 A. You need 900 A.` with the tag `Estimated` |
| 6 | Press Simulate | The bar says `Choosing the cable, solve 1`, then the usual steps. The Simulation tab opens on the tag `Proved`, `ABB 800 mm² Al`, `US$73/m`, `26 compared, 1 solved in full` and `Carries 909 A. At your 900 A it runs at 88.3 °C.` |
| 7 | On the same result | Why not the next cheaper: `630 mm² Al saves US$6/m but carries 801 A.` Your limits: 900 of 909 A, 40 of 107.7 kA, 20 of 21.4 kA. Next in the list: 1,000 mm² Al at ≈ 1,021 A and US$80/m, then 1,200 mm² Al at ≈ 1,102 A and US$89/m |
| 8 | Press Ctrl+Z after Simulate | It steps back through your own inputs. No step is named for the pick |
| 9 | Change the load to 1,000 A | `The layout changed` shows, the estimate moves to 1,000 mm² Al, and the drawing takes its size, 86.4 mm |
| 10 | Put it back to 900 A | The result is fresh again, without another run |
| 11 | Open `designs/nothing-passes.json` and press Simulate | The red tag `Nothing passes`, `No cable in the list passes`, `The screen has to hold 31.5 kA for 0.5 s. All 26 cables hold 21.4 kA.`, 15, 23 and 0 of 26, and `Its screen is short by 10.1 kA.` Thermal, Magnetic and Electric say that no cable passes, and the exports that need a run are off |
| 12 | There, press Use Custom construction, then Simulate | `800 mm² Al` with a 1.0 mm aluminium sheath, 910 A. Press From a catalogue again: the 26 rows are still there |
| 13 | Open `designs/custom.json`, open the cable | Mock-up 4: 88 cables to try, conductor 800 mm² Al, insulation 14.5 mm, sheath Al 1.0 mm, jacket 3.5 mm |
| 14 | Its tab Must meet | Mock-up 5: 107.7 kA, 34.0 kA, 7.1 and 4.0 kV/mm. Switch each limit that is off on and off again: its fields come and go, and its value shows |
| 15 | Pick Lowest lifetime cost | Four fields come: energy price, years, discount rate, loss load factor |
| 16 | Open `designs/two-loads.json` and press Simulate | 1,000 mm² Al for both circuits, the first at 89.9 °C, and both loads on the tab |
| 17 | In a new Optimised cable, Upload CSV with `lists/hes.csv` | Check what was read: 11 rows, split by commas, decimal points. No row is in the list until Add 11 rows is pressed. Cancel adds none |
| 18 | There, set the overall diameter to Leave out | The diameters that the list gave go, and the built ones stay |
| 19 | Upload `lists/topcable20.csv`, `lists/kmi.csv` | 9 and 11 rows, split by semicolons with decimal commas, and by tabs |
| 20 | Press Template, upload the file it gives | Two rows, as they went out |
| 21 | Paste from Excel with the text of `lists/kmi.csv` | The same 11 rows |
| 22 | Upload a file that is not a list (`files.json`, the first four) | Each says in a sentence what is wrong, and the list stays as it was |
| 23 | Add a row, type a size of 800, Al, and nothing else | What the tool filled in is grey. Type an insulation of 15: that cell is no longer grey |
| 24 | Press Keep this cable | `800 mm² Al` is an ordinary cable with the five usual tabs. Set the load to 1,200 A: the cable stays |
| 25 | Save after check 6, clear, open the file | The same cable is drawn, and marked Proved until an input changes |
| 26 | Share link and AI link of `designs/list.json`, each opened in a new tab | The Share link brings back the list. The AI link brings back the method, the goal, the limits and the loads, with an empty list, and said so when it was copied |
| 27 | Results CSV, and the Cable Study Report | Both have the ranked list. In the CSV, each of the 26 rows has its state, and those that were left out their reason |
| 28 | Two Optimised cables in the `bank150` Quick Start, 1,000 A and 500 A, custom construction | Each is picked, each has its own row and card, and the picks no longer change when Simulate is pressed again |
| 29 | Press Cancel while it says `Choosing the cable` | It stops, and the estimate is still there |
| 30 | With the keyboard alone: open the cable, go through the three tabs, switch a limit, pick a row's cell, close with Esc | Each has a visible focus, Tab stays in the dialog, and the focus goes back to where it was |
| 31 | The dark and the light theme, on each of the six mock-ups' screens | All text reads, and the three tags keep their colours |
| 32 | The eleven Quick Starts, opened one after another | No card, tag or tab of the Optimised cable shows anywhere |

## Phone, 390 × 844, and again at 360 × 740

| No. | Do this | What has to show |
| --- | --- | --- |
| P1 | Lay an Optimised cable from the list | The same item and estimate as on a desktop |
| P2 | Open `designs/list.json`, open the cable | The dialog fills the screen. The list scrolls sideways inside its own box, its first column stays in view, and the page itself does not scroll sideways |
| P3 | The side panel of the mock-ups | It comes under the list, and Keep this cable and Done stay at the bottom |
| P4 | Check what was read | The matches come first and the table under them, each in its own box |
| P5 | Simulate | The result card fits the width, and no number is cut |
| P6 | Every button and switch | At least 40 px high to press |
