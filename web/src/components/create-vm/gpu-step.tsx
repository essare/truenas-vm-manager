import { SelectionCard } from "@/components/create-vm/selection-card";
import type { StepProps } from "@/components/create-vm/step-types";

export function GpuStep({ draft, onChange, options }: StepProps) {
  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold">GPU passthrough</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <SelectionCard
          onSelect={() => onChange({ gpuPciSlot: null })}
          selected={draft.gpuPciSlot === null}
        >
          <p className="font-medium">None</p>
          <p className="text-xs text-muted-foreground">No GPU passthrough</p>
        </SelectionCard>
        {options.gpus.map((gpu) => (
          <SelectionCard
            key={gpu.pci}
            onSelect={() => onChange({ gpuPciSlot: gpu.pci })}
            selected={draft.gpuPciSlot === gpu.pci}
          >
            <p className="font-medium">{gpu.label}</p>
            <p className="text-xs text-muted-foreground">{gpu.slot ?? gpu.pci}</p>
          </SelectionCard>
        ))}
      </div>
      {options.gpus.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No isolated GPUs available.
        </p>
      ) : null}
    </div>
  );
}
