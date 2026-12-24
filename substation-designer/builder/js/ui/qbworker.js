/* The Quick Builder's worker: the generator run off the page's thread, so the start dialog's form
   and sketches never wait on a fit. Each message is one set of the form's options; the answer is
   the design (or null, and why not), how it went into the plot, and the fitted plan to sketch
   (footprint.js), for the design or, when it was refused, for the closest one tried. */

import { fitPreview } from './footprint.js';

self.onmessage = e => {
  const { key, o } = e.data || {};
  let res;
  try {
    res = { key, ...fitPreview(o) };
  } catch (err) {
    res = { key, ok: false, d: null, fit: null, foot: null, err: String((err && err.message) || err) };
  }
  self.postMessage(res);
};
