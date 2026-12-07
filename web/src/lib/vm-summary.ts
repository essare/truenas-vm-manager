import type { VmCard } from "@/lib/types";

export function summarizeVms(
  vms: Pick<VmCard, "state">[],
): { total: number; running: number; stopped: number } {
  let running = 0;
  let stopped = 0;

  for (const vm of vms) {
    if (vm.state === "RUNNING") {
      running += 1;
    } else if (vm.state === "STOPPED") {
      stopped += 1;
    }
  }

  return { total: vms.length, running, stopped };
}