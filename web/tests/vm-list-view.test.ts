import { cleanup, renderHook, act } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test } from "vitest";

import {
  parseVmListView,
  readVmListView,
  writeVmListView,
  VM_LIST_VIEW_STORAGE_KEY,
} from "../src/lib/vm-list-view";
import { useVmListView } from "../src/hooks/use-vm-list-view";

afterEach(() => {
  cleanup();
  localStorage.clear();
});

beforeEach(() => {
  localStorage.clear();
});

describe("parseVmListView", () => {
  test("accepts cards and list", () => {
    expect(parseVmListView("cards")).toBe("cards");
    expect(parseVmListView("list")).toBe("list");
  });

  test("maps legacy compact to cards", () => {
    expect(parseVmListView("compact")).toBe("cards");
  });

  test("rejects unknown values", () => {
    expect(parseVmListView(null)).toBe("cards");
    expect(parseVmListView("")).toBe("cards");
    expect(parseVmListView("grid")).toBe("cards");
  });
});

describe("read/writeVmListView", () => {
  test("round-trips through localStorage", () => {
    writeVmListView("list");
    expect(localStorage.getItem(VM_LIST_VIEW_STORAGE_KEY)).toBe("list");
    expect(readVmListView()).toBe("list");
  });
});

describe("useVmListView", () => {
  test("defaults to cards and persists on setView", () => {
    const { result } = renderHook(() => useVmListView());
    expect(result.current.view).toBe("cards");

    act(() => {
      result.current.setView("list");
    });

    expect(result.current.view).toBe("list");
    expect(localStorage.getItem(VM_LIST_VIEW_STORAGE_KEY)).toBe("list");
  });
});