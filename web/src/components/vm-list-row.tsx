import type { ReactNode } from "react";
import { Loader2 } from "lucide-react";

import { GuestOsIcon } from "@/components/guest-os-icon";
import { Button } from "@/components/ui/button";
import type { VmCard } from "@/lib/types";
import { cn } from "@/lib/utils";
import { humanizeMemory, stateDotClass, stateLabels } from "@/lib/vm-display";

type VmListRowProps = {
  busy: boolean;
  onPoweroff: () => void;
  onRestart: () => void;
  onStart: () => void;
  vm: VmCard;
};

export function VmListRow({
  busy,
  onPoweroff,
  onRestart,
  onStart,
  vm,
}: VmListRowProps) {
  const stateLabel = stateLabels[vm.state] ?? vm.state;
  const starting = busy && vm.state === "STOPPED";

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-xl border bg-card p-3 shadow-sm">
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <GuestOsIcon guestOs={vm.guestOs} />
        <div className="min-w-0 space-y-1">
          <p className="truncate font-semibold leading-none">{vm.name}</p>
          {vm.description?.trim() ? (
            <p
              className="truncate text-xs text-muted-foreground"
              title={vm.description}
            >
              {vm.description}
            </p>
          ) : null}
          <div className="flex items-center gap-2">
            <span
              aria-hidden
              className={cn(
                "size-2 shrink-0 rounded-full",
                stateDotClass(vm.state),
              )}
            />
            <span className="text-sm text-muted-foreground">{stateLabel}</span>
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <MetricChip>{vm.vcpus} vCPU</MetricChip>
        <MetricChip>{humanizeMemory(vm.memoryBytes)}</MetricChip>
        <MetricChip>
          Autostart {vm.autostart ? "on" : "off"}
        </MetricChip>
      </div>
      <div className="flex gap-2 sm:ml-auto">
        {vm.state === "STOPPED" ? (
          <Button disabled={busy} onClick={onStart} size="sm">
            {starting ? (
              <>
                <Loader2 aria-hidden className="animate-spin" />
                Starting…
              </>
            ) : (
              "Start"
            )}
          </Button>
        ) : null}
        {vm.state === "RUNNING" ? (
          <Button
            disabled={busy}
            onClick={onRestart}
            size="sm"
            variant="outline"
          >
            Restart
          </Button>
        ) : null}
        {vm.state === "RUNNING" || vm.state === "SUSPENDED" ? (
          <Button
            disabled={busy}
            onClick={onPoweroff}
            size="sm"
            variant="destructive"
          >
            Power off
          </Button>
        ) : null}
      </div>
    </div>
  );
}

function MetricChip({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex rounded-lg border border-border/50 bg-muted/40 px-2.5 py-1 text-sm tabular-nums">
      {children}
    </span>
  );
}