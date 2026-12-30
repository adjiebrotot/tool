/* The signs and labels in the 3D model come in a maker's standard sizes, each kind at its own
   proportions (a danger sign 3:2, an operating label 3:1), as AS 1319, ISO 7010 and ANSI Z535 signs
   are bought. A part says how much room a sign has; the sign takes the largest standard size that
   fits it, so it is never stretched to the face it hangs on, and a bigger piece of plant gets the
   same sign, not a wider one. What a sign says, and how it looks, is plates.js.

   a: width over height. A kind not listed here (a rating plate) is drawn to the plate's own size. */

export const SIGNS = {
  hv:        { a: 3 / 2 },   // danger, high voltage: on plant and barriers
  keepout:   { a: 3 / 2 },   // danger, high voltage, keep out: the fence and the gates
  climb:     { a: 2 / 3 },   // danger, do not climb: structures, towers and masts
  cap:       { a: 3 / 2 },   // danger, stored charge: a capacitor bank's fence
  autostart: { a: 3 / 2 },   // warning, starts on its own: a standby generator
  ear:       { a: 1 },       // wear hearing protection: a picture, no words
  label:     { a: 3 },       // an operating label: the bay, the switch and its tag
  bay:       { a: 3 },       // a bay's name board
  bus:       { a: 3 },       // a busbar's name board
  phase:     { a: 1 },       // a phase plate: the phase's letter on its colour
  tag:       { a: 3 },       // a number plate: the piece's designation alone, in large characters
  unit:      { a: 2 },       // a transformer's number, the largest on the tank
  room:      { a: 2 },       // a door's sign: the room behind it
  kiosk:     { a: 4 },       // a marshalling kiosk's name
  board:     { a: 6 },       // a building's name board, over its main door
  access:    { a: 4 },       // a generator enclosure's access door
  height:    { a: 1 },       // the greatest height that passes, on a road's height bar
  tower:     { a: 4 / 3 },   // a tower's number plate
  name:      { a: 2 },       // the site's name board at the gate
  brand:     { a: 2 },       // the maker's badge
};
// The widths a sign is made in, largest first (metres)
const WIDTHS = [2.4, 1.8, 1.2, 0.9, 0.6, 0.45, 0.3, 0.225, 0.15, 0.1, 0.075, 0.05];

// The size [w, h] a sign of this kind takes in a space w by h; a plate keeps w by h
export function signSize(kind, w, h) {
  const s = SIGNS[kind];
  if (!s) return [w, h];
  const room = Math.min(w, h * s.a) + 1e-9;
  const W = WIDTHS.find(x => x <= room) || WIDTHS[WIDTHS.length - 1];
  return [W, W / s.a];
}
