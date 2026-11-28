import { dirname, join, parse } from "path";
import { createWriteStream, existsSync } from "fs";
import { mkdir, rename } from "fs/promises";
import { Readable } from "stream";
import { pipeline } from "stream/promises";
import type { ReadableStream as NodeReadableStream } from "stream/web";
import { app, net } from "electron";
import sharp from "sharp";
import * as ort from "onnxruntime-node";
import { modelsPath } from "./get-resource-paths";
import logit from "./logit";
import {
  erode,
  erosionRadius,
  fadeBackgroundTraces,
} from "../../common/matte-refine";

/**
 * Background removal with BiRefNet (lite). It takes a 1024x1024 normalized RGB
 * tensor and returns a matte of the same size, which becomes the alpha channel
 * after being scaled back to the original resolution.
 *
 * Measured against the alternatives on the same 2560px photo, counting pixels
 * left in between subject and background (the halo that reads as leftover
 * background): u2netp 3.6%, ISNet 1.0%, BiRefNet 0.4%. BiRefNet is also the
 * only one that keeps loose strands of hair. It costs ~9s per image on CPU
 * against ~1s for ISNet, which is the trade being made here.
 */

const MODEL_FILE = "birefnet-lite.onnx";
const INPUT_SIZE = 1024;

// BiRefNet expects ImageNet statistics.
const MEAN = [0.485, 0.456, 0.406];
const STD = [0.229, 0.224, 0.225];

/**
 * Contrast curve applied to the upscaled mask: maps roughly [76..178] onto
 * [0..255], so the soft ramp left by the resize collapses into a short, clean
 * transition. Measured on a test photo it cuts the in-between pixels from
 * 1.0% to 0.4% of the image without eating into hair detail.
 */
const EDGE_SLOPE = 2.5;
const EDGE_OFFSET = -191;

/**
 * The model is 224MB, over GitHub's 100MB file limit, so unlike the upscaling
 * models it is not committed. A copy in resources/models (dev, or a build that
 * bundles it) wins; otherwise it is downloaded once into userData.
 */
const MODEL_URL =
  "https://github.com/luizinhoh2o1/upscayl/releases/download/models-birefnet-v1/birefnet-lite.onnx";

const resolveModelPath = async () => {
  const bundled = join(modelsPath, MODEL_FILE);
  if (existsSync(bundled)) return bundled;

  const cached = join(app.getPath("userData"), "models", MODEL_FILE);
  if (existsSync(cached)) return cached;

  logit("⬇️ Downloading background removal model: ", MODEL_URL);
  const response = await net.fetch(MODEL_URL);
  if (!response.ok || !response.body) {
    throw new Error(`Model download failed: HTTP ${response.status}`);
  }
  await mkdir(dirname(cached), { recursive: true });
  // Written to .part first so an interrupted download is never mistaken for the model.
  const partial = `${cached}.part`;
  await pipeline(
    Readable.fromWeb(response.body as NodeReadableStream),
    createWriteStream(partial),
  );
  await rename(partial, cached);
  logit("✅ Model saved to ", cached);
  return cached;
};

// The promise is cached so a batch run doesn't start one download per image.
let session: Promise<ort.InferenceSession> | null = null;

const getSession = () => {
  session ??= resolveModelPath()
    .then((path) => ort.InferenceSession.create(path))
    .catch((error) => {
      session = null; // let the next image retry
      throw error;
    });
  return session;
};

/** RGB pixels to the NCHW float tensor the model expects. */
const toTensor = (pixels: Buffer) => {
  const area = INPUT_SIZE * INPUT_SIZE;
  const data = new Float32Array(area * 3);

  for (let i = 0; i < area; i++) {
    for (let channel = 0; channel < 3; channel++) {
      const value = pixels[i * 3 + channel] / 255;
      data[channel * area + i] = (value - MEAN[channel]) / STD[channel];
    }
  }

  return new ort.Tensor("float32", data, [1, 3, INPUT_SIZE, INPUT_SIZE]);
};

/**
 * Peak probability below this means the model found nothing to cut out, and the
 * caller is told instead of being handed an empty or noisy image. Happens on
 * images where the subject fills the whole frame, leaving no figure/background
 * contrast to latch onto.
 */
const MIN_CONFIDENCE = 0.1;

export class NoForegroundError extends Error {
  constructor(file: string) {
    super(`No foreground detected in ${file}`);
    this.name = "NoForegroundError";
  }
}

/**
 * The head emits logits, not probabilities, so they go through a sigmoid.
 * No min/max rescaling here: the probabilities are already calibrated, and
 * stretching them by the image's own range is what turned a "found nothing"
 * matte into random noise.
 */
const toMask = (output: Float32Array, file: string) => {
  const mask = Buffer.allocUnsafe(output.length);
  let max = 0;

  for (let i = 0; i < output.length; i++) {
    const probability = 1 / (1 + Math.exp(-output[i]));
    if (probability > max) max = probability;
    mask[i] = Math.round(probability * 255);
  }

  if (max < MIN_CONFIDENCE) throw new NoForegroundError(file);

  return mask;
};

export type BackgroundColor = { r: number; g: number; b: number } | null;

/**
 * Writes the cut out image and returns the path it was written to.
 * A null background keeps transparency, which forces PNG.
 */
const removeBackground = async (
  inputFile: string,
  outputFile: string,
  background: BackgroundColor,
) => {
  const image = sharp(inputFile).rotate(); // honour EXIF orientation
  const { width, height } = await image.metadata();
  if (!width || !height) throw new Error(`Unreadable image: ${inputFile}`);

  const pixels = await image
    .clone()
    .resize(INPUT_SIZE, INPUT_SIZE, { fit: "fill" })
    .removeAlpha()
    .raw()
    .toBuffer();

  const model = await getSession();
  const outputs = await model.run({ [model.inputNames[0]]: toTensor(pixels) });
  const saliency = outputs[model.outputNames[0]].data as Float32Array;

  const scaled = await sharp(toMask(saliency, inputFile), {
    raw: { width: INPUT_SIZE, height: INPUT_SIZE, channels: 1 },
  })
    // raw(), otherwise sharp hands back an encoded PNG instead of pixels, and
    // b-w, otherwise the single channel is promoted to sRGB on the way out.
    .resize(width, height, { fit: "fill" })
    .linear(EDGE_SLOPE, EDGE_OFFSET)
    .toColourspace("b-w")
    .raw()
    .toBuffer();

  const radius = erosionRadius(width, height);
  const eroded = erode(scaled, width, height, radius);

  const rgb = await image.clone().removeAlpha().raw().toBuffer();
  // Traces reach about as far in as the matte is coarse, which is what the
  // erosion radius already measures.
  const { alpha, faded, share, applied } = fadeBackgroundTraces(
    eroded,
    rgb,
    width,
    height,
    radius * 4,
  );

  logit(
    applied
      ? "[NOBG] Faded background traces: "
      : "[NOBG] Subject shares the background color, matte left as is: ",
    { faded, share: Number(share.toFixed(3)) },
  );

  const cutout = image.clone().ensureAlpha().joinChannel(alpha, {
    raw: { width, height, channels: 1 },
  });

  const result = background
    ? cutout.flatten({ background })
    : cutout.png({ compressionLevel: 9 });

  await result.toFile(outputFile);
  return outputFile;
};

/** PNG unless a solid background was picked, since alpha needs it. */
export const backgroundRemovalOutput = (
  inputFile: string,
  outputFolder: string,
  background: BackgroundColor,
  suffix = "_nobg",
) => {
  const { name } = parse(inputFile);
  const extension = background ? "jpg" : "png";
  return join(outputFolder, `${name}${suffix}.${extension}`);
};

export default removeBackground;
