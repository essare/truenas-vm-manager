import type { ReactNode } from "react";

import { OptionCheckbox } from "@/components/create-vm/option-checkbox";
import type { StepProps } from "@/components/create-vm/step-types";

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-4 border-b py-2 last:border-b-0">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="text-right text-sm font-medium">{children}</dd>
    </div>
  );
}

export function ConfirmStep({ draft, onChange, options }: StepProps) {
  const plan = options.plans.find((p) => p.id === draft.planId);
  const cpu = draft.customCpu
    ? `Custom · ${draft.customVcpus} vCPU (${draft.customCores}c × ${draft.customThreads}t) · ${draft.customMemoryMiB} MiB`
    : (plan?.label ?? draft.planId);
  const gpu = options.gpus.find((g) => g.pci === draft.gpuPciSlot);
  const iso = options.isos.find((i) => i.path === draft.isoPath);

  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold">Review and create</h2>
      <dl className="rounded-lg border px-4">
        <Row label="Name">{draft.name}</Row>
        <Row label="Operating system">{draft.guestOs}</Row>
        <Row label="CPU & memory">{cpu}</Row>
        <Row label="Disk">
          {draft.diskSizeGiB} GiB on {draft.diskDataset} ({draft.diskMode})
        </Row>
        <Row label="Network">
          {draft.networkNic} ({draft.adapterType})
        </Row>
        <Row label="Installation media">
          {draft.isoPath ? (iso?.name ?? draft.isoPath) : "None"}
        </Row>
        <Row label="GPU">{draft.gpuPciSlot ? (gpu?.label ?? draft.gpuPciSlot) : "None"}</Row>
        <Row label="Display">
          {draft.displayEnabled ? `Enabled (${draft.displayBind})` : "Disabled"}
        </Row>
        <Row label="Start on boot">{draft.autostart ? "Yes" : "No"}</Row>
      </dl>
      <OptionCheckbox
        checked={draft.startAfterCreate}
        description="Power on the VM immediately after it is created so you can begin installation."
        id="start-after-create"
        label="Start VM after creation"
        onCheckedChange={(checked) => onChange({ startAfterCreate: checked })}
      />
    </div>
  );
}
