/* Solar Farm Site Optimiser: farm-kit's builder shell, under the names this builder calls it by,
 * and the few things the shell has no word for. */
import { num, save, dialog, toast as say } from '../../../farm-kit/builder-shell.js';
export { esc, dock, tabs, menu, dialog, dialogOpen, closeDialog, history, pickFile } from '../../../farm-kit/builder-shell.js';

export const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)], fmt = num;
/* Markup to its first element. */
export const make = html => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
export const phone = () => innerWidth < 768;
export const debounce = (f, ms) => { let t; const g = (...a) => { clearTimeout(t); t = setTimeout(() => f(...a), ms); }; g.now = (...a) => { clearTimeout(t); f(...a); }; g.stop = () => clearTimeout(t); return g; };
/* kind: 'warn' or 'bad'. action and run: a button on it. */
export const toast = (text, o = {}) => say(text, o.kind, o.action && { name: o.action, run: o.run });
export const download = (name, data, type = 'text/plain') => save(data instanceof Blob ? data : new Blob([data], { type }), name);
/* A window with fields in it. foot: its buttons, or '' for none. o: what else the shell's dialog takes. */
export const formDialog = (title, body, foot, o = {}) => dialog({ id: 'fkAsk', title, foot, width: 720, ...o, body: `<div class="fk-form">${body}</div>` });
