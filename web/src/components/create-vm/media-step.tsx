import { Link } from "react-router-dom";

import { SelectionCard } from "@/components/create-vm/selection-card";
import { formatBytes, type StepProps } from "@/components/create-vm/step-types";
import { GuestOsIcon } from "@/components/guest-os-icon";

export function MediaStep({
  draft,
  onChange,
  options,
  isoMediaPathConfigured = Boolean(options.isoMediaPath),
}: StepProps & { isoMediaPathConfigured?: boolean }) {
  return (
    <div className="space-y-4">
      <h2 className="text-lg font-semibold">Installation media</h2>
      {!isoMediaPathConfigured ? (
        <div className="rounded-lg border border-dashed p-4 text-sm">
          <p>
            No ISO media folder is configured. Set one in{" "}
            <Link className="font-medium underline" to="/settings">
              Settings
            </Link>{" "}
            to pick an installer here, or skip and attach media later.
          </p>
        </div>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <SelectionCard
          onSelect={() => onChange({ isoPath: null })}
          selected={draft.isoPath === null}
        >
          <p className="font-medium">Skip</p>
          <p className="text-xs text-muted-foreground">
            Don&apos;t attach installation media
          </p>
        </SelectionCard>
        {isoMediaPathConfigured
          ? options.isos.map((iso) => (
              <SelectionCard
                key={iso.path}
                onSelect={() => onChange({ isoPath: iso.path })}
                selected={draft.isoPath === iso.path}
              >
                <div className="flex items-start gap-3">
                  <GuestOsIcon
                    className="mt-0.5 size-8 shrink-0"
                    guestOs={iso.guestOs}
                  />
                  <div className="min-w-0 space-y-0.5">
                    <p className="font-medium leading-snug">{iso.name}</p>
                    {iso.sizeBytes != null ? (
                      <p className="text-xs text-muted-foreground">
                        {formatBytes(iso.sizeBytes)}
                      </p>
                    ) : null}
                    <p className="break-all text-xs text-muted-foreground">
                      {iso.path}
                    </p>
                  </div>
                </div>
              </SelectionCard>
            ))
          : null}
      </div>
      {isoMediaPathConfigured && options.isos.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          No ISO files found in the configured folder.
        </p>
      ) : null}
    </div>
  );
}
