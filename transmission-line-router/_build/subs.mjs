import { overpass } from './overpass.mjs';
const [s,w,n,e] = process.argv.slice(2).map(Number);
const j = overpass(`[out:json][timeout:90];nwr["power"="substation"]["name"](${s},${w},${n},${e});out center tags;`);
for (const x of j.elements) { const c = x.center || x; console.log(c.lat.toFixed(5), c.lon.toFixed(5), x.tags.name, x.tags.voltage || ''); }
