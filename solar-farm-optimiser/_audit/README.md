# Audit of the Solar Farm Site Optimiser

```sh
node solar-farm-optimiser/_audit/run.mjs                 # every section, about a minute
node solar-farm-optimiser/_audit/run.mjs layout builder  # only these
node solar-farm-optimiser/_audit/plants.mjs <folder>     # real farms, needs the network
```

Each line gives the test's number, what was held and the figures. A section exits with 1 when a test fails.

| Section | Tests | What it is held against |
|---|---|---|
| `energy` | T-E5 to T-E9, T-D1 to T-D3 | pvlib, a separate solar library (`ref/pvlib.json`); published slope and shade losses; the loss table multiplied out |
| `battery` | T-B1 to T-B4 | a solver that sees every hour of the year (`ref/solver.json`) |
| `money` | T-N1 to T-N5 | net present cost worked by hand, payments year by year |
| `technologies` | T-B5, T-B6, T-N6 | the best design for each battery price, all 18 technologies, spacing against land price |
| `ground` | T-G1 to T-G4, T-G8 | plain geometry: volumes, levels, balance, pads level across |
| `heights` | T-G5 to T-G7 | every pair of heights for one table, a proven lower bound for the farm, the farm with no digging |
| `layout` | T-L1, T-L3 to T-L5, T-L7 | each part inside its ground, the shortest tree of cable, locked tables left where they are |
| `builder` | T-L6, T-L7 | the page itself: edits by hand against a full recalculation, undo and redo, and every field through a file, a Share link and the cache |
| `files` | T-D4 | what every export holds against the screen, and no words over other words on any sheet |
| `plants` | T-E1 to T-E4, T-E10 to T-E16 | what real farms, their owners and their reports say |

## Real farms

`plants.mjs` is not part of `run.mjs`. It fetches NASA POWER for about 600 place-years the first time (600 MB) and
keeps them in the folder given. `own` and `cut` also need three farms' records there, about 250 MB of
open files made small by `ref/own-farms.mjs`. `ref/us-farms.json` holds 1,595 US farms from the EIA's
forms 860 and 923, made by `ref/us-farms.py`. Run it after any change to `sf-core.js`.

Two results need reading with care. At Arbuckle the grid limit cuts 2.83% here against 1.8% on its meter, at the
edge of the 1 point allowed. Chichester's report gives no row spacing: at 33% cover it reads 3.3% low,
at 40% it would be 5.4% low and outside the 5% allowed.

## Not run here

- T-G9, open heights against airborne scans: the scans are not in the repository.
- T-L2 at Greenough River: only Nyngan has a stored site.
- T-D5, times on a real laptop and phone: the sections print their own times, on whatever runs them.

## References

`ref/pvlib.json` and `ref/solver.json` are stored. To make them again, with Python packages pvlib, scipy and numpy:
`node ref/inputs.mjs <folder>`, then `python3 ref/make.py <folder>`.
