import { translationAtom } from "@/atoms/translations-atom";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { useAtomValue } from "jotai";
import { AlertTriangleIcon } from "lucide-react";
import React, { useState } from "react";

export function ResetSettingsButton() {
  const t = useAtomValue(translationAtom);
  const [open, setOpen] = useState(false);

  return (
    <div className="flex flex-col items-start gap-2">
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogTrigger asChild>
          <button className="btn btn-error">
            <AlertTriangleIcon className="mr-1 h-4 w-4" />
            {t("SETTINGS.RESET_SETTINGS.BUTTON_TITLE")}
          </button>
        </DialogTrigger>
        <DialogContent className="z-50 sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <AlertTriangleIcon className="h-5 w-5 text-error" />
              {t("SETTINGS.RESET_SETTINGS.CONFIRM_TITLE")}
            </DialogTitle>
            <DialogDescription className="text-sm leading-relaxed">
              {t("SETTINGS.RESET_SETTINGS.CONFIRM_DESCRIPTION")}
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2">
            <button className="btn btn-ghost" onClick={() => setOpen(false)}>
              {t("SETTINGS.RESET_SETTINGS.CANCEL")}
            </button>
            <button
              className="btn btn-error"
              onClick={() => {
                localStorage.clear();
                setOpen(false);
                alert(t("SETTINGS.RESET_SETTINGS.ALERT"));
              }}
            >
              {t("SETTINGS.RESET_SETTINGS.CONFIRM")}
            </button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
