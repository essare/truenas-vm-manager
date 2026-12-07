import { Loader2 } from "lucide-react";

import { GuestOsIcon } from "@/components/guest-os-icon";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { VmCard } from "@/lib/types";
import { humanizeMemory, stateDotClass, stateLabels } from "@/lib/vm-display";
import { cn } from "@/lib/utils";

type VmCardViewProps = {
  busy: boolean;
  onPoweroff: () => void;
  onRestart: () => void;
  onStart: () => void;
  vm: VmCard;
};

export function VmCardView({
  busy,
  onPoweroff,
  onRestart,
  onStart,
  vm,
}: VmCardViewProps) {
  const stateLabel = stateLabels[vm.state] ?? vm.state;
  const starting = busy && vm.state === "STOPPED";

  return (
    <Card className="gap-4 py-4">
      <CardHeader className="px-4 pb-0">
        <div className="flex items-start gap-3">
          <GuestOsIcon guestOs={vm.guestOs} />
          <div className="min-w-0 flex-1 space-y-1.5">
            <CardTitle className="truncate">{vm.name}</CardTitle>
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
      </CardHeader>
      <CardContent className="px-4">
        <dl className="grid grid-cols-3 gap-2 text-sm">
          <MetricTile label="vCPUs" value={String(vm.vcpus)} />
          <MetricTile
            label="Memory"
            value={humanizeMemory(vm.memoryBytes)}
          />
          <MetricTile
            label="Autostart"
            value={vm.autostart ? "On" : "Off"}
          />
        </dl>
      </CardContent>
      <CardFooter className="gap-2 px-4 pt-0">
        {vm.state === "STOPPED" ? (
          <Button disabled={busy} onClick={onStart}>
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
          <Button disabled={busy} onClick={onRestart} variant="outline">
            Restart
          </Button>
        ) : null}
        {vm.state === "RUNNING" || vm.state === "SUSPENDED" ? (
          <Button disabled={busy} onClick={onPoweroff} variant="destructive">
            Power off
          </Button>
        ) : null}
      </CardFooter>
    </Card>
  );
}

function MetricTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-border/50 bg-muted/40 px-2.5 py-2">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-semibold tabular-nums leading-tight">{value}</dd>
    </div>
  );
}