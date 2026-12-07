import type { ReactNode } from "react";

import { cn } from "@/lib/utils";

type SelectionCardProps = {
  selected: boolean;
  onSelect: () => void;
  children: ReactNode;
  className?: string;
};

export function SelectionCard({
  selected,
  onSelect,
  children,
  className,
}: SelectionCardProps) {
  return (
    <button
      className={cn(
        "w-full rounded-lg border bg-card p-4 text-left shadow-xs transition-colors hover:bg-accent/50",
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