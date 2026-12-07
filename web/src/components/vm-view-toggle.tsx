import { LayoutGrid, LayoutList } from "lucide-react";

import { Button } from "@/components/ui/button";
import type { VmListView } from "@/lib/vm-list-view";
import { cn } from "@/lib/utils";

const OPTIONS: Array<{
  id: VmListView;
  label: string;
  Icon: typeof LayoutGrid;
}> = [
  { id: "cards", label: "Cards view", Icon: LayoutGrid },
  { id: "list", label: "List view", Icon: LayoutList },
];

type VmViewToggleProps = {
  value: VmListView;
  onChange: (view: VmListView) => void;
};

export function VmViewToggle({ value, onChange }: VmViewToggleProps) {
  return (
    <div
      className="inline-flex rounded-md border bg-background p-0.5"
      role="group"
      aria-label="VM list layout"
    >
      {OPTIONS.map(({ id, label, Icon }) => {
        const pressed = value === id;
        return (
          <Button
            key={id}
            type="button"
            size="icon-sm"
            variant={pressed ? "secondary" : "ghost"}
            aria-label={label}
            aria-pressed={pressed}
            className={cn(pressed && "shadow-xs")}
            onClick={() => onChange(id)}
          >
            <Icon aria-hidden />
          </Button>
        );
      })}
    </div>
  );
}
