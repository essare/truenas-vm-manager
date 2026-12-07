import { Search, X } from "lucide-react";

import { VmOsFilterControl } from "@/components/vm-os-filter";
import { VmViewToggle } from "@/components/vm-view-toggle";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DEFAULT_VM_FILTERS,
  hasActiveFilters,
  type VmFilters,
} from "@/lib/vm-filter";
import type { VmListView } from "@/lib/vm-list-view";

type VmToolbarProps = {
  filters: VmFilters;
  onFiltersChange: (filters: VmFilters) => void;
  view: VmListView;
  onViewChange: (view: VmListView) => void;
  shown: number;
  total: number;
};

export function VmToolbar({
  filters,
  onFiltersChange,
  view,
  onViewChange,
  shown,
  total,
}: VmToolbarProps) {
  const active = hasActiveFilters(filters);

  return (
    <div
      data-testid="vm-toolbar"
      className="flex flex-wrap items-center gap-3 rounded-2xl border bg-background/80 p-3 shadow-sm backdrop-blur"
    >
      <div className="relative w-full min-w-48 sm:w-72">
        <Search
          aria-hidden
          className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          type="search"
          aria-label="Search virtual machines"
          placeholder="Search by name or description"
          className="pl-8 pr-8 [&::-webkit-search-cancel-button]:appearance-none"
          value={filters.query}
          onChange={(event) =>
            onFiltersChange({ ...filters, query: event.target.value })
          }
        />
        {filters.query ? (
          <button
            type="button"
            aria-label="Clear search"
            className="absolute right-2 top-1/2 -translate-y-1/2 rounded-sm p-0.5 text-muted-foreground hover:text-foreground"
            onClick={() => onFiltersChange({ ...filters, query: "" })}
          >
            <X aria-hidden className="size-4" />
          </button>
        ) : null}
      </div>

      <VmOsFilterControl
        value={filters.os}
        onChange={(os) => onFiltersChange({ ...filters, os })}
      />

      <div className="ml-auto flex items-center gap-3">
        {active ? (
          <>
            <span className="text-sm tabular-nums text-muted-foreground">
              {shown} of {total}
            </span>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => onFiltersChange(DEFAULT_VM_FILTERS)}
            >
              Clear filters
            </Button>
          </>
        ) : null}
        <VmViewToggle value={view} onChange={onViewChange} />
      </div>
    </div>
  );
}
