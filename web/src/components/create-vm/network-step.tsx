import { SelectionCard } from "@/components/create-vm/selection-card";
import type { StepProps } from "@/components/create-vm/step-types";
import { Label } from "@/components/ui/label";
import type { AdapterType } from "@/lib/vm-draft";

const selectClass =
  "h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50";

export function NetworkStep({ draft, onChange, options }: StepProps) {
  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold">Attach a network interface</h2>
      {options.nics.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No network interfaces available.
        </p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {options.nics.map((nic) => (
            <SelectionCard
              key={nic.name}
              onSelect={() => onChange({ networkNic: nic.name })}
              selected={draft.networkNic === nic.name}
            >
              <p className="font-medium">{nic.label || nic.name}</p>
              {nic.label && nic.label !== nic.name ? (
                <p className="text-xs text-muted-foreground">{nic.name}</p>
              ) : null}
            </SelectionCard>
          ))}
        </div>
      )}
      <div className="space-y-2">
        <Label htmlFor="net-adapter">Adapter type</Label>
        <select
          className={selectClass}
          id="net-adapter"
          onChange={(e) =>
            onChange({ adapterType: e.target.value as AdapterType })
          }
          value={draft.adapterType}
        >
          <option value="VIRTIO">VirtIO (fastest, needs guest drivers)</option>
          <option value="E1000">Intel E1000 (most compatible)</option>
        </select>
      </div>
    </div>
  );
}
