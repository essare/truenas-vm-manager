import type { ReactNode } from "react";
import { Link } from "react-router-dom";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const WIZARD_STEP_LABELS = [
  "Basics",
  "CPU & Memory",
  "Disk",
  "Network",
  "Media",
  "GPU",
  "Confirm",
] as const;

type WizardChromeProps = {
  step: number;
  /** Highest step index the user has reached (inclusive). */
  maxUnlockedStep: number;
  canNext: boolean;
  isLastStep: boolean;
  isCreating?: boolean;
  onBack: () => void;
  onNext: () => void;
  onCancel: () => void;
  onCreate: () => void;
  onGoToStep: (step: number) => void;
  children: ReactNode;
};

export function WizardChrome({
  step,
  maxUnlockedStep,
  canNext,
  isLastStep,
  isCreating = false,
  onBack,
  onNext,
  onCancel,
  onCreate,
  onGoToStep,
  children,
}: WizardChromeProps) {
  return (
    <main className="min-h-svh bg-muted/30 p-6">
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold">Create virtual machine</h1>
            <p className="text-sm text-muted-foreground">
              Step {step + 1} of {WIZARD_STEP_LABELS.length}:{" "}
              {WIZARD_STEP_LABELS[step]}
            </p>
          </div>
          <Link
            className="text-sm font-medium text-muted-foreground underline-offset-4 hover:underline"
            to="/"
          >
            Cancel
          </Link>
        </div>

        <ol className="flex flex-wrap gap-2">
          {WIZARD_STEP_LABELS.map((label, index) => {
            const isCurrent = index === step;
            const isUnlocked = index <= maxUnlockedStep;
            const isLocked = !isUnlocked;
            const chipClass = cn(
              "rounded-full border px-3 py-1 text-xs font-medium",
              isCurrent
                ? "border-primary bg-primary text-primary-foreground"
                : isUnlocked
                  ? "border-primary/40 text-primary hover:bg-primary/10"
                  : "border-border text-muted-foreground opacity-60",
            );

            if (isUnlocked && !isCurrent && !isCreating) {
              return (
                <li key={label}>
                  <button
                    aria-label={`Go to step ${index + 1}: ${label}`}
                    className={chipClass}
                    onClick={() => onGoToStep(index)}
                    type="button"
                  >
                    {index + 1}. {label}
                  </button>
                </li>
              );
            }

            return (
              <li
                aria-current={isCurrent ? "step" : undefined}
                aria-disabled={isLocked || undefined}
                className={chipClass}
                key={label}
              >
                {index + 1}. {label}
              </li>
            );
          })}
        </ol>

        <div className="rounded-lg border bg-card p-6 shadow-sm">{children}</div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <Button
            disabled={step === 0 || isCreating}
            onClick={onBack}
            type="button"
            variant="outline"
          >
            Back
          </Button>
          <div className="flex flex-wrap gap-2">
            <Button onClick={onCancel} type="button" variant="ghost">
              Cancel
            </Button>
            {isLastStep ? (
              <Button
                disabled={!canNext || isCreating}
                onClick={onCreate}
                type="button"
              >
                {isCreating ? "Creating…" : "Create"}
              </Button>
            ) : (
              <Button disabled={!canNext} onClick={onNext} type="button">
                Next
              </Button>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
