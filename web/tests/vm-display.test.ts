import { describe, expect, test } from "vitest";

import {
  humanizeMemory,
  stateDotClass,
  stateLabels,
} from "../src/lib/vm-display";

describe("vm-display", () => {
  test("humanizeMemory uses GiB for large values", () => {
    expect(humanizeMemory(4 * 1024 ** 3)).toBe("4 GiB");
  });

  test("humanizeMemory uses MiB below 1 GiB", () => {
    expect(humanizeMemory(512 * 1024 ** 2)).toBe("512 MiB");
  });

  test("stateLabels covers RUNNING/STOPPED/SUSPENDED", () => {
    expect(stateLabels.RUNNING).toBe("Running");
    expect(stateLabels.STOPPED).toBe("Powered off");
    expect(stateLabels.SUSPENDED).toBe("Suspended");
  });

  test("stateDotClass maps vm states to dot colors", () => {
    expect(stateDotClass("RUNNING")).toContain("emerald");
    expect(stateDotClass("STOPPED")).toContain("rose");
    expect(stateDotClass("SUSPENDED")).toContain("amber");
    expect(stateDotClass("UNKNOWN")).toContain("muted-foreground");
  });
});