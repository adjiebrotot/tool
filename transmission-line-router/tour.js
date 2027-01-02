/* Guided-tour config for the Transmission Line Optimal Router.
   The shared engine (../tour-shared.js) reads this object. The steps on the results find a
   route first when the one on screen is stale (window.__TLR_TOUR, in script.js); the tour
   never changes the reader's inputs. */
function tlrTab(name) {
  var tab = document.querySelector('.ctrl-tab[data-tab="' + name + '"]');
  if (tab && !tab.classList.contains('active')) tab.click();
}
function tlrResults() {
  if (window.__TLR_TOUR) return window.__TLR_TOUR.ensureResults();
}
window.__TOUR = {
  seenKey: 'tlr-tour-v1-seen',
  launchLabel: '🧭 Tour',
  guide: 'guides/',
  steps: [
    {
      target: null,
      title: '👋 Welcome to the Transmission Line Optimal Router',
      body: 'Two ends on a map, a price for each kind of land, and the cheapest line between them. About a minute.'
    },
    {
      target: '.quick-start-row',
      title: '① Start from a real corridor',
      body: '<ul><li>Bunbury, Hunter Valley or West Java, substation to substation</li>' +
            '<li>Each one carries its own map data and finds its route</li>' +
            '<li>Save or open your own from the same row</li></ul>'
    },
    {
      target: '#endsGroup',
      onEnter: function () { tlrTab('route'); },
      title: '② The two ends',
      body: '<ul><li>Type a place and press Enter, or a latitude and longitude</li>' +
            '<li>The pin picks a point on the map; drag a marker to move it</li></ul>'
    },
    {
      target: '#searchGroup',
      onEnter: function () { tlrTab('route'); },
      title: '③ How widely and how finely',
      body: '<ul><li>Corridor width: how far the line may stray from straight</li>' +
            '<li>Grid cell and angle resolution set how finely the land is searched</li>' +
            '<li>The <strong>approach zone</strong> lets a line reach a substation in town</li></ul>'
    },
    {
      target: ['.ctrl-tabs', '#tab-land'],
      onEnter: function () { tlrTab('land'); },
      title: '④ The land',
      body: '<ul><li>Terrain from the slope of the ground: rolling, hilly and mountainous ground each cost more to build on</li>' +
            '<li>Ground steeper than Too steep is avoided</li>' +
            '<li>Each land type: a build factor and a land price, or Avoid with a gap kept clear round it (crossed only where nothing goes round, drawn red)</li></ul>'
    },
    {
      target: ['.ctrl-tabs', '#tab-costs'],
      onEnter: function () { tlrTab('costs'); },
      title: '⑤ The line’s costs',
      body: 'Construction a kilometre on flat open land, the easement width and what an angle point adds. The Towers tab beside it also places the towers.'
    },
    {
      target: '#runBtn',
      onEnter: function () { tlrTab('route'); },
      title: '⑥ Find the route',
      body: 'Press Find route (Ctrl+Enter) after a change. A corridor outside the Quick Starts downloads its land use from OpenStreetMap first.'
    },
    {
      target: '#mapWrap',
      onEnter: tlrResults,
      title: '⑦ Read the map',
      body: '<ul><li>The route in blue, its angle points as dots, the straight line dashed</li>' +
            '<li>Land shows what the router saw; striped land is avoided, brown stripes too steep</li>' +
            '<li>Searched shows the cells it tried</li></ul>'
    },
    {
      target: '.metrics',
      onEnter: tlrResults,
      title: '⑧ The answer',
      body: 'What the least-cost route costs, in one sentence. Under it, its length, what it saves on the straight line, and the angle points.'
    },
    {
      target: '#tableCard',
      onEnter: tlrResults,
      title: '⑨ Cost breakdown',
      body: '<ul><li>Opens from its chevron</li>' +
            '<li>Kilometres and cost in each land type, split into construction, slope and easement, down to the estimated cost</li>' +
            '<li>Share, above the map, saves the map as a picture and the route as GeoJSON or KML</li></ul>'
    },
    {
      target: null,
      title: '✅ You are all set',
      body: '<ul><li>Drag a marker or change a price, then find the route again</li>' +
            '<li>Replay this tour with the 🧭 button</li></ul>'
    }
  ]
};
