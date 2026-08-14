import { spawn } from "child_process";
import { execPath, modelsPath } from "../utils/get-resource-paths";
import { getPlatform } from "../utils/get-device-specs";
import logit from "../utils/logit";
import { GpuDevice } from "../../common/types/types";

/**
 * Two independent sources are merged here:
 *
 * 1. upscayl-bin prints every Vulkan device ncnn can actually use on stderr,
 *    before it even validates the input path:
 *      [0 AMD Radeon RX 580 2048SP]  queueC=1[2]  queueG=0[1]  queueT=2[2]
 *    Being in that list is the whole "minimum spec" — a card missing from it
 *    has no usable Vulkan driver, whatever the OS reports.
 *
 * 2. The OS device list, which also knows the cards Vulkan rejected and how
 *    much video memory each one has. That is what lets the UI show an
 *    incompatible GPU instead of silently hiding it.
 */

const DEVICE_LINE = /^\[(\d+)\s+(.+?)\]\s\s/;
const PROBE_TIMEOUT_MS = 10_000;
const COMMAND_TIMEOUT_MS = 5_000;

let cached: GpuDevice[] | null = null;

const run = (command: string, args: string[], timeout: number) =>
  new Promise<{ stdout: string; stderr: string }>((resolve) => {
    let stdout = "";
    let stderr = "";

    const child = spawn(command, args);
    const done = () => {
      clearTimeout(timer);
      resolve({ stdout, stderr });
    };
    const timer = setTimeout(() => {
      child.kill();
      done();
    }, timeout);

    child.stdout?.on("data", (chunk) => (stdout += chunk.toString()));
    child.stderr?.on("data", (chunk) => (stderr += chunk.toString()));
    child.on("close", done);
    child.on("error", (error) => {
      logit(`[ERROR] ${command} failed: `, error);
      done();
    });
  });

const probeVulkanDevices = async () => {
  // A model path is passed so the run fails on the missing image and exits
  // cleanly; without it the binary aborts on the model and crashes instead.
  const { stderr } = await run(
    execPath,
    [
      "-i",
      "__upscayl_gpu_probe__",
      "-o",
      "__upscayl_gpu_probe__.png",
      "-m",
      modelsPath,
      "-n",
      "upscayl-standard-4x",
    ],
    PROBE_TIMEOUT_MS,
  );

  // Each device prints several lines, so collapse them by index.
  const devices = new Map<string, string>();
  for (const line of stderr.split(/\r?\n/)) {
    const match = DEVICE_LINE.exec(line);
    if (match) devices.set(match[1], match[2]);
  }

  return [...devices].map(([id, name]) => ({ id, name }));
};

type SystemGpu = { name: string; vram: number | null };

const DISPLAY_ADAPTERS_KEY =
  "HKLM\\SYSTEM\\CurrentControlSet\\Control\\Class\\{4d36e968-e325-11ce-bfc1-08002be10318}";

const listWindowsGpus = async (): Promise<SystemGpu[]> => {
  // Win32_VideoController.AdapterRAM is a uint32 and saturates at 4 GB, so the
  // registry's qwMemorySize is the only place with the real size.
  const [descriptions, memory] = await Promise.all([
    run("reg", ["query", DISPLAY_ADAPTERS_KEY, "/s", "/v", "DriverDesc"], COMMAND_TIMEOUT_MS),
    run(
      "reg",
      ["query", DISPLAY_ADAPTERS_KEY, "/s", "/v", "HardwareInformation.qwMemorySize"],
      COMMAND_TIMEOUT_MS,
    ),
  ]);

  // reg prints "<subkey>\n    <value>    <type>    <data>", so walk both dumps
  // keeping the last subkey seen.
  const collect = (output: string, valueName: string) => {
    const found = new Map<string, string>();
    let subkey = "";
    for (const line of output.split(/\r?\n/)) {
      if (line.startsWith("HKEY_")) {
        subkey = line.trim();
        continue;
      }
      const match = new RegExp(`^\\s+${valueName}\\s+REG_\\w+\\s+(.+?)\\s*$`).exec(line);
      if (match && subkey) found.set(subkey, match[1]);
    }
    return found;
  };

  const names = collect(descriptions.stdout, "DriverDesc");
  const sizes = collect(memory.stdout, "HardwareInformation\\.qwMemorySize");

  const gpus: SystemGpu[] = [];
  for (const [subkey, name] of names) {
    const raw = sizes.get(subkey);
    const vram = raw ? Number.parseInt(raw, 16) : NaN;

    // Virtual adapters (Remote Desktop, Basic Display, mirror drivers) register
    // under the same display class but declare no memory. Listing them as
    // incompatible GPUs is just noise. A real card that somehow omits the value
    // still shows up when the Vulkan probe reports it.
    if (!Number.isFinite(vram) || vram <= 0) continue;

    gpus.push({ name, vram });
  }
  return gpus;
};

const listMacGpus = async (): Promise<SystemGpu[]> => {
  const { stdout } = await run(
    "system_profiler",
    ["SPDisplaysDataType", "-json"],
    COMMAND_TIMEOUT_MS,
  );

  try {
    const entries = JSON.parse(stdout).SPDisplaysDataType ?? [];
    return entries.map((entry: any) => {
      // Reported as human text, e.g. "8 GB" or "1536 MB".
      const text: string = entry.spdisplays_vram ?? entry.spdisplays_vram_shared ?? "";
      const size = /^([\d.]+)\s*(MB|GB)$/i.exec(text.trim());
      const vram = size
        ? Number(size[1]) * (size[2].toUpperCase() === "GB" ? 1024 ** 3 : 1024 ** 2)
        : null;
      return { name: entry.sppci_model ?? entry._name ?? "GPU", vram };
    });
  } catch {
    return [];
  }
};

const listLinuxGpus = async (): Promise<SystemGpu[]> => {
  const { stdout } = await run("lspci", ["-mm"], COMMAND_TIMEOUT_MS);

  return stdout
    .split(/\r?\n/)
    .filter((line) => /"(VGA compatible controller|3D controller|Display controller)"/.test(line))
    .map((line) => {
      const fields = line.match(/"([^"]*)"/g)?.map((field) => field.slice(1, -1)) ?? [];
      // fields: [class, vendor, device, ...]
      const name = [fields[1], fields[2]].filter(Boolean).join(" ").trim();
      // ponytail: no VRAM on Linux — it needs per-vendor sysfs/nvidia-smi probing.
      return { name: name || "GPU", vram: null };
    });
};

const listSystemGpus = () => {
  switch (getPlatform()) {
    case "win":
      return listWindowsGpus();
    case "mac":
      return listMacGpus();
    default:
      return listLinuxGpus();
  }
};

/** Vulkan and the OS spell the same card slightly differently often enough. */
const normalize = (name: string) => name.toLowerCase().replace(/[^a-z0-9]/g, "");

const sameGpu = (a: string, b: string) => {
  const [x, y] = [normalize(a), normalize(b)];
  return x === y || x.includes(y) || y.includes(x);
};

const getGpus = async (): Promise<GpuDevice[]> => {
  if (cached) return cached;

  const [vulkan, system] = await Promise.all([
    probeVulkanDevices(),
    listSystemGpus().catch(() => [] as SystemGpu[]),
  ]);

  // The OS lists the same adapter under several driver subkeys, so keep one
  // entry per name and the largest memory figure reported for it.
  const unique = new Map<string, SystemGpu>();
  for (const gpu of system) {
    const previous = unique.get(normalize(gpu.name));
    if (!previous || (gpu.vram ?? 0) > (previous.vram ?? 0)) {
      unique.set(normalize(gpu.name), gpu);
    }
  }

  const devices: GpuDevice[] = [...unique.values()].map((gpu) => {
    const match = vulkan.find((device) => sameGpu(device.name, gpu.name));
    return {
      id: match?.id ?? null,
      name: gpu.name,
      vram: gpu.vram,
      compatible: Boolean(match),
    };
  });

  // Anything Vulkan exposed that the OS listing missed is still usable.
  for (const device of vulkan) {
    if (!devices.some((gpu) => gpu.id === device.id)) {
      devices.push({ ...device, vram: null, compatible: true });
    }
  }

  // Usable cards first, then by memory.
  devices.sort(
    (a, b) =>
      Number(b.compatible) - Number(a.compatible) || (b.vram ?? 0) - (a.vram ?? 0),
  );

  cached = devices;
  logit("[GPU] Detected GPUs: ", cached);
  return cached;
};

export default getGpus;
