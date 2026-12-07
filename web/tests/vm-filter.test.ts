import { describe, expect, test } from "vitest";

import {
  DEFAULT_VM_FILTERS,
  filterVms,
  hasActiveFilters,
  osFamilyOf,
} from "../src/lib/vm-filter";

const vms = [
  { name: "alpha-vm", guestOs: "ubuntu" as const, description: "Plex media box" },
  { name: "beta-vm", guestOs: "windows" as const, description: "" },
  { name: "gamma", guestOs: "freebsd" as const, description: "Firewall" },
  { name: "delta", guestOs: "macos" as const, description: undefined },
  { name: "epsilon", guestOs: "unknown" as const, description: "Lab" },
];

const names = (list: { name: string }[]) => list.map((v) => v.name);

describe("osFamilyOf", () => {
  test("buckets distros as linux", () => {
    expect(osFamilyOf("ubuntu")).toBe("linux");
    expect(osFamilyOf("kali")).toBe("linux");
    expect(osFamilyOf("raspberrypi")).toBe("linux");
    expect(osFamilyOf("linux")).toBe("linux");
  });
  test("windows and freebsd have their own buckets", () => {
    expect(osFamilyOf("windows")).toBe("windows");
    expect(osFamilyOf("freebsd")).toBe("freebsd");
  });
  test("macos, android, unknown are other", () => {
    expect(osFamilyOf("macos")).toBe("other");
    expect(osFamilyOf("android")).toBe("other");
    expect(osFamilyOf("unknown")).toBe("other");
  });
});

describe("filterVms", () => {
  test("default filters return everything", () => {
    expect(filterVms(vms, DEFAULT_VM_FILTERS)).toHaveLength(5);
  });
  test("matches name case-insensitively", () => {
    expect(names(filterVms(vms, { query: "ALPHA", os: "all" }))).toEqual([
      "alpha-vm",
    ]);
  });
  test("matches description", () => {
    expect(names(filterVms(vms, { query: "plex", os: "all" }))).toEqual([
      "alpha-vm",
    ]);
  });
  test("trims the query and ignores whitespace-only", () => {
    expect(filterVms(vms, { query: "   ", os: "all" })).toHaveLength(5);
    expect(names(filterVms(vms, { query: "  gamma ", os: "all" }))).toEqual([
      "gamma",
    ]);
  });
  test("os filter selects the bucket", () => {
    expect(names(filterVms(vms, { query: "", os: "windows" }))).toEqual([
      "beta-vm",
    ]);
    expect(names(filterVms(vms, { query: "", os: "linux" }))).toEqual([
      "alpha-vm",
    ]);
    expect(names(filterVms(vms, { query: "", os: "freebsd" }))).toEqual([
      "gamma",
    ]);
  });
  test("combines query and os", () => {
    expect(names(filterVms(vms, { query: "vm", os: "windows" }))).toEqual([
      "beta-vm",
    ]);
    expect(filterVms(vms, { query: "plex", os: "windows" })).toEqual([]);
  });
});

describe("hasActiveFilters", () => {
  test("false for defaults and whitespace query", () => {
    expect(hasActiveFilters(DEFAULT_VM_FILTERS)).toBe(false);
    expect(hasActiveFilters({ query: "  ", os: "all" })).toBe(false);
  });
  test("true for query or os", () => {
    expect(hasActiveFilters({ query: "x", os: "all" })).toBe(true);
    expect(hasActiveFilters({ query: "", os: "linux" })).toBe(true);
  });
});
