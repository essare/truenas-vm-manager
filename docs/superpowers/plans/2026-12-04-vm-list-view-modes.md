# VM List View Modes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a segmented icon toggle on the dashboard so users can switch VM display among Cards, List, and Compact layouts, with the choice persisted in `localStorage`.

**Architecture:** Client-only. A small `useVmListView` hook owns persistence; `VmViewToggle` is the control; three presentational layouts share display helpers and the same action callbacks already owned by `DashboardPage`. No server/API changes.

**Tech Stack:** React 19, Vite, TanStack Query (unchanged), Lucide icons, Tailwind + existing shadcn `Button`, Vitest + Testing Library. Spec: `docs/superpowers/specs/2026-12-04-vm-list-view-modes-design.md`.

## Global Constraints

- Views: `cards` | `list` | `compact` only.
- Persist under `localStorage` key `vm-list-view`; invalid/missing → `cards`.
- Segmented icon toggle in dashboard header; `aria-label` + `aria-pressed` on each button.
- Same Start / Restart / Power off + confirm behavior in every view.
- No API, TrueNAS, create-wizard, or bulk-select work.
- Follow TDD: failing test → implement → pass → commit per task.
- Match existing `web/src` style (`@/` imports, Vitest, Testing Library).

---

## File Structure

```
web/src/lib/
  vm-display.ts              # CREATE: humanizeMemory, stateLabels, stateBadgeClass
  vm-list-view.ts            # CREATE: VmListView type, STORAGE_KEY, parse/read/write helpers
web/src/hooks/
  use-vm-list-view.ts        # CREATE: useVmListView hook
web/src/components/
  vm-view-toggle.tsx         # CREATE: segmented icon control
  vm-card.tsx                # MODIFY: import shared display helpers
  vm-list-row.tsx            # CREATE: list layout row
  vm-compact-card.tsx        # CREATE: dense card layout
web/src/pages/
  dashboard.tsx              # MODIFY: toggle + switch layouts by view
web/tests/
  vm-list-view.test.ts       # CREATE: parse/persist helpers
  vm-view-toggle.test.tsx    # CREATE: toggle selection UI
  vm-list-layouts.test.tsx   # CREATE: list + compact render + actions
  dashboard-view-modes.test.tsx  # CREATE: dashboard wires views (mocked useVms)
```

---

### Task 1: Shared VM display helpers

**Files:**
- Create: `web/src/lib/vm-display.ts`
- Modify: `web/src/components/vm-card.tsx`
- Test: `web/tests/vm-display.test.ts`

**Interfaces:**
- Produces:
  - `stateLabels: Record<string, string>`
  - `humanizeMemory(memoryBytes: number): string`
  - `stateBadgeClass(state: string): string | undefined`

- [ ] **Step 1: Write the failing test**

Create `web/tests/vm-display.test.ts`:

```ts
import { describe, expect, test } from "vitest";

import {
  humanizeMemory,
  stateBadgeClass,
  stateLabels,
} from "../src/lib/vm-display";

describe("vm-display", () => {
  test("humanizeMemory uses GiB for large values", () => {
    expect(humanizeMemory(4 * 1024 ** 3)).toBe("4 GiB");
  });

  test("humanizeMemory uses MiB below 1 GiB", () => {
    expect(humanizeMemory(512 * 1024 ** 2)).toBe("512 MiB");
  });

  test("stateLabels covers RUNNING/STOPPED/SUSPENDED", () => {
    expect(stateLabels.RUNNING).toBe("Running");
    expect(stateLabels.STOPPED).toBe("Powered off");
    expect(stateLabels.SUSPENDED).toBe("Suspended");
  });

  test("stateBadgeClass returns emerald for RUNNING and red for STOPPED", () => {
    expect(stateBadgeClass("RUNNING")).toContain("emerald");
    expect(stateBadgeClass("STOPPED")).toContain("red");
    expect(stateBadgeClass("SUSPENDED")).toBeUndefined();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd web && bun run test -- tests/vm-display.test.ts`

Expected: FAIL (module not found / export missing)

- [ ] **Step 3: Write minimal implementation**

Create `web/src/lib/vm-display.ts` by moving the helpers currently inlined in `vm-card.tsx`:

```ts
export const stateLabels: Record<string, string> = {
  RUNNING: "Running",
  STOPPED: "Powered off",
  SUSPENDED: "Suspended",
};

export function humanizeMemory(memoryBytes: number) {
  const gib = 1024 ** 3;
  const value =
    memoryBytes >= gib ? memoryBytes / gib : memoryBytes / 1024 ** 2;
  const unit = memoryBytes >= gib ? "GiB" : "MiB";
  return `${Number(value.toFixed(1))} ${unit}`;
}

export function stateBadgeClass(state: string) {
  if (state === "RUNNING") {
    return "border-transparent bg-emerald-600 text-white hover:bg-emerald-600";
  }
  if (state === "STOPPED") {
    return "border-transparent bg-red-600 text-white hover:bg-red-600";
  }
  return undefined;
}
```

Update `web/src/components/vm-card.tsx` to import these three from `@/lib/vm-display` and delete the local copies. Keep behavior identical.

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd web && bun run test -- tests/vm-display.test.ts tests/vm-card.test.tsx`

Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add web/src/lib/vm-display.ts web/src/components/vm-card.tsx web/tests/vm-display.test.ts
git commit -m "refactor(web): extract shared VM display helpers"
```

---

### Task 2: Persist `vm-list-view` preference

**Files:**
- Create: `web/src/lib/vm-list-view.ts`
- Create: `web/src/hooks/use-vm-list-view.ts`
- Test: `web/tests/vm-list-view.test.ts`

**Interfaces:**
- Produces:
  - `export type VmListView = "cards" | "list" | "compact"`
  - `export const VM_LIST_VIEW_STORAGE_KEY = "vm-list-view"`
  - `export const VM_LIST_VIEWS: readonly VmListView[]`
  - `export function parseVmListView(raw: string | null): VmListView`
  - `export function readVmListView(): VmListView`
  - `export function writeVmListView(view: VmListView): void`
  - `export function useVmListView(): { view: VmListView; setView: (view: VmListView) => void }`

- [ ] **Step 1: Write the failing test**

Create `web/tests/vm-list-view.test.ts`:

```ts
import { cleanup, renderHook, act } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, test } from "vitest";

import {
  parseVmListView,
  readVmListView,
  writeVmListView,
  VM_LIST_VIEW_STORAGE_KEY,
} from "../src/lib/vm-list-view";
import { useVmListView } from "../src/hooks/use-vm-list-view";

afterEach(() => {
  cleanup();
  localStorage.clear();
});

beforeEach(() => {
  localStorage.clear();
});

describe("parseVmListView", () => {
  test("accepts cards, list, compact", () => {
    expect(parseVmListView("cards")).toBe("cards");
    expect(parseVmListView("list")).toBe("list");
    expect(parseVmListView("compact")).toBe("compact");
  });

  test("falls back to cards for invalid or null", () => {
    expect(parseVmListView(null)).toBe("cards");
    expect(parseVmListView("")).toBe("cards");
    expect(parseVmListView("grid")).toBe("cards");
  });
});

describe("read/writeVmListView", () => {
  test("round-trips through localStorage", () => {
    writeVmListView("list");
    expect(localStorage.getItem(VM_LIST_VIEW_STORAGE_KEY)).toBe("list");
    expect(readVmListView()).toBe("list");
  });
});

describe("useVmListView", () => {
  test("defaults to cards and persists on setView", () => {
    const { result } = renderHook(() => useVmListView());
    expect(result.current.view).toBe("cards");

    act(() => {
      result.current.setView("compact");
    });

    expect(result.current.view).toBe("compact");
    expect(localStorage.getItem(VM_LIST_VIEW_STORAGE_KEY)).toBe("compact");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd web && bun run test -- tests/vm-list-view.test.ts`

Expected: FAIL (modules missing)

- [ ] **Step 3: Write minimal implementation**

`web/src/lib/vm-list-view.ts`:

```ts
export type VmListView = "cards" | "list" | "compact";

export const VM_LIST_VIEW_STORAGE_KEY = "vm-list-view";

export const VM_LIST_VIEWS = ["cards", "list", "compact"] as const satisfies readonly VmListView[];

export function parseVmListView(raw: string | null): VmListView {
  if (raw === "cards" || raw === "list" || raw === "compact") return raw;
  return "cards";
}

export function readVmListView(): VmListView {
  try {
    return parseVmListView(localStorage.getItem(VM_LIST_VIEW_STORAGE_KEY));
  } catch {
    return "cards";
  }
}

export function writeVmListView(view: VmListView): void {
  try {
    localStorage.setItem(VM_LIST_VIEW_STORAGE_KEY, view);
  } catch {
    // ignore quota / private mode
  }
}
```

`web/src/hooks/use-vm-list-view.ts`:

```ts
import { useState } from "react";

import {
  readVmListView,
  writeVmListView,
  type VmListView,
} from "@/lib/vm-list-view";

export function useVmListView() {
  const [view, setViewState] = useState<VmListView>(() => readVmListView());

  function setView(next: VmListView) {
    writeVmListView(next);
    setViewState(next);
  }

  return { view, setView };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `cd web && bun run test -- tests/vm-list-view.test.ts`

Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add web/src/lib/vm-list-view.ts web/src/hooks/use-vm-list-view.ts web/tests/vm-list-view.test.ts
git commit -m "feat(web): persist dashboard VM list view preference"
```

---

### Task 3: `VmViewToggle` segmented control

**Files:**
- Create: `web/src/components/vm-view-toggle.tsx`
- Test: `web/tests/vm-view-toggle.test.tsx`

**Interfaces:**
- Consumes: `VmListView` from `@/lib/vm-list-view`
- Produces: `VmViewToggle({ value: VmListView; onChange: (view: VmListView) => void })`

- [ ] **Step 1: Write the failing test**

Create `web/tests/vm-view-toggle.test.tsx`:

```tsx
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, test, vi } from "vitest";

import { VmViewToggle } from "../src/components/vm-view-toggle";

afterEach(cleanup);

describe("VmViewToggle", () => {
  test("marks the active view pressed and calls onChange", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<VmViewToggle value="cards" onChange={onChange} />);

    const cards = screen.getByRole("button", { name: /cards view/i });
    const list = screen.getByRole("button", { name: /list view/i });
    const compact = screen.getByRole("button", { name: /compact view/i });

    expect(cards).toHaveAttribute("aria-pressed", "true");
    expect(list).toHaveAttribute("aria-pressed", "false");
    expect(compact).toHaveAttribute("aria-pressed", "false");

    await user.click(list);
    expect(onChange).toHaveBeenCalledWith("list");
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd web && bun run test -- tests/vm-view-toggle.test.tsx`

Expected: FAIL (component missing)

- [ ] **Step 3: Write minimal implementation**

`web/src/components/vm-view-toggle.tsx`:

```tsx
import { LayoutGrid, LayoutList, Rows3 } from "lucide-react";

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
  { id: "compact", label: "Compact view", Icon: Rows3 },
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
```

If `Rows3` is unavailable in the installed lucide version, use `Grid2X2` or `Grip` for Compact and keep the same `aria-label`.

- [ ] **Step 4: Run test to verify it passes**

Run: `cd web && bun run test -- tests/vm-view-toggle.test.tsx`

Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add web/src/components/vm-view-toggle.tsx web/tests/vm-view-toggle.test.tsx
git commit -m "feat(web): add segmented VM list view toggle"
```

---

### Task 4: List and Compact layout components

**Files:**
- Create: `web/src/components/vm-list-row.tsx`
- Create: `web/src/components/vm-compact-card.tsx`
- Test: `web/tests/vm-list-layouts.test.tsx`

**Interfaces:**
- Consumes: `VmCard` from `@/lib/types`; display helpers from `@/lib/vm-display`; `GuestOsIcon`
- Produces: same prop shape as `VmCardView`:
  - `{ busy: boolean; onPoweroff: () => void; onRestart: () => void; onStart: () => void; vm: VmCard }`

- [ ] **Step 1: Write the failing test**

Create `web/tests/vm-list-layouts.test.tsx`:

```tsx
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, test, vi } from "vitest";

import { VmCompactCard } from "../src/components/vm-compact-card";
import { VmListRow } from "../src/components/vm-list-row";

const base = {
  id: 1,
  name: "media",
  vcpus: 4,
  memoryBytes: 4 * 1024 ** 3,
  autostart: true,
  guestOs: "ubuntu" as const,
};

afterEach(cleanup);

describe("VmListRow", () => {
  test("running shows Restart and Power off with name", () => {
    render(
      <VmListRow
        vm={{ ...base, state: "RUNNING" }}
        busy={false}
        onStart={vi.fn()}
        onRestart={vi.fn()}
        onPoweroff={vi.fn()}
      />,
    );
    expect(screen.getByText("media")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /restart/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /power off/i })).toBeInTheDocument();
  });
});

describe("VmCompactCard", () => {
  test("stopped shows Start", () => {
    render(
      <VmCompactCard
        vm={{ ...base, state: "STOPPED" }}
        busy={false}
        onStart={vi.fn()}
        onRestart={vi.fn()}
        onPoweroff={vi.fn()}
      />,
    );
    expect(screen.getByRole("button", { name: /start/i })).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd web && bun run test -- tests/vm-list-layouts.test.tsx`

Expected: FAIL (components missing)

- [ ] **Step 3: Write minimal implementation**

`VmListRow`: horizontal row with border/rounded container; left cluster = `GuestOsIcon` + name + state `Badge`; middle = compact vCPU / memory / autostart text; right = action buttons matching `VmCardView` state rules (STOPPED → Start; RUNNING → Restart + Power off; SUSPENDED → Power off). Use `humanizeMemory`, `stateLabels`, `stateBadgeClass` from `@/lib/vm-display`. Show spinner on Start when `busy && STOPPED` like the card.

`VmCompactCard`: reuse Card primitives with tighter padding (`p-3` / smaller gaps), slightly smaller title, denser `dl` (single column or 2-col with less gap). Same actions and badges as card.

Keep props identical to `VmCardView` so the dashboard can map uniformly.

- [ ] **Step 4: Run tests to verify they pass**

Run: `cd web && bun run test -- tests/vm-list-layouts.test.tsx tests/vm-card.test.tsx`

Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add web/src/components/vm-list-row.tsx web/src/components/vm-compact-card.tsx web/tests/vm-list-layouts.test.tsx
git commit -m "feat(web): add list and compact VM layouts"
```

---

### Task 5: Wire dashboard view switching

**Files:**
- Modify: `web/src/pages/dashboard.tsx`
- Test: `web/tests/dashboard-view-modes.test.tsx`

**Interfaces:**
- Consumes: `useVmListView`, `VmViewToggle`, `VmCardView`, `VmListRow`, `VmCompactCard`

- [ ] **Step 1: Write the failing test**

Create `web/tests/dashboard-view-modes.test.tsx`. Mock `@/hooks/use-vms` to return two VMs; mock mutations if needed by stubbing `@/lib/api` power methods as no-ops. Prefer rendering `DashboardPage` inside `QueryClientProvider` + `MemoryRouter` (match `create-vm-navigation.test.tsx` patterns).

Assertions:

1. Toggle buttons are present.
2. Default cards container uses a grid (e.g. query for VM names; cards mode shows names).
3. Clicking **List view** then assert list rows exist (e.g. each VM name still visible; optional: container class / `role` if you add `data-view="list"` on the list container for stable queries — preferred: add `data-testid="vm-list"` / `vm-cards` / `vm-compact` on the three containers).
4. Clicking **Compact view** switches `data-testid` to `vm-compact`.
5. Preference: after selecting list, remount and expect list still active (`localStorage` already set by hook).

Suggested stable hooks in the page:

```tsx
<div data-testid="vm-cards" className="grid ...">...</div>
<div data-testid="vm-list" className="flex flex-col gap-2">...</div>
<div data-testid="vm-compact" className="grid ...">...</div>
```

Only one of these mounts at a time based on `view`.

- [ ] **Step 2: Run test to verify it fails**

Run: `cd web && bun run test -- tests/dashboard-view-modes.test.tsx`

Expected: FAIL (toggle / testids missing)

- [ ] **Step 3: Wire `DashboardPage`**

In `dashboard.tsx`:

1. `const { view, setView } = useVmListView();`
2. In the header flex next to Create VM / Settings, render `<VmViewToggle value={view} onChange={setView} />`.
3. Replace the single cards grid with a switch:

```tsx
{view === "cards" ? (
  <div data-testid="vm-cards" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
    {vms.map((vm) => (
      <VmCardView key={vm.id} /* existing props */ />
    ))}
  </div>
) : view === "list" ? (
  <div data-testid="vm-list" className="flex flex-col gap-2">
    {vms.map((vm) => (
      <VmListRow key={vm.id} /* same action props */ />
    ))}
  </div>
) : (
  <div
    data-testid="vm-compact"
    className="grid gap-3 sm:grid-cols-3 lg:grid-cols-4"
  >
    {vms.map((vm) => (
      <VmCompactCard key={vm.id} /* same action props */ />
    ))}
  </div>
)}
```

Keep empty-state branch unchanged (still show toggle in header). Do not change mutation / confirm dialog logic.

- [ ] **Step 4: Run full web tests**

Run: `cd web && bun run test`

Expected: all PASS

- [ ] **Step 5: Commit**

```bash
git add web/src/pages/dashboard.tsx web/tests/dashboard-view-modes.test.tsx
git commit -m "feat(web): switch dashboard VM layouts from view toggle"
```

---

## Spec coverage (self-review)

| Spec requirement | Task |
|------------------|------|
| Cards / List / Compact views | 4, 5 |
| Segmented icon toggle + a11y | 3, 5 |
| `localStorage` key `vm-list-view`, default cards | 2 |
| Shared actions / confirm unchanged | 5 (reuse existing handlers) |
| Shared display helpers | 1 |
| Tests for persist, toggle, layouts | 2–5 |
| No API changes | all tasks client-only |

No placeholders left in task steps.
