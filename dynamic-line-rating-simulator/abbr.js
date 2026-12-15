/* ── ABBREVIATIONS: this tool's terms (SharedAbbr in ../shared.js) ──
   Loaded right after shared.js on every page of this tool. Its readers rate power lines, so
   kV, A and °C are left alone; only the names a line engineer may not have met are explained. */
SharedAbbr.glossary('dynamic-line-rating-simulator', {
  DLR:    ['Dynamic Line Rating', 'a line\'s current limit worked out from the weather it is in, hour by hour'],
  ACSR:   ['Aluminium Conductor Steel Reinforced', 'aluminium strands round a steel core'],
  CIGRE:  ['Conseil International des Grands Réseaux Électriques', 'the international council on large electric systems'],
  TB:     ['Technical Brochure', 'CIGRE\'s numbered reports; TB 601 (2014) is its thermal rating method'],
  IEEE:   ['Institute of Electrical and Electronics Engineers', 'Std 738 is its method for a conductor\'s temperature and current'],
  POWER:  ['Prediction Of Worldwide Energy Resources', 'NASA\'s free weather and solar data, worldwide, hourly from 2001'],
  MERRA:  ['Modern-Era Retrospective analysis for Research and Applications', 'NASA\'s reanalysis of the weather since 1980'],
  CERES:  ['Clouds and the Earth\'s Radiant Energy System', 'NASA\'s satellites measuring sunlight at the ground'],
  SCADA:  ['Supervisory Control and Data Acquisition', 'the system that logs a network\'s currents and switch states'],
});
