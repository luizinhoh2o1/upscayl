import { translationAtom } from "@/atoms/translations-atom";
import { useAtomValue } from "jotai";
import React from "react";

const PLACEHOLDER = "{shortcut}";

/** Renders "Ctrl" + "V" as physical keycaps. */
const Keycaps = ({ keys }: { keys: string[] }) => (
  <span className="inline-flex items-center gap-1.5 align-middle">
    {keys.map((key, index) => (
      <React.Fragment key={key}>
        {index > 0 && (
          <span aria-hidden className="text-base-content/50">
            +
          </span>
        )}
        <kbd className="keycap">
          <span>{key}</span>
        </kbd>
      </React.Fragment>
    ))}
  </span>
);

function InstructionsCard({ version, batchMode }) {
  const t = useAtomValue(translationAtom);

  // macOS uses the Command key; Windows and Linux both use Ctrl, whose name is
  // localized ("Strg" in German), so it comes from the locale file.
  const shortcutKeys =
    window.electron.platform === "mac"
      ? ["⌘", "V"]
      : [t("APP.RIGHT_PANE_INFO.PASTE_SHORTCUT_MODIFIER"), "V"];

  // The hint carries a {shortcut} placeholder so each language keeps its own
  // word order while the keycaps are injected as real elements.
  const pasteHint = t("APP.RIGHT_PANE_INFO.PASTE_IMAGE_DESCRIPTION")
    .split(PLACEHOLDER)
    .flatMap((part, index) =>
      index === 0
        ? [part]
        : [<Keycaps key={index} keys={shortcutKeys} />, part],
    );

  return (
    <div className="flex flex-col items-center gap-4 rounded-btn bg-base-200 p-4">
      <p className="text-lg font-semibold">
        {batchMode
          ? t("APP.RIGHT_PANE_INFO.SELECT_FOLDER")
          : t("APP.RIGHT_PANE_INFO.SELECT_IMAGE")}
      </p>
      {batchMode ? (
        <p className="w-full text-center text-base-content/80 md:w-96">
          {t("APP.RIGHT_PANE_INFO.SELECT_FOLDER_DESCRIPTION")}
        </p>
      ) : (
        <div className="flex flex-col gap-1 text-center text-sm text-base-content/70">
          <p>{t("APP.RIGHT_PANE_INFO.SELECT_IMAGES_DESCRIPTION")}</p>
          <p className="leading-relaxed">{pasteHint}</p>
        </div>
      )}
      <p className="badge badge-primary text-sm">Upscayl v{version}</p>
    </div>
  );
}

export default InstructionsCard;
