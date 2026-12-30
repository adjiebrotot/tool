/* What the method gives where the answer is known. _audit/run.mjs works each out again and holds it to these. */
export const CHECKED = {
  farms: [
    { k: 'collgar', name: 'Collgar, Western Australia', of: '111 turbines, 2012 to 2020', wind: 'Open record', real: 'measured', got: -0.042 },
    { k: 'warradarge', name: 'Warradarge, Western Australia', of: '51 turbines, 2021', wind: 'Open record', real: 'measured', got: 0.046 },
    { k: 'emudowns', name: 'Emu Downs, Western Australia', of: '48 turbines, 2007', wind: 'Open record', real: 'published', got: -0.023 },
    { k: 'lhbTyped', name: 'La Haute Borne, France', of: '4 turbines, 2014 and 2015', wind: 'Open record, average typed', real: 'measured', got: [0.014, 0.027] },
    { k: 'lhbOwn', name: 'La Haute Borne, France', of: '4 turbines, 2014 and 2015', wind: 'Measured at the turbines', real: 'measured', got: [0.010, 0.026] },
    { k: 'lhbOpen', name: 'La Haute Borne, France', of: '4 turbines, 2014 and 2015', wind: 'Open record alone', real: 'measured', got: [0.648, 0.749] },
  ],
  wakes: [
    { k: 'hornsrev', name: 'Horns Rev 1, Denmark', n: 80, real: 0.124, main: 0.115, up: 0.158 },
    { k: 'anholt', name: 'Anholt, Denmark', n: 111, real: 0.041, main: 0.071, up: 0.107 },
    { k: 'hkn', name: 'Hollandse Kust Noord, Netherlands', n: 80, real: 0.101, main: 0.082, up: 0.119 },
  ],
};
