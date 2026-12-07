import "@testing-library/jest-dom/vitest";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, test, vi } from "vitest";

vi.mock("@/hooks/use-vms", () => ({
  useVms: vi.fn(),
}));

import { useVms } from "@/hooks/use-vms";
import { DashboardPage } from "@/pages/dashboard";

afterEach(cleanup);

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

describe("Create VM navigation", () => {
  test("Create VM links to /vms/new", () => {
    vi.mocked(useVms).mockReturnValue({
      isPending: false,
      isError: false,
      isSuccess: true,
      data: {
        vms: [
          {
            id: 1,
            name: "test",
            state: "STOPPED",
            vcpus: 1,
            memoryBytes: 1,
            autostart: false,
            guestOs: "linux",
          },
        ],
      },
      refetch: vi.fn(),
    } as unknown as ReturnType<typeof useVms>);

    renderDashboard();

    expect(screen.getByRole("link", { name: /create vm/i })).toHaveAttribute(
      "href",
      "/vms/new",
    );
  });
});