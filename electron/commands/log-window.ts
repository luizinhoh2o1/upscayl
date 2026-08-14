import { BrowserWindow, shell } from "electron";
import electronIsDev from "electron-is-dev";
import { join } from "path";
import { format } from "url";
import { ELECTRON_COMMANDS } from "../../common/electron-commands";
import { getPlatform } from "../utils/get-device-specs";

/**
 * The full log stream only exists in the main window's renderer: some lines
 * come from the main process through `logit`, others are produced in the
 * renderer itself. The main window forwards every new line here, so the
 * separate log window can be fed without duplicating that plumbing.
 */
let logWindow: BrowserWindow | undefined;

// ponytail: flat in-memory cap. Tail the electron-log file instead if the logs
// ever need to survive a restart.
const MAX_LINES = 5000;
let lines: string[] = [];

const logWindowUrl = () =>
  electronIsDev
    ? "http://localhost:8000/logs"
    : format({
        // One level deeper than main-window.ts, hence the extra "..".
        pathname: join(__dirname, "../../../renderer/out/logs.html"),
        protocol: "file:",
        slashes: true,
      });

export const openLogWindow = () => {
  if (logWindow && !logWindow.isDestroyed()) {
    logWindow.focus();
    return;
  }

  logWindow = new BrowserWindow({
    icon: join(__dirname, "build", "icon.png"),
    title: "Upscayl LOGS",
    width: 900,
    height: 600,
    minWidth: 400,
    minHeight: 300,
    show: false,
    backgroundColor: "#171717",
    webPreferences: {
      nodeIntegration: true,
      nodeIntegrationInWorker: true,
      webSecurity: false,
      // This file compiles to export/electron/commands, preload.js sits one
      // level up next to main-window.js.
      preload: join(__dirname, "..", "preload.js"),
    },
    titleBarStyle: getPlatform() === "mac" ? "hiddenInset" : "default",
  });

  logWindow.setMenuBarVisibility(false);

  // The renderer bundle sets <title>Upscayl</title> globally in _app, which
  // would overwrite the window title as soon as the page loads.
  logWindow.on("page-title-updated", (event) => event.preventDefault());

  logWindow.loadURL(logWindowUrl());

  logWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: "deny" };
  });

  logWindow.once("ready-to-show", () => logWindow?.show());
  logWindow.on("closed", () => (logWindow = undefined));
};

export const appendLogLines = (_event: unknown, newLines: string[]) => {
  if (!Array.isArray(newLines) || newLines.length === 0) return;

  lines = [...lines, ...newLines].slice(-MAX_LINES);

  if (logWindow && !logWindow.isDestroyed()) {
    logWindow.webContents.send(ELECTRON_COMMANDS.LOG_WINDOW_APPEND, newLines);
  }
};

export const getLogLines = () => lines;
