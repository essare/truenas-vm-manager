import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createAppContext } from "../src/app-context";
import type { Env } from "../src/env";
import { handleRequest } from "../src/router";
import type { TrueNasClient } from "../src/truenas/ws-client";
import { VM_PLANS } from "../src/truenas/vm-plans";

function validBody() {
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
      display: { bind: "0.0.0.0", password: "secret" },
    },
    startAfterCreate: true,
  };
}

describe("VM create routes", () => {
  let dataDir: string;
  let ctx: ReturnType<typeof createAppContext>;
  let cookie: string;
  let calls: Array<{ method: string; params?: unknown[] }>;
  let closeCount: number;

  beforeEach(async () => {
    dataDir = await mkdtemp(path.join(tmpdir(), "tvm-"));
    const env: Env = {
      sessionSecret: "test-session-secret!!",
      port: 0,
      dataDir,
      isProd: false,
    };
    ctx = createAppContext(env);
    calls = [];
    closeCount = 0;
    ctx.connectTrueNas = async () =>
      ({
        async call<T>(method: string, params?: unknown[]) {
          calls.push({ method, params });
          if (method === "vm.create") {
            return {
              id: 42,
              name: "lab_linux",
              vcpus: 2,
              memory: 4096 * 1024 * 1024,
              autostart: true,
            } as T;
          }
          if (method === "vm.device.create") return { id: 1 } as T;
          if (method === "vm.start") return null as T;
          if (method === "vm.status") return { state: "RUNNING" } as T;
          if (method === "vm.device.nic_attach_choices") {
            return { br0: "Bridge br0" } as T;
          }
          if (method === "pool.dataset.query") {
            return [{ id: "tank/vms", name: "tank/vms", type: "FILESYSTEM" }] as T;
          }
          if (method === "vm.cpu_model_choices") return [] as T;
          if (method === "system.advanced.config") return {} as T;
          if (method === "filesystem.listdir") return [] as T;
          if (method === "interface.query") return [] as T;
          if (method === "vm.get_available_memory") return 8192 as T;
          return undefined as T;
        },
        close() {
          closeCount += 1;
        },
      }) as unknown as TrueNasClient;

    await request("POST", "/api/setup", { password: "password1" });
    const unlock = await request("POST", "/api/unlock", { password: "password1" });
    cookie = unlock.headers.get("set-cookie")!.split(";")[0];
    await request(
      "POST",
      "/api/truenas/connect",
      {
        host: "https://nas.example.test",
        apiKey: "secret",
        isoMediaPath: "/mnt/tank/isos",
      },
      cookie,
    );
    calls = [];
    closeCount = 0;
  });

  afterEach(async () => {
    await rm(dataDir, { recursive: true, force: true });
  });

  function request(method: string, pathname: string, body?: unknown, authCookie?: string) {
    return handleRequest(
      ctx,
      new Request(`http://local${pathname}`, {
        method,
        headers: {
          ...(body === undefined ? {} : { "content-type": "application/json" }),
          ...(authCookie ? { cookie: authCookie } : {}),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
    );
  }

  test("POST /api/vms creates and starts", async () => {
    const res = await request("POST", "/api/vms", validBody(), cookie);
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.vm.name).toBe("lab_linux");
    expect(body.started).toBe(true);
    expect(body.warning).toBeUndefined();
    const methods = calls.map((c) => c.method);
    expect(methods.slice(0, 5)).toEqual([
      "vm.create",
      "vm.device.create",
      "vm.device.create",
      "vm.device.create",
      "vm.device.create",
    ]);
    expect(methods).toContain("vm.start");
    expect(calls[0].params?.[0]).not.toHaveProperty("devices");
    expect(closeCount).toBe(1);
  });

  test("POST /api/vms returns START_FAILED warning when start fails", async () => {
    ctx.connectTrueNas = async () =>
      ({
        async call<T>(method: string, params?: unknown[]) {
          calls.push({ method, params });
          if (method === "vm.create") {
            return {
              id: 42,
              name: "lab_linux",
              vcpus: 2,
              memory: 4096,
              autostart: true,
            } as T;
          }
          if (method === "vm.device.create") return { id: 1 } as T;
          if (method === "vm.start") throw new Error("ENOMEM: not enough free memory");
          if (method === "vm.status") return { state: "STOPPED" } as T;
          return undefined as T;
        },
        close() {
          closeCount += 1;
        },
      }) as unknown as TrueNasClient;

    const res = await request("POST", "/api/vms", validBody(), cookie);
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.started).toBe(false);
    expect(body.warning).toEqual({
      code: "START_FAILED",
      message: "Not enough free memory to start this VM",
    });
  });

  test("GET /api/vms/options returns bundle with plans", async () => {
    const res = await request("GET", "/api/vms/options", undefined, cookie);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.options.plans.length).toBe(VM_PLANS.length);
    expect(Array.isArray(body.options.nics)).toBe(true);
    expect(body.options.plans[0]).toHaveProperty("id");
    expect(closeCount).toBe(1);
  });

  test("POST /api/vms rejects invalid display password length", async () => {
    const res = await request(
      "POST",
      "/api/vms",
      {
        ...validBody(),
        advanced: {
          ...validBody().advanced,
          display: { bind: "0.0.0.0", password: "waytoolongpassword" },
        },
      },
      cookie,
    );
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error.code).toBe("INVALID_DISPLAY_PASSWORD");
    expect(calls).toEqual([]);
    expect(closeCount).toBe(0);
  });

  test("POST /api/vms rejects invalid VM name", async () => {
    const res = await request(
      "POST",
      "/api/vms",
      { ...validBody(), name: "bad name!" },
      cookie,
    );
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe("INVALID_REQUEST");
  });

  test("POST /api/vms rejects hyphenated VM name", async () => {
    const res = await request(
      "POST",
      "/api/vms",
      { ...validBody(), name: "lab-linux" },
      cookie,
    );
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe("INVALID_REQUEST");
  });

  test("POST /api/vms rejects ISO outside configured directory", async () => {
    for (const isoPath of [
      "/mnt/other/ubuntu.iso",
      "/mnt/tank/isos/../secret/ubuntu.iso",
      "/mnt/tank/isos/ubuntu.img",
    ]) {
      const res = await request(
        "POST",
        "/api/vms",
        { ...validBody(), media: { isoPath } },
        cookie,
      );
      expect(res.status).toBe(400);
    }
    expect(calls).toEqual([]);
  });

  test("POST /api/vms returns 400 when ISO selected but no isoMediaPath configured", async () => {
    await request("PATCH", "/api/truenas/settings", { isoMediaPath: null }, cookie);
    calls = [];
    const res = await request("POST", "/api/vms", validBody(), cookie);
    expect(res.status).toBe(400);
    expect((await res.json()).error.code).toBe("ISO_MEDIA_PATH_REQUIRED");
    expect(calls).toEqual([]);
  });

  test("POST /api/vms maps TrueNAS [EINVAL] create failures to 422", async () => {
    ctx.connectTrueNas = async () =>
      ({
        async call<T>(method: string) {
          if (method === "vm.create") {
            throw new Error("[EINVAL] vm_create.name: Invalid name");
          }
          return undefined as T;
        },
        close() {},
      }) as unknown as TrueNasClient;
    const res = await request("POST", "/api/vms", validBody(), cookie);
    expect(res.status).toBe(422);
    expect((await res.json()).error.code).toBe("VM_CREATE_INVALID");
  });

  test("POST /api/vms returns STATUS_UNAVAILABLE warning when status fails", async () => {
    ctx.connectTrueNas = async () =>
      ({
        async call<T>(method: string) {
          if (method === "vm.create") {
            return { id: 42, name: "lab_linux", vcpus: 2, memory: 4096 } as T;
          }
          if (method === "vm.device.create") return { id: 1 } as T;
          if (method === "vm.start") return null as T;
          if (method === "vm.status") throw new Error("boom");
          return undefined as T;
        },
        close() {},
      }) as unknown as TrueNasClient;
    const res = await request("POST", "/api/vms", validBody(), cookie);
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.warning.code).toBe("STATUS_UNAVAILABLE");
  });
});
