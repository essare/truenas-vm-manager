import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentProps } from "react";
import { afterEach, describe, expect, test, vi } from "vitest";

import { VmToolbar } from "../src/components/vm-toolbar";
import { DEFAULT_VM_FILTERS } from "../src/lib/vm-filter";

afterEach(cleanup);

function setup(overrides: Partial<ComponentProps<typeof VmToolbar>> = {}) {
  const props = {
    filters: DEFAULT_VM_FILTERS,
    onFiltersChange: vi.fn(),
    view: "cards" as const,
    onViewChange: vi.fn(),
    shown: 4,
    total: 4,
    ...overrides,
  };
  render(<VmToolbar {...props} />);
  return props;
}

describe("VmToolbar", () => {
  test("renders search, OS filter, and the view toggle", () => {
    setup();
    expect(
      screen.getByRole("searchbox", { name: /search virtual machines/i }),
    ).toBeInTheDocument();
    for (const name of [/all os/i, /windows/i, /linux/i, /freebsd/i]) {
      expect(screen.getByRole("button", { name })).toBeInTheDocument();
    }
    expect(
      screen.getByRole("button", { name: /cards view/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /list view/i }),
    ).toBeInTheDocument();
  });

  test("typing calls onFiltersChange with the query", async () => {
    const user = userEvent.setup();
    const props = setup();
    await user.type(screen.getByRole("searchbox"), "p");
    expect(props.onFiltersChange).toHaveBeenLastCalledWith({
      query: "p",
      os: "all",
    });
  });

  test("selecting an OS calls onFiltersChange and marks it pressed", async () => {
    const user = userEvent.setup();
    const props = setup({ filters: { query: "", os: "linux" } });
    expect(screen.getByRole("button", { name: /^linux$/i })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await user.click(screen.getByRole("button", { name: /windows/i }));
    expect(props.onFiltersChange).toHaveBeenCalledWith({
      query: "",
      os: "windows",
    });
  });

  test("clear button resets only the search text", async () => {
    const user = userEvent.setup();
    const props = setup({ filters: { query: "abc", os: "linux" } });
    await user.click(screen.getByRole("button", { name: /clear search/i }));
    expect(props.onFiltersChange).toHaveBeenCalledWith({
      query: "",
      os: "linux",
    });
  });

  test("shows N of M and Clear filters only when filters are active", async () => {
    const user = userEvent.setup();
    const props = setup({
      filters: { query: "x", os: "all" },
      shown: 1,
      total: 4,
    });
    expect(screen.getByText("1 of 4")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /clear filters/i }));
    expect(props.onFiltersChange).toHaveBeenCalledWith({
      query: "",
      os: "all",
    });
  });

  test("hides count and clear when no filters are active", () => {
    setup();
    expect(screen.queryByText(/ of /)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /clear filters/i }),
    ).not.toBeInTheDocument();
  });
});
