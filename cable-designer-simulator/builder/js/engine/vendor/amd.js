/* Approximate minimum degree ordering: a JavaScript port of cs_amd from CSparse,
   Copyright (c) 2006-2022 Timothy A. Davis, "Direct Methods for Sparse Linear Systems", SIAM 2006.
   Licensed under the GNU Lesser General Public License, version 2.1 or later
   (SPDX: LGPL-2.1-or-later, https://www.gnu.org/licenses/old-licenses/lgpl-2.1.html).
   This file is the whole of the ported part, on its own so that it can be replaced. */

const flip = i => -i - 2;

function wclear(mark, lemax, w, n) {
  if (mark < 2 || mark + lemax < 0 || mark > 2 ** 30) { for (let k = 0; k < n; k++) if (w[k] !== 0) w[k] = 1; mark = 2; }
  return mark;
}

/* Cp, Ci0: the whole symmetric pattern without its diagonal. Returns the elimination order. */
export function amd(n, Cp0, Ci0) {
  const Cp = new Int32Array(n + 1); Cp.set(Cp0.subarray(0, n + 1));
  let cnz = Cp[n];
  const nzmax = cnz + Math.floor(cnz / 5) + 2 * n + 16;
  const Ci = new Int32Array(nzmax); Ci.set(Ci0.subarray(0, cnz));
  const P = new Int32Array(n + 1), mk = () => new Int32Array(n + 1);
  const len = mk(), nv = mk(), next = mk(), head = mk(), elen = mk(), degree = mk(), w = mk(), hhead = mk(), last = P;
  const dense = Math.min(n - 2, Math.max(16, Math.floor(10 * Math.sqrt(n))));
  for (let k = 0; k < n; k++) len[k] = Cp[k + 1] - Cp[k];
  len[n] = 0;
  for (let i = 0; i <= n; i++) { head[i] = -1; last[i] = -1; next[i] = -1; hhead[i] = -1; nv[i] = 1; w[i] = 1; elen[i] = 0; degree[i] = len[i]; }
  let mark = wclear(0, 0, w, n), nel = 0, mindeg = 0, lemax = 0;
  elen[n] = -2; Cp[n] = -1; w[n] = 0;
  for (let i = 0; i < n; i++) {
    const d = degree[i];
    if (d === 0) { elen[i] = -2; nel++; Cp[i] = -1; w[i] = 0; }
    else if (d > dense) { nv[i] = 0; elen[i] = -1; nel++; Cp[i] = flip(n); nv[n]++; }
    else { if (head[d] !== -1) last[head[d]] = i; next[i] = head[d]; head[d] = i; }
  }
  while (nel < n) {
    let k = -1;
    for (; mindeg < n && (k = head[mindeg]) === -1; mindeg++);
    if (next[k] !== -1) last[next[k]] = -1;
    head[mindeg] = next[k];
    const elenk = elen[k];
    let nvk = nv[k];
    nel += nvk;
    if (elenk > 0 && cnz + mindeg >= nzmax) {
      for (let j = 0; j < n; j++) { const p = Cp[j]; if (p >= 0) { Cp[j] = Ci[p]; Ci[p] = flip(j); } }
      let q = 0;
      for (let p = 0; p < cnz;) {
        const j = flip(Ci[p++]);
        if (j >= 0) { Ci[q] = Cp[j]; Cp[j] = q++; for (let k3 = 0; k3 < len[j] - 1; k3++) Ci[q++] = Ci[p++]; }
      }
      cnz = q;
    }
    let dk = 0, p = Cp[k];
    nv[k] = -nvk;
    const pk1 = elenk === 0 ? p : cnz;
    let pk2 = pk1;
    for (let k1 = 1; k1 <= elenk + 1; k1++) {
      let e, pj, ln;
      if (k1 > elenk) { e = k; pj = p; ln = len[k] - elenk; } else { e = Ci[p++]; pj = Cp[e]; ln = len[e]; }
      for (let k2 = 1; k2 <= ln; k2++) {
        const i = Ci[pj++], nvi = nv[i];
        if (nvi <= 0) continue;
        dk += nvi; nv[i] = -nvi; Ci[pk2++] = i;
        if (next[i] !== -1) last[next[i]] = last[i];
        if (last[i] !== -1) next[last[i]] = next[i]; else head[degree[i]] = next[i];
      }
      if (e !== k) { Cp[e] = flip(k); w[e] = 0; }
    }
    if (elenk !== 0) cnz = pk2;
    degree[k] = dk; Cp[k] = pk1; len[k] = pk2 - pk1; elen[k] = -2;
    mark = wclear(mark, lemax, w, n);
    for (let pk = pk1; pk < pk2; pk++) {
      const i = Ci[pk], eln = elen[i];
      if (eln <= 0) continue;
      const nvi = -nv[i], wnvi = mark - nvi;
      for (let q = Cp[i]; q <= Cp[i] + eln - 1; q++) { const e = Ci[q]; if (w[e] >= mark) w[e] -= nvi; else if (w[e] !== 0) w[e] = degree[e] + wnvi; }
    }
    for (let pk = pk1; pk < pk2; pk++) {
      const i = Ci[pk], p1 = Cp[i], p2 = p1 + elen[i] - 1;
      let pn = p1, h = 0, d = 0;
      for (let q = p1; q <= p2; q++) {
        const e = Ci[q];
        if (w[e] !== 0) { const dext = w[e] - mark; if (dext > 0) { d += dext; Ci[pn++] = e; h += e; } else { Cp[e] = flip(k); w[e] = 0; } }
      }
      elen[i] = pn - p1 + 1;
      const p3 = pn, p4 = p1 + len[i];
      for (let q = p2 + 1; q < p4; q++) { const j = Ci[q], nvj = nv[j]; if (nvj <= 0) continue; d += nvj; Ci[pn++] = j; h += j; }
      if (d === 0) { Cp[i] = flip(k); const nvi = -nv[i]; dk -= nvi; nvk += nvi; nel += nvi; nv[i] = 0; elen[i] = -1; }
      else {
        degree[i] = Math.min(degree[i], d);
        Ci[pn] = Ci[p3]; Ci[p3] = Ci[p1]; Ci[p1] = k; len[i] = pn - p1 + 1;
        h = h % n; next[i] = hhead[h]; hhead[h] = i; last[i] = h;
      }
    }
    degree[k] = dk; lemax = Math.max(lemax, dk);
    mark = wclear(mark + lemax, lemax, w, n);
    for (let pk = pk1; pk < pk2; pk++) {
      let i = Ci[pk];
      if (nv[i] >= 0) continue;
      const h = last[i]; i = hhead[h]; hhead[h] = -1;
      for (; i !== -1 && next[i] !== -1; i = next[i], mark++) {
        const ln = len[i], eln = elen[i];
        for (let q = Cp[i] + 1; q <= Cp[i] + ln - 1; q++) w[Ci[q]] = mark;
        let jlast = i;
        for (let j = next[i]; j !== -1;) {
          let ok = len[j] === ln && elen[j] === eln;
          for (let q = Cp[j] + 1; ok && q <= Cp[j] + ln - 1; q++) if (w[Ci[q]] !== mark) ok = false;
          if (ok) { Cp[j] = flip(i); nv[i] += nv[j]; nv[j] = 0; elen[j] = -1; j = next[j]; next[jlast] = j; }
          else { jlast = j; j = next[j]; }
        }
      }
    }
    let q = pk1;
    for (let pk = pk1; pk < pk2; pk++) {
      const i = Ci[pk], nvi = -nv[i];
      if (nvi <= 0) continue;
      nv[i] = nvi;
      const d = Math.min(degree[i] + dk - nvi, n - nel - nvi);
      if (head[d] !== -1) last[head[d]] = i;
      next[i] = head[d]; last[i] = -1; head[d] = i; mindeg = Math.min(mindeg, d); degree[i] = d; Ci[q++] = i;
    }
    nv[k] = nvk;
    if ((len[k] = q - pk1) === 0) { Cp[k] = -1; w[k] = 0; }
    if (elenk !== 0) cnz = q;
  }
  for (let i = 0; i < n; i++) Cp[i] = flip(Cp[i]);
  for (let j = 0; j <= n; j++) head[j] = -1;
  for (let j = n; j >= 0; j--) { if (nv[j] > 0) continue; next[j] = head[Cp[j]]; head[Cp[j]] = j; }
  for (let e = n; e >= 0; e--) { if (nv[e] <= 0) continue; if (Cp[e] !== -1) { next[e] = head[Cp[e]]; head[Cp[e]] = e; } }
  let k = 0;
  for (let i = 0; i <= n; i++) {
    if (Cp[i] !== -1) continue;
    let top = 0; w[0] = i;
    while (top >= 0) { const q = w[top], c = head[q]; if (c === -1) { top--; P[k++] = q; } else { head[q] = next[c]; w[++top] = c; } }
  }
  const out = new Int32Array(n); let m = 0;
  for (let i = 0; i <= n && m < n; i++) if (P[i] < n) out[m++] = P[i];
  return out;
}
