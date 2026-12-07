import { describe, expect, test } from "vitest";

import {
  canAdvance,
  createDefaultDraft,
  draftToCreateRequest,
} from "../src/lib/vm-draft";

describe("createDefaultDraft / canAdvance", () => {
  test("basics cannot advance without name and os", () => {
    const d = createDefaultDraft();
    expect(canAdvance(0, d)).toBe(false);
    d.name = "box";
    d.guestOs = "linux";
    d.displayEnabled = true;
    d.displayPassword = "pass1234";
    expect(canAdvance(0, d)).toBe(true);
  });

  test("display password required when display enabled", () => {
    const d = createDefaultDraft();
    d.name = "box";
    d.guestOs = "linux";
    d.displayEnabled = true;
    d.displayPassword = "";
    expect(canAdvance(0, d)).toBe(false);
  });

  test("name rejects hyphens and spaces; accepts underscores", () => {
    const d = createDefaultDraft();
    d.guestOs = "linux";
    d.displayEnabled = false;
    d.name = "lab-linux";
    expect(canAdvance(0, d)).toBe(false);
    d.name = "lab linux";
    expect(canAdvance(0, d)).toBe(false);
    d.name = "lab_linux";
    expect(canAdvance(0, d)).toBe(true);
  });

  test("display password max 8 characters", () => {
    const d = createDefaultDraft();
    d.name = "box";
    d.guestOs = "linux";
    d.displayEnabled = true;
    d.displayPassword = "123456789";
    expect(canAdvance(0, d)).toBe(false);
    d.displayPassword = "12345678";
    expect(canAdvance(0, d)).toBe(true);
  });

  test("plan request sends no custom min memory", () => {
    const d = createDefaultDraft("linux");
    d.name = "lab_linux";
    expect(draftToCreateRequest(d).cpu).toEqual({ planId: "2c-4g" });
  });

  test("confirm step requires basics through network", () => {
    expect(canAdvance(6, createDefaultDraft())).toBe(false);

    const d = createDefaultDraft("linux");
    d.name = "lab";
    d.displayPassword = "secret12";
    d.diskDataset = "tank/vms";
    d.networkNic = "br0";
    expect(canAdvance(6, d)).toBe(true);
  });
});

describe("draftToCreateRequest defaults", () => {
  test("linux uses VIRTIO disk and adapter", () => {
    const d = createDefaultDraft("linux");
    d.name = "lab";
    d.displayPassword = "secret12";
    d.diskDataset = "tank/vms";
    d.diskSizeGiB = 40;
    d.networkNic = "br0";
    const req = draftToCreateRequest(d);
    expect(req.guestOs).toBe("linux");
    expect(req.disk.mode).toBe("VIRTIO");
    expect(req.network.adapterType).toBe("VIRTIO");
    expect(req.advanced.hypervEnlightenments).toBe(false);
    expect(req.startAfterCreate).toBe(true);
    expect(req.cpu).toEqual({ planId: "2c-4g" });
  });

  test("windows uses AHCI and E1000 with hyper-v", () => {
    const d = createDefaultDraft("windows");
    d.name = "win";
    d.displayPassword = "pass1234";
    d.diskDataset = "tank/vms";
    d.diskSizeGiB = 80;
    d.networkNic = "br0";
    const req = draftToCreateRequest(d);
    expect(req.disk.mode).toBe("AHCI");
    expect(req.network.adapterType).toBe("E1000");
    expect(req.advanced.hypervEnlightenments).toBe(true);
  });
});