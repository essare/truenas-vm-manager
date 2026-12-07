import "@testing-library/jest-dom/vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

vi.mock("@/hooks/use-vms", () => ({
  useVms: vi.fn(),
}));

vi.mock("@/lib/api", () => ({
  api: {
    startVm: vi.fn(),
    restartVm: vi.fn(),
    poweroffVm: vi.fn(),
  },
}));

import { useVms } from "@/hooks/use-vms";
import { DashboardPage } from "@/pages/dashboard";
import { VM_LIST_VIEW_STORAGE_KEY } from "@/lib/vm-list-view";

const mockVms = [
  {
    id: 1,
    name: "alpha-vm",
    state: "RUNNING" as const,
    vcpus: 2,
    memoryBytes: 4_294_967_296,
    autostart: true,
    guestOs: "ubuntu" as const,
  },
  {
    id: 2,
    name: "beta-vm",
    state: "STOPPED" as const,
    vcpus: 1,
    memoryBytes: 2_147_483_648,
    autostart: false,
    guestOs: "windows" as const,
  },
];

function mockVmsQuery() {
  vi.mocked(useVms).mockReturnValue({
    isPending: false,
    isError: false,
    isSuccess: true,
    data: { vms: mockVms },
    refetch: vi.fn(),
  } as unknown as ReturnType<typeof useVms>);
}

function renderDashboard() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

afterEach(cleanup);

beforeEach(() => {
  localStorage.clear();
  mockVmsQuery();
});

describe("Dashboard VM view modes", () => {
  test("toggles cards and list layouts with persistence", async () => {
    const user = userEvent.setup();
    renderDashboard();

    expect(
      screen.getByRole("heading", { name: /virtual machines/i }),
    ).toBeInTheDocument();
    expect(screen.getByText(/2 total/i)).toBeInTheDocument();
    expect(screen.getByText(/1 running/i)).toBeInTheDocument();
    expect(screen.getByText(/1 stopped/i)).toBeInTheDocument();

    expect(
      screen.getByRole("button", { name: /cards view/i }),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /list view/i })).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /compact view/i }),
    ).not.toBeInTheDocument();

    expect(screen.getByTestId("vm-cards")).toBeInTheDocument();
    expect(screen.queryByTestId("vm-list")).not.toBeInTheDocument();
    expect(screen.getByText("alpha-vm")).toBeInTheDocument();
    expect(screen.getByText("beta-vm")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /list view/i }));
    expect(screen.getByTestId("vm-list")).toBeInTheDocument();
    expect(screen.queryByTestId("vm-cards")).not.toBeInTheDocument();
    expect(screen.getByText("alpha-vm")).toBeInTheDocument();
    expect(screen.getByText("beta-vm")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /cards view/i }));
    expect(screen.getByTestId("vm-cards")).toBeInTheDocument();
    expect(screen.queryByTestId("vm-list")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /list view/i }));
    expect(localStorage.getItem(VM_LIST_VIEW_STORAGE_KEY)).toBe("list");

    cleanup();
    renderDashboard();
    expect(screen.getByTestId("vm-list")).toBeInTheDocument();
    expect(screen.queryByTestId("vm-cards")).not.toBeInTheDocument();
  });

  test.each([{ mode: "list", label: /list view/i }] as const)(
    "power off in %s view opens confirm for the running VM",
    async ({ label }) => {
      const user = userEvent.setup();
      renderDashboard();

      await user.click(screen.getByRole("button", { name: label }));
      await user.click(screen.getByRole("button", { name: /power off/i }));

      expect(screen.getByRole("dialog")).toBeInTheDocument();
      expect(
        screen.getByText(/are you sure you want to power off alpha-vm/i),
      ).toBeInTheDocument();
      expect(
        screen.getByRole("heading", { name: /power off virtual machine/i }),
      ).toBeInTheDocument();
    },
  );
});