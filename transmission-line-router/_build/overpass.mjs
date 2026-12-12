// Overpass from Node through curl (the container's proxy), trying each mirror in turn with retries.
import { execFileSync } from 'node:child_process';
export const MIRRORS = [
  'https://overpass-api.de/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
];
export function overpass(query, tries = 8) {
  let last = '';
  for (let t = 0; t < tries; t++) {
    for (const u of MIRRORS) {
      try {
        const out = execFileSync('curl', ['-s', '-m', '300', '--data-urlencode', 'data=' + query, u], { maxBuffer: 1 << 30 }).toString();
        if (out.trim().startsWith('{')) { const j = JSON.parse(out); if (!j.remark || !/error/i.test(j.remark)) return j; last = j.remark; }
        else last = out.slice(0, 120);
      } catch (e) { last = String(e.message).slice(0, 120); }
    }
    execFileSync('sleep', [String(5 + t * 5)]);
  }
  throw new Error('Overpass failed: ' + last);
}
