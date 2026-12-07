import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vitest";

import { VmListRow } from "../src/components/vm-list-row";

const base = {
  id: 1,
  name: "media",
  vcpus: 4,
  memoryBytes: 4 * 1024 ** 3,
  autostart: true,
  guestOs: "ubuntu" as const,
};

afterEach(cleanup);

describe("VmListRow", () => {
  test("running shows Restart and Power off with name", () => {
    render(
      <VmListRow
        vm={{ ...base, state: "RUNNING" }}
        busy={false}
        onStart={vi.fn()}
        onRestart={vi.fn()}
        onPoweroff={vi.fn()}
      />,
    );
    expect(screen.getByText("media")).toBeInTheDocument();
    expect(screen.getByText("4 vCPU")).toBeInTheDocument();
    expect(screen.getByText("4 GiB")).toBeInTheDocument();
    expect(screen.getByText(/autostart on/i)).toBeInTheDocument();
    expect(screen.getByText("Running")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /restart/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /power off/i })).toBeInTheDocument();
  });

  test("shows description only when present", () => {
    const props = {
      busy: false,
      onStart: vi.fn(),
      onRestart: vi.fn(),
      onPoweroff: vi.fn(),
    };
    const { rerender } = render(
      <VmListRow
        {...props}
        vm={{ ...base, state: "STOPPED", description: "Plex media box" }}
      />,
    );
    expect(screen.getByText("Plex media box")).toBeInTheDocument();
    rerender(
      <VmListRow {...props} vm={{ ...base, state: "STOPPED", description: "" }} />,
    );
    expect(screen.queryByText("Plex media box")).toBeNull();
  });
});