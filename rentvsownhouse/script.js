(function(){
"use strict";

/* ── i18n ── */
let lang = (window.DEFAULT_LANG === 'id') ? 'id' : 'en';
const LANG = {
  en: {
    /* header */
    subtitle: 'Model the long-term financial outcome of renting vs buying property, comparing cash, equity and net wealth over time.',
    sensitivityHtml: 'Power user? Compare multiple scenarios side-by-side with our <a href="/rentvsownhouse/sensitivity/" style="color:var(--accent);font-weight:700;text-decoration:none;">Sensitivity Analysis Tool</a>.',
    /* sidebar */
    quickStartLabel: 'Quick Start',
    quickStartTip: 'Fills the form with a typical home of that type in that city: price, rent, running costs and local loan terms.',
    qsCityPh: 'Search city…',
    qsCityTitle: 'Quick Start city',
    qsTypeTitle: 'Home type',
    qsTypePh: 'Home type',
    qsNoMatch: 'No city matches',
    qsAllLink: 'All figures and sources',
    qsAsOf: m => m ? `figures as of ${m}` : '',
    tabGeneral: 'General',
    tabOwn: 'Home',
    tabRent: 'Rent',
    sectionCash: 'Cash',
    labelRiskFreeRate: 'Savings Rate',
    unitPctPa: '%/yr',
    labelInitialCash: 'Initial cash',
    labelOptional: '(optional)',
    subInitialCashDefault: 'Defaults to the down payment plus setup cost. Any excess is invested at the savings rate.',
    labelMonthlyBudget: 'Monthly housing budget',
    labelBudgetIncrease: 'Budget annual increase',
    helpBudgetGrowsPrefix: 'Budget grows from',
    helpBudgetGrowsSuffix: 'at this rate each year.',
    labelTimeHorizon: 'Time horizon',
    labelYears: 'years',
    yrsSuffix: ' yrs',
    sectionRTB: 'Rent-Then-Buy scenario',
    labelEnableRTB: 'Enable Rent-Then-Buy',
    labelBuyAtYear: 'Buy at year',
    unitYearsRentingFirst: 'years of renting first',
    sectionProperty: 'Property',
    labelPropertyPrice: 'Property price',
    labelDownPayment: 'Down payment',
    helpDownPaymentPrefix: 'Down payment = ',
    unitPctOfPrice: '% of price',
    sectionMortgage: 'Mortgage',
    labelMortgageType: 'Mortgage type',
    labelPI: 'Principal & Interest',
    helpPI: 'Pay down loan each period; builds equity faster.',
    labelIO: 'Interest Only',
    helpIO: 'Pay only interest; the full principal is repaid from cash at the end of the term.',
    labelCostInterestOnly: 'Cost = interest only',
    labelMortgageRate: 'Mortgage rate',
    labelMortgageTerm: 'Mortgage term',
    labelMortgageMode: 'Detail',
    segSimple: 'Simple',
    segDetailed: 'Detailed',
    labelRateSchedule: 'Mortgage rate schedule',
    btnAddPeriod: '+ Add Period',
    optFixed: 'Fixed',
    optFloating: 'Floating',
    labelYear: 'Year',
    labelPeriodEnd: 'Last year of this period',
    sectionPropertyGrowth: 'Property growth',
    labelHouseGrowth: 'House price growth (RPPI)',
    labelSellingCost: 'Selling cost',
    unitPctOfValue: '% of sale price',
    labelCalcCAGR: 'Calculate compound annual growth (CAGR) from historical prices',
    btnShowTool: 'Show tool',
    btnHideTool: 'Hide tool',
    btnDelete: 'Delete',
    btnAddRow: '+ Row',
    btnCalcCAGR: 'Calculate CAGR',
    sectionCostsOwning: 'Costs of owning',
    labelCostsMode: 'Detail',
    labelSetupCosts: 'Setup costs',
    labelOngoingCostsList: 'Ongoing costs',
    btnAddSetupCost: '+ Add setup cost',
    btnAddOngoingCost: '+ Add ongoing cost',
    phCostName: 'Name (optional)',
    optPerYear: 'a year',
    optPerMonth: 'a month',
    optPerWeek: 'a week',
    optPctBuyPrice: '% of buy price',
    labelInflation: 'Growth',
    labelSetupCost: 'Setup cost (stamp duty, legal, etc.)',
    optDollar: '$',
    labelOwnOngoing: 'Ongoing costs of owning',
    optYearly: 'a year',
    optMonthly: 'a month',
    optWeekly: 'a week',
    optFixedAmount: 'Fixed amount',
    optPctPropertyValue: '% of property value',
    labelOwnInflation: 'Ongoing cost growth',
    sectionRentalPayments: 'Rental payments',
    labelRentAmount: 'Rent amount',
    rentPrefix: 'Rent = ',
    perMo: '/mo',
    labelRentInflation: 'Rent growth',
    sectionCostsRenting: 'Costs of renting',
    labelRentOngoing: 'Ongoing costs of renting',
    optPctAnnualRent: '% of yearly rent',
    labelRentOngoingInflation: 'Ongoing cost growth',
    labelCurrencySymbol: 'Currency Symbol',
    sectionPrices: 'Prices',
    labelGeneralInflation: 'General inflation',
    helpGeneralInflation: (now, later, yrs) => `The ${now} home costs ${later} in year ${yrs} at this rate. It changes no figure in the plan, only how Show in today’s money reads them.`,
    helpGeneralInflationZero: 'Prices hold still, so today’s money and future’s money read the same.',
    labelShowReal: 'Show in today’s money',
    showRealTip: 'The plan is the same either way.<ul><li><strong>On:</strong> every figure in today’s money, at general inflation.</li><li><strong>Off:</strong> in the money of each year, as the bank account will read.</li></ul>',
    moneyToday: 'today’s money',
    moneyFuture: 'future’s money',
    csvToday: g => `# In today's money, at ${g} general inflation a year`,
    /* KPI */
    kpiInitialCashLabel: 'Initial cash',
    kpiInitialCashTip: 'Starting cash in every scenario. Left blank, it is the most any scenario needs up front: deposit plus setup, a year of rent, or what Rent-Then-Buy needs today to fund its later deposit.',
    kpiInitialCashSub: 'Starting capital at Year 0',
    kpiBudgetLabel: 'Monthly housing budget',
    kpiBudgetSub: 'Min–max monthly budget over the horizon',
    kpiBreakevenLabel: 'Breakeven year',
    kpiBreakevenTip: 'The year owning gets ahead of renting and stays ahead to the end of the horizon.',
    kpiBreakevenSub: 'When owning net equity overtakes renting for good',
    kpiDiffLabel: 'Equity difference',
    kpiDiffTip: 'Own net equity minus rent net equity at the final year. Positive means owning ends ahead.',
    kpiDiffSub: 'Own minus rent at the final year',
    /* chart */
    chartTitle: 'Comparison',
    btnNetEquity: 'Net equity',
    btnLiquidCash: 'Liquid cash',
    btnAccumCost: 'Accumulated cost',
    btnZoom: '⟳',
    /* Buttons in the export cluster are glyphs or two-word labels, so the
       title attribute is what says what each one does, in the wording every
       tool on the site uses. */
    btnSvgTitle: 'Download this chart as SVG',
    btnPngTitle: 'Download this chart as PNG',
    btnCopyTitle: 'Copy PNG to clipboard',
    btnResetZoomTitle: 'Reset zoom',
    btnCsvTitle: 'Download this table as CSV',
    chartHoverHint: 'Hover over the chart to inspect a year.',
    /* summary */
    ownSnapshotTitle: 'Own snapshot',
    rentSnapshotTitle: 'Rent snapshot',
    rtbSnapshotTitle: 'Rent-Then-Buy snapshot',
    rtbSnapshotTip: 'The Rent-Then-Buy scenario at the final year. Savings fund the deposit at the buy year, on the price by then, and a new mortgage starts.',
    /* detail tabs */
    tabOwnCashflow: 'Own cashflow',
    tabRentCashflow: 'Rent cashflow',
    tabRTBCashflow: 'Rent-Then-Buy cashflow',
    btnCSV: '⬇ CSV',
    /* chart series */
    seriesOwnNetEquity: 'Own: net equity',
    seriesRentNetEquity: 'Rent: net equity',
    seriesRTBNetEquity: 'Rent-Then-Buy: net equity',
    seriesOwnCash: 'Own: liquid cash',
    seriesRentCash: 'Rent: liquid cash',
    seriesRTBCash: 'Rent-Then-Buy: liquid cash',
    seriesOwnCost: 'Own: accumulated cost (mortgage + ongoing)',
    seriesRentCost: 'Rent: accumulated cost (rent + ongoing)',
    seriesRTBCost: 'Rent-Then-Buy: accumulated cost',
    seriesRateBand: 'Floating-rate range (min–max)',
    /* dynamic messages */
    kpiBreakevenYear: 'Year ',
    subInitialCashLeftover: (x) => `Leftover ${x} earns the savings rate from day one.`,
    subInitialCashExact: 'Exactly covers the down payment and setup cost, with no surplus.',
    subInitialCashAuto: (x) => `Auto: ${x} (down payment plus setup cost). Any excess earns the savings rate.`,
    subInitialCashRTB: (x,y,z,n) => `Auto: ${x}. With what it saves by then, enough for the ${z} deposit and setup cost when Rent-Then-Buy buys in year ${n}.`,
    warnInitialCashRTB: (x,y,z,n) => `⚠️ Initial cash, ${x}, is ${y} short of what Rent-Then-Buy needs today (${z}) to buy in year ${n}.`,
    warnShortfall: (list) => `⚠️ Cash runs below zero in ${list}. The mortgage is the only borrowing in this model, so raise the budget or the initial cash, or clear them for the automatic figures.`,
    warnShortfallIO: (list) => `⚠️ Cash runs below zero in ${list}, when the interest-only balance falls due. Set a higher budget or more cash now to save for it.`,
    shortfallItem: (name, yr, amt) => `${name} from year ${yr} (down to ${amt})`,
    nameOwn: 'Own',
    warnInitialCashShort: (x,y,z) => `⚠️ Initial cash, ${x}, is ${y} short of the down payment plus setup cost (${z}), so the comparison cannot run.`,
    blockedTitle: 'This plan runs out of cash, so it is not compared.',
    blockedBody: (list) => `Cash falls below zero in ${list}. The mortgage is the only borrowing in this model, so a shortfall is never carried: raise the budget or the initial cash, or clear both for the automatic figures.`,
    blockedBodyIO: (list) => `Cash falls below zero in ${list}, when the interest-only balance falls due. Set a budget or more initial cash that saves for it.`,
    subRequiredCash: (x) => `Needed: ${x} (down payment plus setup cost).`,
    warnBudgetLow: (x,y,z) => `⚠️ The budget (${x}/mo) is below both the cost of owning (${y}/mo with ongoing costs) and of renting (${z}/mo with ongoing costs). The surplus turns negative and cash may fall below zero.`,
    cagrResult: (x) => `Growth: ${x}%/yr, applied to House price growth ✓`,
    cagrNeedPoints: 'Need at least 2 valid year and price points.',
    cagrEndYearError: 'End year must be after start year.',
    /* table headers */
    thYear: 'Year',
    thRate: 'Rate',
    thCashPosition: 'Cash position',
    thMortgagePosition: 'Mortgage position',
    thFinancialPosition: 'Financial position',
    thBegCash: 'Cash at start',
    thAnnBudget: 'Annual budget',
    thPrincipalExp: 'Principal expense',
    thInterestExp: 'Interest expense',
    thOngoingExp: 'Ongoing expense',
    thInterestInc: 'Cash interest',
    thSurplus: 'Surplus',
    thEndCash: 'Cash at end',
    thPropValue: 'Property value',
    thPrincipalLeft: 'Principal left',
    thHouseEquity: 'House equity',
    thNetEquity: 'Net equity',
    thAccumCost: 'Accumulated cost',
    thPhase: 'Phase',
    thTotalExp: 'Total expense',
    thRentExp: 'Rent expense',
    thPurchaseOutlay: 'Purchase outlay',
    /* summary tile labels */
    tileNetEquity: 'Net equity',
    tileAccumCost: 'Accumulated cost',
    tileHouseEquity: 'House equity',
    tileLiquidCash: 'Liquid cash',
    tileMonthlyMortgage: 'Monthly mortgage',
    tilePrincipalRemaining: 'Principal remaining',
    tileYearlyRent: 'Yearly rent',
    tilePropPriceAtBuy: 'Property price at buy',
    /* phase labels */
    phaseRenting: 'Renting',
    phaseBought: 'Bought',
    phaseOwning: 'Owning',
    /* chart tooltip */
    chartTooltipYear: 'Year ',
    tabAssumptions: 'Assumptions',
    sectionSavings: 'Savings and time horizon',
    unitPctYr: '%/yr',
    unitYrs: 'yrs',
    perMoUnit: '/mo',
    labelDetail: 'Detail',
    unitPctOfSale: '% of sale',
    phCagrYear1: 'Year, e.g. 2002',
    phCagrPrice1: 'Price, e.g. 175,000',
    phCagrYear2: 'Year, e.g. 2025',
    phCagrPrice2: 'Price, e.g. 400,000',
    phCagrYear: 'Year, e.g. 2020',
    phCagrPrice: 'Price, e.g. 450,000',
    kpiBreakevenNone: 'No breakeven within the horizon',
    kpiDiffSubYear: (n) => `Net equity in year ${n}`,
    chartSub: 'In future’s money, not adjusted for inflation.',
    chartSubToday: g => `In today’s money, at ${g} general inflation a year.`,
    axisYear: 'Year',
    axisNetEquity: 'Net equity',
    axisCash: 'Liquid cash',
    axisCost: 'Accumulated cost',
    tableTitle: 'Cashflow by year',
    tableUnitNote: 'Each year’s figures, in future’s money.',
    tableUnitNoteToday: 'Each year’s figures, in today’s money: divided by general inflation up to the end of that year.',
    exportNetEquity: 'Rent vs Own: net equity over time',
    exportCash: 'Rent vs Own: liquid cash over time',
    exportCost: 'Rent vs Own: accumulated cost',
    exportDefault: 'Rent vs Own: financial comparison',
    nameRent: 'Rent',
    nameRTB: 'Rent-Then-Buy',
    verdictOwn: (amt, yrs) => `Owning ends <span class="v-num">${amt}</span> ahead of renting after ${yrs} years.`,
    verdictRent: (amt, yrs) => `Renting and investing the difference ends <span class="v-num">${amt}</span> ahead of owning after ${yrs} years.`,
    verdictTie: (yrs) => `Owning and renting end level after ${yrs} years.`,
    verdictBreakeven: (be) => `Owning pulls ahead for good in year ${be}.`,
    verdictNoBreakeven: (yrs) => `Owning does not pull ahead for good within ${yrs} years.`,
    verdictEquity: (own, rent, yrs) => `Net equity in year ${yrs}: owning ${own}, renting ${rent}, in future’s money.`,
    verdictEquityToday: (own, rent, yrs) => `Net equity in year ${yrs}: owning ${own}, renting ${rent}, in today’s money.`,
    verdictRTB: (val, yr) => `Rent-Then-Buy, buying after ${yr} years, ends at ${val}.`,
    assumesTitle: 'What this assumes',
  },
  id: {
    /* header */
    subtitle: 'Bandingkan hasil jangka panjang antara menyewa dan membeli properti: kas, ekuitas, dan kekayaan bersih dari tahun ke tahun.',
    sensitivityHtml: 'Mau membandingkan banyak skenario sekaligus? Coba <em>tool</em> <a href="/rentvsownhouse/sensitivity/id/" style="color:var(--accent);font-weight:700;text-decoration:none;">Analisis Sensitivitas</a>, yang memuat semua skenario dalam satu tabel.',
    /* sidebar */
    quickStartLabel: 'Quick Start',
    quickStartTip: 'Mengisi semua isian dengan hunian yang lazim untuk jenis dan kota yang dipilih: harga, sewa, biaya rutin, dan syarat KPR setempat.',
    qsCityPh: 'Cari kota…',
    qsCityTitle: 'Kota Quick Start',
    qsTypeTitle: 'Jenis hunian',
    qsTypePh: 'Jenis hunian',
    qsNoMatch: 'Kota tidak ditemukan',
    qsAllLink: 'Semua angka dan sumbernya',
    qsAsOf: m => m ? `data per ${m}` : '',
    tabGeneral: 'Umum',
    tabOwn: 'Rumah',
    tabRent: 'Sewa',
    sectionCash: 'Kas',
    labelRiskFreeRate: 'Suku Bunga Tabungan',
    unitPctPa: '%/thn',
    labelInitialCash: 'Modal awal',
    labelOptional: '(opsional)',
    subInitialCashDefault: 'Kalau dikosongkan, otomatis sebesar DP ditambah biaya awal pembelian. Kelebihannya berbunga sesuai suku bunga tabungan.',
    labelMonthlyBudget: 'Anggaran perumahan bulanan',
    labelBudgetIncrease: 'Kenaikan anggaran tahunan',
    helpBudgetGrowsPrefix: 'Anggaran naik dari',
    helpBudgetGrowsSuffix: 'sesuai persentase di atas, setiap tahun.',
    labelTimeHorizon: 'Jangka waktu',
    labelYears: 'tahun',
    yrsSuffix: ' thn',
    sectionRTB: 'Skenario Sewa Dulu, Beli Kemudian',
    labelEnableRTB: 'Aktifkan Sewa Dulu, Beli Kemudian',
    labelBuyAtYear: 'Beli di tahun',
    unitYearsRentingFirst: 'tahun menyewa dulu',
    sectionProperty: 'Properti',
    labelPropertyPrice: 'Harga properti',
    labelDownPayment: 'Uang Muka (DP)',
    helpDownPaymentPrefix: 'Uang Muka (DP) = ',
    unitPctOfPrice: '% dari harga',
    sectionMortgage: 'KPR',
    labelMortgageType: 'Jenis KPR',
    labelPI: 'Pokok & Bunga',
    helpPI: 'Tiap cicilan ikut melunasi pokok, jadi ekuitas bertambah lebih cepat.',
    labelIO: 'Bunga Saja',
    helpIO: 'Hanya membayar bunga. Seluruh pokok dilunasi dari kas di akhir jangka waktu.',
    labelCostInterestOnly: 'Biaya = bunga saja',
    labelMortgageRate: 'Bunga KPR',
    labelMortgageTerm: 'Jangka waktu KPR',
    labelMortgageMode: 'Rincian',
    segSimple: 'Sederhana',
    segDetailed: 'Rinci',
    labelRateSchedule: 'Jadwal bunga KPR',
    btnAddPeriod: '+ Tambah Periode',
    optFixed: 'Fixed',
    optFloating: 'Floating',
    labelYear: 'Tahun',
    labelPeriodEnd: 'Tahun terakhir periode ini',
    sectionPropertyGrowth: 'Pertumbuhan properti',
    labelHouseGrowth: 'Kenaikan harga properti (RPPI)',
    labelSellingCost: 'Biaya penjualan',
    unitPctOfValue: '% dari harga jual',
    labelCalcCAGR: 'Hitung kenaikan tahunan rata-rata (CAGR) dari harga historis',
    btnShowTool: 'Buka kalkulator CAGR',
    btnHideTool: 'Tutup kalkulator CAGR',
    btnDelete: 'Hapus',
    btnAddRow: '+ Baris',
    btnCalcCAGR: 'Hitung CAGR',
    sectionCostsOwning: 'Biaya kepemilikan',
    labelCostsMode: 'Rincian',
    labelSetupCosts: 'Biaya awal pembelian',
    labelOngoingCostsList: 'Biaya rutin',
    btnAddSetupCost: '+ Tambah biaya awal',
    btnAddOngoingCost: '+ Tambah biaya rutin',
    phCostName: 'Nama (opsional)',
    optPerYear: 'per tahun',
    optPerMonth: 'per bulan',
    optPerWeek: 'per minggu',
    optPctBuyPrice: '% dari harga beli',
    labelInflation: 'Kenaikan',
    labelSetupCost: 'Biaya awal pembelian (BPHTB, notaris, dll.)',
    optDollar: '$',
    labelOwnOngoing: 'Biaya rutin kepemilikan',
    optYearly: 'per tahun',
    optMonthly: 'per bulan',
    optWeekly: 'per minggu',
    optFixedAmount: 'Jumlah tetap',
    optPctPropertyValue: '% dari nilai properti',
    labelOwnInflation: 'Kenaikan biaya rutin',
    sectionRentalPayments: 'Pembayaran sewa',
    labelRentAmount: 'Biaya sewa',
    rentPrefix: 'Sewa = ',
    perMo: '/bln',
    labelRentInflation: 'Kenaikan sewa tahunan',
    sectionCostsRenting: 'Biaya menyewa',
    labelRentOngoing: 'Biaya rutin menyewa',
    optPctAnnualRent: '% dari sewa tahunan',
    labelRentOngoingInflation: 'Kenaikan biaya rutin',
    labelCurrencySymbol: 'Simbol Mata Uang',
    sectionPrices: 'Harga',
    labelGeneralInflation: 'Inflasi umum',
    helpGeneralInflation: (now, later, yrs) => `Dengan laju ini, rumah seharga ${now} menjadi ${later} di tahun ke-${yrs}. Angka dalam skenario tidak berubah: inflasi umum hanya menentukan tampilan angka saat opsi Tampilkan dalam nilai hari ini aktif.`,
    helpGeneralInflationZero: 'Harga tidak naik, jadi nilai hari ini dan nilai masa depan sama.',
    labelShowReal: 'Tampilkan dalam nilai hari ini',
    showRealTip: 'Angka dalam skenario tidak berubah.<ul><li><strong>Aktif:</strong> semua angka dalam nilai hari ini, disesuaikan dengan inflasi umum.</li><li><strong>Nonaktif:</strong> dalam nilai uang pada tahun masing-masing, seperti saldo yang akan tertera di rekening.</li></ul>',
    moneyToday: 'nilai hari ini',
    moneyFuture: 'nilai masa depan',
    csvToday: g => `# Dalam nilai hari ini, dengan inflasi umum ${g} per tahun`,
    /* KPI */
    kpiInitialCashLabel: 'Modal awal',
    kpiInitialCashTip: 'Kas awal yang sama untuk semua skenario. Kalau dikosongkan, dipakai kebutuhan awal yang paling besar: DP ditambah biaya awal, sewa setahun, atau kas yang harus disiapkan skenario Sewa Dulu untuk DP-nya nanti.',
    kpiInitialCashSub: 'Modal awal di Tahun 0',
    kpiBudgetLabel: 'Anggaran perumahan bulanan',
    kpiBudgetSub: 'Anggaran bulanan terendah sampai tertinggi selama jangka waktu',
    kpiBreakevenLabel: 'Tahun breakeven',
    kpiBreakevenTip: 'Tahun saat membeli mulai unggul dari menyewa dan tetap unggul sampai akhir jangka waktu.',
    kpiBreakevenSub: 'Saat kekayaan bersih Beli menyalip Sewa untuk seterusnya',
    kpiDiffLabel: 'Perbedaan kekayaan bersih',
    kpiDiffTip: 'Kekayaan bersih Beli dikurangi Sewa di tahun terakhir. Positif berarti membeli unggul.',
    kpiDiffSub: 'Beli dikurangi Sewa di tahun terakhir',
    /* chart */
    chartTitle: 'Perbandingan',
    btnNetEquity: 'Kekayaan bersih',
    btnLiquidCash: 'Uang tunai',
    btnAccumCost: 'Biaya kumulatif',
    btnZoom: '⟳',
    btnSvgTitle: 'Unduh grafik ini sebagai SVG',
    btnPngTitle: 'Unduh grafik ini sebagai PNG',
    btnCopyTitle: 'Salin PNG ke clipboard',
    btnResetZoomTitle: 'Reset zoom',
    btnCsvTitle: 'Unduh tabel ini sebagai CSV',
    chartHoverHint: 'Arahkan kursor ke grafik untuk melihat detail per tahun.',
    /* summary */
    ownSnapshotTitle: 'Ringkasan Beli',
    rentSnapshotTitle: 'Ringkasan Sewa',
    rtbSnapshotTitle: 'Ringkasan Sewa Dulu, Beli Kemudian',
    rtbSnapshotTip: 'Posisi skenario Sewa Dulu, Beli Kemudian di tahun terakhir. Tabungan yang terkumpul dipakai untuk DP sesuai harga rumah saat itu, lalu KPR baru dimulai.',
    /* detail tabs */
    tabOwnCashflow: 'Arus kas Beli',
    tabRentCashflow: 'Arus kas Sewa',
    tabRTBCashflow: 'Arus kas Sewa Dulu, Beli Kemudian',
    btnCSV: '⬇ CSV',
    /* chart series */
    seriesOwnNetEquity: 'Beli: kekayaan bersih',
    seriesRentNetEquity: 'Sewa: kekayaan bersih',
    seriesRTBNetEquity: 'Sewa Dulu, Beli Kemudian: kekayaan bersih',
    seriesOwnCash: 'Beli: uang tunai',
    seriesRentCash: 'Sewa: uang tunai',
    seriesRTBCash: 'Sewa Dulu, Beli Kemudian: uang tunai',
    seriesOwnCost: 'Beli: biaya kumulatif (KPR + rutin)',
    seriesRentCost: 'Sewa: biaya kumulatif (sewa + rutin)',
    seriesRTBCost: 'Sewa Dulu, Beli Kemudian: biaya kumulatif',
    seriesRateBand: 'Rentang bunga floating (min–maks)',
    /* dynamic messages */
    kpiBreakevenYear: 'Tahun ',
    subInitialCashLeftover: (x) => `Sisa ${x} langsung berbunga sesuai suku bunga tabungan sejak hari pertama.`,
    subInitialCashExact: 'Pas untuk DP ditambah biaya awal pembelian, tanpa sisa.',
    subInitialCashAuto: (x) => `Otomatis: ${x} (DP ditambah biaya awal pembelian). Kelebihannya berbunga sesuai suku bunga tabungan.`,
    subInitialCashRTB: (x,y,z,n) => `Otomatis: ${x}. Bersama tabungan yang terkumpul, jumlah ini cukup untuk DP dan biaya awal sebesar ${z} ketika skenario Sewa Dulu membeli rumah di tahun ke-${n}.`,
    warnInitialCashRTB: (x,y,z,n) => `⚠️ Modal awal ${x} kurang ${y} dari kebutuhan skenario Sewa Dulu hari ini (${z}) agar bisa membeli di tahun ke-${n}.`,
    warnShortfall: (list) => `⚠️ Kas jadi minus di ${list}. Satu-satunya pinjaman di model ini adalah KPR, jadi naikkan anggaran atau modal awal, atau kosongkan keduanya agar dihitung otomatis.`,
    warnShortfallIO: (list) => `⚠️ Kas jadi minus di ${list}, saat pokok KPR bunga saja jatuh tempo. Naikkan anggaran atau modal awal agar ada tabungan untuk melunasinya.`,
    shortfallItem: (name, yr, amt) => `${name} sejak tahun ke-${yr} (paling rendah ${amt})`,
    nameOwn: 'Beli',
    warnInitialCashShort: (x,y,z) => `⚠️ Modal awal ${x} kurang ${y} dari DP ditambah biaya awal pembelian (${z}), jadi perbandingan tidak bisa dihitung.`,
    blockedTitle: 'Rencana ini kehabisan kas, jadi tidak dibandingkan.',
    blockedBody: (list) => `Kas jadi minus di ${list}. Satu-satunya pinjaman di model ini adalah KPR, jadi kekurangan kas tidak pernah ditutup dengan pinjaman: naikkan anggaran atau modal awal, atau kosongkan keduanya agar dihitung otomatis.`,
    blockedBodyIO: (list) => `Kas jadi minus di ${list}, saat pokok KPR bunga saja jatuh tempo. Isi anggaran atau modal awal yang cukup agar kamu bisa menabung untuk melunasinya.`,
    subRequiredCash: (x) => `Dibutuhkan: ${x} (DP ditambah biaya awal pembelian).`,
    warnBudgetLow: (x,y,z) => `⚠️ Anggaran (${x}/bln) di bawah biaya membeli (${y}/bln termasuk biaya rutin) maupun biaya menyewa (${z}/bln termasuk biaya rutin). Surplusnya jadi negatif dan kas bisa minus.`,
    cagrResult: (x) => `Kenaikan: ${x}%/thn, dipakai untuk Kenaikan harga properti ✓`,
    cagrNeedPoints: 'Isi minimal 2 pasang tahun dan harga yang valid.',
    cagrEndYearError: 'Tahun akhir harus setelah tahun awal.',
    /* table headers */
    thYear: 'Tahun',
    thRate: 'Bunga',
    thCashPosition: 'Posisi kas',
    thMortgagePosition: 'Posisi KPR',
    thFinancialPosition: 'Posisi keuangan',
    thBegCash: 'Kas awal',
    thAnnBudget: 'Anggaran tahunan',
    thPrincipalExp: 'Pokok dibayar',
    thInterestExp: 'Bunga dibayar',
    thOngoingExp: 'Biaya rutin',
    thInterestInc: 'Bunga tabungan',
    thSurplus: 'Surplus',
    thEndCash: 'Kas akhir',
    thPropValue: 'Nilai properti',
    thPrincipalLeft: 'Sisa pokok',
    thHouseEquity: 'Ekuitas rumah',
    thNetEquity: 'Kekayaan bersih',
    thAccumCost: 'Biaya kumulatif',
    thPhase: 'Fase',
    thTotalExp: 'Total pengeluaran',
    thRentExp: 'Biaya sewa',
    thPurchaseOutlay: 'Biaya pembelian',
    /* summary tile labels */
    tileNetEquity: 'Kekayaan bersih',
    tileAccumCost: 'Biaya kumulatif',
    tileHouseEquity: 'Ekuitas rumah',
    tileLiquidCash: 'Uang tunai',
    tileMonthlyMortgage: 'Cicilan KPR bulanan',
    tilePrincipalRemaining: 'Sisa pokok pinjaman',
    tileYearlyRent: 'Sewa tahunan',
    tilePropPriceAtBuy: 'Harga properti saat beli',
    /* phase labels */
    phaseRenting: 'Menyewa',
    phaseBought: 'Baru dibeli',
    phaseOwning: 'Memiliki',
    /* chart tooltip */
    chartTooltipYear: 'Tahun ',
    tabAssumptions: 'Asumsi',
    sectionSavings: 'Tabungan dan jangka waktu',
    unitPctYr: '%/thn',
    unitYrs: 'thn',
    perMoUnit: '/bln',
    labelDetail: 'Rincian',
    unitPctOfSale: '% harga jual',
    phCagrYear1: 'Tahun, mis. 2002',
    phCagrPrice1: 'Harga, mis. 175.000',
    phCagrYear2: 'Tahun, mis. 2025',
    phCagrPrice2: 'Harga, mis. 400.000',
    phCagrYear: 'Tahun, mis. 2020',
    phCagrPrice: 'Harga, mis. 450.000',
    kpiBreakevenNone: 'Belum breakeven dalam jangka waktu ini',
    kpiDiffSubYear: (n) => `Kekayaan bersih di tahun ke-${n}`,
    chartSub: 'Dalam nilai masa depan, tidak disesuaikan dengan inflasi.',
    chartSubToday: g => `Dalam nilai hari ini, dengan inflasi umum ${g} per tahun.`,
    axisYear: 'Tahun',
    axisNetEquity: 'Kekayaan bersih',
    axisCash: 'Uang tunai',
    axisCost: 'Biaya kumulatif',
    tableTitle: 'Arus kas per tahun',
    tableUnitNote: 'Angka tiap tahun, dalam nilai masa depan.',
    tableUnitNoteToday: 'Angka tiap tahun, dalam nilai hari ini: dibagi inflasi umum sampai akhir tahun itu.',
    exportNetEquity: 'Sewa vs Beli: kekayaan bersih dari waktu ke waktu',
    exportCash: 'Sewa vs Beli: uang tunai dari waktu ke waktu',
    exportCost: 'Sewa vs Beli: biaya kumulatif',
    exportDefault: 'Sewa vs Beli: perbandingan keuangan',
    nameRent: 'Sewa',
    nameRTB: 'Sewa Dulu',
    verdictOwn: (amt, yrs) => `Membeli unggul <span class="v-num">${amt}</span> dari menyewa setelah ${yrs} tahun.`,
    verdictRent: (amt, yrs) => `Menyewa dan menginvestasikan selisihnya unggul <span class="v-num">${amt}</span> dari membeli setelah ${yrs} tahun.`,
    verdictTie: (yrs) => `Membeli dan menyewa berakhir seimbang setelah ${yrs} tahun.`,
    verdictBreakeven: (be) => `Mulai tahun ke-${be}, membeli unggul untuk seterusnya.`,
    verdictNoBreakeven: (yrs) => `Dalam ${yrs} tahun, membeli belum unggul untuk seterusnya.`,
    verdictEquity: (own, rent, yrs) => `Kekayaan bersih di tahun ke-${yrs}: membeli ${own}, menyewa ${rent}, dalam nilai masa depan.`,
    verdictEquityToday: (own, rent, yrs) => `Kekayaan bersih di tahun ke-${yrs}: membeli ${own}, menyewa ${rent}, dalam nilai hari ini.`,
    verdictRTB: (val, yr) => `Sewa Dulu, Beli Kemudian (membeli setelah ${yr} tahun) berakhir di ${val}.`,
    assumesTitle: 'Asumsi yang dipakai',
  },
};
function T(key){ return LANG[lang][key] !== undefined ? LANG[lang][key] : (LANG.en[key] !== undefined ? LANG.en[key] : key); }

function applyLang(){
  document.querySelectorAll('[data-i18n]').forEach(el=>{
    const key = el.dataset.i18n;
    const val = LANG[lang][key];
    if(val === undefined || typeof val !== 'string') return;
    if(el.firstElementChild){
      /* The label carries a child of its own, a tip icon: translate the text
         beside it rather than replacing the lot. */
      const text = Array.prototype.find.call(el.childNodes, n => n.nodeType === 3);
      if(text) text.textContent = val + ' ';
      else el.insertBefore(document.createTextNode(val + ' '), el.firstChild);
      return;
    }
    el.textContent = val;
  });
  document.querySelectorAll('[data-i18n-opt]').forEach(el=>{
    const key = el.dataset.i18nOpt;
    const val = LANG[lang][key];
    if(val !== undefined) el.textContent = val;
  });
  /* the one string that carries markup of its own */
  const sensDiv = document.getElementById('sensitivityLinkDiv');
  if(sensDiv) sensDiv.innerHTML = T('sensitivityHtml');
  /* data-i18n-tip: update data-tip on tip-icons */
  document.querySelectorAll('[data-i18n-tip]').forEach(el=>{
    const key = el.dataset.i18nTip;
    const val = T(key);
    if(val) el.setAttribute('data-tip', val);
  });
  /* data-i18n-title: the native tooltip on a button whose label is a glyph */
  document.querySelectorAll('[data-i18n-title]').forEach(el=>{
    const key = el.dataset.i18nTitle;
    const val = T(key);
    if(val) el.setAttribute('title', val);
  });
  /* quick start label */
  const qsl = document.querySelector('[data-i18n="quickStartLabel"]');
  if(qsl){ qsl.textContent = T('quickStartLabel'); }
  /* CAGR show/hide button — preserve current show state */
  const cagrBtn = document.getElementById('cagrToolToggle');
  if(cagrBtn){
    const isShown = document.getElementById('cagrToolWrap')?.style.display !== 'none';
    cagrBtn.textContent = isShown ? T('btnHideTool') : T('btnShowTool');
  }
  /* placeholders */
  document.querySelectorAll('[data-i18n-ph]').forEach(el=>{
    const val = T(el.dataset.i18nPh);
    if(val && typeof val === 'string') el.setAttribute('placeholder', val);
  });
  /* switch tooltip text for data-tip-key elements based on language */
  if(window.RVO_APPLY_TIPS) RVO_APPLY_TIPS(tipTable());
}

// The tip table for the language on screen.
function tipTable(){
  return (lang === 'id' && window.RVO_TIPS_ID) ? RVO_TIPS_ID : (window.RVO_TIPS_EN || window.RVO_TIPS);
}

/* Tips on dependent fields follow the state of the control they hang off, so a
   mode switch reads as the mode you are in rather than as a list of both. Run
   from refreshLabels(), i.e. on every rerender. */
const TIP_VARIANTS = {
  mortgageMode:          () => S.mortgageMode,
  ownCostsMode:          () => S.ownCostsMode,
  rentCostsMode:         () => S.rentCostsMode,
  // The budget growth slider does nothing until a manual budget exists.
  monthlyBudgetIncrease: () => S.monthlyBudget > 0 ? 'manual' : 'auto'
};

function syncTipVariants(){
  Object.entries(TIP_VARIANTS).forEach(([key, read]) => {
    document.querySelectorAll('[data-tip-key="' + key + '"]').forEach(el =>
      el.setAttribute('data-tip-variant', read()));
  });
  if(window.RVO_APPLY_TIPS) RVO_APPLY_TIPS(tipTable());
}

/* ── DEFAULTS ── */
const DEFAULTS = {
  propertyPrice: 800000,
  downPaymentPct: 20,
  monthlyBudget: 0,
  riskFreeRate: 4.5,
  horizon: 30,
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
  rentAmount: 2800,
  rentFreq: 'monthly',
  rentInflation: 3.0,
  rentOngoingCost: 1200,
  rentOngoingCostFreq: 'yearly',
  rentOngoingCostType: 'dollar',
  rentOngoingInflation: 0,
  initialCash: 0,
  costInterestOnly: true,
  rtbEnabled: false,
  rtbBuyYear: 5,
  monthlyBudgetIncrease: 0,
  currencySymbol: '$',
  generalInflation: 2.5,
  mortgageMode: 'simple',
  ratePeriods: null,
  ownCostsMode: 'simple',
  rentCostsMode: 'simple',
  ownSetupCosts: null,
  ownOngoingCosts: null,
  rentOngoingCosts: null,
};

/* ── QUICK START ── every scenario lives in quickstart-data.js, which the
   Sensitivity tool and the assumptions page read too. */
const QS = window.RVO_QS;

let S = JSON.parse(JSON.stringify(DEFAULTS));
let persist = null; // mini cache handle (assigned at init)
let latestRows = [];
let cachedRtbRows = null;
let latestHasBand = false;
let activeTable = 'own';
let activeGraph = 'netEquity';
let chartInstance = null;
let currentCurrencySymbol = '$';

/* ── HELPERS ── */
const $ = id => document.getElementById(id);
const cssVar = n => getComputedStyle(document.body).getPropertyValue(n).trim();
function moneySymbol(){ return currentCurrencySymbol || '$'; }
/* Figures are written in the page's own format: 1,234.5 on the English page, 1.234,5 on the
   Indonesian one (SharedNum, shared-id.js). What is stored (the mini cache, a file, a link, the
   CSV) stays English. */
const loc = x => SharedNum.show(String(x));
function moneyWithSymbol(n, {minimumFractionDigits=0, maximumFractionDigits=0}={}){
  const abs = Math.abs(Number(n||0));
  return moneySymbol() + loc(abs.toLocaleString('en-AU', {minimumFractionDigits, maximumFractionDigits}));
}

function parseNum(val){
  if(typeof val==='number') return Number.isFinite(val) ? val : 0;
  const cleaned = SharedNum.typed(String(val ?? '')).replace(/,/g,'').replace(/[^\d.-]/g,'').trim();
  if(cleaned==='' || cleaned==='-' || cleaned==='.' || cleaned==='-.') return 0;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : 0;
}
function parseFloatSafe(val, fallback){
  const n = parseFloat(val);
  return isNaN(n) ? fallback : n;
}
function parseIntSafe(val, fallback){
  const n = parseInt(val);
  return isNaN(n) ? fallback : n;
}
function formatMoneyValue(val){
  const n = parseNum(val);
  if(!Number.isFinite(n)) return '';
  const isInt = Math.abs(n % 1) < 1e-9;
  return loc(n.toLocaleString('en-AU',{
    minimumFractionDigits:0,
    maximumFractionDigits:isInt ? 0 : 2
  }));
}
function formatMoneyInput(el){
  if(!el) return;
  const raw = String(el.value ?? '').trim();
  if(raw===''){ el.value=''; return; }
  el.value = formatMoneyValue(raw);
}
function syncMoneyInputs(){
  document.querySelectorAll('[data-money="true"]').forEach(formatMoneyInput);
}

const fmt = {
  currency(v, compact=false){
    const n=Number(v||0), abs=Math.abs(n), sign=n<0?'−':'';
    // compact is true for a card, a table or an axis (k, m, b; rb, jt, M in Indonesian) and 'words'
    // for an amount inside a sentence (the Indonesian page writes ribu, juta, miliar). English: the same.
    const words = compact === 'words' && lang === 'id';
    const mag = words ? {b:' miliar', m:' juta', k:' ribu'} : lang === 'id' ? {b:' M', m:' jt', k:' rb'} : {b:'b', m:'m', k:'k'};
    const f = (x, d) => { const t = x.toFixed(d); return loc(words ? String(+t) : t); };
    if(compact&&abs>=1e9) return sign+moneySymbol()+f(abs/1e9,2)+mag.b;
    if(compact&&abs>=1e6) return sign+moneySymbol()+f(abs/1e6,2)+mag.m;
    if(compact&&abs>=1e3) return sign+moneySymbol()+f(abs/1e3,0)+mag.k;
    return (n<0?'−':'')+moneyWithSymbol(Math.abs(n));
  },
  pct(v,d=2){ const n=Number(v||0); return loc((Math.abs(n)<=1?n*100:n).toFixed(d))+'%'; },
  num(v,d=0){ return loc(Number(v||0).toLocaleString('en-AU',{minimumFractionDigits:d,maximumFractionDigits:d})); },
};

/* The model itself lives in engine.js, shared with the Sensitivity page so
   the two can never disagree. These wrappers bind it to this page's state. */
const E = window.RVOEngine;
const toYearly = E.toYearly, toMonthly = E.toMonthly;
function getOwnRateNorm(){ return E.getRateNorm(S); }
function scheduleHasFloat(){ return E.scheduleHasFloat(S); }
function setupCostTotal(price){ return E.setupCostTotal(S, price); }
function ownOngoingYearlyAt(yr, propValue){ return E.ownOngoingYearlyAt(S, yr, propValue); }
function rentOngoingYearlyAt(yr, rentMonthly){ return E.rentOngoingYearlyAt(S, yr, rentMonthly); }
function computeModel(variant){ return E.computeModel(S, variant); }

/* ── TODAY'S MONEY ──
   The engine runs in the money of each year, the way the bank account will
   read. Show in today's money re-reads every figure at today's prices: it is
   divided by general inflation compounded to the end of its own year, a
   balance at that year end and a year's flows with the year they belong to,
   so every row of the table still adds up across. A running total
   (accumulated cost) is the sum of its own years each read that way, never
   the total divided once. Year 0 is today and never moves. Off, none of this
   runs and every figure is the engine's own.

     today(x in year y) = x / (1 + general inflation)^y

   Own and rent in the same year share a divisor, so which one is ahead, and
   the breakeven year, never change with the switch. */
const NOT_MONEY = new Set(['year', 'ownRateYr', 'rtbRateYr']);
const RUNNING = /AccumCost|AccumInterest|^cost(Own|Rent|RTB)/;
function showToday(){ return !!$('showReal').checked; }
function priceLevel(yr){ return Math.pow(1 + (S.generalInflation||0)/100, yr); }
function moneyName(){ return T(showToday() ? 'moneyToday' : 'moneyFuture'); }
// A rate as typed: fmt.pct reads anything at or under 1 as a fraction.
function pctText(v){ return loc(+(Number(v)||0).toFixed(2)) + '%'; }
function todayRows(rows){
  if(!rows) return rows;
  const last = {}, run = {};
  return rows.map(r=>{
    const d = priceLevel(r.year), o = {};
    Object.keys(r).forEach(k=>{
      const v = r[k];
      if(typeof v !== 'number' || NOT_MONEY.has(k)){ o[k] = v; return; }
      if(RUNNING.test(k)){
        run[k] = (run[k]||0) + (v - (k in last ? last[k] : 0)) / d;
        last[k] = v; o[k] = run[k];
        return;
      }
      o[k] = v / d;
    });
    return o;
  });
}
/* The repayment range in today's money: a level repayment shrinks year by
   year, so the range is taken over every in-term year and every rate path. */
function todayPayRange(list, key, from, to){
  let lo = Infinity, hi = -Infinity;
  list.forEach(rows=>(rows||[]).forEach(r=>{
    if(r.year < from || r.year > to) return;
    const p = (r[key]||0) / 12;
    if(p > 0){ const t = p / priceLevel(r.year); lo = Math.min(lo, t); hi = Math.max(hi, t); }
  }));
  return isFinite(lo) ? [lo, hi] : [0, 0];
}
/* The page's copy of a run: the engine's own, or every figure the results
   show re-read in today's money. What the reader typed (today's rent, the
   year-1 budget the warnings check) stays as typed. */
function shownState(state, paths){
  if(!showToday()) return state;
  const rows = todayRows(state.rows);
  const last = rows[rows.length-1];
  const o = Object.assign({}, state, {rows});
  o.summary = Object.assign({}, state.summary, {
    ownNetEquity: last.ownNetEquity, rentNetEquity: last.rentNetEquity,
    diff: last.ownNetEquity - last.rentNetEquity,
    ownPropValue: last.ownPropValue, ownHouseEquity: last.ownHouseEquity,
    ownCash: last.ownCash, rentCash: last.rentCash,
    ownAccumCost: last.ownAccumCost, rentAccumCost: last.rentAccumCost,
  });
  // A shortfall is named by its deepest point, which is a figure too.
  const short = (list, key) => {
    let year = null, worst = 0;
    (list||[]).forEach(r=>{ if(r[key] < -0.5){ if(year===null) year = r.year; worst = Math.min(worst, r[key]); } });
    return year===null ? null : {year, worst};
  };
  o.shortfalls = {own: short(rows, 'cashOwn'), rent: short(rows, 'cashRent'), rtb: null};
  const term = Math.min(S.mortgageTerm, S.horizon);
  [o.mPaymentMin, o.mPaymentMax] = todayPayRange(paths.map(p=>p.rows), 'ownMortgagePayment', 1, term);
  if(state.rtbRows){
    const b = S.rtbBuyYear;
    o.rtbRows = Object.assign({}, state.rtbRows, {
      rows: todayRows(state.rtbRows.rows),
      rtbPropValueAtBuy: state.rtbRows.rtbPropValueAtBuy / priceLevel(b),
    });
    o.shortfalls.rtb = short(o.rtbRows.rows, 'cashRTB');
    [o.rtbPaymentMin, o.rtbPaymentMax] = todayPayRange(paths.map(p=>p.rtbRows && p.rtbRows.rows), 'rtbMortgagePayment', b+1, Math.min(b + S.mortgageTerm, S.horizon));
  }
  return o;
}

/* The simple cost fields whose type picks money or a "%", and what that "%" is
   a share of. */
const COST_TYPES = [
  {amountId:'setupCost',       typeId:'setupCostType',       freqId:null,                  of:'price'},
  {amountId:'ownOngoingCost',  typeId:'ownOngoingCostType',  freqId:'ownOngoingCostFreq',  of:'price'},
  {amountId:'rentOngoingCost', typeId:'rentOngoingCostType', freqId:'rentOngoingCostFreq', of:'rent'},
];
// What a "%" cost is a share of, off the form as it stands, read the way
// readInputs reads it.
function formCostBase(of){
  const rent = $('rentAmount').value;
  return E.pctBase({
    propertyPrice: parseNum($('propertyPrice').value) || DEFAULTS.propertyPrice,
    rentAmount: String(rent).trim()==='' ? DEFAULTS.rentAmount : parseNum(rent),
    rentFreq: $('rentFreq').value,
  }, of);
}

/* ── READ INPUTS ── */
function readInputs(){
  COST_TYPES.forEach(c=>{ const sel = $(c.typeId); if(sel) sel.dataset.prev = sel.value; });
  S.propertyPrice   = Math.max(50000, parseNum($('propertyPrice').value)||DEFAULTS.propertyPrice);
  S.downPaymentPct  = parseFloatSafe($('downPaymentPct').value, DEFAULTS.downPaymentPct);
  S.monthlyBudget   = Math.max(0, parseNum($('monthlyBudget').value)||0);
  S.riskFreeRate    = parseFloatSafe($('riskFreeRate').value, DEFAULTS.riskFreeRate);
  S.horizon         = parseIntSafe($('horizon').value, DEFAULTS.horizon);
  S.mortgageType    = document.querySelector('input[name="mortgageType"]:checked')?.value||'pi';
  S.mortgageRate    = parseFloatSafe($('mortgageRate').value, DEFAULTS.mortgageRate);
  S.mortgageTerm    = parseIntSafe($('mortgageTerm').value, DEFAULTS.mortgageTerm);
  S.houseGrowth     = parseFloatSafe($('houseGrowth').value, DEFAULTS.houseGrowth);
  S.sellingCostPct  = Math.max(0, parseFloatSafe($('sellingCostPct').value, DEFAULTS.sellingCostPct));
  S.setupCost       = Math.max(0, parseNum($('setupCost').value)||0);
  S.setupCostType   = $('setupCostType').value;
  S.ownOngoingCost  = Math.max(0, parseNum($('ownOngoingCost').value)||0);
  S.ownOngoingCostFreq  = $('ownOngoingCostFreq').value;
  S.ownOngoingCostType  = $('ownOngoingCostType').value;
  // A rent of 0 is a real answer (living rent-free); only a blank field falls back
  S.rentAmount      = String($('rentAmount').value).trim()==='' ? DEFAULTS.rentAmount : Math.max(0, parseNum($('rentAmount').value));
  S.rentFreq        = $('rentFreq').value;
  S.rentInflation   = parseFloatSafe($('rentInflation').value, DEFAULTS.rentInflation);
  S.rentOngoingCost = Math.max(0, parseNum($('rentOngoingCost').value)||0);
  S.rentOngoingCostFreq = $('rentOngoingCostFreq').value;
  S.rentOngoingCostType = $('rentOngoingCostType').value;
  S.rentOngoingInflation = parseFloatSafe($('rentOngoingInflation').value, 0);
  S.ownOngoingInflation  = parseFloatSafe($('ownOngoingInflation').value, 0);
  S.initialCash     = Math.max(0, parseNum($('initialCash').value)||0);
  S.costInterestOnly = $('costInterestOnly').checked;
  S.rtbEnabled      = $('rtbEnabled').checked;
  S.rtbBuyYear      = parseIntSafe($('rtbBuyYear').value, DEFAULTS.rtbBuyYear);
  S.monthlyBudgetIncrease = parseFloatSafe($('monthlyBudgetIncrease').value, 0);
  S.currencySymbol  = $('currencySymbol').value || '$';
  // Read by nothing in the model: only Show in today's money uses it.
  S.generalInflation = Math.max(0, parseFloatSafe($('generalInflation').value, DEFAULTS.generalInflation));
  // Simple mode: always P&I, cost = interest only (their controls are hidden)
  if(S.mortgageMode !== 'detailed'){
    S.mortgageType = 'pi';
    S.costInterestOnly = true;
  } else {
    // Capture any in-progress edits to the rate schedule
    if(document.querySelector('#ratePeriodRows .rate-period-row')) readRatePeriodsFromDOM();
  }
  // Capture any in-progress edits to detailed cost item lists
  if(S.ownCostsMode==='detailed'){
    if(document.querySelector('#ownSetupCostRows .cost-item-row'))   readCostItemsFromDOM('ownSetup');
    if(document.querySelector('#ownOngoingCostRows .cost-item-row')) readCostItemsFromDOM('ownOngoing');
  }
  if(S.rentCostsMode==='detailed'){
    if(document.querySelector('#rentOngoingCostRows .cost-item-row')) readCostItemsFromDOM('rentOngoing');
  }
  currentCurrencySymbol = S.currencySymbol;
  updateCurrencyPrefixes();
}

function updateCurrencyPrefixes(){
  const sym = moneySymbol();
  ['initialCashPrefix','monthlyBudgetPrefix','propertyPricePrefix','setupCostPrefix','ownOngoingCostPrefix','rentAmountPrefix','rentOngoingCostPrefix'].forEach(id=>{
    const el = $(id);
    if(el) el.textContent = sym;
  });
  // Simple-mode cost fields: the unit follows the field's $/% selector —
  // the currency symbol leads the number, "%" trails it
  [['setupCostPrefix','setupCostType'],['ownOngoingCostPrefix','ownOngoingCostType'],['rentOngoingCostPrefix','rentOngoingCostType']].forEach(([pid,tid])=>{
    const el = $(pid), type = $(tid);
    if(el && type) setCostUnit(el.closest('.affix-wrap'), type.value==='pct', sym);
  });
  // Dynamic cost-item rows: same rule, keyed off each row's basis select
  document.querySelectorAll('.cost-item-row').forEach(row=>{
    const basis = row.querySelector('.ci-basis')?.value;
    setCostUnit(row.querySelector('.affix-wrap'), basis==='pct', sym);
  });
}

function setCostUnit(wrap, isPct, sym){
  SharedFmt.setAffix(wrap, isPct ? '' : sym, isPct ? '%' : '');
}

function refreshLabels(){
  syncTipVariants();
  const dp = S.propertyPrice * S.downPaymentPct/100;
  /* Every readout carries its unit, so the slider's own ends (drawn by
     SharedSlider from the same text) and the figure agree. */
  const pctYr = v => loc(v.toFixed(2))+T('unitPctYr');
  $('downPaymentPctVal').textContent = loc(S.downPaymentPct)+T('unitPctOfPrice');
  $('downPaymentDollar').textContent = fmt.currency(dp);
  $('riskFreeRateVal').textContent   = pctYr(S.riskFreeRate);
  $('horizonVal').textContent        = S.horizon+T('yrsSuffix');
  if(S.mortgageMode === 'detailed') syncRatePeriodLabels();
  $('houseGrowthVal').textContent         = pctYr(S.houseGrowth);
  $('sellingCostPctVal').textContent      = loc(S.sellingCostPct.toFixed(2))+T('unitPctOfSale');
  $('rentInflationVal').textContent       = pctYr(S.rentInflation);
  $('ownOngoingInflationVal').textContent = pctYr(S.ownOngoingInflation);
  $('rentOngoingInflationVal').textContent= pctYr(S.rentOngoingInflation);
  $('generalInflationVal').textContent    = pctYr(S.generalInflation);
  // What the rate does to the reader's own home: in today's money the price
  // never moves on screen, so the rate reads as inert until a figure is named.
  $('helpGeneralInflation').textContent = S.generalInflation > 0
    ? T('helpGeneralInflation')(fmt.currency(S.propertyPrice), fmt.currency(S.propertyPrice * priceLevel(S.horizon)), S.horizon)
    : T('helpGeneralInflationZero');
  // Show inflation sliders only for fixed-$ mode
  $('ownOngoingInflationRow').style.display  = S.ownOngoingCostType==='dollar' ? '' : 'none';
  $('rentOngoingInflationRow').style.display = S.rentOngoingCostType==='dollar' ? '' : 'none';

  // RTB slider — clamp max to horizon-1
  const rtbSlider = $('rtbBuyYear');
  const maxRtb = Math.max(1, S.horizon - 1);
  if(parseInt(rtbSlider.max) !== maxRtb){ rtbSlider.max = maxRtb; }
  if(S.rtbBuyYear > maxRtb){ S.rtbBuyYear = maxRtb; rtbSlider.value = maxRtb; }
  $('rtbBuyYearVal').textContent = S.rtbBuyYear+T('yrsSuffix');

  const rentMonthly = toMonthly(S.rentAmount, S.rentFreq);
  $('rentMonthlyDisplay').textContent = fmt.currency(rentMonthly)+T('perMo');

  // Show/hide budget increase row only when budget is manually set
  const budgetSet = S.monthlyBudget > 0;
  $('budgetIncreaseRow').style.display = budgetSet ? 'block' : 'none';
  $('monthlyBudgetIncreaseVal').textContent = pctYr(S.monthlyBudgetIncrease);
  if(budgetSet){
    $('budgetIncreaseBase').textContent = fmt.currency(S.monthlyBudget)+T('perMo');
  }

  // Initial cash: the engine's own figures, so this note and the model agree
  const plan = E.initialCashPlan(S);
  const required = plan.requiredNow;
  const cashWarn = $('initialCashWarn');
  const cashSub  = $('initialCashSub');
  if(S.initialCash > 0){
    const leftover = S.initialCash - required;
    const rtbShort = S.rtbEnabled ? plan.rtbRequiredNow - S.initialCash : 0;
    if(leftover < 0){
      cashWarn.style.display='block';
      cashWarn.textContent=T('warnInitialCashShort')(fmt.currency(S.initialCash), fmt.currency(-leftover), fmt.currency(required));
      cashSub.textContent = T('subRequiredCash')(fmt.currency(required));
    } else if(rtbShort > 0.5){
      cashWarn.style.display='block';
      cashWarn.textContent=T('warnInitialCashRTB')(fmt.currency(S.initialCash), fmt.currency(rtbShort), fmt.currency(plan.rtbRequiredNow), S.rtbBuyYear);
      cashSub.textContent = T('subInitialCashLeftover')(fmt.currency(leftover));
    } else {
      cashWarn.style.display='none';
      cashSub.textContent = leftover > 0
        ? T('subInitialCashLeftover')(fmt.currency(leftover))
        : T('subInitialCashExact');
    }
  } else {
    cashWarn.style.display='none';
    if(S.rtbEnabled){
      cashSub.textContent = T('subInitialCashRTB')(fmt.currency(plan.autoInitialCash), fmt.currency(required), fmt.currency(plan.rtbFutureCost), S.rtbBuyYear);
    } else {
      cashSub.textContent = T('subInitialCashAuto')(fmt.currency(plan.autoInitialCash));
    }
  }
}

/* ── MODEL ── */
/* ── CHART ── */
/* The key shows each line as the chart strokes it: a solid line for rent and
   own, and for rent-then-buy the dashed line that changes colour at the year
   of purchase. The shaded min–max band, when a floating rate puts one on the
   chart, gets an entry of its own rather than going unexplained. */
/* The one mark a series is keyed by. The rent-then-buy swatch is the line in
   miniature: it changes colour at the marked year of purchase, exactly as the
   chart does — something no single dataset property can state, so it is said
   here once and pinned to the dataset, and the key and the hover card both
   read it from there. */
function seriesSpec(s){
  const isRTB = s.key && s.key.includes('RTB');
  return isRTB
    ? {colors:[cssVar('--line-rtb-rent'), cssVar('--line-rtb-own')], width:2.5, dash:[6,4],
       point:{shape:'circle', fill:cssVar('--line-rtb-own'), stroke:'#fff', width:1.5, radius:3}}
    : {color:cssVar(s.colorVar), width:2.5};
}

function buildLegend(series, hasBand){
  const el = $('chartLegend');
  el.innerHTML = '';
  series.forEach(s=>{
    const d = document.createElement('div');
    d.className='legend-item';
    SharedLegend.attach(d, seriesSpec(s), s.label);
    el.appendChild(d);
  });
  if(hasBand){
    const b = document.createElement('div');
    b.className='legend-item';
    SharedLegend.attach(b, {type:'area', fill:cssVar('--line-a')+'30', fill2:cssVar('--gold')+'30'}, T('seriesRateBand'));
    el.appendChild(b);
  }
}

function getGraphSeries(){
  const haRTB = S.rtbEnabled;
  if(activeGraph==='netEquity'){
    const s = [
      {key:'netEquityOwn',  colorVar:'--line-a', label:T('seriesOwnNetEquity')},
      {key:'netEquityRent', colorVar:'--gold', label:T('seriesRentNetEquity')},
    ];
    if(haRTB) s.push({key:'netEquityRTB', colorVar:'--line-c', label:T('seriesRTBNetEquity')});
    return s;
  }
  if(activeGraph==='cash'){
    const s = [
      {key:'cashOwn',  colorVar:'--line-a', label:T('seriesOwnCash')},
      {key:'cashRent', colorVar:'--gold', label:T('seriesRentCash')},
    ];
    if(haRTB) s.push({key:'cashRTB', colorVar:'--line-c', label:T('seriesRTBCash')});
    return s;
  }
  const s = [
    {key:'costOwn',  colorVar:'--line-a', label:T('seriesOwnCost')},
    {key:'costRent', colorVar:'--gold', label:T('seriesRentCost')},
  ];
  if(haRTB) s.push({key:'costRTB', colorVar:'--line-c', label:T('seriesRTBCost')});
  return s;
}

function renderChart(rows){
  const series = getGraphSeries();
  buildLegend(series, !!latestHasBand);
  const sym = $('currencySymbol').value || '$';
  const yAxisTitle = `${T(activeGraph==='netEquity' ? 'axisNetEquity' : activeGraph==='cash' ? 'axisCash' : 'axisCost')} (${sym}, ${moneyName()})`;
  // Use integer year numbers for labels — must be plain numbers, not strings
  const labels   = rows.map(r=> (typeof r.year === 'number' && isFinite(r.year)) ? r.year : 0);
  const rtbBuyYearIdx = S.rtbEnabled ? labels.indexOf(S.rtbBuyYear) : -1;
  const datasets = series.map(s=>{
    const isRTB = s.key && s.key.includes('RTB');
    const pointRadii = rows.map((r, i) => {
      if(isRTB && i === rtbBuyYearIdx && rtbBuyYearIdx >= 0) return 5;
      return 0;
    });
    if(isRTB){
      const buyIdx = rtbBuyYearIdx;
      return {
        label: s.label,
        data: rows.map(r=>r[s.key]??0),
        borderColor: cssVar('--line-rtb-own'),
        backgroundColor: cssVar('--line-rtb-own')+'22',
        borderWidth: 2.5,
        borderDash: [6, 4],
        pointRadius: pointRadii,
        pointHoverRadius: 6,
        pointBackgroundColor: rows.map((r,i)=> i < buyIdx ? cssVar('--line-rtb-rent') : cssVar('--line-rtb-own')),
        pointBorderColor: '#fff',
        pointBorderWidth: 2,
        tension: 0.3, cubicInterpolationMode:'monotone',
        fill: false,
        segment: {
          borderColor: ctx => ctx.p0DataIndex < buyIdx
            ? cssVar('--line-rtb-rent')
            : cssVar('--line-rtb-own'),
          borderDash: () => [6, 4],
        },
      };
    }
    return {
      label: s.label,
      data: rows.map(r=>r[s.key]??0),
      borderColor: cssVar(s.colorVar),
      backgroundColor: cssVar(s.colorVar)+'22',
      borderWidth:2.5,
      pointRadius: pointRadii,
      pointHoverRadius: 6,
      pointBackgroundColor: undefined,
      pointBorderColor: undefined,
      pointBorderWidth: 0,
      tension:0.3, cubicInterpolationMode:'monotone', fill:false,
    };
  });
  datasets.forEach((d,i)=>{ d.rvoKey = series[i].key; d.legendSpec = seriesSpec(series[i]); });

  // Floating-rate band: shaded min–max range per series (appended last so it draws
  // beneath the lines — Chart.js paints datasets from last to first).
  if(latestHasBand){
    series.forEach(s=>{
      const loKey = s.key+'Low', hiKey = s.key+'High';
      if(!rows.some(r=> r[loKey]!==undefined && r[hiKey]!==undefined)) return;
      const maxDiff = rows.reduce((mx,r)=>Math.max(mx, Math.abs((r[hiKey]??0)-(r[loKey]??0))), 0);
      if(maxDiff <= 0.5) return;
      const color = (s.key && s.key.includes('RTB')) ? cssVar('--line-rtb-own') : cssVar(s.colorVar);
      datasets.push({
        label: s.label+' (band)',
        data: rows.map(r=>r[hiKey]??0),
        borderColor:'transparent', backgroundColor:'transparent',
        pointRadius:0, pointHoverRadius:0, borderWidth:0,
        tension:0.3, cubicInterpolationMode:'monotone', fill:false, isBand:true,
      });
      datasets.push({
        label: s.label+' (band)',
        data: rows.map(r=>r[loKey]??0),
        borderColor:'transparent', backgroundColor: color+'30',
        pointRadius:0, pointHoverRadius:0, borderWidth:0,
        tension:0.3, cubicInterpolationMode:'monotone', fill:'-1', isBand:true,
      });
    });
  }

  // Callback references chart's own live labels — avoids stale closure on update
  const xTickCallback = function(val, i){
    const lbl = this.chart.data.labels[i];
    return (lbl !== undefined && lbl !== null) ? `Yr ${lbl}` : '';
  };

  const g=cssVar('--chart-grid'), m=cssVar('--chart-text'), t=cssVar('--text');
  const cfg = {
    type:'line', data:{labels,datasets},
    options:{
      responsive:true, maintainAspectRatio:false, animation:{duration:200},
      interaction:{mode:'index',intersect:false},
      plugins:{
        legend:{display:false},
        tooltip:SharedChartTip.options({
          filter: item => !item.dataset.isBand,
          callbacks:{
            title: ctx=>`${T('chartTooltipYear')}${ctx[0].label}`,
            label: ctx=>{
              let txt = `  ${ctx.dataset.label}: ${fmt.currency(ctx.parsed.y,true)}`;
              const k = ctx.dataset.rvoKey;
              if(k && latestHasBand){
                const row = latestRows[ctx.dataIndex];
                if(row && row[k+'Low']!==undefined && row[k+'High']!==undefined && Math.abs(row[k+'High']-row[k+'Low'])>0.5){
                  const a = Math.min(row[k+'Low'], row[k+'High']);
                  const b = Math.max(row[k+'Low'], row[k+'High']);
                  txt += ` (${fmt.currency(a,true)} – ${fmt.currency(b,true)})`;
                }
              }
              return txt;
            },
          },
          backgroundColor:cssVar('--panel')||'#162033',
          titleColor:t, bodyColor:m, borderColor:cssVar('--border'), borderWidth:1, padding:10,
        }),
        /* The shared gesture block: a pan cannot leave the years modelled,
           and the pinch has a floor, so the chart can never be zoomed past
           the data it holds (SharedZoom, shared.js). */
        zoom:SharedZoom.options({min:0,max:Math.max(0,labels.length-1),points:labels.length}),
        /* ...and the y axis follows the x window. Net equity at year 30 is
           an order of magnitude above year 3, so without this a zoom into
           the early years draws them as a flat smear along the axis. Zero
           stays on the scale: every series here is read against it. */
        sharedYFit:{auto:{axes:['y'],includeZero:true}},
      },
      scales:{
        x:{title:{display:true,text:T('axisYear'),color:m,font:{family:"'DM Mono', monospace",size:11}},ticks:{color:m,maxTicksLimit:12,font:{family:"'DM Mono', monospace",size:11},callback:xTickCallback},grid:{color:g}},
        y:{title:{display:true,text:yAxisTitle,color:m,font:{family:"'DM Mono', monospace",size:11}},ticks:{color:m,font:{family:"'DM Mono', monospace",size:11},callback:v=>fmt.currency(v,true)},grid:{color:g}},
      },
    },
  };

  if(chartInstance){
    // New data means a new view: a window left by a pan or a pinch is dropped.
    SharedZoom.resetView(chartInstance);
    chartInstance.data.labels=labels;
    chartInstance.data.datasets=datasets;
    chartInstance.options.scales.x.ticks.color=m;
    chartInstance.options.scales.x.ticks.callback=xTickCallback;
    chartInstance.options.scales.x.grid.color=g;
    chartInstance.options.scales.x.title.color=m;
    chartInstance.options.scales.y.ticks.color=m;
    chartInstance.options.scales.y.grid.color=g;
    chartInstance.options.scales.y.title.color=m;
    chartInstance.options.scales.y.title.text=yAxisTitle;
    chartInstance.options.plugins.tooltip.backgroundColor=cssVar('--panel')||'#162033';
    chartInstance.options.plugins.tooltip.titleColor=t;
    chartInstance.options.plugins.tooltip.bodyColor=m;
    chartInstance.options.plugins.tooltip.borderColor=cssVar('--border');
    // The limits travel with the data: a different horizon means a different
    // extent to pan across.
    chartInstance.options.plugins.zoom=cfg.options.plugins.zoom;
    chartInstance.update('none');
  } else {
    chartInstance = new Chart($('chartCanvas'), {...cfg, plugins:[SharedZoom.plugin]});
  }
}

/* ── KPIs ── */
function updateKPIs(state){
  const {breakeven,summary,rows,mPayment,monthlyBudget,rentMonthly0,initialCashUsed,ownCashStart,renterStartCapital} = state;
  $('kpiInitialCash').textContent = fmt.currency(initialCashUsed, true);
  const monthlyBudgets = (rows||[]).slice(1).map(r=>Number(r.yearlyBudget||0)).filter(v=>Number.isFinite(v) && v>0);
  if(monthlyBudgets.length){
    const minBudget = Math.min(...monthlyBudgets);
    const maxBudget = Math.max(...monthlyBudgets);
    $('kpiBudgetRange').textContent = (maxBudget - minBudget) > 0.5
      ? `${fmt.currency(minBudget, true)}–${fmt.currency(maxBudget, true)}`
      : fmt.currency(minBudget, true);
  } else {
    $('kpiBudgetRange').textContent = '—';
  }
  $('kpiBreakeven').textContent = breakeven ? T('kpiBreakevenYear')+breakeven : '—';
  /* Own and rent are two fair options, not a good and a bad one, so the
     figures wear the option's own line colour (blue own, gold rent) rather
     than the gain / loss pair. */
  $('kpiBreakeven').style.color = breakeven ? cssVar('--line-a') : cssVar('--muted');
  const beSub = $('kpiBreakeven').parentElement.querySelector('.sub');
  if(beSub) beSub.textContent = breakeven ? T('kpiBreakevenSub') : T('kpiBreakevenNone');
  const diff = summary.diff;
  $('kpiDiff').textContent = (diff>=0?'+':'')+fmt.currency(diff, true);
  $('kpiDiff').style.color = Math.abs(diff) < 0.5 ? cssVar('--text') : diff>0 ? cssVar('--line-a') : cssVar('--gold');
  $('kpiDiffSub').textContent = T('kpiDiffSubYear')(S.horizon);
  renderVerdict(state);

  const warn = $('warningBanner');
  const msgs = [];
  if(S.monthlyBudget > 0){
    // Year-1 ongoing costs for warning purposes
    const ownOngoingWarn  = ownOngoingYearlyAt(1, S.propertyPrice)/12;
    const rentOngoingWarn = rentOngoingYearlyAt(1, rentMonthly0)/12;
    const ownTotalWarn  = mPayment + ownOngoingWarn;
    const rentTotalWarn = rentMonthly0 + rentOngoingWarn;
    if(monthlyBudget < ownTotalWarn && monthlyBudget < rentTotalWarn){
      msgs.push(T('warnBudgetLow')(fmt.currency(monthlyBudget), fmt.currency(ownTotalWarn,'words'), fmt.currency(rentTotalWarn,'words')));
    }
  }
  // Any scenario whose cash goes below zero on any rate path: the model does
  // not borrow beyond the mortgage, so say so rather than hide it
  const sf = shortfallText(state);
  if(sf) msgs.push(T(sf.auto ? 'warnShortfallIO' : 'warnShortfall')(sf.list));
  warn.style.display = msgs.length ? 'block' : 'none';
  warn.textContent = msgs.join(' ');
}

/* Which scenarios run out of cash, and where, in words; null when none does.
   With the automatic budget and cash only an interest-only balance falling
   due can do it: they cover repayments, not the lump sum at the term's end. */
function shortfallText(state){
  const sf = state.shortfalls || {};
  const items = [['own','nameOwn'],['rent','nameRent'],['rtb','nameRTB']]
    .filter(([k])=>sf[k])
    .map(([k,nm])=>T('shortfallItem')(T(nm), sf[k].year, fmt.currency(sf[k].worst,'words')));
  if(!items.length) return null;
  return {list: items.join(', '), auto: !(S.monthlyBudget > 0) && !(S.initialCash > 0)};
}

/* A plan that runs out of cash is never compared. The mortgage is the only
   borrowing in the model, so a balance below zero would be a loan at the
   risk-free rate that nobody offers, and it would cancel out of the answer.
   The answer card says why and what to change; the figures stay hidden until
   the plan is funded. The automatic budget and cash always are, except for an
   interest-only balance falling due. */
function renderBlocked(state){
  const sf = shortfallText(state);
  $('mainResults').classList.toggle('rvo-blocked', !!sf);
  if(!sf) return false;
  SharedVerdict.set('verdict', {tone:'warn', title:T('blockedTitle'), body:T(sf.auto ? 'blockedBodyIO' : 'blockedBody')(sf.list)});
  return true;
}

/* ── VERDICT ──
   The whole answer in one sentence, above the cards: which option ends
   ahead, by how much, after how long, and when owning pulls ahead. A fair
   comparison, so the banner is neutral rather than good or bad. */
function renderVerdict(state){
  const {summary, breakeven} = state;
  const yrs = S.horizon, diff = summary.diff;
  let title;
  if(Math.abs(diff) < 0.5) title = T('verdictTie')(yrs);
  else if(diff > 0) title = T('verdictOwn')(fmt.currency(diff,'words'), yrs);
  else title = T('verdictRent')(fmt.currency(-diff,'words'), yrs);
  const body = [breakeven ? T('verdictBreakeven')(breakeven) : T('verdictNoBreakeven')(yrs),
                T(showToday() ? 'verdictEquityToday' : 'verdictEquity')(fmt.currency(summary.ownNetEquity,'words'), fmt.currency(summary.rentNetEquity,'words'), yrs)];
  if(S.rtbEnabled && state.rtbRows && state.rtbRows.rows && state.rtbRows.rows.length){
    const last = state.rtbRows.rows[state.rtbRows.rows.length-1];
    body.push(T('verdictRTB')(fmt.currency(last.rtbNetEquity,'words'), S.rtbBuyYear));
  }
  SharedVerdict.set('verdict', {tone:'', title, body: body.join(' ')});
}

/* ── WHAT THIS ASSUMES ──
   Built from this plan: every line names the figure that drives it, and a
   feature left off (Rent-Then-Buy, a cost left at zero) says nothing. */
function renderAssumptions(state){
  const id = lang === 'id';
  const L = (en, idText) => id ? idText : en;
  const m = v => fmt.currency(v);
  const pc = v => loc(+(Number(v)||0).toFixed(2)) + '%';
  const yrs = S.horizon;
  const perMo = T('perMo');
  const items = [];

  if(S.monthlyBudget > 0){
    const g = S.monthlyBudgetIncrease;
    items.push(L(
      `<strong>Your ${m(S.monthlyBudget)}${perMo} housing budget pays each scenario's costs</strong>${g ? ', rising ' + pc(g) + ' a year' : ''}, and whatever is left over is saved.`,
      `<strong>Anggaran perumahan ${m(S.monthlyBudget)}${perMo} membayar biaya tiap skenario</strong>${g ? ', naik ' + pc(g) + ' per tahun' : ''}, dan sisanya ditabung.`));
  } else {
    items.push(L(
      `<strong>With no budget entered, it is the dearest scenario's cost each year</strong> (${m(state.monthlyBudget)}${perMo} in year 1), and whatever the others leave over is saved.`,
      `<strong>Tanpa anggaran yang diisi, anggarannya mengikuti biaya skenario termahal tiap tahun</strong> (${m(state.monthlyBudget)}${perMo} di tahun 1), dan sisa skenario lain ditabung.`));
  }
  items.push(S.initialCash > 0
    ? L(`<strong>Every scenario starts with your ${m(S.initialCash)} of cash.</strong>`,
        `<strong>Setiap skenario dimulai dengan kasmu sebesar ${m(S.initialCash)}.</strong>`)
    : L(`<strong>With no starting cash entered, every scenario starts with ${m(state.initialCashUsed)},</strong> enough for what each one needs up front.`,
        `<strong>Tanpa modal awal yang diisi, setiap skenario mulai dengan ${m(state.initialCashUsed)},</strong> cukup untuk kebutuhan awal masing-masing.`));
  items.push(L(
    `<strong>Savings earn ${pc(S.riskFreeRate)} a year,</strong> compounded monthly and untaxed, in every scenario.`,
    `<strong>Tabungan menghasilkan ${pc(S.riskFreeRate)} per tahun,</strong> berbunga majemuk bulanan, tanpa pajak, di setiap skenario.`));

  const rentPart = state.rentMonthly0 > 0
    ? L(`rent rises ${pc(S.rentInflation)} a year from ${m(state.rentMonthly0)}${perMo}`, `sewa naik ${pc(S.rentInflation)} per tahun dari ${m(state.rentMonthly0)}${perMo}`)
    : L('renting costs no rent', 'menyewa tanpa biaya sewa');
  items.push(L(
    `<strong>The home grows ${pc(S.houseGrowth)} a year,</strong> to ${fmt.currency(state.summary.ownPropValue,'words')} by year ${yrs}, and ${rentPart}.`,
    `<strong>Nilai rumah naik ${pc(S.houseGrowth)} per tahun,</strong> menjadi ${fmt.currency(state.summary.ownPropValue,'words')} di tahun ${yrs}, dan ${rentPart}.`));
  // Which money the page is in, named with the rate that makes it so.
  const g = S.generalInflation;
  items.push(showToday()
    ? (g > 0
      ? L(`<strong>Figures are in today's money, with prices rising ${pc(g)} a year.</strong> Each year's are divided by that general inflation up to the end of the year, so the home's ${fmt.currency(state.summary.ownPropValue,'words')} is what it would buy today. The amounts you enter are today's prices.`,
          `<strong>Angka dalam nilai hari ini, dengan harga naik ${pc(g)} per tahun.</strong> Angka tiap tahun dibagi inflasi umum itu sampai akhir tahunnya, jadi nilai rumah ${fmt.currency(state.summary.ownPropValue,'words')} adalah daya belinya hari ini. Angka yang kamu isi dianggap sebagai harga hari ini.`)
      : L(`<strong>Figures are in today's money, with prices held still,</strong> so they read the same as the money of each year.`,
          `<strong>Angka dalam nilai hari ini, dengan harga tetap,</strong> jadi sama dengan nilai uang tiap tahun.`))
    : L(`<strong>Figures are in future's money,</strong> as the bank account will read them${g > 0 ? `. With prices rising ${pc(g)} a year, ${fmt.currency(100)} in year ${yrs} buys what ${fmt.currency(100/priceLevel(yrs))} does today` : ''}.`,
        `<strong>Angka dalam nilai masa depan,</strong> seperti yang akan tertera di rekening${g > 0 ? `. Dengan harga naik ${pc(g)} per tahun, ${fmt.currency(100)} di tahun ke-${yrs} setara ${fmt.currency(100/priceLevel(yrs))} hari ini` : ''}.`));

  const loan = S.propertyPrice * (1 - S.downPaymentPct/100);
  if(S.mortgageMode !== 'detailed'){
    items.push(L(
      `<strong>The ${m(loan)} loan is at a fixed ${pc(S.mortgageRate)},</strong> principal and interest over ${S.mortgageTerm} years. Accumulated cost counts the interest, not the principal repaid.`,
      `<strong>Pinjaman ${m(loan)} dengan bunga fixed ${pc(S.mortgageRate)},</strong> pokok dan bunga selama ${S.mortgageTerm} tahun. Biaya kumulatif menghitung bunganya, bukan pokok yang dilunasi.`));
  } else {
    const norm = getOwnRateNorm();
    const band = p => p.max - p.min > 1e-9 ? pc(p.min) + L(' to ', ' sampai ') + pc(p.max) + ' floating' : pc(p.min) + ' fixed';
    const sched = norm.map(p => band(p) + L(' to year ', ' sampai tahun ') + p.to).join(', ');
    const io = S.mortgageType === 'io';
    let txt = L(
      `<strong>The ${m(loan)} loan is ${io ? 'interest only' : 'principal and interest'} over ${S.mortgageTerm} years:</strong> ${sched}.`,
      `<strong>Pinjaman ${m(loan)} ${io ? 'bunga saja' : 'pokok dan bunga'} selama ${S.mortgageTerm} tahun:</strong> ${sched}.`);
    if(scheduleHasFloat()) txt += L(' Floating periods run at the middle of their range; the band shows the low and high.',
      ' Periode floating memakai nilai tengah rentangnya; pita di grafik menunjukkan batas bawah dan atasnya.');
    if(norm.length > 1 && !io) txt += L(' Each rate change re-spreads the balance over the term left.', ' Setiap perubahan bunga menghitung ulang cicilan atas sisa pokok dan sisa tenor.');
    if(io && S.mortgageTerm <= yrs) txt += L(' The whole balance falls due in year ' + S.mortgageTerm + ', paid from cash.', ' Seluruh pokok jatuh tempo di tahun ' + S.mortgageTerm + ', dibayar dari kas.');
    txt += S.costInterestOnly
      ? L(' Accumulated cost counts the interest, not the principal repaid.', ' Biaya kumulatif menghitung bunga, bukan pokok yang dilunasi.')
      : L(' Accumulated cost counts the whole repayment.', ' Biaya kumulatif menghitung seluruh cicilan.');
    items.push(txt);
  }

  // Ongoing costs: only a cost the reader entered, with how it grows.
  const costLine = (list, yr1, who, pctOf) => {
    const on = list.filter(it => Number(it.amount) > 0);
    if(!on.length) return null;
    if(on.length === 1){
      const it = on[0];
      if(it.basis === 'pct') return L(
        `<strong>${who.en} ${pc(it.amount)} of ${pctOf.en} a year</strong> (${m(yr1)} in year 1), so the cost grows with it.`,
        `<strong>${who.id} ${pc(it.amount)} dari ${pctOf.id} per tahun</strong> (${m(yr1)} di tahun 1), sehingga ikut naik bersamanya.`);
      const g = Number(it.inflation)||0;
      return L(
        `<strong>${who.en} ${m(yr1)} a year,</strong> ${g ? 'rising ' + pc(g) + ' a year' : 'flat, with no inflation applied'}.`,
        `<strong>${who.id} ${m(yr1)} per tahun,</strong> ${g ? 'naik ' + pc(g) + ' per tahun' : 'tetap, tanpa inflasi'}.`);
    }
    const notes = [];
    if(on.some(it => it.basis === 'pct')) notes.push(L('the % items follow ' + pctOf.en, 'pos persentase mengikuti ' + pctOf.id));
    const cash = on.filter(it => it.basis !== 'pct');
    if(cash.length){
      const rates = [...new Set(cash.map(it => Number(it.inflation)||0))];
      notes.push(rates.length > 1 ? L('the money items rise at their own rates', 'setiap pos biaya naik sesuai persentasenya masing-masing')
        : rates[0] ? L('the money items rise ' + pc(rates[0]) + ' a year', 'pos berjumlah tetap naik ' + pc(rates[0]) + ' per tahun')
        : L('the money items stay flat, with no inflation', 'setiap pos biaya tetap, tanpa inflasi'));
    }
    return L(
      `<strong>${who.en} ${m(yr1)} in year 1</strong> across ${on.length} items: ${notes.join('; ')}.`,
      `<strong>${who.id} ${m(yr1)} di tahun 1</strong> dari ${on.length} pos: ${notes.join('; ')}.`);
  };
  const ownLine = costLine(
    S.ownCostsMode==='detailed' && Array.isArray(S.ownOngoingCosts) && S.ownOngoingCosts.length ? S.ownOngoingCosts
      : [{amount:S.ownOngoingCost, basis:S.ownOngoingCostType==='pct' ? 'pct' : S.ownOngoingCostFreq, inflation:S.ownOngoingInflation}],
    ownOngoingYearlyAt(1, S.propertyPrice), {en: 'Owning costs', id: 'Biaya memiliki'}, {en: "the home's value", id: 'nilai rumah'});
  if(ownLine) items.push(ownLine);
  const rentLine = costLine(
    S.rentCostsMode==='detailed' && Array.isArray(S.rentOngoingCosts) && S.rentOngoingCosts.length ? S.rentOngoingCosts
      : [{amount:S.rentOngoingCost, basis:S.rentOngoingCostType==='pct' ? 'pct' : S.rentOngoingCostFreq, inflation:S.rentOngoingInflation}],
    rentOngoingYearlyAt(1, state.rentMonthly0), {en: 'Renting costs, on top of rent,', id: 'Biaya menyewa, di luar sewa,'}, {en: 'the rent', id: 'sewa'});
  if(rentLine) items.push(rentLine);

  if(S.rtbEnabled && state.rtbRows){
    const r = state.rtbRows;
    items.push(L(
      `<strong>${T('nameRTB')} buys at the end of year ${S.rtbBuyYear}</strong> at ${fmt.currency(r.rtbPropValueAtBuy||0,'words')}, with the same ${pc(S.downPaymentPct)} deposit, setup costs scaled to that price, and a new loan on the same terms.`,
      `<strong>${T('nameRTB')} membeli di akhir tahun ${S.rtbBuyYear}</strong> seharga ${fmt.currency(r.rtbPropValueAtBuy||0,'words')}, dengan DP ${pc(S.downPaymentPct)} yang sama, biaya awal disesuaikan dengan harga itu, dan pinjaman baru dengan syarat yang sama.`));
  }

  items.push(S.sellingCostPct > 0
    ? L(`<strong>Net equity counts the home as sold in year ${yrs},</strong> less ${pc(S.sellingCostPct)} selling costs and the loan still owed, plus cash. No tax is taken on the gain.`,
        `<strong>Kekayaan bersih menghitung rumah seolah dijual di tahun ${yrs},</strong> dikurangi biaya jual ${pc(S.sellingCostPct)} dan sisa pinjaman, ditambah kas. Keuntungan penjualannya tidak dikenai pajak.`)
    : L(`<strong>Net equity counts the home as sold in year ${yrs}</strong> with no selling costs, less the loan still owed, plus cash. No tax is taken on the gain.`,
        `<strong>Kekayaan bersih menghitung rumah seolah dijual di tahun ${yrs}</strong> tanpa biaya jual, dikurangi sisa pinjaman, ditambah kas. Keuntungan penjualannya tidak dikenai pajak.`));

  $('assumptions').innerHTML = items.map(x=>'<li>'+x+'</li>').join('');
}

/* ── SUMMARY TILES ── */
function payRangeText(lo, hi, single){
  return (hi - lo) > 0.5
    ? `${fmt.currency(lo)}–${fmt.currency(hi)}${T('perMo')}`
    : `${fmt.currency(single)}${T('perMo')}`;
}
function updateSummary(state){
  const {summary,mPayment,mPaymentMin,mPaymentMax,rentMonthly0,monthlyBudget,initialCashUsed,ownCashStart,renterStartCapital} = state;
  const yrs = S.horizon;
  // Payments vary over the term under a detailed rate schedule → show the range,
  // in whole dollars: a compact "$4k–$4k" would hide the very spread it reports
  const mPayTxt = payRangeText(mPaymentMin, mPaymentMax, mPayment);

  $('ownSummary').innerHTML = `
    <div class="tile"><div class="label">${T('tileNetEquity')} (${T('thYear')} ${yrs})</div><div class="value ${summary.ownNetEquity>=0?'pos':'neg'}">${fmt.currency(summary.ownNetEquity,true)}</div></div>
    <div class="tile"><div class="label">${T('tileAccumCost')} (${T('thYear')} ${yrs})</div><div class="value neg">${fmt.currency(summary.ownAccumCost,true)}</div></div>
    <div class="tile"><div class="label">${T('tileHouseEquity')} (${T('thYear')} ${yrs})</div><div class="value pos">${fmt.currency(summary.ownHouseEquity,true)}</div></div>
    <div class="tile"><div class="label">${T('tileLiquidCash')} (${T('thYear')} ${yrs})</div><div class="value">${fmt.currency(summary.ownCash,true)}</div></div>
    <div class="tile"><div class="label">${T('tileMonthlyMortgage')}</div><div class="value">${mPayTxt}</div></div>
    <div class="tile"><div class="label">${T('tilePrincipalRemaining')} (${T('thYear')} ${yrs})</div><div class="value">${fmt.currency(state.rows[state.rows.length-1].ownPrincipal,true)}</div></div>
  `;

  $('rentSummary').innerHTML = `
    <div class="tile"><div class="label">${T('tileNetEquity')} (${T('thYear')} ${yrs})</div><div class="value ${summary.rentNetEquity>=0?'pos':'neg'}">${fmt.currency(summary.rentNetEquity,true)}</div></div>
    <div class="tile"><div class="label">${T('tileAccumCost')} (${T('thYear')} ${yrs})</div><div class="value neg">${fmt.currency(summary.rentAccumCost,true)}</div></div>
    <div class="tile"><div class="label">${T('tileYearlyRent')} (${T('thYear')} 1)</div><div class="value">${fmt.currency(showToday() ? state.rows[1].rentRent : rentMonthly0*12,true)}</div></div>
    <div class="tile"><div class="label">${T('tileYearlyRent')} (${T('thYear')} ${yrs})</div><div class="value">${fmt.currency(state.rows[state.rows.length-1].rentRent,true)}</div></div>
    <div class="tile"><div class="label">${T('tileLiquidCash')} (${T('thYear')} 1)</div><div class="value">${fmt.currency(state.rows[1]?.rentCash||0,true)}</div></div>
    <div class="tile"><div class="label">${T('tileLiquidCash')} (${T('thYear')} ${yrs})</div><div class="value">${fmt.currency(summary.rentCash,true)}</div></div>
  `;
}

/* ── DETAIL TABLE ──
   Money keeps its direction in the figure, not only in the colour: what
   leaves the pocket is negative and red, what comes in is positive and blue,
   balances and prices are plain. A surplus takes the colour of its sign. */
function updateDetailTable(rows, rtbRows){
  const wrap = $('detailTableWrap');
  const na = '—';
  const z  = v => Math.abs(Number(v)||0) < 0.5 ? 0 : Number(v);
  const c  = (v,compact=true) => fmt.currency(z(v),compact);
  const pos = cssVar('--data-pos-em'), neg = cssVar('--data-neg-em');
  // Money out: shown below zero, red while there is any
  const outCell = v => { const a = z(v); return `<td style="color:${a>0?neg:'inherit'}">${c(-a)}</td>`; };
  // Money in: shown above zero, blue while there is any
  const inCell  = v => { const a = z(v); return `<td style="color:${a>0?pos:'inherit'}">${a>0?'+':''}${c(a)}</td>`; };
  // A signed figure: blue above zero, red below
  const signCell = (v, cls='') => { const a = z(v); return `<td${cls?` class="${cls}"`:''} style="color:${a>0?pos:a<0?neg:'inherit'}">${a>0?'+':''}${c(a)}</td>`; };
  let html = '';

  if(activeTable==='own'){
    html = `<table><thead>
      <tr>
        <th rowspan="2" class="th-sep-right">${T('thYear')}</th>
        <th colspan="8" class="th-group th-sep-right">${T('thCashPosition')}</th>
        <th colspan="4" class="th-group th-sep-right">${T('thMortgagePosition')}</th>
        <th colspan="2" class="th-group">${T('thFinancialPosition')}</th>
      </tr>
      <tr>
        <th>${T('thBegCash')}</th><th>${T('thAnnBudget')}</th><th>${T('thPrincipalExp')}</th><th>${T('thInterestExp')}</th><th>${T('thOngoingExp')}</th><th>${T('thInterestInc')}</th><th>${T('thSurplus')}</th><th class="th-sep-right">${T('thEndCash')}</th>
        <th>${T('thRate')}</th><th>${T('thPropValue')}</th><th>${T('thPrincipalLeft')}</th><th class="th-sep-right">${T('thHouseEquity')}</th>
        <th>${T('thNetEquity')}</th><th>${T('thAccumCost')}</th>
      </tr>
    </thead><tbody>`;
    rows.forEach(r=>{
      const y0 = r.year===0;
      const hasLoanYr = !y0 && ((r.ownYearInterest||0)>0 || (r.ownYearPrincipal||0)>0);
      html+=`<tr>
        <td class="td-sep-right">${r.year}</td>
        <td>${y0?na:c(r.ownBegCash||0)}</td>
        <td>${y0?na:c(r.ownYearBudget||0)}</td>
        ${y0?`<td>${na}</td>`:outCell(r.ownYearPrincipal||0)}
        ${y0?`<td>${na}</td>`:outCell(r.ownYearInterest||0)}
        ${y0?`<td>${na}</td>`:outCell(r.ownYearOngoing||0)}
        ${y0?`<td>${na}</td>`:inCell(r.ownYearInterestInc||0)}
        ${y0?`<td>${na}</td>`:signCell(r.ownYearSurplus||0)}
        <td class="td-sep-right">${c(r.ownCash)}</td>
        <td>${hasLoanYr && r.ownRateYr!==undefined ? loc(r.ownRateYr.toFixed(2))+'%' : na}</td>
        <td>${c(r.ownPropValue)}</td>
        <td>${c(r.ownPrincipal)}</td>
        <td class="td-sep-right" style="color:${z(r.ownHouseEquity)>=0?pos:neg}">${c(r.ownHouseEquity)}</td>
        <td style="color:${z(r.ownNetEquity)>=0?pos:neg}">${c(r.ownNetEquity)}</td>
        <td style="color:${neg}">${c(r.ownAccumCost)}</td>
      </tr>`;
    });

  } else if(activeTable==='rent'){
    html = `<table><thead>
      <tr>
        <th rowspan="2" class="th-sep-right">${T('thYear')}</th>
        <th colspan="7" class="th-group th-sep-right">${T('thCashPosition')}</th>
        <th colspan="2" class="th-group">${T('thFinancialPosition')}</th>
      </tr>
      <tr>
        <th>${T('thBegCash')}</th><th>${T('thAnnBudget')}</th><th>${T('thRentExp')}</th><th>${T('thOngoingExp')}</th><th>${T('thInterestInc')}</th><th>${T('thSurplus')}</th><th class="th-sep-right">${T('thEndCash')}</th>
        <th>${T('thNetEquity')}</th><th>${T('thAccumCost')}</th>
      </tr>
    </thead><tbody>`;
    rows.forEach(r=>{
      const y0 = r.year===0;
      html+=`<tr>
        <td class="td-sep-right">${r.year}</td>
        <td>${y0?na:c(r.rentBegCash||0)}</td>
        <td>${y0?na:c(r.ownYearBudget||0)}</td>
        ${y0?`<td>${na}</td>`:outCell(r.rentRent||0)}
        ${y0?`<td>${na}</td>`:outCell(r.rentYearOngoing||0)}
        ${y0?`<td>${na}</td>`:inCell(r.rentYearInterestInc||0)}
        ${y0?`<td>${na}</td>`:signCell(r.rentYearSurplus||0)}
        <td class="td-sep-right">${c(r.rentCash)}</td>
        <td style="color:${z(r.rentNetEquity)>=0?pos:neg}">${c(r.rentNetEquity)}</td>
        <td style="color:${neg}">${y0?na:c(r.rentAccumCost)}</td>
      </tr>`;
    });

  } else if(activeTable==='rtb' && rtbRows){
    html = `<table><thead>
      <tr>
        <th rowspan="2" class="th-sep-right">${T('thYear')}</th>
        <th rowspan="2" class="th-sep-right">${T('thPhase')}</th>
        <th colspan="10" class="th-group th-sep-right">${T('thCashPosition')}</th>
        <th colspan="4" class="th-group th-sep-right">${T('thMortgagePosition')}</th>
        <th colspan="2" class="th-group">${T('thFinancialPosition')}</th>
      </tr>
      <tr>
        <th>${T('thBegCash')}</th><th>${T('thAnnBudget')}</th><th>${T('thTotalExp')}</th><th>${T('thPrincipalExp')}</th><th>${T('thInterestExp')}</th><th>${T('thOngoingExp')}</th><th>${T('thInterestInc')}</th><th>${T('thSurplus')}</th><th>${T('thPurchaseOutlay')}</th><th class="th-sep-right">${T('thEndCash')}</th>
        <th>${T('thRate')}</th><th>${T('thPropValue')}</th><th>${T('thPrincipalLeft')}</th><th class="th-sep-right">${T('thHouseEquity')}</th>
        <th>${T('thNetEquity')}</th><th>${T('thAccumCost')}</th>
      </tr>
    </thead><tbody>`;
    rtbRows.forEach(r=>{
      const y0 = r.year===0;
      const phaseLabel = r.phase==='rent'?`<span class="ricon ricon-rent" aria-hidden="true"></span>${T('phaseRenting')}`: r.phase==='buy-transition'?`<span class="ricon ricon-rtb" aria-hidden="true"></span>${T('phaseBought')}`:`<span class="ricon ricon-own" aria-hidden="true"></span>${T('phaseOwning')}`;
      const isOwning = r.phase!=='rent';
      const cash = r.phase==='rent' ? r.rtbCash||0 : r.rtbCash2||0;
      // Total expense = principal + interest + ongoing (for both renting and owning)
      const rtbTotalExp = (r.rtbYearPrincipal||0) + (r.rtbYearInterest||0) + (r.rtbYearOngoing||0);
      const rtbHasLoanYr = isOwning && r.rtbRateYr!==undefined && ((r.rtbYearInterest||0)>0 || (r.rtbYearPrincipal||0)>0);
      html+=`<tr>
        <td class="td-sep-right">${r.year}</td>
        <td class="td-sep-right">${phaseLabel}</td>
        <td>${y0?na:c(r.rtbBegCash||0)}</td>
        <td>${y0?na:c(r.rtbYearBudget||0)}</td>
        ${y0?`<td>${na}</td>`:outCell(rtbTotalExp)}
        ${y0||!isOwning?`<td>${na}</td>`:outCell(r.rtbYearPrincipal||0)}
        ${y0||!isOwning?`<td>${na}</td>`:outCell(r.rtbYearInterest||0)}
        ${y0?`<td>${na}</td>`:outCell(r.rtbYearOngoing||0)}
        ${y0?`<td>${na}</td>`:inCell(r.rtbYearInterestInc||0)}
        ${y0?`<td>${na}</td>`:signCell(r.rtbYearSurplus||0)}
        ${y0?`<td>${na}</td>`:outCell(r.rtbPurchaseOutlay||0)}
        <td class="td-sep-right">${c(cash)}</td>
        <td>${rtbHasLoanYr ? loc(r.rtbRateYr.toFixed(2))+'%' : na}</td>
        <td>${y0||!isOwning?na:c(r.rtbPropValue||0)}</td>
        <td>${y0||!isOwning?na:c(r.rtbPrincipal||0)}</td>
        <td class="td-sep-right" style="color:${y0||!isOwning?'inherit':z(r.rtbHouseEquity||0)>=0?pos:neg}">${y0||!isOwning?na:c(r.rtbHouseEquity||0)}</td>
        <td style="color:${z(r.rtbNetEquity)>=0?pos:neg}">${c(r.rtbNetEquity)}</td>
        <td style="color:${neg}">${y0?na:c(r.rtbAccumCost)}</td>
      </tr>`;
    });
  }

  html+='</tbody></table>';
  wrap.innerHTML = html;
  syncDetailHeaderLayout();
}

function syncDetailHeaderLayout(){
  const wrap = $('detailTableWrap');
  if(!wrap) return;
  const firstHeaderRow = wrap.querySelector('table thead tr:first-child');
  if(!firstHeaderRow) return;
  const h = Math.ceil(firstHeaderRow.getBoundingClientRect().height || 34);
  wrap.style.setProperty('--thead-row1-height', `${h}px`);
}

/* ── RTB SUMMARY ── */
function updateRTBSummary(state){
  if(!state.rtbRows) return;
  const {rows, rtbMPayment, rtbPropValueAtBuy, rtbSetupCostAtBuy, rtbDPAtBuy, rtbLoanAtBuy} = state.rtbRows;
  const last = rows[rows.length-1];
  const yrs = S.horizon;
  $('rtbSummary').innerHTML = `
    <div class="tile"><div class="label">${T('tileNetEquity')} (${T('thYear')} ${yrs})</div><div class="value ${last.rtbNetEquity>=0?'pos':'neg'}">${fmt.currency(last.rtbNetEquity,true)}</div></div>
    <div class="tile"><div class="label">${T('tileAccumCost')} (${T('thYear')} ${yrs})</div><div class="value neg">${fmt.currency(last.rtbAccumCost||0,true)}</div></div>
    <div class="tile"><div class="label">${T('tileHouseEquity')} (${T('thYear')} ${yrs})</div><div class="value pos">${fmt.currency(last.rtbHouseEquity||0,true)}</div></div>
    <div class="tile"><div class="label">${T('tileLiquidCash')} (${T('thYear')} ${yrs})</div><div class="value">${fmt.currency((last.rtbCash2||last.rtbCash||0),true)}</div></div>
    <div class="tile"><div class="label">${T('tilePropPriceAtBuy')} (${T('thYear')} ${S.rtbBuyYear})</div><div class="value">${fmt.currency(rtbPropValueAtBuy||0,true)}</div></div>
    <div class="tile"><div class="label">${T('tileMonthlyMortgage')}</div><div class="value">${payRangeText(state.rtbPaymentMin, state.rtbPaymentMax, rtbMPayment||0)}</div></div>
  `;
}

/* ── MAIN RERENDER ── */
function rerender(){
  readInputs();
  refreshLabels();
  const run = computeModel('mid');
  // Every rate path the page reads, so today's money can re-read them all.
  const paths = [run];
  if(scheduleHasFloat()) paths.push(computeModel('low'), computeModel('high'));
  const state = shownState(run, paths);
  latestRows = state.rows;
  cachedRtbRows = state.rtbRows ? state.rtbRows.rows : null;

  // Merge RTB data into main rows for chart rendering
  if(state.rtbRows){
    const rtbByYear = {};
    state.rtbRows.rows.forEach(r=>{ rtbByYear[r.year]=r; });
    latestRows = latestRows.map(r=>{
      const rtbR = rtbByYear[r.year];
      if(rtbR){
        return Object.assign({}, r, {
          netEquityRTB: rtbR.netEquityRTB,
          cashRTB: rtbR.cashRTB,
          costRTB: rtbR.costRTB,
        });
      }
      return r;
    });
  }

  // Floating-rate band: simulate the full model at the min and max rate paths
  latestHasBand = scheduleHasFloat();
  if(latestHasBand){
    const lowState  = shownState(paths[1], paths);
    const highState = shownState(paths[2], paths);
    const bandKeys  = ['netEquityOwn','cashOwn','costOwn','netEquityRent','cashRent','costRent'];
    const lowRtbByYear = {}, highRtbByYear = {};
    if(lowState.rtbRows)  lowState.rtbRows.rows.forEach(r=>{ lowRtbByYear[r.year]=r; });
    if(highState.rtbRows) highState.rtbRows.rows.forEach(r=>{ highRtbByYear[r.year]=r; });
    latestRows = latestRows.map((r,i)=>{
      const o = Object.assign({}, r);
      bandKeys.forEach(k=>{
        o[k+'Low']  = lowState.rows[i][k];
        o[k+'High'] = highState.rows[i][k];
      });
      const lo = lowRtbByYear[r.year], hi = highRtbByYear[r.year];
      if(lo && hi){
        ['netEquityRTB','cashRTB','costRTB'].forEach(k=>{
          o[k+'Low'] = lo[k]; o[k+'High'] = hi[k];
        });
      }
      return o;
    });
    // Shortfall warnings cover every rate path, not just the mid one
    [lowState, highState].forEach(v=>{
      Object.keys(v.shortfalls).forEach(k=>{
        const a = state.shortfalls[k], b = v.shortfalls[k];
        if(b) state.shortfalls[k] = a ? {year: Math.min(a.year, b.year), worst: Math.min(a.worst, b.worst)} : b;
      });
    });
    // The repayment tiles span every repayment the band can reach, not just the mid path
    [lowState, highState].forEach(v=>{
      [['mPaymentMin','mPaymentMax'],['rtbPaymentMin','rtbPaymentMax']].forEach(([a,b])=>{
        if(v[b] > 0){
          state[a] = state[b] > 0 ? Math.min(state[a], v[a]) : v[a];
          state[b] = Math.max(state[b], v[b]);
        }
      });
    });
  }

  // The two one-line notes name the money on show.
  $('chartSub').textContent = showToday() ? T('chartSubToday')(pctText(S.generalInflation)) : T('chartSub');
  $('tableUnitNote').textContent = T(showToday() ? 'tableUnitNoteToday' : 'tableUnitNote');
  renderChart(latestRows);
  updateKPIs(state);
  updateSummary(state);
  updateDetailTable(latestRows, cachedRtbRows);
  // Show/hide RTB UI
  $('rtbParams').style.display = S.rtbEnabled ? 'block' : 'none';
  $('rtbSummarySection').style.display = S.rtbEnabled ? 'block' : 'none';
  $('rtbTableTab').style.display = S.rtbEnabled ? 'inline-block' : 'none';
  if(!S.rtbEnabled && activeTable==='rtb'){ activeTable='own'; document.querySelectorAll('.tab-btn').forEach(b=>b.classList.toggle('active', b.dataset.table==='own')); }
  updateRTBSummary(state);
  renderAssumptions(state);
  renderBlocked(state);
  if(persist) persist.schedule(); // rerender is the universal funnel — save any state change
}

/* ── RESET ── */
function resetAll(){
  S = JSON.parse(JSON.stringify(DEFAULTS));
  $('propertyPrice').value  = formatMoneyValue(DEFAULTS.propertyPrice);
  $('downPaymentPct').value = DEFAULTS.downPaymentPct;
  $('monthlyBudget').value  = formatMoneyValue(DEFAULTS.monthlyBudget);
  $('riskFreeRate').value   = DEFAULTS.riskFreeRate;
  $('horizon').value        = DEFAULTS.horizon;
  $('mortgageRate').value   = DEFAULTS.mortgageRate;
  $('mortgageTerm').value   = DEFAULTS.mortgageTerm;
  $('houseGrowth').value    = DEFAULTS.houseGrowth;
  $('sellingCostPct').value = DEFAULTS.sellingCostPct;
  $('setupCost').value      = formatMoneyValue(DEFAULTS.setupCost);
  $('setupCostType').value  = DEFAULTS.setupCostType;
  $('ownOngoingCost').value = formatMoneyValue(DEFAULTS.ownOngoingCost);
  $('ownOngoingCostFreq').value = DEFAULTS.ownOngoingCostFreq;
  $('ownOngoingCostType').value = DEFAULTS.ownOngoingCostType;
  $('rentAmount').value     = formatMoneyValue(DEFAULTS.rentAmount);
  $('rentFreq').value       = DEFAULTS.rentFreq;
  $('rentInflation').value  = DEFAULTS.rentInflation;
  $('rentOngoingCost').value= formatMoneyValue(DEFAULTS.rentOngoingCost);
  $('rentOngoingCostFreq').value = DEFAULTS.rentOngoingCostFreq;
  $('rentOngoingCostType').value = DEFAULTS.rentOngoingCostType;
  $('rentOngoingInflation').value= DEFAULTS.rentOngoingInflation;
  $('ownOngoingInflation').value = DEFAULTS.ownOngoingInflation;
  $('currencySymbol').value     = DEFAULTS.currencySymbol;
  currentCurrencySymbol         = DEFAULTS.currencySymbol;
  $('initialCash').value     = '';
  $('costInterestOnly').checked = DEFAULTS.costInterestOnly;
  $('rtbEnabled').checked   = DEFAULTS.rtbEnabled;
  $('rtbBuyYear').value     = DEFAULTS.rtbBuyYear;
  $('monthlyBudgetIncrease').value = DEFAULTS.monthlyBudgetIncrease;
  $('generalInflation').value = DEFAULTS.generalInflation;
  $('showReal').checked = true;
  document.querySelector('input[name="mortgageType"][value="pi"]').checked=true;
  $('radioPI').classList.add('selected'); $('radioIO').classList.remove('selected');
  updateMortgageModeUI();
  renderRatePeriodRows();
  updateCostsModeUI();
  updateCagrToolVisibility(false);
  rerender();
}

/* ── APPLY A QUICK START SCENARIO ──
   resetAll() first, so a scenario never inherits a field the last one did not
   set. It is also what lets the page do without a Reset button: every Quick
   Start is a full reset with a scenario laid on top, so any one of them
   already returns the form to a clean, known state. `sid` is "<city>/<home>"
   (see quickstart-data.js); a bare city loads that city's default home. */
function applyPreset(sid){
  const p = QS && QS.preset(sid);
  if(!p) return;

  resetAll();

  currentCurrencySymbol = p.currencySymbol;
  $('currencySymbol').value      = p.currencySymbol;
  $('propertyPrice').value       = formatMoneyValue(p.propertyPrice);
  $('downPaymentPct').value      = p.downPaymentPct;
  $('monthlyBudget').value       = formatMoneyValue(p.monthlyBudget);
  $('riskFreeRate').value        = p.riskFreeRate;
  $('horizon').value             = p.horizon;
  $('mortgageRate').value        = p.mortgageRate;
  $('mortgageTerm').value        = p.mortgageTerm;
  $('houseGrowth').value         = p.houseGrowth;
  $('sellingCostPct').value      = p.sellingCostPct;
  $('setupCost').value           = formatMoneyValue(p.setupCost);
  $('setupCostType').value       = p.setupCostType;
  $('ownOngoingCost').value      = formatMoneyValue(p.ownOngoingCost);
  $('ownOngoingCostFreq').value  = p.ownOngoingCostFreq;
  $('ownOngoingCostType').value  = p.ownOngoingCostType;
  $('ownOngoingInflation').value = p.ownOngoingInflation;
  $('rentAmount').value          = formatMoneyValue(p.rentAmount);
  $('rentFreq').value            = p.rentFreq;
  $('rentInflation').value       = p.rentInflation;
  $('rentOngoingCost').value     = formatMoneyValue(p.rentOngoingCost);
  $('rentOngoingCostFreq').value = p.rentOngoingCostFreq;
  $('rentOngoingCostType').value = p.rentOngoingCostType;
  $('rentOngoingInflation').value= p.rentOngoingInflation;
  $('initialCash').value         = '';
  $('costInterestOnly').checked  = p.costInterestOnly;
  $('rtbEnabled').checked        = p.rtbEnabled;
  $('rtbBuyYear').value          = p.rtbBuyYear;
  $('monthlyBudgetIncrease').value = p.monthlyBudgetIncrease;
  document.querySelectorAll('input[name="mortgageType"]').forEach(r=>{ r.checked = r.value===p.mortgageType; });
  $('radioPI').classList.toggle('selected', p.mortgageType==='pi');
  $('radioIO').classList.toggle('selected', p.mortgageType==='io');
  // Costs load in simple mode; the mortgage too, unless the market's loans are
  // staged (a promo or fixed period, then floating), which only the Detailed
  // rate schedule can say. Its rows are drawn from S below, after readInputs().
  S.mortgageMode = 'simple';
  S.ratePeriods = null;
  S.ownCostsMode = 'simple';
  S.rentCostsMode = 'simple';
  S.ownSetupCosts = null;
  S.ownOngoingCosts = null;
  S.rentOngoingCosts = null;
  /* Pull the preset off the form and into S BEFORE the detail rows are rebuilt.
     defaultRatePeriods() and defaultCostItems() seed themselves from S, so
     without this they would seed from whatever the previous scenario left
     behind and the advanced tabs would open on a rate and costs the chosen
     city never had. rerender() below calls this again; it is idempotent, and
     the modes above are already 'simple', so it cannot read the stale rows. */
  readInputs();
  if(p.mortgageMode === 'detailed'){
    S.mortgageMode = 'detailed';
    S.ratePeriods = p.ratePeriods;
  }
  updateMortgageModeUI();
  renderRatePeriodRows();
  updateCostsModeUI();

  qsShow(p.cityKey, p.typeKey);
  updateCagrToolVisibility(false);
  rerender();
}

/* ── QUICK START PICKERS ──
   A city first, then one of the homes that city has. The city list is long,
   so it is a searchable combobox that searches the way the Cost of Living
   Comparator's city picker does: every word typed has to appear in the city,
   its country, its currency or another name it goes by, so "zurich", "uae"
   and "perth au" all land. The homes are a short list, so a plain select,
   holding only the types that city's market really has. Picking either loads
   the scenario. Neither control is part of the plan: a saved plan or the mini
   cache restores the form, not which preset it started from. */
const qsInput = $('qsCity'), qsList = $('qsCityList'), qsTypeSel = $('qsType');
let qsCity = null;   // the city on show, null until one is picked
let qsFocus = -1;    // the row the arrow keys are on

// The Indonesian page links the Indonesian assumptions page (its twin).
const qsPage = () => lang === 'id' ? '../quickstart-assumptions/id/' : 'quickstart-assumptions/';
// The field shows the city alone: the list's chip already named its country.
function qsCityText(c){ return c.city; }
const QS_MONTHS = {
  en: ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'],
  id: ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des']
};
function qsMonth(ym){
  const m = /^(\d{4})-(\d{2})/.exec(ym || '');
  return m ? QS_MONTHS[lang === 'id' ? 'id' : 'en'][+m[2] - 1] + ' ' + m[1] : '';
}

function qsRender(q){
  const cities = QS.sortedCities(lang).filter(c => QS.cityMatches(c, q));
  qsList.textContent = '';
  if(!cities.length){
    const e = document.createElement('div');
    e.className = 'combo-empty';
    e.textContent = T('qsNoMatch');
    qsList.appendChild(e);
  }
  cities.forEach(c => {
    const row = document.createElement('div');
    row.className = 'combo-opt' + (c.key === qsCity ? ' selected' : '');
    row.setAttribute('role', 'option');
    row.setAttribute('aria-selected', c.key === qsCity ? 'true' : 'false');
    row.dataset.key = c.key;
    const main = document.createElement('span');
    main.className = 'combo-main';
    main.textContent = c.city;
    const chip = document.createElement('span');
    chip.className = 'combo-chip';
    chip.textContent = chip.title = QS.countryText(c, lang);
    row.append(main, chip);
    qsList.appendChild(row);
  });
  qsFocus = -1;
}
function qsPlace(){
  if(qsList.classList.contains('open')) SharedDropdown.place(qsInput, qsList, {minWidth:260, maxHeight:300});
}
function qsOpen(){
  qsList.classList.add('open');
  qsInput.setAttribute('aria-expanded', 'true');
  qsPlace();
  const sel = qsList.querySelector('.combo-opt.selected');
  if(sel) sel.scrollIntoView({block:'nearest'});
}
// Closing puts the chosen city back, so a half-typed search never sits in
// the field looking like the scenario on screen.
function qsClose(){
  qsList.classList.remove('open');
  qsInput.setAttribute('aria-expanded', 'false');
  const c = qsCity && QS.city(qsCity);
  qsInput.value = c ? qsCityText(c) : '';
  qsInput.classList.toggle('has-value', !!c);
}
// The places a home stands for, short enough for the line under the
// pickers: the first sentence of its `where`, cut after its bracketed list
// of areas if it runs long. The assumptions page shows the whole text, the
// derivation included.
function qsArea(where){
  let s = String(where || '').split(/[.;]\s/)[0];
  const close = s.lastIndexOf(')', 139);
  if(s.length > 120 && close > 40) s = s.slice(0, close + 1);
  if(s.length > 140) s = s.slice(0, s.lastIndexOf(' ', 137)) + '…';
  // A cut inside a bracketed list still closes it.
  if((s.match(/\(/g) || []).length > (s.match(/\)/g) || []).length) s += ')';
  return s;
}
// Show a scenario on the pickers without loading it (applyPreset loads it).
function qsShow(cityKey, typeKey){
  const c = QS.city(cityKey);
  if(!c) return;
  qsCity = cityKey;
  qsTypeSel.textContent = '';
  ['apartment', 'house'].forEach(form => {
    const keys = QS.homes(cityKey).filter(k => QS.type(k).form === form);
    if(!keys.length) return;
    const g = document.createElement('optgroup');
    g.label = QS.formText(form, lang);
    keys.forEach(k => g.appendChild(new Option(QS.typeText(k, 'short', lang), k)));
    qsTypeSel.appendChild(g);
  });
  qsTypeSel.disabled = false;
  qsTypeSel.value = typeKey;
  qsClose();
  const h = c.homes[typeKey];
  $('qsWhere').textContent = h ? [qsArea(h.where), h.sqm ? h.sqm + ' m²' : '', T('qsAsOf')(qsMonth(c.asOf))].filter(Boolean).join(' · ') : '';
  $('qsAll').href = qsPage() + '#' + cityKey + '-' + typeKey;
}
// Back to "nothing picked": a plan opened from a file is the reader's own.
function qsReset(){
  qsCity = null;
  qsTypeSel.textContent = '';
  qsTypeSel.appendChild(new Option(T('qsTypePh'), ''));
  qsTypeSel.disabled = true;
  qsClose();
  $('qsWhere').textContent = '';
  $('qsAll').href = qsPage();
}
function qsPickCity(key){
  if(!QS.city(key)) return;
  // Keep the home type across cities where the new one has it.
  const keep = qsCity && qsTypeSel.value && QS.homes(key).indexOf(qsTypeSel.value) >= 0;
  qsCity = key;
  qsClose();
  applyPreset(QS.id(key, keep ? qsTypeSel.value : QS.defaultType(key)));
}
function qsMove(i){
  const rows = qsList.querySelectorAll('.combo-opt');
  qsFocus = Math.max(-1, Math.min(i, rows.length - 1));
  rows.forEach((r, k) => r.classList.toggle('focused', k === qsFocus));
  if(qsFocus >= 0) rows[qsFocus].scrollIntoView({block:'nearest'});
}

if(qsInput && QS){
  qsInput.addEventListener('focus', () => {
    // The field shows the chosen city: open on the whole list, with the
    // city's name selected so typing replaces it.
    qsRender(qsInput.classList.contains('has-value') ? '' : qsInput.value);
    qsOpen();
    if(qsInput.classList.contains('has-value')) qsInput.select();
  });
  // A click on the field when it already has the focus (after Esc) reopens.
  qsInput.addEventListener('mousedown', () => {
    if(document.activeElement === qsInput && !qsList.classList.contains('open')){ qsRender(''); qsOpen(); }
  });
  qsInput.addEventListener('input', () => {
    qsInput.classList.remove('has-value');
    qsRender(qsInput.value);
    qsOpen();
  });
  qsInput.addEventListener('keydown', e => {
    if(e.key === 'ArrowDown'){ e.preventDefault(); if(!qsList.classList.contains('open')){ qsRender(''); qsOpen(); } qsMove(qsFocus + 1); }
    else if(e.key === 'ArrowUp'){ e.preventDefault(); qsMove(qsFocus - 1); }
    else if(e.key === 'Enter'){
      // Enter takes the row the arrows are on, or the only match left.
      const rows = qsList.querySelectorAll('.combo-opt');
      const row = rows[qsFocus] || (rows.length === 1 ? rows[0] : null);
      if(row){ e.preventDefault(); qsPickCity(row.dataset.key); qsInput.blur(); }
    }
    else if(e.key === 'Escape'){ qsClose(); qsInput.blur(); }
  });
  qsInput.addEventListener('blur', qsClose);
  // A press anywhere in the list (a row, its scrollbar) keeps the focus.
  qsList.addEventListener('mousedown', e => {
    e.preventDefault();
    const row = e.target.closest('.combo-opt');
    if(row){ qsPickCity(row.dataset.key); qsInput.blur(); }
  });
  window.addEventListener('scroll', qsPlace, {passive:true, capture:true});
  window.addEventListener('resize', qsPlace, {passive:true});
  qsTypeSel.addEventListener('change', () => {
    if(qsCity && qsTypeSel.value) applyPreset(QS.id(qsCity, qsTypeSel.value));
  });
}

/* ── PNG ── */
// Title + legend metadata for the current chart view, shared by the PNG/SVG/copy
// exporters. The heavy lifting (canvas/SVG composition, watermark) lives in the
// shared RVOExport module so the main tool and sensitivity tool export identically.
function chartExportMeta(){
  const chartTitleMap = {netEquity:T('exportNetEquity'), cash:T('exportCash'), cost:T('exportCost')};
  return {
    title: chartTitleMap[activeGraph] || T('exportDefault'),
    // Read off the key on the page, so the export carries the same marks the
    // reader just saw — dashed two-colour line and shaded band included.
    legendItems: SharedLegend.itemsOf('chartLegend'),
  };
}
function downloadChartPng() {
  const src = document.getElementById('chartCanvas');
  const m = chartExportMeta();
  RVOExport.exportChartPNG(src, {title:m.title, legendItems:m.legendItems, filename:'rent_vs_own_chart.png', download:true});
}
function copyChartPng() {
  const src = document.getElementById('chartCanvas');
  const m = chartExportMeta();
  RVOExport.copyChartPNG(src, {title:m.title, legendItems:m.legendItems}, $('copyPngBtn'));
}
function downloadChartSvg() {
  const src = document.getElementById('chartCanvas');
  const m = chartExportMeta();
  RVOExport.exportChartSVG(src, {title:m.title, legendItems:m.legendItems, filename:'rent_vs_own_chart.svg'});
}
$('pngBtn').addEventListener('click', downloadChartPng);
$('copyPngBtn').addEventListener('click', copyChartPng);
$('svgBtn').addEventListener('click', downloadChartSvg);

/* ── CSV ── (built by the shared RVOExport module so the main tool and the
   sensitivity tool emit byte-identical cashflow CSVs) */
function downloadCsv(){
  // A plan that runs out of cash is not compared, so it has no cashflow to save.
  if($('mainResults').classList.contains('rvo-blocked')) return;
  let csv, filename;
  if(activeTable==='own'){
    if(!latestRows.length) return;
    csv = RVOExport.ownCashflowCSV(latestRows); filename='own_cashflow.csv';
  } else if(activeTable==='rent'){
    if(!latestRows.length) return;
    csv = RVOExport.rentCashflowCSV(latestRows); filename='rent_cashflow.csv';
  } else if(activeTable==='rtb'){
    if(!cachedRtbRows||!cachedRtbRows.length) return;
    csv = RVOExport.rtbCashflowCSV(cachedRtbRows); filename='rent_then_buy_cashflow.csv';
  } else { return; }
  // The file says which money it is in, right under the line naming the tool.
  if(showToday()) csv = csv.replace('\n', '\n' + T('csvToday')(pctText(S.generalInflation)) + '\n');
  RVOExport.downloadCSV(filename, csv);
}

/* ── DETAILED MORTGAGE MODE UI ── */
// Default rate periods derived from the current single rate + term, used the
// first time a user switches to detailed mode.
function defaultRatePeriods(){
  const term = S.mortgageTerm;
  if(term <= 5){
    return [{toYear:term, type:'fixed', rate:S.mortgageRate, rateMin:S.mortgageRate, rateMax:S.mortgageRate+3}];
  }
  return [
    {toYear:5,    type:'fixed',    rate:S.mortgageRate,     rateMin:S.mortgageRate, rateMax:S.mortgageRate},
    {toYear:term, type:'floating', rate:S.mortgageRate+1.5, rateMin:S.mortgageRate, rateMax:S.mortgageRate+3},
  ];
}

function updateMortgageModeUI(){
  const detailed = S.mortgageMode === 'detailed';
  document.querySelectorAll('#mortgageModeGroup .seg-btn').forEach(b=>{
    b.classList.toggle('active', b.dataset.val === (detailed ? 'detailed' : 'simple'));
  });
  // Detailed-only controls
  $('mortgageTypeRow').style.display = detailed ? '' : 'none';
  $('rateScheduleRow').style.display = detailed ? '' : 'none';
  // The single-rate slider is only used in simple mode
  $('mortgageRateRow').style.display = detailed ? 'none' : '';
}

// Build the editable list of rate periods from S.ratePeriods.
function renderRatePeriodRows(){
  const wrap = $('ratePeriodRows');
  if(!wrap) return;
  if(!Array.isArray(S.ratePeriods) || !S.ratePeriods.length){
    S.ratePeriods = defaultRatePeriods();
  }
  wrap.innerHTML = '';
  S.ratePeriods.forEach((p,idx)=>{
    wrap.appendChild(buildRatePeriodRow(p, idx));
  });
  syncRatePeriodLabels();
}

function buildRatePeriodRow(p, idx){
  const row = document.createElement('div');
  row.className = 'rate-period-row';
  row.dataset.idx = idx;
  const isLast = idx === S.ratePeriods.length-1;
  const floating = p.type === 'floating';
  // The last period always stretches to the mortgage term, so its end is read-only
  // text; every other period ends where the reader types, inside the range itself.
  const end = isLast
    ? `<b class="rp-to-lbl">–</b>`
    : `<input type="number" class="rp-to" min="1" step="1" value="${p.toYear}" aria-label="${T('labelPeriodEnd')}" title="${T('labelPeriodEnd')}"/>`;
  row.innerHTML = `
    <div class="rp-head">
      <span class="rp-years">${T('labelYear')} <b class="rp-from">–</b><span class="rp-sep">–</span>${end}</span>
      <select class="sel-input rp-type">
        <option value="fixed"${!floating?' selected':''}>${T('optFixed')}</option>
        <option value="floating"${floating?' selected':''}>${T('optFloating')}</option>
      </select>
      ${SharedIcon.button('trash', T('btnDelete'), 'rp-delete', S.ratePeriods.length<=1?'disabled':'')}
    </div>
    <div class="rp-rates">
      <span class="rp-fixed-wrap" style="${floating?'display:none':''}">
        <input type="number" class="rp-rate" min="0" max="40" step="0.01" value="${(p.rate??0)}"/>
        <span class="rp-unit">${T('unitPctPa')}</span>
      </span>
      <span class="rp-float-wrap" style="${floating?'':'display:none'}">
        <input type="number" class="rp-min" min="0" max="40" step="0.01" value="${(p.rateMin??0)}"/>
        <span class="rp-dash">–</span>
        <input type="number" class="rp-max" min="0" max="40" step="0.01" value="${(p.rateMax??0)}"/>
        <span class="rp-unit">${T('unitPctPa')}</span>
      </span>
    </div>`;
  return row;
}

// Read the editable rows back into S.ratePeriods.
function readRatePeriodsFromDOM(){
  const rows = Array.from(document.querySelectorAll('#ratePeriodRows .rate-period-row'));
  const out = [];
  rows.forEach((row,i)=>{
    const type = row.querySelector('.rp-type').value;
    const toEl = row.querySelector('.rp-to');
    const toYear = toEl ? (parseIntSafe(toEl.value, S.mortgageTerm)) : S.mortgageTerm;
    const rate = parseFloatSafe(row.querySelector('.rp-rate')?.value, 0);
    const rateMin = parseFloatSafe(row.querySelector('.rp-min')?.value, 0);
    const rateMax = parseFloatSafe(row.querySelector('.rp-max')?.value, 0);
    out.push({toYear, type, rate, rateMin, rateMax});
  });
  S.ratePeriods = out;
}

// Recompute the "Yr X–Y" labels and disabled state shown on each period.
function syncRatePeriodLabels(){
  const wrap = $('ratePeriodRows');
  if(!wrap) return;
  const rows = Array.from(wrap.querySelectorAll('.rate-period-row'));
  const term = S.mortgageTerm;
  let from = 1;
  rows.forEach((row,i)=>{
    const isLast = i === rows.length-1;
    const toEl = row.querySelector('.rp-to');
    let to;
    if(isLast){ to = term; }
    else {
      to = parseIntSafe(toEl?.value, from);
      to = Math.min(term, Math.max(from, to));
    }
    const fromB = row.querySelector('.rp-from');
    const toB   = row.querySelector('.rp-to-lbl');
    if(fromB) fromB.textContent = from;
    if(toB)   toB.textContent = to;
    // Periods that start beyond the term are inactive
    row.classList.toggle('rp-beyond', from > term);
    from = to+1;
  });
}

function addRatePeriod(){
  readRatePeriodsFromDOM();
  const last = S.ratePeriods[S.ratePeriods.length-1] || {toYear:S.mortgageTerm, type:'fixed', rate:S.mortgageRate, rateMin:S.mortgageRate, rateMax:S.mortgageRate};
  // Insert a new period before the (auto-extending) last one, splitting the range.
  const prevTo = S.ratePeriods.length>=2 ? S.ratePeriods[S.ratePeriods.length-2].toYear : 0;
  const mid = Math.min(S.mortgageTerm-1, Math.max(prevTo+1, Math.round((prevTo + S.mortgageTerm)/2)));
  S.ratePeriods.splice(S.ratePeriods.length-1, 0, {
    toYear: mid, type:'fixed',
    rate:last.rate||S.mortgageRate, rateMin:last.rateMin||S.mortgageRate, rateMax:last.rateMax||S.mortgageRate,
  });
  renderRatePeriodRows();
  rerender();
}

function deleteRatePeriod(idx){
  readRatePeriodsFromDOM();
  if(S.ratePeriods.length <= 1) return;
  S.ratePeriods.splice(idx,1);
  renderRatePeriodRows();
  rerender();
}

/* ── DETAILED COSTS MODE UI ── */
// Config for the three editable cost lists. kind 'setup' items have basis
// fixed|pct; 'ongoing' items have basis weekly|monthly|yearly|pct + inflation.
const COST_LISTS = {
  ownSetup:    {rowsId:'ownSetupCostRows',   stateKey:'ownSetupCosts',   kind:'setup',   pctKey:'optPctBuyPrice'},
  ownOngoing:  {rowsId:'ownOngoingCostRows', stateKey:'ownOngoingCosts', kind:'ongoing', pctKey:'optPctPropertyValue'},
  rentOngoing: {rowsId:'rentOngoingCostRows',stateKey:'rentOngoingCosts',kind:'ongoing', pctKey:'optPctAnnualRent'},
};

// Seed detailed lists from the current simple inputs the first time the user
// switches modes, so results are identical at the moment of switching.
function defaultCostItems(key){
  if(key==='ownSetup')   return [{name:'', amount:S.setupCost, basis:S.setupCostType==='pct'?'pct':'fixed'}];
  if(key==='ownOngoing') return [{name:'', amount:S.ownOngoingCost, basis:S.ownOngoingCostType==='pct'?'pct':S.ownOngoingCostFreq, inflation:S.ownOngoingInflation}];
  return [{name:'', amount:S.rentOngoingCost, basis:S.rentOngoingCostType==='pct'?'pct':S.rentOngoingCostFreq, inflation:S.rentOngoingInflation}];
}

function ensureDetailedCostLists(side){
  const keys = side==='own' ? ['ownSetup','ownOngoing'] : ['rentOngoing'];
  keys.forEach(key=>{
    const sk = COST_LISTS[key].stateKey;
    if(!Array.isArray(S[sk]) || !S[sk].length) S[sk] = defaultCostItems(key);
  });
}

function updateCostsModeUI(){
  const ownDetailed  = S.ownCostsMode === 'detailed';
  const rentDetailed = S.rentCostsMode === 'detailed';
  document.querySelectorAll('#ownCostsModeGroup .seg-btn').forEach(b=>{
    b.classList.toggle('active', b.dataset.val === (ownDetailed ? 'detailed' : 'simple'));
  });
  document.querySelectorAll('#rentCostsModeGroup .seg-btn').forEach(b=>{
    b.classList.toggle('active', b.dataset.val === (rentDetailed ? 'detailed' : 'simple'));
  });
  $('ownCostsSimple').style.display    = ownDetailed ? 'none' : '';
  $('ownCostsDetailed').style.display  = ownDetailed ? '' : 'none';
  $('rentCostsSimple').style.display   = rentDetailed ? 'none' : '';
  $('rentCostsDetailed').style.display = rentDetailed ? '' : 'none';
}

function buildCostItemRow(key, item, idx, count){
  const cfg = COST_LISTS[key];
  const row = document.createElement('div');
  row.className = 'cost-item-row';
  row.dataset.idx = idx;
  const isPct = item.basis === 'pct';
  const sym = moneySymbol();
  const basisOpts = cfg.kind === 'setup'
    ? [['fixed', sym], ['pct', T(cfg.pctKey)]]
    : [['yearly', T('optPerYear')], ['monthly', T('optPerMonth')], ['weekly', T('optPerWeek')], ['pct', T(cfg.pctKey)]];
  const optsHtml = basisOpts.map(([v,l])=>`<option value="${v}"${item.basis===v?' selected':''}>${l}</option>`).join('');
  const inflHtml = cfg.kind === 'ongoing' ? `
    <div class="ci-line ci-infl-wrap" style="${isPct?'display:none':''}">
      <span class="ci-infl-label">${T('labelInflation')}</span>
      <input type="number" class="ci-infl" min="0" max="30" step="0.1" value="${Number(item.inflation)||0}"/>
      <span class="rp-unit">${T('unitPctPa')}</span>
    </div>` : '';
  row.innerHTML = `
    <div class="ci-head">
      <input type="text" class="ci-name" placeholder="${T('phCostName')}" value="${String(item.name||'').replace(/"/g,'&quot;')}"/>
      ${SharedIcon.button('trash', T('btnDelete'), 'ci-delete', count<=1?'disabled':'')}
    </div>
    <div class="ci-line">
      <div class="affix-wrap">
        <span class="prefix"${isPct?' hidden':''}>${sym}</span>
        <input class="affix-input money-input ci-amount${isPct?' has-suffix':''}" type="text" inputmode="numeric" data-min="0" data-max="1000000000000" value="${formatMoneyValue(item.amount||0)}"/>
        <span class="suffix"${isPct?'':' hidden'}>%</span>
      </div>
      <select class="sel-input ci-basis">${optsHtml}</select>
    </div>${inflHtml}`;
  // The period this row's amount was entered against, read back off the select
  // so an item that arrived without a basis records the one it actually shows.
  const basisSel = row.querySelector('.ci-basis');
  if(basisSel) basisSel.dataset.prev = basisSel.value;
  return row;
}

function renderCostItemRows(key){
  const cfg = COST_LISTS[key];
  const wrap = $(cfg.rowsId);
  if(!wrap) return;
  if(!Array.isArray(S[cfg.stateKey]) || !S[cfg.stateKey].length) S[cfg.stateKey] = defaultCostItems(key);
  wrap.innerHTML = '';
  S[cfg.stateKey].forEach((item,idx)=>{
    wrap.appendChild(buildCostItemRow(key, item, idx, S[cfg.stateKey].length));
  });
}

function readCostItemsFromDOM(key){
  const cfg = COST_LISTS[key];
  const rows = Array.from(document.querySelectorAll('#'+cfg.rowsId+' .cost-item-row'));
  if(!rows.length) return;
  S[cfg.stateKey] = rows.map(row=>{
    const item = {
      name:   row.querySelector('.ci-name')?.value || '',
      amount: Math.max(0, parseNum(row.querySelector('.ci-amount')?.value)),
      basis:  row.querySelector('.ci-basis')?.value || (cfg.kind==='setup'?'fixed':'yearly'),
    };
    if(cfg.kind === 'ongoing') item.inflation = Math.max(0, parseFloatSafe(row.querySelector('.ci-infl')?.value, 0));
    return item;
  });
}

function addCostItem(key){
  const cfg = COST_LISTS[key];
  readCostItemsFromDOM(key);
  if(!Array.isArray(S[cfg.stateKey])) S[cfg.stateKey] = defaultCostItems(key);
  S[cfg.stateKey].push(cfg.kind==='setup'
    ? {name:'', amount:0, basis:'fixed'}
    : {name:'', amount:0, basis:'yearly', inflation:0});
  renderCostItemRows(key);
  rerender();
}

function wireCostListEvents(key){
  const cfg = COST_LISTS[key];
  const wrap = $(cfg.rowsId);
  if(!wrap) return;
  /* Same conversion as the simple fields above, one row at a time: between
     periods, and between money and a "%" of what this list's "%" is a share
     of (a year of rent for renting costs, the price otherwise). The basis a
     row's amount was entered against lives on the select, because the row is
     rebuilt from state rather than kept around. Registered before the
     handlers below, and on `input` as well as `change`, so the converted
     amount is in the row before either rerenders. */
  const convertBasis = e=>{
    const sel = e.target;
    if(!sel.classList || !sel.classList.contains('ci-basis')) return;
    const from = sel.dataset.prev, to = sel.value;
    sel.dataset.prev = to;
    if(from === to) return;
    const amt = sel.closest('.cost-item-row')?.querySelector('.ci-amount');
    if(!amt || String(amt.value).trim()==='') return;
    const next = E.convertCostBasis(parseNum(amt.value), from, to, formCostBase(key==='rentOngoing' ? 'rent' : 'price'));
    if(next !== null) amt.value = formatMoneyValue(next);
  };
  wrap.addEventListener('input', convertBasis);
  wrap.addEventListener('change', convertBasis);
  wrap.addEventListener('click', e=>{
    const del = e.target.closest('.ci-delete');
    if(!del) return;
    readCostItemsFromDOM(key);
    const idx = parseInt(del.closest('.cost-item-row').dataset.idx);
    if(S[cfg.stateKey].length <= 1) return;
    S[cfg.stateKey].splice(idx,1);
    renderCostItemRows(key);
    rerender();
  });
  wrap.addEventListener('change', e=>{
    if(e.target.classList.contains('ci-basis')){
      const row = e.target.closest('.cost-item-row');
      const pct = e.target.value === 'pct';
      setCostUnit(row.querySelector('.affix-wrap'), pct, moneySymbol());
      const infl = row.querySelector('.ci-infl-wrap');
      if(infl) infl.style.display = pct ? 'none' : '';
    }
    rerender();
  });
  wrap.addEventListener('input', e=>{
    if(e.target.classList.contains('ci-amount')) SharedFmt.liveFormat(e.target, {maxDecimals:2});
    rerender();
  });
  wrap.addEventListener('blur', e=>{
    if(e.target.classList && e.target.classList.contains('ci-amount')) formatMoneyInput(e.target);
  }, true);
}

/* ── CAGR CALCULATOR ── */
function syncCagrDeleteButtons(){
  const rows = document.querySelectorAll('#cagrRows .cagr-row');
  rows.forEach(row=>{
    const btn = row.querySelector('.cagr-delete');
    if(btn) btn.disabled = rows.length <= 2;
  });
}
function buildCagrRow(year='', price=''){
  const row=document.createElement('div');
  row.className='cagr-row';
  row.innerHTML = `
    <input type="number" placeholder="${T('phCagrYear')}" class="cagr-year" min="1800" max="2200" step="1" value="${year}"/>
    <input type="text" inputmode="numeric" placeholder="${T('phCagrPrice')}" class="cagr-price money-input" data-money="true" data-min="0" data-max="1000000000000" value="${price}"/>
    ${SharedIcon.button('trash', T('btnDelete'), 'cagr-delete')}
  `;
  const priceEl = row.querySelector('.cagr-price');
  formatMoneyInput(priceEl);
  priceEl.addEventListener('input', ()=>{ SharedFmt.liveFormat(priceEl, {maxDecimals:2}); });
  priceEl.addEventListener('blur', ()=>{ formatMoneyInput(priceEl); rerender(); });
  return row;
}
function calcCAGR(){
  const pairs = Array.from(document.querySelectorAll('#cagrRows .cagr-row'))
    .map(row=>({
      y: parseFloat(row.querySelector('.cagr-year')?.value),
      p: parseNum(row.querySelector('.cagr-price')?.value)
    }))
    .filter(item=>!isNaN(item.y) && item.p>0);

  if(pairs.length < 2){ $('cagrResult').textContent=T('cagrNeedPoints'); return; }

  pairs.sort((a,b)=>a.y-b.y);
  const first=pairs[0], last=pairs[pairs.length-1];
  const n=last.y-first.y;
  if(n<=0){ $('cagrResult').textContent=T('cagrEndYearError'); return; }

  const cagr=(Math.pow(last.p/first.p, 1/n)-1)*100;
  $('cagrResult').textContent=T('cagrResult')(loc(cagr.toFixed(2)));
  $('houseGrowth').value=cagr.toFixed(2);
  rerender();
}
function updateCagrToolVisibility(show){
  const wrap = $('cagrToolWrap');
  const btn = $('cagrToolToggle');
  if(!wrap || !btn) return;
  wrap.style.display = show ? 'grid' : 'none';
  btn.textContent = show ? T('btnHideTool') : T('btnShowTool');
}

/* ── EVENTS ── */
/* An amount entered against one frequency is rescaled when that frequency
   moves, so $2,800 a month becomes $646.15 a week rather than quietly turning
   into a quarter of the rent. Wired first, so the amount in the field is
   already the converted one by the time the rerender below reads the form.
   A cost switched to a "% of value" basis is not money per period, so its
   frequency is left alone while that basis is selected. */
[['ownOngoingCost','ownOngoingCostFreq','ownOngoingCostType'],
 ['rentAmount','rentFreq',null],
 ['rentOngoingCost','rentOngoingCostFreq','rentOngoingCostType']
].forEach(([amountId, freqId, typeId])=>{
  SharedFreq.attachSelect($(freqId), $(amountId), {
    maxDecimals: 2,
    format: formatMoneyValue,
    skip: typeId ? (()=>$(typeId).value === 'pct') : null
  });
});

/* A cost's type moves it between money and a "%" of something, so the figure
   is restated against what the "%" is a share of rather than kept: $32,000 of
   setup on an $800,000 home becomes 4%, not 32,000%, and 4% becomes $32,000
   again. Year 1 costs the same either way (see convertCostBasis in engine.js,
   which the Sensitivity page converts through too). Wired before the rerender
   below, like the frequencies above, so the form it reads is already converted.
   The type it moves FROM is kept on the select and re-read whenever the form
   is (readInputs), because a Quick Start or an opened file sets it silently. */
COST_TYPES.forEach(({amountId, typeId, freqId, of})=>{
  const sel = $(typeId), amt = $(amountId);
  const asBasis = t => t==='pct' ? 'pct' : (freqId ? $(freqId).value : 'fixed');
  const sync = ()=>{ sel.dataset.prev = sel.value; };
  sync();
  sel.addEventListener('focus', sync);
  sel.addEventListener('mousedown', sync);
  const onType = ()=>{
    const from = sel.dataset.prev || sel.value, to = sel.value;
    sel.dataset.prev = to;
    if(from === to || String(amt.value).trim()==='') return;
    const next = E.convertCostBasis(parseNum(amt.value), asBasis(from), asBasis(to), formCostBase(of));
    if(next !== null) amt.value = formatMoneyValue(next);
  };
  sel.addEventListener('input', onType);
  sel.addEventListener('change', onType);
});

['propertyPrice','downPaymentPct','monthlyBudget','riskFreeRate','horizon',
 'mortgageRate','mortgageTerm','houseGrowth','sellingCostPct','setupCost','setupCostType',
 'ownOngoingCost','ownOngoingCostFreq','ownOngoingCostType','ownOngoingInflation',
 'rentAmount','rentFreq','rentInflation','rentOngoingCost','rentOngoingCostFreq','rentOngoingCostType','rentOngoingInflation',
 'rtbBuyYear','monthlyBudgetIncrease','initialCash','currencySymbol','generalInflation'
].forEach(id=>{
  const el=$(id); if(!el) return;
  ['input','change'].forEach(ev=>el.addEventListener(ev, ()=>{
    if(el.matches('[data-money="true"]') && ev==='change') formatMoneyInput(el);
    rerender();
  }));
});

$('rtbEnabled').addEventListener('change', rerender);
// Show in today's money re-reads the page; the plan underneath does not move.
$('showReal').addEventListener('change', rerender);
$('costInterestOnly').addEventListener('change', rerender);

document.querySelectorAll('[data-money="true"]').forEach(el=>{
  el.addEventListener('input', ()=>{ SharedFmt.liveFormat(el, {maxDecimals:2}); });
  el.addEventListener('blur', ()=>{ formatMoneyInput(el); rerender(); });
});

document.querySelectorAll('input[name="mortgageType"]').forEach(r=>{
  r.addEventListener('change',()=>{
    document.querySelectorAll('.radio-opt').forEach(o=>o.classList.remove('selected'));
    r.closest('.radio-opt').classList.add('selected');
    rerender();
  });
});

// Mortgage mode segmented control (Simple / Detailed)
document.querySelectorAll('#mortgageModeGroup .seg-btn').forEach(btn=>{
  btn.addEventListener('click',()=>{
    const mode = btn.dataset.val;
    if(mode === S.mortgageMode) return;
    S.mortgageMode = mode;
    if(mode === 'detailed' && (!Array.isArray(S.ratePeriods) || !S.ratePeriods.length)){
      S.ratePeriods = defaultRatePeriods();
    }
    updateMortgageModeUI();
    if(mode === 'detailed') renderRatePeriodRows();
    rerender();
  });
});

// Costs mode segmented controls (Simple / Detailed)
[['ownCostsModeGroup','ownCostsMode','own'],['rentCostsModeGroup','rentCostsMode','rent']].forEach(([groupId, modeKey, side])=>{
  document.querySelectorAll('#'+groupId+' .seg-btn').forEach(btn=>{
    btn.addEventListener('click',()=>{
      const mode = btn.dataset.val;
      if(mode === S[modeKey]) return;
      S[modeKey] = mode;
      if(mode === 'detailed'){
        ensureDetailedCostLists(side);
        if(side==='own'){ renderCostItemRows('ownSetup'); renderCostItemRows('ownOngoing'); }
        else { renderCostItemRows('rentOngoing'); }
      }
      updateCostsModeUI();
      rerender();
    });
  });
});

// Detailed costs: add items
$('addOwnSetupCost').addEventListener('click', ()=>addCostItem('ownSetup'));
$('addOwnOngoingCost').addEventListener('click', ()=>addCostItem('ownOngoing'));
$('addRentOngoingCost').addEventListener('click', ()=>addCostItem('rentOngoing'));
Object.keys(COST_LISTS).forEach(wireCostListEvents);

// Rate schedule: add a period
$('addRatePeriod').addEventListener('click', addRatePeriod);

// Rate schedule: edit / delete / change type (event delegation)
$('ratePeriodRows').addEventListener('click',(e)=>{
  const del = e.target.closest('.rp-delete');
  if(del){
    const row = del.closest('.rate-period-row');
    deleteRatePeriod(parseInt(row.dataset.idx));
  }
});
$('ratePeriodRows').addEventListener('change',(e)=>{
  if(e.target.classList.contains('rp-type')){
    // Toggle fixed/floating inputs for this row, then recompute
    const row = e.target.closest('.rate-period-row');
    const floating = e.target.value === 'floating';
    row.querySelector('.rp-fixed-wrap').style.display = floating ? 'none' : '';
    row.querySelector('.rp-float-wrap').style.display = floating ? '' : 'none';
  }
  rerender();
});
$('ratePeriodRows').addEventListener('input',(e)=>{
  if(e.target.classList.contains('rp-to')) syncRatePeriodLabels();
  rerender();
});

document.querySelectorAll('.ctrl-tab').forEach(btn=>{
  btn.addEventListener('click',()=>{
    document.querySelectorAll('.ctrl-tab').forEach(b=>b.classList.remove('active'));
    document.querySelectorAll('.ctrl-panel').forEach(p=>p.classList.remove('active'));
    btn.classList.add('active');
    $('tab-'+btn.dataset.tab).classList.add('active');
  });
});

document.querySelectorAll('.tab-btn').forEach(btn=>{
  btn.addEventListener('click',()=>{
    document.querySelectorAll('.tab-btn').forEach(b=>b.classList.remove('active'));
    btn.classList.add('active');
    activeTable=btn.dataset.table;
    const state = { rows: latestRows, rtbRows: null };
    // Re-derive rtbRows from latestRows is complex — just call updateDetailTable with cached rtbRows
    if(latestRows.length) updateDetailTable(latestRows, cachedRtbRows);
  });
});

document.querySelectorAll('.graph-btn').forEach(btn=>{
  btn.addEventListener('click',()=>{
    document.querySelectorAll('.graph-btn').forEach(b=>b.classList.remove('active'));
    btn.classList.add('active');
    activeGraph=btn.dataset.graph;
    if(latestRows.length){ renderChart(latestRows); }
  });
});

$('downloadBtn').addEventListener('click', downloadCsv);
$('chartResetZoom').addEventListener('click',()=>{ if(chartInstance) chartInstance.resetZoom(); });
$('themeToggle').addEventListener('click',()=>{
  document.body.classList.toggle('light');
  $('themeToggle').textContent = document.body.classList.contains('light') ? '🌙 Dark' : '☀️ Light';
  localStorage.setItem('pf-theme', document.body.classList.contains('light') ? 'light' : 'dark');
  syncDetailHeaderLayout();
  if(latestRows.length) renderChart(latestRows);
});
// Apply persisted theme on load (body defaults to light; remove class if stored dark)
if(localStorage.getItem('pf-theme')==='dark'){document.body.classList.remove('light');$('themeToggle').textContent='☀️ Light';}
window.addEventListener('resize', syncDetailHeaderLayout);
$('chartCanvas').addEventListener('mouseleave',()=>{ $('hoverBox').textContent=T('chartHoverHint'); });
$('cagrCalc').addEventListener('click', calcCAGR);
$('cagrToolToggle').addEventListener('click',()=>{
  const show = $('cagrToolWrap').style.display === 'none';
  updateCagrToolVisibility(show);
});
$('cagrAddRow').addEventListener('click',()=>{
  $('cagrRows').appendChild(buildCagrRow());
  syncCagrDeleteButtons();
});
$('cagrRows').addEventListener('click',(e)=>{
  const btn = e.target.closest('.cagr-delete');
  if(!btn) return;
  const rows = document.querySelectorAll('#cagrRows .cagr-row');
  if(rows.length <= 2) return;
  btn.closest('.cagr-row')?.remove();
  syncCagrDeleteButtons();
});
$('cagrRows').addEventListener('blur',(e)=>{
  const input = e.target.closest('.cagr-price');
  if(!input) return;
  formatMoneyInput(input);
}, true);

/* Slider readouts take a typed value and every slider names its ends:
   SharedSlider (shared.js) does both, for this page and every other tool. */

/* ── INIT ── */
// Populate data-tip from centralised RVO_TIPS (tooltips.js)
if(window.RVO_APPLY_TIPS) RVO_APPLY_TIPS(RVO_TIPS);
applyLang();
syncMoneyInputs();
syncCagrDeleteButtons();
updateCagrToolVisibility(false);
updateMortgageModeUI();
updateCostsModeUI();
rerender();

/* The year-by-year table is the most specific thing on the page, so it
   opens closed under its own header; the CSV button exports it either way. */
SharedFold.attach($('detailSection'), {
  key: 'rentvsownhouse',
  bodies: ['#tableUnitNote', '#tableTabs', '#detailTableWrap'],
  onOpen: syncDetailHeaderLayout
});

/* The page has no Reset button — every Quick Start city already opens with a
   full resetAll() — but the audit harness still needs a documented way back to
   the default model before it checks the engine against its replay. */
window.__RVO = { resetAll: resetAll };

/* ── Mini cache ────────────────────────────────────────────────────────────
   Persist the scalar inputs (form controls, read back into S by readInputs)
   plus the parts of S that live only in JS — the mortgage/costs modes and the
   editable rate-period and cost-item collections — so a returning user keeps
   their full model. */
/* A plan saved before Show in today's money existed was read in future's
   money, and opens that way, so its figures mean what they meant. A cache,
   a scenario file and a link all come through here. */
function migrateShowReal(saved){
  const f = saved && (saved.__fields || saved);
  if(f && typeof f === 'object' && !Object.prototype.hasOwnProperty.call(f, 'c:showReal')) $('showReal').checked = false;
}
/* The Detailed cost rows are drawn from S, like the rate periods above them,
   so a restored cache, file or link shows the lists it carries, and the rows
   an earlier plan left on the page are never read back over them. */
function renderDetailedCostRows(){
  Object.keys(COST_LISTS).forEach(key=>{
    const cfg = COST_LISTS[key], wrap = $(cfg.rowsId);
    if(!wrap) return;
    if(Array.isArray(S[cfg.stateKey]) && S[cfg.stateKey].length) renderCostItemRows(key);
    else wrap.innerHTML = '';
  });
}
persist = Persist.init('rentvsownhouse', {
  onRestore: function(saved){
    migrateShowReal(saved);
    updateMortgageModeUI();
    renderRatePeriodRows();
    renderDetailedCostRows();
    updateCostsModeUI();
    rerender();
  },
  extra: {
    save: function(){
      return {
        mortgageMode: S.mortgageMode, ratePeriods: S.ratePeriods,
        ownCostsMode: S.ownCostsMode, rentCostsMode: S.rentCostsMode,
        ownSetupCosts: S.ownSetupCosts, ownOngoingCosts: S.ownOngoingCosts,
        rentOngoingCosts: S.rentOngoingCosts
      };
    },
    restore: function(e){
      if(!e || typeof e !== 'object') return;
      ['mortgageMode','ratePeriods','ownCostsMode','rentCostsMode',
       'ownSetupCosts','ownOngoingCosts','rentOngoingCosts'].forEach(function(k){
        if(e[k] !== undefined) S[k] = e[k];
      });
    }
  }
});
// One namespace for the English and Indonesian pages, so a file saved on one
// opens on the other.
SharedScenario.mount('.quick-start-row', { tool: 'rentvsownhouse', persist: persist, onLoaded: qsReset });

/* A link from the assumptions page, #qs=<city>/<home>, opens on that
   scenario. It rides in the hash so a search engine sees one page, not one
   address per home (_ref/crawl-check.mjs); ?qs= is how those links were
   written until November 2026 and still opens. Either is taken off the
   address once loaded, so a reload restores the reader's edits rather than
   the preset again. */
qsReset();
(function(){
  let want = null, inHash = false;
  try { want = new URLSearchParams(location.search).get('qs'); } catch(e){}
  if(!want){
    const m = /^#qs=([^&]+)$/.exec(location.hash);
    if(m){ try { want = decodeURIComponent(m[1]); inHash = true; } catch(e){} }
  }
  if(!want || !QS || !QS.preset(want)) return;
  applyPreset(want);
  try { history.replaceState(null, '', location.pathname + (inHash ? location.search : location.hash)); } catch(e){}
})();

/* ── AI assistant links (SharedAgent in shared.js) ─────────────────────────
   #load&qs=<city>[/<home>]&<field id>=<value>... opens the page set up by a
   chatbot. The fields need nothing here; the Quick Start is the city picker's
   own applyPreset, and what lives in S rather than in a field arrives as a
   compact list, each switching its section to Detailed:
     ratePeriods=<years>:<rate>,...   the mortgage's rate periods in order, each
         a length in years and a rate in %/yr (or <low>-<high>, floating). As
         in the Detailed rows, the last period runs to the end of the mortgage
         term whatever length it is given, and one that starts after the term
         does not count.
     ownSetupCosts=<label>:<amount>[:fixed|pct],...
     ownOngoingCosts=<label>:<amount>[:<freq>[:<growth>]],...
     rentOngoingCosts=<label>:<amount>[:<freq>[:<growth>]],...
         <freq> is what a row's selector saves (yearly, monthly, weekly, pct);
         an amount written with % is pct; <growth> is the row's %/yr, else the
         section's simple-mode growth.
   json= takes the same state in its saved shape (the keys of extra above),
   checked the same way. agent-notes.md documents all of it for the AI
   section. Every name here is a saved handle already, and stays one. */
const AGENT_MAX_ITEMS = 50;
const AGENT_TEXT = {
  en: { years: (a, b) => a === b ? 'year ' + a : 'years ' + a + ' to ' + b, at: ' at ', to: ' to ', json: 'Detailed settings',
        shape: 'expected ', first: n => 'only the first ' + n + ' were used' },
  id: { years: (a, b) => a === b ? 'tahun ' + a : 'tahun ' + a + ' sampai ' + b, at: ': ', to: ' sampai ', json: 'Pengaturan rinci',
        shape: 'seharusnya ', first: n => 'hanya ' + n + ' pertama yang dipakai' }
};
const AGENT_SHAPE = {
  ratePeriods: '<years>:<rate>',
  ownSetup: '<label>:<amount>[:fixed|pct]',
  ownOngoing: '<label>:<amount>[:<freq>[:<growth>]]',
  rentOngoing: '<label>:<amount>[:<freq>[:<growth>]]'
};
const agentSet = { schedule: false };   // what this link's lists and json set
function agentT(){ return AGENT_TEXT[lang] || AGENT_TEXT.en; }
// A cost row's name, as plain text on one line.
function agentLabel(v){ return String(v == null ? '' : v).replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 80); }
// A number pulled inside [lo, hi], said in the banner when it moves.
function agentWithin(api, key, given, n, lo, hi){
  const u = Math.min(hi, Math.max(lo, n));
  if(u !== n) api.clamp(key, String(given), String(u));
  return u;
}
function agentBasis(cfg, text){
  const s = String(text).trim().toLowerCase();
  const opts = cfg.kind === 'setup' ? [['fixed', null], ['pct', cfg.pctKey]]
    : [['yearly', 'optPerYear'], ['monthly', 'optPerMonth'], ['weekly', 'optPerWeek'], ['pct', cfg.pctKey]];
  for(const [v, k] of opts) if(s === v || (k && s === String(T(k)).toLowerCase())) return v;
  return null;
}
function agentPeriodText(list, api){
  const t = agentT(), term = api.num('mortgageTerm', DEFAULTS.mortgageTerm);
  return E.normalizeRatePeriods(list, term, api.num('mortgageRate', DEFAULTS.mortgageRate)).map(p =>
    t.years(p.from, p.to) + t.at + (p.max > p.min ? pctText(p.min) + t.to + pctText(p.max) : pctText(p.min))
  ).join(', ');
}
function agentCostText(cfg, list, api){
  const sym = api.field('currencySymbol') || '$';
  const per = { yearly: 'optPerYear', monthly: 'optPerMonth', weekly: 'optPerWeek' };
  return list.map(it => {
    const amt = it.basis === 'pct' ? loc(+(+it.amount).toFixed(2)) + T(cfg.pctKey)
      : sym + formatMoneyValue(it.amount) + (per[it.basis] ? ' ' + T(per[it.basis]) : '');
    return (it.name ? it.name + ' ' : '') + amt;
  }).join(', ');
}
// One rate period, from a compact item or a json object; null when unreadable.
function agentPeriod(api, rateText, rateLo, rateHi){
  const rate = v => { const n = api.number(v); return isFinite(n) ? agentWithin(api, 'ratePeriods', v, n, 0, 40) : NaN; };
  if(rateLo !== undefined){
    let lo = rate(rateLo), hi = rate(rateHi);
    if(!isFinite(lo) || !isFinite(hi)) return null;
    if(lo > hi) [lo, hi] = [hi, lo];
    return {type: 'floating', rate: (lo + hi)/2, rateMin: lo, rateMax: hi};
  }
  const r = rate(rateText);
  return isFinite(r) ? {type: 'fixed', rate: r, rateMin: r, rateMax: r} : null;
}
function agentRatePeriods(raw, extra, api){
  const t = agentT(), items = api.items(raw), out = [];
  if(items.length > AGENT_MAX_ITEMS) api.error('ratePeriods: ' + t.first(AGENT_MAX_ITEMS));
  let to = 0;
  items.slice(0, AGENT_MAX_ITEMS).forEach(parts => {
    const bad = () => api.error('ratePeriods "' + parts.join(':') + '": ' + t.shape + AGENT_SHAPE.ratePeriods);
    const yrs = api.number(parts[0]);
    if(parts.length !== 2 || !isFinite(yrs)) return bad();
    const m = /^(.+?)\s*-\s*(.+)$/.exec(parts[1]);
    const p = m ? agentPeriod(api, null, m[1], m[2]) : agentPeriod(api, parts[1]);
    if(!p) return bad();
    to += agentWithin(api, 'ratePeriods', parts[0], Math.round(yrs), 1, 50);
    out.push(Object.assign({toYear: to}, p));
  });
  if(!out.length) return false;
  extra.mortgageMode = 'detailed';
  extra.ratePeriods = out;
  agentSet.schedule = true;
  return { value: agentPeriodText(out, api) };
}
// One cost row; parts are [label, amount, basis?, growth?] as text.
function agentCostItem(key, api, parts, inflationDefault){
  const cfg = COST_LISTS[key], setup = cfg.kind === 'setup', name = cfg.stateKey;
  let amt = api.number(parts[1]);
  if(!isFinite(amt)) return null;
  const pct = /%\s*$/.test(String(parts[1]));
  let basis = pct ? 'pct' : (setup ? 'fixed' : 'yearly');
  if(parts[2] != null && String(parts[2]).trim() !== ''){
    const b = agentBasis(cfg, parts[2]);
    if(!b || (pct && b !== 'pct')) return null;
    basis = b;
  }
  amt = agentWithin(api, name, parts[1], amt, 0, 1e12);
  const item = {name: agentLabel(parts[0]), amount: amt, basis};
  if(!setup){
    let g = inflationDefault;
    if(parts[3] != null && String(parts[3]).trim() !== ''){
      g = api.number(parts[3]);
      if(!isFinite(g)) return null;
      g = agentWithin(api, name, parts[3], g, 0, 30);
    }
    item.inflation = g;
  }
  return item;
}
function agentCostList(key){
  const cfg = COST_LISTS[key], side = key === 'rentOngoing' ? 'rent' : 'own';
  return function(raw, extra, api){
    const t = agentT(), items = api.items(raw), out = [];
    if(items.length > AGENT_MAX_ITEMS) api.error(cfg.stateKey + ': ' + t.first(AGENT_MAX_ITEMS));
    const grow = api.num(side + 'OngoingInflation', 0);
    items.slice(0, AGENT_MAX_ITEMS).forEach(parts => {
      const item = parts.length >= 2 && parts.length <= (cfg.kind === 'setup' ? 3 : 4) ? agentCostItem(key, api, parts, grow) : null;
      if(item) out.push(item);
      else api.error(cfg.stateKey + ' "' + parts.join(':') + '": ' + t.shape + AGENT_SHAPE[key]);
    });
    if(!out.length) return false;
    extra[cfg.stateKey] = out;
    extra[side + 'CostsMode'] = 'detailed';
    return { value: agentCostText(cfg, out, api) };
  };
}
const AGENT_LISTS = { ownSetupCosts: 'ownSetup', ownOngoingCosts: 'ownOngoing', rentOngoingCosts: 'rentOngoing' };
// json=: the saved shape of extra, each part checked as its compact list is.
function agentJson(obj, extra, api){
  if(!obj || typeof obj !== 'object' || Array.isArray(obj)) return false;
  const done = [], num = v => typeof v === 'number' ? v : api.number(v);
  Object.keys(obj).forEach(k => {
    const v = obj[k];
    if(/^(mortgage|ownCosts|rentCosts)Mode$/.test(k)){
      if(v === 'simple' || v === 'detailed'){ extra[k] = v; done.push(k); }
      else api.error('json.' + k + ': simple | detailed');
      return;
    }
    if(k !== 'ratePeriods' && !AGENT_LISTS[k]){ api.unknown('json.' + k); return; }
    if(!Array.isArray(v)){ api.error('json.' + k + ': [ ]'); return; }
    const out = [];
    v.slice(0, AGENT_MAX_ITEMS).forEach(o => {
      if(!o || typeof o !== 'object') return;
      let item = null;
      if(k === 'ratePeriods'){
        const floating = o.type === 'floating';
        item = floating ? agentPeriod(api, null, o.rateMin, o.rateMax) : agentPeriod(api, o.rate);
        const to = num(o.toYear);
        if(item && isFinite(to)) item = Object.assign({toYear: agentWithin(api, 'ratePeriods', o.toYear, Math.round(to), 1, 50)}, item);
        else item = null;
      } else {
        const key = AGENT_LISTS[k], side = key === 'rentOngoing' ? 'rent' : 'own';
        item = agentCostItem(key, api, [o.name, o.amount, o.basis, o.inflation], api.num(side + 'OngoingInflation', 0));
      }
      if(item) out.push(item);
      else api.error('json.' + k + ': ' + JSON.stringify(o).slice(0, 60));
    });
    if(!out.length) return;
    extra[k] = out;
    // A list on its own still switches its section, as the compact lists do.
    const mode = k === 'ratePeriods' ? 'mortgageMode' : (k === 'rentOngoingCosts' ? 'rentCostsMode' : 'ownCostsMode');
    if(!Object.prototype.hasOwnProperty.call(obj, mode)) extra[mode] = 'detailed';
    if(k === 'ratePeriods') agentSet.schedule = true;
    done.push(k);
  });
  if(!done.length) return false;
  return { value: done.map(k => { const d = agentDescribe(k); return d ? d.label : k; }).join(', ') };
}
/* Fields that only count in one mode: Interest Only and its cost toggle live
   in the Detailed mortgage, and a staged schedule ignores the one rate. So a
   link naming those switches the mortgage to Detailed on one fixed period at
   the link's rate (what Simple computes), and a Detailed section a list
   switched on gets its other lists from the Simple fields, as the Detailed
   button seeds them, so the figures the link left alone stay as they were. */
function agentPatch(extra, api){
  const term = api.num('mortgageTerm', DEFAULTS.mortgageTerm), rate = api.num('mortgageRate', DEFAULTS.mortgageRate);
  const one = () => [{toYear: term, type: 'fixed', rate, rateMin: rate, rateMax: rate}];
  if(!agentSet.schedule){
    if(extra.mortgageMode === 'detailed'){
      if(api.given('mortgageRate') || !Array.isArray(extra.ratePeriods) || !extra.ratePeriods.length) extra.ratePeriods = one();
    } else if(api.given('mortgageType') || api.given('costInterestOnly')){
      extra.mortgageMode = 'detailed';
      extra.ratePeriods = one();
    }
  }
  const seed = {
    ownSetup: () => [{name: '', amount: api.num('setupCost', 0), basis: api.field('setupCostType') === 'pct' ? 'pct' : 'fixed'}],
    ownOngoing: () => [{name: '', amount: api.num('ownOngoingCost', 0),
      basis: api.field('ownOngoingCostType') === 'pct' ? 'pct' : (api.field('ownOngoingCostFreq') || 'yearly'), inflation: api.num('ownOngoingInflation', 0)}],
    rentOngoing: () => [{name: '', amount: api.num('rentOngoingCost', 0),
      basis: api.field('rentOngoingCostType') === 'pct' ? 'pct' : (api.field('rentOngoingCostFreq') || 'yearly'), inflation: api.num('rentOngoingInflation', 0)}]
  };
  [['ownCostsMode', ['ownSetup', 'ownOngoing']], ['rentCostsMode', ['rentOngoing']]].forEach(([mode, keys]) => {
    if(extra[mode] !== 'detailed') return;
    keys.forEach(key => {
      const sk = COST_LISTS[key].stateKey;
      if(!Array.isArray(extra[sk]) || !extra[sk].length) extra[sk] = seed[key]();
    });
  });
}
function agentDescribe(key){
  const map = {
    ratePeriods: ['labelRateSchedule', 'rateScheduleRow'],
    ownSetupCosts: ['labelSetupCosts', 'ownSetupCostRows'],
    ownOngoingCosts: ['labelOwnOngoing', 'ownOngoingCostRows'],
    rentOngoingCosts: ['labelRentOngoing', 'rentOngoingCostRows']
  };
  if(key === 'json') return { label: agentT().json, el: null };
  const m = Object.prototype.hasOwnProperty.call(map, key) ? map[key] : null;
  return m ? { label: T(m[0]), el: $(m[1]) } : null;
}
if(window.SharedAgent) SharedAgent.register({
  tool: 'rentvsownhouse',
  // A city alone opens its usual home, as the picker does.
  preset: function(key){
    const sid = String(key || '').trim().toLowerCase();
    if(!QS || !QS.preset(sid)) return false;
    applyPreset(sid);
    return QS.label(sid, lang);
  },
  compact: {
    ratePeriods: agentRatePeriods,
    ownSetupCosts: agentCostList('ownSetup'),
    ownOngoingCosts: agentCostList('ownOngoing'),
    rentOngoingCosts: agentCostList('rentOngoing')
  },
  json: agentJson,
  patch: agentPatch,
  describe: agentDescribe
});

})();
