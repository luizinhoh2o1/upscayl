import { translationAtom } from "@/atoms/translations-atom";
import { ELECTRON_COMMANDS } from "@common/electron-commands";
import { GpuDevice } from "@common/types/types";
import { useAtomValue } from "jotai";
import React, { useEffect, useState } from "react";

/** Bytes to the rounded "8 GB" the vendors print on the box. */
const formatVram = (bytes: number | null) =>
  bytes === null ? null : `${Math.round((bytes / 1024 ** 3) * 10) / 10} GB`;

const label = (gpu: GpuDevice) => {
  const vram = formatVram(gpu.vram);
  const name = gpu.id === null ? gpu.name : `${gpu.id} — ${gpu.name}`;
  return vram ? `${name} · ${vram}` : name;
};

export function InputGpuId({ gpuId, handleGpuIdChange }) {
  const t = useAtomValue(translationAtom);
  const [gpus, setGpus] = useState<GpuDevice[] | null>(null);

  // The device list is fixed for the lifetime of the process, so ask once.
  useEffect(() => {
    window.electron
      .invoke(ELECTRON_COMMANDS.GET_GPU_LIST, null)
      .then(setGpus)
      .catch(() => setGpus([]));
  }, []);

  const usable = gpus?.filter((gpu) => gpu.compatible) ?? [];
  const unusable = gpus?.filter((gpu) => !gpu.compatible) ?? [];

  // A saved id that this machine no longer exposes would silently fall back to
  // "Automatic" in the select, so keep it listed until the user picks again.
  const missingSaved =
    gpuId && gpus && !usable.some((gpu) => gpu.id === gpuId) ? gpuId : null;

  return (
    <div className="flex flex-col gap-2">
      <p className="text-sm font-medium">{t("SETTINGS.GPU_ID_INPUT.TITLE")}</p>
      <p className="text-xs text-base-content/80">
        {t("SETTINGS.GPU_ID_INPUT.DESCRIPTION")}
      </p>
      {window.electron.platform === "win" && (
        <p className="text-xs text-base-content/80">
          {t("SETTINGS.GPU_ID_INPUT.ADDITIONAL_DESCRIPTION")}
        </p>
      )}

      <select
        className="select select-primary w-full max-w-xs"
        value={gpuId}
        disabled={gpus === null}
        onChange={handleGpuIdChange}
      >
        <option value="">
          {gpus === null
            ? t("SETTINGS.GPU_ID_INPUT.DETECTING")
            : t("SETTINGS.GPU_ID_INPUT.AUTO")}
        </option>

        {usable.length > 0 && (
          <optgroup
            label={t("SETTINGS.GPU_ID_INPUT.COMPATIBLE")}
            className="capitalize"
          >
            {usable.map((gpu) => (
              <option
                key={gpu.id}
                value={gpu.id as string}
                className="text-success"
              >
                {label(gpu)}
              </option>
            ))}
          </optgroup>
        )}

        {/* Listed so the user can see the card was found, but never selectable:
            picking it would only make upscayl-bin fail. */}
        {unusable.length > 0 && (
          <optgroup
            label={t("SETTINGS.GPU_ID_INPUT.INCOMPATIBLE")}
            className="capitalize"
          >
            {unusable.map((gpu) => (
              <option
                key={gpu.name}
                value=""
                disabled
                className="text-error line-through"
              >
                {label(gpu)}
              </option>
            ))}
          </optgroup>
        )}

        {missingSaved && (
          <option value={missingSaved} className="text-error">
            {t("SETTINGS.GPU_ID_INPUT.UNAVAILABLE", { id: missingSaved })}
          </option>
        )}
      </select>

      {unusable.length > 0 && (
        <p className="text-xs text-base-content/60">
          {t("SETTINGS.GPU_ID_INPUT.INCOMPATIBLE_REASON")}
        </p>
      )}

      {usable.length === 0 && gpus !== null && (
        <p className="text-xs text-warning">
          {t("SETTINGS.GPU_ID_INPUT.NONE_FOUND")}
        </p>
      )}
    </div>
  );
}
