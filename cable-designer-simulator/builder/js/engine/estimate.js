/* The estimate off the page's thread, by the formulas alone. { id, doc } in; { id, picks | error } out. */
import { optimiseAll } from './optimise.js';

self.onmessage = ({ data: { id, doc } }) => { try { self.postMessage({ id, picks: optimiseAll(doc, { solve: false }).picks }); } catch (e) { self.postMessage({ id, error: e.message }); } };
