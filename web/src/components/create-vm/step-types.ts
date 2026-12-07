import type { VmCreateOptions } from "@/lib/types";
import type { VmDraft } from "@/lib/vm-draft";

export type StepProps = {
  draft: VmDraft;
  onChange: (patch: Partial<VmDraft>) => void;
  options: VmCreateOptions;
};

export function formatBytes(bytes: number): string {
  const gib = bytes / 1024 ** 3;
  if (gib >= 1) return `${gib.toFixed(gib >= 10 ? 0 : 1)} GiB`;
  return `${Math.round(bytes / 1024 ** 2)} MiB`;
}
