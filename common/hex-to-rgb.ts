/**
 * "#ff8800" to { r, g, b }. Returns null for anything that is not a 6 digit
 * hex color, so a bad value paints nothing instead of a black background.
 */
const hexToRgb = (hex: string | null) => {
  if (!hex) return null;

  const match = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})$/i.exec(hex.trim());
  if (!match) return null;

  return {
    r: parseInt(match[1], 16),
    g: parseInt(match[2], 16),
    b: parseInt(match[3], 16),
  };
};

export default hexToRgb;
