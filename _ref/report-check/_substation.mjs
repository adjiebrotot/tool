// What the three reports of the Substation Designer share: how its page is opened, and the designs they are made of.
// Everything here runs in the page, so each function brings in what it needs by itself.
export const TOOL = 'substation-designer/builder';
export const page = {
  tool: TOOL, run: null, wait: 100000,
  before: () => { localStorage.setItem('abt:ctrl:/substation-designer/builder/', '1'); },
  ready: () => !!window.SDB && !!SDB.S && typeof ToolReport !== 'undefined',
  // A template by its id, a design made by hand for the audits (hand:0 …), one at work with every status in it, or the bare land
  open: async k => {
    const at = '/substation-designer/', G = await import(at + 'builder/js/generator.js'), M = await import(at + 'builder/js/model.js'), of = id => G.generate(G.TEMPLATES.find(t => t.id === id).o);
    const [kind, n] = k.split(':'), d = kind === 'brown' ? (await import(at + '_audit/brownfield.mjs')).brownfield(of(n)) : kind === 'hand' ? (await import(at + '_audit/brownfield.mjs')).arrangementsByHand()[+n] : kind === 'bare' ? M.bareDesign() : of(k);
    SDB.load(d, k); document.getElementById('sdbStart').hidden = true;
  },
  // (opened anew each time: a button in it is brought up to date as it opens)
  show: () => { const m = document.getElementById('sdbExportMenu'), b = document.getElementById('sdbExport'); if (!m.hidden) b.click(); b.click(); },
  engine: /browser|three\.js|WebGL|canvas|click|button|GitHub|JavaScript|SDB|template/i,
};
// A change made to the design on screen: fn(d) in the page
export const edit = (fn, arg) => new Function('return (async () => { const d = JSON.parse(JSON.stringify(SDB.d)); await (' + fn + ')(d, ' + JSON.stringify(arg === undefined ? null : arg) + '); SDB.load(d, "edited"); document.getElementById("sdbStart").hidden = true; })()');
export const NAMED = edit(d => { Object.assign(d.meta, { title: 'Upper Kiewa Valley Regional Terminal Station and Switching Yard', project: 'Eastern Reinforcement', client: 'Alpine Grid', site: 'Lot 4, Falls Road, Mount Beauty', designed: 'A. Rahman', checked: 'B. Okafor', approved: 'C. Lindqvist', status: 'For review' }); });
// Lightning masts on a grid over the whole land, high enough that nothing is reached
export const MASTS = edit((d, h) => { for (let x = 6, n = 0; x < d.site.W; x += 14) for (let y = 6; y < d.site.D; y += 14) d.items.push({ id: 'lm' + ++n, type: 'mast', x, y, rot: 0, desig: 'LM' + n, P: { h } }); }, 30);
export const grp = (x, d = 0) => Number(x).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
