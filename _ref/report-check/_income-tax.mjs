// What the two Global Income Tax Calculator checks share: the diagram over each job's breakdown, held to the engine's own lines.
// jobs: the results as taken in the page, with lines [[kind, amount]] · flows: the diagrams' SVG, in the report's order.
// Every tax and contribution has to be named with its amount, and the bars on the right have to add up to those on the left.
export function flowFacts(jobs, flows) {
  const out = [], say = (what, ok, detail) => out.push([5, what, ok ? /./ : detail]);
  const drawn = jobs.filter(j => {
    const cuts = j.lines.filter(l => l[0] !== 'benefit' && l[1] >= 0.5), taken = cuts.reduce((t, l) => t + l[1], 0);
    return j.gross > 0 && j.net >= 0 && taken <= j.gross + 0.5 && (cuts.length || j.benefit >= 0.5);
  });
  say('a diagram for each job that something is taken from', flows.length === drawn.length, drawn.length + ' diagrams, not ' + flows.length);
  if (flows.length !== drawn.length) return out;
  drawn.forEach((j, i) => {
    const svg = flows[i], who = 'diagram ' + (i + 1) + ': ';
    const words = [...svg.matchAll(/<text[^>]*>([^<]*)</g)].map(m => m[1]), amounts = words.map(w => Math.round(+w.split(' · ')[0].replace(/\D/g, '')));
    const has = v => amounts.some(a => Math.abs(a - v) <= 1.01), lost = [['gross pay', j.gross], ['take-home pay', j.net], ...j.lines].filter(l => l[1] >= 0.5 && !has(l[1]));
    say(who + 'every amount is in it', !lost.length, 'missing ' + lost.map(l => l.join(' ')).join(', '));
    const bars = [...svg.matchAll(/<rect x="([\d.]+)"[^>]* height="([\d.]+)"/g)].map(m => [+m[1], +m[2]]), xs = bars.map(b => b[0]);
    const side = x => bars.filter(b => b[0] === x).map(b => b[1]), total = a => a.reduce((t, v) => t + v, 0), L = side(Math.min(...xs)), R = side(Math.max(...xs));
    // A bar under one pixel is drawn as one.
    say(who + 'what goes in comes out', Math.abs(total(L) - total(R)) < 0.05 + R.concat(L).filter(h => h === 1).length, 'in ' + total(L).toFixed(1) + ', out ' + total(R).toFixed(1));
    if (j.net >= 0.5) say(who + 'take-home pay has its share of the height', Math.abs(R[0] / total(L) - j.net / (j.gross + j.benefit)) < 0.01, (j.net / (j.gross + j.benefit)).toFixed(3) + ', not ' + (R[0] / total(L)).toFixed(3));
  });
  return out;
}
