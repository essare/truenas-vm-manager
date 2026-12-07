import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, test, vi } from "vitest";

import { WizardChrome } from "@/components/create-vm/wizard-chrome";

afterEach(cleanup);

describe("WizardChrome step navigation", () => {
  test("unlocked earlier steps are clickable and jump back", async () => {
    const user = userEvent.setup();
    const onGoToStep = vi.fn();

    render(
      <MemoryRouter>
        <WizardChrome
          canNext
          isLastStep={false}
          maxUnlockedStep={4}
          onBack={vi.fn()}
          onCancel={vi.fn()}
          onCreate={vi.fn()}
          onGoToStep={onGoToStep}
          onNext={vi.fn()}
          step={4}
        >
          <p>Media step</p>
        </WizardChrome>
      </MemoryRouter>,
    );

    await user.click(
      screen.getByRole("button", { name: /go to step 1: basics/i }),
    );
    expect(onGoToStep).toHaveBeenCalledWith(0);
  });

  test("unlocked later steps are clickable when revisiting an earlier step", async () => {
    const user = userEvent.setup();
    const onGoToStep = vi.fn();

    render(
      <MemoryRouter>
        <WizardChrome
          canNext
          isLastStep={false}
          maxUnlockedStep={3}
          onBack={vi.fn()}
          onCancel={vi.fn()}
          onCreate={vi.fn()}
          onGoToStep={onGoToStep}
          onNext={vi.fn()}
          step={0}
        >
          <p>Basics step</p>
        </WizardChrome>
      </MemoryRouter>,
    );

    await user.click(
      screen.getByRole("button", { name: /go to step 4: network/i }),
    );
    expect(onGoToStep).toHaveBeenCalledWith(3);
  });

  test("locked future steps are not clickable", () => {
    render(
      <MemoryRouter>
        <WizardChrome
          canNext
          isLastStep={false}
          maxUnlockedStep={1}
          onBack={vi.fn()}
          onCancel={vi.fn()}
          onCreate={vi.fn()}
          onGoToStep={vi.fn()}
          onNext={vi.fn()}
          step={1}
        >
          <p>CPU step</p>
        </WizardChrome>
      </MemoryRouter>,
    );

    expect(
      screen.queryByRole("button", { name: /go to step 3: disk/i }),
    ).not.toBeInTheDocument();
  });
});
