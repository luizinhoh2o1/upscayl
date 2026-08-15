/**
 * Matte cleanup shared by the background remover, kept free of Electron so it
 * can be exercised straight from node (scripts/test-matte-refine.js).
 */

/** Side of the square the model's matte comes out at. */
const INPUT_SIZE = 1024;

/**
 * Shrinks the opaque area by `radius` pixels, as a separable min filter.
 *
 * The matte comes out of a 1024px model and is stretched to the real size, so
 * its contour lands about half a mask pixel outside the subject. Those pixels
 * are a blend of subject and background in the original photo, and they show up
 * as a colored rim once the background is gone. Pulling the contour in by that
 * half pixel drops the whole rim, which no amount of alpha hardening can do:
 * the color is baked into the RGB, not into the alpha.
 */
export const erode = (mask: Buffer, width: number, height: number, radius: number) => {
  const horizontal = Buffer.allocUnsafe(mask.length);
  const output = Buffer.allocUnsafe(mask.length);

  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      let min = 255;
      for (let k = -radius; k <= radius; k++) {
        const value = mask[row + Math.min(width - 1, Math.max(0, x + k))];
        if (value < min) min = value;
      }
      horizontal[row + x] = min;
    }
  }

  for (let x = 0; x < width; x++) {
    for (let y = 0; y < height; y++) {
      let min = 255;
      for (let k = -radius; k <= radius; k++) {
        const row = Math.min(height - 1, Math.max(0, y + k)) * width;
        const value = horizontal[row + x];
        if (value < min) min = value;
      }
      output[y * width + x] = min;
    }
  }

  return output;
};

/**
 * How far the contour has to move in, in output pixels: half of what one mask
 * pixel covers. Capped so a huge image does not lose real detail, and floored
 * at 1 since even a same size matte carries the photo's own antialiasing.
 */
export const erosionRadius = (width: number, height: number) =>
  Math.min(4, Math.max(1, Math.round(Math.max(width, height) / INPUT_SIZE / 2)));

/**
 * How far from the background color a pixel can be and still count as one.
 */
const BACKGROUND_TOLERANCE = 50;

/**
 * Side of the blocks the background color is averaged over. A studio backdrop
 * is never one flat color: it vignettes and it catches light, so a single
 * average for the whole image describes no part of it. Measured on a photo the
 * user reported, the global average missed the rim along the hair by more than
 * the tolerance, while the block average lands on it.
 */
const BACKGROUND_BLOCK = 64;

/**
 * If keying would take out more than this share of the subject, the subject and
 * the background evidently share their color, and the whole step is dropped
 * rather than punch holes through a white shirt on a white backdrop.
 */
const MAX_FADED_SHARE = 0.02;

/**
 * Fades the leftovers of the old background that survive inside the contour.
 *
 * Eroding cleans the outer rim but cannot reach into the notches between hair
 * strands, where the model's matte is too coarse to separate strand from gap
 * and leaves the gap opaque. Those pixels give themselves away: they sit within
 * a few pixels of the contour and they still carry the background's color.
 *
 * The fade is strongest right at the contour and on pixels that match the
 * background exactly, so a subject that happens to share the background color
 * loses at most a soft pixel or two of its outline, instead of a hole.
 */
export const fadeBackgroundTraces = (
  alpha: Buffer,
  rgb: Buffer,
  width: number,
  height: number,
  reach: number,
) => {
  const pixels = width * height;
  const columns = Math.ceil(width / BACKGROUND_BLOCK);
  const rows = Math.ceil(height / BACKGROUND_BLOCK);

  const sums = new Float64Array(columns * rows * 3);
  const counts = new Float64Array(columns * rows);
  for (let p = 0; p < pixels; p++) {
    if (alpha[p] !== 0) continue;
    const block =
      (((p / width) | 0) / BACKGROUND_BLOCK | 0) * columns +
      ((p % width) / BACKGROUND_BLOCK | 0);
    sums[block * 3] += rgb[p * 3];
    sums[block * 3 + 1] += rgb[p * 3 + 1];
    sums[block * 3 + 2] += rgb[p * 3 + 2];
    counts[block]++;
  }

  const filled: number[] = [];
  for (let b = 0; b < counts.length; b++) if (counts[b] > 0) filled.push(b);
  // Nothing transparent at all: no background to compare against.
  if (filled.length === 0) return { alpha, faded: 0, share: 0, applied: false };

  // A block sitting entirely inside the subject has no background of its own,
  // so it borrows the closest block that does.
  const background = new Float64Array(counts.length * 3);
  for (let b = 0; b < counts.length; b++) {
    let source = b;
    if (counts[b] === 0) {
      const x = b % columns;
      const y = (b / columns) | 0;
      let nearest = Infinity;
      for (const candidate of filled) {
        const cx = candidate % columns;
        const cy = (candidate / columns) | 0;
        const d = (cx - x) * (cx - x) + (cy - y) * (cy - y);
        if (d < nearest) {
          nearest = d;
          source = candidate;
        }
      }
    }
    background[b * 3] = sums[source * 3] / counts[source];
    background[b * 3 + 1] = sums[source * 3 + 1] / counts[source];
    background[b * 3 + 2] = sums[source * 3 + 2] / counts[source];
  }

  // Distance from the transparent area, breadth first, stopping at `reach`.
  const UNVISITED = 255;
  const distance = new Uint8Array(pixels).fill(UNVISITED);
  let frontier: number[] = [];
  for (let p = 0; p < pixels; p++) {
    if (alpha[p] >= 16) continue;
    distance[p] = 0;
    const x = p % width;
    const opaqueNeighbour =
      (x > 0 && alpha[p - 1] >= 16) ||
      (x < width - 1 && alpha[p + 1] >= 16) ||
      (p >= width && alpha[p - width] >= 16) ||
      (p < pixels - width && alpha[p + width] >= 16);
    if (opaqueNeighbour) frontier.push(p);
  }

  for (let step = 0; step < reach && frontier.length > 0; step++) {
    const next: number[] = [];
    for (const p of frontier) {
      const x = p % width;
      const neighbours = [
        x > 0 ? p - 1 : -1,
        x < width - 1 ? p + 1 : -1,
        p >= width ? p - width : -1,
        p < pixels - width ? p + width : -1,
      ];
      for (const q of neighbours) {
        if (q < 0 || distance[q] !== UNVISITED) continue;
        distance[q] = step + 1;
        next.push(q);
      }
    }
    frontier = next;
  }

  // Collected first, applied only if the total stays sane.
  const fades: number[] = [];
  let opaque = 0;
  for (let p = 0; p < pixels; p++) {
    if (alpha[p] > 0) opaque++;

    const depth = distance[p];
    if (depth === 0 || depth === UNVISITED || depth > reach) continue;
    if (alpha[p] === 0) continue;

    const block =
      (((p / width) | 0) / BACKGROUND_BLOCK | 0) * columns +
      ((p % width) / BACKGROUND_BLOCK | 0);
    const dr = rgb[p * 3] - background[block * 3];
    const dg = rgb[p * 3 + 1] - background[block * 3 + 1];
    const db = rgb[p * 3 + 2] - background[block * 3 + 2];
    const difference = Math.sqrt(dr * dr + dg * dg + db * db);
    if (difference > BACKGROUND_TOLERANCE) continue;

    const byDepth = 1 - (depth - 1) / reach;
    const byColour = 1 - difference / BACKGROUND_TOLERANCE;
    fades.push(p, Math.round(alpha[p] * (1 - byDepth * byColour)));
  }

  const share = fades.length / 2 / Math.max(1, opaque);
  if (share > MAX_FADED_SHARE) return { alpha, faded: 0, share, applied: false };

  for (let i = 0; i < fades.length; i += 2) alpha[fades[i]] = fades[i + 1];

  return { alpha, faded: fades.length / 2, share, applied: true };
};

