// Run after `npm run tsc`: node scripts/test-matte-refine.js
const assert = require("assert");
const {
  erode,
  erosionRadius,
  fadeBackgroundTraces,
} = require("../export/common/matte-refine");

// A 40x40 image: a 20x20 opaque square in the middle.
const W = 40;
const H = 40;
const square = (inset) => {
  const mask = Buffer.alloc(W * H);
  for (let y = 10 + inset; y < 30 - inset; y++)
    for (let x = 10 + inset; x < 30 - inset; x++) mask[y * W + x] = 255;
  return mask;
};

// EROSION
const eroded = erode(square(0), W, H, 2);
const opaque = (mask) => mask.reduce((n, v) => n + (v === 255 ? 1 : 0), 0);
assert.strictEqual(opaque(square(0)), 400);
assert.strictEqual(opaque(eroded), 16 * 16, "a radius 2 erosion cuts 2 px off each side");
assert.deepStrictEqual([...eroded], [...square(2)], "erosion must keep the shape");

// The radius follows how far the 1024px matte is being stretched.
assert.strictEqual(erosionRadius(800, 600), 1, "a small image still gets 1px");
assert.strictEqual(erosionRadius(2774, 4160), 2);
assert.strictEqual(erosionRadius(12000, 9000), 4, "and it stays capped");

// TRACE FADING
// Flat blue background, red subject, and a one pixel ring of background left
// opaque around it: that is the leftover the model produces along hair.
// The image is big so the ring stays the small share of the subject it is in a
// real photo, otherwise the "subject matches the background" guard fires.
const SIZE = 440;
const BG = [40, 60, 200];
const SUBJECT = [220, 30, 30];
const inBox = (x, y, from, to) => x >= from && x < to && y >= from && y < to;

const rgb = Buffer.alloc(SIZE * SIZE * 3);
const alpha = Buffer.alloc(SIZE * SIZE);
for (let y = 0; y < SIZE; y++) {
  for (let x = 0; x < SIZE; x++) {
    const p = y * SIZE + x;
    const colour = inBox(x, y, 20, 420) ? SUBJECT : BG;
    rgb[p * 3] = colour[0];
    rgb[p * 3 + 1] = colour[1];
    rgb[p * 3 + 2] = colour[2];
    if (inBox(x, y, 19, 421)) alpha[p] = 255;
  }
}

const ring = 402 * 402 - 400 * 400;
const cleaned = fadeBackgroundTraces(Buffer.from(alpha), rgb, SIZE, SIZE, 4);
assert.ok(cleaned.applied, "a flat background must be keyed");
assert.strictEqual(cleaned.faded, ring, `all ${ring} ring pixels should fade`);
for (let p = 0; p < SIZE * SIZE; p++) {
  if (!inBox(p % SIZE, (p / SIZE) | 0, 20, 420)) continue;
  assert.strictEqual(cleaned.alpha[p], 255, "the subject must stay untouched");
}

// A subject painted the background's own color must not be punched through:
// the share guard has to give up instead.
const sameColour = Buffer.alloc(SIZE * SIZE * 3);
for (let p = 0; p < SIZE * SIZE; p++) {
  sameColour[p * 3] = BG[0];
  sameColour[p * 3 + 1] = BG[1];
  sameColour[p * 3 + 2] = BG[2];
}
const untouched = fadeBackgroundTraces(
  Buffer.from(alpha),
  sameColour,
  SIZE,
  SIZE,
  4,
);
assert.strictEqual(untouched.applied, false, "keying must back off");
assert.deepStrictEqual([...untouched.alpha], [...alpha], "and change nothing");

console.log("matte-refine ok");
