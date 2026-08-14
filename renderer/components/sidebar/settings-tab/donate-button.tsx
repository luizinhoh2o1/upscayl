import { translationAtom } from "@/atoms/translations-atom";
import { useAtomValue } from "jotai";
import { GemIcon } from "lucide-react";
import React from "react";

export function DonateButton() {
  const t = useAtomValue(translationAtom);

  return (
    <div className="flex flex-col gap-2 text-sm font-medium">
      <p>{t("SETTINGS.DONATE.DESCRIPTION")}</p>
      <a
        href="https://buymeacoffee.com/fossisthefuture"
        target="_blank"
        className="btn btn-primary"
      >
        <GemIcon className="mr-1 h-4 w-4" />
        {t("SETTINGS.DONATE.BUTTON_TITLE")}
      </a>
    </div>
  );
}
