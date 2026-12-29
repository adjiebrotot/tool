# Models

The figures of the 3D view's walk. `js/figures.js` loads the person when Walk is asked for and a vehicle
the first time it is picked, so a reader who never drives never downloads one.

| File | What |
|---|---|
| `person.glb` | The person, one skinned mesh with idle, walk and run clips. The blue helmet is drawn in `figures.js` |
| `car.glb` | The car, 4.7 m |
| `truck.glb` | The box truck, 12 m |
| `container-truck.glb` | The tractor and its empty 40 ft skeletal trailer, 16.1 m |
| `grime.webp` | The dirt all three vehicles wear, 512 px that repeat: red blotches of dust, green splashes, blue runs |

Lengths match the symbols on the Draw panel (`js/marks.js`) and the outlines that `js/drive.js` drives;
`node substation-designer/_audit/drive.mjs` holds all three to each other.

## The person

Made with MakeHuman's MPFB from its CC0 assets: the base mesh, `male_casualsuit01`, `shoes01`, `short04`,
`eyebrow006` and the skin `young_asian_male` (Data Collection AB, Joel Palmius, Jonas Hauquier). The orange
shirt with its reflective bands is painted on the suit's texture here.

The clips are not CC0. They are the idle, walk and run of the three.js examples' `Xbot.glb` (r170, a Mixamo
character), which the figure before this one also used, carried over to this skeleton.

## The vehicles

Made by `_build/vehicles/build.sh`, bodies, wheels and trailer alike. Their proportions follow the "Free Low
Poly Vehicles Pack" by rgsdev (CC0, https://opengameart.org/content/free-low-poly-vehicles-pack); no mesh or
picture of it is in the files.

Metres, facing the front, the origin on the ground under the middle of the rear axles, the point a vehicle
turns about. Nodes:

- `body`, and for the container truck `trailer`, which turns about the origin, where its kingpin sits
- `steer…` and `spin…`: the wheels that steer and the ones that only roll, each about its own axle
- `livery…`: flat pieces just off the panels, for the name and mark that `figures.js` draws on a canvas

There are no textures. Each point's `uv` says what it is:

- `u` × 32: the whole part is the swatch it is painted with, the fraction how dirty it gets (0.04 to 0.96)
- `v`: how open it is to the light, 0 in a deep gap to 1 on a roof

The swatches, in the order of `SWATCH` in `figures.js`: white, blue, black, frame, glass, alloy, rubber, head
lamp, tail lamp, amber, plate, deck, red, silver, grille, yellow, LED, chrome, underside, lens, caliper, steel
(the trailer's paint, which chips to rust).
