import fs from "fs";
import { join, parse } from "path";
import { getMainWindow } from "../main-window";
import logit from "../utils/logit";
import showNotification from "../utils/show-notification";
import { ELECTRON_COMMANDS } from "../../common/electron-commands";
import { RemoveBackgroundPayload } from "../../common/types/types";
import removeBackground, {
  backgroundRemovalOutput,
  NoForegroundError,
} from "../utils/background-removal";
import { setStopped, stopped } from "../utils/config-variables";

// Same set the upscaler accepts as input; sharp decodes all of them.
const SUPPORTED = [".png", ".jpg", ".jpeg", ".webp", ".tif", ".tiff"];

const isSupported = (file: string) =>
  SUPPORTED.includes(parse(file).ext.toLowerCase());

/** The renderer hands over translated text; only the values are missing. */
const fill = (template: string, values: Record<string, string | number>) =>
  Object.entries(values).reduce(
    (text, [key, value]) => text.replace(`{${key}}`, String(value)),
    template,
  );

const removeBackgroundCommand = async (
  event,
  payload: RemoveBackgroundPayload,
) => {
  const mainWindow = getMainWindow();
  if (!mainWindow) return;

  const inputPath = decodeURIComponent(payload.imagePath);
  const outputPath = decodeURIComponent(payload.outputPath);
  const background = payload.backgroundColor;

  setStopped(false);

  const files = payload.batchMode
    ? fs
        .readdirSync(inputPath)
        .filter(isSupported)
        .map((file) => join(inputPath, file))
    : [inputPath];

  if (files.length === 0) {
    logit("[ERROR] No supported image found in: ", inputPath);
    mainWindow.webContents.send(
      ELECTRON_COMMANDS.REMOVE_BACKGROUND_ERROR,
      fill(payload.messages.noSupportedImages, { path: inputPath }),
    );
    return;
  }

  // Batch writes into its own folder, mirroring how batch upscaling behaves.
  const outputFolder = payload.batchMode
    ? join(outputPath, "upscayl_nobg")
    : outputPath;
  if (!fs.existsSync(outputFolder)) {
    fs.mkdirSync(outputFolder, { recursive: true });
  }

  logit("[NOBG] Removing background from ", { files: files.length, background });

  let lastOutput = "";
  const skipped: string[] = [];
  for (const [index, file] of files.entries()) {
    if (stopped) {
      // Nothing to kill here, unlike upscaling: the run ends between files, so
      // the current image still finishes. The renderer clears its progress on
      // this event, which is the only way out of the overlay.
      logit("[STOP] Background removal stopped by the user");
      mainWindow.webContents.send(
        ELECTRON_COMMANDS.UPSCAYL_CANCELLED,
        "Background removal cancelled",
      );
      return;
    }

    mainWindow.webContents.send(ELECTRON_COMMANDS.REMOVE_BACKGROUND_PROGRESS, {
      current: index + 1,
      total: files.length,
      file: parse(file).base,
    });

    try {
      lastOutput = await removeBackground(
        file,
        backgroundRemovalOutput(file, outputFolder, background),
        background,
      );
      logit("[NOBG] Wrote ", lastOutput);
    } catch (error) {
      // One unusable image must not throw away a whole folder's work.
      if (error instanceof NoForegroundError && payload.batchMode) {
        logit("[NOBG] Skipped, no foreground: ", file);
        skipped.push(parse(file).base);
        continue;
      }

      logit("[ERROR] Background removal failed: ", error);
      mainWindow.webContents.send(
        ELECTRON_COMMANDS.REMOVE_BACKGROUND_ERROR,
        error instanceof NoForegroundError
          ? fill(payload.messages.noForeground, { file: parse(file).base })
          : error instanceof Error
            ? error.message
            : String(error),
      );
      return;
    }
  }

  if (skipped.length > 0) {
    logit("[NOBG] Skipped files: ", skipped);
    mainWindow.webContents.send(
      ELECTRON_COMMANDS.UPSCAYL_WARNING,
      fill(payload.messages.skipped, {
        count: skipped.length,
        files: skipped.join(", "),
      }),
    );
  }

  showNotification("Upscayl", payload.messages.finished);
  mainWindow.webContents.send(
    ELECTRON_COMMANDS.REMOVE_BACKGROUND_DONE,
    payload.batchMode ? outputFolder : lastOutput,
  );
};

export default removeBackgroundCommand;
