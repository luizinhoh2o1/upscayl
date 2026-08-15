import { ImageFormat } from "@electron/types/types";

/** A GPU found on this machine. */
export type GpuDevice = {
  /** The `-g` argument, or null when Vulkan cannot use this card. */
  id: string | null;
  name: string;
  /** Video memory in bytes, null when the platform does not report it. */
  vram: number | null;
  compatible: boolean;
};

/**
 * Localized strings for the native "file already exists" dialog.
 * The main process has no access to the renderer's i18n, so the
 * already-translated strings travel with the payload.
 * MESSAGE still carries the {filename} placeholder, filled in by the main process.
 */
export type FileExistsPrompt = {
  title: string;
  message: string;
  detail: string;
  replace: string;
  keepBoth: string;
  cancel: string;
};

export type RemoveBackgroundPayload = {
  /** One image, or a folder when batch is on. */
  imagePath: string;
  outputPath: string;
  batchMode: boolean;
  /** null keeps transparency, which forces a PNG output. */
  backgroundColor: { r: number; g: number; b: number } | null;
  /**
   * Anything the user will read, already translated: the main process has no
   * access to the locale, so it only fills in the placeholders.
   */
  messages: {
    /** {path} */
    noSupportedImages: string;
    /** {file} */
    noForeground: string;
    /** {count}, {files} */
    skipped: string;
    finished: string;
  };
};

export type ImageUpscaylPayload = {
  imagePath: string;
  outputPath: string;
  scale: string;
  model: string;
  gpuId: string;
  saveImageAs: ImageFormat;
  overwrite: boolean;
  compression: string;
  noImageProcessing: boolean;
  customWidth: string;
  useCustomWidth: boolean;
  tileSize: number;
  ttaMode: boolean;
  copyMetadata: boolean;
  fileExistsPrompt: FileExistsPrompt;
};

export type DoubleUpscaylPayload = {
  model: string;
  /**
   * The path to the image to upscale.
   */
  imagePath: string;
  outputPath: string;
  scale: string;
  gpuId: string;
  saveImageAs: ImageFormat;
  compression: string;
  noImageProcessing: boolean;
  customWidth: string;
  useCustomWidth: boolean;
  tileSize: number;
  ttaMode: boolean;
  copyMetadata: boolean;
};

export type BatchUpscaylPayload = {
  batchFolderPath: string;
  outputPath: string;
  model: string;
  gpuId: string;
  saveImageAs: ImageFormat;
  scale: string;
  compression: string;
  noImageProcessing: boolean;
  customWidth: string;
  useCustomWidth: boolean;
  tileSize: number;
  ttaMode: boolean;
  copyMetadata: boolean;
};
