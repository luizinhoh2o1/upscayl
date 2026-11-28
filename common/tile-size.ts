/**
 * Limits enforced by upscayl-bin: `-t tile-size (>=32/0=auto, default=0)`.
 * Anything between 1 and 31 makes the binary abort with "Invalid tile size!".
 */
export const MIN_TILE_SIZE = 32;

/** `null` (empty field) and `0` both mean "let the binary pick the size". */
export const isValidTileSize = (tileSize: number | null) =>
  tileSize === null ||
  (Number.isInteger(tileSize) &&
    (tileSize === 0 || tileSize >= MIN_TILE_SIZE));
