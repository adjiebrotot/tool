/* ──────────────────────────────────────────────────────────────────────────
   FarmCable: the circuits

   Shared by the farm tools. Medium voltage cables lie along the roads from the
   turbines to the grid connection. Each circuit carries what its cable can, and
   each is paid for by its own length, also where several share one route.

   FarmCable.circuits   shares the turbines of one road tree among circuits
   FarmCable.plan       tries several road trees and keeps the cheapest of road and cable
   ────────────────────────────────────────────────────────────────────────── */
(function(root, make){
  var api = make(typeof require === 'function' ? require('./roads.js') : root.FarmRoads);
  if(typeof module === 'object' && module.exports) module.exports = api; else root.FarmCable = api;
})(typeof self !== 'undefined' ? self : this, function(FR){
  'use strict';
  var C = {};
  C.DEF = { cap: 33, kv: 33 };
  /* T: a tree from FarmRoads.tree, mw: the MW at each node (0 at node 0), cap: MW a circuit may carry.
     From the ends of the roads inwards, a node takes the largest loads that still fit one cable; the rest
     go on to the grid connection as circuits of their own. */
  C.circuits = function(T, mw, cap){
    var n = mw.length, kids = [], open = new Array(n), done = [], i;
    for(i = 0; i < n; i++) kids.push([]);
    for(i = 1; i < n; i++) kids[T.parent[i]].push(i);
    function top(v){ return T.dist[v]; }
    for(var q = T.order.length - 1; q >= 0; q--){
      var v = T.order[q], G = kids[v].map(function(k){ return open[k] && { mw: open[k].mw, nodes: open[k].nodes, own: open[k].own + T.edge[k].len, path: open[k].path.concat([k]) }; }).filter(Boolean);
      if(v === 0){ G.forEach(function(g){ done.push({ nodes: g.nodes, mw: g.mw, own: g.own, trunk: 0, at: 0, edges: g.path }); }); break; }
      var room = cap - mw[v], pick = 0, m = Math.min(G.length, 12);
      // Of the loads that arrive, the set that fills the cable best
      var fill = -1; for(var s = 0; s < 1 << m; s++){ var sum = 0; for(i = 0; i < m; i++) if(s >> i & 1) sum += G[i].mw; if(sum <= room + 1e-6 && sum > fill){ fill = sum; pick = s; } }
      if(mw[v] <= 0 && G.length === 0){ open[v] = null; continue; }
      var one = { mw: mw[v], nodes: mw[v] > 0 ? [v] : [], own: 0, path: [] };
      G.forEach(function(g, i){ if(i < m && pick >> i & 1){ one.mw += g.mw; one.nodes = one.nodes.concat(g.nodes); one.own += g.own; one.path = one.path.concat(g.path); } else done.push({ nodes: g.nodes, mw: g.mw, own: g.own, trunk: top(v), at: v, edges: g.path }); });
      open[v] = one;
    }
    var len = 0, share = new Int32Array(n), of = new Int32Array(n).fill(-1);
    done.sort(function(a, b){ return Math.min.apply(null, a.nodes) - Math.min.apply(null, b.nodes); });
    done.forEach(function(c, k){ c.len = c.own + c.trunk; len += c.len; c.edges.forEach(function(e){ share[e]++; }); for(var v = c.at; v > 0; v = T.parent[v]) share[v]++; c.nodes.forEach(function(i){ of[i] = k; }); });
    return { list: done, len: len, share: share, of: of };
  };
  /* nodes: [{ x, y, mw }] with the grid connection first. o: { finder, cap, road: US$/m, cable: US$/m }. */
  C.plan = function(nodes, o){
    var mw = nodes.map(function(q, i){ return i ? q.mw || 0 : 0; }), best = null;
    (o.pulls || [0, 0.08, 0.16, 0.25, 0.4, 0.6]).forEach(function(p){
      var T = FR.tree(nodes, o.finder, p), K = C.circuits(T, mw, o.cap), usd = T.len * o.road + K.len * o.cable;
      if(!best || usd < best.usd - 1) best = { tree: T, circuits: K, usd: usd, pull: p, road: T.len, cable: K.len };
    });
    return best;
  };
  return C;
});
