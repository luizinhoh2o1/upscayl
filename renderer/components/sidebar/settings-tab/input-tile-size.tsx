import { translationAtom } from "@/atoms/translations-atom";
import { tileSizeAtom } from "@/atoms/user-settings-atom";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { isValidTileSize, MIN_TILE_SIZE } from "@common/tile-size";
import { useAtom, useAtomValue } from "jotai";
import { HelpCircle } from "lucide-react";
import React from "react";

export function InputTileSize() {
  const [tileSize, setTileSize] = useAtom(tileSizeAtom);
  const t = useAtomValue(translationAtom);

  const invalid = !isValidTileSize(tileSize);

  return (
    <div>
      <div className="flex flex-col gap-1">
        <div className="flex items-center gap-1">
          <p className="text-sm font-medium">
            {t("SETTINGS.CUSTOM_TILE_SIZE.TITLE")}
          </p>
          <Dialog>
            <DialogTrigger asChild>
              <button
                type="button"
                // Square, fully round, and exactly one line of text tall so it
                // sits level with the label next to it.
                className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full p-0 leading-none text-base-content/60 transition-colors hover:bg-base-content/10 hover:text-base-content"
                aria-label={t("SETTINGS.CUSTOM_TILE_SIZE.HELP_ARIA")}
                title={t("SETTINGS.CUSTOM_TILE_SIZE.HELP_ARIA")}
              >
                <HelpCircle className="h-3.5 w-3.5" />
              </button>
            </DialogTrigger>
            <DialogContent className="z-50 sm:max-w-lg">
              <DialogHeader>
                <DialogTitle>
                  {t("SETTINGS.CUSTOM_TILE_SIZE.HELP_TITLE")}
                </DialogTitle>
              </DialogHeader>
              <DialogDescription className="whitespace-pre-line text-sm leading-relaxed">
                {t("SETTINGS.CUSTOM_TILE_SIZE.HELP_BODY")}
              </DialogDescription>
            </DialogContent>
          </Dialog>
        </div>
        <p className="text-xs text-base-content/80">
          <br />
          {t("SETTINGS.CUSTOM_TILE_SIZE.DESCRIPTION")}
        </p>
      </div>
      <div className="mt-2 flex flex-col gap-1">
        <input
          type="number"
          min={0}
          step={1}
          value={tileSize ?? ""}
          onFocus={(e) => {
            // Stepping an empty number input starts at min + step, which would
            // land on the invalid 1. Seed the auto value instead, selected so
            // typing replaces it rather than appending to it.
            if (tileSize === null) setTileSize(0);
            e.currentTarget.select();
          }}
          onChange={(e) => {
            if (e.currentTarget.value === "") {
              setTileSize(null);
              localStorage.removeItem("customWidth");
              return;
            }
            setTileSize(parseInt(e.currentTarget.value));
          }}
          placeholder="0 = Auto"
          aria-invalid={invalid}
          className={`input [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none ${
            invalid ? "input-error" : "input-primary"
          }`}
        />
        <p
          className={`text-xs ${invalid ? "text-error" : "text-base-content/60"}`}
        >
          {invalid
            ? t("ERRORS.TILE_SIZE_ERROR.INVALID_VALUE", {
                value: String(tileSize),
                min: String(MIN_TILE_SIZE),
              })
            : t("SETTINGS.CUSTOM_TILE_SIZE.LIMITS")}
        </p>
      </div>
    </div>
  );
}
