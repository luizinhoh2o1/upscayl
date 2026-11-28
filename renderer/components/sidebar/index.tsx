"use client";
import { useEffect, useRef, useState } from "react";
import { useAtom, useAtomValue, useSetAtom } from "jotai";
import {
  batchModeAtom,
  compressionAtom,
  dontShowCloudModalAtom,
  noImageProcessingAtom,
  savedOutputPathAtom,
  overwriteAtom,
  progressAtom,
  scaleAtom,
  customWidthAtom,
  useCustomWidthAtom,
  tileSizeAtom,
  showSidebarAtom,
  selectedModelIdAtom,
  doubleUpscaylAtom,
  gpuIdAtom,
  saveImageAsAtom,
  userStatsAtom,
  ttaModeAtom,
  copyMetadataAtom,
  nobgBackgroundAtom,
} from "../../atoms/user-settings-atom";
import useLogger from "../hooks/use-logger";
import {
  BatchUpscaylPayload,
  DoubleUpscaylPayload,
  ImageUpscaylPayload,
  RemoveBackgroundPayload,
} from "@common/types/types";
import hexToRgb from "@common/hex-to-rgb";
import { useToast } from "@/components/ui/use-toast";
import UpscaylSteps from "./upscayl-tab/upscayl-steps";
import NoBGTab from "./nobg-tab";
import SettingsTab from "./settings-tab";
import Footer from "../footer";
import { NewsModal } from "../news-modal";
import Tabs, { TAB } from "../tabs";
import Header from "../header";
import { ChevronLeftIcon } from "lucide-react";
import { logAtom } from "@/atoms/log-atom";
import { ELECTRON_COMMANDS } from "@common/electron-commands";
import { isValidTileSize, MIN_TILE_SIZE } from "@common/tile-size";
import useUpscaylVersion from "../hooks/use-upscayl-version";
import useTranslation from "../hooks/use-translation";
import UpscaylLogo from "./upscayl-logo";

/**
 * Locks every control of a tab while an image is being processed: changing a
 * setting mid-run would not apply to it, and starting a second run is refused
 * by the backend anyway. A fieldset disables its form controls natively, so no
 * component needs to know about it.
 *
 * Kept separate from Sidebar so the progress ticks re-render only this wrapper,
 * not the whole panel.
 */
const DisabledWhileUpscaling = ({ children }: { children: React.ReactNode }) => {
  const progress = useAtomValue(progressAtom);

  return (
    <fieldset
      disabled={progress.length > 0}
      aria-busy={progress.length > 0}
      className="flex min-h-0 min-w-0 flex-1 flex-col disabled:opacity-60"
    >
      {children}
    </fieldset>
  );
};

const Sidebar = ({
  setUpscaledImagePath,
  batchFolderPath,
  setUpscaledBatchFolderPath,
  dimensions,
  imagePath,
  selectImageHandler,
  selectFolderHandler,
}: {
  setUpscaledImagePath: React.Dispatch<React.SetStateAction<string>>;
  batchFolderPath: string;
  setUpscaledBatchFolderPath: React.Dispatch<React.SetStateAction<string>>;
  dimensions: {
    width: number | null;
    height: number | null;
  };
  imagePath: string;
  selectImageHandler: () => Promise<void>;
  selectFolderHandler: () => Promise<void>;
}) => {
  const t = useTranslation();
  const logit = useLogger();
  const { toast } = useToast();
  const version = useUpscaylVersion();

  // LOCAL STATES
  // TODO: Add electron handler for os
  const [selectedModelId, setSelectedModelId] = useAtom(selectedModelIdAtom);
  const [doubleUpscayl, setDoubleUpscayl] = useAtom(doubleUpscaylAtom);
  const [gpuId, setGpuId] = useAtom(gpuIdAtom);
  const [saveImageAs, setSaveImageAs] = useAtom(saveImageAsAtom);

  const [selectedTab, setSelectedTab] = useState(0);
  const [showCloudModal, setShowCloudModal] = useState(false);

  // ATOMIC STATES
  const overwrite = useAtomValue(overwriteAtom);
  const outputPath = useAtomValue(savedOutputPathAtom);
  const [compression, setCompression] = useAtom(compressionAtom);
  const setProgress = useSetAtom(progressAtom);
  const [batchMode, setBatchMode] = useAtom(batchModeAtom);
  const logData = useAtomValue(logAtom);
  const [scale] = useAtom(scaleAtom);
  const setDontShowCloudModal = useSetAtom(dontShowCloudModalAtom);
  const noImageProcessing = useAtomValue(noImageProcessingAtom);
  const customWidth = useAtomValue(customWidthAtom);
  const useCustomWidth = useAtomValue(useCustomWidthAtom);
  const tileSize = useAtomValue(tileSizeAtom);
  const [showSidebar, setShowSidebar] = useAtom(showSidebarAtom);
  const setUserStats = useSetAtom(userStatsAtom);
  const ttaMode = useAtomValue(ttaModeAtom);
  const [copyMetadata] = useAtom(copyMetadataAtom);
  const nobgBackground = useAtomValue(nobgBackgroundAtom);

  // The full log stream lives here, so mirror new lines into the main process:
  // that is what feeds the separate log window.
  const forwardedLogCount = useRef(0);
  useEffect(() => {
    if (logData.length < forwardedLogCount.current) forwardedLogCount.current = 0;
    if (logData.length === forwardedLogCount.current) return;

    const newLines = logData.slice(forwardedLogCount.current);
    forwardedLogCount.current = logData.length;
    window.electron.send(ELECTRON_COMMANDS.LOG_WINDOW_APPEND, newLines);
  }, [logData]);

  const upscaylHandler = async () => {
    // Catch a bad tile size here instead of letting upscayl-bin abort with
    // "Invalid tile size!", which reaches the user as an unhelpful error.
    if (!isValidTileSize(tileSize)) {
      toast({
        title: t("ERRORS.TILE_SIZE_ERROR.TITLE"),
        description: t("ERRORS.TILE_SIZE_ERROR.INVALID_VALUE", {
          value: String(tileSize),
          min: String(MIN_TILE_SIZE),
        }),
      });
      logit("[INVALID] Invalid tile size: ", String(tileSize));
      return;
    }

    logit("[RESET] Resetting Upscaled Image Path");
    setUpscaledImagePath("");
    setUpscaledBatchFolderPath("");
    if (imagePath !== "" || batchFolderPath !== "") {
      setProgress(t("APP.PROGRESS.WAIT_TITLE"));
      // Double Upscayl
      if (doubleUpscayl) {
        window.electron.send<DoubleUpscaylPayload>(
          ELECTRON_COMMANDS.DOUBLE_UPSCAYL,
          {
            imagePath,
            outputPath,
            model: selectedModelId,
            gpuId: gpuId.length === 0 ? null : gpuId,
            saveImageAs,
            scale,
            noImageProcessing,
            compression: compression.toString(),
            customWidth: customWidth > 0 ? customWidth.toString() : null,
            useCustomWidth,
            tileSize,
            ttaMode,
            copyMetadata,
          },
        );
        setUserStats((prev) => ({
          ...prev,
          totalUpscayls: prev.totalUpscayls + 1,
          lastUsedAt: new Date().getTime(),
          doubleUpscayls: prev.doubleUpscayls + 1,
          imageUpscayls: prev.imageUpscayls + 1,
        }));
        logit("[RUN] DOUBLE_UPSCAYL");
      } else if (batchMode) {
        // Batch Upscayl
        setDoubleUpscayl(false);
        window.electron.send<BatchUpscaylPayload>(
          ELECTRON_COMMANDS.FOLDER_UPSCAYL,
          {
            batchFolderPath,
            outputPath,
            model: selectedModelId,
            gpuId: gpuId.length === 0 ? null : gpuId,
            saveImageAs,
            scale,
            noImageProcessing,
            compression: compression.toString(),
            customWidth: customWidth > 0 ? customWidth.toString() : null,
            useCustomWidth,
            tileSize,
            ttaMode,
            copyMetadata,
          },
        );
        setUserStats((prev) => ({
          ...prev,
          totalUpscayls: prev.totalUpscayls + 1,
          lastUsedAt: new Date().getTime(),
          batchUpscayls: prev.doubleUpscayls + 1,
        }));
        logit("[RUN] FOLDER_UPSCAYL");
      } else {
        // Single Image Upscayl
        window.electron.send<ImageUpscaylPayload>(ELECTRON_COMMANDS.UPSCAYL, {
          imagePath,
          outputPath,
          model: selectedModelId,
          gpuId: gpuId.length === 0 ? null : gpuId,
          saveImageAs,
          scale,
          overwrite,
          noImageProcessing,
          compression: compression.toString(),
          customWidth: customWidth > 0 ? customWidth.toString() : null,
          useCustomWidth,
          tileSize,
          ttaMode,
          copyMetadata,
          fileExistsPrompt: {
            title: t("APP.FILE_EXISTS_DIALOG.TITLE"),
            message: t("APP.FILE_EXISTS_DIALOG.MESSAGE"),
            detail: t("APP.FILE_EXISTS_DIALOG.DETAIL"),
            replace: t("APP.FILE_EXISTS_DIALOG.REPLACE"),
            keepBoth: t("APP.FILE_EXISTS_DIALOG.KEEP_BOTH"),
            cancel: t("APP.FILE_EXISTS_DIALOG.CANCEL"),
          },
        });
        setUserStats((prev) => ({
          ...prev,
          totalUpscayls: prev.totalUpscayls + 1,
          lastUsedAt: new Date().getTime(),
          imageUpscayls: prev.imageUpscayls + 1,
        }));
        logit("[RUN] UPSCAYL");
      }
    } else {
      toast({
        title: t("ERRORS.NO_IMAGE_ERROR.TITLE"),
        description: t("ERRORS.NO_IMAGE_ERROR.DESCRIPTION"),
      });
      logit("[INVALID] No valid image selected");
    }
  };

  const removeBackgroundHandler = async () => {
    const source = batchMode ? batchFolderPath : imagePath;
    if (source === "") {
      toast({
        title: t("ERRORS.NO_IMAGE_ERROR.TITLE"),
        description: t("ERRORS.NO_IMAGE_ERROR.DESCRIPTION"),
      });
      logit("[INVALID] No valid image selected");
      return;
    }

    setUpscaledImagePath("");
    setUpscaledBatchFolderPath("");
    setProgress(t("APP.PROGRESS.WAIT_TITLE"));

    window.electron.send<RemoveBackgroundPayload>(
      ELECTRON_COMMANDS.REMOVE_BACKGROUND,
      {
        imagePath: source,
        outputPath,
        batchMode,
        backgroundColor: hexToRgb(nobgBackground),
        messages: {
          noSupportedImages: t("NOBG.MESSAGES.NO_SUPPORTED_IMAGES"),
          noForeground: t("NOBG.MESSAGES.NO_FOREGROUND"),
          skipped: t("NOBG.MESSAGES.SKIPPED"),
          finished: t("NOBG.MESSAGES.FINISHED"),
        },
      },
    );
    logit("[RUN] REMOVE_BACKGROUND");
  };

  return (
    <>
      {/* TOP LOGO WHEN SIDEBAR IS HIDDEN */}
      {!showSidebar && <UpscaylLogo />}

      {/* One handle for both directions: it rides the panel's edge, so it ends
          up flush against the window when the panel is collapsed. */}
      <button
        className={`fixed top-1/2 z-30 -translate-y-1/2 rounded-btn rounded-l-none bg-base-100 p-4 transition-[left] duration-500 ${
          // Sits just past the panel's right edge, mirroring the right drawer's
          // handle, so it stays flush whether the panel is open or collapsed.
          showSidebar ? "left-[350px]" : "left-0"
        }`}
        aria-expanded={showSidebar}
        onClick={() => setShowSidebar((prev) => !prev)}
      >
        <ChevronLeftIcon
          className={`transition-transform duration-500 ${
            showSidebar ? "" : "rotate-180"
          }`}
        />
      </button>

      <div
        className={`relative flex h-screen min-w-[350px] max-w-[350px] flex-col bg-base-100 transition-[margin-left] duration-500 ${
          showSidebar ? "ml-0" : "-ml-[350px]"
        }`}
      >
        {window.electron.platform === "mac" && (
          <div className="mac-titlebar pt-8"></div>
        )}

        <Header version={version} />

        <NewsModal />

        <Tabs selectedTab={selectedTab} setSelectedTab={setSelectedTab} />

        {selectedTab === TAB.UPSCAYL && (
          <DisabledWhileUpscaling>
            <UpscaylSteps
              selectImageHandler={selectImageHandler}
              selectFolderHandler={selectFolderHandler}
              upscaylHandler={upscaylHandler}
              batchMode={batchMode}
              setBatchMode={setBatchMode}
              imagePath={imagePath}
              doubleUpscayl={doubleUpscayl}
              setDoubleUpscayl={setDoubleUpscayl}
              dimensions={dimensions}
              setGpuId={setGpuId}
              setSaveImageAs={setSaveImageAs}
            />
          </DisabledWhileUpscaling>
        )}

        {selectedTab === TAB.NOBG && (
          <DisabledWhileUpscaling>
            <NoBGTab
              selectImageHandler={selectImageHandler}
              selectFolderHandler={selectFolderHandler}
              removeBackgroundHandler={removeBackgroundHandler}
              batchMode={batchMode}
              setBatchMode={setBatchMode}
              imagePath={imagePath}
            />
          </DisabledWhileUpscaling>
        )}

        {selectedTab === TAB.SETTINGS && (
          <DisabledWhileUpscaling>
            <SettingsTab
              batchMode={batchMode}
              compression={compression}
              setCompression={setCompression}
              gpuId={gpuId}
              setGpuId={setGpuId}
              saveImageAs={saveImageAs}
              setSaveImageAs={setSaveImageAs}
              logData={logData}
              show={showCloudModal}
              setShow={setShowCloudModal}
              setDontShowCloudModal={setDontShowCloudModal}
            />
          </DisabledWhileUpscaling>
        )}
        <Footer />
      </div>
    </>
  );
};

export default Sidebar;
