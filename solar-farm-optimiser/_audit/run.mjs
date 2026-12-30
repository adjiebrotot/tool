// The Solar Farm Site Optimiser's audit: node solar-farm-optimiser/_audit/run.mjs [section ...]
// Each section is a program of its own, so they run side by side, three at a time. README.md says what each one holds.
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { HERE } from './lib.mjs';
const SECTIONS = { energy: [['energy']], battery: [['battery']], money: [['money']], technologies: [['technologies']], ground: [['ground']], heights: [['heights']], layout: [['layout']], builder: [['builder', 'table', 'station'], ['builder', 'battery', 'locked'], ['builder', 'travels']], files: [['files', 'merredin', 'nyngan'], ['files', 'java', 'words'], ['files', 'words2']] };
const ask = process.argv.slice(2), odd = ask.filter(a => !SECTIONS[a]); if (odd.length) { console.log(`no section ${odd.join(', ')}. There are: ${Object.keys(SECTIONS).join(', ')}`); process.exit(2); }
// The long ones first, so nothing long is left to run alone
const long = ['heights', 'layout', 'ground', 'builder', 'files'], jobs = Object.entries(SECTIONS).filter(([k]) => !ask.length || ask.includes(k)).sort(([a], [b]) => (long.indexOf(a) + 9) % 9 - (long.indexOf(b) + 9) % 9).flatMap(([, l]) => l), bad = [], t0 = Date.now(); let pass = 0;
const one = job => new Promise(ok => { const [file, ...parts] = job, name = job.join(' '), t = Date.now(), p = spawn(process.execPath, [join(HERE, file + '.mjs'), ...parts]); let out = ''; p.stdout.on('data', d => { out += d; }); p.stderr.on('data', d => { out += d; }); p.on('close', code => { pass += (out.match(/^ {2}pass/gm) || []).length; if (code) bad.push(name); console.log(`\n== ${name} (${((Date.now() - t) / 1000).toFixed(0)} s)${code ? ' ✗' : ''}\n${out.trimEnd()}`); ok(); }); });
let i = 0; await Promise.all([0, 1, 2].map(async () => { while (i < jobs.length) await one(jobs[i++]); }));
console.log(`\n${bad.length ? `✗ failed: ${bad.join(', ')}. ` : ''}${pass} tests passed in ${((Date.now() - t0) / 1000).toFixed(0)} s`); process.exitCode = bad.length ? 1 : 0;
