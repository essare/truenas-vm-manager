import type { GuestOs } from "./guest-os";
import type { VmPlanId } from "./vm-plans";

export type CreateVmRequest = {
  name: string;
  description?: string;
  guestOs: "windows" | "linux" | "freebsd";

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

export type TrueNasVmDiskAttributes = {
  dtype: "DISK";
  create_zvol: true;
  zvol_name: string;
  zvol_volsize: number;
  type: "AHCI" | "VIRTIO";
  path: null;
};

export type TrueNasVmNicAttributes = {
  dtype: "NIC";
  type: "E1000" | "VIRTIO";
  nic_attach: string;
};

export type TrueNasVmCdromAttributes = {
  dtype: "CDROM";
  path: string;
};

export type TrueNasVmDisplayAttributes = {
  dtype: "DISPLAY";
  type: "SPICE";
  bind: string;
  password: string;
};

export type TrueNasVmPciAttributes = {
  dtype: "PCI";
  pptdev: string;
};

export type TrueNasVmDeviceAttributes =
  | TrueNasVmDiskAttributes
  | TrueNasVmNicAttributes
  | TrueNasVmCdromAttributes
  | TrueNasVmDisplayAttributes
  | TrueNasVmPciAttributes;

/** Body for `vm.device.create` (devices cannot be passed to `vm.create`). */
export type TrueNasVmDeviceCreate = {
  vm: number;
  attributes: TrueNasVmDeviceAttributes;
  order?: number | null;
};

export type TrueNasVmCreate = {
  name: string;
  description?: string;
  vcpus: number;
  cores: number;
  threads: number;
  memory: number;
  /** Omitted unless the user opted into ballooning (TrueNAS default: none). */
  min_memory?: number;
  hyperv_enlightenments: boolean;
  bootloader: "UEFI" | "UEFI_CSM";
  time: "LOCAL" | "UTC";
  shutdown_timeout: number;
  autostart: boolean;
  enable_secure_boot: boolean;
  trusted_platform_module: boolean;
  /** We attach DISPLAY ourselves (or intentionally none). */
  ensure_display_device: false;
  cpu_mode?: "CUSTOM" | "HOST-MODEL" | "HOST-PASSTHROUGH";
  cpu_model?: string;
};

export type VmCreateOptions = {
  nics: { name: string; label: string }[];
  datasets: { id: string; name: string }[];
  availableMemoryBytes: number;
  cpuModels: string[];
  gpus: { pci: string; slot: string; label: string }[];
  isos: {
    path: string;
    name: string;
    guestOs: GuestOs;
    sizeBytes: number | null;
  }[];
  isoMediaPath: string | null;
  displayBindChoices: string[];
};