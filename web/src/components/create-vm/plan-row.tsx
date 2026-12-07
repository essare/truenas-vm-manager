import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

type PlanRowProps = {
  selected: boolean;
  onSelect: () => void;
  children: ReactNode;
  className?: string;
};

export function PlanRow({
  selected,
  onSelect,
  children,
  className,
}: PlanRowProps) {
  return (
    <button
      className={cn(
        "flex w-full items-center justify-between gap-4 rounded-lg border bg-card px-4 py-3 text-left shadow-xs transition-colors hover:bg-accent/50",
        selected
          ? "border-primary ring-2 ring-primary/20"
          : "border-border",
        className,
      )}
      onClick={onSelect}
      type="button"
    >
      {children}
    </button>
  );
}