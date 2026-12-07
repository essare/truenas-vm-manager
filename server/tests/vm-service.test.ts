import { describe, expect, test } from "bun:test";
import {
  listVms,
  mapTrueNasError,
  type VmCallClient,
} from "../src/truenas/vm-service";
import { inferGuestOs } from "../src/truenas/guest-os";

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

describe("inferGuestOs", () => {
  test("uses hyperv enlightenments as windows signal from the API", () => {
    expect(
      inferGuestOs({ name: "box", hyperv_enlightenments: true }),
    ).toBe("windows");
  });

  test("scans name and description for specific distros", () => {
    expect(inferGuestOs({ name: "prod-ubuntu-01" })).toBe("ubuntu");
    expect(inferGuestOs({ name: "db", description: "Debian 12" })).toBe(
      "debian",
    );
    expect(inferGuestOs({ name: "win11-lab" })).toBe("windows");
    expect(inferGuestOs({ name: "nas" })).toBe("unknown");
  });

  test("treats underscores as separators so linux_ubuntu names match", () => {
    expect(inferGuestOs({ name: "linux_ubuntu_24_04_3_desktop" })).toBe(
      "ubuntu",
    );
    expect(inferGuestOs({ name: "linux_kali_2025_4_amd64" })).toBe("kali");
    expect(inferGuestOs({ name: "windows_11_pro_en" })).toBe("windows");
    expect(inferGuestOs({ name: "linux_ubuntu_server_openclaw" })).toBe(
      "ubuntu",
    );
  });

  test("infers OS from dotted ISO-style filenames", () => {
    expect(inferGuestOs({ name: "Win.11.Pro.26200.7462.iso" })).toBe(
      "windows",
    );
    expect(
      inferGuestOs({ name: "ubuntu-24-04-3-live-server-amd64.iso" }),
    ).toBe("ubuntu");
    expect(inferGuestOs({ name: "debian-12.9.0-amd64-netinst.iso" })).toBe(
      "debian",
    );
    expect(inferGuestOs({ name: "Fedora-Server-41-1.4.x86_64.iso" })).toBe(
      "fedora",
    );
    expect(inferGuestOs({ name: "archlinux-2025.01.01-x86_64.iso" })).toBe(
      "arch",
    );
    expect(inferGuestOs({ name: "kali-linux-2025.1-installer-amd64.iso" })).toBe(
      "kali",
    );
    expect(inferGuestOs({ name: "FreeBSD-14.2-RELEASE-amd64-disc1.iso" })).toBe(
      "freebsd",
    );
    expect(inferGuestOs({ name: "AlmaLinux-9.5-x86_64-dvd.iso" })).toBe(
      "centos",
    );
    expect(inferGuestOs({ name: "openSUSE-Leap-15.6-DVD-x86_64.iso" })).toBe(
      "suse",
    );
    expect(inferGuestOs({ name: "alpine-standard-3.21.0-x86_64.iso" })).toBe(
      "alpine",
    );
    expect(inferGuestOs({ name: "Rocky-9.5-x86_64-dvd.iso" })).toBe("centos");
    expect(inferGuestOs({ name: "rhel-9.5-x86_64-dvd.iso" })).toBe("rhel");
    expect(inferGuestOs({ name: "random-installer.iso" })).toBe("unknown");
  });
});

describe("listVms", () => {
  test("maps query + status", async () => {
    const client = mockClient({
      "vm.query": () => [
        {
          id: 1,
          name: "media",
          description: "ubuntu media server",
          vcpus: 4,
          memory: 8 * 1024 * 1024 * 1024,
          autostart: true,
        },
      ],
      "vm.status": () => ({ state: "RUNNING", pid: 1, domain_state: "running" }),
    });
    expect(await listVms(client)).toEqual([
      {
        id: 1,
        name: "media",
        state: "RUNNING",
        vcpus: 4,
        memoryBytes: 8 * 1024 * 1024 * 1024,
        autostart: true,
        description: "ubuntu media server",
        guestOs: "ubuntu",
      },
    ]);
  });

  test("returns trimmed description and empty string when missing", async () => {
    const client = mockClient({
      "vm.query": () => [
        { id: 1, name: "a", description: "  Plex media box ", vcpus: 1, memory: 1024 },
        { id: 2, name: "b", vcpus: 1, memory: 1024 },
      ],
      "vm.status": () => ({ state: "STOPPED", pid: null, domain_state: "shut off" }),
    });
    const vms = await listVms(client);
    expect(vms[0].description).toBe("Plex media box");
    expect(vms[1].description).toBe("");
  });

  test("listVms treats TrueNAS memory as MiB", async () => {
    const client = mockClient({
      "vm.query": () => [
        {
          id: 1,
          name: "media",
          vcpus: 4,
          memory: 8192,
          autostart: true,
          description: "ubuntu",
        },
      ],
      "vm.status": () => ({ state: "RUNNING", pid: 1, domain_state: "running" }),
    });
    const [vm] = await listVms(client);
    expect(vm.memoryBytes).toBe(8192 * 1024 ** 2);
  });

  test("infers windows from hyperv enlightenments", async () => {
    const client = mockClient({
      "vm.query": () => [
        {
          id: 2,
          name: "desktop",
          vcpus: 2,
          memory: 4 * 1024 * 1024 * 1024,
          autostart: false,
          hyperv_enlightenments: true,
        },
      ],
      "vm.status": () => ({
        state: "STOPPED",
        pid: null,
        domain_state: "shut off",
      }),
    });
    expect(await listVms(client)).toEqual([
      {
        id: 2,
        name: "desktop",
        state: "STOPPED",
        vcpus: 2,
        memoryBytes: 4 * 1024 * 1024 * 1024,
        autostart: false,
        description: "",
        guestOs: "windows",
      },
    ]);
  });
});

describe("mapTrueNasError", () => {
  test("ENOMEM", () => {
    const mapped = mapTrueNasError(new Error("ENOMEM: not enough free memory"));
    expect(mapped.status).toBe(400);
    expect(mapped.message).toContain("memory");
  });
});
