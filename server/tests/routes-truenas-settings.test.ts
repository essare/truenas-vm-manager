import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createAppContext } from "../src/app-context";
import type { Env } from "../src/env";
import { handleRequest } from "../src/router";
import type { TrueNasClient } from "../src/truenas/ws-client";

describe("TrueNAS settings routes", () => {
  let dataDir: string;
  let ctx: ReturnType<typeof createAppContext>;
  let cookie: string;

  beforeEach(async () => {
    dataDir = await mkdtemp(path.join(tmpdir(), "tvm-"));
    const env: Env = {
      sessionSecret: "test-session-secret!!",
      port: 0,
      dataDir,
      isProd: false,
    };
    ctx = createAppContext(env);
    ctx.connectTrueNas = async () =>
      ({
        async call<T>(method: string) {
          if (method === "filesystem.listdir") return [] as T;
          return undefined as T;
        },
        close() {},
      }) as TrueNasClient;

    await request("POST", "/api/setup", { password: "password1" });
    const unlock = await request("POST", "/api/unlock", {
      password: "password1",
    });
    cookie = unlock.headers.get("set-cookie")!.split(";")[0];
    await request(
      "POST",
      "/api/truenas/connect",
      { host: "https://nas.example.test", apiKey: "secret" },
      cookie,
    );
  });

  afterEach(async () => {
    await rm(dataDir, { recursive: true, force: true });
  });

  function request(
    method: string,
    pathname: string,
    body?: unknown,
    authCookie?: string,
  ) {
    return handleRequest(
      ctx,
      new Request(`http://local${pathname}`, {
        method,
        headers: {
          ...(body === undefined
            ? {}
            : { "content-type": "application/json" }),
          ...(authCookie ? { cookie: authCookie } : {}),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      }),
    );
  }

  test("PATCH /api/truenas/settings updates isoMediaPath", async () => {
    ctx.connectTrueNas = async () =>
      ({
        async call<T>(method: string) {
          if (method === "filesystem.listdir") return [] as T;
          return undefined as T;
        },
        close() {},
      }) as TrueNasClient;

    const res = await request(
      "PATCH",
      "/api/truenas/settings",
      { isoMediaPath: "/mnt/tank/isos" },
      cookie,
    );
    expect(res.status).toBe(200);
    const status = await request("GET", "/api/status", undefined, cookie);
    const body = await status.json();
    expect(body.isoMediaPath).toBe("/mnt/tank/isos");
    expect(body.isoMediaPathConfigured).toBe(true);
  });

  test("PATCH with null clears isoMediaPath", async () => {
    ctx.connectTrueNas = async () =>
      ({
        async call<T>(method: string) {
          if (method === "filesystem.listdir") return [] as T;
          return undefined as T;
        },
        close() {},
      }) as unknown as TrueNasClient;

    const set = await request(
      "PATCH",
      "/api/truenas/settings",
      { isoMediaPath: "/mnt/tank/isos" },
      cookie,
    );
    expect(set.status).toBe(200);

    const cleared = await request(
      "PATCH",
      "/api/truenas/settings",
      { isoMediaPath: null },
      cookie,
    );
    expect(cleared.status).toBe(200);
    const clearedBody = await cleared.json();
    expect(clearedBody.isoMediaPath).toBeNull();
    expect(clearedBody.isoMediaPathConfigured).toBe(false);

    const status = await request("GET", "/api/status", undefined, cookie);
    const body = await status.json();
    expect(body.isoMediaPath).toBeNull();
    expect(body.isoMediaPathConfigured).toBe(false);
  });

  test("PATCH maps TrueNAS connection failures without INVALID_ISO_PATH", async () => {
    ctx.connectTrueNas = async () => {
      throw new Error("auth failed");
    };

    const res = await request(
      "PATCH",
      "/api/truenas/settings",
      { isoMediaPath: "/mnt/tank/isos" },
      cookie,
    );
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error.code).toBe("TRUENAS_AUTH_FAILED");
    expect(body.error.code).not.toBe("INVALID_ISO_PATH");
  });

  test("PATCH rejects paths TrueNAS cannot list", async () => {
    ctx.connectTrueNas = async () =>
      ({
        async call() {
          throw new Error("ENOENT: /bad");
        },
        close() {},
      }) as unknown as TrueNasClient;

    const res = await request(
      "PATCH",
      "/api/truenas/settings",
      { isoMediaPath: "/bad" },
      cookie,
    );
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error.code).toBe("INVALID_ISO_PATH");
  });

  test("connect saves optional isoMediaPath after validating list", async () => {
    const listCalls: string[] = [];
    ctx.connectTrueNas = async () =>
      ({
        async call<T>(method: string, params?: unknown[]) {
          if (method === "filesystem.listdir") {
            listCalls.push(params?.[0] as string);
            return [] as T;
          }
          return undefined as T;
        },
        close() {},
      }) as TrueNasClient;

    await request("POST", "/api/logout", undefined, cookie);
    const unlock = await request("POST", "/api/unlock", {
      password: "password1",
    });
    cookie = unlock.headers.get("set-cookie")!.split(";")[0];

    const res = await request(
      "POST",
      "/api/truenas/connect",
      {
        host: "https://nas.example.test",
        apiKey: "secret",
        isoMediaPath: "/mnt/tank/isos",
      },
      cookie,
    );
    expect(res.status).toBe(200);
    expect(listCalls).toEqual(["/mnt/tank/isos"]);

    const status = await request("GET", "/api/status", undefined, cookie);
    const body = await status.json();
    expect(body.isoMediaPath).toBe("/mnt/tank/isos");
    expect(body.isoMediaPathConfigured).toBe(true);
  });
});