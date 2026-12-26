/* The solver off the page's thread. { id, doc } in; { id, step | done | error } out. */
import { run, buffers } from './run.js';

self.onmessage = ({ data: { id, doc } }) => {
  try { const o = run(doc, (step, n, last) => self.postMessage({ id, step, n, last })); self.postMessage({ id, done: o }, buffers(o)); }
  catch (e) { self.postMessage({ id, error: e.message, findings: e.findings || null, plain: !!e.plain, ids: e.ids || null }); }
};
