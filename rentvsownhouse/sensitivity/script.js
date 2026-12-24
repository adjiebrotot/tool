(function(){
'use strict';

var Tips = window.RVO_TIPS || {};

/* ── i18n ── */
let lang = (window.DEFAULT_LANG === 'id') ? 'id' : 'en';
const LANG_SENS = {
  en: {
    sensTitle: 'Rent vs Own: Sensitivity Tool',
    sensSubtitle: 'Model the long-term financial outcome of renting vs buying property, comparing cash, equity and net wealth over time.',
    btnBack: '← Back',
    labelCurrency: 'Currency Symbol:',
    labelBase: 'Base currency:',
    fxModeLabel: 'Multi-currency',
    fxWarn: (list) => `Columns in ${list} are not converted`,
    labelView: 'Compare on',
    labelMetric: 'Metric:',
    labelAtYear: 'At year:',
    yearHint: '(up to the time horizon)',
    btnCSV: '⬇ CSV',
    btnReport: '⬇ Report',
    btnUploadCSV: 'CSV',
    btnCompareAll: 'Compare',
    csvParseError: 'Could not read this CSV. Make sure it is a sensitivity CSV exported from this tool.',
    gcTitle: 'All scenarios',
    gcScenariosLabel: 'Scenarios:',
    gcShowOwn: 'Own',
    gcMetricGroup: 'What the chart shows',
    gcShowRent: 'Rent',
    metricNetEquity: 'Net equity',
    metricLiquidCash: 'Liquid cash',
    metricAccumCost: 'Accumulated cost',
    // Phone-width forms of the metric switch, so its three options keep one row.
    metricNetEquityShort: 'Net equity',
    metricLiquidCashShort: 'Liq. cash',
    metricAccumCostShort: 'Accum. cost',
    tableHeaderParam: 'Parameter',
    tableHeaderUnit: 'Unit',
    btnAddScenario: '+ Scenario',
    scenPlaceholder: 'Scenario',
    cappedAt: (n) => `capped at year ${n}`,
    ownOutputLabel: (ml) => `Own: ${ml}`,
    rentOutputLabel: (ml) => `Rent: ${ml}`,
    deltaLabel: 'Own minus rent',
    actionsLabel: 'Per-scenario',
    dlOwnTitle: 'Download Own cashflow (CSV)',
    dlRentTitle: 'Download Rent cashflow (CSV)',
    chartBtnTitle: 'Show comparison chart',
    chartCompare: 'Comparison',
    closeTitle: 'Close',
    /* Buttons in the export cluster are glyphs or two-word labels, so the
       title attribute is what says what each one does, in the wording every
       tool on the site uses. */
    btnSvgTitle: 'Download this chart as SVG',
    btnPngTitle: 'Download this chart as PNG',
    btnCopyTitle: 'Copy PNG to clipboard',
    btnResetZoomTitle: 'Reset zoom',
    chartHoverHint: 'Hover over the chart to inspect a year.',
    seriesOwn: 'Own',
    seriesRent: 'Rent',
    boolEnabled: 'Enabled',
    dupTitle: 'Duplicate',
    presetTitle: 'Quick Start: fill this column with a city and home',
    presetPick: 'Search city or home…',
    presetNone: 'No city or home matches',
    presetAll: 'All figures and sources',
    dragTitle: 'Drag to reorder scenarios',
    removeTitle: 'Remove',
    sepGeneral: 'Shared by every scenario',
    sepCurrency: 'Currency & exchange rate',
    sepOwn: 'Home: property & mortgage',
    sepRent: 'Rent: rental payments & costs',
    pBaseCurrency: 'Base currency',
    pBaseRiskFree: 'Savings Rate, base currency',
    pFxPath: 'Exchange rate path',
    pScenCurrency: 'Scenario currency',
    pFxRate: 'Exchange rate',
    optParity: 'Moves with the rate gap',
    optHold: "Held at today's rate",
    optTrend: 'Expected appreciation/depreciation',
    pFxTrend: 'Expected change vs base currency',
    trendUp: (base, cur, pct) => `${base} value will increase against ${cur} by ${pct}% every year`,
    trendDown: (base, cur, pct) => `${base} value will decrease against ${cur} by ${pct}% every year`,
    trendFlat: (base, cur) => `${base} and ${cur} stay at today's rate`,
    trendPath: (base, now, later, cur, yr) => `1 ${base} = ${now} ${cur} today, ${later} ${cur} in year ${yr}`,
    trendNone: 'Only the base currency is used: pick another currency for a column',
    autoBasedOn: (amt, name) => `Auto: ${amt} based on ${name}`,
    autoBudgetBasedOn: (amt, name) => `Auto: ${amt}/mo in year 1, based on ${name}`,
    fxIsBase: 'Base currency, no conversion',
    fxLive: (date) => `Live rate, ${date}`,
    fxBundled: (date) => `Rate of ${date}`,
    fxCustom: 'Your rate, clear it for the live one',
    fxNone: 'No rate yet: type one',
    fxCapital: (cash, budget) => `Same money here: ${cash} cash, ${budget}/mo budget in year 1`,
    shortOwn: (y) => `Own runs out of cash in year ${y}: not compared`,
    shortRent: (y) => `Rent runs out of cash in year ${y}: not compared`,
    cashflowCurrencyNote: (cur, base, rate) => `# Figures in ${cur}, this scenario's own currency (1 ${base} = ${rate} ${cur} today)`,
    pHorizon: 'Time horizon',
    pRiskFreeRate: 'Savings Rate',
    pInitialCash: 'Initial cash',
    pMonthlyBudget: 'Monthly housing budget',
    pMonthlyBudgetIncrease: 'Budget annual increase',
    pPropertyPrice: 'Property price',
    pDownPaymentPct: 'Down payment',
    pMortgageType: 'Mortgage type',
    pMortgageRate: 'Mortgage rate',
    pMortgageTerm: 'Mortgage term',
    pHouseGrowth: 'House price growth (RPPI)',
    pSellingCost: 'Selling cost',
    pSetupCost: 'Setup cost',
    pSetupCostType: 'Setup cost type',
    pOwnOngoingCost: 'Ongoing cost (own)',
    pOwnOngoingCostFreq: 'Own cost frequency',
    pOwnOngoingCostType: 'Own cost type',
    pOwnOngoingInflation: 'Own cost growth',
    pCostInterestOnly: 'Cost = interest only',
    pRentAmount: 'Rent amount',
    pRentFreq: 'Rent frequency',
    pRentInflation: 'Rent growth',
    pRentOngoingCost: 'Ongoing cost (rent)',
    pRentOngoingCostFreq: 'Rent cost frequency',
    pRentOngoingCostType: 'Rent cost type',
    pRentOngoingInflation: 'Rent cost growth',
    pMortgageMode: 'Mortgage detail',
    pOwnCostsMode: 'Own costs detail',
    pRentCostsMode: 'Rent costs detail',
    segSimple: 'Simple',
    segDetailed: 'Detailed',
    pRatePeriodN: (k) => `Rate, period ${k}`,
    pSetupCostN: (k) => `Setup cost ${k}`,
    pOwnOngoingN: (k) => `Own ongoing cost ${k}`,
    pRentOngoingN: (k) => `Rent ongoing cost ${k}`,
    btnAddPeriod: '+ Rate period',
    btnAddSetupCost: '+ Setup cost',
    btnAddOngoingCost: '+ Ongoing cost',
    optFixed: 'Fixed',
    optFloating: 'Floating',
    uYr: 'Year',
    uToYr: 'to year',
    lblInfl: 'growth',
    optPerYear: '/ yr',
    optPerMonth: '/ mo',
    optPerWeek: '/ wk',
    optPctBuyPrice: '% of buy price',
    notUsed: 'not used in this scenario',
    offNoBudget: 'Only with a set budget',
    offPctCost: 'Not used for a % cost',
    uYrs: 'yrs',
    uPctPa: '%/yr',
    uPerYr: '/yr',
    uPerMo: '/mo',
    uPerWk: '/wk',
    phAuto: 'Auto',
    autoNote: '0 = auto',
    unitOr: ' or ',
    uPctOfPrice: '% of price',
    uPctOfSale: '% of sale',
    optPI: 'Principal and interest (P&I)',
    optIO: 'Interest only (IO)',
    optFixedAmount: (sym) => `Fixed amount (${sym})`,
    optPctPropertyPrice: '% of property price',
    optYearly: 'a year',
    optMonthly: 'a month',
    optWeekly: 'a week',
    optPctPropertyValue: '% of property value',
    optPctAnnualRent: '% of yearly rent',
    pctOfRent: '% of rent',
    pctOfValue: '% of value',
    hintMax: 'Max',
    hintMin: 'Min',
  },
  id: {
    sensTitle: 'Sewa vs Beli: Analisis Sensitivitas',
    sensSubtitle: 'Bandingkan hasil jangka panjang antara menyewa dan membeli properti di banyak skenario sekaligus: kas, ekuitas, dan kekayaan bersih dari tahun ke tahun.',
    btnBack: '← Kembali',
    labelCurrency: 'Simbol Mata Uang:',
    labelBase: 'Mata uang dasar:',
    fxModeLabel: 'Multi-mata uang',
    fxWarn: (list) => `Kolom dalam ${list} tidak dikonversi`,
    labelView: 'Bandingkan',
    labelMetric: 'Metrik:',
    labelAtYear: 'Tahun:',
    yearHint: '(paling lama sama dengan jangka waktu)',
    btnCSV: '⬇ CSV',
    btnReport: '⬇ Laporan',
    btnUploadCSV: 'CSV',
    btnCompareAll: 'Bandingkan',
    csvParseError: 'CSV ini tidak bisa dibaca. Pastikan berkasnya adalah CSV sensitivitas hasil ekspor dari tool ini.',
    gcTitle: 'Semua skenario',
    gcScenariosLabel: 'Skenario:',
    gcShowOwn: 'Beli',
    gcMetricGroup: 'Yang ditampilkan grafik',
    gcShowRent: 'Sewa',
    metricNetEquity: 'Kekayaan bersih',
    metricLiquidCash: 'Uang tunai',
    metricAccumCost: 'Biaya kumulatif',
    metricNetEquityShort: 'Kekayaan bersih',
    metricLiquidCashShort: 'Tunai',
    metricAccumCostShort: 'Total biaya',
    tableHeaderParam: 'Parameter',
    tableHeaderUnit: 'Satuan',
    btnAddScenario: '+ Skenario',
    scenPlaceholder: 'Skenario',
    cappedAt: (n) => `dibatasi di tahun ke-${n}`,
    ownOutputLabel: (ml) => `Beli: ${ml}`,
    rentOutputLabel: (ml) => `Sewa: ${ml}`,
    deltaLabel: 'Beli dikurangi sewa',
    actionsLabel: 'Per skenario',
    dlOwnTitle: 'Unduh arus kas Beli (CSV)',
    dlRentTitle: 'Unduh arus kas Sewa (CSV)',
    chartBtnTitle: 'Tampilkan grafik perbandingan',
    chartCompare: 'Perbandingan',
    closeTitle: 'Tutup',
    btnSvgTitle: 'Unduh grafik ini sebagai SVG',
    btnPngTitle: 'Unduh grafik ini sebagai PNG',
    btnCopyTitle: 'Salin PNG ke clipboard',
    btnResetZoomTitle: 'Reset zoom',
    chartHoverHint: 'Arahkan kursor ke grafik untuk melihat detail per tahun.',
    seriesOwn: 'Beli',
    seriesRent: 'Sewa',
    boolEnabled: 'Aktif',
    dupTitle: 'Duplikat',
    presetTitle: 'Quick Start: isi kolom ini dengan data kota dan hunian',
    presetPick: 'Cari kota atau hunian…',
    presetNone: 'Kota atau hunian tidak ditemukan',
    presetAll: 'Semua angka dan sumbernya',
    dragTitle: 'Seret untuk mengurutkan skenario',
    removeTitle: 'Hapus',
    sepGeneral: 'Berlaku untuk semua skenario',
    sepCurrency: 'Mata uang & kurs',
    sepOwn: 'Rumah: properti & KPR',
    sepRent: 'Sewa: pembayaran & biaya',
    pBaseCurrency: 'Mata uang dasar',
    pBaseRiskFree: 'Suku Bunga Tabungan, mata uang dasar',
    pFxPath: 'Arah kurs',
    pScenCurrency: 'Mata uang skenario',
    pFxRate: 'Kurs',
    optParity: 'Mengikuti selisih bunga',
    optHold: 'Tetap di kurs hari ini',
    optTrend: 'Perkiraan penguatan/pelemahan',
    pFxTrend: 'Perkiraan perubahan terhadap mata uang dasar',
    trendUp: (base, cur, pct) => `Nilai ${base} akan naik ${pct}% per tahun terhadap ${cur}`,
    trendDown: (base, cur, pct) => `Nilai ${base} akan turun ${pct}% per tahun terhadap ${cur}`,
    trendFlat: (base, cur) => `${base} dan ${cur} tetap di kurs hari ini`,
    trendPath: (base, now, later, cur, yr) => `1 ${base} = ${now} ${cur} hari ini, ${later} ${cur} di tahun ${yr}`,
    trendNone: 'Semua kolom memakai mata uang dasar. Pilih mata uang lain di salah satu kolom.',
    autoBasedOn: (amt, name) => `Otomatis: ${amt} berdasarkan ${name}`,
    autoBudgetBasedOn: (amt, name) => `Otomatis: ${amt}/bln di tahun 1, berdasarkan ${name}`,
    fxIsBase: 'Mata uang dasar, tanpa konversi',
    fxLive: (date) => `Kurs terkini, ${date}`,
    fxBundled: (date) => `Kurs per ${date}`,
    fxCustom: 'Kursmu sendiri, kosongkan untuk kurs terkini',
    fxNone: 'Belum ada kurs: isi sendiri',
    fxCapital: (cash, budget) => `Setara di mata uang ini: kas ${cash}, anggaran ${budget}/bln di tahun 1`,
    shortOwn: (y) => `Kas Beli habis di tahun ${y}: tidak dibandingkan`,
    shortRent: (y) => `Kas Sewa habis di tahun ${y}: tidak dibandingkan`,
    cashflowCurrencyNote: (cur, base, rate) => `# Angka dalam ${cur}, mata uang skenario ini (1 ${base} = ${rate} ${cur} hari ini)`,
    pHorizon: 'Jangka waktu',
    pRiskFreeRate: 'Suku Bunga Tabungan',
    pInitialCash: 'Modal awal',
    pMonthlyBudget: 'Anggaran perumahan bulanan',
    pMonthlyBudgetIncrease: 'Kenaikan anggaran tahunan',
    pPropertyPrice: 'Harga properti',
    pDownPaymentPct: 'Uang Muka (DP)',
    pMortgageType: 'Jenis KPR',
    pMortgageRate: 'Bunga KPR',
    pMortgageTerm: 'Jangka waktu KPR',
    pHouseGrowth: 'Kenaikan harga properti (RPPI)',
    pSellingCost: 'Biaya penjualan',
    pSetupCost: 'Biaya awal pembelian',
    pSetupCostType: 'Tipe biaya awal',
    pOwnOngoingCost: 'Biaya rutin (beli)',
    pOwnOngoingCostFreq: 'Frekuensi biaya rutin beli',
    pOwnOngoingCostType: 'Tipe biaya rutin beli',
    pOwnOngoingInflation: 'Kenaikan biaya rutin beli',
    pCostInterestOnly: 'Biaya = bunga saja',
    pRentAmount: 'Biaya sewa',
    pRentFreq: 'Frekuensi sewa',
    pRentInflation: 'Kenaikan sewa tahunan',
    pRentOngoingCost: 'Biaya rutin (sewa)',
    pRentOngoingCostFreq: 'Frekuensi biaya rutin sewa',
    pRentOngoingCostType: 'Tipe biaya rutin sewa',
    pRentOngoingInflation: 'Kenaikan biaya rutin sewa',
    pMortgageMode: 'Rincian KPR',
    pOwnCostsMode: 'Rincian biaya beli',
    pRentCostsMode: 'Rincian biaya sewa',
    segSimple: 'Sederhana',
    segDetailed: 'Rinci',
    pRatePeriodN: (k) => `Bunga, periode ${k}`,
    pSetupCostN: (k) => `Biaya awal ${k}`,
    pOwnOngoingN: (k) => `Biaya rutin beli ${k}`,
    pRentOngoingN: (k) => `Biaya rutin sewa ${k}`,
    btnAddPeriod: '+ Periode bunga',
    btnAddSetupCost: '+ Biaya awal',
    btnAddOngoingCost: '+ Biaya rutin',
    optFixed: 'Fixed',
    optFloating: 'Floating',
    uYr: 'Tahun',
    uToYr: 'sampai tahun',
    lblInfl: 'kenaikan',
    optPerYear: '/ thn',
    optPerMonth: '/ bln',
    optPerWeek: '/ mgg',
    optPctBuyPrice: '% dari harga beli',
    notUsed: 'tidak dipakai di skenario ini',
    offNoBudget: 'Hanya jika anggaran diisi',
    offPctCost: 'Tidak dipakai untuk biaya %',
    uYrs: 'thn',
    uPctPa: '%/thn',
    uPerYr: '/thn',
    uPerMo: '/bln',
    uPerWk: '/mgg',
    phAuto: 'Otomatis',
    autoNote: '0 = otomatis',
    unitOr: ' atau ',
    uPctOfPrice: '% dari harga',
    uPctOfSale: '% harga jual',
    optPI: 'Pokok dan bunga (P&I)',
    optIO: 'Bunga saja (IO)',
    optFixedAmount: (sym) => `Jumlah tetap (${sym})`,
    optPctPropertyPrice: '% dari harga properti',
    optYearly: 'per tahun',
    optMonthly: 'per bulan',
    optWeekly: 'per minggu',
    optPctPropertyValue: '% dari nilai properti',
    optPctAnnualRent: '% dari sewa tahunan',
    pctOfRent: '% dari sewa',
    pctOfValue: '% dari nilai',
    hintMax: 'Maks.',
    hintMin: 'Min.',
  }
};
function T(key){ return LANG_SENS[lang][key] !== undefined ? LANG_SENS[lang][key] : (LANG_SENS.en[key] !== undefined ? LANG_SENS.en[key] : key); }

function applyLang(){
  document.querySelectorAll('[data-i18n]').forEach(el=>{
    const key = el.dataset.i18n;
    const val = LANG_SENS[lang][key];
    if(val !== undefined && typeof val === 'string') el.textContent = val;
  });
  /* switch tooltip text for data-tip-key elements based on language */
  if(window.RVO_APPLY_TIPS) RVO_APPLY_TIPS(tipTable());
}

// The tip table for the language on screen.
function tipTable(){
  return (lang === 'id' && window.RVO_TIPS_ID) ? RVO_TIPS_ID : (window.RVO_TIPS_EN || window.RVO_TIPS);
}

/* ── PARAMS (metadata for simple-mode rows) ──
   min/max MUST match the matching control on the main calculator (index.html),
   otherwise the same typed value is silently clamped differently on the two
   pages and the scenarios stop being reproducible there.

   A field's unit sits inside it, as on the main page (see paramAffix):
     suf      a fixed suffix ("yrs", "%/yr")
     per      money paid at a fixed period ("/mo")
     freqKey  money paid at the period another field picks
     basis    a cost that is money or a "%" of something, by its type field
     auto     0 means automatic, shown as a blank field
   activeIf(sc) is false where the engine does not read the field for that
   scenario, so its cell is shown as unused (offKey says why) rather than as
   a live input. */
const notPct = typeKey => sc => sc[typeKey] !== 'pct';
/* `shared` rows are one figure for every column (SHARED_KEYS), drawn as one
   cell across the table; their activeIf reads the shared figures. */
const PARAMS = [
  {key:'horizon',              labelKey:'pHorizon',              type:'integer',  suf:'uYrs',          min:5,   max:100, step:1,    shared:true},
  {key:'riskFreeRate',         labelKey:'pRiskFreeRate',         type:'percent',  suf:'uPctPa',        min:-10, max:25,  step:0.05, tip:'sensRiskFree', shared:true},
  {key:'initialCash',          labelKey:'pInitialCash',          type:'currency', auto:true,           min:0,            step:10000,tip:'sensInitialCash', shared:true},
  {key:'monthlyBudget',        labelKey:'pMonthlyBudget',        type:'currency', auto:true, per:'monthly', min:0,       step:100,  tip:'sensMonthlyBudget', shared:true},
  {key:'monthlyBudgetIncrease',labelKey:'pMonthlyBudgetIncrease',type:'percent',  suf:'uPctPa',        min:0,   max:25,  step:0.1,  tip:'monthlyBudgetIncrease', shared:true,
    activeIf: sh => (Number(sh.monthlyBudget)||0) > 0, offKey:'offNoBudget'},
  {key:'propertyPrice',        labelKey:'pPropertyPrice',        type:'currency',                      min:50000,        step:10000},
  {key:'downPaymentPct',       labelKey:'pDownPaymentPct',       type:'percent',  suf:'uPctOfPrice',   min:0,   max:100, step:0.5,  tip:'downPaymentPct'},
  {key:'mortgageType',         labelKey:'pMortgageType',         type:'select',   options:[{v:'pi',lk:'optPI'},{v:'io',lk:'optIO'}], tip:'mortgageType'},
  {key:'mortgageRate',         labelKey:'pMortgageRate',         type:'percent',  suf:'uPctPa',        min:0,   max:25,  step:0.05},
  {key:'mortgageTerm',         labelKey:'pMortgageTerm',         type:'integer',  suf:'uYrs',          min:5,   max:50,  step:1,    tip:'mortgageTerm'},
  {key:'houseGrowth',          labelKey:'pHouseGrowth',          type:'percent',  suf:'uPctPa',        min:-10, max:25,  step:0.1,  tip:'houseGrowth'},
  {key:'sellingCostPct',       labelKey:'pSellingCost',          type:'percent',  suf:'uPctOfSale',    min:0,   max:15,  step:0.1,  tip:'sellingCost'},
  {key:'setupCost',            labelKey:'pSetupCost',            type:'currency', basis:'setup',       min:0,            step:500,  tip:'setupCost'},
  {key:'setupCostType',        labelKey:'pSetupCostType',        type:'select',   options:[{v:'dollar',lk:'optFixedAmount'},{v:'pct',lk:'optPctPropertyPrice'}]},
  {key:'ownOngoingCost',       labelKey:'pOwnOngoingCost',       type:'currency', basis:'own',         min:0,            step:100,  tip:'ownOngoingCost'},
  {key:'ownOngoingCostFreq',   labelKey:'pOwnOngoingCostFreq',   type:'select',   options:[{v:'yearly',lk:'optYearly'},{v:'monthly',lk:'optMonthly'},{v:'weekly',lk:'optWeekly'}],
    activeIf: notPct('ownOngoingCostType'), offKey:'offPctCost'},
  {key:'ownOngoingCostType',   labelKey:'pOwnOngoingCostType',   type:'select',   options:[{v:'dollar',lk:'optFixedAmount'},{v:'pct',lk:'optPctPropertyValue'}]},
  {key:'ownOngoingInflation',  labelKey:'pOwnOngoingInflation',  type:'percent',  suf:'uPctPa',        min:0,   max:15,  step:0.1,  tip:'ownOngoingInflation',
    activeIf: notPct('ownOngoingCostType'), offKey:'offPctCost'},
  {key:'costInterestOnly',     labelKey:'pCostInterestOnly',     type:'boolean',                                                    tip:'costInterestOnly'},
  {key:'rentAmount',           labelKey:'pRentAmount',           type:'currency', freqKey:'rentFreq',  min:0,            step:50,   tip:'rentAmount'},
  {key:'rentFreq',             labelKey:'pRentFreq',             type:'select',   options:[{v:'monthly',lk:'optMonthly'},{v:'weekly',lk:'optWeekly'},{v:'yearly',lk:'optYearly'}]},
  {key:'rentInflation',        labelKey:'pRentInflation',        type:'percent',  suf:'uPctPa',        min:-10, max:25,  step:0.1,  tip:'rentInflation'},
  {key:'rentOngoingCost',      labelKey:'pRentOngoingCost',      type:'currency', basis:'rent',        min:0,            step:100,  tip:'rentOngoingCost'},
  {key:'rentOngoingCostFreq',  labelKey:'pRentOngoingCostFreq',  type:'select',   options:[{v:'yearly',lk:'optYearly'},{v:'monthly',lk:'optMonthly'},{v:'weekly',lk:'optWeekly'}],
    activeIf: notPct('rentOngoingCostType'), offKey:'offPctCost'},
  {key:'rentOngoingCostType',  labelKey:'pRentOngoingCostType',  type:'select',   options:[{v:'dollar',lk:'optFixedAmount'},{v:'pct',lk:'optPctAnnualRent'}]},
  {key:'rentOngoingInflation', labelKey:'pRentOngoingInflation', type:'percent',  suf:'uPctPa',        min:0,   max:15,  step:0.1,  tip:'rentOngoingInflation',
    activeIf: notPct('rentOngoingCostType'), offKey:'offPctCost'},
];
const PARAM_MAP = {};
PARAMS.forEach(p=>{ PARAM_MAP[p.key] = p; });

/* A cost entered as money or as a "%" of something: the field that picks
   which, the frequency it is paid at as money, the suffix it wears as a "%",
   and what that "%" is a share of (see pctBase). */
const COST_BASIS = {
  setup: {amount:'setupCost',       type:'setupCostType',       freq:null,                  pctKey:'uPctOfPrice', of:'price'},
  own:   {amount:'ownOngoingCost',  type:'ownOngoingCostType',  freq:'ownOngoingCostFreq',  pctKey:'pctOfValue',  of:'price'},
  rent:  {amount:'rentOngoingCost', type:'rentOngoingCostType', freq:'rentOngoingCostFreq', pctKey:'pctOfRent',   of:'rent'},
};
const BASIS_BY_TYPE = {};
Object.keys(COST_BASIS).forEach(k=>{ BASIS_BY_TYPE[COST_BASIS[k].type] = COST_BASIS[k]; });
const PER_SUFFIX = {yearly:'uPerYr', monthly:'uPerMo', weekly:'uPerWk'};

/* A column's own figures: the home, its loan and its rent. What every column
   shares (SHARED below) is not in here. */
const DEFAULT_SCENARIO = {
  name: lang === 'id' ? 'Skenario Dasar' : 'Base Case',
  propertyPrice: 800000,
  downPaymentPct: 20,
  mortgageType: 'pi',
  mortgageRate: 6.0,
  mortgageTerm: 30,
  houseGrowth: 5.0,
  sellingCostPct: 2.5,
  setupCost: 32000,
  setupCostType: 'dollar',
  ownOngoingCost: 6000,
  ownOngoingCostFreq: 'yearly',
  ownOngoingCostType: 'dollar',
  ownOngoingInflation: 0,
  costInterestOnly: true,
  rentAmount: 2800,
  rentFreq: 'monthly',
  rentInflation: 3.0,
  rentOngoingCost: 1200,
  rentOngoingCostFreq: 'yearly',
  rentOngoingCostType: 'dollar',
  rentOngoingInflation: 0,
  currencySymbol: '$',
  currency: null,  // ISO code once known (a Quick Start city, or picked in multi-currency mode)
  fxRate: null,    // units of this currency per unit of the base; null = the live rate
  ratePeriods: null,
  ownSetupCosts: null,
  ownOngoingCosts: null,
  rentOngoingCosts: null,
};

/* ── SHARED ASSUMPTIONS ──
   Columns are only comparable when every one of them plays with the same
   money for the same time, so these are one figure for the whole table:
     horizon            the same run
     riskFreeRate       the same return on spare cash (one rate per currency
                        in multi-currency mode)
     initialCash        the same cash today; blank takes the most any column
                        needs up front
     monthlyBudget      the same monthly cash; blank takes, month by month,
     (+ its increase)   the most any column needs
   A cheaper home then banks what it does not spend at the risk-free rate,
   rather than starting with less: a column wins or loses on what its home
   earns and costs, never on a bigger cheque. */
const SHARED_KEYS = ['horizon','riskFreeRate','initialCash','monthlyBudget','monthlyBudgetIncrease'];
const DEFAULT_SHARED = {horizon:30, riskFreeRate:4.5, initialCash:0, monthlyBudget:0, monthlyBudgetIncrease:0};
const sharedFrom = src => {
  const out = Object.assign({}, DEFAULT_SHARED);
  SHARED_KEYS.forEach(k=>{ const v = src ? Number(src[k]) : NaN; if(Number.isFinite(v)) out[k] = v; });
  return out;
};

/* ── MULTI-CURRENCY ──
   Off, every column is in the page's currency and its symbol is only a label.
   On, each column names its currency and its exchange rate to the base, and
   every figure the table compares is in the base:
     on      the tick box
     base    the base currency (ISO code); in single-currency mode, the code
             the page's symbol stands for
     path    how the rate moves after today: 'parity' (by the gap between the
             two currencies' risk-free rates, so holding cash in either earns
             the same), 'hold' (today's rate for the whole run) or 'trend'
             (by the change the reader expects, per currency)
     rfr     the risk-free rate of each currency, by code
     trend   the expected yearly change of each currency against the base, in
             % by code: minus is depreciation, plus appreciation. -2 reads "the
             base's value increases against it by 2% every year", and that is
             exactly what the rate does: 1 base unit buys 2% more of it a year */
const DEFAULT_FX = {on:false, base:'AUD', path:'parity', rfr:{}, trend:{}};
const FX_PATHS = ['parity','hold','trend'];
const fxPathOf = v => FX_PATHS.includes(v) ? v : 'parity';
const TREND_MIN = -50, TREND_MAX = 50;
// A currency's expected yearly change against the base (0 for the base, or unset).
const trendOf = code => {
  if(code === fxs.base) return 0;
  const v = Number(fxs.trend && fxs.trend[code]);
  return Number.isFinite(v) ? Math.min(TREND_MAX, Math.max(TREND_MIN, v)) : 0;
};
// Keep only finite, in-bound changes, by ISO code.
function cleanTrend(t){
  const out = {};
  if(t && typeof t === 'object') Object.keys(t).forEach(c=>{
    const v = Number(t[c]);
    if(/^[A-Z]{3}$/.test(c) && Number.isFinite(v)) out[c] = Math.min(TREND_MAX, Math.max(TREND_MIN, v));
  });
  return out;
}
const FX = window.RVOFX || null;

/* ── STATE ── */
const cloneScenario = sc => JSON.parse(JSON.stringify(sc));
let scenarios = [cloneScenario(DEFAULT_SCENARIO), Object.assign(cloneScenario(DEFAULT_SCENARIO), {name: lang === 'id' ? 'Skenario 1' : 'Scenario 1'})];
let shared = sharedFrom(null);
let fxs = JSON.parse(JSON.stringify(DEFAULT_FX));
let persist = null; // mini cache handle (assigned at init)
let report = null; // Download Report (assigned at init)
let metric = 'netEquity';
let viewYear = 30;
let scenarioResults = [];
let plan = null; // the shared money and the exchange-rate paths (computePlan)
// Section-level Simple/Detailed modes — apply to ALL scenarios
let modes = { mortgageMode:'simple', ownCostsMode:'simple', rentCostsMode:'simple' };

/* ── UTILITIES ── */
/* Figures are written in the page's own format: 1,234.5 on the English page, 1.234,5 on the
   Indonesian one (SharedNum, shared-id.js). The page's state, a file, a link and the CSV stay
   English: loc() words a canonical figure for the reader, typedNum() turns what a reader typed
   back into the canonical form, ungroup() drops the thousands separators a field shows. */
const loc = x => SharedNum.show(String(x));
const typedNum = x => SharedNum.typed(String(x ?? ''));
const ungroup = x => SharedNum.id ? String(x).replace(/\./g, '') : String(x).replace(/,/g, '');
function parseNum(val){
  if(typeof val==='number') return Number.isFinite(val) ? val : 0;
  const cleaned = String(val ?? '').replace(/,/g,'').replace(/[^\d.-]/g,'').trim();
  if(!cleaned || cleaned==='-' || cleaned==='.' || cleaned==='-.') return 0;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
}
function parseFloatSafe(val, fb){ const n=parseFloat(String(val).replace(/,/g,'')); return isNaN(n)?fb:n; }
function parseIntSafe(val, fb){ const n=parseInt(String(val).replace(/,/g,'')); return isNaN(n)?fb:n; }

/* Thousands separators, keeping up to 2 decimals (mirrors formatMoneyValue() in
   the main tool). Cost fields double as "% of value" fields, so rounding here
   would silently turn 1.5% into 2%. */
function addCommas(n){
  const num = Number(n) || 0;
  const isInt = Math.abs(num % 1) < 1e-9;
  return loc(num.toLocaleString('en-US', {minimumFractionDigits:0, maximumFractionDigits:isInt ? 0 : 2}));
}

function fmtInputVal(val, type){
  const n = parseNum(val);
  if(type==='currency') return addCommas(n);
  if(type==='percent')  return loc(n.toFixed(2));
  if(type==='integer')  return String(Math.round(n));
  return String(val ?? '');
}
// What a field shows: an automatic figure (0) is a blank field with "Auto" in
// it, as the main page shows it and as the field's tip describes it.
const isAutoZero = (p, val) => !!p.auto && !(parseNum(val) > 0);
function inputText(p, val){ return isAutoZero(p, val) ? '' : fmtInputVal(val, p.type); }

function fmtCurrency(v, sym){
  sym = sym || '$';
  const n = Number(v||0), abs = Math.abs(n), sign = n<0 ? '−' : '';
  const mag = lang === 'id' ? {b:' M', m:' jt', k:' rb'} : {b:'b', m:'m', k:'k'};
  if(abs>=1e9) return sign+sym+loc((abs/1e9).toFixed(2))+mag.b;
  if(abs>=1e6) return sign+sym+loc((abs/1e6).toFixed(2))+mag.m;
  if(abs>=1000) return sign+sym+loc((abs/1000).toFixed(0))+mag.k;
  return sign+sym+Math.round(abs);
}

function escHtml(s){ return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }
const cssVar = n => getComputedStyle(document.body).getPropertyValue(n).trim();
function escAttr(s){ return String(s||'').replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); }

/* ── CURRENCIES ──
   What a money field wears: the page's symbol in single-currency mode, the
   column's ISO code in multi-currency mode ("SGD 850,000", never "$" that
   could be any dollar). Results are always in the base. */
const multiOn = () => !!fxs.on;
function pageSym(){
  const el = document.getElementById('currencySelect');
  return (el && el.value) || (scenarios[0] && scenarios[0].currencySymbol) || '$';
}
const curOf = sc => multiOn() ? ((sc && sc.currency) || fxs.base) : fxs.base;
const labelOf = sc => multiOn() ? curOf(sc) : pageSym();
const baseLabel = () => multiOn() ? fxs.base : pageSym();
const symOf = labelOf;
// A code reads "AUD 1.2m"; a symbol keeps its old look ("$1.2m", "Rp800k").
const pfx = l => (multiOn() && /^[A-Z]{3}$/.test(l)) ? l + ' ' : l;
const money = (v, l) => fmtCurrency(v, pfx(l));
const moneyFull = (v, l) => pfx(l) + addCommas(Math.round(Number(v) || 0));

// Units of the column's currency one unit of the base buys today.
function spotOf(sc){
  if(!multiOn()) return 1;
  const c = curOf(sc);
  if(c === fxs.base) return 1;
  if(Number(sc.fxRate) > 0) return Number(sc.fxRate);
  return FX ? FX.cross(fxs.base, c) : 0;
}
// The base first, then every other currency a column is in, in column order.
function usedCurrencies(){
  const out = [fxs.base];
  scenarios.forEach(sc=>{ const c = curOf(sc); if(!out.includes(c)) out.push(c); });
  return out;
}
/* A currency new to the table takes its risk-free rate from a Quick Start
   city that uses it (they are market rates, sourced per country), else the
   base's. */
function seedRfr(code){
  const city = QS && QS.data && (QS.data.cities || []).find(c=>c.currencyCode===code);
  if(city && Number.isFinite(Number(city.riskFreeRate))) return Number(city.riskFreeRate);
  const b = Number(fxs.rfr[fxs.base]);
  return Number.isFinite(b) ? b : shared.riskFreeRate;
}
function ensureRfr(){
  if(!multiOn()) return;
  usedCurrencies().forEach(c=>{ if(!Number.isFinite(Number(fxs.rfr[c]))) fxs.rfr[c] = seedRfr(c); });
}
const rfrOf = code => multiOn() ? Number(fxs.rfr[code]) : shared.riskFreeRate;

/* ── COMPUTE ENGINE ──
   The model is ../engine.js, the very file the main page runs, so identical
   inputs give identical results by construction. This page maps a column
   onto the engine's state object (stateFor), then adds what every column
   shares (buildStateObj). Floating rates are read at the band midpoint, as
   the main page's tables and lines are. */
function stateFor(sc, sh){
  const mortgageDetailed = modes.mortgageMode === 'detailed';
  return {
    propertyPrice:       Math.max(50000, sc.propertyPrice || 800000),
    downPaymentPct:      sc.downPaymentPct ?? 20,
    // Simple mortgage mode mirrors the main tool: always P&I, cost = interest only
    mortgageType:        mortgageDetailed ? (sc.mortgageType || 'pi') : 'pi',
    mortgageRate:        sc.mortgageRate ?? 6.0,
    mortgageTerm:        sc.mortgageTerm ?? 30,
    riskFreeRate:        sh.riskFreeRate ?? 4.5,
    houseGrowth:         sc.houseGrowth ?? 5.0,
    sellingCostPct:      sc.sellingCostPct ?? 2.5,
    horizon:             Math.max(1, sh.horizon || 30),
    setupCost:           Math.max(0, sc.setupCost || 0),
    setupCostType:       sc.setupCostType || 'dollar',
    ownOngoingCost:      Math.max(0, sc.ownOngoingCost || 0),
    ownOngoingCostFreq:  sc.ownOngoingCostFreq || 'yearly',
    ownOngoingCostType:  sc.ownOngoingCostType || 'dollar',
    ownOngoingInflation: sc.ownOngoingInflation ?? 0,
    costInterestOnly:    mortgageDetailed ? sc.costInterestOnly !== false : true,
    rentAmount:          Math.max(0, sc.rentAmount || 0),
    rentFreq:            sc.rentFreq || 'monthly',
    rentInflation:       sc.rentInflation ?? 3.0,
    rentOngoingCost:     Math.max(0, sc.rentOngoingCost || 0),
    rentOngoingCostFreq: sc.rentOngoingCostFreq || 'yearly',
    rentOngoingCostType: sc.rentOngoingCostType || 'dollar',
    rentOngoingInflation:sc.rentOngoingInflation ?? 0,
    initialCash:         sh.initialCash || 0,
    monthlyBudget:       sh.monthlyBudget || 0,
    monthlyBudgetIncrease: sh.monthlyBudgetIncrease || 0,
    currencySymbol:      sc.currencySymbol || '$',
    mortgageMode:        modes.mortgageMode,
    ratePeriods:         sc.ratePeriods || null,
    ownCostsMode:        modes.ownCostsMode,
    ownSetupCosts:       sc.ownSetupCosts || null,
    ownOngoingCosts:     sc.ownOngoingCosts || null,
    rentCostsMode:       modes.rentCostsMode,
    rentOngoingCosts:    sc.rentOngoingCosts || null,
    rtbEnabled:          false, // Rent-Then-Buy is a main-page scenario only
    rtbBuyYear:          5,
  };
}

/* ── THE SHARED MONEY ──
   One plan for the whole table, rebuilt on every edit, since a change to any
   column can move what the others are given:

   1. Each column's exchange-rate path, path[k] = units of its currency per
      unit of the base at the end of month k (k = 0 today). Held at today's
      rate, or moving with the gap between the two risk-free rates
          path[k] = spot × ((1 + r_col) / (1 + r_base))^(k/12)
      (interest parity), so a unit of the base held as cash in either
      currency is worth the same unit-for-unit at every month end: no column
      wins merely by keeping its cash in the higher-paying currency. Or by
      the change the reader expects, a = the column currency's yearly change
      against the base (-2 = depreciates 2%):
          path[k] = spot × (1 - a)^(k/12)
      so the base's value against it moves by -a every year, as the note
      under the field says.
   2. Initial cash, in the base: the figure set, or the most any column needs
      up front (its deposit and setup, or its first year of rent), each need
      translated at today's rate. Every column then starts with exactly that,
      at its own rate.
   3. The monthly budget, in the base, month by month: the figure set (grown
      by its increase each year), or the most any column needs that month
      (repayment at the top of any floating range plus owning costs, or rent
      plus renting costs), each translated at that month's rate. Every column
      gets exactly that, at that month's rate, so none ever runs short and
      none gets a cent more than another.
   With one currency every path is 1, and the plan is the plain largest need,
   column against column. */
function computePlan(){
  const H = Math.max(1, Math.round(Number(shared.horizon) || 30)), M = 12*H;
  const parity = multiOn() && fxs.path === 'parity';
  const trend = multiOn() && fxs.path === 'trend';
  const rB = rfrOf(fxs.base);
  const items = scenarios.map((sc,i)=>{
    const cur = curOf(sc), s0 = spotOf(sc), rL = multiOn() ? rfrOf(cur) : shared.riskFreeRate;
    const ok = s0 > 0 && Number.isFinite(s0);
    const path = new Array(M+1).fill(ok ? s0 : NaN);
    if(ok && parity && rL !== rB){
      const gL = 1 + rL/100, gB = 1 + rB/100;
      for(let k=1; k<=M; k++) path[k] = s0 * Math.pow(gL, k/12) / Math.pow(gB, k/12);
    }
    const a = trend ? trendOf(cur) : 0;
    if(ok && a !== 0){
      const g = 1 - a/100;
      for(let k=1; k<=M; k++) path[k] = s0 * Math.pow(g, k/12);
    }
    // What this column needs on its own: the engine's automatic figures.
    const S = stateFor(sc, {horizon:H, riskFreeRate:rL, initialCash:0, monthlyBudget:0, monthlyBudgetIncrease:0});
    const icAuto = RVOEngine.initialCashPlan(S).autoInitialCash;
    const bp = RVOEngine.budgetPlan(S);
    return {i, cur, s0, ok, path, rL, icAuto, needAt: yr => bp.budgetAt(yr)};
  });
  const live = items.filter(it=>it.ok);

  const icManual = Number(shared.initialCash) > 0;
  let ic = icManual ? Number(shared.initialCash) : 0, icFrom = -1;
  if(!icManual) live.forEach(it=>{ const b = it.icAuto / it.path[0]; if(icFrom < 0 || b > ic){ ic = b; icFrom = it.i; } });

  const bManual = Number(shared.monthlyBudget) > 0;
  const budget = new Array(M);
  let bFrom = -1;
  for(let k=0; k<M; k++){
    const yr = Math.floor(k/12) + 1;
    if(bManual){
      budget[k] = shared.monthlyBudget * Math.pow(1 + (shared.monthlyBudgetIncrease||0)/100, yr-1);
      continue;
    }
    let best = 0, from = -1;
    live.forEach(it=>{ const b = it.needAt(yr) / it.path[k+1]; if(from < 0 || b > best){ best = b; from = it.i; } });
    budget[k] = best;
    if(k === 0) bFrom = from;
  }
  return {H, M, parity, trend, rB, items, ic, icFrom, icManual, budget, bFrom, bManual};
}

// A column's engine state: its own figures plus its share of the plan, in
// its own currency.
function buildStateObj(sc, i){
  const it = plan.items[i];
  const S = stateFor(sc, {horizon:plan.H, riskFreeRate:it.rL, initialCash:plan.ic * it.path[0],
    monthlyBudget:0, monthlyBudgetIncrease:0});
  if(plan.bManual && !multiOn()){
    // One currency and a set budget: the engine grows it exactly as the
    // main page does.
    S.monthlyBudget = shared.monthlyBudget;
    S.monthlyBudgetIncrease = shared.monthlyBudgetIncrease || 0;
  } else {
    S.budgetSchedule = plan.budget.map((b,k)=> b * it.path[k+1]);
  }
  if(multiOn()) S.fxPath = it.path;
  return S;
}

function computeModel(S){
  return RVOEngine.computeModel(S, 'mid');
}

// Every column, against one fresh plan.
function recompute(){
  ensureRfr();
  plan = computePlan();
  /* A column that runs out of cash is not compared, as on the main page: the
     mortgage is the only borrowing in the model. It keeps only where it ran
     short, for its header to say so, and no rows, so it shows no figures. */
  scenarioResults = scenarios.map((sc,i)=>{
    if(!plan.items[i].ok) return null;
    // Every rate path a floating period can take, as the main page checks.
    let r, sf = null;
    try{
      const S = buildStateObj(sc, i);
      r = computeModel(S);
      ['mid','low','high'].forEach(v=>{
        const f = (v === 'mid' ? r : RVOEngine.computeModel(S, v)).shortfalls || {};
        ['own','rent','rtb'].forEach(k=>{
          const a = sf && sf[k], b = f[k];
          if(b){ sf = sf || {own:null, rent:null, rtb:null}; sf[k] = a ? {year:Math.min(a.year, b.year), worst:Math.min(a.worst, b.worst)} : b; }
        });
      });
    }catch(e){ console.error(e); return null; }
    return sf ? {blocked:true, shortfalls:sf} : r;
  });
  if(report) report.sync();
}

/* ── Download Report (report/) ──
   What report-facts.js works from, for both languages: every column with its
   engine state and its yearly results in the base currency, and the money all
   of them share. */
function reportData(){
  const KEYS = {own:'ownNetEquity', rent:'rentNetEquity', costOwn:'ownAccumCost', costRent:'rentAccumCost'};
  const cols = scenarios.map((sc,i)=>{
    const it = plan.items[i], res = scenarioResults[i];
    const col = {name: scenName(i), cur: curOf(sc), color: gcColour(i)};
    if(!it.ok || !res) return Object.assign(col, {noRate:true});
    if(res.blocked) return Object.assign(col, {blocked:res.shortfalls});
    const rows = res.rows.map(r=>baseRowOf(i, r.year)), series = {};
    Object.keys(KEYS).forEach(k=>{ series[k] = rows.map(r=>r[KEYS[k]]); });
    return Object.assign(col, {state: buildStateObj(sc, i), series});
  });
  const codes = [...new Set([fxs.base, ...scenarios.map(curOf)])];
  const money = multiOn() ? codes.map(c=>{
    const it = plan.items.find(q=>q.cur===c);
    return {cur:c, rfr:rfrOf(c), spot: it ? it.s0 : 1, trend: trendOf(c), base: c===fxs.base};
  }) : [];
  return JSON.parse(JSON.stringify({H: plan.H, multi: multiOn(), base: fxs.base, path: fxs.path, money, cols, modes, shared,
    cur: pfx(baseLabel()),
    plan: {ic: plan.ic, icFrom: plan.icFrom, icManual: plan.icManual, budget: plan.budget, bManual: plan.bManual}}));
}

/* A column's results for one year in the base currency: balances at that
   year's closing rate, accumulated cost translated cost by cost on the day
   each was paid (the engine adds it up). In one currency, as computed. */
function baseRowOf(i, yr){
  const res = scenarioResults[i];
  if(!res || !res.rows || !res.rows.length) return null;
  const row = res.rows[Math.max(0, Math.min(yr, res.rows.length-1))];
  if(!row) return null;
  if(!multiOn()) return {ownNetEquity:row.ownNetEquity, rentNetEquity:row.rentNetEquity, ownCash:row.ownCash,
    rentCash:row.rentCash, ownAccumCost:row.ownAccumCost, rentAccumCost:row.rentAccumCost};
  const f = plan.items[i].path[12*row.year];
  return {ownNetEquity:row.ownNetEquity/f, rentNetEquity:row.rentNetEquity/f, ownCash:row.ownCash/f,
    rentCash:row.rentCash/f, ownAccumCost:row.ownAccumCostBase, rentAccumCost:row.rentAccumCostBase};
}

/* ── HELPERS ── */
function metricLabelOf(met){
  return met==='netEquity' ? T('metricNetEquity') : met==='cash' ? T('metricLiquidCash') : T('metricAccumCost');
}
function metricLabel(){ return metricLabelOf(metric); }
const viewYr = () => Math.min(viewYear, plan ? plan.H : (shared.horizon || 30));
function getMetricValues(i){
  const row = baseRowOf(i, viewYr());
  if(!row) return {own:null,rent:null};
  if(metric==='netEquity') return {own:row.ownNetEquity, rent:row.rentNetEquity};
  if(metric==='cash')      return {own:row.ownCash,      rent:row.rentCash};
  return                          {own:row.ownAccumCost, rent:row.rentAccumCost};
}
/* Own and rent are two fair options, so the difference wears the colour of
   the one that comes out ahead (blue own, gold rent), as on the main page,
   rather than gain-and-loss blue and red. For costs, ahead means cheaper. */
function deltaColor(d){
  if(Math.abs(d) < 0.5) return '';
  const ownAhead = metric==='cost' ? d < 0 : d > 0;
  return ownAhead ? 'own-val' : 'rent-val';
}

/* ── DETAILED MODE: per-scenario list seeding & helpers ── */
function seedRatePeriods(sc){
  if(!Array.isArray(sc.ratePeriods) || !sc.ratePeriods.length){
    const r = sc.mortgageRate ?? 6.0;
    sc.ratePeriods = [{toYear: sc.mortgageTerm ?? 30, type:'fixed', rate:r, rateMin:r, rateMax:r}];
  }
}
function seedOwnCostItems(sc){
  if(!Array.isArray(sc.ownSetupCosts) || !sc.ownSetupCosts.length){
    sc.ownSetupCosts = [{amount:sc.setupCost ?? 0, basis:sc.setupCostType==='pct'?'pct':'fixed'}];
  }
  if(!Array.isArray(sc.ownOngoingCosts) || !sc.ownOngoingCosts.length){
    sc.ownOngoingCosts = [{amount:sc.ownOngoingCost ?? 0, basis:sc.ownOngoingCostType==='pct'?'pct':(sc.ownOngoingCostFreq||'yearly'), inflation:sc.ownOngoingInflation ?? 0}];
  }
}
function seedRentCostItems(sc){
  if(!Array.isArray(sc.rentOngoingCosts) || !sc.rentOngoingCosts.length){
    sc.rentOngoingCosts = [{amount:sc.rentOngoingCost ?? 0, basis:sc.rentOngoingCostType==='pct'?'pct':(sc.rentOngoingCostFreq||'yearly'), inflation:sc.rentOngoingInflation ?? 0}];
  }
}
function seedDetailedLists(modeKey){
  scenarios.forEach(sc=>{
    if(modeKey==='mortgageMode')  seedRatePeriods(sc);
    if(modeKey==='ownCostsMode')  seedOwnCostItems(sc);
    if(modeKey==='rentCostsMode') seedRentCostItems(sc);
  });
}
// Display ranges (Yr from–to) for a scenario's rate periods; last extends to term.
function periodRanges(list, term){
  const out = [];
  let from = 1;
  (list||[]).forEach((p,i)=>{
    let to;
    if(i === list.length-1) to = term;
    else to = Math.min(term, Math.max(from, Math.round(Number(p.toYear)||from)));
    out.push({from, to});
    from = to + 1;
  });
  return out;
}
function addRatePeriodTo(sc){
  seedRatePeriods(sc);
  const term = sc.mortgageTerm ?? 30;
  const list = sc.ratePeriods;
  const last = list[list.length-1];
  const prevTo = list.length>=2 ? (Math.round(Number(list[list.length-2].toYear))||0) : 0;
  const mid = Math.min(term-1, Math.max(prevTo+1, Math.round((prevTo + term)/2)));
  list.splice(list.length-1, 0, {
    toYear: mid, type:'fixed',
    rate: Number(last.rate)||6, rateMin: Number(last.rateMin)||6, rateMax: Number(last.rateMax)||6,
  });
}

/* ── SCENARIO MANAGEMENT ── */
function addScenario(){
  const clone = cloneScenario(scenarios[scenarios.length-1]);
  clone.name = (lang === 'id' ? 'Skenario ' : 'Scenario ')+(scenarios.length+1);
  scenarios.push(clone);
  rerender();
}
/* Quick Start: any column takes a scenario from ../quickstart-data.js, the
   one list the main page's Quick Start reads, as a fresh scenario named after
   it. What it does to the figures every column shares:
     - the only column: it sets them all (time horizon, risk-free rate, cash,
       budget, currency), as the main page's Quick Start sets its whole form,
       so the column gives the main page's very numbers;
     - beside other columns: it fills its own column and sets its currency's
       risk-free rate (a market rate), and leaves the time horizon, cash and
       budget alone, since those are the comparison's, not one city's;
     - a city in another currency than the columns already have turns
       multi-currency on, so two currencies are never added up as one. */
const QS = window.RVO_QS;
function setPageSymbol(sym){
  const sel = document.getElementById('currencySelect');
  if(sel && sym && [...sel.options].some(o=>o.value===sym)) sel.value = sym;
  scenarios.forEach(s=>{ s.currencySymbol = pageSym(); });
}
// A Quick Start as a column: the preset's figures over the defaults, named after
// it and in its city's currency. Changes nothing on the page (an AI link reads it too).
function presetColumn(sid){
  const p = QS && QS.preset(sid);
  if(!p) return null;
  const city = QS.city(p.cityKey) || {};
  const code = city.currencyCode || SharedCurrency.toCode(p.currencySymbol, fxs.base);
  const sc = cloneScenario(DEFAULT_SCENARIO);
  Object.keys(sc).forEach(k=>{ if(p[k]!==undefined) sc[k] = p[k]; });
  sc.name = QS.label(sid, lang);
  sc.currency = code;
  sc.fxRate = null;
  return {p, code, sc};
}
function applyCityPreset(si, sid){
  const col = presetColumn(sid);
  if(!col || !scenarios[si]) return;
  const {p, code, sc} = col;
  /* A staged loan (promo or fixed, then floating) is only said by the
     Detailed rate schedule, so it switches the page's mortgage mode, which is
     shared by every column: the others are seeded from their own single
     rate, so their rate is the one they had. */
  if(p.mortgageMode==='detailed' && modes.mortgageMode!=='detailed'){
    modes.mortgageMode = 'detailed';
    scenarios.forEach(seedRatePeriods);
  }
  if(modes.mortgageMode==='detailed')  seedRatePeriods(sc);
  if(modes.ownCostsMode==='detailed')  seedOwnCostItems(sc);
  if(modes.rentCostsMode==='detailed') seedRentCostItems(sc);
  const others = scenarios.filter((_,j)=>j!==si);
  scenarios[si] = sc;
  if(!others.length){
    shared = sharedFrom(p);
    fxs.base = code;
    fxs.rfr[code] = Number(p.riskFreeRate);
    if(!multiOn()) setPageSymbol(p.currencySymbol);
  } else if(!multiOn()){
    const known = [...new Set(others.map(s=>s.currency).filter(Boolean))];
    if(!known.length || (known.length===1 && known[0]===code)){
      // Every other column is in this currency (or never said): still one money.
      fxs.base = code;
      shared.riskFreeRate = Number(p.riskFreeRate);
      setPageSymbol(p.currencySymbol);
    } else {
      fxs.base = known[0];
      setMulti(true);
      fxs.rfr[code] = Number(p.riskFreeRate);
    }
  } else {
    fxs.rfr[code] = Number(p.riskFreeRate);
  }
  syncYearMax();
  rerender();
  syncControls();
}
function presetPickerHTML(si){
  if(!QS || !QS.all().length) return '';
  return `<button type="button" class="scen-preset" data-si="${si}" title="${escAttr(T('presetTitle'))}" aria-label="${escAttr(T('presetTitle'))}" aria-haspopup="listbox" aria-expanded="false">
    <svg class="scen-preset-ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13.2 2.5 4.8 13.2h6L10 21.5l9.2-11.4h-6.6z"/></svg>
    <svg class="scen-preset-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
  </button>`;
}

/* The picker opens a searchable list under the bolt: a search field on top
   and every home of every city below it, grouped by city. It searches the way
   the Cost of Living Comparator's city picker does: every word typed has to
   appear in the city, its country, its currency or the home, so "tokyo",
   "studio sg" and "dubai villa" each narrow it. The header is redrawn on
   every change, so the list lives on <body>, once, and follows its button. */
const presetPop = { el:null, input:null, opts:null, btn:null, si:0, focus:-1 };
function presetChip(sid){
  const p = QS.preset(sid), sym = p.currencySymbol || '';
  return fmtCurrency(p.propertyPrice, /[A-Za-z]$/.test(sym) ? sym + ' ' : sym);
}
function presetRender(){
  const q = presetPop.input.value;
  let html = '';
  QS.sortedCities(lang).forEach(c=>{
    const rows = QS.homes(c.key).filter(t=>QS.homeMatches(c, t, q, lang));
    if(!rows.length) return;
    html += `<div class="combo-group">${escHtml(c.city)} · ${escHtml(QS.countryText(c, lang))}</div>`;
    rows.forEach(t=>{
      const sid = QS.id(c.key, t);
      html += `<div class="combo-opt" role="option" aria-selected="false" data-sid="${escAttr(sid)}"><span class="combo-main">${escHtml(QS.typeText(t, 'name', lang))}</span><span class="combo-chip">${escHtml(presetChip(sid))}</span></div>`;
    });
  });
  presetPop.opts.innerHTML = (html || `<div class="combo-empty">${escHtml(T('presetNone'))}</div>`)
    + `<a class="scen-preset-all" href="${lang==='id' ? '../../quickstart-assumptions/id/' : '../quickstart-assumptions/'}">${escHtml(T('presetAll'))}</a>`;
  presetPop.focus = -1;
}
function presetPlace(){
  if(presetPop.el && presetPop.el.classList.contains('open') && presetPop.btn && presetPop.btn.isConnected)
    SharedDropdown.place(presetPop.btn, presetPop.el, {minWidth:300, maxWidth:380, maxHeight:340, onAway: () => presetClose()});
}
function presetClose(refocus){
  if(!presetPop.el || !presetPop.el.classList.contains('open')) return;
  presetPop.el.classList.remove('open');
  if(presetPop.btn){
    presetPop.btn.setAttribute('aria-expanded', 'false');
    if(refocus && presetPop.btn.isConnected) presetPop.btn.focus();
  }
}
function presetMove(i){
  const rows = presetPop.opts.querySelectorAll('.combo-opt');
  presetPop.focus = Math.max(-1, Math.min(i, rows.length - 1));
  rows.forEach((r,k)=>r.classList.toggle('focused', k===presetPop.focus));
  if(presetPop.focus>=0) rows[presetPop.focus].scrollIntoView({block:'nearest'});
}
function presetPick(sid){
  const si = presetPop.si;
  presetClose(false);
  applyCityPreset(si, sid);
}
function presetBuild(){
  if(presetPop.el) return;
  const el = document.createElement('div');
  el.className = 'combo-list scen-preset-pop';
  el.setAttribute('data-no-abbr', '');
  el.innerHTML = `<input type="text" class="combo-input scen-preset-search" autocomplete="off" spellcheck="false" data-no-persist role="combobox" aria-autocomplete="list" aria-expanded="true"/><div class="scen-preset-opts" role="listbox"></div>`;
  document.body.appendChild(el);
  presetPop.el = el;
  presetPop.input = el.querySelector('.scen-preset-search');
  presetPop.opts = el.querySelector('.scen-preset-opts');
  presetPop.input.addEventListener('input', presetRender);
  presetPop.input.addEventListener('keydown', e=>{
    if(e.key==='ArrowDown'){ e.preventDefault(); presetMove(presetPop.focus + 1); }
    else if(e.key==='ArrowUp'){ e.preventDefault(); presetMove(presetPop.focus - 1); }
    else if(e.key==='Enter'){
      // Enter takes the row the arrows are on, or the only match left.
      const rows = presetPop.opts.querySelectorAll('.combo-opt');
      const row = rows[presetPop.focus] || (rows.length===1 ? rows[0] : null);
      if(row){ e.preventDefault(); presetPick(row.dataset.sid); }
    }
    else if(e.key==='Escape'){ e.preventDefault(); presetClose(true); }
    else if(e.key==='Tab'){ presetClose(false); }
  });
  presetPop.opts.addEventListener('mousedown', e=>{
    if(e.target.closest('.scen-preset-all')) return;
    e.preventDefault();
    const row = e.target.closest('.combo-opt');
    if(row) presetPick(row.dataset.sid);
  });
  document.addEventListener('mousedown', e=>{
    if(presetPop.el.classList.contains('open') && !presetPop.el.contains(e.target) && !(presetPop.btn && presetPop.btn.contains(e.target))) presetClose(false);
  }, true);
  window.addEventListener('scroll', e=>{ if(!presetPop.el.contains(e.target)) presetPlace(); }, {passive:true, capture:true});
  window.addEventListener('resize', presetPlace, {passive:true});
}
function presetOpen(btn){
  presetBuild();
  if(presetPop.el.classList.contains('open') && presetPop.btn===btn){ presetClose(true); return; }
  presetPop.btn = btn;
  presetPop.si = +btn.dataset.si;
  presetPop.input.value = '';
  presetPop.input.placeholder = T('presetPick');
  presetPop.input.setAttribute('aria-label', T('presetTitle'));
  presetRender();
  presetPop.el.classList.add('open');
  btn.setAttribute('aria-expanded', 'true');
  presetPlace();
  presetPop.opts.scrollTop = 0;
  presetPop.input.focus();
}

function moveScenario(from, to){
  scenarios.splice(to, 0, scenarios.splice(from, 1)[0]);
  scenarioResults.splice(to, 0, scenarioResults.splice(from, 1)[0]);
}
function removeScenario(i){
  if(scenarios.length<=1) return;
  scenarios.splice(i,1); scenarioResults.splice(i,1); rerender();
}

/* ── UNITS ──
   The unit a scenario's field is in, as the field's prefix (a currency) and
   suffix (anything else). It follows the scenario's own choices, so a setup
   cost switched to "% of property price" reads "4 % of price", not "$ 4". */
function paramAffix(p, sc){
  // A shared figure is the comparison's, so it is in the base currency.
  const sym = p.shared ? baseLabel() : symOf(sc);
  if(p.basis){
    const b = COST_BASIS[p.basis];
    if(sc[b.type]==='pct') return {pre:'', suf:T(b.pctKey)};
    return {pre:sym, suf: b.freq ? T(PER_SUFFIX[sc[b.freq]] || 'uPerYr') : ''};
  }
  if(p.type==='currency'){
    const per = p.per || (p.freqKey ? sc[p.freqKey] : null);
    return {pre:sym, suf: per ? T(PER_SUFFIX[per] || 'uPerMo') : ''};
  }
  return {pre:'', suf: p.suf ? T(p.suf) : ''};
}
const paramActive = (p, sc) => !p.activeIf || p.activeIf(p.shared ? shared : sc);

// The summary CSV keeps its Unit column: one unit per row, or each one the
// scenarios use ("$ or % of price") when their type fields differ.
function csvUnit(p){
  if(p.type==='select' || p.type==='boolean') return '';
  const units = [...new Set(scenarios.map(sc=>{ const a = paramAffix(p, sc); return a.pre + a.suf; }))];
  return units.join(T('unitOr')) + (p.auto ? ` (${T('autoNote')})` : '');
}

/* ── SWITCHING CURRENCY MODE ──
   On: the base is the page's own currency, every column that never named one
   is fixed in it, and the base's risk-free rate is the one the page had, so
   switching on changes no figure until a column moves to another currency.
   Off: every column is read in the base again (its code is kept, for when
   multi-currency comes back on), and the base's rate is the page's. */
function setMulti(on){
  if(!!on === multiOn()) return;
  if(on){
    fxs.rfr[fxs.base] = shared.riskFreeRate;
    fxs.on = true;
    scenarios.forEach(s=>{ if(!s.currency) s.currency = fxs.base; });
    ensureRfr();
  } else {
    shared.riskFreeRate = rfrOf(fxs.base);
    fxs.on = false;
    setPageSymbol(SharedCurrency.toSymbol(fxs.base, pageSym()));
  }
}
/* A new base: rates you typed keep what they said (re-quoted against the new
   base through today's cross rate), a cash or budget you set keeps its
   value, converted at today's rate, and the expected changes are re-quoted
   against the new base so every rate keeps its path: a currency X moving by
   (1 - aX) a year against the old base moves by (1 - aX) / (1 - aNew)
   against the new one, and the old base by 1 / (1 - aNew). */
function setBase(code){
  const old = fxs.base;
  if(!code || code === old) return;
  const k = FX ? FX.cross(code, old) : 0; // units of the old base per unit of the new
  scenarios.forEach(s=>{
    if(!(Number(s.fxRate) > 0)) return;
    s.fxRate = (curOf(s) !== code && k > 0) ? Number(s.fxRate) * k : null;
  });
  if(k > 0){
    const r2 = v => Math.round(v*100)/100;
    if(shared.initialCash > 0)   shared.initialCash   = r2(shared.initialCash / k);
    if(shared.monthlyBudget > 0) shared.monthlyBudget = r2(shared.monthlyBudget / k);
  }
  const gNew = 1 - trendOf(code)/100;
  if(gNew !== 1 && gNew > 0){
    const t = {};
    usedCurrencies().concat(Object.keys(fxs.trend || {})).forEach(c=>{
      if(c === code || c in t) return;
      t[c] = Math.min(TREND_MAX, Math.max(TREND_MIN, 100 * (1 - (1 - trendOf(c)/100) / gNew)));
    });
    fxs.trend = t;
  } else {
    fxs.trend = Object.assign({}, fxs.trend);
    delete fxs.trend[code];
  }
  fxs.base = code;
  ensureRfr();
}
// The years the "At year" box can reach: the shared horizon.
function syncYearMax(){
  const yi = document.getElementById('yearInput');
  const H = Math.max(1, Math.round(Number(shared.horizon) || 30));
  if(yi) yi.max = H;
  if(viewYear > H){ viewYear = H; if(yi) yi.value = H; }
}

/* ── MONEY ⇄ "%" ──
   A "%" cost is a share of something, so moving a cost between money and "%"
   restates it against that rather than keeping the figure: $32,000 on an
   $800,000 home is 4% of the price. The conversion lives in the engine, with
   the main page's, so one switch gives one figure on both pages. */
const pctBase = RVOEngine.pctBase, convertCostBasis = RVOEngine.convertCostBasis;

/* ── BUILD TABLE ── */

/* The render-row list: which table rows exist given the current modes and the
   max list lengths across scenarios. Scenarios with fewer periods/cost items
   than the max get darkened inactive cells to preserve table integrity.

   Rows where one field decides what another means share a group (`grp`): the
   deciding field first, the fields it governs after it as children, with no
   rule between them. A type decides whether a cost is money or a "%", and a
   frequency decides what period the money is per. */
function buildRenderRows(){
  const rows = [];
  const P = (key, grp, child) => ({type:'param', p:PARAM_MAP[key], grp:grp||null, child:!!child});
  // One cell across every column: the comparison's own figures.
  const S = (key, grp, child) => ({type:'shared', p:PARAM_MAP[key], grp:grp||null, child:!!child});
  rows.push({type:'sep', sepKey:'sepGeneral'});
  rows.push(S('horizon'), S('riskFreeRate'), S('initialCash'));
  rows.push(S('monthlyBudget','budget'), S('monthlyBudgetIncrease','budget',true));

  if(multiOn()){
    rows.push({type:'sep', sepKey:'sepCurrency'});
    rows.push({type:'fxPath'});
    if(fxs.path==='trend') rows.push({type:'fxTrend'});
    rows.push({type:'currency'}, {type:'fxRate'});
  }

  rows.push({type:'sep', sepKey:'sepOwn'});
  rows.push(P('propertyPrice'), P('downPaymentPct'));
  rows.push({type:'mode', modeKey:'mortgageMode', labelKey:'pMortgageMode'});
  if(modes.mortgageMode==='detailed') rows.push(P('mortgageType','mtype'), P('costInterestOnly','mtype',true));
  rows.push(P('mortgageTerm'));
  if(modes.mortgageMode==='simple'){
    rows.push(P('mortgageRate'));
  } else {
    const maxP = Math.max(1, ...scenarios.map(sc=>(sc.ratePeriods||[]).length));
    for(let k=0;k<maxP;k++) rows.push({type:'period', idx:k, subgroup:'rate-periods', first:k===0});
    rows.push({type:'addPeriod', subgroup:'rate-periods', last:true});
  }
  rows.push(P('houseGrowth'));
  rows.push(P('sellingCostPct'));
  rows.push({type:'mode', modeKey:'ownCostsMode', labelKey:'pOwnCostsMode'});
  if(modes.ownCostsMode==='simple'){
    rows.push(P('setupCostType','setup'), P('setupCost','setup',true));
    rows.push(P('ownOngoingCostType','own'), P('ownOngoingCostFreq','own',true), P('ownOngoingCost','own',true), P('ownOngoingInflation','own',true));
  } else {
    const maxS = Math.max(1, ...scenarios.map(sc=>(sc.ownSetupCosts||[]).length));
    for(let k=0;k<maxS;k++) rows.push({type:'cost', listKey:'ownSetupCosts', kind:'setup', idx:k, labelFn:'pSetupCostN', subgroup:'own-setup', first:k===0});
    rows.push({type:'addCost', listKey:'ownSetupCosts', btnKey:'btnAddSetupCost', subgroup:'own-setup', last:true});
    const maxO = Math.max(1, ...scenarios.map(sc=>(sc.ownOngoingCosts||[]).length));
    for(let k=0;k<maxO;k++) rows.push({type:'cost', listKey:'ownOngoingCosts', kind:'ongoing', idx:k, labelFn:'pOwnOngoingN', subgroup:'own-ongoing', first:k===0});
    rows.push({type:'addCost', listKey:'ownOngoingCosts', btnKey:'btnAddOngoingCost', subgroup:'own-ongoing', last:true});
  }

  rows.push({type:'sep', sepKey:'sepRent'});
  rows.push(P('rentFreq','rent'), P('rentAmount','rent',true), P('rentInflation'));
  rows.push({type:'mode', modeKey:'rentCostsMode', labelKey:'pRentCostsMode'});
  if(modes.rentCostsMode==='simple'){
    rows.push(P('rentOngoingCostType','rentcost'), P('rentOngoingCostFreq','rentcost',true), P('rentOngoingCost','rentcost',true), P('rentOngoingInflation','rentcost',true));
  } else {
    const maxR = Math.max(1, ...scenarios.map(sc=>(sc.rentOngoingCosts||[]).length));
    for(let k=0;k<maxR;k++) rows.push({type:'cost', listKey:'rentOngoingCosts', kind:'ongoing', idx:k, labelFn:'pRentOngoingN', subgroup:'rent-ongoing', first:k===0});
    rows.push({type:'addCost', listKey:'rentOngoingCosts', btnKey:'btnAddOngoingCost', subgroup:'rent-ongoing', last:true});
  }
  return rows;
}

/* `variant` is the state the control is in, for a tip that has one per state.
   A per-scenario row cannot name one state for the whole row, so it passes
   none and gets the default state's wording. */
function tipHtmlFor(tipKey, variant){
  if(!tipKey) return '';
  const tipText = window.RVO_TIP ? RVO_TIP(tipKey, variant, tipTable()) : '';
  return tipText ? `<span class="tip-icon" data-tip-key="${escAttr(tipKey)}"`
    + (variant ? ` data-tip-variant="${escAttr(variant)}"` : '')
    + (variant && (window.RVO_OPTION_TIPS || []).includes(tipKey) ? ' data-tip-options' : '')
    + ` data-tip="${escAttr(tipText)}">?</span>` : '';
}

const INACTIVE_TD = (offKey) => `<td class="scen-td inactive-td" title="${escAttr(T('notUsed'))}">`
  + (offKey ? `<span class="inactive-note">${escHtml(T(offKey))}</span>` : '') + `</td>`;

function periodCellHTML(sc, si, k){
  const list = sc.ratePeriods || [];
  if(k >= list.length) return INACTIVE_TD();
  const p = list[k];
  const term = sc.mortgageTerm ?? 30;
  const ranges = periodRanges(list, term);
  const {from, to} = ranges[k];
  const isLast = k === list.length-1;
  const floating = p.type === 'floating';
  const beyond = from > term;
  const ratesHtml = floating
    ? `<input class="mini-input rp-min" data-si="${si}" data-idx="${k}" type="text" inputmode="decimal" value="${loc(Number(p.rateMin)||0)}"/><span class="rp-dash">–</span><input class="mini-input rp-max" data-si="${si}" data-idx="${k}" type="text" inputmode="decimal" value="${loc(Number(p.rateMax)||0)}"/><span class="mini-unit">${T('uPctPa')}</span>`
    : `<input class="mini-input rp-rate" data-si="${si}" data-idx="${k}" type="text" inputmode="decimal" value="${loc(Number(p.rate)||0)}"/><span class="mini-unit">${T('uPctPa')}</span>`;
  return `<td class="scen-td detail-td">
    <div class="dcell${beyond?' dcell-beyond':''}">
      <div class="dcell-line">
        <span class="dcell-yrs">${T('uYr')} ${from}–${to}</span>
        <select class="mini-select rp-type" data-si="${si}" data-idx="${k}">
          <option value="fixed"${!floating?' selected':''}>${T('optFixed')}</option>
          <option value="floating"${floating?' selected':''}>${T('optFloating')}</option>
        </select>
        ${isLast?'':`<span class="mini-unit">${T('uToYr')}</span><input class="mini-input rp-to" data-si="${si}" data-idx="${k}" type="text" inputmode="numeric" value="${Math.round(Number(p.toYear)||to)}"/>`}
        ${list.length>1?SharedIcon.button('trash', T('removeTitle'), 'sm rp-del', `data-si="${si}" data-idx="${k}"`):''}
      </div>
      <div class="dcell-line">${ratesHtml}</div>
    </div>
  </td>`;
}

function costCellHTML(sc, si, listKey, kind, k){
  const list = sc[listKey] || [];
  if(k >= list.length) return INACTIVE_TD();
  const it = list[k];
  const isPct = it.basis === 'pct';
  const sym = symOf(sc);
  const pctLabel = listKey==='ownSetupCosts' ? T('optPctBuyPrice')
    : listKey==='ownOngoingCosts' ? T('optPctPropertyValue') : T('optPctAnnualRent');
  const basisOpts = kind==='setup'
    ? [['fixed', sym], ['pct', pctLabel]]
    : [['yearly', sym+' '+T('optPerYear')], ['monthly', sym+' '+T('optPerMonth')], ['weekly', sym+' '+T('optPerWeek')], ['pct', pctLabel]];
  const optsHtml = basisOpts.map(([v,l])=>`<option value="${v}"${it.basis===v?' selected':''}>${escHtml(l)}</option>`).join('');
  const amtVal = isPct ? loc(Number(it.amount)||0) : addCommas(Number(it.amount)||0);
  const inflHtml = (kind==='ongoing' && !isPct)
    ? `<div class="dcell-line"><span class="mini-unit">${T('lblInfl')}</span><input class="mini-input ci-infl" data-si="${si}" data-list="${listKey}" data-idx="${k}" type="text" inputmode="decimal" value="${loc(Number(it.inflation)||0)}"/><span class="mini-unit">${T('uPctPa')}</span></div>`
    : '';
  return `<td class="scen-td detail-td">
    <div class="dcell">
      <div class="dcell-line">
        <input class="mini-input mini-amt ci-amt" data-si="${si}" data-list="${listKey}" data-idx="${k}" type="text" inputmode="numeric" value="${escAttr(amtVal)}"/>
        <select class="mini-select ci-basis" data-si="${si}" data-list="${listKey}" data-idx="${k}">${optsHtml}</select>
        ${list.length>1?SharedIcon.button('trash', T('removeTitle'), 'sm ci-del', `data-si="${si}" data-list="${listKey}" data-idx="${k}"`):''}
      </div>
      ${inflHtml}
    </div>
  </td>`;
}

/* ── SHARED AND CURRENCY CELLS ── */
// A number field with its unit inside it, as every field on the page has.
function numberBox(cls, p, val, pre, suf, extra){
  return `<div class="input-wrap param-wrap">`
    + (pre ? `<span class="prefix">${escHtml(pre)}</span>` : '')
    + `<input class="param-input ${cls}" type="text" inputmode="${p.type==='integer'?'numeric':'decimal'}" data-key="${p.key}" data-ptype="${p.type}" data-min="${p.min!=null?p.min:0}" data-max="${p.max!=null?p.max:1000000000000}"`
    + (extra || '')
    + (p.auto ? ` placeholder="${escAttr(T('phAuto'))}"` : '')
    + ` value="${escAttr(inputText(p, val))}"/>`
    + (suf ? `<span class="suffix">${escHtml(suf)}</span>` : '')
    + `</div>`;
}
const scenName = i => (scenarios[i] && scenarios[i].name) || (T('scenPlaceholder')+' '+(i+1));
// "Auto: AUD 1,000,000 based on Melbourne · 1BR apartment", or nothing when set.
function autoNote(key){
  if(!plan) return '';
  if(key==='initialCash' && !plan.icManual && plan.icFrom >= 0)
    return T('autoBasedOn')(moneyFull(plan.ic, baseLabel()), scenName(plan.icFrom));
  if(key==='monthlyBudget' && !plan.bManual && plan.bFrom >= 0)
    return T('autoBudgetBasedOn')(moneyFull(plan.budget[0], baseLabel()), scenName(plan.bFrom));
  return '';
}
function sharedCellHTML(p, n){
  const td = inner => `<td class="scen-td shared-td" colspan="${n}">${inner}</td>`;
  if(!paramActive(p, null))
    return `<td class="scen-td inactive-td shared-td" colspan="${n}" title="${escAttr(T('notUsed'))}"><span class="inactive-note">${escHtml(T(p.offKey))}</span></td>`;
  if(p.key==='riskFreeRate' && multiOn()){
    // One rate per currency, the base first: every column in a currency shares it.
    return td(`<div class="rfr-list">` + usedCurrencies().map(c=>
      `<div class="rfr-item"><span class="rfr-cur">${escHtml(c)}</span>${numberBox('shared-input', p, rfrOf(c), '', T('uPctPa'), ` data-cur="${escAttr(c)}"`)}</div>`
    ).join('') + `</div>`);
  }
  const {pre, suf} = paramAffix(p, null);
  const note = p.auto ? `<span class="shared-note" data-note="${p.key}">${escHtml(autoNote(p.key))}</span>` : '';
  return td(`<div class="shared-line">${numberBox('shared-input', p, shared[p.key], pre, suf)}${note}</div>`);
}
function currencyOptions(selected){
  const list = FX ? FX.codes() : [];
  if(selected && !list.includes(selected)) list.push(selected);
  list.sort();
  return list.map(c=>`<option value="${c}"${c===selected?' selected':''}>${escHtml(c+' '+(FX ? FX.name(c, lang) : ''))}</option>`).join('');
}
function fmtDay(iso){
  const d = new Date(String(iso||'') + 'T00:00:00Z');
  if(isNaN(d)) return String(iso||'');
  return d.toLocaleDateString(lang==='id' ? 'id-ID' : 'en-GB', {day:'numeric', month:'short', year:'numeric', timeZone:'UTC'});
}
// A rate with the digits that matter: 10,833.45 · 1.0832 · 0.000061.
function fmtRate(r){
  if(!(r > 0)) return '';
  if(r >= 1000) return loc(r.toLocaleString('en-US', {maximumFractionDigits:2}));
  if(r >= 1) return loc(Number(r.toFixed(4)));
  return loc(Number(r.toPrecision(4)));
}
function fxSourceNote(sc){
  if(Number(sc.fxRate) > 0) return T('fxCustom');
  const src = FX && FX.source();
  if(!src || !(spotOf(sc) > 0)) return T('fxNone');
  return src.kind==='live' ? T('fxLive')(fmtDay(src.date)) : T('fxBundled')(fmtDay(src.date));
}
// The shared cash and year-1 budget as this column receives them.
function capitalNote(i){
  if(!plan || !plan.items[i] || !plan.items[i].ok) return '';
  const it = plan.items[i], l = it.cur;
  return T('fxCapital')(moneyFull(plan.ic * it.path[0], l), moneyFull(plan.budget[0] * it.path[1], l));
}
function fxCellHTML(sc, i){
  const c = curOf(sc);
  if(c === fxs.base) return `<td class="scen-td fx-td"><span class="fx-note">${escHtml(T('fxIsBase'))}</span></td>`;
  const r = spotOf(sc);
  return `<td class="scen-td fx-td">
    <div class="input-wrap param-wrap"><span class="prefix">1 ${escHtml(fxs.base)} =</span><input class="param-input fx-input" type="text" inputmode="decimal" data-si="${i}" data-min="0.000001" data-max="1000000000" value="${escAttr(fmtRate(r))}"/><span class="suffix">${escHtml(c)}</span></div>
    <div class="fx-note" data-fx-note="${i}">${escHtml(fxSourceNote(sc))}</div>
    <div class="fx-note fx-capital" data-fx-cap="${i}">${escHtml(capitalNote(i))}</div>
  </td>`;
}
/* The expected change, one field per currency other than the base (every
   column in a currency shares it), each with a note saying in words what the
   figure does to the rate, and where the rate ends up. */
const fmtTrendPct = v => loc(Number(Math.abs(v).toFixed(2)));
function trendNote(cur, a){
  const base = fxs.base;
  return a < 0 ? T('trendUp')(base, cur, fmtTrendPct(a))
    : a > 0 ? T('trendDown')(base, cur, fmtTrendPct(a)) : T('trendFlat')(base, cur);
}
function trendPathNote(cur, a){
  const it = plan && plan.items.find(x=>x.cur===cur && x.ok);
  if(!it) return '';
  return T('trendPath')(fxs.base, fmtRate(it.s0), fmtRate(it.s0 * Math.pow(1 - a/100, plan.H)), cur, plan.H);
}
function trendListHTML(){
  const list = usedCurrencies().filter(c=>c!==fxs.base);
  if(!list.length) return `<span class="fx-note">${escHtml(T('trendNone'))}</span>`;
  return `<div class="rfr-list trend-list">` + list.map(c=>{
    const a = trendOf(c);
    return `<div class="trend-item"><div class="rfr-item"><span class="rfr-cur">${escHtml(c)}</span>`
      + `<div class="input-wrap param-wrap"><input class="param-input fx-trend-input" type="text" inputmode="decimal" data-cur="${escAttr(c)}" data-min="${TREND_MIN}" data-max="${TREND_MAX}" value="${escAttr(a.toFixed(2))}"/><span class="suffix">${escHtml(T('uPctPa'))}</span></div></div>`
      + `<div class="fx-note trend-note" data-trend-note="${escAttr(c)}">${escHtml(trendNote(c, a))}</div>`
      + `<div class="fx-note" data-trend-path="${escAttr(c)}">${escHtml(trendPathNote(c, a))}</div></div>`;
  }).join('') + `</div>`;
}
// A column's own warnings, under its name: a cash balance that goes below
// zero would be money borrowed at the risk-free rate, which no lender offers,
// so the column is not compared and says why.
function headerNotes(i){
  const out = [];
  const clamped = viewYr();
  if(clamped < viewYear) out.push(`<span class="scen-header-sub">${T('cappedAt')(clamped)}</span>`);
  const sf = scenarioResults[i] && scenarioResults[i].shortfalls;
  if(sf && sf.own)  out.push(`<span class="scen-header-sub scen-warn">${escHtml(T('shortOwn')(sf.own.year))}</span>`);
  if(sf && sf.rent) out.push(`<span class="scen-header-sub scen-warn">${escHtml(T('shortRent')(sf.rent.year))}</span>`);
  return out.join('');
}

function buildTableHTML(){
  const n = scenarios.length;
  const colCount = n + 2;

  const thScens = scenarios.map((sc,i)=>{
    return `<th class="scen-th${QS && QS.all().length ? ' has-preset' : ''}"><div class="scen-header-cell">
      <div class="scen-header-actions">
        ${n>1?`<button type="button" class="col-grip" data-col-grip="${i}" title="${escAttr(T('dragTitle'))}" aria-label="${escAttr(T('dragTitle'))}">⠿</button>`:''}
        <div class="scen-name-field">
          <input class="scen-name-input" data-si="${i}" value="${escHtml(sc.name)}" placeholder="${T('scenPlaceholder')} ${i+1}"/>
          ${presetPickerHTML(i)}
        </div>
        ${SharedIcon.button('duplicate', T('dupTitle'), 'btn-head-icon btn-dupe', `data-si="${i}"`)}
        ${n>1?SharedIcon.button('trash', T('removeTitle'), 'btn-head-icon rmv-scen', `data-si="${i}"`):''}
      </div>
      <div class="scen-header-notes">${headerNotes(i)}</div>
    </div></th>`;
  }).join('');

  const trailTd = `<td class="trail-td"></td>`;
  const renderRows = buildRenderRows();
  let bodyHtml = '';
  renderRows.forEach((r,ri)=>{
    if(r.type==='sep'){
      const sepIcon = {sepGeneral:'general', sepCurrency:'general', sepOwn:'own', sepRent:'rent'}[r.sepKey];
      const icnHtml = sepIcon ? `<span class="ricon ricon-${sepIcon}" aria-hidden="true"></span>` : '';
      bodyHtml += `<tr class="group-sep-tr"><td colspan="${colCount}">${icnHtml}${T(r.sepKey)}</td></tr>`;
      return;
    }
    const prevR = renderRows[ri-1], nextR = renderRows[ri+1];
    // Detailed lists (rate periods, cost items) keep their framed subgroup.
    const sub = r.subgroup || null;
    const isFirst = sub && (r.first || !prevR || prevR.subgroup!==sub);
    const isLast  = sub && (r.last  || !nextR || nextR.subgroup!==sub);
    // A deciding field and the fields it governs: one group, no rule between.
    const grp = r.grp || null;
    const rowClass = [
      sub ? 'subgroup-row' : '',
      isFirst ? 'subgroup-first' : '',
      isLast  ? 'subgroup-last'  : '',
      grp ? 'grp' : '',
      grp && (!prevR || prevR.grp!==grp) ? 'grp-first' : '',
      grp && (!nextR || nextR.grp!==grp) ? 'grp-last'  : '',
      r.child ? 'grp-child' : '',
    ].filter(Boolean).join(' ');
    const trOpen = `<tr${rowClass?' class="'+rowClass+'"':''}>`;

    if(r.type==='mode'){
      const cur = modes[r.modeKey];
      const seg = `<div class="seg-group mode-seg" data-mode-key="${r.modeKey}">
        <button class="seg-btn${cur==='simple'?' active':''}" data-val="simple">${T('segSimple')}</button>
        <button class="seg-btn${cur==='detailed'?' active':''}" data-val="detailed">${T('segDetailed')}</button>
      </div>`;
      bodyHtml += `<tr class="mode-tr"><td class="label-td">${escHtml(T(r.labelKey))}${tipHtmlFor(r.tip, cur)}</td><td class="scen-td mode-td" colspan="${n}">${seg}</td>${trailTd}</tr>`;
      return;
    }
    if(r.type==='period'){
      const tds = scenarios.map((sc,i)=>periodCellHTML(sc,i,r.idx)).join('');
      bodyHtml += `${trOpen}<td class="label-td">${escHtml(T('pRatePeriodN')(r.idx+1))}${r.idx===0?tipHtmlFor('rateSchedule'):''}</td>${tds}${trailTd}</tr>`;
      return;
    }
    if(r.type==='addPeriod'){
      const tds = scenarios.map((sc,i)=>`<td class="scen-td add-td"><button class="btn-add add-period-btn" data-si="${i}">${T('btnAddPeriod')}</button></td>`).join('');
      bodyHtml += `${trOpen}<td class="label-td"></td>${tds}${trailTd}</tr>`;
      return;
    }
    if(r.type==='cost'){
      const tds = scenarios.map((sc,i)=>costCellHTML(sc,i,r.listKey,r.kind,r.idx)).join('');
      const tip = r.idx===0 ? tipHtmlFor(r.listKey==='ownSetupCosts'?'setupCost':r.listKey==='ownOngoingCosts'?'ownOngoingCost':'rentOngoingCost') : '';
      bodyHtml += `${trOpen}<td class="label-td">${escHtml(T(r.labelFn)(r.idx+1))}${tip}</td>${tds}${trailTd}</tr>`;
      return;
    }
    if(r.type==='addCost'){
      const tds = scenarios.map((sc,i)=>`<td class="scen-td add-td"><button class="btn-add add-cost-btn" data-si="${i}" data-list="${r.listKey}">${T(r.btnKey)}</button></td>`).join('');
      bodyHtml += `${trOpen}<td class="label-td"></td>${tds}${trailTd}</tr>`;
      return;
    }
    if(r.type==='shared'){
      const variant = r.p.tip && r.p.tip.indexOf('sens')===0 ? (multiOn() ? 'multi' : 'single')
        : r.p.key==='monthlyBudgetIncrease' ? (shared.monthlyBudget > 0 ? 'manual' : 'auto') : null;
      bodyHtml += `${trOpen}<td class="label-td">${escHtml(T(r.p.labelKey))}${tipHtmlFor(r.p.tip, variant)}</td>${sharedCellHTML(r.p, n)}${trailTd}</tr>`;
      return;
    }
    if(r.type==='fxPath'){
      const opts = [['parity','optParity'],['hold','optHold'],['trend','optTrend']].map(([v,k])=>`<option value="${v}"${fxs.path===v?' selected':''}>${escHtml(T(k))}</option>`).join('');
      bodyHtml += `${trOpen}<td class="label-td">${escHtml(T('pFxPath'))}${tipHtmlFor('fxPath')}</td><td class="scen-td shared-td" colspan="${n}"><select class="fxpath-select">${opts}</select></td>${trailTd}</tr>`;
      return;
    }
    if(r.type==='fxTrend'){
      bodyHtml += `${trOpen}<td class="label-td">${escHtml(T('pFxTrend'))}${tipHtmlFor('fxTrend')}</td><td class="scen-td shared-td" colspan="${n}">${trendListHTML()}</td>${trailTd}</tr>`;
      return;
    }
    if(r.type==='currency'){
      const tds = scenarios.map((sc,i)=>`<td class="scen-td"><select class="cur-select" data-si="${i}">${currencyOptions(curOf(sc))}</select></td>`).join('');
      bodyHtml += `${trOpen}<td class="label-td">${escHtml(T('pScenCurrency'))}${tipHtmlFor('scenCurrency')}</td>${tds}${trailTd}</tr>`;
      return;
    }
    if(r.type==='fxRate'){
      const tds = scenarios.map((sc,i)=>fxCellHTML(sc, i)).join('');
      bodyHtml += `${trOpen}<td class="label-td">${escHtml(T('pFxRate'))}${tipHtmlFor('fxRate')}</td>${tds}${trailTd}</tr>`;
      return;
    }

    // r.type==='param'
    const p = r.p;
    const tds = scenarios.map((sc,i)=>{
      // A field the engine does not read for this scenario (a frequency under
      // a "%" type, say) is shown as unused, not as an input that does nothing.
      if(!paramActive(p, sc)) return INACTIVE_TD(p.offKey);
      let inp = '';
      if(p.type==='select'){
        const optLabel = o => { const l = o.lk ? T(o.lk) : o.l; return typeof l==='function' ? l(symOf(sc)) : l; };
        const opts = (p.options||[]).map(o=>`<option value="${escAttr(o.v)}"${sc[p.key]===o.v?' selected':''}>${escHtml(optLabel(o))}</option>`).join('');
        inp = `<select class="param-select" data-si="${i}" data-key="${p.key}">${opts}</select>`;
      } else if(p.type==='boolean'){
        inp = `<div class="param-bool-wrap"><input type="checkbox" class="param-bool" data-si="${i}" data-key="${p.key}"${sc[p.key]!==false?' checked':''}/><span class="param-bool-label">${T('boolEnabled')}</span></div>`;
      } else {
        const {pre, suf} = paramAffix(p, sc);
        inp = `<div class="input-wrap param-wrap">`
          + (pre ? `<span class="prefix">${escHtml(pre)}</span>` : '')
          + `<input class="param-input" type="text" inputmode="${p.type==='integer'?'numeric':'decimal'}" data-si="${i}" data-key="${p.key}" data-ptype="${p.type}" data-min="${p.min!=null?p.min:0}" data-max="${p.max!=null?p.max:1000000000000}"`
          + (p.auto ? ` placeholder="${escAttr(T('phAuto'))}"` : '')
          + ` value="${escAttr(inputText(p, sc[p.key]))}"/>`
          + (suf ? `<span class="suffix">${escHtml(suf)}</span>` : '')
          + `</div>`;
      }
      return `<td class="scen-td">${inp}</td>`;
    }).join('');

    bodyHtml += `${trOpen}<td class="label-td">${escHtml(T(p.labelKey))}${tipHtmlFor(p.tip)}</td>${tds}${trailTd}</tr>`;
  });

  const ml = metricLabel();
  // Results are the comparison's, so every column reads in the base currency.
  const bl = baseLabel();
  const ownTds  = scenarios.map((_,i)=>{ const v=getMetricValues(i); return `<td class="scen-td num-td">${v.own!==null?money(v.own,bl):'—'}</td>`; }).join('');
  const rentTds = scenarios.map((_,i)=>{ const v=getMetricValues(i); return `<td class="scen-td num-td">${v.rent!==null?money(v.rent,bl):'—'}</td>`; }).join('');
  const deltaTds= scenarios.map((_,i)=>{ const v=getMetricValues(i); if(v.own===null) return `<td class="scen-td num-td">—</td>`; const d=v.own-v.rent; return `<td class="scen-td num-td ${deltaColor(d)}">${d>=0?'+':''}${money(d,bl)}</td>`; }).join('');

  const actionTds = scenarios.map((_,i)=>`<td class="scen-td action-td">
      <div class="scen-actions">
        <button class="btn-scen-action dl-own" data-si="${i}" title="${escAttr(T('dlOwnTitle'))}">⬇<span class="ricon ricon-own" aria-hidden="true"></span></button>
        <button class="btn-scen-action dl-rent" data-si="${i}" title="${escAttr(T('dlRentTitle'))}">⬇<span class="ricon ricon-rent" aria-hidden="true"></span></button>
        <button class="btn-scen-action show-chart" data-si="${i}" title="${escAttr(T('chartBtnTitle'))}"><span class="ricon ricon-chart" aria-hidden="true"></span></button>
      </div>
    </td>`).join('');

  return `<table class="dt"><thead><tr>
    <th class="label-td">${T('tableHeaderParam')}</th>${thScens}
    <th style="white-space:nowrap;vertical-align:middle;"><button class="btn-add" id="addScenBtn">${T('btnAddScenario')}</button></th>
  </tr></thead><tbody>
    ${bodyHtml}
    <tr class="sep-tr"><td colspan="${colCount}"></td></tr>
    ${viewRowHTML(n, trailTd)}
    ${fxWarnRowHTML(colCount)}
    <tr class="out-own"><td class="label-td"><span class="ricon ricon-own" aria-hidden="true"></span><span class="out-lbl-text">${T('ownOutputLabel')(ml)}</span></td>${ownTds}${trailTd}</tr>
    <tr class="out-rent"><td class="label-td"><span class="ricon ricon-rent" aria-hidden="true"></span><span class="out-lbl-text">${T('rentOutputLabel')(ml)}</span></td>${rentTds}${trailTd}</tr>
    <tr class="out-delta"><td class="label-td">${T('deltaLabel')}</td>${deltaTds}${trailTd}</tr>
    <tr class="out-actions"><td class="label-td">${T('actionsLabel')}</td>${actionTds}${trailTd}</tr>
  </tbody></table>`;
}

/* What the results read: the metric and the year, one choice for every
   column so the columns compare like with like. */
const METRICS = [['netEquity','metricNetEquity'],['cash','metricLiquidCash'],['cost','metricAccumCost']];
function viewRowHTML(n, trailTd){
  const btns = METRICS.map(([m,k])=>`<button type="button" class="seg-btn${metric===m?' active':''}" data-metric="${m}"><span class="lbl-long">${escHtml(T(k))}</span><span class="lbl-short">${escHtml(T(k+'Short'))}</span></button>`).join('');
  const H = Math.max(1, Math.round(Number(shared.horizon) || 30));
  return `<tr class="view-tr"><td class="label-td">${escHtml(T('labelView'))}</td><td class="scen-td view-td" colspan="${n}"><div class="view-ctrls" data-no-persist>
      <div class="seg-group" id="metricGroup" role="group" aria-label="${escAttr(T('labelMetric').replace(/:$/,''))}">${btns}</div>
      <label class="year-wrap"><span class="controls-label">${escHtml(T('labelAtYear'))}</span><input type="number" class="year-input" id="yearInput" data-unit="year" min="1" max="${H}" value="${viewYear}"/><span class="year-hint">${escHtml(T('yearHint'))}</span></label>
    </div></td>${trailTd}</tr>`;
}
/* Columns in different currencies read as one money (multi-currency off)
   are flagged above the results they distort. */
function fxWarnRowHTML(colCount){
  if(multiOn()) return '';
  const codes = [...new Set(scenarios.map(s=>s.currency).filter(Boolean))];
  if(!(codes.length > 1 || (codes.length === 1 && codes[0] !== fxs.base))) return '';
  return `<tr class="fx-warn-tr"><td colspan="${colCount}"><span class="fx-warn" id="fxWarn">${escHtml(T('fxWarn')([...new Set([fxs.base, ...codes])].join(', ')))}</span></td></tr>`;
}

/* ── RERENDER OUTPUT ONLY ── */
function rerenderOutputOnly(){
  const wrap = document.getElementById('tableWrap');
  if(!wrap) return;
  const ml = metricLabel();
  const ol = wrap.querySelector('tr.out-own .label-td .out-lbl-text');   if(ol) ol.textContent = T('ownOutputLabel')(ml);
  const rl = wrap.querySelector('tr.out-rent .label-td .out-lbl-text');  if(rl) rl.textContent = T('rentOutputLabel')(ml);
  const oTds = wrap.querySelectorAll('tr.out-own td.scen-td');
  const rTds = wrap.querySelectorAll('tr.out-rent td.scen-td');
  const dTds = wrap.querySelectorAll('tr.out-delta td.scen-td');
  const s = baseLabel();
  scenarios.forEach((sc,i)=>{
    const v = getMetricValues(i);
    if(oTds[i]) oTds[i].textContent = v.own!==null  ? money(v.own, s)  : '—';
    if(rTds[i]) rTds[i].textContent = v.rent!==null ? money(v.rent, s) : '—';
    if(dTds[i]){
      if(v.own===null){ dTds[i].textContent='—'; dTds[i].className='scen-td num-td'; return; }
      const d = v.own-v.rent;
      dTds[i].textContent = (d>=0?'+':'')+money(d,s);
      dTds[i].className   = 'scen-td num-td '+deltaColor(d);
    }
  });
  updateNotes();
}
/* Everything an edit to one column can move in the others without changing
   the table's shape: the Auto notes, the money each column receives, and the
   warnings under each name. */
function updateNotes(){
  const wrap = document.getElementById('tableWrap');
  if(!wrap) return;
  wrap.querySelectorAll('.shared-note[data-note]').forEach(el=>{ el.textContent = autoNote(el.dataset.note); });
  wrap.querySelectorAll('[data-fx-cap]').forEach(el=>{ el.textContent = capitalNote(+el.dataset.fxCap); });
  wrap.querySelectorAll('.scen-header-notes').forEach((el,i)=>{ el.innerHTML = headerNotes(i); });
}

// An edit anywhere is an edit everywhere: the shared cash and budget follow
// the largest need, so every column is computed again.
function recomputeScenario(){
  recompute();
  if(persist) persist.schedule(); // per-scenario edits — save them
}

/* ── RERENDER ── */
function rerender(){
  if(persist) persist.schedule(); // scenario edits funnel through here — save them
  recompute();
  const wrap = document.getElementById('tableWrap');
  if(!wrap) return;
  wrap.innerHTML = buildTableHTML();
  wireEvents();
}

/* ── CSV DOWNLOAD ── */
function describePeriod(sc, k){
  const list = sc.ratePeriods || [];
  if(k >= list.length) return '';
  const p = list[k];
  const r = periodRanges(list, sc.mortgageTerm ?? 30)[k];
  return p.type==='floating'
    ? `floating yr ${r.from}-${r.to} @ ${Number(p.rateMin)||0}-${Number(p.rateMax)||0}%`
    : `fixed yr ${r.from}-${r.to} @ ${Number(p.rate)||0}%`;
}
function describeCostItem(sc, listKey, kind, k){
  const list = sc[listKey] || [];
  if(k >= list.length) return '';
  const it = list[k];
  const amt = Number(it.amount)||0;
  if(it.basis==='pct'){
    const of = listKey==='ownSetupCosts' ? 'of buy price' : listKey==='ownOngoingCosts' ? 'of property value' : 'of annual rent';
    return `${amt}% ${of}`;
  }
  if(kind==='setup') return `${amt} fixed`;
  return `${amt} ${it.basis} (+${Number(it.inflation)||0}%/yr)`;
}
function downloadCSV(){
  const esc = v => '"'+String(v).replace(/"/g,'""')+'"';
  const lines = [];
  lines.push([esc(T('tableHeaderParam')), esc(T('tableHeaderUnit')), ...scenarios.map(sc=>esc(sc.name))].join(','));
  const each = f => scenarios.map((sc,i)=>esc(f(sc,i)));
  buildRenderRows().forEach(r=>{
    if(r.type==='sep' || r.type==='addPeriod' || r.type==='addCost') return;
    /* A shared figure is written under every column, as it always was, so a
       file still reads one value per scenario; it is read back from the
       first column. The risk-free rate in multi-currency mode is each
       column's currency's, with the base's on a row of its own. */
    if(r.type==='shared'){
      const p = r.p;
      if(p.key==='riskFreeRate' && multiOn()){
        lines.push([esc(T(p.labelKey)), esc(T('uPctPa')), ...each(sc=>rfrOf(curOf(sc)))].join(','));
        lines.push([esc(T('pBaseRiskFree')), esc(T('uPctPa')), ...each(()=>rfrOf(fxs.base))].join(','));
        return;
      }
      lines.push([esc(T(p.labelKey)), esc(csvUnit(p)), ...each(()=>shared[p.key]??0)].join(','));
      return;
    }
    if(r.type==='fxPath'){
      lines.push([esc(T('pBaseCurrency')), esc(''), ...each(()=>fxs.base)].join(','));
      lines.push([esc(T('pFxPath')), esc(''), ...each(()=>fxs.path)].join(','));
      return;
    }
    if(r.type==='fxTrend'){
      lines.push([esc(T('pFxTrend')), esc(T('uPctPa')), ...each(sc=>trendOf(curOf(sc)))].join(','));
      return;
    }
    if(r.type==='currency'){
      lines.push([esc(T('pScenCurrency')), esc(''), ...each(sc=>curOf(sc))].join(','));
      return;
    }
    if(r.type==='fxRate'){
      lines.push([esc(T('pFxRate')), esc('per 1 '+fxs.base), ...each(sc=>{ const v = spotOf(sc); return v > 0 ? v : ''; })].join(','));
      return;
    }
    if(r.type==='mode'){
      lines.push([esc(T(r.labelKey)), esc(''), ...scenarios.map(()=>esc(modes[r.modeKey]))].join(','));
      return;
    }
    if(r.type==='period'){
      lines.push([esc(T('pRatePeriodN')(r.idx+1)), esc(''), ...scenarios.map(sc=>esc(describePeriod(sc, r.idx)))].join(','));
      return;
    }
    if(r.type==='cost'){
      lines.push([esc(T(r.labelFn)(r.idx+1)), esc(''), ...scenarios.map(sc=>esc(describeCostItem(sc, r.listKey, r.kind, r.idx)))].join(','));
      return;
    }
    const p = r.p;
    lines.push([esc(T(p.labelKey)), esc(csvUnit(p)), ...scenarios.map(sc=>{
      if(p.type==='boolean') return esc(sc[p.key]!==false?'Yes':'No');
      if(p.type==='select')  return esc(sc[p.key]||'');
      return esc(sc[p.key]??0);
    })].join(','));
  });
  lines.push('');
  const ml = metricLabel();
  // cleanCSV() renders the labels as plain ASCII: the cosmetic em-dash separator
  // is dropped ("Own — Net Equity" -> "Own Net Equity") while the functional
  // delta/minus are kept ("Δ Own − Rent" -> "Delta Own - Rent"). Empty cells
  // mark scenarios with no value.
  // The empty second cell keeps these result rows aligned with the parameter
  // rows above, which carry a "Unit" column between the label and the scenarios.
  const bl = baseLabel();
  lines.push([esc(T('ownOutputLabel')(ml)),  esc(''), ...scenarios.map((_,i)=>{ const v=getMetricValues(i); return esc(v.own!==null?money(v.own,bl):''); })].join(','));
  lines.push([esc(T('rentOutputLabel')(ml)), esc(''), ...scenarios.map((_,i)=>{ const v=getMetricValues(i); return esc(v.rent!==null?money(v.rent,bl):''); })].join(','));
  lines.push([esc(T('deltaLabel')),          esc(''), ...scenarios.map((_,i)=>{ const v=getMetricValues(i); if(v.own===null) return esc(''); const d=v.own-v.rent; return esc((d>=0?'+':'')+money(d,bl)); })].join(','));

  const blob = new Blob([RVOExport.cleanCSV(lines.join('\n'))], {type:'text/csv;charset=utf-8'});
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'rent-vs-own-sensitivity.csv';
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  URL.revokeObjectURL(a.href);
}

/* ── CSV UPLOAD ──
   Rebuilds the scenarios + section modes from a CSV in the same layout produced
   by downloadCSV(). The trailing result rows (Net Equity / Δ) are optional and
   ignored, so a downloaded CSV — with or without those last 3 rows — round-trips
   back to the identical computed result. */
function parseCSVText(text){
  const rows = [];
  let row = [], field = '', inQ = false;
  for(let i=0; i<text.length; i++){
    const c = text[i];
    if(inQ){
      if(c==='"'){ if(text[i+1]==='"'){ field+='"'; i++; } else inQ=false; }
      else field += c;
      continue;
    }
    if(c==='"'){ inQ = true; }
    else if(c===','){ row.push(field); field=''; }
    else if(c==='\n' || c==='\r'){
      if(c==='\r' && text[i+1]==='\n') i++;
      row.push(field); rows.push(row); row=[]; field='';
    } else field += c;
  }
  if(field.length || row.length){ row.push(field); rows.push(row); }
  return rows;
}

// Reverse maps: translated label → param key / mode key (both languages).
/* Row labels a CSV saved before the October 2026 relabel carries. The importer
   reads rows by label, so an old file must still find its rows under the
   names it was written with, in either language. The growth rates were
   "inflation" until General inflation became the one inflation on the
   calculator. */
const LEGACY_ROW_LABELS = {
  pOwnOngoingInflation:  ['Own cost inflation', 'Inflasi biaya rutin beli'],
  pRentInflation:        ['Rent inflation'],
  pRentOngoingInflation: ['Rent cost inflation', 'Inflasi biaya rutin sewa'],
  pHorizon:       ['Horizon'],
  pHouseGrowth:   ['House Growth (RPPI)'],
  pMonthlyBudget: ['Anggaran Rumah Bulanan'],
  pMortgageType:  ['Tipe KPR'],
  pMortgageMode:  ['Mortgage Mode', 'Mode KPR'],
  pOwnCostsMode:  ['Own Costs Mode', 'Mode Biaya Beli'],
  pRentCostsMode: ['Rent Costs Mode', 'Mode Biaya Sewa'],
};
function buildReverseLabelMaps(){
  const norm = s => String(s||'').trim().toLowerCase();
  const paramByLabel = {}, modeByLabel = {};
  const MODES = [['pMortgageMode','mortgageMode'],['pOwnCostsMode','ownCostsMode'],['pRentCostsMode','rentCostsMode']];
  ['en','id'].forEach(lg=>{
    const L = LANG_SENS[lg];
    PARAMS.forEach(p=>{ const lbl = L[p.labelKey]; if(typeof lbl==='string') paramByLabel[norm(lbl)] = p.key; });
    MODES.forEach(([lk,mk])=>{
      const lbl = L[lk]; if(typeof lbl==='string') modeByLabel[norm(lbl)] = mk;
    });
  });
  PARAMS.forEach(p=>{ (LEGACY_ROW_LABELS[p.labelKey]||[]).forEach(l=>{ if(!(norm(l) in paramByLabel)) paramByLabel[norm(l)] = p.key; }); });
  MODES.forEach(([lk,mk])=>{ (LEGACY_ROW_LABELS[lk]||[]).forEach(l=>{ if(!(norm(l) in modeByLabel)) modeByLabel[norm(l)] = mk; }); });
  return {paramByLabel, modeByLabel};
}

// "Rate, period 1" / "Bunga, periode 1" as written since the October 2026
// relabel, and "Rate Period 1" / "Periode Bunga 1" as written before it.
const RE_PERIOD = /^(?:rate,?\s*period|bunga,\s*periode|periode bunga)\s+(\d+)$/i;
const RE_SETUP  = /^(?:setup cost|biaya awal)\s+(\d+)$/i;
const RE_OWN_ON = /^(?:own ongoing cost|biaya rutin beli)\s+(\d+)$/i;
const RE_RENT_ON= /^(?:rent ongoing cost|biaya rutin sewa)\s+(\d+)$/i;

// Inverse of describePeriod(): "fixed yr 1-30 @ 6%" / "floating yr 1-5 @ 4-6%".
function parsePeriodCell(text){
  const m = String(text||'').trim().match(/^(fixed|floating)\s+yr\s+(\d+)-(\d+)\s+@\s+([\d.]+)(?:-([\d.]+))?%$/i);
  if(!m) return null;
  const toYear = parseInt(m[3],10);
  if(m[1].toLowerCase()==='floating'){
    const a = parseFloat(m[4])||0, b = parseFloat(m[5]!==undefined?m[5]:m[4])||0;
    return {toYear, type:'floating', rate:a, rateMin:Math.min(a,b), rateMax:Math.max(a,b)};
  }
  const r = parseFloat(m[4])||0;
  return {toYear, type:'fixed', rate:r, rateMin:r, rateMax:r};
}
// Inverse of describeCostItem().
function parseCostCell(text, kind){
  const s = String(text||'').trim();
  let m;
  if((m = s.match(/^([\d.]+)%\s+/))){ return {amount:parseFloat(m[1])||0, basis:'pct', inflation:0}; }
  if((m = s.match(/^([\d,]+(?:\.\d+)?)\s+fixed$/i))){ return {amount:parseNum(m[1]), basis:'fixed'}; }
  if((m = s.match(/^([\d,]+(?:\.\d+)?)\s+(yearly|monthly|weekly)\s+\(\+([\d.]+)%\/yr\)$/i))){
    return {amount:parseNum(m[1]), basis:m[2].toLowerCase(), inflation:parseFloat(m[3])||0};
  }
  return null;
}

function buildScenariosFromCSV(text){
  const rows = parseCSVText(text);
  if(!rows.length) throw new Error('empty');
  // Locate header: first row whose first cell is the Parameter header (any lang).
  const isHeader = r => r && r[0] && /^(parameter)$/i.test(String(r[0]).trim());
  let h = rows.findIndex(isHeader);
  if(h < 0) h = 0;
  const header = rows[h];
  const names = header.slice(2).map(s=>String(s||'').trim()).filter((_,i)=> header[2+i] !== undefined);
  // Trim trailing empty name columns (the result section has fewer columns).
  let nScen = names.length;
  while(nScen > 0 && names[nScen-1]==='') nScen--;
  if(nScen < 1) throw new Error('no scenarios');

  const {paramByLabel, modeByLabel} = buildReverseLabelMaps();
  // The multi-currency rows, by label in either language.
  const fxByLabel = {};
  ['en','id'].forEach(lg=>{ [['pBaseCurrency','base'],['pBaseRiskFree','baseRfr'],['pFxPath','path'],['pFxTrend','trend'],['pScenCurrency','cur'],['pFxRate','rate']]
    .forEach(([lk,k])=>{ fxByLabel[String(LANG_SENS[lg][lk]).trim().toLowerCase()] = k; }); });
  const fxRows = {};
  const newModes = {mortgageMode:'simple', ownCostsMode:'simple', rentCostsMode:'simple'};
  const sym = (document.getElementById('currencySelect') || {}).value || '$';
  const newScen = [];
  for(let j=0;j<nScen;j++){
    const sc = cloneScenario(DEFAULT_SCENARIO);
    sc.name = names[j] || ((lang === 'id' ? 'Skenario ' : 'Scenario ')+(j+1));
    sc.currencySymbol = sym;
    sc.ratePeriods = null; sc.ownSetupCosts = null; sc.ownOngoingCosts = null; sc.rentOngoingCosts = null;
    newScen.push(sc);
  }

  for(let ri=h+1; ri<rows.length; ri++){
    const r = rows[ri];
    if(!r) continue;
    const label = String(r[0]||'').trim();
    if(label==='' ){
      // Blank row marks the start of the (ignored) result section → stop.
      const allEmpty = r.every(c=>String(c||'').trim()==='');
      if(allEmpty) break;
      continue;
    }
    const lc = label.toLowerCase();
    const valAt = j => (r[2+j] !== undefined ? String(r[2+j]) : '');

    if(fxByLabel[lc]){
      fxRows[fxByLabel[lc]] = Array.from({length:nScen}, (_,j)=>valAt(j).trim());
      continue;
    }
    // Section mode rows (value identical across columns → read first).
    if(modeByLabel[lc]){
      const v = String(valAt(0)).trim().toLowerCase();
      newModes[modeByLabel[lc]] = (v==='detailed') ? 'detailed' : 'simple';
      continue;
    }
    // Simple-mode parameter rows.
    if(paramByLabel[lc]){
      const key = paramByLabel[lc], p = PARAM_MAP[key];
      for(let j=0;j<nScen;j++){
        const raw = valAt(j).trim();
        if(raw==='') continue;
        if(p.type==='boolean')      newScen[j][key] = /^(yes|true|1|ya)$/i.test(raw);
        else if(p.type==='select')  newScen[j][key] = raw;
        else                        newScen[j][key] = parseNum(raw);
      }
      continue;
    }
    // Detailed rate-period rows.
    let mm = label.match(RE_PERIOD);
    if(mm){
      const idx = parseInt(mm[1],10)-1;
      for(let j=0;j<nScen;j++){
        const obj = parsePeriodCell(valAt(j));
        if(!obj) continue;
        if(!Array.isArray(newScen[j].ratePeriods)) newScen[j].ratePeriods = [];
        newScen[j].ratePeriods[idx] = obj;
      }
      continue;
    }
    // Detailed cost rows.
    const costMatch = (re,listKey,kind)=>{
      const m = label.match(re); if(!m) return false;
      const idx = parseInt(m[1],10)-1;
      for(let j=0;j<nScen;j++){
        const obj = parseCostCell(valAt(j), kind);
        if(!obj) continue;
        if(!Array.isArray(newScen[j][listKey])) newScen[j][listKey] = [];
        newScen[j][listKey][idx] = obj;
      }
      return true;
    };
    if(costMatch(RE_SETUP,'ownSetupCosts','setup')) continue;
    if(costMatch(RE_OWN_ON,'ownOngoingCosts','ongoing')) continue;
    if(costMatch(RE_RENT_ON,'rentOngoingCosts','ongoing')) continue;
    // Unknown label → ignore (forward-compatible).
  }

  // Compact any sparse detailed lists (remove holes from skipped indices).
  newScen.forEach(sc=>{
    ['ratePeriods','ownSetupCosts','ownOngoingCosts','rentOngoingCosts'].forEach(k=>{
      if(Array.isArray(sc[k])){ sc[k] = sc[k].filter(Boolean); if(!sc[k].length) sc[k]=null; }
    });
  });

  /* What every column shares comes from the first column. A file saved when
     each column had its own time horizon, rate, cash and budget opens with
     the first column's (the base case's) for all of them. */
  const newShared = sharedFrom(Object.assign({}, DEFAULT_SHARED,
    ...SHARED_KEYS.filter(k=>newScen[0][k]!==undefined).map(k=>({[k]:newScen[0][k]}))));
  const code = s => /^[A-Za-z]{3}$/.test(String(s||'').trim()) ? String(s).trim().toUpperCase() : null;
  let newFx = null;
  if(fxRows.base && code(fxRows.base[0])){
    newFx = {on:true, base:code(fxRows.base[0]), path: fxPathOf(fxRows.path && fxRows.path[0]), rfr:{}, trend:{}};
    newScen.forEach((sc,j)=>{
      sc.currency = (fxRows.cur && code(fxRows.cur[j])) || newFx.base;
      const tr = fxRows.trend ? parseFloat(String(fxRows.trend[j]).replace(/,/g,'')) : NaN;
      if(sc.currency !== newFx.base && Number.isFinite(tr) && newFx.trend[sc.currency]===undefined)
        newFx.trend[sc.currency] = Math.min(TREND_MAX, Math.max(TREND_MIN, tr));
      const r = fxRows.rate ? parseNum(fxRows.rate[j]) : 0;
      sc.fxRate = sc.currency !== newFx.base && r > 0 ? r : null;
      const rf = Number(sc.riskFreeRate);
      if(Number.isFinite(rf) && newFx.rfr[sc.currency]===undefined) newFx.rfr[sc.currency] = rf;
    });
    const b = fxRows.baseRfr ? parseFloat(String(fxRows.baseRfr[0]).replace(/,/g,'')) : NaN;
    if(Number.isFinite(b)) newFx.rfr[newFx.base] = b;
    else if(newFx.rfr[newFx.base]===undefined) newFx.rfr[newFx.base] = newShared.riskFreeRate;
  }
  newScen.forEach(sc=>{ SHARED_KEYS.forEach(k=>{ delete sc[k]; }); });
  return {scenarios:newScen, modes:newModes, shared:newShared, fx:newFx};
}

function applyUploadedCSV(text){
  let parsed;
  try{ parsed = buildScenariosFromCSV(text); }
  catch(err){ console.error(err); alert(T('csvParseError')); return; }
  if(!parsed || !parsed.scenarios || !parsed.scenarios.length){ alert(T('csvParseError')); return; }
  scenarios = parsed.scenarios;
  modes = parsed.modes;
  shared = parsed.shared;
  if(parsed.fx) fxs = parsed.fx;
  else if(multiOn()){ fxs.on = false; scenarios.forEach(s=>{ s.currency = null; s.fxRate = null; }); }
  // Seed any detailed lists that the CSV implied but did not fully populate.
  if(modes.mortgageMode==='detailed')  seedDetailedLists('mortgageMode');
  if(modes.ownCostsMode==='detailed')  seedDetailedLists('ownCostsMode');
  if(modes.rentCostsMode==='detailed') seedDetailedLists('rentCostsMode');
  syncYearMax();
  rerender();
  syncControls();
}

function handleCSVUpload(file){
  if(!file) return;
  const reader = new FileReader();
  reader.onload = e => applyUploadedCSV(String(e.target.result || ''));
  reader.onerror = () => alert(T('csvParseError'));
  reader.readAsText(file);
}

/* ── PER-SCENARIO CASHFLOW CSV (shared with the main tool via RVOExport) ── */
function scenarioSlug(si){
  const s = String(scenarios[si].name || ('scenario_'+(si+1)))
    .replace(/[^a-z0-9]+/gi,'_').replace(/^_+|_+$/g,'').toLowerCase();
  return s || ('scenario_'+(si+1));
}
function downloadScenarioCashflow(si, which){
  const res = scenarioResults[si];
  if(!res || !res.rows || !res.rows.length || !global_RVOExport()) return;
  const slug = scenarioSlug(si);
  /* A cashflow is the column's own ledger, in the currency its money moves
     in. In multi-currency mode the file says which, and at what rate. */
  const note = multiOn() ? T('cashflowCurrencyNote')(curOf(scenarios[si]), fxs.base, fmtRate(spotOf(scenarios[si]))) + '\n' : '';
  if(which==='own')  RVOExport.downloadCSV(`${slug}_own_cashflow.csv`,  note + RVOExport.ownCashflowCSV(res.rows));
  else               RVOExport.downloadCSV(`${slug}_rent_cashflow.csv`, note + RVOExport.rentCashflowCSV(res.rows));
}
function global_RVOExport(){ return typeof RVOExport !== 'undefined' && RVOExport; }

/* ── SCENARIO COMPARISON CHART POPUP ── */
let chartModal = { el:null, chart:null, si:0, met:'netEquity' };

function scenarioChartData(si, met){
  const res = scenarioResults[si];
  const rows = (res && res.rows) ? res.rows : [];
  const ownKey  = met==='netEquity' ? 'ownNetEquity'  : met==='cash' ? 'ownCash'  : 'ownAccumCost';
  const rentKey = met==='netEquity' ? 'rentNetEquity' : met==='cash' ? 'rentCash' : 'rentAccumCost';
  const at = (r, key) => (baseRowOf(si, r.year) || {})[key] || 0;
  return {
    labels: rows.map(r=>r.year),
    series: [
      {label:T('seriesOwn'),  data:rows.map(r=>at(r, ownKey)),  color:cssVar('--line-a')},
      {label:T('seriesRent'), data:rows.map(r=>at(r, rentKey)), color:cssVar('--gold')},
    ],
  };
}
function chartModalTitle(){
  return `${scenarios[chartModal.si].name||T('scenPlaceholder')}: ${metricLabelOf(chartModal.met)}`;
}
function chartModalLegendItems(){
  // Built from the same series the chart is rendered from, so each entry
  // carries the line it stands for — solid, dashed, and in its own colour.
  return scenarioChartData(chartModal.si, chartModal.met).series.map(s=>({
    label: s.label,
    color: s.color,
    swatch: SharedLegend.spec({color:s.color, width:2.5, dash:s.dash}),
  }));
}
// A metric button's name, in full and in its phone-width form (see .lbl-short).
function metricBtnLabel(key){
  return `<span class="lbl-long">${escHtml(T(key))}</span><span class="lbl-short">${escHtml(T(key + 'Short'))}</span>`;
}
function buildChartModal(){
  if(chartModal.el) return chartModal.el;
  const overlay = document.createElement('div');
  overlay.className = 'chart-modal-overlay';
  overlay.innerHTML = `
    <div class="chart-modal card" role="dialog" aria-modal="true">
      ${SharedIcon.button('close', T('closeTitle'), 'chart-modal-close cm-close', 'data-act="close"')}
      <div class="chart-head">
        <h2 class="chart-modal-title"></h2>
        <div class="chart-controls" data-embed-mode>
          <button class="graph-btn cm-met" data-met="netEquity">${metricBtnLabel('metricNetEquity')}</button>
          <button class="graph-btn cm-met" data-met="cash">${metricBtnLabel('metricLiquidCash')}</button>
          <button class="graph-btn cm-met" data-met="cost">${metricBtnLabel('metricAccumCost')}</button>
        </div>
        <div class="btn-cluster">
          <button class="btn-secondary btn-sm" data-act="svg" title="${escAttr(T('btnSvgTitle'))}">⬇ SVG</button>
          <button class="btn-secondary btn-sm" data-act="png" title="${escAttr(T('btnPngTitle'))}">⬇ PNG</button>
          <button class="btn-secondary btn-sm btn-icon" data-act="copy" title="${escAttr(T('btnCopyTitle'))}">⧉</button>
          <button class="btn-secondary btn-sm btn-icon" data-act="reset" title="${escAttr(T('btnResetZoomTitle'))}">⟳</button>
        </div>
      </div>
      <div class="legend cm-legend"></div>
      <div class="canvas-wrap"><canvas class="cm-canvas"></canvas></div>
      <div class="hover-box">${escHtml(T('chartHoverHint'))}</div>
    </div>`;
  document.body.appendChild(overlay);
  chartModal.el = overlay;
  SharedShare.upgrade(overlay);  // ⬇ SVG, ⬇ PNG and ⧉ into the Share menu

  overlay.addEventListener('click', e=>{ if(e.target===overlay) closeChartModal(); });
  overlay.querySelectorAll('.cm-met').forEach(btn=>{
    btn.addEventListener('click', ()=>{ chartModal.met = btn.dataset.met; renderChartModal(); });
  });
  overlay.querySelectorAll('[data-act]').forEach(btn=>{
    btn.addEventListener('click', ()=>{
      const act = btn.dataset.act;
      const canvas = overlay.querySelector('.cm-canvas');
      const meta = {title:chartModalTitle(), legendItems:chartModalLegendItems()};
      if(act==='close') closeChartModal();
      else if(act==='reset'){ if(chartModal.chart && chartModal.chart.resetZoom) chartModal.chart.resetZoom(); }
      else if(act==='png')  RVOExport.exportChartPNG(canvas, Object.assign({}, meta, {filename:`${scenarioSlug(chartModal.si)}_${chartModal.met}_chart.png`, download:true}));
      else if(act==='svg')  RVOExport.exportChartSVG(canvas, Object.assign({}, meta, {filename:`${scenarioSlug(chartModal.si)}_${chartModal.met}_chart.svg`}));
      else if(act==='copy') RVOExport.copyChartPNG(canvas, meta, btn);
    });
  });
  document.addEventListener('keydown', e=>{ if(e.key==='Escape' && chartModal.el && chartModal.el.classList.contains('open')) closeChartModal(); });
  return overlay;
}
function renderChartModal(){
  const overlay = chartModal.el;
  if(!overlay) return;
  overlay.querySelector('.chart-modal-title').textContent = chartModalTitle();
  overlay.querySelectorAll('.cm-met').forEach(b=>b.classList.toggle('active', b.dataset.met===chartModal.met));
  // Legend: one entry per series, drawn as the chart draws it
  const legendEl = overlay.querySelector('.cm-legend');
  legendEl.innerHTML = '';
  chartModalLegendItems().forEach(it=>{ legendEl.appendChild(SharedLegend.item(it.swatch, it.label)); });
  // (Re)build the chart
  const data = scenarioChartData(chartModal.si, chartModal.met);
  const sym = pfx(baseLabel());
  const canvas = overlay.querySelector('.cm-canvas');
  if(chartModal.chart){ chartModal.chart.destroy(); chartModal.chart = null; }
  chartModal.chart = RVOExport.renderComparisonChart(canvas, {
    labels: data.labels, series: data.series, sym,
    yAxisTitle: `${metricLabelOf(chartModal.met)} (${baseLabel()})`,
  });
}
function openChartModal(si){
  if(!global_RVOExport() || !window.Chart){ return; }
  buildChartModal();
  chartModal.si = si;
  chartModal.met = metric; // open on the metric currently selected in the table
  chartModal.el.classList.add('open');
  document.body.style.overflow = 'hidden';
  renderChartModal();
}
function closeChartModal(){
  if(!chartModal.el) return;
  chartModal.el.classList.remove('open');
  document.body.style.overflow = '';
  if(chartModal.chart){ chartModal.chart.destroy(); chartModal.chart = null; }
}

/* ── GLOBAL MULTI-SCENARIO COMPARISON CHART ──
   One chart overlaying every (included) scenario: Own = solid, Rent = dotted,
   sharing the scenario's colour. Per-scenario include/colour pickers plus
   Own/Rent visibility toggles, all the standard graph exports (SVG/PNG/copy/
   reset) and metric switching. */
/* Scenario lines take the design system's neutral sequence (blue, gold,
   teal, rose, purple): a scenario is not good or bad, so none is red. */
function gcColour(i){ return SharedPalette.at(i); }
let globalChart = { el:null, chart:null, met:'netEquity', include:[], colors:[], showOwn:true, showRent:true };

function gcInitState(){
  globalChart.include = scenarios.map(()=>true);
  globalChart.colors  = scenarios.map((_,i)=> gcColour(i));
  globalChart.showOwn = true;
  globalChart.showRent = true;
  globalChart.met = metric;
}
function gcMetricKeys(met){
  return {
    own:  met==='netEquity' ? 'ownNetEquity'  : met==='cash' ? 'ownCash'  : 'ownAccumCost',
    rent: met==='netEquity' ? 'rentNetEquity' : met==='cash' ? 'rentCash' : 'rentAccumCost',
  };
}
function gcChartData(){
  const {own:ownKey, rent:rentKey} = gcMetricKeys(globalChart.met);
  let maxLen = 0;
  scenarios.forEach((sc,i)=>{
    if(!globalChart.include[i]) return;
    const res = scenarioResults[i];
    if(res && res.rows) maxLen = Math.max(maxLen, res.rows.length);
  });
  const labels = []; for(let y=0; y<maxLen; y++) labels.push(y);
  const series = [];
  scenarios.forEach((sc,i)=>{
    if(!globalChart.include[i]) return;
    const res = scenarioResults[i];
    const rows = (res && res.rows) ? res.rows : [];
    if(!rows.length) return;
    const color = globalChart.colors[i] || gcColour(i);
    if(globalChart.showOwn)
      series.push({label:`${sc.name||T('scenPlaceholder')}: ${T('seriesOwn')}`,  data:rows.map(r=>(baseRowOf(i, r.year)||{})[ownKey]||0),  color, dash:null});
    if(globalChart.showRent)
      series.push({label:`${sc.name||T('scenPlaceholder')}: ${T('seriesRent')}`, data:rows.map(r=>(baseRowOf(i, r.year)||{})[rentKey]||0), color, dash:[5,4]});
  });
  return {labels, series};
}
function gcTitle(){ return `${T('gcTitle')}: ${metricLabelOf(globalChart.met)}`; }
// <input type=color> takes only #rrggbb; tokens resolve to hex already, but
// keep the picker safe if one ever resolves to rgb().
function toHexColour(c){
  const m = /^rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(String(c||''));
  if(!m) return String(c||'#5A91E8').slice(0,7);
  return '#'+[m[1],m[2],m[3]].map(n=>(+n).toString(16).padStart(2,'0')).join('');
}
function gcLegendItems(){
  // Own and rent share a scenario's colour and are told apart by the dash, so
  // the exported key has to carry the dash too.
  return gcChartData().series.map(s=>({
    label: s.label, color: s.color,
    swatch: SharedLegend.spec({color:s.color, width:2.5, dash:s.dash}),
  }));
}

function buildGlobalChartModal(){
  if(globalChart.el) return globalChart.el;
  const overlay = document.createElement('div');
  overlay.className = 'chart-modal-overlay gc-overlay';
  overlay.innerHTML = `
    <div class="chart-modal card" role="dialog" aria-modal="true">
      ${SharedIcon.button('close', T('closeTitle'), 'chart-modal-close gc-close', 'data-act="close"')}
      <div class="chart-head">
        <h2 class="chart-modal-title gc-title"></h2>
        <div class="chart-controls">
          <button class="graph-btn gc-met" data-met="netEquity" data-embed-mode="${escAttr(T('gcMetricGroup'))}">${metricBtnLabel('metricNetEquity')}</button>
          <button class="graph-btn gc-met" data-met="cash" data-embed-mode="${escAttr(T('gcMetricGroup'))}">${metricBtnLabel('metricLiquidCash')}</button>
          <button class="graph-btn gc-met" data-met="cost" data-embed-mode="${escAttr(T('gcMetricGroup'))}">${metricBtnLabel('metricAccumCost')}</button>
          <button class="graph-btn gc-toggle gc-own" data-series="own" data-embed-mode><span class="ricon ricon-own" aria-hidden="true"></span>${T('gcShowOwn')}</button>
          <button class="graph-btn gc-toggle gc-rent" data-series="rent" data-embed-mode><span class="ricon ricon-rent" aria-hidden="true"></span>${T('gcShowRent')}</button>
        </div>
        <div class="btn-cluster">
          <button class="btn-secondary btn-sm" data-act="svg" title="${escAttr(T('btnSvgTitle'))}">⬇ SVG</button>
          <button class="btn-secondary btn-sm" data-act="png" title="${escAttr(T('btnPngTitle'))}">⬇ PNG</button>
          <button class="btn-secondary btn-sm btn-icon" data-act="copy" title="${escAttr(T('btnCopyTitle'))}">⧉</button>
          <button class="btn-secondary btn-sm btn-icon" data-act="reset" title="${escAttr(T('btnResetZoomTitle'))}">⟳</button>
        </div>
      </div>
      <div class="gc-scenarios-wrap">
        <span class="gc-scenarios-label">${escHtml(T('gcScenariosLabel'))}</span>
        <div class="gc-scenarios"></div>
      </div>
      <div class="gc-line-hint"></div>
      <div class="canvas-wrap"><canvas class="gc-canvas"></canvas></div>
      <div class="hover-box">${escHtml(T('chartHoverHint'))}</div>
    </div>`;
  document.body.appendChild(overlay);
  globalChart.el = overlay;
  SharedShare.upgrade(overlay);

  overlay.addEventListener('click', e=>{ if(e.target===overlay) closeGlobalChartModal(); });
  overlay.querySelectorAll('.gc-met').forEach(btn=>{
    btn.addEventListener('click', ()=>{ globalChart.met = btn.dataset.met; renderGlobalChartModal(); });
  });
  overlay.querySelectorAll('.gc-toggle').forEach(btn=>{
    btn.addEventListener('click', ()=>{
      if(btn.dataset.series==='own')  globalChart.showOwn  = !globalChart.showOwn;
      else                            globalChart.showRent = !globalChart.showRent;
      renderGlobalChartModal();
    });
  });
  overlay.querySelectorAll('[data-act]').forEach(btn=>{
    btn.addEventListener('click', ()=>{
      const act = btn.dataset.act;
      const canvas = overlay.querySelector('.gc-canvas');
      const meta = {title:gcTitle(), legendItems:gcLegendItems()};
      if(act==='close') closeGlobalChartModal();
      else if(act==='reset'){ if(globalChart.chart && globalChart.chart.resetZoom) globalChart.chart.resetZoom(); }
      else if(act==='png')  RVOExport.exportChartPNG(canvas, Object.assign({}, meta, {filename:`all_scenarios_${globalChart.met}_chart.png`, download:true}));
      else if(act==='svg')  RVOExport.exportChartSVG(canvas, Object.assign({}, meta, {filename:`all_scenarios_${globalChart.met}_chart.svg`}));
      else if(act==='copy') RVOExport.copyChartPNG(canvas, meta, btn);
    });
  });
  document.addEventListener('keydown', e=>{ if(e.key==='Escape' && globalChart.el && globalChart.el.classList.contains('open')) closeGlobalChartModal(); });
  return overlay;
}
function gcRenderScenarioPickers(){
  const wrap = globalChart.el.querySelector('.gc-scenarios');
  wrap.innerHTML = scenarios.map((sc,i)=>`
    <label class="gc-scen-item">
      <input type="checkbox" class="gc-include" data-i="${i}"${globalChart.include[i]?' checked':''}/>
      <input type="color" class="gc-color" data-i="${i}" value="${escAttr(toHexColour(globalChart.colors[i]||gcColour(i)))}"/>
      <span class="gc-scen-name">${escHtml(sc.name||(T('scenPlaceholder')+' '+(i+1)))}</span>
    </label>`).join('');
  wrap.querySelectorAll('.gc-include').forEach(el=>{
    el.addEventListener('change', e=>{ globalChart.include[+e.target.dataset.i] = e.target.checked; renderGlobalChartModal(); });
  });
  wrap.querySelectorAll('.gc-color').forEach(el=>{
    el.addEventListener('input', e=>{ globalChart.colors[+e.target.dataset.i] = e.target.value; renderGlobalChartModal(); });
  });
}
function renderGlobalChartModal(){
  const overlay = globalChart.el;
  if(!overlay) return;
  overlay.querySelector('.gc-title').textContent = gcTitle();
  overlay.querySelectorAll('.gc-met').forEach(b=>b.classList.toggle('active', b.dataset.met===globalChart.met));
  overlay.querySelector('.gc-own').classList.toggle('active', globalChart.showOwn);
  overlay.querySelector('.gc-rent').classList.toggle('active', globalChart.showRent);
  // The hint said "dotted" while the chart drew a dash. It now draws the very
  // same marks, in the current theme's ink, and only for the lines on show.
  const hint = overlay.querySelector('.gc-line-hint');
  hint.innerHTML = '';
  const ink = cssVar('--text');
  if(globalChart.showOwn)  hint.appendChild(SharedLegend.item({color:ink, width:2.5}, T('seriesOwn'), 'legend-item gc-line-key'));
  if(globalChart.showRent) hint.appendChild(SharedLegend.item({color:ink, width:2.5, dash:[5,4]}, T('seriesRent'), 'legend-item gc-line-key'));
  const data = gcChartData();
  // Every scenario on one axis, in the base currency.
  const sym = pfx(baseLabel());
  const canvas = overlay.querySelector('.gc-canvas');
  if(globalChart.chart){ globalChart.chart.destroy(); globalChart.chart = null; }
  globalChart.chart = RVOExport.renderComparisonChart(canvas, {
    labels: data.labels, series: data.series, sym,
    yAxisTitle: `${metricLabelOf(globalChart.met)} (${baseLabel()})`,
  });
}
function openGlobalChartModal(){
  if(!global_RVOExport() || !window.Chart){ return; }
  buildGlobalChartModal();
  gcInitState();
  gcRenderScenarioPickers();
  globalChart.el.classList.add('open');
  document.body.style.overflow = 'hidden';
  renderGlobalChartModal();
}
function closeGlobalChartModal(){
  if(!globalChart.el) return;
  globalChart.el.classList.remove('open');
  document.body.style.overflow = '';
  if(globalChart.chart){ globalChart.chart.destroy(); globalChart.chart = null; }
}

/* An embedded chart (SharedShare in shared.js) is one of these popups, so the
   embed reopens it on the scenario, metric and lines it was shared with. */
const isMetric = m => METRICS.some(([k])=>k===m);
SharedShare.view('.cm-canvas', {
  save: ()=>({ si: chartModal.si, met: chartModal.met }),
  load: v=>{
    openChartModal(Math.min(Math.max(0, Math.round(+v.si) || 0), scenarios.length - 1));
    if(isMetric(v.met)){ chartModal.met = v.met; renderChartModal(); }
  }
});
SharedShare.view('.gc-canvas', {
  save: ()=>({ met: globalChart.met, include: globalChart.include.slice(), colors: globalChart.colors.slice(),
               own: globalChart.showOwn, rent: globalChart.showRent }),
  load: v=>{
    openGlobalChartModal();
    if(isMetric(v.met)) globalChart.met = v.met;
    scenarios.forEach((_, i)=>{
      if(Array.isArray(v.include) && typeof v.include[i] === 'boolean') globalChart.include[i] = v.include[i];
      if(Array.isArray(v.colors) && /^#[0-9a-f]{6}$/i.test(v.colors[i] || '')) globalChart.colors[i] = v.colors[i];
    });
    if(typeof v.own === 'boolean') globalChart.showOwn = v.own;
    if(typeof v.rent === 'boolean') globalChart.showRent = v.rent;
    gcRenderScenarioPickers();
    renderGlobalChartModal();
  }
});

/* ── WIRE EVENTS ── */
function wireEvents(){
  const mg = document.getElementById('metricGroup');
  if(mg) mg.addEventListener('click', e=>{
    const btn = e.target.closest('.seg-btn');
    if(!btn || !btn.dataset.metric) return;
    metric = btn.dataset.metric;
    mg.querySelectorAll('.seg-btn').forEach(b=>b.classList.toggle('active', b===btn));
    rerenderOutputOnly();
    if(persist) persist.schedule();
  });
  // The year moves only the results and the notes under each name, so the
  // box keeps its focus while the reader types.
  const yi = document.getElementById('yearInput');
  if(yi) yi.addEventListener('input', e=>{
    viewYear = Math.max(1, Math.min(plan ? plan.H : 100, parseIntSafe(e.target.value, 30)));
    rerenderOutputOnly();
    if(persist) persist.schedule();
  });

  document.querySelectorAll('.scen-name-input').forEach(el=>{
    el.addEventListener('input', e=>{ scenarios[+e.target.dataset.si].name = e.target.value; });
  });

  // A column's own fields (shared and exchange-rate fields have their own below).
  document.querySelectorAll('.param-input[data-si][data-key]').forEach(el=>{
    el.addEventListener('focus', e=>{
      const p = PARAM_MAP[e.target.dataset.key];
      const val = scenarios[+e.target.dataset.si][e.target.dataset.key];
      e.target.value = p && isAutoZero(p, val) ? '' : loc(String(val ?? '').replace(/,/g,''));
    });
    el.addEventListener('input', e=>{
      // maxDecimals:2 matches the main tool's money inputs — a currency row can
      // also hold a percentage (e.g. ongoing cost as "% of property value"),
      // and 0 decimals would turn a typed 1.5 into 15.
      if(e.target.dataset.ptype==='currency') SharedFmt.liveFormat(e.target,{maxDecimals:2});
    });
    el.addEventListener('blur', e=>{
      const si = +e.target.dataset.si, key = e.target.dataset.key, ptype = e.target.dataset.ptype;
      const p = PARAM_MAP[key];
      if(!p) return;
      const sc = scenarios[si];
      const before = activeSignature(sc);
      const raw = typedNum(e.target.value).trim();
      // A cleared automatic field goes back to automatic; any other cleared
      // field keeps what it held.
      let val = (p.auto && raw==='') ? 0
        : ptype==='integer' ? parseIntSafe(raw, sc[key]) : parseFloatSafe(raw, sc[key]);
      const typed = val;
      if(p.min!=null) val = Math.max(p.min, val);
      if(p.max!=null) val = Math.min(p.max, val);
      // A value past either end is pulled back to it, and says so (SharedBounds' note)
      if(val !== typed && window.SharedBounds){
        const {pre, suf} = paramAffix(p, sc);
        SharedBounds.hint(e.target, T(typed > val ? 'hintMax' : 'hintMin')+' '
          + (pre ? pre+(pre.length>1?' ':'') : '') + fmtInputVal(val, ptype) + (suf ? ' '+suf : ''));
      }
      // Percentages hold two decimals, as the main page's sliders do, so any
      // scenario typed here can be set there exactly
      if(ptype==='percent') val = Math.round(val*100)/100;
      sc[key] = val;
      e.target.value = inputText(p, val);
      recomputeScenario(si);
      // Rebuild when the rate periods' year ranges follow the term, or when
      // this field switches another one on or off (a budget set or cleared
      // brings its annual increase into use or out of it).
      if((key==='mortgageTerm' && modes.mortgageMode==='detailed') || activeSignature(sc)!==before){
        rerender();
        refocus(e.relatedTarget);
        return;
      }
      rerenderOutputOnly();
    });
    el.addEventListener('keydown', e=>{ if(e.key==='Enter') e.target.blur(); });
  });

  /* Shared fields: one figure for every column (a risk-free rate in
     multi-currency mode is one per currency, data-cur), with the same rules
     as a column's: limits pulled back and said, two decimals on a "%", a
     cleared Auto field back to Auto. */
  document.querySelectorAll('.shared-input').forEach(el=>{
    el.addEventListener('focus', e=>{
      const p = PARAM_MAP[e.target.dataset.key];
      const cur = e.target.dataset.cur;
      const val = cur ? fxs.rfr[cur] : shared[p.key];
      e.target.value = isAutoZero(p, val) ? '' : loc(String(val ?? '').replace(/,/g,''));
    });
    el.addEventListener('input', e=>{ if(e.target.dataset.ptype==='currency') SharedFmt.liveFormat(e.target,{maxDecimals:2}); });
    el.addEventListener('blur', e=>{
      const p = PARAM_MAP[e.target.dataset.key];
      if(!p) return;
      const cur = e.target.dataset.cur, ptype = p.type;
      const before = activeSignature(null);
      const old = cur ? fxs.rfr[cur] : shared[p.key];
      const raw = typedNum(e.target.value).trim();
      let val = (p.auto && raw==='') ? 0 : ptype==='integer' ? parseIntSafe(raw, old) : parseFloatSafe(raw, old);
      const typed = val;
      if(p.min!=null) val = Math.max(p.min, val);
      if(p.max!=null) val = Math.min(p.max, val);
      if(val !== typed && window.SharedBounds){
        const {pre, suf} = paramAffix(p, null);
        SharedBounds.hint(e.target, T(typed > val ? 'hintMax' : 'hintMin')+' '
          + (pre ? pre+(pre.length>1?' ':'') : '') + fmtInputVal(val, ptype) + (suf ? ' '+suf : ''));
      }
      if(ptype==='percent') val = Math.round(val*100)/100;
      if(cur) fxs.rfr[cur] = val; else shared[p.key] = val;
      e.target.value = inputText(p, val);
      if(p.key==='horizon') syncYearMax();
      recompute();
      if(persist) persist.schedule();
      // The budget set or cleared brings its increase into use or out of it,
      // and a new horizon can cap the year shown: both redraw the table.
      if(activeSignature(null)!==before || p.key==='horizon'){
        rerender();
        refocus(e.relatedTarget);
        return;
      }
      rerenderOutputOnly();
    });
    el.addEventListener('keydown', e=>{ if(e.key==='Enter') e.target.blur(); });
  });

  // Multi-currency: a column's currency, its rate to the base, and the path.
  document.querySelectorAll('.cur-select').forEach(el=>{
    el.addEventListener('change', e=>{
      const sc = scenarios[+e.target.dataset.si];
      // The figures are now read in this currency (relabelled, not converted),
      // at the live rate until one is typed.
      sc.currency = e.target.value;
      sc.fxRate = null;
      rerender();
      refocus(e.target);
    });
  });
  document.querySelectorAll('.fx-input').forEach(el=>{
    el.addEventListener('focus', e=>{ e.target.value = ungroup(e.target.value); });
    el.addEventListener('blur', e=>{
      const sc = scenarios[+e.target.dataset.si];
      const raw = typedNum(e.target.value).trim();
      const live = FX ? FX.cross(fxs.base, curOf(sc)) : 0;
      if(raw===''){ sc.fxRate = null; }
      else {
        let v = parseNum(raw);
        const typed = v;
        v = Math.min(1e9, Math.max(1e-6, v));
        if(v !== typed && window.SharedBounds) SharedBounds.hint(e.target, T(typed > v ? 'hintMax' : 'hintMin')+' '+fmtRate(v));
        // Typing the live rate back is the live rate, not a rate of your own.
        sc.fxRate = (live > 0 && fmtRate(v) === fmtRate(live)) ? null : v;
      }
      rerender();
      refocus(e.relatedTarget);
    });
    el.addEventListener('keydown', e=>{ if(e.key==='Enter') e.target.blur(); });
  });
  document.querySelectorAll('.fxpath-select').forEach(el=>{
    el.addEventListener('change', e=>{ fxs.path = fxPathOf(e.target.value); rerender(); refocus(e.target); });
  });
  /* The expected change: the note under it follows each keystroke, so the
     reader sees what the sign means before leaving the field. */
  document.querySelectorAll('.fx-trend-input').forEach(el=>{
    const cur = el.dataset.cur;
    const box = () => el.closest('.trend-item');
    const shown = () => Number(trendOf(cur).toFixed(2));
    el.addEventListener('focus', e=>{ e.target.value = loc(shown()); });
    el.addEventListener('input', e=>{
      const v = parseFloat(typedNum(e.target.value));
      const b = box();
      if(!b || !Number.isFinite(v)) return;
      const a = Math.min(TREND_MAX, Math.max(TREND_MIN, v));
      b.querySelector('[data-trend-note]').textContent = trendNote(cur, a);
      b.querySelector('[data-trend-path]').textContent = trendPathNote(cur, a);
    });
    el.addEventListener('blur', e=>{
      const raw = typedNum(e.target.value).trim();
      let v = raw==='' ? 0 : parseFloatSafe(raw, trendOf(cur));
      const typed = v;
      v = Math.min(TREND_MAX, Math.max(TREND_MIN, v));
      if(v !== typed && window.SharedBounds) SharedBounds.hint(e.target, T(typed > v ? 'hintMax' : 'hintMin')+' '+v+' '+T('uPctPa'));
      v = Math.round(v*100)/100;
      // Left as shown keeps a re-quoted figure's full precision.
      if(v !== shown()) fxs.trend = Object.assign({}, fxs.trend, {[cur]: v});
      rerender();
      refocus(e.relatedTarget);
    });
    el.addEventListener('keydown', e=>{ if(e.key==='Enter') e.target.blur(); });
  });

  /* A frequency carries the money amount in the row under it, so moving one
     rescales the other: a scenario that read 2,800 a month reads 646.15 a week,
     and stays the same scenario. The old period is still in the scenario when
     the handler runs, which is what the conversion measures from. A cost on a
     "% of value" basis is a percentage rather than money per period, so it is
     left as typed.
     A cost type does the same between money and "%" (see convertCostBasis):
     $32,000 of setup on an $800,000 home becomes 4% of the price. */
  const FREQ_AMOUNT = {
    rentFreq:            {amount: 'rentAmount'},
    ownOngoingCostFreq:  {amount: 'ownOngoingCost',  type: 'ownOngoingCostType'},
    rentOngoingCostFreq: {amount: 'rentOngoingCost', type: 'rentOngoingCostType'}
  };
  document.querySelectorAll('.param-select').forEach(el=>{
    el.addEventListener('change', e=>{
      const si = +e.target.dataset.si, key = e.target.dataset.key, to = e.target.value;
      const sc = scenarios[si];
      const pair = FREQ_AMOUNT[key], cost = BASIS_BY_TYPE[key];
      if(pair && !(pair.type && sc[pair.type] === 'pct')){
        const conv = SharedFreq.convert(sc[pair.amount], sc[key], to, 2);
        if(conv !== null) sc[pair.amount] = conv;
      }
      if(cost){
        const asBasis = t => t==='pct' ? 'pct' : (cost.freq ? (sc[cost.freq] || 'yearly') : 'fixed');
        const conv = convertCostBasis(sc[cost.amount], asBasis(sc[key]), asBasis(to), pctBase(sc, cost.of));
        if(conv !== null) sc[cost.amount] = conv;
      }
      sc[key] = to;
      recomputeScenario(si);
      // A select here moves another cell (the amount, its unit, or which
      // fields are in use), so the table is rebuilt.
      rerender();
      refocus(e.target);
    });
  });

  document.querySelectorAll('.param-bool').forEach(el=>{
    el.addEventListener('change', e=>{
      const si = +e.target.dataset.si;
      scenarios[si][e.target.dataset.key] = e.target.checked;
      recomputeScenario(si);
      rerenderOutputOnly();
    });
  });

  // Section mode toggles (apply to all scenarios)
  document.querySelectorAll('.mode-seg .seg-btn').forEach(btn=>{
    btn.addEventListener('click', ()=>{
      const modeKey = btn.closest('.mode-seg').dataset.modeKey;
      const val = btn.dataset.val;
      if(modes[modeKey] === val) return;
      modes[modeKey] = val;
      if(val === 'detailed') seedDetailedLists(modeKey);
      rerender();
    });
  });

  // Detailed mortgage: rate period controls
  const periodOf = el => scenarios[+el.dataset.si].ratePeriods[+el.dataset.idx];
  document.querySelectorAll('.rp-type').forEach(el=>{
    el.addEventListener('change', e=>{
      const p = periodOf(e.target);
      p.type = e.target.value;
      if(p.type==='floating' && (Number(p.rateMax)||0) <= (Number(p.rateMin)||0)){
        p.rateMin = Number(p.rate)||0; p.rateMax = (Number(p.rate)||0)+2;
      }
      recomputeScenario(+e.target.dataset.si);
      rerender();
    });
  });
  document.querySelectorAll('.rp-to').forEach(el=>{
    const commit = e=>{
      const si = +e.target.dataset.si;
      const p = periodOf(e.target);
      p.toYear = Math.max(1, parseIntSafe(e.target.value, p.toYear));
      recomputeScenario(si);
      rerender();
    };
    el.addEventListener('blur', commit);
    el.addEventListener('keydown', e=>{ if(e.key==='Enter') e.target.blur(); });
  });
  [['rp-rate','rate'],['rp-min','rateMin'],['rp-max','rateMax']].forEach(([cls,field])=>{
    document.querySelectorAll('.'+cls).forEach(el=>{
      el.addEventListener('blur', e=>{
        const si = +e.target.dataset.si;
        const p = periodOf(e.target);
        p[field] = Math.max(0, parseFloatSafe(typedNum(e.target.value), p[field]||0));
        e.target.value = loc(p[field]);
        recomputeScenario(si);
        rerenderOutputOnly();
      });
      el.addEventListener('keydown', e=>{ if(e.key==='Enter') e.target.blur(); });
    });
  });
  document.querySelectorAll('.rp-del').forEach(el=>{
    el.addEventListener('click', ()=>{
      const si = +el.dataset.si, idx = +el.dataset.idx;
      const list = scenarios[si].ratePeriods;
      if(!list || list.length<=1) return;
      list.splice(idx,1);
      recomputeScenario(si);
      rerender();
    });
  });
  document.querySelectorAll('.add-period-btn').forEach(el=>{
    el.addEventListener('click', ()=>{
      const si = +el.dataset.si;
      addRatePeriodTo(scenarios[si]);
      recomputeScenario(si);
      rerender();
    });
  });

  // Detailed costs: per-item controls
  const costItemOf = el => scenarios[+el.dataset.si][el.dataset.list][+el.dataset.idx];
  document.querySelectorAll('.ci-amt').forEach(el=>{
    el.addEventListener('focus', e=>{ e.target.value = ungroup(e.target.value); });
    el.addEventListener('input', e=>{
      SharedFmt.liveFormat(e.target,{maxDecimals:2});
    });
    el.addEventListener('blur', e=>{
      const si = +e.target.dataset.si;
      const it = costItemOf(e.target);
      it.amount = Math.max(0, parseNum(typedNum(e.target.value)));
      e.target.value = it.basis==='pct' ? loc(it.amount) : addCommas(it.amount);
      recomputeScenario(si);
      rerenderOutputOnly();
    });
    el.addEventListener('keydown', e=>{ if(e.key==='Enter') e.target.blur(); });
  });
  document.querySelectorAll('.ci-basis').forEach(el=>{
    el.addEventListener('change', e=>{
      const si = +e.target.dataset.si;
      const it = costItemOf(e.target);
      // Same rescaling, one cost row at a time: between periods, and between
      // money and "%" of what that list's "%" is a share of.
      const conv = convertCostBasis(it.amount, it.basis, e.target.value,
        pctBase(scenarios[si], e.target.dataset.list==='rentOngoingCosts' ? 'rent' : 'price'));
      if(conv !== null) it.amount = conv;
      it.basis = e.target.value;
      recomputeScenario(si);
      rerender(); // inflation input visibility depends on basis
    });
  });
  document.querySelectorAll('.ci-infl').forEach(el=>{
    el.addEventListener('blur', e=>{
      const si = +e.target.dataset.si;
      const it = costItemOf(e.target);
      it.inflation = Math.max(0, parseFloatSafe(typedNum(e.target.value), it.inflation||0));
      e.target.value = loc(it.inflation);
      recomputeScenario(si);
      rerenderOutputOnly();
    });
    el.addEventListener('keydown', e=>{ if(e.key==='Enter') e.target.blur(); });
  });
  document.querySelectorAll('.ci-del').forEach(el=>{
    el.addEventListener('click', ()=>{
      const si = +el.dataset.si, idx = +el.dataset.idx;
      const list = scenarios[si][el.dataset.list];
      if(!list || list.length<=1) return;
      list.splice(idx,1);
      recomputeScenario(si);
      rerender();
    });
  });
  document.querySelectorAll('.add-cost-btn').forEach(el=>{
    el.addEventListener('click', ()=>{
      const si = +el.dataset.si, listKey = el.dataset.list;
      const sc = scenarios[si];
      if(listKey==='ownSetupCosts'){ seedOwnCostItems(sc); sc.ownSetupCosts.push({amount:0, basis:'fixed'}); }
      else if(listKey==='ownOngoingCosts'){ seedOwnCostItems(sc); sc.ownOngoingCosts.push({amount:0, basis:'yearly', inflation:0}); }
      else { seedRentCostItems(sc); sc.rentOngoingCosts.push({amount:0, basis:'yearly', inflation:0}); }
      recomputeScenario(si);
      rerender();
    });
  });

  const addBtn = document.getElementById('addScenBtn');
  if(addBtn) addBtn.addEventListener('click', addScenario);

  // Column drag: reorders the scenarios. Each one carries all its own inputs
  // and results, so a move is visual only and changes no figure.
  SharedColDrag.attach(document.querySelector('#tableWrap table.dt'), {
    scope: document.getElementById('tableWrap'),
    onMove: (from, to)=>{ moveScenario(from, to); rerender(); }
  });

  document.querySelectorAll('.rmv-scen').forEach(btn=>{
    btn.addEventListener('click', ()=> removeScenario(+btn.dataset.si));
  });

  document.querySelectorAll('.scen-preset').forEach(btn=>{
    btn.addEventListener('click', ()=>presetOpen(btn));
  });

  document.querySelectorAll('.btn-dupe').forEach(btn=>{
    btn.addEventListener('click', ()=>{
      const si = +btn.dataset.si;
      const clone = cloneScenario(scenarios[si]);
      clone.name = scenarios[si].name+' (copy)';
      scenarios.splice(si+1, 0, clone);
      rerender();
    });
  });

  // Per-scenario actions: download Own/Rent cashflow + show comparison chart
  document.querySelectorAll('.btn-scen-action.dl-own').forEach(btn=>{
    btn.addEventListener('click', ()=> downloadScenarioCashflow(+btn.dataset.si, 'own'));
  });
  document.querySelectorAll('.btn-scen-action.dl-rent').forEach(btn=>{
    btn.addEventListener('click', ()=> downloadScenarioCashflow(+btn.dataset.si, 'rent'));
  });
  document.querySelectorAll('.btn-scen-action.show-chart').forEach(btn=>{
    btn.addEventListener('click', ()=> openChartModal(+btn.dataset.si));
  });
}

// Which fields a scenario uses, as a string, to tell when an edit changed it.
// (null: the shared fields only.)
const activeSignature = sc => PARAMS.filter(p => sc || p.shared).map(p => paramActive(p, sc) ? 1 : 0).join('');

/* A rebuild replaces every cell, so the control a reader was on, or moving
   to with Tab, is found again by what it edits and given the focus back. */
function refocus(el){
  // (The rebuild has already detached `el`, so it is matched by what it edits.)
  if(!el || !el.dataset || !el.classList.length) return;
  const attrs = ['si','key','list','idx','cur'].filter(k=>el.dataset[k]!==undefined).map(k=>`[data-${k}="${el.dataset[k]}"]`).join('');
  if(!attrs) return;
  const twin = document.querySelector('#tableWrap .'+[...el.classList].join('.')+attrs);
  if(twin && twin!==document.activeElement) twin.focus();
}

/* ── INIT ── */
document.addEventListener('DOMContentLoaded', ()=>{
  applyLang();
  syncYearMax();
  rerender();

  const themeBtn = document.getElementById('themeToggle');
  // Apply persisted theme on load (body defaults to light; remove class if stored dark)
  if(localStorage.getItem('pf-theme')==='dark'){document.body.classList.remove('light');themeBtn.textContent='☀️ Light';}
  themeBtn.addEventListener('click', ()=>{
    document.body.classList.toggle('light');
    themeBtn.textContent = document.body.classList.contains('light') ? '🌙 Dark' : '☀️ Light';
    localStorage.setItem('pf-theme', document.body.classList.contains('light') ? 'light' : 'dark');
  });

  /* Single-currency mode: the symbol labels every column, and stands for the
     code multi-currency mode would start from ($ is AUD unless a Quick Start
     city already said which dollar). Every column is now in it. */
  document.getElementById('currencySelect').addEventListener('change', e=>{
    const sym = e.target.value;
    if(SharedCurrency.toSymbol(fxs.base, null) !== sym) fxs.base = SharedCurrency.toCode(sym, fxs.base);
    scenarios.forEach(sc=>{ sc.currencySymbol = sym; sc.currency = null; sc.fxRate = null; });
    rerender();
    syncControls();
  });

  // Multi-currency: the tick box and the base currency.
  const fxToggle = document.getElementById('fxModeToggle');
  if(fxToggle) fxToggle.addEventListener('change', e=>{ setMulti(e.target.checked); rerender(); syncControls(); });
  /* Every currency with a rate is too many to scroll through, so the base
     is a searchable field (dropdown.js); the select under it stays the value. */
  const baseSel = document.getElementById('baseCurrencySelect');
  if(baseSel){
    if(window.SharedDropdown && SharedDropdown.searchable)
      SharedDropdown.searchable(baseSel, {placeholder: lang==='id' ? 'Cari mata uang…' : 'Search currency…', minWidth: 260});
    baseSel.addEventListener('change', e=>{ setBase(e.target.value); rerender(); syncControls(); });
  }

  /* A live rate arriving (or refreshed) moves every column on a live rate,
     unless the reader is typing in the table: a redraw would drop their
     cursor, and the field redraws on blur anyway. */
  if(FX) FX.onChange(()=>{
    syncControls();
    if(!multiOn()) return;
    const a = document.activeElement;
    if(a && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName) && a.closest('#tableWrap')) return;
    rerender();
  });

  document.getElementById('downloadCSVBtn').addEventListener('click', downloadCSV);

  const uploadBtn = document.getElementById('uploadCSVBtn');
  const fileInput = document.getElementById('csvFileInput');
  if(uploadBtn && fileInput){
    uploadBtn.addEventListener('click', ()=> fileInput.click());
    fileInput.addEventListener('change', e=>{
      const f = e.target.files && e.target.files[0];
      handleCSVUpload(f);
      e.target.value = ''; // allow re-uploading the same file
    });
  }

  const compareBtn = document.getElementById('compareAllBtn');
  if(compareBtn) compareBtn.addEventListener('click', openGlobalChartModal);

  if(window.ToolReport && !(window.SharedShare && SharedShare.embedded)) report = ToolReport.attach({
    tool: 'rentvsownhouse/sensitivity', button: document.getElementById('reportBtn'), lang: lang,
    label: T('btnReport'),
    files: ['report-eq.js', '../report-shared.js', 'report-facts.js', lang === 'id' ? 'report-id.js' : 'report.js'],
    state: () => scenarioResults.some(r => r && !r.blocked) ? 'ready' : 'none',
    data: reportData
  });

  /* ── Mini cache ──────────────────────────────────────────────────────────
     The whole comparison is the scenarios, the figures they share, the
     currency settings and the section modes, so persist them and rebuild the
     table on revisit: a returning user keeps every scenario they configured.
     A cache or file from before the shared figures takes them from its first
     column, as an old CSV does. */
  if(window.Persist){
    persist = Persist.init('rentvsownhouse-sensitivity', {
      onRestore: function(){ syncYearMax(); rerender(); syncControls(); },
      extra: {
        save: function(){ return { scenarios: scenarios, shared: shared, fx: fxs, modes: modes, view: { metric: metric, year: viewYear } }; },
        restore: function(e){
          if(!e) return;
          if(Array.isArray(e.scenarios) && e.scenarios.length) scenarios = e.scenarios;
          // A file or an embed link can say anything: the symbol is one the
          // site lists and the code is three capitals, or they fall back.
          scenarios.forEach(sc=>{
            sc.currencySymbol = SharedCurrency.toSymbol(sc.currencySymbol);
            if(sc.currency != null && !/^[A-Z]{3}$/.test(sc.currency)) sc.currency = null;
          });
          shared = sharedFrom(e.shared || scenarios[0]);
          scenarios.forEach(sc=>{ SHARED_KEYS.forEach(k=>{ delete sc[k]; }); });
          const f = e.fx && typeof e.fx === 'object' ? e.fx : {};
          fxs = {on: !!f.on, base: /^[A-Z]{3}$/.test(f.base) ? f.base : SharedCurrency.toCode(pageSym(), DEFAULT_FX.base),
                 path: fxPathOf(f.path), rfr: (f.rfr && typeof f.rfr === 'object') ? Object.assign({}, f.rfr) : {}, trend: cleanTrend(f.trend)};
          const v = e.view && typeof e.view === 'object' ? e.view : {};
          if(METRICS.some(([m])=>m===v.metric)) metric = v.metric;
          if(Number(v.year) >= 1) viewYear = Math.round(Number(v.year));
          if(e.modes && typeof e.modes === 'object') ['mortgageMode','ownCostsMode','rentCostsMode'].forEach(k=>{
            if(e.modes[k]==='simple' || e.modes[k]==='detailed') modes[k] = e.modes[k];
          });
        }
      }
    });
    // No Quick Start row on this page, so save/open sit in the header.
    SharedScenario.mount('.header-right', { tool: 'rentvsownhouse-sensitivity', persist: persist });
  }
  syncControls();
});

/* The controls bar follows the state: the symbol picker in one currency,
   the base-currency picker (ISO codes) in several. */
function syncControls(){
  const on = multiOn();
  const toggle = document.getElementById('fxModeToggle');
  if(toggle) toggle.checked = on;
  const lbl = document.getElementById('currencyLabel');
  if(lbl) lbl.textContent = T(on ? 'labelBase' : 'labelCurrency');
  const symSel = document.getElementById('currencySelect');
  if(symSel) symSel.hidden = on;
  const baseSel = document.getElementById('baseCurrencySelect');
  if(baseSel){
    baseSel.hidden = !on;
    if(on){ baseSel.innerHTML = currencyOptions(fxs.base); baseSel.value = fxs.base; }
  }
}

/* ── AI assistant links (SharedAgent in shared.js) ─────────────────────────
   #load&qs=<city>[/<home>]&<figure>=<value>&vary=<figure>:<a>:<b>,... opens the
   table a chatbot set up. The page has one form field of its own (the currency
   symbol); the table is JS state, so the keys below are the adapter's. Each
   writes into the same saved shape a file loads (the extra of Persist.init
   above), so the cache, a file and a link take one path:
     qs=<city>[/<home>]   the Quick Start, as the table's one column (the main
                          page's Quick Start sets its whole form the same way)
     <figure>=<value>     a column figure (PARAMS) sets the base column (the
                          first); a shared one (SHARED_KEYS) the figure every
                          column shares
     vary=<figure>:<a>:<b>,...   after the base column, one column per value:
                          the base with that one figure changed
     baseName, metric, year
     json                 the saved shape, partly: { scenarios: [{qs?, name?,
                          figures, lists, currency, fxRate}], shared, modes, fx, view }
   Values are checked as typed ones are (the range, the options) and a figure
   outside it is pulled in and said. Nothing here computes a figure. */
const AGENT_MAX_COLUMNS = 12, AGENT_MAX_VALUES = 6, AGENT_MAX_ITEMS = 50;
const AGENT_TEXT = {
  en: { notFigure: 'not a figure of the table', shared: 'it is one figure for every column, so it cannot vary',
        columns: n => 'only the first ' + n + ' columns were used', values: n => 'only the first ' + n + ' values were used',
        items: n => 'only the first ' + n + ' were used', noQs: 'is not a Quick Start', expected: 'expected ',
        json: 'Table settings (json)', vary: 'Columns that vary one figure', baseName: 'Name of the first column',
        on: 'on', off: 'off', cols: n => n + (n === 1 ? ' column' : ' columns') },
  id: { notFigure: 'bukan angka di tabel', shared: 'satu angka untuk semua kolom, jadi tidak bisa divariasikan',
        columns: n => 'hanya ' + n + ' kolom pertama yang dipakai', values: n => 'hanya ' + n + ' nilai pertama yang dipakai',
        items: n => 'hanya ' + n + ' pertama yang dipakai', noQs: 'bukan Quick Start', expected: 'seharusnya ',
        json: 'Pengaturan tabel (json)', vary: 'Kolom dengan satu angka yang divariasikan', baseName: 'Nama kolom pertama',
        on: 'aktif', off: 'nonaktif', cols: n => n + ' kolom' }
};
const agentT = () => AGENT_TEXT[lang] || AGENT_TEXT.en;
const agentOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
// What this link said, kept until patch() lays it over the saved shape.
const agentIn = { base: {}, shared: {}, vary: [], name: null, metric: null, year: null, json: null, table: false };
const agentRes = {};   // the banner's value for each key, which patch() makes fuller
const AGENT_YES = /^(true|1|on|yes)$/i, AGENT_NO = /^(false|0|off|no)$/i;
function agentDec(s){
  s = String(s == null ? '' : s).replace(/\+/g, ' ');
  try { return decodeURIComponent(s); }
  catch(e){ return s.replace(/(?:%[0-9A-Fa-f]{2})+/g, m => { try { return decodeURIComponent(m); } catch(e2){ return m; } }); }
}
const agentClip = (s, n) => String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n || 40);
// A column's name, as plain text on one line.
const agentLabel = v => String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 60);
const agentOptText = (o, sym) => { const l = T(o.lk); return String(typeof l === 'function' ? l(sym) : l); };
// A figure pulled inside [lo, hi], said in the banner when it moves.
function agentWithin(api, key, given, n, lo, hi){
  const u = Math.min(hi, Math.max(lo, n));
  if(u !== n) api.clamp(key, String(given), String(u));
  return u;
}
/* One figure of PARAMS from a link's text or a json value, the way the field takes
   a typed one: a number inside its range (a percentage to two decimals, a whole
   number rounded), an option by its value or the words it shows, a box on or off.
   Returns the value, or undefined once the problem is said. */
function agentFigure(p, given, api, where, sym){
  const bad = why => { api.error(where + ' "' + agentClip(given) + '": ' + why); };
  if(p.type === 'select'){
    const s = String(given).trim().toLowerCase();
    const o = p.options.find(o => o.v.toLowerCase() === s || agentOptText(o, sym || pageSym()).toLowerCase() === s);
    if(!o) return bad('not one of ' + p.options.map(o => o.v).join(', '));
    return o.v;
  }
  if(p.type === 'boolean'){
    if(given === true || (typeof given === 'string' && AGENT_YES.test(given.trim()))) return true;
    if(given === false || (typeof given === 'string' && AGENT_NO.test(given.trim()))) return false;
    return bad('not true or false');
  }
  let n = typeof given === 'number' ? given : api.number(given);
  if(!isFinite(n)) return bad('not a number');
  if(p.type === 'integer') n = Math.round(n);
  if(p.type === 'percent') n = Math.round(n * 100) / 100;
  return agentWithin(api, p.key, given, n, p.min != null ? p.min : -Infinity, p.max != null ? p.max : 1e12);
}
// The unit a figure wears in a column (paramAffix, with the symbol the link names).
function agentAffix(p, sc, sym){
  if(p.basis){
    const b = COST_BASIS[p.basis];
    if(sc[b.type] === 'pct') return {pre: '', suf: T(b.pctKey)};
    return {pre: sym, suf: b.freq ? T(PER_SUFFIX[sc[b.freq]] || 'uPerYr') : ''};
  }
  if(p.type === 'currency'){
    const per = p.per || (p.freqKey ? sc[p.freqKey] : null);
    return {pre: sym, suf: per ? T(PER_SUFFIX[per] || 'uPerMo') : ''};
  }
  return {pre: '', suf: p.suf ? T(p.suf) : ''};
}
// A figure as the banner and a column's name say it: "$850,000", "6.2 %/yr", "a week".
function agentShow(p, v, sc, sym){
  if(p.type === 'select'){ const o = p.options.find(o => o.v === v); return o ? agentOptText(o, sym) : String(v); }
  if(p.type === 'boolean') return v ? agentT().on : agentT().off;
  if(p.auto && !(v > 0)) return T('phAuto');
  const a = agentAffix(p, sc || {}, sym);
  const num = p.type === 'currency' ? addCommas(v) : String(+Number(v).toFixed(2));
  return (a.pre ? a.pre + (a.pre.length > 1 ? ' ' : '') : '') + num + (a.suf ? ' ' + a.suf : '');
}
// <figure>=<value>: the base column's figure, or the one every column shares.
function agentFlat(p){
  return function(raw, extra, api){
    const v = agentFigure(p, agentDec(raw), api, p.key, api.field('currencySelect'));
    if(v === undefined) return false;
    if(p.shared) agentIn.shared[p.key] = v;
    else { agentIn.base[p.key] = v; agentIn.table = true; }
    return agentRes[p.key] = {value: agentShow(p, v, {}, api.field('currencySelect') || pageSym())};
  };
}
function agentName(raw, extra, api){
  const n = agentLabel(agentDec(raw));
  if(!n) return false;
  agentIn.name = n;
  agentIn.table = true;
  return {value: n};
}
function agentMetric(raw, extra, api){
  const norm = s => String(s).toLowerCase().replace(/[\s_.-]/g, '');
  const s = norm(agentDec(raw));
  const hit = METRICS.find(([m, lk]) => norm(m) === s || norm(T(lk)) === s || norm(T(lk + 'Short')) === s || norm(T(lk)).replace(/liquid|accumulated/, '') === s);
  if(!hit){ api.error('metric "' + agentClip(agentDec(raw)) + '": not one of ' + METRICS.map(m => m[0]).join(', ')); return false; }
  agentIn.metric = hit[0];
  return {value: T(hit[1])};
}
function agentYear(raw, extra, api){
  const n = api.number(agentDec(raw));
  if(!isFinite(n)){ api.error('year "' + agentClip(agentDec(raw)) + '": not a number'); return false; }
  agentIn.year = {given: agentDec(raw), n: Math.round(n)};
  return agentRes.year = {value: String(Math.round(n))};
}
// vary=<figure>:<a>:<b>,<figure>:<a>:<b>: one more column per value.
function agentVary(raw, extra, api){
  const t = agentT(), out = [];
  api.items(raw).forEach(parts => {
    const key = parts[0], p = agentOwn(PARAM_MAP, key) ? PARAM_MAP[key] : null;
    if(!p){ api.error('vary "' + agentClip(key) + '": ' + t.notFigure); return; }
    if(p.shared){ api.error('vary ' + key + ': ' + t.shared); return; }
    const vals = [];
    parts.slice(1).forEach(x => {
      const v = agentFigure(p, x, api, 'vary ' + key);
      if(v !== undefined && !vals.includes(v)) vals.push(v);
    });
    if(vals.length > AGENT_MAX_VALUES){ api.error('vary ' + key + ': ' + t.values(AGENT_MAX_VALUES)); vals.length = AGENT_MAX_VALUES; }
    if(vals.length) out.push({p, vals});
  });
  if(!out.length) return false;
  agentIn.vary = agentIn.vary.concat(out);
  agentIn.table = true;
  return agentRes.vary = {value: ''};
}

/* json=: the saved shape, partly. Each part is checked as its compact key is, so a
   bad entry is said and skipped and nothing throws. */
const AGENT_LISTS = {ratePeriods: 'rate', ownSetupCosts: 'setup', ownOngoingCosts: 'ongoing', rentOngoingCosts: 'ongoing'};
function agentList(k, v, api, where){
  const t = agentT();
  if(!Array.isArray(v)){ api.error(where + ': ' + t.expected + '[ ]'); return null; }
  if(v.length > AGENT_MAX_ITEMS) api.error(where + ': ' + t.items(AGENT_MAX_ITEMS));
  const out = [];
  v.slice(0, AGENT_MAX_ITEMS).forEach(o => {
    let it = null;
    const num = (x, lo, hi) => { const n = typeof x === 'number' ? x : (x == null ? NaN : api.number(x)); return isFinite(n) ? agentWithin(api, k, x, n, lo, hi) : NaN; };
    if(o && typeof o === 'object' && !Array.isArray(o)){
      if(k === 'ratePeriods'){
        const to = num(o.toYear, 1, 50), floating = o.type === 'floating';
        let lo = num(floating ? o.rateMin : o.rate, 0, 40), hi = floating ? num(o.rateMax, 0, 40) : lo;
        if(isFinite(to) && isFinite(lo) && isFinite(hi)){
          if(lo > hi) [lo, hi] = [hi, lo];
          it = {toYear: Math.round(to), type: floating ? 'floating' : 'fixed', rate: floating ? (lo + hi) / 2 : lo, rateMin: lo, rateMax: hi};
        }
      } else {
        const amt = num(o.amount, 0, 1e12), kinds = AGENT_LISTS[k] === 'setup' ? ['fixed', 'pct'] : ['yearly', 'monthly', 'weekly', 'pct'];
        const basis = o.basis == null ? kinds[0] : String(o.basis).trim().toLowerCase();
        if(isFinite(amt) && kinds.includes(basis)){
          it = {amount: amt, basis};
          if(AGENT_LISTS[k] === 'ongoing' && o.inflation != null){
            const g = num(o.inflation, 0, 30);
            if(isFinite(g)) it.inflation = g; else it = null;
          }
        }
      }
    }
    if(it) out.push(it); else api.error(where + ': ' + agentClip(JSON.stringify(o), 60));
  });
  return out.length ? out : null;
}
// One json column; null when it is not an object.
function agentColumn(o, i, api){
  const t = agentT(), at = 'json.scenarios[' + i + ']', out = {set: {}};
  if(!o || typeof o !== 'object' || Array.isArray(o)){ api.error(at + ': ' + t.expected + '{ }'); return null; }
  Object.keys(o).forEach(k => {
    const v = o[k], where = at + '.' + k;
    if(k === 'qs'){
      const sid = String(v).trim().toLowerCase();
      if(QS && QS.preset(sid)) out.qs = sid; else api.error(where + ' "' + agentClip(v) + '": ' + t.noQs);
    } else if(k === 'name'){
      const n = agentLabel(v);
      if(n) out.set.name = n;
    } else if(agentOwn(PARAM_MAP, k) && !PARAM_MAP[k].shared){
      const x = agentFigure(PARAM_MAP[k], v, api, where);
      if(x !== undefined) out.set[k] = x;
    } else if(agentOwn(AGENT_LISTS, k)){
      const list = agentList(k, v, api, where);
      if(list) out.set[k] = list;
    } else if(k === 'currency'){
      const c = String(v).trim().toUpperCase();
      if(/^[A-Z]{3}$/.test(c)) out.set.currency = c; else api.error(where + ' "' + agentClip(v) + '": ' + t.expected + 'ISO');
    } else if(k === 'fxRate'){
      const n = typeof v === 'number' ? v : api.number(v);
      if(isFinite(n) && n > 0) out.set.fxRate = n; else api.error(where + ' "' + agentClip(v) + '": ' + t.expected + '> 0');
    } else api.unknown(where);
  });
  return out;
}
function agentJson(obj, extra, api){
  const t = agentT();
  if(!obj || typeof obj !== 'object' || Array.isArray(obj)) return false;
  const J = {scenarios: null, shared: {}, modes: {}, fx: null, view: {}}, done = [];
  Object.keys(obj).forEach(k => {
    const v = obj[k], isObj = v && typeof v === 'object' && !Array.isArray(v);
    if(k === 'scenarios'){
      if(!Array.isArray(v)){ api.error('json.scenarios: ' + t.expected + '[ ]'); return; }
      if(v.length > AGENT_MAX_COLUMNS) api.error('json.scenarios: ' + t.columns(AGENT_MAX_COLUMNS));
      const cols = v.slice(0, AGENT_MAX_COLUMNS).map((o, i) => agentColumn(o, i, api)).filter(Boolean);
      if(cols.length){ J.scenarios = cols; done.push(k); }
    } else if(k === 'shared'){
      if(!isObj){ api.error('json.shared: ' + t.expected + '{ }'); return; }
      Object.keys(v).forEach(s => {
        if(!SHARED_KEYS.includes(s)){ api.unknown('json.shared.' + s); return; }
        const x = agentFigure(PARAM_MAP[s], v[s], api, 'json.shared.' + s);
        if(x !== undefined) J.shared[s] = x;
      });
      done.push(k);
    } else if(k === 'modes'){
      if(!isObj){ api.error('json.modes: ' + t.expected + '{ }'); return; }
      Object.keys(v).forEach(m => {
        if(!/^(mortgage|ownCosts|rentCosts)Mode$/.test(m)) api.unknown('json.modes.' + m);
        else if(v[m] === 'simple' || v[m] === 'detailed') J.modes[m] = v[m];
        else api.error('json.modes.' + m + ': simple | detailed');
      });
      done.push(k);
    } else if(k === 'fx'){
      if(!isObj){ api.error('json.fx: ' + t.expected + '{ }'); return; }
      const f = {};
      Object.keys(v).forEach(x => {
        const w = v[x];
        if(x === 'on'){ if(typeof w === 'boolean') f.on = w; else api.error('json.fx.on: true | false'); }
        else if(x === 'base'){ const c = String(w).trim().toUpperCase(); if(/^[A-Z]{3}$/.test(c)) f.base = c; else api.error('json.fx.base: ' + t.expected + 'ISO'); }
        else if(x === 'path'){ if(FX_PATHS.includes(w)) f.path = w; else api.error('json.fx.path: ' + FX_PATHS.join(' | ')); }
        else if(x === 'rfr' || x === 'trend'){
          const lim = x === 'rfr' ? [PARAM_MAP.riskFreeRate.min, PARAM_MAP.riskFreeRate.max] : [TREND_MIN, TREND_MAX];
          if(!w || typeof w !== 'object' || Array.isArray(w)){ api.error('json.fx.' + x + ': ' + t.expected + '{ }'); return; }
          f[x] = {};
          Object.keys(w).forEach(c => {
            const n = typeof w[c] === 'number' ? w[c] : api.number(w[c]);
            if(/^[A-Z]{3}$/.test(c) && isFinite(n)) f[x][c] = agentWithin(api, 'json.fx.' + x + '.' + c, w[c], n, lim[0], lim[1]);
            else api.error('json.fx.' + x + '.' + c + ': ' + t.expected + 'ISO: number');
          });
        } else api.unknown('json.fx.' + x);
      });
      J.fx = f;
      done.push(k);
    } else if(k === 'view'){
      if(!isObj){ api.error('json.view: ' + t.expected + '{ }'); return; }
      Object.keys(v).forEach(x => {
        if(x === 'metric'){ if(METRICS.some(m => m[0] === v[x])) J.view.metric = v[x]; else api.error('json.view.metric: ' + METRICS.map(m => m[0]).join(' | ')); }
        else if(x === 'year'){ const n = typeof v[x] === 'number' ? v[x] : api.number(v[x]); if(isFinite(n)) J.view.year = {given: v[x], n: Math.round(n)}; else api.error('json.view.year: ' + t.expected + '#'); }
        else api.unknown('json.view.' + x);
      });
      done.push(k);
    } else api.unknown('json.' + k);
  });
  if(!done.length) return false;
  agentIn.json = J;
  if(J.scenarios) agentIn.table = true;
  return agentRes.json = {value: done.join(', ')};
}

// A Detailed section needs its list in every column, seeded from the simple figures as the page's own switch does.
function agentSeed(cols, modes){
  if(modes.mortgageMode === 'detailed') cols.forEach(seedRatePeriods);
  if(modes.ownCostsMode === 'detailed') cols.forEach(seedOwnCostItems);
  if(modes.rentCostsMode === 'detailed') cols.forEach(seedRentCostItems);
}
/* After every key is read: the base column, then the columns json names, then one per
   vary value, with the modes that go with them, laid over the saved shape. The table is
   rebuilt only when the link named a column figure, a vary, a name or json scenarios; a
   link naming only shared figures, the metric or the year leaves the columns as they are. */
function agentPatch(extra, api){
  const A = agentIn, J = A.json, t = agentT(), none = {scenarios: null, shared: {}, modes: {}, fx: null, view: {}};
  const j = J || none;
  const sym = api.field('currencySelect') || pageSym();
  const modes = Object.assign({mortgageMode: 'simple', ownCostsMode: 'simple', rentCostsMode: 'simple'}, extra.modes, j.modes);
  const shared = Object.assign(sharedFrom(extra.shared), j.shared, A.shared);
  if(Object.keys(j.shared).length || Object.keys(A.shared).length) extra.shared = shared;
  if(A.table){
    const start = extra.scenarios && extra.scenarios[0] ? extra.scenarios[0] : {};
    const base = Object.assign(cloneScenario(DEFAULT_SCENARIO), cloneScenario(start), A.base);
    if(A.name) base.name = A.name;
    let cols = [], preset = null;
    if(j.scenarios) j.scenarios.forEach((o, i) => {
      const from = o.qs ? presetColumn(o.qs) : null;
      const sc = Object.assign(from ? from.sc : cloneScenario(base), cloneScenario(o.set));
      if(!o.set.name && !from && i > 0) sc.name = T('scenPlaceholder') + ' ' + (i + 1);
      if(from && from.p.mortgageMode === 'detailed' && !agentOwn(j.modes, 'mortgageMode')) modes.mortgageMode = 'detailed';
      if(from && !preset) preset = from;
      cols.push(sc);
    });
    else cols = [base];
    if(A.name) cols[0].name = A.name;
    // One column per vary value: the first column with that one figure changed.
    const parent = cols[0], varied = [];
    let over = false;
    A.vary.forEach(v => v.vals.forEach(val => {
      if(parent[v.p.key] === val) return;
      if(cols.length + varied.length >= AGENT_MAX_COLUMNS){ over = true; return; }
      const sc = cloneScenario(parent);
      sc[v.p.key] = val;
      sc.name = agentLabel(T(v.p.labelKey).replace(/\s*\(.*\)\s*$/, '') + ' ' + (v.p.type === 'percent' ? loc(+val.toFixed(2)) + '%' : agentShow(v.p, val, sc, sym)));
      varied.push(sc);
    }));
    if(over) api.error('vary: ' + t.columns(AGENT_MAX_COLUMNS));
    const all = cols.concat(varied);
    /* The loan: its type and the cost it counts only act in the Detailed mortgage, and a
       staged schedule ignores the one rate. A link naming either of those switches the
       mortgage to Detailed on one fixed period per column at its own rate; one naming the
       rate alone, over a staged Quick Start, goes back to the one rate. */
    const sets = key => (j.scenarios || []).some(o => o.set[key] !== undefined);
    const named = key => A.base[key] !== undefined || A.vary.some(v => v.p.key === key) || sets(key);
    // A list in json switches its section to Detailed, as the compact lists of the main page do.
    [['mortgageMode', ['ratePeriods']], ['ownCostsMode', ['ownSetupCosts', 'ownOngoingCosts']], ['rentCostsMode', ['rentOngoingCosts']]].forEach(([m, keys]) => {
      if(!agentOwn(j.modes, m) && keys.some(sets)) modes[m] = 'detailed';
    });
    const schedule = sets('ratePeriods') || agentOwn(j.modes, 'mortgageMode');
    if(!schedule){
      if(named('mortgageType') || named('costInterestOnly')){
        modes.mortgageMode = 'detailed';
        if(named('mortgageRate')) all.forEach(c => { c.ratePeriods = null; });
      } else if(named('mortgageRate')){
        modes.mortgageMode = 'simple';
        all.forEach(c => { c.ratePeriods = null; });
      }
    }
    agentSeed(all, modes);
    all.forEach(c => {
      [['ownOngoingCosts', 'ownOngoingInflation'], ['rentOngoingCosts', 'rentOngoingInflation']].forEach(([list, g]) => {
        (c[list] || []).forEach(it => { if(it && it.inflation === undefined && it.basis !== 'pct') it.inflation = c[g] ?? 0; });
      });
      if(api.given('currencySelect')) c.currencySymbol = sym;
    });
    extra.scenarios = all;
    // Columns in more than one currency are only comparable in the multi-currency mode.
    const codes = [...new Set(all.map(c => c.currency).filter(Boolean))];
    if(j.fx || codes.length > 1){
      const old = extra.fx || {};
      const fx = Object.assign({}, old, j.fx || {});
      fx.rfr = Object.assign({}, old.rfr, j.fx && j.fx.rfr);
      fx.trend = Object.assign({}, old.trend, j.fx && j.fx.trend);
      if(!(j.fx && j.fx.on !== undefined) && codes.length > 1) fx.on = true;
      if(!(j.fx && j.fx.base) && all[0].currency) fx.base = all[0].currency;
      if(preset && !Number.isFinite(Number(fx.rfr[preset.code])) && Number.isFinite(Number(preset.p.riskFreeRate))) fx.rfr[preset.code] = Number(preset.p.riskFreeRate);
      extra.fx = fx;
    }
    // The banner says each figure in the unit its column gives it.
    Object.keys(A.base).forEach(k => { if(agentRes[k]) agentRes[k].value = agentShow(PARAM_MAP[k], A.base[k], base, sym); });
    if(agentRes.vary) agentRes.vary.value = A.vary.map(v => T(v.p.labelKey) + ' ' + v.vals.map(x => agentShow(v.p, x, parent, sym)).join(', ')).join('; ');
    if(agentRes.json && j.scenarios) agentRes.json.value += ' (' + t.cols(all.length) + ')';
  } else {
    // Only modes or the exchange-rate settings: the columns stay, with their lists seeded for a Detailed section.
    if(Object.keys(j.modes).length && Array.isArray(extra.scenarios)) agentSeed(extra.scenarios, modes);
    if(j.fx){
      const old = extra.fx || {};
      extra.fx = Object.assign({}, old, j.fx, {rfr: Object.assign({}, old.rfr, j.fx.rfr), trend: Object.assign({}, old.trend, j.fx.trend)});
    }
  }
  if(A.table || Object.keys(j.modes).length) extra.modes = modes;
  // The view: the metric and the year the results read, one for every column.
  const view = Object.assign({}, extra.view);
  const metricNow = A.metric || j.view.metric, yearNow = A.year || j.view.year;
  if(metricNow) view.metric = metricNow;
  if(yearNow){
    const H = Math.max(1, Math.round(Number(shared.horizon) || 30));
    view.year = Math.min(H, Math.max(1, yearNow.n));
    if(view.year !== yearNow.n) api.clamp('year', String(yearNow.given), String(view.year));
    if(agentRes.year) agentRes.year.value = String(view.year);
  }
  if(metricNow || yearNow) extra.view = view;
}
function agentDescribe(key){
  const t = agentT(), wrap = document.getElementById('tableWrap');
  if(key === 'json') return {label: t.json, el: wrap};
  if(key === 'vary') return {label: t.vary, el: wrap};
  if(key === 'baseName') return {label: t.baseName, el: document.querySelector('.scen-name-input[data-si="0"]')};
  if(key === 'metric') return {label: T('labelMetric').replace(/:$/, ''), el: document.getElementById('metricGroup')};
  if(key === 'year') return {label: T('labelAtYear').replace(/:$/, ''), el: document.getElementById('yearInput')};
  const p = agentOwn(PARAM_MAP, key) ? PARAM_MAP[key] : null;
  if(!p) return null;
  return {label: T(p.labelKey), el: document.querySelector(p.shared ? '.shared-input[data-key="' + key + '"]' : '.param-input[data-si="0"][data-key="' + key + '"]')};
}
const AGENT_COMPACT = {vary: agentVary, baseName: agentName, metric: agentMetric, year: agentYear};
PARAMS.forEach(p => { AGENT_COMPACT[p.key] = agentFlat(p); });
if(window.SharedAgent) SharedAgent.register({
  tool: 'rentvsownhouse-sensitivity',
  /* A city opens its usual home as the table's one column, as the main page's Quick
     Start sets its whole form: the shared figures too, since nothing else is there. */
  preset: function(key){
    const sid = String(key || '').trim().toLowerCase();
    if(!QS || !QS.preset(sid)) return false;
    scenarios = [cloneScenario(DEFAULT_SCENARIO)];
    shared = sharedFrom(null);
    fxs = JSON.parse(JSON.stringify(DEFAULT_FX));
    modes = {mortgageMode: 'simple', ownCostsMode: 'simple', rentCostsMode: 'simple'};
    applyCityPreset(0, sid);
    return QS.label(sid, lang);
  },
  compact: AGENT_COMPACT,
  json: agentJson,
  patch: agentPatch,
  describe: agentDescribe
});
/* What the docs and checks need (_ref/agent-lib.mjs): the figures a Quick Start sets, and a
   way to type into the first column the way a reader does. */
window.__RVOS_AGENT = {
  keys: PARAMS.map(p => p.key),
  get: function(key){
    const p = agentOwn(PARAM_MAP, key) ? PARAM_MAP[key] : null;
    if(!p) return '';
    const v = p.shared ? shared[key] : (scenarios[0] || {})[key];
    return v == null ? '' : String(v);
  },
  set: function(key, value){
    const el = document.querySelector('.param-input[data-si="0"][data-key="' + key + '"], .shared-input[data-key="' + key + '"]');
    if(!el) return;
    el.value = loc(value);   // the canonical figure as this page writes it; blur reads it back
    el.dispatchEvent(new Event('input', {bubbles: true}));
    el.dispatchEvent(new FocusEvent('blur'));
  }
};

/* Read-only view for the audit harnesses (_audit/integrity.mjs): the plan
   and each column's results in the base currency, never a way to set them. */
window.__RVOS = {
  plan: () => plan && JSON.parse(JSON.stringify({H:plan.H, parity:plan.parity, rB:plan.rB, ic:plan.ic, icFrom:plan.icFrom,
    icManual:plan.icManual, budget:plan.budget, bFrom:plan.bFrom, bManual:plan.bManual,
    items:plan.items.map(it=>({cur:it.cur, s0:it.s0, ok:it.ok, rL:it.rL, icAuto:it.icAuto, path:it.path}))})),
  series: (i, key) => ((scenarioResults[i] && scenarioResults[i].rows) || []).map(r => (baseRowOf(i, r.year) || {})[key]),
  state: () => JSON.parse(JSON.stringify({scenarios, shared, fx: fxs, modes})),
};

})();
