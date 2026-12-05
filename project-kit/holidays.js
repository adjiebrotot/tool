/* Holiday lists for the Business days calendar's Quick Starts.

   Each list is the public holidays a region gazetted for the year, with the
   extra days already given where a holiday falls on a weekend (Christmas Day
   on a Saturday is followed by a holiday on Monday 27 December, and so on).
   So a list is read with "Enforce in-lieu holiday" off: it already holds
   the in-lieu days the region gives, and none it does not (Victoria gives
   none for Anzac Day on a Sunday, Singapore none for a Saturday).
   Part-day holidays (Christmas Eve evening in Queensland) are left out.

   Sources, read December 2026:
     WA   wa.gov.au, Public holidays in Western Australia (2026 and 2027 table)
     NSW  nsw.gov.au, NSW public holidays 2026 to 2027 (the Bank Holiday on
          2 August is not a declared public holiday, so it is left out)
     VIC  business.vic.gov.au, Victorian public holidays 2027 (the Friday
          before the AFL Grand Final is subject to the AFL schedule: the last
          Friday of September is given until it is announced)
     QLD  qld.gov.au, Queensland public holidays (the Royal Queensland Show is
          the Brisbane area only)
     ID   SKB 3 Menteri on libur nasional and cuti bersama 2027 (signed 15
          September 2026): 18 national holidays and 8 days of cuti bersama
     SG   mom.gov.sg, Public holidays for 2027 (press release, 18 June 2026)
   Loaded as window.PSHolidays, or in Node through module.exports.          */
(function (global) {
  'use strict';
  var AU_XMAS = [
    ['2027-12-25', 'Christmas Day'], ['2027-12-26', 'Boxing Day'],
    ['2027-12-27', 'Christmas Day (additional day)'], ['2027-12-28', 'Boxing Day (additional day)']
  ];
  var LIST = [
    { key: 'wa-2027', label: 'WA 2027', region: 'Western Australia', days: [
      ['2027-01-01', "New Year's Day"], ['2027-01-26', 'Australia Day'], ['2027-03-01', 'Labour Day'],
      ['2027-03-26', 'Good Friday'], ['2027-03-28', 'Easter Sunday'], ['2027-03-29', 'Easter Monday'],
      ['2027-04-25', 'Anzac Day'], ['2027-04-26', 'Anzac Day (additional day)'], ['2027-06-07', 'Western Australia Day'],
      ['2027-09-27', "King's Birthday"]].concat(AU_XMAS) },
    { key: 'nsw-2027', label: 'NSW 2027', region: 'New South Wales', days: [
      ['2027-01-01', "New Year's Day"], ['2027-01-26', 'Australia Day'], ['2027-03-26', 'Good Friday'],
      ['2027-03-27', 'Easter Saturday'], ['2027-03-28', 'Easter Sunday'], ['2027-03-29', 'Easter Monday'],
      ['2027-04-25', 'Anzac Day'], ['2027-04-26', 'Anzac Day (additional day)'], ['2027-06-14', "King's Birthday"],
      ['2027-10-04', 'Labour Day']].concat(AU_XMAS) },
    { key: 'vic-2027', label: 'VIC 2027', region: 'Victoria', days: [
      ['2027-01-01', "New Year's Day"], ['2027-01-26', 'Australia Day'], ['2027-03-08', 'Labour Day'],
      ['2027-03-26', 'Good Friday'], ['2027-03-27', 'Saturday before Easter Sunday'], ['2027-03-28', 'Easter Sunday'],
      ['2027-03-29', 'Easter Monday'], ['2027-04-25', 'Anzac Day'], ['2027-06-14', "King's Birthday"],
      ['2027-09-24', 'Friday before the AFL Grand Final (to be confirmed)'], ['2027-11-02', 'Melbourne Cup']].concat(AU_XMAS) },
    { key: 'qld-2027', label: 'QLD 2027', region: 'Queensland', days: [
      ['2027-01-01', "New Year's Day"], ['2027-01-26', 'Australia Day'], ['2027-03-26', 'Good Friday'],
      ['2027-03-27', 'The day after Good Friday'], ['2027-03-28', 'Easter Sunday'], ['2027-03-29', 'Easter Monday'],
      ['2027-04-26', 'Anzac Day'], ['2027-05-03', 'Labour Day'], ['2027-08-11', 'Royal Queensland Show (Brisbane area)'],
      ['2027-10-04', "King's Birthday"]].concat(AU_XMAS) },
    { key: 'id-2027', label: 'Indonesia 2027', region: 'Indonesia', days: [
      ['2027-01-01', "New Year's Day"], ['2027-01-05', 'Isra Mikraj'],
      ['2027-02-05', 'Cuti bersama: Chinese New Year'], ['2027-02-06', 'Chinese New Year'],
      ['2027-03-08', 'Nyepi'], ['2027-03-09', 'Cuti bersama: Idul Fitri'], ['2027-03-10', 'Idul Fitri'],
      ['2027-03-11', 'Idul Fitri'], ['2027-03-12', 'Cuti bersama: Idul Fitri'], ['2027-03-15', 'Cuti bersama: Idul Fitri'],
      ['2027-03-25', 'Cuti bersama: Good Friday'], ['2027-03-26', 'Good Friday'], ['2027-03-28', 'Easter Sunday'],
      ['2027-05-01', 'Labour Day'], ['2027-05-06', 'Ascension of Jesus Christ'], ['2027-05-17', 'Idul Adha'],
      ['2027-05-18', 'Cuti bersama: Idul Adha'], ['2027-05-19', 'Cuti bersama: Vesak'], ['2027-05-20', 'Vesak'],
      ['2027-06-01', 'Pancasila Day'], ['2027-06-06', 'Islamic New Year'], ['2027-08-15', "Prophet Muhammad's Birthday"],
      ['2027-08-17', 'Independence Day'], ['2027-12-24', 'Cuti bersama: Christmas'], ['2027-12-25', 'Christmas Day'],
      ['2027-12-26', 'Isra Mikraj']] },
    { key: 'sg-2027', label: 'Singapore 2027', region: 'Singapore', days: [
      ['2027-01-01', "New Year's Day"], ['2027-02-06', 'Chinese New Year'], ['2027-02-07', 'Chinese New Year'],
      ['2027-02-08', 'Chinese New Year (day in lieu)'], ['2027-03-10', 'Hari Raya Puasa'], ['2027-03-26', 'Good Friday'],
      ['2027-05-01', 'Labour Day'], ['2027-05-17', 'Hari Raya Haji'], ['2027-05-20', 'Vesak Day'],
      ['2027-08-09', 'National Day'], ['2027-10-28', 'Deepavali'], ['2027-12-25', 'Christmas Day']] }
  ];
  function get(key) {
    for (var i = 0; i < LIST.length; i++) if (LIST[i].key === key) return LIST[i];
    return null;
  }
  // A list as the project stores it: [{ date, name }].
  function hol(key) {
    var L = get(key);
    return L ? L.days.map(function (d) { return { date: d[0], name: d[1] }; }) : null;
  }
  var api = { LIST: LIST, get: get, hol: hol };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else global.PSHolidays = api;
})(typeof window !== 'undefined' ? window : globalThis);
