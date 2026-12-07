# VM Search, OS Filter, and Toolbar Toggle Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a toolbar above the VM list with text search (name + description), an All/Windows/Linux/FreeBSD filter, and the Cards/List toggle pinned top right; remove the toggle from the header.

**Architecture:** Server adds `description` to the VM card payload. Web adds a pure `filterVms` helper, a `VmOsFilter` control, and a `VmToolbar`. `DashboardPage` holds filter state (not persisted), filters the VM list before rendering, keeps header totals unfiltered.

**Tech Stack:** Bun server tests, React 19, Vite, Vitest + Testing Library, Lucide + react-icons, Tailwind + shadcn. Spec: `docs/superpowers/specs/2026-12-05-vm-search-filter-design.md`.

## Global Constraints

- Text search: case-insensitive substring on `name` and `description`.
- OS filter values: `all` | `windows` | `linux` | `freebsd`; default `all`.
- Linux bucket: `ubuntu`, `debian`, `fedora`, `centos`, `rhel`, `arch`, `suse`, `alpine`, `kali`, `linux`, `raspberrypi`. `macos`, `android`, `unknown` appear only under `all`.
- Text AND OS combine. Filters are not persisted.
- Header summary counts remain totals of all VMs (unfiltered).
- View toggle lives in the toolbar top right; removed from `VmCommandBar`.
- Follow TDD; match existing `web/src` and `server/src` style.

---

## File Structure

```
server/src/truenas/vm-service.ts      # MODIFY: description on VmCard + listVms
server/tests/vm-service.test.ts       # MODIFY
web/src/lib/types.ts                  # MODIFY: VmCard.description?
web/src/lib/vm-filter.ts              # CREATE
web/src/components/vm-card.tsx        # MODIFY: description subtitle
web/src/components/vm-list-row.tsx    # MODIFY: description subtitle
web/src/components/vm-os-filter.tsx   # CREATE
web/src/components/vm-toolbar.tsx     # CREATE
web/src/components/vm-command-bar.tsx # MODIFY: remove toggle + view props
web/src/pages/dashboard.tsx           # MODIFY: toolbar, filtering, no-match state
web/tests/vm-filter.test.ts           # CREATE
web/tests/vm-toolbar.test.tsx         # CREATE
web/tests/vm-command-bar.test.tsx     # MODIFY
web/tests/dashboard-view-modes.test.tsx  # MODIFY
web/tests/dashboard-search-filter.test.tsx # CREATE
```

---

### Task 1: Expose and display VM description

**Files:**
- Modify: `server/src/truenas/vm-service.ts`, `server/tests/vm-service.test.ts`
- Modify: `web/src/lib/types.ts`, `web/src/components/vm-card.tsx`, `web/src/components/vm-list-row.tsx`
- Test: `web/tests/vm-card.test.tsx`, `web/tests/vm-list-layouts.test.tsx`

**Interfaces:**
- Produces: server `VmCard.description: string` (empty string when TrueNAS has none); web `VmCard.description?: string`.

- [ ] **Step 1: Failing tests**

Server (`vm-service.test.ts`, in `listVms` describe): a row with `description: "Plex media box"` must produce a card with `description: "Plex media box"`; a row without description produces `description: ""`. Also update the existing `toEqual` expectation in "maps query + status" to include `description` for that row (`"ubuntu media server"`).

Web: in `vm-card.test.tsx` render `VmCardView` with `vm={{ ...base, state: "STOPPED", description: "Plex media box" }}` and assert `screen.getByText("Plex media box")`; with `description: ""` assert no element with that text. Same pair in `vm-list-layouts.test.tsx` for `VmListRow`.

- [ ] **Step 2: Run to verify failure**

`cd server && bun test tests/vm-service.test.ts` and `cd web && bun run test -- tests/vm-card.test.tsx tests/vm-list-layouts.test.tsx` → FAIL.

- [ ] **Step 3: Implement**

Server: add `description: string;` to `VmCard`; in `listVms` set `description: row.description?.trim() ?? ""`.

Web `types.ts`: add `description?: string;` to `VmCard`.

`VmCardView` and `VmListRow`: under the VM name render, only when `vm.description?.trim()` is non-empty:

```tsx
<p className="truncate text-xs text-muted-foreground" title={vm.description}>
  {vm.description}
</p>
```

Place it directly under the title/status line without breaking existing layout or action behavior.

- [ ] **Step 4: Run tests**

Server vm-service + create-service tests pass; full `cd web && bun run test` passes.

- [ ] **Step 5: Commit**

```bash
git add server/src/truenas/vm-service.ts server/tests/vm-service.test.ts web/src/lib/types.ts web/src/components/vm-card.tsx web/src/components/vm-list-row.tsx web/tests/vm-card.test.tsx web/tests/vm-list-layouts.test.tsx
git commit -m "feat: expose VM description and show it on cards and rows"
```

---

### Task 2: `filterVms` helper

**Files:**
- Create: `web/src/lib/vm-filter.ts`
- Test: `web/tests/vm-filter.test.ts`

**Interfaces:**
- Produces:
  - `export type VmOsFilter = "all" | "windows" | "linux" | "freebsd"`
  - `export const VM_OS_FILTERS: readonly VmOsFilter[]`
  - `export type VmFilters = { query: string; os: VmOsFilter }`
  - `export const DEFAULT_VM_FILTERS: VmFilters`
  - `export function osFamilyOf(guestOs: GuestOs): "windows" | "linux" | "freebsd" | "other"`
  - `export function filterVms<T extends Pick<VmCard, "name" | "guestOs" | "description">>(vms: T[], filters: VmFilters): T[]`
  - `export function hasActiveFilters(filters: VmFilters): boolean`

- [ ] **Step 1: Write the failing test**

```ts
import { describe, expect, test } from "vitest";

import {
  DEFAULT_VM_FILTERS,
  filterVms,
  hasActiveFilters,
  osFamilyOf,
} from "../src/lib/vm-filter";

const vms = [
  { name: "alpha-vm", guestOs: "ubuntu" as const, description: "Plex media box" },
  { name: "beta-vm", guestOs: "windows" as const, description: "" },
  { name: "gamma", guestOs: "freebsd" as const, description: "Firewall" },
  { name: "delta", guestOs: "macos" as const, description: undefined },
  { name: "epsilon", guestOs: "unknown" as const, description: "Lab" },
];

describe("osFamilyOf", () => {
  test("buckets distros as linux", () => {
    expect(osFamilyOf("ubuntu")).toBe("linux");
    expect(osFamilyOf("kali")).toBe("linux");
    expect(osFamilyOf("raspberrypi")).toBe("linux");
    expect(osFamilyOf("linux")).toBe("linux");
  });
  test("windows and freebsd have their own buckets", () => {
    expect(osFamilyOf("windows")).toBe("windows");
    expect(osFamilyOf("freebsd")).toBe("freebsd");
  });
  test("macos, android, unknown are other", () => {
    expect(osFamilyOf("macos")).toBe("other");
    expect(osFamilyOf("android")).toBe("other");
    expect(osFamilyOf("unknown")).toBe("other");
  });
});

describe("filterVms", () => {
  test("default filters return everything", () => {
    expect(filterVms(vms, DEFAULT_VM_FILTERS)).toHaveLength(5);
  });
  test("matches name case-insensitively", () => {
    expect(filterVms(vms, { query: "ALPHA", os: "all" }).map((v) => v.name)).toEqual(["alpha-vm"]);
  });
  test("matches description", () => {
    expect(filterVms(vms, { query: "plex", os: "all" }).map((v) => v.name)).toEqual(["alpha-vm"]);
  });
  test("trims the query and ignores whitespace-only", () => {
    expect(filterVms(vms, { query: "   ", os: "all" })).toHaveLength(5);
    expect(filterVms(vms, { query: "  gamma ", os: "all" }).map((v) => v.name)).toEqual(["gamma"]);
  });
  test("os filter selects the bucket", () => {
    expect(filterVms(vms, { query: "", os: "windows" }).map((v) => v.name)).toEqual(["beta-vm"]);
    expect(filterVms(vms, { query: "", os: "linux" }).map((v) => v.name)).toEqual(["alpha-vm"]);
    expect(filterVms(vms, { query: "", os: "freebsd" }).map((v) => v.name)).toEqual(["gamma"]);
  });
  test("combines query and os", () => {
    expect(filterVms(vms, { query: "vm", os: "windows" }).map((v) => v.name)).toEqual(["beta-vm"]);
    expect(filterVms(vms, { query: "plex", os: "windows" })).toEqual([]);
  });
});

describe("hasActiveFilters", () => {
  test("false for defaults and whitespace query", () => {
    expect(hasActiveFilters(DEFAULT_VM_FILTERS)).toBe(false);
    expect(hasActiveFilters({ query: "  ", os: "all" })).toBe(false);
  });
  test("true for query or os", () => {
    expect(hasActiveFilters({ query: "x", os: "all" })).toBe(true);
    expect(hasActiveFilters({ query: "", os: "linux" })).toBe(true);
  });
});
```

- [ ] **Step 2: Run to verify it fails**

`cd web && bun run test -- tests/vm-filter.test.ts` → FAIL (module missing)

- [ ] **Step 3: Implement**

```ts
import type { GuestOs, VmCard } from "@/lib/types";

export type VmOsFilter = "all" | "windows" | "linux" | "freebsd";

export const VM_OS_FILTERS = ["all", "windows", "linux", "freebsd"] as const satisfies readonly VmOsFilter[];

export type VmFilters = { query: string; os: VmOsFilter };

export const DEFAULT_VM_FILTERS: VmFilters = { query: "", os: "all" };

const LINUX_FAMILY: ReadonlySet<GuestOs> = new Set<GuestOs>([
  "ubuntu",
  "debian",
  "fedora",
  "centos",
  "rhel",
  "arch",
  "suse",
  "alpine",
  "kali",
  "linux",
  "raspberrypi",
]);

export function osFamilyOf(guestOs: GuestOs): "windows" | "linux" | "freebsd" | "other" {
  if (guestOs === "windows") return "windows";
  if (guestOs === "freebsd") return "freebsd";
  if (LINUX_FAMILY.has(guestOs)) return "linux";
  return "other";
}

export function hasActiveFilters(filters: VmFilters): boolean {
  return filters.query.trim() !== "" || filters.os !== "all";
}

export function filterVms<T extends Pick<VmCard, "name" | "guestOs" | "description">>(
  vms: T[],
  filters: VmFilters,
): T[] {
  const query = filters.query.trim().toLowerCase();
  return vms.filter((vm) => {
    if (filters.os !== "all" && osFamilyOf(vm.guestOs) !== filters.os) return false;
    if (!query) return true;
    return (
      vm.name.toLowerCase().includes(query) ||
      (vm.description ?? "").toLowerCase().includes(query)
    );
  });
}
```

- [ ] **Step 4: Run test to verify it passes**

`cd web && bun run test -- tests/vm-filter.test.ts` → PASS

- [ ] **Step 5: Commit**

```bash
git add web/src/lib/vm-filter.ts web/tests/vm-filter.test.ts
git commit -m "feat(web): add VM search and OS filter helper"
```

---

### Task 3: `VmOsFilter` and `VmToolbar` components

**Files:**
- Create: `web/src/components/vm-os-filter.tsx`, `web/src/components/vm-toolbar.tsx`
- Test: `web/tests/vm-toolbar.test.tsx`

**Interfaces:**
- Consumes: `VmOsFilter`, `VmFilters`, `hasActiveFilters`, `DEFAULT_VM_FILTERS` from `@/lib/vm-filter`; `VmViewToggle`; `VmListView`; `GuestOsIcon`.
- Produces:
  - `VmOsFilterControl({ value: VmOsFilter; onChange: (v: VmOsFilter) => void })` — button group, `role="group"` `aria-label="Filter by operating system"`, each button `aria-pressed`, accessible names `All OS`, `Windows`, `Linux`, `FreeBSD`; icons: All = Lucide `Layers`, Windows = `GuestOsIcon guestOs="windows"`, Linux = `GuestOsIcon guestOs="linux"`, FreeBSD = `GuestOsIcon guestOs="freebsd"`, icons sized `size-4`.
  - `VmToolbar({ filters: VmFilters; onFiltersChange: (f: VmFilters) => void; view: VmListView; onViewChange: (v: VmListView) => void; shown: number; total: number })`
    - Left: search `<input type="search">` with `aria-label="Search virtual machines"`, placeholder `Search by name or description`, a clear button (`aria-label="Clear search"`) visible only when query non-empty; then the OS filter.
    - Right (`ml-auto`): when `hasActiveFilters(filters)` show text `{shown} of {total}` and a `Clear filters` button that calls `onFiltersChange(DEFAULT_VM_FILTERS)`; then `VmViewToggle` at the far right.
    - Container: soft panel consistent with command bar (`rounded-2xl border bg-background/80 p-3 shadow-sm backdrop-blur`), wraps on small screens.

- [ ] **Step 1: Write the failing test**

```tsx
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, test, vi } from "vitest";

import { VmToolbar } from "../src/components/vm-toolbar";
import { DEFAULT_VM_FILTERS } from "../src/lib/vm-filter";

afterEach(cleanup);

function setup(overrides: Partial<React.ComponentProps<typeof VmToolbar>> = {}) {
  const props = {
    filters: DEFAULT_VM_FILTERS,
    onFiltersChange: vi.fn(),
    view: "cards" as const,
    onViewChange: vi.fn(),
    shown: 4,
    total: 4,
    ...overrides,
  };
  render(<VmToolbar {...props} />);
  return props;
}

describe("VmToolbar", () => {
  test("renders search, OS filter, and the view toggle", () => {
    setup();
    expect(screen.getByRole("searchbox", { name: /search virtual machines/i })).toBeInTheDocument();
    for (const name of [/all os/i, /windows/i, /linux/i, /freebsd/i]) {
      expect(screen.getByRole("button", { name })).toBeInTheDocument();
    }
    expect(screen.getByRole("button", { name: /cards view/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /list view/i })).toBeInTheDocument();
  });

  test("typing calls onFiltersChange with the query", async () => {
    const user = userEvent.setup();
    const props = setup();
    await user.type(screen.getByRole("searchbox"), "p");
    expect(props.onFiltersChange).toHaveBeenLastCalledWith({ query: "p", os: "all" });
  });

  test("selecting an OS calls onFiltersChange and marks it pressed", async () => {
    const user = userEvent.setup();
    const props = setup({ filters: { query: "", os: "linux" } });
    expect(screen.getByRole("button", { name: /^linux$/i })).toHaveAttribute("aria-pressed", "true");
    await user.click(screen.getByRole("button", { name: /windows/i }));
    expect(props.onFiltersChange).toHaveBeenCalledWith({ query: "", os: "windows" });
  });

  test("shows N of M and Clear filters only when filters are active", async () => {
    const user = userEvent.setup();
    const props = setup({ filters: { query: "x", os: "all" }, shown: 1, total: 4 });
    expect(screen.getByText("1 of 4")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /clear filters/i }));
    expect(props.onFiltersChange).toHaveBeenCalledWith({ query: "", os: "all" });
  });

  test("hides count and clear when no filters are active", () => {
    setup();
    expect(screen.queryByText(/ of /)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /clear filters/i })).not.toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run to verify it fails**

`cd web && bun run test -- tests/vm-toolbar.test.tsx` → FAIL

- [ ] **Step 3: Implement** both components per the Interfaces block above, reusing `Button` and the segmented styling pattern from `vm-view-toggle.tsx`.

- [ ] **Step 4: Run test + full web suite → PASS**

- [ ] **Step 5: Commit**

```bash
git add web/src/components/vm-os-filter.tsx web/src/components/vm-toolbar.tsx web/tests/vm-toolbar.test.tsx
git commit -m "feat(web): add VM search toolbar with OS filter"
```

---

### Task 4: Wire dashboard; move toggle out of header

**Files:**
- Modify: `web/src/components/vm-command-bar.tsx`, `web/src/pages/dashboard.tsx`
- Modify: `web/tests/vm-command-bar.test.tsx`, `web/tests/dashboard-view-modes.test.tsx`
- Create: `web/tests/dashboard-search-filter.test.tsx`

**Interfaces:**
- Consumes: `VmToolbar`, `filterVms`, `hasActiveFilters`, `DEFAULT_VM_FILTERS`, `VmFilters`.
- `VmCommandBar` props become `{ title?: string; vms: VmCard[] }` (no `view` / `onViewChange`, no `VmViewToggle`).
- Dashboard: `const [filters, setFilters] = useState<VmFilters>(DEFAULT_VM_FILTERS)`; `const visibleVms = filterVms(vms, filters)`.
  - Header `VmCommandBar vms={vms}` always gets the full list (totals unfiltered).
  - Render `<VmToolbar filters onFiltersChange={setFilters} view onViewChange={setView} shown={visibleVms.length} total={vms.length} />` between the header and the list whenever `vms.length > 0`; when `vms.length === 0` keep the existing "No virtual machines yet" empty state and ALSO still render the toolbar so the view toggle remains reachable (shown=0 total=0).
  - If `vms.length > 0 && visibleVms.length === 0`: render a dashed empty panel with heading `No VMs match your filters` and a `Clear filters` button that resets filters; do not render `vm-cards` / `vm-list`.
  - Otherwise render cards/list from `visibleVms` exactly as today.

- [ ] **Step 1: Update/write failing tests**

`vm-command-bar.test.tsx`: drop the view props; keep zero-count assertions; assert the view toggle buttons are NOT in the document (`queryByRole("button", { name: /cards view/i })` null).

`dashboard-view-modes.test.tsx`: keep behavior (toggle still found by role, still works); update mock VMs with descriptions if needed (not required).

New `dashboard-search-filter.test.tsx` (copy the mock/render scaffolding from `dashboard-view-modes.test.tsx`) with three VMs: `alpha-vm` (ubuntu, description "Plex media box"), `beta-vm` (windows, no description), `gamma` (freebsd, "Firewall"):

- typing `plex` shows only `alpha-vm`; header still shows `3 total`; `1 of 3` visible
- typing `fire` matches description of `gamma`
- clicking the Windows OS button shows only `beta-vm`
- query `plex` + Windows → `No VMs match your filters`; clicking `Clear filters` restores all three
- toggle is inside the toolbar: `screen.getByRole("group", { name: /vm list layout/i })` is contained within the element that also contains the searchbox (e.g. both share `closest("[data-testid='vm-toolbar']")` — add `data-testid="vm-toolbar"` to the `VmToolbar` root)

- [ ] **Step 2: Run to verify failure** — new tests fail; command-bar test fails on the removed toggle.

- [ ] **Step 3: Implement** the wiring and `VmCommandBar` change above; add `data-testid="vm-toolbar"` to `VmToolbar` root if not already present.

- [ ] **Step 4: Full verification**

```bash
cd web && bun run test && bun run typecheck
cd ../server && bun test
```

All PASS.

- [ ] **Step 5: Commit**

```bash
git add web/src/components/vm-command-bar.tsx web/src/components/vm-toolbar.tsx web/src/pages/dashboard.tsx web/tests
git commit -m "feat(web): add dashboard search and OS filter; move view toggle to toolbar"
```

---

## Spec coverage (self-review)

| Spec item | Task |
|-----------|------|
| Description in API + subtitle | 1 |
| Text search name + description, OS bucketing, combine | 2 |
| OS filter control with icons, N of M, Clear | 3 |
| Toggle top right of toolbar, removed from header | 3, 4 |
| Header totals unfiltered | 4 |
| No-match empty state vs no-VMs state | 4 |
| Tests per spec | 1–4 |

No placeholders; names consistent (`VmFilters`, `VmOsFilter`, `filterVms`, `VmToolbar`).
