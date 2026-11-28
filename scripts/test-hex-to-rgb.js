// Run after `npm run tsc`: node scripts/test-hex-to-rgb.js
const assert = require("assert");
const hexToRgb = require("../export/common/hex-to-rgb").default;

assert.deepStrictEqual(hexToRgb("#ffffff"), { r: 255, g: 255, b: 255 });
assert.deepStrictEqual(hexToRgb("ff8800"), { r: 255, g: 136, b: 0 });
assert.deepStrictEqual(hexToRgb(" #00FF00 "), { r: 0, g: 255, b: 0 });

// Anything unparseable must be null, so the image keeps its transparency
// instead of being flattened onto black.
for (const bad of [null, "", "#fff", "#gggggg", "rgb(1,2,3)"]) {
  assert.strictEqual(hexToRgb(bad), null, `expected null for ${bad}`);
}

console.log("hex-to-rgb ok");
