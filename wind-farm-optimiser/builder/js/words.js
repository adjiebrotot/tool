/* Money and energy, as the tool writes them */
import { num } from '../../../farm-kit/builder-shell.js';
export const usd = v => { const a = Math.abs(v), s = v < 0 ? '−' : ''; return s + (a >= 9.995e8 ? `US$${num(a / 1e9, 2)}B` : a >= 9.95e7 ? `US$${num(a / 1e6)}M` : a >= 9.95e5 ? `US$${num(a / 1e6, 1)}M` : `US$${num(a)}`); };
export const gwh = mwh => (Math.abs(mwh) >= 99500 ? num(mwh / 1000) : num(mwh / 1000, 1)) + ' GWh';
export const pct = (v, dp = 1) => num(v * 100, dp) + '%';
export const wakes = R => { const a = R.wake * 100, b = R.wakeUp == null ? a : R.wakeUp * 100; return Math.abs(a - b) < 0.05 ? num(a, 1) + '%' : `${num(a, 1)} to ${num(b, 1)}%`; };
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const day = s => { const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(s || ''); return m ? `${+m[3]} ${MON[m[2] - 1]} ${m[1]}` : s || ''; };
