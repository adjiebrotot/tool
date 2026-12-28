/* IEC 60287 for three single-core cables, written from the clauses alone and for one cable only: the
   132 kV 630 mm2 copper cable of TB 880, case 0. It shares nothing with the page's calculator. */
export function replay(form, bond, S = 0) {
  const r = { con: 15.15, cs: 16.65, ins: 32.15, is: 33.45, sh: 34.25, jk: 37.75 }, w = 314.1592653589793, L = 1, mm = 1e-3, De = 2 * r.jk * mm; if (form === 'tre') S = De * 1.0005;
  const R20 = 0.0283e-3, a = 0.00393, aS = 0.00403, As = Math.PI * (r.sh ** 2 - r.is ** 2) * 1e-6, Rs20 = 2.84e-8 / As, f = Math.log, pi = Math.PI, jac = form === 'tre' ? 1.6 : 1;
  const T1 = (2.5 * f(r.cs / r.con) + 3.5 * f(r.ins / r.cs) + 2.5 * f(r.is / r.ins)) / 2 / pi, T3 = jac * 3.5 * f(r.jk / r.sh) / 2 / pi, u = 2 * L / De, alone = f(u + Math.sqrt(u * u - 1)) / 2 / pi, tre = 1.5 / pi * (f(2 * u) - 0.63);
  const C = 2.5e-9 / 18 / f(r.ins / r.cs), Wd = w * C * (132e3 / Math.sqrt(3)) ** 2 * 0.001;
  const x4 = R => (8 * pi * 50e-7 / R) ** 2, q = 2 * r.con * mm / S, d = (r.is + r.sh) * mm, ts = 0.8, Ds = 2 * r.sh;
  const rac = t => { const R = R20 * (1 + a * (t - 20)), ys = x4(R) / (192 + 0.8 * x4(R)); return R * (1 + ys + ys * q * q * (0.312 * q * q + 1.18 / (ys + 0.27))); };
  // each cable at its own temperature; the hottest at 90 C
  let I = 800, tc = [90, 90, 90], ts_ = [78, 78, 78], l = [0, 0, 0], Rac = [0, 0, 0];
  for (let n = 0; n < 400; n++) {
    Rac = tc.map(rac); l = [0, 1, 2].map(i => {
      const R1 = 2.84e-8 * (1 + aS * (ts_[i] - 20)), Rs = Rs20 * (1 + aS * (ts_[i] - 20)), X = 2 * w * 1e-7 * f(2 * S / d), Xm = 2 * w * 1e-7 * f(2), m = w * 1e-7 / Rs, k = Rs / Rac[i], p = d / 2 / S, b1 = Math.sqrt(4 * pi * w / (1e7 * R1)), gs = 1 + (ts / Ds) ** 1.74 * (b1 * Ds / 1000 - 1.6), tail = (b1 * ts) ** 4 / 12e12, base = m * m / (1 + m * m) * p * p;
      const c = m <= 0.1 ? 0 : 1, eddy = form === 'tre' ? 3 * base * (1 + c * (1.14 * m ** 2.45 + 0.33) * p ** (0.92 * m + 1.66)) : i === 1 ? 6 * base * (1 + c * 0.86 * m ** 3.08 * p ** (1.4 * m + 0.7)) : i === 0 ? 1.5 * base * (1 + c * (4.7 * m ** 0.7 * p ** (0.16 * m + 2) + 21 * m ** 3.3 * p ** (1.47 * m + 5.06))) : 1.5 * base * (1 + c * (0.74 * (m + 2) * Math.sqrt(m) / (2 + (m - 0.3) ** 2) * p ** (m + 1) + 0.92 * m ** 3.7 * p ** (m + 2)));
      let v = k * (gs * eddy + tail); if (bond === 'single') return v;
      // bonded at both ends, TB 880 keeps this much of the eddy loss: 5.3.6 of the standard, for any conductor
      const Mf = form === 'tre' ? Rs / X : Rs / (X + Xm), Nf = form === 'tre' ? Mf : Rs / (X - Xm / 3); v *= (4 * Mf ** 2 * Nf ** 2 + (Mf + Nf) ** 2) / (4 * (Mf ** 2 + 1) * (Nf ** 2 + 1)); if (form === 'tre') return v + k / (1 + (Rs / X) ** 2);
      const P = X + Xm, Q = X - Xm / 3, A = 0.75 * P * P / (Rs * Rs + P * P), B = 0.25 * Q * Q / (Rs * Rs + Q * Q), D = 2 * Rs * P * Q * Xm / Math.sqrt(3) / ((Rs * Rs + Q * Q) * (Rs * Rs + P * P)); return v + (i === 1 ? k * Q * Q / (Rs * Rs + Q * Q) : k * (A + B + (i === 2 ? D : -D)));
    });
    const W = [0, 1, 2].map(i => I * I * Rac[i] * (1 + l[i]) + Wd), rise = i => form === 'tre' ? tre * W[i] : W.reduce((s, v, j) => s + v * (i === j ? alone : f(Math.hypot(2 * L, (i - j) * S) / Math.abs(i - j) / S) / 2 / pi), 0);
    const t = [0, 1, 2].map(i => 20 + rise(i) + W[i] * T3 + (I * I * Rac[i] + Wd / 2) * T1), hot = Math.max(...t);
    ts_ = ts_.map((v, i) => v + 0.5 * (t[i] - (I * I * Rac[i] + Wd / 2) * T1 - v)); tc = tc.map((v, i) => v + 0.5 * (t[i] - v)); I *= Math.sqrt(70 / (hot - 20)) ** 0.5;
  }
  const i = tc.indexOf(Math.max(...tc)); return { I, Rac: Rac[i], l1: l[i], T: T1 + T3 + (form === 'tre' ? tre : alone) };
}
