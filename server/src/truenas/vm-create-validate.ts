import path from "node:path";

import type { CreateVmRequest } from "./vm-create-types";
import { VM_PLANS } from "./vm-plans";

export type ValidationError = {
  code: string;
  message: string;
};

const VM_NAME_RE = /^[a-zA-Z0-9_]+$/;
const GUEST_OS = new Set(["windows", "linux", "freebsd"]);
const DISK_MODES = new Set(["AHCI", "VIRTIO"]);
const ADAPTER_TYPES = new Set(["E1000", "VIRTIO"]);
const TIME_VALUES = new Set(["LOCAL", "UTC"]);
const BOOTLOADERS = new Set(["UEFI", "UEFI_CSM"]);
const CPU_MODES = new Set(["CUSTOM", "HOST-MODEL", "HOST-PASSTHROUGH"]);
const PLAN_IDS = new Set(VM_PLANS.map((p) => p.id));

function isPositiveInt(n: unknown): n is number {
  return typeof n === "number" && Number.isInteger(n) && n > 0;
}

function invalid(code: string, message: string): ValidationError {
  return { code, message };
}

export function validateCreateVmBody(
  body: unknown,
  isoMediaPath: string | null = null,
): { ok: true; req: CreateVmRequest } | { ok: false; error: ValidationError } {
  if (!body || typeof body !== "object") {
    return {
      ok: false,
      error: invalid("INVALID_REQUEST", "Request body must be an object"),
    };
  }
  const raw = body as Record<string, unknown>;

  if (typeof raw.name !== "string" || !raw.name.trim()) {
    return {
      ok: false,
      error: invalid("INVALID_REQUEST", "VM name is required"),
    };
  }
  const name = raw.name.trim();
  if (!VM_NAME_RE.test(name)) {
    return {
      ok: false,
      error: invalid(
        "INVALID_REQUEST",
        "VM name must contain only letters, numbers, and underscores",
      ),
    };
  }

  if (typeof raw.guestOs !== "string" || !GUEST_OS.has(raw.guestOs)) {
    return {
      ok: false,
      error: invalid(
        "INVALID_REQUEST",
        "guestOs must be windows, linux, or freebsd",
      ),
    };
  }

  const cpuErr = validateCpu(raw.cpu);
  if (cpuErr) return { ok: false, error: cpuErr };

  const diskErr = validateDisk(raw.disk);
  if (diskErr) return { ok: false, error: diskErr };

  const networkErr = validateNetwork(raw.network);
  if (networkErr) return { ok: false, error: networkErr };

  const mediaErr = validateMedia(raw.media, isoMediaPath);
  if (mediaErr) return { ok: false, error: mediaErr };

  const gpuErr = validateGpu(raw.gpu);
  if (gpuErr) return { ok: false, error: gpuErr };

  const advancedErr = validateAdvanced(raw.advanced);
  if (advancedErr) return { ok: false, error: advancedErr };

  if (typeof raw.startAfterCreate !== "boolean") {
    return {
      ok: false,
      error: invalid("INVALID_REQUEST", "startAfterCreate must be a boolean"),
    };
  }

  const req: CreateVmRequest = {
    name,
    ...(typeof raw.description === "string" && raw.description.trim()
      ? { description: raw.description.trim() }
      : {}),
    guestOs: raw.guestOs as CreateVmRequest["guestOs"],
    cpu: normalizeCpu(raw.cpu),
    disk: normalizeDisk(raw.disk),
    network: normalizeNetwork(raw.network),
    media: normalizeMedia(raw.media),
    gpu: normalizeGpu(raw.gpu),
    advanced: normalizeAdvanced(raw.advanced),
    startAfterCreate: raw.startAfterCreate,
  };

  return { ok: true, req };
}

function validateCpu(cpu: unknown): ValidationError | null {
  if (!cpu || typeof cpu !== "object") {
    return invalid("INVALID_REQUEST", "cpu is required");
  }
  const c = cpu as Record<string, unknown>;
  if ("planId" in c) {
    if (typeof c.planId !== "string" || !PLAN_IDS.has(c.planId as never)) {
      return invalid("INVALID_REQUEST", "Unknown or invalid CPU plan");
    }
    return null;
  }
  if (
    !isPositiveInt(c.vcpus) ||
    !isPositiveInt(c.cores) ||
    !isPositiveInt(c.threads) ||
    typeof c.memoryMiB !== "number" ||
    !Number.isInteger(c.memoryMiB) ||
    c.memoryMiB < 256
  ) {
    return invalid(
      "INVALID_REQUEST",
      "Custom CPU requires positive vcpus, cores, threads and memoryMiB ≥ 256",
    );
  }
  if (
    c.minMemoryMiB != null &&
    (typeof c.minMemoryMiB !== "number" ||
      !Number.isInteger(c.minMemoryMiB) ||
      c.minMemoryMiB < 0)
  ) {
    return invalid("INVALID_REQUEST", "minMemoryMiB must be a non-negative integer");
  }
  if (c.cpuMode != null && (typeof c.cpuMode !== "string" || !CPU_MODES.has(c.cpuMode))) {
    return invalid("INVALID_REQUEST", "Invalid cpuMode");
  }
  return null;
}

function normalizeCpu(cpu: unknown): CreateVmRequest["cpu"] {
  const c = cpu as Record<string, unknown>;
  if ("planId" in c) {
    return { planId: c.planId as string };
  }
  return {
    vcpus: c.vcpus as number,
    cores: c.cores as number,
    threads: c.threads as number,
    memoryMiB: c.memoryMiB as number,
    ...(c.minMemoryMiB != null ? { minMemoryMiB: c.minMemoryMiB as number } : {}),
    ...(typeof c.cpuMode === "string"
      ? {
          cpuMode: c.cpuMode as
            | "CUSTOM"
            | "HOST-MODEL"
            | "HOST-PASSTHROUGH",
        }
      : {}),
    ...(typeof c.cpuModel === "string" ? { cpuModel: c.cpuModel } : {}),
  } as CreateVmRequest["cpu"];
}

function validateDisk(disk: unknown): ValidationError | null {
  if (!disk || typeof disk !== "object") {
    return invalid("INVALID_REQUEST", "disk is required");
  }
  const d = disk as Record<string, unknown>;
  if (typeof d.dataset !== "string" || !d.dataset.trim()) {
    return invalid("INVALID_REQUEST", "disk.dataset is required");
  }
  if (typeof d.sizeGiB !== "number" || d.sizeGiB < 1) {
    return invalid("INVALID_REQUEST", "disk.sizeGiB must be at least 1");
  }
  if (typeof d.mode !== "string" || !DISK_MODES.has(d.mode)) {
    return invalid("INVALID_REQUEST", "disk.mode must be AHCI or VIRTIO");
  }
  return null;
}

function normalizeDisk(disk: unknown): CreateVmRequest["disk"] {
  const d = disk as Record<string, unknown>;
  return {
    dataset: (d.dataset as string).trim(),
    sizeGiB: d.sizeGiB as number,
    mode: d.mode as CreateVmRequest["disk"]["mode"],
  };
}

function validateNetwork(network: unknown): ValidationError | null {
  if (!network || typeof network !== "object") {
    return invalid("INVALID_REQUEST", "network is required");
  }
  const n = network as Record<string, unknown>;
  if (typeof n.nic !== "string" || !n.nic.trim()) {
    return invalid("INVALID_REQUEST", "network.nic is required");
  }
  if (typeof n.adapterType !== "string" || !ADAPTER_TYPES.has(n.adapterType)) {
    return invalid("INVALID_REQUEST", "network.adapterType must be E1000 or VIRTIO");
  }
  return null;
}

function normalizeNetwork(network: unknown): CreateVmRequest["network"] {
  const n = network as Record<string, unknown>;
  return {
    nic: (n.nic as string).trim(),
    adapterType: n.adapterType as CreateVmRequest["network"]["adapterType"],
  };
}

function isUnderDirectory(candidate: string, dir: string): boolean {
  const base = path.posix.normalize(dir).replace(/\/+$/, "");
  const normalized = path.posix.normalize(candidate);
  return base !== "" && normalized.startsWith(`${base}/`);
}

function validateMedia(
  media: unknown,
  isoMediaPath: string | null,
): ValidationError | null {
  if (!media || typeof media !== "object") {
    return invalid("INVALID_REQUEST", "media is required");
  }
  const m = media as Record<string, unknown>;
  if (m.isoPath === null) return null;
  if (typeof m.isoPath !== "string" || !m.isoPath.trim()) {
    return invalid("INVALID_REQUEST", "media.isoPath must be a string path or null");
  }
  if (!/\.iso$/i.test(m.isoPath.trim())) {
    return invalid("INVALID_REQUEST", "media.isoPath must end with .iso");
  }
  const isoPath = m.isoPath.trim();
  if (!isoMediaPath) {
    return invalid(
      "ISO_MEDIA_PATH_REQUIRED",
      "Configure an ISO media directory in settings before attaching an ISO",
    );
  }
  if (isoPath.split("/").includes("..")) {
    return invalid("INVALID_ISO_PATH", "media.isoPath must not contain '..'");
  }
  if (!isUnderDirectory(isoPath, isoMediaPath)) {
    return invalid(
      "INVALID_ISO_PATH",
      "media.isoPath must be inside the configured ISO media directory",
    );
  }
  return null;
}

function normalizeMedia(media: unknown): CreateVmRequest["media"] {
  const m = media as Record<string, unknown>;
  if (m.isoPath === null) return { isoPath: null };
  return { isoPath: (m.isoPath as string).trim() };
}

function validateGpu(gpu: unknown): ValidationError | null {
  if (!gpu || typeof gpu !== "object") {
    return invalid("INVALID_REQUEST", "gpu is required");
  }
  const g = gpu as Record<string, unknown>;
  if (g.pciSlot !== null && typeof g.pciSlot !== "string") {
    return invalid("INVALID_REQUEST", "gpu.pciSlot must be a string or null");
  }
  return null;
}

function normalizeGpu(gpu: unknown): CreateVmRequest["gpu"] {
  const g = gpu as Record<string, unknown>;
  return { pciSlot: g.pciSlot === null ? null : (g.pciSlot as string) };
}

function validateAdvanced(advanced: unknown): ValidationError | null {
  if (!advanced || typeof advanced !== "object") {
    return invalid("INVALID_REQUEST", "advanced is required");
  }
  const a = advanced as Record<string, unknown>;
  if (typeof a.time !== "string" || !TIME_VALUES.has(a.time)) {
    return invalid("INVALID_REQUEST", "advanced.time must be LOCAL or UTC");
  }
  if (typeof a.bootloader !== "string" || !BOOTLOADERS.has(a.bootloader)) {
    return invalid("INVALID_REQUEST", "advanced.bootloader must be UEFI or UEFI_CSM");
  }
  for (const key of [
    "enableSecureBoot",
    "trustedPlatformModule",
    "hypervEnlightenments",
    "autostart",
  ] as const) {
    if (typeof a[key] !== "boolean") {
      return invalid("INVALID_REQUEST", `advanced.${key} must be a boolean`);
    }
  }
  if (
    typeof a.shutdownTimeout !== "number" ||
    !Number.isInteger(a.shutdownTimeout) ||
    a.shutdownTimeout < 0
  ) {
    return invalid("INVALID_REQUEST", "advanced.shutdownTimeout must be a non-negative integer");
  }
  if (a.display === null) return null;
  if (!a.display || typeof a.display !== "object") {
    return invalid("INVALID_REQUEST", "advanced.display must be an object or null");
  }
  const d = a.display as Record<string, unknown>;
  if (typeof d.bind !== "string" || !d.bind.trim()) {
    return invalid("INVALID_REQUEST", "display.bind is required");
  }
  if (typeof d.password !== "string" || d.password.length < 1 || d.password.length > 8) {
    return {
      code: "INVALID_DISPLAY_PASSWORD",
      message: "Display password must be 1–8 characters",
    };
  }
  return null;
}

function normalizeAdvanced(advanced: unknown): CreateVmRequest["advanced"] {
  const a = advanced as Record<string, unknown>;
  let display: CreateVmRequest["advanced"]["display"] = null;
  if (a.display !== null && typeof a.display === "object") {
    const d = a.display as Record<string, unknown>;
    display = {
      bind: (d.bind as string).trim(),
      password: d.password as string,
    };
  }
  return {
    time: a.time as CreateVmRequest["advanced"]["time"],
    bootloader: a.bootloader as CreateVmRequest["advanced"]["bootloader"],
    enableSecureBoot: a.enableSecureBoot as boolean,
    trustedPlatformModule: a.trustedPlatformModule as boolean,
    hypervEnlightenments: a.hypervEnlightenments as boolean,
    shutdownTimeout: a.shutdownTimeout as number,
    autostart: a.autostart as boolean,
    display,
  };
}