import { describe, expect, test } from "bun:test";
import { mapCreateVmRequest } from "../src/truenas/vm-create-mapper";
import type { CreateVmRequest } from "../src/truenas/vm-create-types";

function baseRequest(over: Partial<CreateVmRequest> = {}): CreateVmRequest {
  return {
    name: "lab_linux",
    description: "test",
    guestOs: "linux",
    cpu: { planId: "2c-4g" },
    disk: { dataset: "tank/vms", sizeGiB: 40, mode: "VIRTIO" },
    network: { nic: "br0", adapterType: "VIRTIO" },
    media: { isoPath: "/mnt/tank/isos/ubuntu.iso" },
    gpu: { pciSlot: null },
    advanced: {
      time: "LOCAL",
      bootloader: "UEFI",
      enableSecureBoot: false,
      trustedPlatformModule: false,
      hypervEnlightenments: false,
      shutdownTimeout: 90,
      autostart: true,
      display: { bind: "0.0.0.0", password: "secret12" },
    },
    startAfterCreate: true,
    ...over,
  };
}

test("maps linux VM with disk, nic, cdrom, display", () => {
  const { vmPayload: payload, devices, startAfterCreate } = mapCreateVmRequest(baseRequest());
  expect(startAfterCreate).toBe(true);
  expect(payload.name).toBe("lab_linux");
  expect(payload.memory).toBe(4096);
  expect(payload.vcpus).toBe(2);
  expect(payload.hyperv_enlightenments).toBe(false);
  expect(payload).not.toHaveProperty("devices");
  expect(payload.ensure_display_device).toBe(false);
  expect(devices.map((d) => d.dtype)).toEqual(["DISK", "NIC", "CDROM", "DISPLAY"]);
  const disk = devices.find((d) => d.dtype === "DISK") as Extract<
    (typeof devices)[number],
    { dtype: "DISK" }
  >;
  expect(disk.create_zvol).toBe(true);
  expect(disk.zvol_name).toBe("tank/vms/lab_linux");
  expect(disk.zvol_volsize).toBe(40 * 1024 ** 3);
  expect(disk.type).toBe("VIRTIO");
  expect(disk.path).toBeNull();
  expect(disk).not.toHaveProperty("volume_name");
  expect(devices.find((d) => d.dtype === "DISPLAY")).toMatchObject({
    type: "SPICE",
    bind: "0.0.0.0",
  });
});

test("windows enables hyperv and skips cdrom when media null", () => {
  const { vmPayload: payload, devices } = mapCreateVmRequest(
    baseRequest({
      guestOs: "windows",
      media: { isoPath: null },
      gpu: { pciSlot: "0000:01:00.0" },
      advanced: {
        time: "LOCAL",
        bootloader: "UEFI",
        enableSecureBoot: true,
        trustedPlatformModule: true,
        hypervEnlightenments: true,
        shutdownTimeout: 90,
        autostart: true,
        display: null,
      },
    }),
  );
  expect(payload.hyperv_enlightenments).toBe(true);
  expect(payload.enable_secure_boot).toBe(true);
  expect(payload.trusted_platform_module).toBe(true);
  expect(devices.map((d) => d.dtype)).toEqual(["DISK", "NIC", "PCI"]);
  expect(devices.find((d) => d.dtype === "PCI")).toEqual({
    dtype: "PCI",
    pptdev: "pci_0000_01_00_0",
  });
});

test("unknown planId throws", () => {
  expect(() =>
    mapCreateVmRequest(baseRequest({ cpu: { planId: "nope" } })),
  ).toThrow(/plan/i);
});

test("plan mapping omits min_memory (no ballooning)", () => {
  const { vmPayload: payload } = mapCreateVmRequest(baseRequest({ cpu: { planId: "2c-4g" } }));
  expect(payload.memory).toBe(4096);
  expect(payload).not.toHaveProperty("min_memory");
});

test("custom CPU maps topology and optional cpu_mode, cpu_model, min_memory", () => {
  const { vmPayload: payload } = mapCreateVmRequest(
    baseRequest({
      cpu: {
        vcpus: 4,
        cores: 2,
        threads: 2,
        memoryMiB: 8192,
        minMemoryMiB: 2048,
        cpuMode: "HOST-PASSTHROUGH",
        cpuModel: "EPYC-Rome",
      },
    }),
  );
  expect(payload.vcpus).toBe(4);
  expect(payload.cores).toBe(2);
  expect(payload.threads).toBe(2);
  expect(payload.memory).toBe(8192);
  expect(payload.min_memory).toBe(2048);
  expect(payload.cpu_mode).toBe("HOST-PASSTHROUGH");
  expect(payload.cpu_model).toBe("EPYC-Rome");
});

test("custom CPU omits min_memory when minMemoryMiB unset", () => {
  const { vmPayload: payload } = mapCreateVmRequest(
    baseRequest({
      cpu: {
        vcpus: 2,
        cores: 1,
        threads: 2,
        memoryMiB: 4096,
      },
    }),
  );
  expect(payload).not.toHaveProperty("min_memory");
});

test("sanitizeVmName in zvol_name replaces spaces and special chars with hyphens", () => {
  const { devices } = mapCreateVmRequest(
    baseRequest({ name: "My VM #1!" }),
  );
  const disk = devices.find((d) => d.dtype === "DISK") as { zvol_name: string };
  expect(disk.zvol_name).toBe("tank/vms/My-VM-1");
});

test("description appears on payload when provided", () => {
  const { vmPayload: payload } = mapCreateVmRequest(
    baseRequest({ description: "Homelab edge node" }),
  );
  expect(payload.description).toBe("Homelab edge node");
});

test("description omitted from payload when empty", () => {
  const { vmPayload: payload } = mapCreateVmRequest(
    baseRequest({ description: "" }),
  );
  expect(payload).not.toHaveProperty("description");
});