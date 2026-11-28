import { useAtom, useAtomValue } from "jotai";
import { EraserIcon, LoaderCircleIcon } from "lucide-react";
import React from "react";
import AutoHideScroll from "@/components/auto-hide-scroll";
import { translationAtom } from "@/atoms/translations-atom";
import { useToast } from "@/components/ui/use-toast";
import { ELECTRON_COMMANDS } from "@common/electron-commands";
import { FEATURE_FLAGS } from "@common/feature-flags";
import useLogger from "../../hooks/use-logger";
import {
  nobgBackgroundAtom,
  progressAtom,
  rememberOutputFolderAtom,
  savedOutputPathAtom,
} from "../../../atoms/user-settings-atom";

const DEFAULT_COLOR = "#ffffff";

interface IProps {
  selectImageHandler: () => Promise<void>;
  selectFolderHandler: () => Promise<void>;
  removeBackgroundHandler: () => Promise<void>;
  batchMode: boolean;
  setBatchMode: React.Dispatch<React.SetStateAction<boolean>>;
  imagePath: string;
}

const NoBGTab = ({
  selectImageHandler,
  selectFolderHandler,
  removeBackgroundHandler,
  batchMode,
  setBatchMode,
  imagePath,
}: IProps) => {
  const t = useAtomValue(translationAtom);
  const logit = useLogger();
  const { toast } = useToast();

  const [outputPath, setOutputPath] = useAtom(savedOutputPathAtom);
  const [background, setBackground] = useAtom(nobgBackgroundAtom);
  const [progress, setProgress] = useAtom(progressAtom);
  const rememberOutputFolder = useAtomValue(rememberOutputFolderAtom);

  const outputHandler = async () => {
    const path = await window.electron.invoke(ELECTRON_COMMANDS.SELECT_FOLDER);
    logit("[FOLDER] Setting Output Path: ", path);
    setOutputPath(path);
  };

  return (
    <AutoHideScroll className="animate-step-in flex flex-col gap-7 p-5">
      <p className="text-sm text-base-content/70">{t("NOBG.DESCRIPTION")}</p>

      {/* BATCH OPTION */}
      <div className="flex flex-row items-center gap-2">
        <input
          type="checkbox"
          className="toggle"
          checked={batchMode}
          onChange={() => {
            if (!rememberOutputFolder) {
              setOutputPath("");
            }
            setProgress("");
            setBatchMode((oldValue) => !oldValue);
          }}
        />
        <p
          className="mr-1 inline-block cursor-help text-sm"
          data-tooltip-id="tooltip"
          data-tooltip-content={t("NOBG.BATCH_MODE.DESCRIPTION")}
        >
          {t("NOBG.BATCH_MODE.TITLE")}
        </p>
      </div>

      {/* STEP 1 */}
      <div className="animate-step-in">
        <p className="step-heading">{t("NOBG.FILE_SELECTION.TITLE")}</p>
        <button
          className="btn btn-primary"
          onClick={!batchMode ? selectImageHandler : selectFolderHandler}
          data-tooltip-id="tooltip"
          data-tooltip-content={imagePath}
        >
          {batchMode
            ? t("APP.FILE_SELECTION.BATCH_MODE_TYPE")
            : t("APP.FILE_SELECTION.SINGLE_MODE_TYPE")}
        </button>
      </div>

      {/* STEP 2 */}
      <div className="animate-step-in flex flex-col gap-2">
        <div>
          <p className="step-heading">{t("NOBG.BACKGROUND.STEP_TITLE")}</p>
          <p className="text-sm">{t("NOBG.BACKGROUND.TITLE")}</p>
        </div>

        <label className="flex cursor-pointer items-center gap-2 text-sm">
          <input
            type="radio"
            className="radio radio-sm"
            checked={background === null}
            onChange={() => setBackground(null)}
          />
          {t("NOBG.BACKGROUND.TRANSPARENT")}
        </label>

        <label className="flex cursor-pointer items-center gap-2 text-sm">
          <input
            type="radio"
            className="radio radio-sm"
            checked={background !== null}
            onChange={() => setBackground(DEFAULT_COLOR)}
          />
          {t("NOBG.BACKGROUND.SOLID")}
          {/* Native picker: no dependency, and it is the OS one users know. */}
          <input
            type="color"
            className="h-6 w-10 cursor-pointer bg-transparent"
            value={background ?? DEFAULT_COLOR}
            onChange={(e) => setBackground(e.target.value)}
          />
        </label>
      </div>

      {/* STEP 3 */}
      <div className="animate-step-in">
        <p className="step-heading">
          {t("NOBG.OUTPUT_PATH_SELECTION.TITLE")}
        </p>
        {!outputPath && FEATURE_FLAGS.APP_STORE_BUILD && (
          <div className="mb-2 text-xs">
            <span className="rounded-btn bg-base-200 px-2 font-medium uppercase text-base-content/50">
              {t("APP.OUTPUT_PATH_SELECTION.NOT_SELECTED")}
            </span>
          </div>
        )}
        <button
          className="btn btn-primary"
          data-tooltip-content={outputPath}
          data-tooltip-id="tooltip"
          onClick={outputHandler}
        >
          {t("APP.OUTPUT_PATH_SELECTION.BUTTON_TITLE")}
        </button>
      </div>

      {/* STEP 4 */}
      <div className="animate-step-in">
        <p className="step-heading">{t("NOBG.START_STEP_TITLE")}</p>
        <button
          className="btn btn-secondary"
          onClick={
            progress.length > 0 || !outputPath
              ? () =>
                  toast({
                    description: t(
                      "APP.SCALE_SELECTION.NO_OUTPUT_FOLDER_ALERT",
                    ),
                  })
              : removeBackgroundHandler
          }
        >
          {progress.length > 0 ? (
            <>
              <LoaderCircleIcon className="mr-1 h-4 w-4 animate-spin" />
              {t("NOBG.IN_PROGRESS_BUTTON_TITLE")}
            </>
          ) : (
            <>
              <EraserIcon className="mr-1 h-4 w-4" />
              {t("NOBG.START_BUTTON_TITLE")}
            </>
          )}
        </button>
      </div>
    </AutoHideScroll>
  );
};

export default NoBGTab;
