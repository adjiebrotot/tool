/* What stands on the site and what this design does to it: a status on a switchyard, a busbar, a
   bay, a piece of equipment or an item (st).

     absent   as what it belongs to: a piece of equipment as its bay, a bay or a busbar as its
              switchyard, anything else new
     new      built by this project
     ex       existing, kept as it stands
     fu       future: room is kept for it, it is not built yet
     rm       existing, taken away by this project

   Every drawing shows it (sheet.js, sld.js, view3d.js), the schedule counts each status on its
   own, and the checks leave plant to be removed out of the design's findings (findings.js). */

export const STATUS = {
  new: { name: 'New', word: 'new', short: 'New', draw: 'full weight' },
  ex: { name: 'Existing', word: 'existing', short: 'Exist.', draw: 'thin and grey' },
  fu: { name: 'Future', word: 'future', short: 'Future', draw: 'long dashes' },
  rm: { name: 'To be removed', word: 'to be removed', short: 'Remove', draw: 'short dashes, crossed out' },
};
export const isStatus = s => Object.prototype.hasOwnProperty.call(STATUS, s);
const own = o => (o && isStatus(o.st) ? o.st : null);
// The status a thing has, from itself or from what it belongs to
export const statusOf = (thing, ...owners) => { for (const o of [thing, ...owners]) { const s = own(o); if (s) return s; } return 'new'; };

/* Every owner's status, id -> status, and whether the design marks any (one that is all new is
   drawn as it always was). */
export function statusMap(d) {
  const m = new Map();
  for (const y of d.yards) {
    const sy = statusOf(y);
    m.set(y.id, sy);
    for (const u of y.buses) m.set(u.id, statusOf(u, y));
    for (const b of y.bays.concat(y.free || [])) {
      m.set(b.id, statusOf(b, y));
      for (const e of b.eq) m.set(e.id, statusOf(e, b, y));
    }
  }
  for (const it of [...d.items, ...(d.wires || [])]) m.set(it.id, statusOf(it));
  m.any = [...m.values()].some(s => s !== 'new');
  return m;
}
// The statuses a design uses, in the order the legend lists them
export const usedStatuses = m => ['new', 'ex', 'fu', 'rm'].filter(s => [...m.values()].includes(s));
