/* The Quick Builder's worker: the generator run off the page's thread, so the start dialog's form
   and sketches never wait on a fit. Each message is one set of the form's options; the answer is
   the design (or null, and why not), how it went into the plot, and the fitted plan to sketch
   (footprint.js), for the design or, when it was refused, for the closest one tried. */

import { generate, lastFit, lastTrial } from '../generator.js';
import { footprint } from './footprint.js';

self.onmessage = e => {
  const { key, o } = e.data || {};
  let res;
  try {
    const d = generate(o);
    // (plain numbers and words only: what the page gets is a copy)
    const fit = lastFit ? JSON.parse(JSON.stringify(lastFit)) : null;
    let foot = null;
    try { const shown = d || lastTrial; if (shown) foot = footprint(shown); } catch (err) { foot = null; }
    res = { key, ok: !!d, d, fit, foot };
  } catch (err) {
    res = { key, ok: false, d: null, fit: null, foot: null, err: String((err && err.message) || err) };
  }
  self.postMessage(res);
};
