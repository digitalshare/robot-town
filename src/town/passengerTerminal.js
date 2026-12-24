import { MAT } from '../materials/palette.js';

export const gateX = 7;
export const deck = 5.94;
export const waitingZ = seat => -3.5 - seat * 1.2;
export const boardingTime = 2;

// The gate sits above the freight line. The shuttle backs onto the raised
// concourse with the cabin floor flush against its striped edge.
export function passengerTerminal(block, origin, accent) {
  const x = origin + gateX;
  block(MAT.wallDark, x, deck - .36, -5.25, 6, .64, 5.7);
  block(MAT.slab, x, deck - .06, -5.25, 6, .12, 5.7);
  block(accent, x, deck - .25, -2.38, 6, .15, .08);
  block(MAT.wallGray, x - 2.3, deck / 2 - .4, -5, 1.6, deck, 2);
  block(MAT.solar, x - 2.3, deck / 2, -3.98, .85, deck - 1, .08);
  block(MAT.wallDark, x - 3.5, -.2, -5, 4, .4, 2);
  for (const side of [-1, 1]) {
    block(MAT.wallDark, x + side * 2.7, deck - 7.9, -7.5, .42, 15, .42);
    block(MAT.wallWhite, x + side * 2.7, deck + 1.2, -7.5, .18, 2.4, .18);
    block(MAT.cyanSoft, x + side * 1.5, deck + .03, -2.6, 2.4, .06, .14);
    for (let i = 0; i < 3; i++) {
      block(accent, x + side * .64, deck + .015, waitingZ(i), .16, .03, .68);
    }
  }
  block(MAT.wallWhite, x, deck + 2.4, -7.1, 6.2, .22, 2.3);
  block(accent, x, deck + 2.37, -5.93, 6.2, .14, .08);
  block(MAT.solar, x, deck + 1.58, -7.55, 4.8, 1, .22);
  block(MAT.screen, x, deck + 1.58, -7.42, 4.4, .64, .06);
  block(MAT.wallWhite, x + 2, deck + .24, -5, .9, .48, 3);
  block(accent, x + 2, deck + .52, -5, .94, .12, 3.1);
}
