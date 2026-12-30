/* The Wind Farm Site Optimiser's worker: runs WFPlan.ops for the page. A job (J) is sent once under a key,
   and each request names the job it is about, so heights and wind cross over only once. */
importScripts('wf-core.js', '../farm-kit/land.js', '../farm-kit/heights.js', '../farm-kit/earthworks.js', '../farm-kit/roads.js', '../farm-kit/cable.js', '../farm-kit/money.js', '../farm-kit/battery.js', 'wf-plan.js');
var key = null, c = null;
self.onmessage = function(e){
  var m = e.data;
  if(m.J){ key = m.key; c = WFPlan.ready(m.J); return; }
  try {
    if(m.key !== key) throw new Error('This job is no longer open.');
    var last = 0, r = WFPlan.ops[m.op](c, m.a, m.tick ? function(q, v){ var t = Date.now(); if(t - last > 120){ last = t; self.postMessage({ id: m.id, tick: q, value: v }); } } : null);
    self.postMessage({ id: m.id, ok: r });
  } catch(err){ self.postMessage({ id: m.id, bad: String(err && err.message || err) }); }
};
