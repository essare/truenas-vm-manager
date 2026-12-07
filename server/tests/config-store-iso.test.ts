import { afterEach, describe, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  loadTrueNasConfig,
  saveTrueNasConfig,
} from "../src/truenas/config-store";

describe("TrueNasConfig isoMediaPath", () => {
  let dataDir: string;
  const secret = "test-session-secret!!";

  afterEach(async () => {
    await rm(dataDir, { recursive: true, force: true });
  });

  test("round-trips isoMediaPath", async () => {
    dataDir = await mkdtemp(path.join(tmpdir(), "tvm-cfg-"));
    await saveTrueNasConfig(dataDir, secret, {
      host: "https://nas.example.test",
      apiKey: "key",
      isoMediaPath: "/mnt/tank/isos",
    });
    const cfg = await loadTrueNasConfig(dataDir, secret);
    expect(cfg?.isoMediaPath).toBe("/mnt/tank/isos");
  });

  test("older configs without isoMediaPath still load", async () => {
    dataDir = await mkdtemp(path.join(tmpdir(), "tvm-cfg-"));
    await saveTrueNasConfig(dataDir, secret, {
      host: "https://nas.example.test",
      apiKey: "key",
    });
    const cfg = await loadTrueNasConfig(dataDir, secret);
    expect(cfg).toEqual({
      host: "https://nas.example.test",
      apiKey: "key",
    });
    expect(cfg?.isoMediaPath).toBeUndefined();
  });
});