import type { ReactNode } from "react";
import { Layers } from "lucide-react";

import { GuestOsIcon } from "@/components/guest-os-icon";
import { Button } from "@/components/ui/button";
import type { VmOsFilter } from "@/lib/vm-filter";
import { cn } from "@/lib/utils";

const OPTIONS: Array<{ id: VmOsFilter; label: string; icon: ReactNode }> = [
  { id: "all", label: "All OS", icon: <Layers aria-hidden className="size-4" /> },
  {
    id: "windows",
    label: "Windows",
    icon: <GuestOsIcon guestOs="windows" className="size-4" />,
  },
  {
    id: "linux",
    label: "Linux",
    icon: <GuestOsIcon guestOs="linux" className="size-4" />,
  },
  {
    id: "freebsd",
    label: "FreeBSD",
    icon: <GuestOsIcon guestOs="freebsd" className="size-4" />,
  },
];

type VmOsFilterControlProps = {
  value: VmOsFilter;
  onChange: (value: VmOsFilter) => void;
};

export function VmOsFilterControl({ value, onChange }: VmOsFilterControlProps) {
  return (
    <div
      className="inline-flex rounded-md border bg-background p-0.5"
      role="group"
      aria-label="Filter by operating system"
    >
      {OPTIONS.map(({ id, label, icon }) => {
        const pressed = value === id;
        return (
          <Button
            key={id}
            type="button"
            size="sm"
            variant={pressed ? "secondary" : "ghost"}
            aria-pressed={pressed}
            className={cn("gap-1.5 px-2.5", pressed && "shadow-xs")}
            onClick={() => onChange(id)}
          >
            {icon}
            <span>{label}</span>
          </Button>
        );
      })}
    </div>
  );
}
