import type { StepProps } from "@/components/create-vm/step-types";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { DiskMode } from "@/lib/vm-draft";

const selectClass =
  "h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50";

export function DiskStep({ draft, onChange, options }: StepProps) {
  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold">Add a disk</h2>
      <div className="space-y-2">
        <Label htmlFor="disk-dataset">Dataset *</Label>
        <select
          className={selectClass}
          id="disk-dataset"
          onChange={(e) => onChange({ diskDataset: e.target.value })}
          value={draft.diskDataset}
        >
          <option value="">Select a dataset…</option>
          {options.datasets.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
        {options.datasets.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No datasets available on the server.
          </p>
        ) : null}
      </div>
      <div className="space-y-2">
        <Label htmlFor="disk-size">Size (GiB) *</Label>
        <Input
          id="disk-size"
          min={1}
          onChange={(e) => onChange({ diskSizeGiB: Number(e.target.value) })}
          type="number"
          value={draft.diskSizeGiB}
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="disk-mode">Disk type</Label>
        <select
          className={selectClass}
          id="disk-mode"
          onChange={(e) => onChange({ diskMode: e.target.value as DiskMode })}
          value={draft.diskMode}
        >
          <option value="VIRTIO">VirtIO (fastest, needs guest drivers)</option>
          <option value="AHCI">AHCI (most compatible)</option>
        </select>
      </div>
    </div>
  );
}
