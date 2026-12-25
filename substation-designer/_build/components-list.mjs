/* The component pages (substation-designer/components/<slug>/): which pieces of the library get
   a page, the variants and sizes each offers as files, and the file names. Read by
   components-assets.mjs (which makes the files by driving the builder) and components-pages.mjs
   (which writes the pages). A slug and a file name are an address people link to and download
   from: once published, keep them; add a size or a variant beside the others. */

export const KV = [33, 66, 132, 220, 400];
const byKv = (list = KV) => list.map(kv => ({ id: kv + 'kv', label: kv + ' kV', kv }));

/* Each entry: slug (the folder), type (library.js DEFS key), name (as the page calls it),
   variants (each a set of parameters, P, laid over the defaults; one with id '' when there are
   none) and sizes (a voltage class for bay equipment, else parameters of its own). main is the
   size the page shows in its pictures; since, the day a piece joined the library after the rest. */
export const COMPONENTS = [
  { slug: 'live-tank-circuit-breaker', type: 'cb', name: 'Live tank circuit breaker', group: 'Switchgear',
    variants: [{ id: '', P: {} }], sizes: byKv(), main: '132kv' },
  { slug: 'dead-tank-circuit-breaker', type: 'cbdt', name: 'Dead tank circuit breaker', group: 'Switchgear',
    variants: [{ id: '', P: {} }], sizes: byKv(), main: '132kv' },
  { slug: 'hybrid-switchgear-module', type: 'hyb', name: 'Hybrid switchgear module', group: 'Switchgear', since: '2026-12-25',
    variants: [
      { id: 'both-sides', label: 'Disconnectors both sides', P: { sides: 'both', es: 'b' } },
      { id: 'busbar-side', label: 'Disconnector on the busbar side', P: { sides: 'a', es: 'none' } },
    ], sizes: byKv([66, 132, 220, 400]), main: '132kv' },
  { slug: 'disconnector', type: 'ds', name: 'Disconnector', group: 'Switchgear',
    variants: [
      { id: 'centre-break', label: 'Centre break', P: { variant: 'cb' } },
      { id: 'double-break', label: 'Double break', P: { variant: 'db' } },
      { id: 'vertical-break', label: 'Vertical break', P: { variant: 'vb' } },
      { id: 'pantograph', label: 'Pantograph', P: { variant: 'pg' } },
      { id: 'knee-type', label: 'Knee type', P: { variant: 'kn' } },
    ], sizes: byKv(), main: '132kv' },
  { slug: 'earthing-switch', type: 'es', name: 'Earthing switch', group: 'Switchgear',
    variants: [{ id: '', P: {} }], sizes: byKv(), main: '132kv' },
  { slug: 'current-transformer', type: 'ct', name: 'Current transformer', group: 'Instrument transformers',
    variants: [
      { id: 'head', label: 'Top core (head type)', P: { variant: 'head' } },
      { id: 'tank', label: 'Bottom core (tank type)', P: { variant: 'tank' } },
    ], sizes: byKv(), main: '132kv' },
  { slug: 'voltage-transformer', type: 'vt', name: 'Inductive voltage transformer', group: 'Instrument transformers',
    variants: [{ id: '', P: {} }], sizes: byKv(), main: '132kv' },
  { slug: 'capacitor-voltage-transformer', type: 'cvt', name: 'Capacitor voltage transformer', group: 'Instrument transformers',
    variants: [{ id: '', P: {} }], sizes: byKv([66, 132, 220, 400]), main: '132kv' },
  { slug: 'surge-arrester', type: 'sa', name: 'Surge arrester', group: 'Protection and line',
    variants: [{ id: '', P: {} }], sizes: byKv(), main: '132kv' },
  { slug: 'line-trap', type: 'lt', name: 'Line trap', group: 'Protection and line',
    variants: [{ id: '', P: {} }], sizes: byKv([66, 132, 220, 400]), main: '132kv' },
  { slug: 'post-insulator', type: 'pi', name: 'Station post insulator', group: 'Busbar',
    variants: [{ id: '', P: {} }], sizes: byKv(), main: '132kv' },
  { slug: 'cable-sealing-end', type: 'cse', name: 'Cable sealing end', group: 'Protection and line',
    variants: [{ id: '', P: {} }], sizes: byKv(), main: '132kv' },
  { slug: 'gas-to-air-bushings', type: 'gab', name: 'Gas-to-air bushings', group: 'Protection and line', since: '2026-12-25',
    variants: [{ id: '', P: {} }], main: '132kv',
    sizes: [66, 132, 220, 400, 500].map(kv => ({ id: kv + 'kv', label: kv + ' kV', P: { hv: kv } })) },
  { slug: 'line-entry-gantry', type: 'gantry', name: 'Line entry gantry', group: 'Structures',
    variants: [{ id: '', P: {} }], sizes: byKv(), main: '132kv' },
  { slug: 'transmission-tower', type: 'tower', name: 'Transmission tower', group: 'Structures',
    variants: [{ id: '', P: {} }], main: '132kv',
    sizes: [33, 66, 132, 220, 400, 500].map(kv => ({ id: kv + 'kv', label: kv + ' kV', P: { kv } })) },
  { slug: 'power-transformer', type: 'tx', name: 'Power transformer', group: 'Transformers and reactive plant',
    variants: [{ id: '', P: {} }], main: '60mva-132-33kv',
    sizes: [
      { id: '20mva-66-11kv', label: '20 MVA 66/11 kV', P: { mva: 20, hv: 66, lv: 11 } },
      { id: '60mva-132-33kv', label: '60 MVA 132/33 kV', P: { mva: 60, hv: 132, lv: 33 } },
      { id: '160mva-220-66kv', label: '160 MVA 220/66 kV', P: { mva: 160, hv: 220, lv: 66 } },
      { id: '500mva-400-220kv', label: '500 MVA 400/220 kV', P: { mva: 500, hv: 400, lv: 220 } },
    ] },
  { slug: 'three-winding-transformer', type: 'tx3', name: 'Three-winding transformer', group: 'Transformers and reactive plant', since: '2026-12-24',
    variants: [{ id: '', P: {} }], main: '60mva-132-33-11kv',
    sizes: [
      { id: '40mva-110-35-10kv', label: '40 MVA 110/35/10 kV', P: { mva: 40, mvaM: 40, mvaL: 40, hv: 110, mv: 35, lv: 10 } },
      { id: '60mva-132-33-11kv', label: '60 MVA 132/33/11 kV', P: { mva: 60, mvaM: 60, mvaL: 20, hv: 132, mv: 33, lv: 11 } },
      { id: '200mva-220-110-33kv', label: '200 MVA 220/110/33 kV', P: { mva: 200, mvaM: 200, mvaL: 80, hv: 220, mv: 110, lv: 33 } },
      { id: '500mva-400-220-33kv', label: '500 MVA 400/220/33 kV', P: { mva: 500, mvaM: 500, mvaL: 150, hv: 400, mv: 220, lv: 33 } },
    ] },
  { slug: 'phase-shifting-transformer', type: 'pst', name: 'Phase-shifting transformer', group: 'Transformers and reactive plant', since: '2026-12-25',
    variants: [{ id: '', P: {} }], main: '200mva-132kv',
    sizes: [
      { id: '150mva-132kv-single-core', label: '150 MVA 132 kV, single core', P: { mva: 150, hv: 132, kind: 'hex' } },
      { id: '200mva-132kv', label: '200 MVA 132 kV', P: { mva: 200, hv: 132 } },
      { id: '500mva-220kv', label: '500 MVA 220 kV', P: { mva: 500, hv: 220 } },
      { id: '1000mva-400kv', label: '1000 MVA 400 kV', P: { mva: 1000, hv: 400 } },
    ] },
  { slug: 'shunt-reactor', type: 'reactor', name: 'Shunt reactor', group: 'Transformers and reactive plant',
    variants: [{ id: '', P: {} }], main: '50mvar-132kv',
    sizes: [
      { id: '50mvar-132kv', label: '50 Mvar 132 kV', P: { mvar: 50, hv: 132 } },
      { id: '100mvar-220kv', label: '100 Mvar 220 kV', P: { mvar: 100, hv: 220 } },
      { id: '150mvar-400kv', label: '150 Mvar 400 kV', P: { mvar: 150, hv: 400 } },
    ] },
  { slug: 'capacitor-bank', type: 'capbank', name: 'Capacitor bank', group: 'Transformers and reactive plant',
    variants: [{ id: '', P: {} }], main: '20mvar-132kv',
    sizes: [
      { id: '10mvar-66kv', label: '10 Mvar 66 kV', P: { mvar: 10, kv: 66 } },
      { id: '20mvar-132kv', label: '20 Mvar 132 kV', P: { mvar: 20, kv: 132 } },
      { id: '50mvar-220kv', label: '50 Mvar 220 kV', P: { mvar: 50, kv: 220 } },
    ] },
  { slug: 'harmonic-filter-bank', type: 'hfilter', name: 'Harmonic filter bank', group: 'Transformers and reactive plant', since: '2026-12-25',
    variants: [
      { id: 'c-type', label: 'C-type', P: { ftype: 'c' } },
      { id: 'single-tuned', label: 'Single-tuned', P: { ftype: 'single' } },
      { id: 'double-tuned', label: 'Double-tuned', P: { ftype: 'double' } },
      { id: 'high-pass', label: 'High-pass', P: { ftype: 'hp' } },
    ], main: '50mvar-132kv',
    sizes: [
      { id: '10mvar-33kv', label: '10 Mvar 33 kV', P: { mvar: 10, hv: 33 } },
      { id: '50mvar-132kv', label: '50 Mvar 132 kV', P: { mvar: 50, hv: 132 } },
      { id: '100mvar-220kv', label: '100 Mvar 220 kV', P: { mvar: 100, hv: 220 } },
    ] },
  { slug: 'statcom', type: 'statcom', name: 'STATCOM', group: 'Transformers and reactive plant', since: '2026-12-25',
    variants: [
      { id: 'building', label: 'In a building', P: { house: 'hall' } },
      { id: 'containers', label: 'In containers', P: { house: 'cont' } },
    ], main: '100mvar-132kv',
    sizes: [
      { id: '20mvar-33kv', label: '±20 Mvar 33 kV', P: { mvar: 20, hv: 33 } },
      { id: '100mvar-132kv', label: '±100 Mvar 132 kV', P: { mvar: 100, hv: 132 } },
      { id: '150mvar-220kv', label: '±150 Mvar 220 kV', P: { mvar: 150, hv: 220 } },
      { id: '300mvar-400kv', label: '±300 Mvar 400 kV', P: { mvar: 300, hv: 400 } },
    ] },
  { slug: 'synchronous-condenser', type: 'syncon', name: 'Synchronous condenser', group: 'Transformers and reactive plant', since: '2026-12-25',
    variants: [
      { id: 'hall', label: 'Machine hall', P: { house: 'hall' } },
      { id: 'open', label: 'Open air', P: { house: 'open' } },
    ], main: '60mvar-132kv',
    sizes: [
      { id: '60mvar-132kv', label: '60 Mvar 132 kV', P: { mvar: 60, hv: 132 } },
      { id: '125mvar-220kv', label: '125 Mvar 220 kV', P: { mvar: 125, hv: 220 } },
      { id: '250mvar-400kv', label: '250 Mvar 400 kV', P: { mvar: 250, hv: 400 } },
    ] },
  { slug: 'neutral-earthing-resistor', type: 'ner', name: 'Neutral earthing resistor', group: 'Transformers and reactive plant',
    variants: [{ id: '', P: {} }], main: '20ohm-33kv',
    sizes: [
      { id: '6ohm-11kv', label: '6 Ω, 11 kV system', P: { ohm: 6, un: 11 } },
      { id: '20ohm-33kv', label: '20 Ω, 33 kV system', P: { ohm: 20, un: 33 } },
    ] },
  { slug: 'auxiliary-transformer', type: 'aux', name: 'Auxiliary transformer', group: 'Transformers and reactive plant',
    variants: [
      { id: 'pad', label: 'Pad mounted', P: { mount: 'pad' } },
      { id: 'pole', label: 'Pole mounted', P: { mount: 'pole' } },
    ], main: '500kva-33kv',
    sizes: [
      { id: '200kva-11kv', label: '200 kVA 11 kV', P: { kva: 200, hv: 11 } },
      { id: '500kva-33kv', label: '500 kVA 33 kV', P: { kva: 500, hv: 33 } },
    ] },
  { slug: 'control-building', type: 'bld', name: 'Control building', group: 'Site and buildings',
    variants: [{ id: '', P: {} }], main: '24x10m',
    sizes: [{ id: '24x10m', label: '24 × 10 m', P: { L: 24, W: 10 } }] },
  { slug: 'marshalling-kiosk', type: 'kiosk', name: 'Marshalling kiosk', group: 'Site and buildings',
    variants: [{ id: '', P: {} }], main: 'standard',
    sizes: [{ id: 'standard', label: '1.2 × 0.6 × 1.5 m on a 0.6 m base', P: {} }] },
  { slug: 'fire-wall', type: 'fw', name: 'Transformer fire wall', group: 'Site and buildings',
    variants: [
      { id: '', label: 'Post and panel', P: { build: 'post' } },
      { id: 'vertical', label: 'Vertical panel', P: { build: 'cant' } },
      { id: 'cast', label: 'Cast in place', P: { build: 'insitu' } },
      { id: 'steel', label: 'Steel frame', P: { build: 'steel' } },
    ], main: '10x7m',
    sizes: [
      { id: '10x7m', label: '10 m long, 7 m high', P: { L: 10, H: 7 } },
      { id: '14x9m', label: '14 m long, 9 m high', P: { L: 14, H: 9 } },
    ] },
  { slug: 'noise-wall', type: 'nwall', name: 'Noise wall', group: 'Site and buildings', since: '2026-12-25',
    variants: [
      { id: '', label: 'Steel panels, three sides', P: { build: 'steel' } },
      { id: 'closed', label: 'Steel panels, closed', P: { build: 'steel', sideE: 'wall' } },
      { id: 'concrete', label: 'Precast concrete', P: { build: 'conc' } },
      { id: 'masonry', label: 'Slotted masonry', P: { build: 'block' } },
    ], main: '10x15m',
    sizes: [
      { id: '10x15m', label: '10 × 15 m, 5 m high', P: { L: 10, W: 15, H: 5 } },
      { id: '11x20m', label: '11 × 20 m, 6.5 m high', P: { L: 11, W: 20, H: 6.5 } },
    ] },
  { slug: 'lightning-mast', type: 'mast', name: 'Lightning mast', group: 'Structures',
    variants: [
      { id: 'lattice', label: 'Lattice', P: { style: 'lattice' } },
      { id: 'tubular', label: 'Tubular', P: { style: 'tubular' } },
    ], main: '22m',
    sizes: [
      { id: '15m', label: '15 m', P: { h: 15 } },
      { id: '22m', label: '22 m', P: { h: 22 } },
      { id: '30m', label: '30 m', P: { h: 30 } },
    ] },
  { slug: 'diesel-generator', type: 'dg', name: 'Standby diesel generator', group: 'Site and buildings',
    variants: [
      { id: '', label: 'Canopy', P: {} },
      { id: 'open', label: 'Open set', P: { encl: 'open' } },
    ], main: '200kva',
    sizes: [
      { id: '200kva', label: '200 kVA', P: { kva: 200 } },
      { id: '500kva', label: '500 kVA', P: { kva: 500 } },
    ] },
  { slug: 'security-fence', type: 'fence', name: 'Security fence', group: 'Site and buildings', since: '2026-12-24',
    variants: [
      { id: 'chain-link', label: 'Chain link', P: { fill: 'chain' } },
      { id: 'welded', label: 'Welded panels', P: { fill: 'weld' } },
      { id: 'anti-climb', label: 'Anti-climb', P: { fill: 'fine' } },
      { id: 'palisade', label: 'Palisade', P: { fill: 'pal' } },
      { id: 'concrete', label: 'Concrete', P: { fill: 'wall' } },
    ], main: '12x2-5m',
    sizes: [
      { id: '12x2-5m', label: '12 m run, 2.5 m high', P: { L: 12, H: 2.5 } },
      { id: '12x3m', label: '12 m run, 3 m high', P: { L: 12, H: 3 } },
    ] },
  { slug: 'security-gate', type: 'gate', name: 'Security gate', group: 'Site and buildings', since: '2026-12-24',
    variants: [
      { id: 'double', label: 'Two leaves', P: { kind: 'swing2' } },
      { id: 'single', label: 'One leaf', P: { kind: 'swing' } },
      { id: 'sliding', label: 'Sliding', P: { kind: 'slide' } },
      { id: 'pedestrian', label: 'Pedestrian', P: { kind: 'ped' } },
    ], main: '2-5m',
    sizes: [
      { id: '2-5m', label: '2.5 m high', P: { H: 2.5 } },
      { id: '3m', label: '3 m high', P: { H: 3 } },
    ] },
  { slug: 'lighting-pole', type: 'light', name: 'Lighting pole', group: 'Site and buildings', since: '2026-12-24',
    variants: [{ id: '', P: {} }], main: '10m',
    sizes: [
      { id: '4m', label: '4 m', P: { H: 4 } },
      { id: '10m', label: '10 m', P: { H: 10 } },
      { id: '25m', label: '25 m', P: { H: 25 } },
    ] },
  { slug: 'cctv-camera', type: 'cctv', name: 'CCTV camera', group: 'Site and buildings', since: '2026-12-24',
    variants: [
      { id: 'fixed', label: 'Fixed', P: { cam: 'fix' } },
      { id: 'dome', label: 'Dome', P: { cam: 'ptz' } },
      { id: 'both', label: 'Fixed and dome', P: { cam: 'both' } },
    ], main: '6m',
    sizes: [
      { id: '4m', label: '4 m', P: { H: 4 } },
      { id: '6m', label: '6 m', P: { H: 6 } },
    ] },
];

// The file name (no extension) of one variant at one size: <slug>[-<variant>]-<size>
export const fileBase = (c, v, s) => [c.slug, v.id, s.id].filter(Boolean).join('-');
