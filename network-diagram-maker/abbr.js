/* ── ABBREVIATIONS: this tool's terms (SharedAbbr in ../shared.js) ──
   Loaded right after shared.js on every page of this tool, so no other tool
   downloads them and the same letters can mean something else elsewhere.
   Site-wide terms ('*') stay in shared.js. */

/* ── Project Schedule Network Diagram Maker ── */
SharedAbbr.glossary('network-diagram-maker', {
  CPM: ['Critical Path Method', 'the forward and backward pass that finds each task’s float and the chain with none'],
  WBS: ['Work Breakdown Structure', 'the project split into phases and tasks, numbered 1, 1.1, 1.1.1'],
  AOA: ['Activity on Arrow', 'a network where each task is an arrow between two events'],
  AON: ['Activity on Node', 'a network where each task is a box and arrows are the links'],
  ADM: ['Arrow Diagramming Method', 'another name for the activity on arrow network'],
  PDM: ['Precedence Diagramming Method', 'another name for the activity on node network, with FS, SS, FF and SF links'],
  PERT: ['Program Evaluation and Review Technique', 'a network method that adds a spread of durations to the critical path'],
  FS: ['Finish-to-Start', 'the successor starts once the predecessor finishes'],
  SS: ['Start-to-Start', 'the successor starts once the predecessor starts'],
  FF: ['Finish-to-Finish', 'the successor finishes once the predecessor finishes'],
  SF: ['Start-to-Finish', 'the successor finishes once the predecessor starts'],
  EET: ['Earliest Event Time', 'the soonest an event can happen, in time from the project start'],
  LET: ['Latest Event Time', 'the latest an event can happen without delaying the finish']
});
