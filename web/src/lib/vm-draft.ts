import type { CreateVmGuestOs, CreateVmRequest, VmPlanId } from "./types";

/** Keep in sync with server/src/truenas/vm-plans.ts */
export const VM_PLAN_IDS = [
  "1c-1g",
  "1c-2g",
  "2c-2g",
  "2c-4g",
  "4c-8g",
] as const satisfies readonly VmPlanId[];

export type VmDraftGuestOs = CreateVmGuestOs | "";

export type DiskMode = "AHCI" | "VIRTIO";
export type AdapterType = "E1000" | "VIRTIO";

export type VmDraft = {
  name: string;
  description: string;
  guestOs: VmDraftGuestOs;
  planId: VmPlanId;
  /** When true, use custom* fields instead of planId. */
  customCpu: boolean;
  customVcpus: number;
  customCores: number;
  customThreads: number;
  customMemoryMiB: number;
  customMinMemoryMiB: number | null;
  diskDataset: string;
  diskSizeGiB: number;
  diskMode: DiskMode;
  networkNic: string;
  adapterType: AdapterType;
  isoPath: string | null;
  gpuPciSlot: string | null;
  displayEnabled: boolean;
  displayPassword: string;
  displayBind: string;
  time: "LOCAL" | "UTC";
  bootloader: "UEFI" | "UEFI_CSM";
  enableSecureBoot: boolean;
  trustedPlatformModule: boolean;
  hypervEnlightenments: boolean | null;
  shutdownTimeout: number;
  autostart: boolean;
  startAfterCreate: boolean;
};

export function defaultDiskMode(guestOs: CreateVmGuestOs): DiskMode {
  return guestOs === "windows" ? "AHCI" : "VIRTIO";
}

export function defaultAdapterType(guestOs: CreateVmGuestOs): AdapterType {
  return guestOs === "windows" ? "E1000" : "VIRTIO";
}

function defaultHyperv(guestOs: CreateVmGuestOs): boolean {
  return guestOs === "windows";
}

/** Patch to apply when the guest OS changes: resets OS-derived defaults. */
export function guestOsPatch(guestOs: CreateVmGuestOs): Partial<VmDraft> {
  return {
    guestOs,
    diskMode: defaultDiskMode(guestOs),
    adapterType: defaultAdapterType(guestOs),
    hypervEnlightenments: null,
  };
}

export function createDefaultDraft(guestOs?: CreateVmGuestOs): VmDraft {
  return {
    name: "",
    description: "",
    guestOs: guestOs ?? "",
    planId: "2c-4g",
    customCpu: false,
    customVcpus: 2,
    customCores: 1,
    customThreads: 1,
    customMemoryMiB: 4096,
    customMinMemoryMiB: null,
    diskDataset: "",
    diskSizeGiB: 40,
    diskMode: guestOs ? defaultDiskMode(guestOs) : "VIRTIO",
    networkNic: "",
    adapterType: guestOs ? defaultAdapterType(guestOs) : "VIRTIO",
    isoPath: null,
    gpuPciSlot: null,
    displayEnabled: true,
    displayPassword: "",
    displayBind: "0.0.0.0",
    time: "LOCAL",
    bootloader: "UEFI",
    enableSecureBoot: false,
    trustedPlatformModule: false,
    hypervEnlightenments: null,
    shutdownTimeout: 90,
    autostart: true,
    startAfterCreate: true,
  };
}

export const VM_NAME_PATTERN = /^[a-zA-Z0-9_]+$/;

export function isValidVmName(name: string): boolean {
  return VM_NAME_PATTERN.test(name.trim());
}

export function canAdvance(step: number, draft: VmDraft): boolean {
  if (step === 0) {
    if (!draft.name.trim() || !draft.guestOs) return false;
    if (!isValidVmName(draft.name)) return false;
    if (
      draft.displayEnabled &&
      (draft.displayPassword.length < 1 || draft.displayPassword.length > 8)
    ) {
      return false;
    }
    return true;
  }
  if (step === 1) {
    if (!draft.customCpu) return Boolean(draft.planId);
    return (
      draft.customVcpus >= 1 &&
      draft.customCores >= 1 &&
      draft.customThreads >= 1 &&
      draft.customMemoryMiB >= 256 &&
      (draft.customMinMemoryMiB === null ||
        (draft.customMinMemoryMiB >= 256 &&
          draft.customMinMemoryMiB <= draft.customMemoryMiB))
    );
  }
  if (step === 2) {
    return Boolean(draft.diskDataset.trim()) && draft.diskSizeGiB >= 1;
  }
  if (step === 3) {
    return Boolean(draft.networkNic.trim());
  }
  if (step === 6) {
    for (let s = 0; s <= 3; s++) {
      if (!canAdvance(s, draft)) return false;
    }
    return true;
  }
  return true;
}

export function draftToCreateRequest(draft: VmDraft): CreateVmRequest {
  if (!draft.guestOs) {
    throw new Error("guestOs is required");
  }
  const guestOs = draft.guestOs;
  const hyperv =
    draft.hypervEnlightenments ?? defaultHyperv(guestOs);

  return {
    name: draft.name.trim(),
    ...(draft.description.trim()
      ? { description: draft.description.trim() }
      : {}),
    guestOs,
    cpu: draft.customCpu
      ? {
          vcpus: draft.customVcpus,
          cores: draft.customCores,
          threads: draft.customThreads,
          memoryMiB: draft.customMemoryMiB,
          minMemoryMiB: draft.customMinMemoryMiB,
        }
      : { planId: draft.planId },
    disk: {
      dataset: draft.diskDataset.trim(),
      sizeGiB: draft.diskSizeGiB,
      mode: draft.diskMode,
    },
    network: {
      nic: draft.networkNic.trim(),
      adapterType: draft.adapterType,
    },
    media: { isoPath: draft.isoPath },
    gpu: { pciSlot: draft.gpuPciSlot },
    advanced: {
      time: draft.time,
      bootloader: draft.bootloader,
      enableSecureBoot: draft.enableSecureBoot,
      trustedPlatformModule: draft.trustedPlatformModule,
      hypervEnlightenments: hyperv,
      shutdownTimeout: draft.shutdownTimeout,
      autostart: draft.autostart,
      display: draft.displayEnabled
        ? {
            bind: draft.displayBind,
            password: draft.displayPassword,
          }
        : null,
    },
    startAfterCreate: draft.startAfterCreate,
  };
}