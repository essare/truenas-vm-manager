import { describe, expect, test } from "vitest";

import { summarizeVms } from "../src/lib/vm-summary";

describe("summarizeVms", () => {
  test("counts total, running, and stopped; other states only affect total", () => {
    expect(
      summarizeVms([
        { state: "RUNNING" },
        { state: "STOPPED" },
        { state: "STOPPED" },
        { state: "SUSPENDED" },
      ]),
    ).toEqual({ total: 4, running: 1, stopped: 2 });
  });
});