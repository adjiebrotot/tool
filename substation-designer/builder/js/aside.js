/* The page's side of asideworker.js. ask(what, job, then): the answer goes to then, unless a newer
   job of the same kind was asked for meanwhile. Where a worker cannot start (an old browser), ok
   is false: down is called once, and the page does the work itself. */

export function createAside(down) {
  let worker, n = 0;
  const open = { check: null, look: null };
  const off = () => { if (worker) worker.terminate(); worker = null; open.check = open.look = null; down(); };
  try {
    worker = new Worker(new URL('./asideworker.js', import.meta.url), { type: 'module' });
    worker.onmessage = e => {
      const r = e.data;
      for (const k of ['check', 'look']) if (open[k] && open[k].id === r.id) { const f = open[k].then; open[k] = null; f(r); }
    };
    worker.onerror = e => { if (e && e.preventDefault) e.preventDefault(); off(); };
  } catch (e) { worker = null; }
  return {
    get ok() { return !!worker; },
    ask(what, job, then) { open[what] = { id: ++n, then }; worker.postMessage(Object.assign({ id: n, what }, job)); },
    drop(what) { open[what] = null; },
  };
}
