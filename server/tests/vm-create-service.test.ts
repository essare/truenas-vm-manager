import { describe, expect, test } from "bun:test";
import type { CreateVmRequest } from "../src/truenas/vm-create-types";
import {
  createVm,
  listCreateOptions,
  listIsos,
} from "../src/truenas/vm-create-service";
import type { VmCallClient } from "../src/truenas/vm-service";

function mockClient(
  handlers: Record<string, (params: unknown[]) => unknown>,
): VmCallClient {
  return {
    call: async <T>(method: string, params: unknown[] = []) => {
      const h = handlers[method];
      if (!h) throw new Error(`unexpected ${method}`);
      return h(params) as T;
    },
  };
}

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

describe("createVm", () => {
  test("calls vm.create, vm.device.create per device, then vm.start", async () => {
    const calls: Array<{ method: string; params: unknown[] }> = [];
    const client: VmCallClient = {
      call: async <T>(method: string, params: unknown[] = []) => {
        calls.push({ method, params });
        if (method === "vm.create") {
          return {
            id: 9,
            name: "lab_linux",
            vcpus: 2,
            memory: 4096 * 1024 * 1024,
            autostart: true,
          } as T;
        }
        if (method === "vm.device.create") return { id: 1 } as T;
        if (method === "vm.start") return null as T;
        if (method === "vm.status") return { state: "RUNNING" } as T;
        throw new Error(`unexpected ${method}`);
      },
    };
    const result = await createVm(client, baseRequest());
    expect(calls.map((c) => c.method)).toEqual([
      "vm.create",
      "vm.device.create",
      "vm.device.create",
      "vm.device.create",
      "vm.device.create",
      "vm.start",
      "vm.status",
    ]);
    const createPayload = calls[0].params[0] as Record<string, unknown>;
    expect(createPayload).not.toHaveProperty("devices");
    expect(createPayload.ensure_display_device).toBe(false);
    const deviceCalls = calls.filter((c) => c.method === "vm.device.create");
    for (const c of deviceCalls) {
      expect((c.params[0] as { vm: number }).vm).toBe(9);
    }
    const disk = (deviceCalls[0].params[0] as { attributes: Record<string, unknown> })
      .attributes;
    expect(disk).toMatchObject({
      dtype: "DISK",
      create_zvol: true,
      zvol_name: "tank/vms/lab_linux",
      zvol_volsize: 40 * 1024 ** 3,
      type: "VIRTIO",
      path: null,
    });
    const display = (deviceCalls[3].params[0] as { attributes: Record<string, unknown> })
      .attributes;
    expect(display.dtype).toBe("DISPLAY");
    expect(display.type).toBe("SPICE");
    expect(calls.find((c) => c.method === "vm.start")!.params).toEqual([
      9,
      { overcommit: false },
    ]);
    expect(result.vm.id).toBe(9);
    expect(result.started).toBe(true);
    expect(result.vm.state).toBe("RUNNING");
    expect(result.vm.guestOs).toBe("linux");
  });

  test("returns startError when start fails after create", async () => {
    const client = mockClient({
      "vm.create": () => ({
        id: 9,
        name: "lab_linux",
        vcpus: 2,
        memory: 4096 * 1024 * 1024,
        autostart: true,
      }),
      "vm.device.create": () => ({ id: 1 }),
      "vm.start": () => {
        throw new Error("ENOMEM: not enough free memory");
      },
      "vm.status": () => ({ state: "STOPPED" }),
    });
    const result = await createVm(
      client,
      baseRequest({ startAfterCreate: true }),
    );
    expect(result.started).toBe(false);
    expect(result.startError).toMatch(/memory/i);
    expect(result.vm.id).toBe(9);
  });

  test("skips vm.start when startAfterCreate is false", async () => {
    const client = mockClient({
      "vm.create": () => ({
        id: 10,
        name: "lab_linux",
        vcpus: 2,
        memory: 4096,
        autostart: false,
      }),
      "vm.device.create": () => ({ id: 1 }),
      "vm.status": () => ({ state: "STOPPED" }),
    });
    const result = await createVm(
      client,
      baseRequest({ startAfterCreate: false }),
    );
    expect(result.started).toBe(false);
    expect(result.vm.memoryBytes).toBe(4096 * 1024 ** 2);
    expect(result.vm.guestOs).toBe("linux");
  });

  test("returns STOPPED VM with warning when vm.status fails after create", async () => {
    const client = mockClient({
      "vm.create": () => ({ id: 11, name: "lab_linux", vcpus: 2, memory: 4096 }),
      "vm.device.create": () => ({ id: 1 }),
      "vm.status": () => {
        throw new Error("status boom");
      },
    });
    const result = await createVm(
      client,
      baseRequest({ startAfterCreate: false }),
    );
    expect(result.vm.id).toBe(11);
    expect(result.vm.state).toBe("STOPPED");
    expect(result.statusWarning).toMatch(/status/i);
  });

  test("rolls back VM and rethrows when a device fails", async () => {
    const calls: string[] = [];
    const client: VmCallClient = {
      call: async <T>(method: string) => {
        calls.push(method);
        if (method === "vm.create") return { id: 12, name: "lab_linux" } as T;
        if (method === "vm.device.create") {
          throw new Error("[EINVAL] vm_device_create.attributes: bad");
        }
        if (method === "vm.delete") return true as T;
        throw new Error(`unexpected ${method}`);
      },
    };
    await expect(createVm(client, baseRequest())).rejects.toThrow(/EINVAL/);
    expect(calls).toEqual(["vm.create", "vm.device.create", "vm.delete"]);
  });
});

describe("listIsos", () => {
  test("filters iso files and infers guest OS + size", async () => {
    const client = mockClient({
      "filesystem.listdir": () => [
        {
          name: "ubuntu-24-04-3-live-server-amd64.iso",
          path: "/mnt/tank/isos/ubuntu-24-04-3-live-server-amd64.iso",
          type: "FILE",
          size: 2_800_000_000,
        },
        { name: "notes.txt", path: "/mnt/tank/isos/notes.txt", type: "FILE" },
        { name: "subdir", path: "/mnt/tank/isos/subdir", type: "DIRECTORY" },
        {
          name: "Win.11.Pro.26200.7462.iso",
          path: "/mnt/tank/isos/Win.11.Pro.26200.7462.iso",
          type: "FILE",
          size: 5_500_000_000,
        },
      ],
    });
    expect(await listIsos(client, "/mnt/tank/isos")).toEqual([
      {
        name: "ubuntu-24-04-3-live-server-amd64.iso",
        path: "/mnt/tank/isos/ubuntu-24-04-3-live-server-amd64.iso",
        guestOs: "ubuntu",
        sizeBytes: 2_800_000_000,
      },
      {
        name: "Win.11.Pro.26200.7462.iso",
        path: "/mnt/tank/isos/Win.11.Pro.26200.7462.iso",
        guestOs: "windows",
        sizeBytes: 5_500_000_000,
      },
    ]);
  });

  test("returns [] when path null", async () => {
    const client = mockClient({});
    expect(await listIsos(client, null)).toEqual([]);
  });
});

function optionsClient(
  handlers: Record<string, (params: unknown[]) => unknown>,
): VmCallClient {
  return {
    call: async <T>(method: string, params: unknown[] = []) => {
      const h = handlers[method];
      if (!h) throw new Error(`unexpected ${method}`);
      return h(params) as T;
    },
  };
}

describe("listCreateOptions", () => {
  test("populates all fields when lookups succeed", async () => {
    const client = optionsClient({
      "vm.device.nic_attach_choices": () => ({ br0: "Bridge br0" }),
      "pool.dataset.query": () => [
        { id: "tank/vms", name: "tank/vms", type: "FILESYSTEM" },
        { id: "tank/vms@snap", name: "tank/vms@snap", type: "FILESYSTEM" },
      ],
      "vm.cpu_model_choices": () => ["qemu64", "host-model"],
      "system.advanced.config": () => ({ isolated_gpu_pci_ids: ["0000:03:00.0"] }),
      "system.advanced.get_gpu_pci_choices": () => ({
        "NVIDIA GPU": "0000:03:00.0",
      }),
      "vm.device.passthrough_device_choices": () => ({
        pci_0000_03_00_0: { capability: {} },
      }),
      "filesystem.listdir": () => [
        { name: "ubuntu.iso", path: "/mnt/tank/isos/ubuntu.iso", type: "FILE" },
      ],
      "interface.query": () => [
        {
          name: "eth0",
          aliases: [{ type: "INET", address: "192.168.1.10" }],
        },
      ],
      "vm.get_available_memory": () => 8192,
    });

    const opts = await listCreateOptions(client, "/mnt/tank/isos");
    expect(opts.nics).toEqual([{ name: "br0", label: "Bridge br0" }]);
    expect(opts.datasets).toEqual([{ id: "tank/vms", name: "tank/vms" }]);
    expect(opts.cpuModels).toEqual(["qemu64", "host-model"]);
    expect(opts.gpus).toEqual([
      { pci: "pci_0000_03_00_0", slot: "0000:03:00.0", label: "NVIDIA GPU" },
    ]);
    expect(opts.isos).toEqual([
      {
        name: "ubuntu.iso",
        path: "/mnt/tank/isos/ubuntu.iso",
        guestOs: "ubuntu",
        sizeBytes: null,
      },
    ]);
    expect(opts.displayBindChoices).toEqual([
      "0.0.0.0",
      "127.0.0.1",
      "192.168.1.10",
    ]);
    expect(opts.availableMemoryBytes).toBe(8192 * 1024 ** 2);
    expect(opts.isoMediaPath).toBe("/mnt/tank/isos");
  });

  test("soft-fails optional lookups to empty defaults", async () => {
    const client = optionsClient({
      "vm.device.nic_attach_choices": () => ({ br0: "Bridge br0" }),
      "pool.dataset.query": () => [],
      "vm.cpu_model_choices": () => {
        throw new Error("RPC unavailable");
      },
      "system.advanced.config": () => ({}),
      "interface.query": () => [],
      "vm.get_available_memory": () => 0,
    });

    const opts = await listCreateOptions(client, null);
    expect(opts.cpuModels).toEqual([]);
    expect(opts.gpus).toEqual([]);
    expect(opts.isos).toEqual([]);
    expect(opts.nics).toEqual([{ name: "br0", label: "Bridge br0" }]);
  });

  test("uses interface.query when nic_attach_choices is empty", async () => {
    const client = optionsClient({
      "vm.device.nic_attach_choices": () => ({}),
      "pool.dataset.query": () => [],
      "vm.cpu_model_choices": () => [],
      "system.advanced.config": () => ({}),
      "interface.query": () => [{ name: "br1" }, { name: "eth0" }],
      "vm.get_available_memory": () => 4096,
    });

    const opts = await listCreateOptions(client, null);
    expect(opts.nics).toEqual([
      { name: "br1", label: "br1" },
      { name: "eth0", label: "eth0" },
    ]);
  });
});