import { useState } from "react";
import { ChevronDown, Eye, EyeOff } from "lucide-react";

import { OptionCheckbox } from "@/components/create-vm/option-checkbox";
import { SelectionCard } from "@/components/create-vm/selection-card";
import type { StepProps } from "@/components/create-vm/step-types";
import { GuestOsIcon } from "@/components/guest-os-icon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { CreateVmGuestOs } from "@/lib/types";
import { guestOsPatch, isValidVmName } from "@/lib/vm-draft";

const OS_CHOICES: {
  id: CreateVmGuestOs;
  label: string;
  hint: string;
}[] = [
  {
    id: "windows",
    label: "Windows",
    hint: "AHCI disk, Intel E1000 NIC, Hyper-V enlightenments",
  },
  {
    id: "linux",
    label: "Linux",
    hint: "VirtIO disk and network",
  },
  {
    id: "freebsd",
    label: "FreeBSD",
    hint: "VirtIO disk and network",
  },
];

const selectClass =
  "h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50";

export function BasicsStep({ draft, onChange, options }: StepProps) {
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [showDisplayPassword, setShowDisplayPassword] = useState(false);
  const bindChoices = options.displayBindChoices.length
    ? options.displayBindChoices
    : ["0.0.0.0"];

  return (
    <div className="space-y-6">
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Choose an operating system</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          {OS_CHOICES.map((os) => (
            <SelectionCard
              key={os.id}
              onSelect={() => onChange(guestOsPatch(os.id))}
              selected={draft.guestOs === os.id}
            >
              <div className="flex items-center gap-3">
                <GuestOsIcon
                  className="size-9 text-foreground"
                  guestOs={os.id}
                />
                <div>
                  <p className="font-medium">{os.label}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{os.hint}</p>
                </div>
              </div>
            </SelectionCard>
          ))}
        </div>
      </section>

      <section className="space-y-4">
        <div className="space-y-2">
          <Label htmlFor="vm-name">Name *</Label>
          <Input
            id="vm-name"
            onChange={(e) => onChange({ name: e.target.value })}
            placeholder="my_vm"
            value={draft.name}
          />
          {draft.name.trim() && !isValidVmName(draft.name) ? (
            <p className="text-xs text-destructive" id="vm-name-error">
              Use only letters, numbers, and underscores.
            </p>
          ) : null}
        </div>
        <div className="space-y-2">
          <Label htmlFor="vm-description">Description</Label>
          <Textarea
            id="vm-description"
            onChange={(e) => onChange({ description: e.target.value })}
            value={draft.description}
          />
        </div>

        <OptionCheckbox
          checked={draft.displayEnabled}
          description="Opens a SPICE remote console so you can install and use the guest OS. Requires a separate client app."
          id="vm-display"
          label="Enable display (SPICE)"
          onCheckedChange={(checked) => onChange({ displayEnabled: checked })}
        />
        {draft.displayEnabled ? (
          <div className="space-y-2 pl-7">
            <Label htmlFor="vm-display-password">
              Display password * (max 8 characters)
            </Label>
            <div className="relative">
              <Input
                autoComplete="new-password"
                className="pr-10"
                id="vm-display-password"
                maxLength={8}
                onChange={(e) => onChange({ displayPassword: e.target.value })}
                type={showDisplayPassword ? "text" : "password"}
                value={draft.displayPassword}
              />
              <Button
                aria-label={
                  showDisplayPassword
                    ? "Hide display password"
                    : "Show display password"
                }
                className="absolute top-1/2 right-1 size-8 -translate-y-1/2"
                onClick={() => setShowDisplayPassword((open) => !open)}
                size="icon"
                type="button"
                variant="ghost"
              >
                {showDisplayPassword ? (
                  <EyeOff className="size-4" />
                ) : (
                  <Eye className="size-4" />
                )}
              </Button>
            </div>
          </div>
        ) : null}

        <OptionCheckbox
          checked={draft.autostart}
          description="Automatically power on this VM when the TrueNAS host boots."
          id="vm-autostart"
          label="Start on boot"
          onCheckedChange={(checked) => onChange({ autostart: checked })}
        />
      </section>

      <section className="rounded-lg border">
        <button
          aria-expanded={advancedOpen}
          className="flex w-full items-center justify-between px-4 py-3 text-sm font-medium"
          onClick={() => setAdvancedOpen((open) => !open)}
          type="button"
        >
          Advanced settings
          <ChevronDown
            className={`size-4 transition-transform ${advancedOpen ? "rotate-180" : ""}`}
          />
        </button>
        {advancedOpen ? (
          <div className="grid gap-4 border-t p-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="vm-clock">System clock</Label>
              <select
                className={selectClass}
                id="vm-clock"
                onChange={(e) =>
                  onChange({ time: e.target.value as "LOCAL" | "UTC" })
                }
                value={draft.time}
              >
                <option value="LOCAL">Local time</option>
                <option value="UTC">UTC</option>
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="vm-bootloader">Boot method</Label>
              <select
                className={selectClass}
                id="vm-bootloader"
                onChange={(e) =>
                  onChange({
                    bootloader: e.target.value as "UEFI" | "UEFI_CSM",
                  })
                }
                value={draft.bootloader}
              >
                <option value="UEFI">UEFI</option>
                <option value="UEFI_CSM">UEFI + CSM (legacy)</option>
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="vm-shutdown-timeout">Shutdown timeout (s)</Label>
              <Input
                id="vm-shutdown-timeout"
                min={5}
                onChange={(e) =>
                  onChange({ shutdownTimeout: Number(e.target.value) })
                }
                type="number"
                value={draft.shutdownTimeout}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="vm-bind">Display bind address</Label>
              <select
                className={selectClass}
                id="vm-bind"
                onChange={(e) => onChange({ displayBind: e.target.value })}
                value={draft.displayBind}
              >
                {!bindChoices.includes(draft.displayBind) ? (
                  <option value={draft.displayBind}>{draft.displayBind}</option>
                ) : null}
                {bindChoices.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </select>
            </div>
            <OptionCheckbox
              checked={draft.enableSecureBoot}
              description="Verify boot components with digital signatures. Often required for Windows 11."
              id="vm-secure-boot"
              label="Secure Boot"
              onCheckedChange={(checked) =>
                onChange({ enableSecureBoot: checked })
              }
            />
            <OptionCheckbox
              checked={draft.trustedPlatformModule}
              description="Add a virtual TPM 2.0 device for hardware-backed security features."
              id="vm-tpm"
              label="Trusted Platform Module (TPM)"
              onCheckedChange={(checked) =>
                onChange({ trustedPlatformModule: checked })
              }
            />
            {draft.guestOs === "windows" ? (
              <OptionCheckbox
                checked={draft.hypervEnlightenments ?? true}
                description="Expose Hyper-V features to Windows guests for better performance and compatibility."
                id="vm-hyperv"
                label="Hyper-V enlightenments"
                onCheckedChange={(checked) =>
                  onChange({ hypervEnlightenments: checked })
                }
              />
            ) : null}
          </div>
        ) : null}
      </section>
    </div>
  );
}
