import "@testing-library/jest-dom/vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen, within } from "@testing-library/react";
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

const mockVms = [
  {
    id: 1,
    name: "alpha-vm",
    state: "RUNNING" as const,
    vcpus: 2,
    memoryBytes: 4_294_967_296,
    autostart: true,
    description: "Plex media box",
    guestOs: "ubuntu" as const,
  },
  {
    id: 2,
    name: "beta-vm",
    state: "STOPPED" as const,
    vcpus: 1,
    memoryBytes: 2_147_483_648,
    autostart: false,
    description: "",
    guestOs: "windows" as const,
  },
  {
    id: 3,
    name: "gamma",
    state: "STOPPED" as const,
    vcpus: 1,
    memoryBytes: 1_073_741_824,
    autostart: false,
    description: "Firewall",
    guestOs: "freebsd" as const,
  },
];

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
  vi.mocked(useVms).mockReturnValue({
    isPending: false,
    isError: false,
    isSuccess: true,
    data: { vms: mockVms },
    refetch: vi.fn(),
  } as unknown as ReturnType<typeof useVms>);
});

describe("Dashboard search and OS filter", () => {
  test("search matches name and keeps header totals unfiltered", async () => {
    const user = userEvent.setup();
    renderDashboard();

    await user.type(screen.getByRole("searchbox"), "alpha");

    expect(screen.getByText("alpha-vm")).toBeInTheDocument();
    expect(screen.queryByText("beta-vm")).not.toBeInTheDocument();
    expect(screen.queryByText("gamma")).not.toBeInTheDocument();
    expect(screen.getByText(/3 total/i)).toBeInTheDocument();
    expect(screen.getByText("1 of 3")).toBeInTheDocument();
  });

  test("search matches description", async () => {
    const user = userEvent.setup();
    renderDashboard();

    await user.type(screen.getByRole("searchbox"), "fire");

    expect(screen.getByText("gamma")).toBeInTheDocument();
    expect(screen.queryByText("alpha-vm")).not.toBeInTheDocument();
  });

  test("OS filter narrows to the selected family", async () => {
    const user = userEvent.setup();
    renderDashboard();

    await user.click(screen.getByRole("button", { name: /windows/i }));

    expect(screen.getByText("beta-vm")).toBeInTheDocument();
    expect(screen.queryByText("alpha-vm")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /linux/i }));
    expect(screen.getByText("alpha-vm")).toBeInTheDocument();
    expect(screen.queryByText("beta-vm")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /all os/i }));
    expect(screen.getAllByText(/-vm|gamma/)).toHaveLength(3);
  });

  test("shows a no-match state and Clear filters restores the list", async () => {
    const user = userEvent.setup();
    renderDashboard();

    await user.type(screen.getByRole("searchbox"), "plex");
    await user.click(screen.getByRole("button", { name: /windows/i }));

    expect(screen.getByText("No VMs match your filters")).toBeInTheDocument();
    expect(screen.queryByTestId("vm-cards")).not.toBeInTheDocument();

    const emptyState = screen
      .getByText("No VMs match your filters")
      .closest("div") as HTMLElement;
    await user.click(
      within(emptyState).getByRole("button", { name: /clear filters/i }),
    );

    expect(screen.getByText("alpha-vm")).toBeInTheDocument();
    expect(screen.getByText("beta-vm")).toBeInTheDocument();
    expect(screen.getByText("gamma")).toBeInTheDocument();
    expect(screen.getByRole("searchbox")).toHaveValue("");
  });

  test("view toggle lives in the toolbar next to the search", () => {
    renderDashboard();

    const toolbar = screen.getByTestId("vm-toolbar");
    expect(
      within(toolbar).getByRole("searchbox", { name: /search/i }),
    ).toBeInTheDocument();
    expect(
      within(toolbar).getByRole("group", { name: /vm list layout/i }),
    ).toBeInTheDocument();
  });
});
