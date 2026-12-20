/* Guided-tour config for the Dynamic Line Rating Simulator.
   The shared engine (../tour-shared.js) reads this object. The steps on the results rate the
   line first when the figures on screen are stale (window.__DLR_TOUR, in script.js); the tour
   never changes the reader's inputs. */
function dlrTab(name) {
  var tab = document.querySelector('.ctrl-tab[data-tab="' + name + '"]');
  if (tab && !tab.classList.contains('active')) tab.click();
}
function dlrResults() {
  if (window.__DLR_TOUR) return window.__DLR_TOUR.ensureResults();
}
window.__TOUR = {
  seenKey: 'dlr-tour-v1-seen',
  launchLabel: '🧭 Tour',
  guide: 'guides/',
  steps: [
    {
      target: null,
      title: '👋 Welcome to the Dynamic Line Rating Simulator',
      body: 'A line on a map, a year of its weather, and the current it can carry each hour by IEEE 738 and CIGRE TB 601. About a minute.'
    },
    {
      target: '.quick-start-row',
      title: '① Start from a real line',
      body: '<ul><li>Bunbury, Hunter Valley or West Java, substation to substation, with 2025\'s weather</li>' +
            '<li>Save or open your own from the same row</li></ul>'
    },
    {
      target: '#endsGroup',
      onEnter: function () { dlrTab('weather'); },
      title: '② The two ends',
      body: '<ul><li>Type a place and press Enter, or a latitude and longitude</li>' +
            '<li>The pin picks a point on the map; drag a marker to move it</li>' +
            '<li>The bearing sets the angle the wind meets the line at</li></ul>'
    },
    {
      target: '#sourceGroup',
      onEnter: function () { dlrTab('weather'); },
      title: '③ The weather',
      body: '<ul><li>NASA POWER: hourly air temperature, wind and sunlight at the midpoint, for up to a year</li>' +
            '<li>CSV file: your own station or SCADA data, with a current column if you have one</li></ul>'
    },
    {
      target: ['.ctrl-tabs', '#tab-line'],
      onEnter: function () { dlrTab('line'); },
      title: '④ The conductor',
      body: 'Its type, how many a phase, the hottest it may run, and a load to test against the rating.'
    },
    {
      target: ['.ctrl-tabs', '#tab-assume'],
      onEnter: function () { dlrTab('assume'); },
      title: '⑤ The assumptions',
      body: 'The standard, how the sun is counted, a factor on the wind for sheltered spans, and the weather the static rating is set for.'
    },
    {
      target: '#runBtn',
      onEnter: function () { dlrTab('weather'); },
      title: '⑥ Rate the line',
      body: 'Press Rate the line (Ctrl+Enter) after a change. A line or dates outside the Quick Starts download from NASA POWER first.'
    },
    {
      target: '.metrics',
      onEnter: dlrResults,
      title: '⑦ The answer',
      body: 'How often the weather beats the static rating, the firm rating (the one met 95% of hours) and, with a load, how hot the conductor ran.'
    },
    {
      target: '#durCard',
      onEnter: dlrResults,
      title: '⑧ Every hour, sorted',
      body: 'The duration curve sorts every hour from the highest rating to the lowest: read across from a current to see the share of hours the line could carry it.'
    },
    {
      target: '#timeSection .time-head',
      onEnter: dlrResults,
      title: '⑨ Through the period',
      body: '<ul><li>Full range: each day\'s lowest rating, and its highest temperature and weather</li>' +
            '<li>Typical day: the mean of each hour over a season, to see the afternoon dip</li></ul>'
    },
    {
      target: '#wxCard',
      onEnter: dlrResults,
      title: '⑩ Why it moved',
      body: 'The weather behind it: air temperature, wind speed and angle, sunlight, and the heat balance at the maximum temperature.'
    }
  ]
};
