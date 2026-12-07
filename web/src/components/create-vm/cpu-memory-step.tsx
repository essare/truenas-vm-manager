import { PlanRow } from "@/components/create-vm/plan-row";
import { formatBytes, type StepProps } from "@/components/create-vm/step-types";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { VmPlan } from "@/lib/types";

export function CpuMemoryStep({ draft, onChange, options }: StepProps) {
  function selectPlan(plan: VmPlan) {
    onChange({
      customCpu: false,
      planId: plan.id,
      customVcpus: plan.vcpus,
      customCores: plan.cores,
      customThreads: plan.threads,
      customMemoryMiB: plan.memoryMiB,
    });
  }

  function num(key: "customVcpus" | "customCores" | "customThreads" | "customMemoryMiB") {
    return (value: string) => onChange({ [key]: Number(value) });
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold">Choose CPU and memory</h2>
        <p className="text-sm text-muted-foreground">
          Available host memory: {formatBytes(options.availableMemoryBytes)}
        </p>
      </div>
      <div className="space-y-2">
        {options.plans.map((plan) => (
          <PlanRow
            key={plan.id}
            onSelect={() => selectPlan(plan)}
            selected={!draft.customCpu && draft.planId === plan.id}
          >
            <span className="font-medium">{plan.label}</span>
            <span className="text-sm text-muted-foreground">
              {plan.memoryMiB / 1024} GiB RAM
            </span>
          </PlanRow>
        ))}
        <PlanRow
          onSelect={() => onChange({ customCpu: true })}
          selected={draft.customCpu}
        >
          <span className="font-medium">Custom</span>
          <span className="text-sm text-muted-foreground">
            Set vCPUs, cores, threads and memory
          </span>
        </PlanRow>
      </div>

      {draft.customCpu ? (
        <div className="grid gap-4 rounded-lg border p-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="cpu-vcpus">vCPUs (sockets)</Label>
            <Input
              id="cpu-vcpus"
              min={1}
              onChange={(e) => num("customVcpus")(e.target.value)}
              type="number"
              value={draft.customVcpus}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="cpu-cores">Cores</Label>
            <Input
              id="cpu-cores"
              min={1}
              onChange={(e) => num("customCores")(e.target.value)}
              type="number"
              value={draft.customCores}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="cpu-threads">Threads</Label>
            <Input
              id="cpu-threads"
              min={1}
              onChange={(e) => num("customThreads")(e.target.value)}
              type="number"
              value={draft.customThreads}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="cpu-memory">Memory (MiB)</Label>
            <Input
              id="cpu-memory"
              min={256}
              onChange={(e) => num("customMemoryMiB")(e.target.value)}
              type="number"
              value={draft.customMemoryMiB}
            />
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="cpu-min-memory">Minimum memory (MiB, optional)</Label>
            <Input
              id="cpu-min-memory"
              min={256}
              onChange={(e) =>
                onChange({
                  customMinMemoryMiB:
                    e.target.value === "" ? null : Number(e.target.value),
                })
              }
              type="number"
              value={draft.customMinMemoryMiB ?? ""}
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}
