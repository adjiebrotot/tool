// Small helpers for the files beside this one.
// 1234.5 as an English report prints it, and as an Indonesian one does.
export const grp = (n, d = 0) => n.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
export const grpId = (n, d = 0) => n.toLocaleString('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d });
export const sum = a => a.reduce((p, q) => p + q, 0);
