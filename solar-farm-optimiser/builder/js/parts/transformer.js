import { stationFacts, stationGroups } from './station.js';
import { CONCRETE, DARK, WHITE } from './common.js';
export default { kind: 'transformer', page: 'transformer-station', group: 'inv', name: 'Transformer station', words: 'transformer mva step up string station', station: true, resize: ['padW', 'padL'],
  about: 'Collects the string inverters around it and steps their voltage up.',
  shape: (p, [w, l]) => [['r', -w / 2, -l / 2, w, l, 'pad'], ['r', -1.5, -3.2, 3, 6.4, 'body'], ['c', 0, 0.7, 0.9, 'body'], ['c', 0, -0.7, 0.9, 'body']],
  solid: (p, [w, l]) => [{ box: [w, l, 0.12], at: [0, 0, 0], c: CONCRETE }, { box: [2.4, 3, 2.3], at: [0, -1.2, 0.12], c: DARK }, { box: [2.4, 2.6, 2.5], at: [0, 1.8, 0.12], c: WHITE }],
  kit: (p, wl, J) => [{ piece: (p.mw || J.K.stationMW) > 3 ? 'tx5' : 'tx2', at: [0, -1.4], turn: 90 }, { piece: 'rmu', at: [0, 3.1], turn: 90 }],
  groups: stationGroups('Rating', 'MVA'), facts: (p, S) => stationFacts(p, S).filter(r => r[0] !== 'Type') };
