import type { ReactNode } from "react";
import { Plus, Settings } from "lucide-react";
import { Link } from "react-router-dom";

import { Button } from "@/components/ui/button";
import type { VmCard } from "@/lib/types";
import { summarizeVms } from "@/lib/vm-summary";

type VmCommandBarProps = {
  title?: string;
  vms: VmCard[];
};

const APP_NAME = "TrueNAS VM Manager";

export function VmCommandBar({
  title = "Virtual machines",
  vms,
}: VmCommandBarProps) {
  const { total, running, stopped } = summarizeVms(vms);

  return (
    <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4 rounded-2xl border bg-background/80 p-4 shadow-sm backdrop-blur sm:px-5">
      <div className="flex min-w-0 items-center gap-3.5">
        <Link
          aria-label={`${APP_NAME} home`}
          className="shrink-0 rounded-xl outline-offset-4"
          to="/"
        >
          <img
            alt=""
            className="h-12 w-auto drop-shadow-sm"
            height={48}
            src="/logo.png"
            width={41}
          />
        </Link>
        <div className="min-w-0 space-y-1.5">
          <p className="truncate text-lg font-semibold leading-none tracking-tight sm:text-xl">
            <span>TrueNAS</span> <span>VM Manager</span>
          </p>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
            <h1 className="font-medium">{title}</h1>
            <span aria-hidden="true" className="h-3.5 w-px bg-border" />
            <p className="flex flex-wrap items-center gap-1.5">
              <StatPill>{total} total</StatPill>
              <StatPill dotClass="bg-emerald-500">{running} running</StatPill>
              <StatPill dotClass="bg-rose-500">{stopped} stopped</StatPill>
            </p>
          </div>
        </div>
      </div>

      <nav aria-label="Primary actions" className="flex items-center gap-2">
        <Button asChild size="lg">
          <Link to="/vms/new">
            <Plus aria-hidden />
            Create VM
          </Link>
        </Button>
        <Button asChild size="lg" variant="outline">
          <Link to="/settings">
            <Settings aria-hidden />
            Settings
          </Link>
        </Button>
      </nav>
    </header>
  );
}

function StatPill({
  children,
  dotClass,
}: {
  children: ReactNode;
  dotClass?: string;
}) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-border/60 bg-muted/50 px-2.5 py-0.5 text-xs font-medium tabular-nums text-foreground/80">
      {dotClass ? (
        <span aria-hidden className={`size-1.5 rounded-full ${dotClass}`} />
      ) : null}
      {children}
    </span>
  );
}
