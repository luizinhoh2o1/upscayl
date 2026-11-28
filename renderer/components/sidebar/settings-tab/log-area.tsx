import { translationAtom } from "@/atoms/translations-atom";
import { ELECTRON_COMMANDS } from "@common/electron-commands";
import { useAtomValue } from "jotai";
import { ExternalLinkIcon } from "lucide-react";
import React from "react";

export function LogArea() {
  const t = useAtomValue(translationAtom);

  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm font-medium">LOGS</p>

      <button
        className="btn btn-primary"
        onClick={() =>
          window.electron.send(ELECTRON_COMMANDS.OPEN_LOG_WINDOW, null)
        }
      >
        <ExternalLinkIcon className="mr-1 h-4 w-4" />
        {t("SETTINGS.LOG_AREA.OPEN_BUTTON_TITLE")}
      </button>
    </div>
  );
}
