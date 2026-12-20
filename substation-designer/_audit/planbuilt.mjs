// Every template drawn plan-first: handbuilt.mjs with --plan (see there). No browser.
//
//   node substation-designer/_audit/planbuilt.mjs [template ...] [--verbose]
process.argv.push('--plan');
await import('./handbuilt.mjs');
