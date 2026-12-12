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
      target: ['.ctrl-tabs', '#tab-costs'],
      onEnter: function () { tlrTab('costs'); },
      title: '④ Land and costs',
      body: '<ul><li>Construction a kilometre, the easement width, an angle point</li>' +
            '<li>Each land type: a build factor, a land price, or avoid it</li></ul>'
    },
    {
      target: '#runBtn',
      onEnter: function () { tlrTab('route'); },
      title: '⑤ Find the route',
      body: 'Press Find route (Ctrl+Enter) after a change. A corridor outside the Quick Starts downloads its land use from OpenStreetMap first.'
    },
    {
      target: '#mapWrap',
      onEnter: tlrResults,
      title: '⑥ Read the map',
      body: '<ul><li>The route in blue, its angle points as dots, the straight line dashed</li>' +
            '<li>Land shows what the router saw; striped land is avoided</li>' +
            '<li>Searched shows the cells it tried</li></ul>'
    },
    {
      target: '.metrics',
      onEnter: tlrResults,
      title: '⑦ The answer',
      body: 'Length against the straight line, the estimated cost, the angle points and how much of the grid was searched.'
    },
    {
      target: '#tableCard',
      onEnter: tlrResults,
      title: '⑧ Land crossed',
      body: '<ul><li>Opens from its chevron</li>' +
            '<li>Kilometres and cost in each land type, beside the straight line</li>' +
            '<li>GeoJSON and KML for the route sit above the map</li></ul>'
    },
    {
      target: null,
      title: '✅ You are all set',
      body: '<ul><li>Drag a marker or change a price, then find the route again</li>' +
            '<li>Replay this tour with the 🧭 button</li></ul>'
    }
  ]
};
