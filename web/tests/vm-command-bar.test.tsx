import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, test } from "vitest";

import { VmCommandBar } from "../src/components/vm-command-bar";

afterEach(cleanup);

describe("VmCommandBar", () => {
  test("shows zero counts when inventory is empty", () => {
    render(
      <MemoryRouter>
        <VmCommandBar vms={[]} />
      </MemoryRouter>,
    );

    expect(screen.getByText(/0 total/i)).toBeInTheDocument();
    expect(screen.getByText(/0 running/i)).toBeInTheDocument();
    expect(screen.getByText(/0 stopped/i)).toBeInTheDocument();
  });

  test("shows the app name, logo, and icon action links", () => {
    const { container } = render(
      <MemoryRouter>
        <VmCommandBar vms={[]} />
      </MemoryRouter>,
    );

    expect(screen.getByText("TrueNAS")).toBeInTheDocument();
    expect(screen.getByText("VM Manager")).toBeInTheDocument();
    expect(container.querySelector('img[src="/logo.png"]')).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: /virtual machines/i }),
    ).toBeInTheDocument();

    const create = screen.getByRole("link", { name: /create vm/i });
    expect(create).toHaveAttribute("href", "/vms/new");
    expect(create.querySelector("svg")).toBeInTheDocument();
    const settings = screen.getByRole("link", { name: /^settings$/i });
    expect(settings).toHaveAttribute("href", "/settings");
    expect(settings.querySelector("svg")).toBeInTheDocument();
  });

  test("does not render the view toggle (it lives in the toolbar)", () => {
    render(
      <MemoryRouter>
        <VmCommandBar vms={[]} />
      </MemoryRouter>,
    );

    expect(
      screen.queryByRole("button", { name: /cards view/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /list view/i }),
    ).not.toBeInTheDocument();
  });
});
