import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, test, vi } from "vitest";

import { VmViewToggle } from "../src/components/vm-view-toggle";

afterEach(cleanup);

describe("VmViewToggle", () => {
  test("marks the active view pressed and calls onChange", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<VmViewToggle value="cards" onChange={onChange} />);

    const cards = screen.getByRole("button", { name: /cards view/i });
    const list = screen.getByRole("button", { name: /list view/i });

    expect(cards).toHaveAttribute("aria-pressed", "true");
    expect(list).toHaveAttribute("aria-pressed", "false");
    expect(
      screen.queryByRole("button", { name: /compact view/i }),
    ).not.toBeInTheDocument();

    await user.click(list);
    expect(onChange).toHaveBeenCalledWith("list");
  });
});