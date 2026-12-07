import type {
  CreateVmRequest,
  TrueNasVmCreate,
  TrueNasVmDeviceAttributes,
} from "./vm-create-types";
import { VM_PLANS } from "./vm-plans";

export type ResolvedCpu = {
  vcpus: number;
  cores: number;
  threads: number;
  memoryMiB: number;
  /** null = no ballooning (omit min_memory; TrueNAS default). */
  minMemoryMiB: number | null;
  cpuMode?: "CUSTOM" | "HOST-MODEL" | "HOST-PASSTHROUGH";
  cpuModel?: string;
};

export function sanitizeVmName(name: string): string {
  const cleaned = name
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "");
  return cleaned || "vm";
}

export function resolveCpu(cpu: CreateVmRequest["cpu"]): ResolvedCpu {
  if ("planId" in cpu) {
    const plan = VM_PLANS.find((p) => p.id === cpu.planId);
    if (!plan) {
      throw new Error(`Unknown CPU plan: ${cpu.planId}`);
    }
    return {
      vcpus: plan.vcpus,
      cores: plan.cores,
      threads: plan.threads,
      memoryMiB: plan.memoryMiB,
      minMemoryMiB: null,
    };
  }

  const minMemoryMiB = cpu.minMemoryMiB != null ? cpu.minMemoryMiB : null;

  const resolved: ResolvedCpu = {
    vcpus: cpu.vcpus,
    cores: cpu.cores,
    threads: cpu.threads,
    memoryMiB: cpu.memoryMiB,
    minMemoryMiB,
  };

  if (cpu.cpuMode) {
    resolved.cpuMode = cpu.cpuMode;
  }
  if (cpu.cpuModel) {
    resolved.cpuModel = cpu.cpuModel;
  }

  return resolved;
}

/** `0000:03:00.0` -> `pci_0000_03_00_0` (libvirt-style key used by pptdev choices). */
export function toPptdev(slotOrKey: string): string {
  const v = slotOrKey.trim();
  if (/^pci_/i.test(v)) return v;
  if (/^[0-9a-f]{4}:[0-9a-f]{2}:[0-9a-f]{2}\.[0-9a-f]$/i.test(v)) {
    return `pci_${v.replace(/[:.]/g, "_")}`;
  }
  return v;
}

export function mapCreateVmRequest(req: CreateVmRequest): {
  vmPayload: TrueNasVmCreate;
  devices: TrueNasVmDeviceAttributes[];
  startAfterCreate: boolean;
} {
  const cpu = resolveCpu(req.cpu);
  const dataset = req.disk.dataset.replace(/\/$/, "");
  const zvolName = `${dataset}/${sanitizeVmName(req.name)}`;

  const devices: TrueNasVmDeviceAttributes[] = [
    {
      dtype: "DISK",
      create_zvol: true,
      zvol_name: zvolName,
      zvol_volsize: req.disk.sizeGiB * 1024 ** 3,
      type: req.disk.mode,
      path: null,
    },
    {
      dtype: "NIC",
      type: req.network.adapterType,
      nic_attach: req.network.nic,
    },
  ];

  if (req.media.isoPath) {
    devices.push({ dtype: "CDROM", path: req.media.isoPath });
  }

  if (req.advanced.display) {
    devices.push({
      dtype: "DISPLAY",
      type: "SPICE",
      bind: req.advanced.display.bind,
      password: req.advanced.display.password,
    });
  }

  if (req.gpu.pciSlot) {
    devices.push({ dtype: "PCI", pptdev: toPptdev(req.gpu.pciSlot) });
  }

  const vmPayload: TrueNasVmCreate = {
    name: req.name,
    ...(req.description ? { description: req.description } : {}),
    vcpus: cpu.vcpus,
    cores: cpu.cores,
    threads: cpu.threads,
    memory: cpu.memoryMiB,
    ...(cpu.minMemoryMiB != null ? { min_memory: cpu.minMemoryMiB } : {}),
    hyperv_enlightenments: req.advanced.hypervEnlightenments,
    bootloader: req.advanced.bootloader,
    time: req.advanced.time,
    shutdown_timeout: req.advanced.shutdownTimeout,
    autostart: req.advanced.autostart,
    enable_secure_boot: req.advanced.enableSecureBoot,
    trusted_platform_module: req.advanced.trustedPlatformModule,
    ensure_display_device: false,
  };

  if (cpu.cpuMode) {
    vmPayload.cpu_mode = cpu.cpuMode;
  }
  if (cpu.cpuModel) {
    vmPayload.cpu_model = cpu.cpuModel;
  }

  return { vmPayload, devices, startAfterCreate: req.startAfterCreate };
}
