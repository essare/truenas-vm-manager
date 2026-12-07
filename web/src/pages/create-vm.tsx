import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";

import { BasicsStep } from "@/components/create-vm/basics-step";
import { ConfirmStep } from "@/components/create-vm/confirm-step";
import { CpuMemoryStep } from "@/components/create-vm/cpu-memory-step";
import { DiskStep } from "@/components/create-vm/disk-step";
import { GpuStep } from "@/components/create-vm/gpu-step";
import { MediaStep } from "@/components/create-vm/media-step";
import { NetworkStep } from "@/components/create-vm/network-step";
import {
  WIZARD_STEP_LABELS,
  WizardChrome,
} from "@/components/create-vm/wizard-chrome";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import {
  canAdvance,
  createDefaultDraft,
  draftToCreateRequest,
  type VmDraft,
} from "@/lib/vm-draft";

const STEP_PANELS = [
  BasicsStep,
  CpuMemoryStep,
  DiskStep,
  NetworkStep,
  MediaStep,
  GpuStep,
  ConfirmStep,
] as const;

export function CreateVmPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [step, setStep] = useState(0);
  const [maxUnlockedStep, setMaxUnlockedStep] = useState(0);
  const [draft, setDraft] = useState<VmDraft>(() => createDefaultDraft());

  const optionsQuery = useQuery({
    queryKey: ["vm-options"],
    queryFn: async () => {
      const { options } = await api.getVmOptions();
      return options;
    },
  });

  const create = useMutation({
    mutationFn: (body: ReturnType<typeof draftToCreateRequest>) =>
      api.createVm(body),
    onSuccess: async (result) => {
      if (result.warning) toast.warning(result.warning.message);
      else toast.success("Virtual machine created.");
      await queryClient.invalidateQueries({ queryKey: ["vms"] });
      navigate("/", { replace: true });
    },
    onError: (error) => toast.error(error.message),
  });

  function updateDraft(patch: Partial<VmDraft>) {
    setDraft((current) => ({ ...current, ...patch }));
  }

  const lastStep = WIZARD_STEP_LABELS.length - 1;
  const StepPanel = STEP_PANELS[step];

  if (optionsQuery.isPending) {
    return (
      <main className="grid min-h-svh place-items-center p-6">
        <p className="text-sm text-muted-foreground">Loading VM options…</p>
      </main>
    );
  }

  if (optionsQuery.isError) {
    return (
      <main className="grid min-h-svh place-items-center p-6">
        <div className="space-y-4 text-center">
          <p className="text-sm text-destructive">
            Could not load options for VM creation.
          </p>
          <Button onClick={() => optionsQuery.refetch()}>Try again</Button>
        </div>
      </main>
    );
  }

  return (
    <WizardChrome
      canNext={canAdvance(step, draft)}
      isCreating={create.isPending}
      isLastStep={step === lastStep}
      maxUnlockedStep={maxUnlockedStep}
      onBack={() => setStep((current) => Math.max(0, current - 1))}
      onCancel={() => navigate("/")}
      onCreate={() => create.mutate(draftToCreateRequest(draft))}
      onGoToStep={(target) => {
        if (target >= 0 && target <= maxUnlockedStep) setStep(target);
      }}
      onNext={() => {
        const next = Math.min(lastStep, step + 1);
        setStep(next);
        setMaxUnlockedStep((max) => Math.max(max, next));
      }}
      step={step}
    >
      <StepPanel
        draft={draft}
        onChange={updateDraft}
        options={optionsQuery.data}
      />
    </WizardChrome>
  );
}