export type GuestOs =
  | "windows"
  | "ubuntu"
  | "debian"
  | "fedora"
  | "centos"
  | "rhel"
  | "arch"
  | "suse"
  | "alpine"
  | "kali"
  | "linux"
  | "macos"
  | "freebsd"
  | "android"
  | "raspberrypi"
  | "unknown";

export type AppStatus = {
  setupRequired: boolean;
  unlocked: boolean;
  onboarded: boolean;
  host?: string;
  isoMediaPathConfigured?: boolean;
  isoMediaPath?: string | null;
};

export type VmCard = {
  id: number;
  name: string;
  state: string;
  vcpus: number;
  memoryBytes: number;
  autostart: boolean;
  description?: string;
  guestOs: GuestOs;
};

/** Keep in sync with server/src/truenas/vm-plans.ts */
export type VmPlanId = "1c-1g" | "1c-2g" | "2c-2g" | "2c-4g" | "4c-8g";

export type VmPlan = {
  id: VmPlanId;
  label: string;
  vcpus: number;
  cores: number;
  threads: number;
  memoryMiB: number;
};

export type CreateVmGuestOs = "windows" | "linux" | "freebsd";

export type CreateVmRequest = {
  name: string;
  description?: string;
  guestOs: CreateVmGuestOs;
  cpu:
    | { planId: VmPlanId | (string & {}) }
    | {
        vcpus: number;
        cores: number;
        threads: number;
        memoryMiB: number;
        minMemoryMiB?: number | null;
        cpuMode?: "CUSTOM" | "HOST-MODEL" | "HOST-PASSTHROUGH";
        cpuModel?: string | null;
      };
  disk: {
    dataset: string;
    sizeGiB: number;
    mode: "AHCI" | "VIRTIO";
  };
  network: {
    nic: string;
    adapterType: "E1000" | "VIRTIO";
  };
  media: { isoPath: string | null };
  gpu: { pciSlot: string | null };
  advanced: {
    time: "LOCAL" | "UTC";
    bootloader: "UEFI" | "UEFI_CSM";
    enableSecureBoot: boolean;
    trustedPlatformModule: boolean;
    hypervEnlightenments: boolean;
    shutdownTimeout: number;
    autostart: boolean;
    display: null | {
      bind: string;
      password: string;
    };
  };
  startAfterCreate: boolean;
};

export type VmCreateOptions = {
  nics: { name: string; label: string }[];
  datasets: { id: string; name: string }[];
  availableMemoryBytes: number;
  cpuModels: string[];
  gpus: { pci: string; slot?: string; label: string }[];
  isos: {
    path: string;
    name: string;
    guestOs: GuestOs;
    sizeBytes: number | null;
  }[];
  isoMediaPath: string | null;
  displayBindChoices: string[];
  plans: VmPlan[];
};

export type CreateVmResponse = {
  vm: VmCard;
  started: boolean;
  warning?: { code: string; message: string };
};

export type UpdateTrueNasSettingsResponse = {
  ok: boolean;
  isoMediaPath: string | null;
  isoMediaPathConfigured: boolean;
};
