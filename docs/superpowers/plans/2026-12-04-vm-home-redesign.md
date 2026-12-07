# VM Home Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Redesign the dashboard into a soft light ops console with an integrated command bar (summary counts + Cards/List toggle), metric-tile cards and chip-row list, remove Compact, and fix memory shown as `0 MiB`.

**Architecture:** Client redesign of `DashboardPage` plus shared presentational pieces (`VmCommandBar`, restyled `VmCardView` / `VmListRow`). One server fix: `listVms` must normalize TrueNAS `memory` (MiB) to bytes using the same rule as create. Drop `compact` from view persistence.

**Tech Stack:** React 19, Vite, TanStack Query, Lucide, Tailwind + shadcn, Vitest / Testing Library, Bun server tests. Spec: `docs/superpowers/specs/2026-12-04-vm-home-redesign-design.md`.

## Global Constraints

- Soft light ops console; integrated frosted command bar with total / running / stopped counts.
- Views: `cards` | `list` only — remove Compact; stored `compact` → `cards`.
- Cards = metric tiles + status dot; List = mini metric chips in a row.
- Power actions + confirm dialogs unchanged in behavior.
- TrueNAS `memory` is MiB; list mapping must convert to bytes (create-path rule).
- Follow TDD: failing test → implement → pass → commit per task.
- Match existing `web/src` / `server/src` style.

---

## File Structure

```
server/src/truenas/
  memory.ts                 # CREATE: normalizeMemoryBytes (shared)
  vm-service.ts             # MODIFY: use normalizeMemoryBytes in listVms
  vm-create-service.ts      # MODIFY: import shared helper; delete local copy
server/tests/
  vm-service.test.ts        # MODIFY: memory MiB → bytes expectation
  vm-create-service.test.ts # keep green after import move

web/src/lib/
  vm-list-view.ts           # MODIFY: drop compact; migrate on parse
  vm-summary.ts             # CREATE: countRunning/Stopped helpers
web/src/components/
  vm-command-bar.tsx        # CREATE
  vm-view-toggle.tsx        # MODIFY: two options
  vm-card.tsx               # MODIFY: metric-tile restyle
  vm-list-row.tsx           # MODIFY: chip-row restyle
  vm-compact-card.tsx       # DELETE
web/src/pages/
  dashboard.tsx             # MODIFY: atmosphere + command bar; drop compact
web/tests/
  vm-list-view.test.ts      # MODIFY
  vm-view-toggle.test.tsx   # MODIFY
  vm-summary.test.ts        # CREATE
  vm-command-bar.test.tsx   # CREATE
  vm-card.test.tsx          # keep action tests; adjust queries if markup changes
  vm-list-layouts.test.tsx  # remove compact; keep list
  dashboard-view-modes.test.tsx  # two views + summary; drop compact
```

---

### Task 1: Normalize list VM memory (MiB → bytes)

**Files:**
- Create: `server/src/truenas/memory.ts`
- Modify: `server/src/truenas/vm-service.ts`
- Modify: `server/src/truenas/vm-create-service.ts` (replace local helper with import)
- Test: `server/tests/vm-service.test.ts`

**Interfaces:**
- Produces: `export function normalizeMemoryBytes(memory: number | undefined): number`
  - `null`/`undefined`/`<=0` → `0`
  - `memory < 1e9` → `memory * 1024 ** 2` (MiB)
  - else treat as already bytes

- [ ] **Step 1: Write the failing test**

In `server/tests/vm-service.test.ts`, extend the `listVms` mapping test (or add one) so a query row with `memory: 8192` yields `memoryBytes: 8192 * 1024 ** 2` (not `8192`).

```ts
test("listVms treats TrueNAS memory as MiB", async () => {
  const client = mockClient({
    "vm.query": () => [
      {
        id: 1,
        name: "media",
        vcpus: 4,
        memory: 8192,
        autostart: true,
        description: "ubuntu",
      },
    ],
    "vm.status": () => ({ state: "RUNNING", pid: 1, domain_state: "running" }),
  });
  const [vm] = await listVms(client);
  expect(vm.memoryBytes).toBe(8192 * 1024 ** 2);
});
```

(Adapt `mockClient` to the file’s existing helper.)

- [ ] **Step 2: Run test to verify it fails**

Run: `cd server && bun test tests/vm-service.test.ts`

Expected: FAIL — `memoryBytes` is `8192` (or equal assertion fails).

- [ ] **Step 3: Implement shared helper and wire listVms**

Create `server/src/truenas/memory.ts` with the create-path algorithm currently in `vm-create-service.ts` (`normalizeMemoryBytes`). Update `listVms` to set `memoryBytes: normalizeMemoryBytes(row.memory)`. Replace the local function in `vm-create-service.ts` with an import from `./memory`.

- [ ] **Step 4: Run tests**

Run: `cd server && bun test tests/vm-service.test.ts tests/vm-create-service.test.ts`

Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add server/src/truenas/memory.ts server/src/truenas/vm-service.ts server/src/truenas/vm-create-service.ts server/tests/vm-service.test.ts
git commit -m "fix(server): normalize VM list memory from MiB to bytes"
```

---

### Task 2: Drop Compact view mode

**Files:**
- Modify: `web/src/lib/vm-list-view.ts`
- Modify: `web/src/components/vm-view-toggle.tsx`
- Delete: `web/src/components/vm-compact-card.tsx`
- Modify: `web/tests/vm-list-view.test.ts`, `web/tests/vm-view-toggle.test.tsx`, `web/tests/vm-list-layouts.test.tsx`, `web/tests/dashboard-view-modes.test.tsx`
- Modify: `web/src/pages/dashboard.tsx` (remove compact branch if still present — otherwise Task 6)

**Interfaces:**
- Produces: `VmListView = "cards" | "list"`
- `parseVmListView`: `"compact"` → `"cards"`; invalid → `"cards"`
- `VM_LIST_VIEWS = ["cards", "list"]`
- Toggle OPTIONS: Cards + List only (drop `Rows3` / Compact)

- [ ] **Step 1: Write failing tests**

Update `vm-list-view.test.ts`:

```ts
test("maps legacy compact to cards", () => {
  expect(parseVmListView("compact")).toBe("cards");
});

test("rejects unknown values", () => {
  expect(parseVmListView("grid")).toBe("cards");
});
```

Update `vm-view-toggle.test.tsx`: assert **no** button named `/compact view/i`; still has Cards + List.

Remove Compact describes from `vm-list-layouts.test.tsx` and compact branches/cases from `dashboard-view-modes.test.tsx`.

- [ ] **Step 2: Run focused tests — expect failures / import errors for compact**

Run: `cd web && bun run test -- tests/vm-list-view.test.ts tests/vm-view-toggle.test.tsx`

- [ ] **Step 3: Implement**

Narrow types; migrate `compact` in `parseVmListView`; trim toggle; delete `vm-compact-card.tsx`; fix any remaining imports.

- [ ] **Step 4: Full web tests**

Run: `cd web && bun run test`

Expected: PASS (dashboard may still mention compact until Task 6 — remove those references in this task if they break the suite).

- [ ] **Step 5: Commit**

```bash
git add -u web/src/lib/vm-list-view.ts web/src/components/vm-view-toggle.tsx web/src/components/vm-compact-card.tsx web/src/pages/dashboard.tsx web/tests
git commit -m "feat(web): remove compact VM list view"
```

---

### Task 3: Summary helpers + `VmCommandBar`

**Files:**
- Create: `web/src/lib/vm-summary.ts`
- Create: `web/src/components/vm-command-bar.tsx`
- Test: `web/tests/vm-summary.test.ts`, `web/tests/vm-command-bar.test.tsx`

**Interfaces:**
- Produces:
  - `export function summarizeVms(vms: Pick<VmCard, "state">[]): { total: number; running: number; stopped: number }`
    - `running` = state === `"RUNNING"`
    - `stopped` = state === `"STOPPED"`
    - other states count only toward `total`
  - `VmCommandBar({ title?: string; vms: VmCard[]; view: VmListView; onViewChange: (v: VmListView) => void })`
    - Renders frosted bar: title default `"Virtual machines"`, summary text/counts, `VmViewToggle`, Create VM link (`/vms/new`), Settings link (`/settings`)

- [ ] **Step 1: Failing tests**

```ts
// vm-summary.test.ts
expect(summarizeVms([
  { state: "RUNNING" },
  { state: "STOPPED" },
  { state: "STOPPED" },
  { state: "SUSPENDED" },
])).toEqual({ total: 4, running: 1, stopped: 2 });
```

```tsx
// vm-command-bar.test.tsx — wrap MemoryRouter
render(
  <MemoryRouter>
    <VmCommandBar
      vms={[{ id: 1, name: "a", state: "RUNNING", vcpus: 1, memoryBytes: 1, autostart: false, guestOs: "ubuntu" }]}
      view="cards"
      onViewChange={vi.fn()}
    />
  </MemoryRouter>,
);
expect(screen.getByText(/1 running/i)).toBeInTheDocument();
expect(screen.getByRole("link", { name: /create vm/i })).toHaveAttribute("href", "/vms/new");
expect(screen.getByRole("button", { name: /cards view/i })).toHaveAttribute("aria-pressed", "true");
```

- [ ] **Step 2: Run — expect fail**

`cd web && bun run test -- tests/vm-summary.test.ts tests/vm-command-bar.test.tsx`

- [ ] **Step 3: Implement**

Soft frosted panel (`rounded-2xl border bg-background/80 backdrop-blur` or equivalent Tailwind already in project). Inline summary: `N total` · `N running` (emerald) · `N stopped` (rose/red). Embed existing `VmViewToggle`.

- [ ] **Step 4: Pass tests + commit**

```bash
git add web/src/lib/vm-summary.ts web/src/components/vm-command-bar.tsx web/tests/vm-summary.test.ts web/tests/vm-command-bar.test.tsx
git commit -m "feat(web): add VM home command bar with summary counts"
```

---

### Task 4: Restyle `VmCardView` (metric tiles)

**Files:**
- Modify: `web/src/components/vm-card.tsx`
- Modify: `web/tests/vm-card.test.tsx` only if selectors break

**Interfaces:**
- Props unchanged: `{ busy, onPoweroff, onRestart, onStart, vm }`
- Visual: status **dot** + accessible text for state; metric tiles for vCPU / memory / autostart; OS icon; same action rules

- [ ] **Step 1: Keep existing action tests; add one structure assertion**

```tsx
test("renders metric labels", () => {
  render(<VmCardView vm={{ ...base, state: "STOPPED" }} busy={false} onStart={vi.fn()} onRestart={vi.fn()} onPoweroff={vi.fn()} />);
  expect(screen.getByText(/vcpus?/i)).toBeInTheDocument();
  expect(screen.getByText(/memory|ram/i)).toBeInTheDocument();
});
```

- [ ] **Step 2: Run — may fail until markup matches**

- [ ] **Step 3: Restyle card**

Implement metric-tile layout per spec (soft surface, status dot, tile grid). Preserve Start/Restart/Power off rules and busy spinner. Prefer `humanizeMemory` / `stateLabels` from `@/lib/vm-display`. Include `sr-only` or visible text for state for a11y (dot alone is not enough).

- [ ] **Step 4: Pass `vm-card` tests + commit**

```bash
git commit -am "feat(web): restyle VM cards with metric tiles"
```

(Prefer explicit `git add` of touched files.)

---

### Task 5: Restyle `VmListRow` (metric chips)

**Files:**
- Modify: `web/src/components/vm-list-row.tsx`
- Modify: `web/tests/vm-list-layouts.test.tsx`

**Interfaces:**
- Same props as card; chip row for vCPU / memory / autostart; status dot; actions right; `flex-wrap`

- [ ] **Step 1: Extend list test**

Assert chip text like `4 vCPU` / memory humanized / autostart chip present for the running fixture.

- [ ] **Step 2: Fail → implement chip-row layout → pass**

- [ ] **Step 3: Commit**

```bash
git add web/src/components/vm-list-row.tsx web/tests/vm-list-layouts.test.tsx
git commit -m "feat(web): restyle VM list rows with metric chips"
```

---

### Task 6: Wire redesigned `DashboardPage`

**Files:**
- Modify: `web/src/pages/dashboard.tsx`
- Modify: `web/tests/dashboard-view-modes.test.tsx`
- Modify: `web/tests/create-vm-navigation.test.tsx` if header structure changes Create link location

**Interfaces:**
- Consumes: `VmCommandBar`, `useVmListView`, `VmCardView`, `VmListRow`
- Page: soft atmospheric background (`min-h-svh` + light gradient / muted wash)
- Replace old title/header cluster with `<VmCommandBar vms={vms} view={view} onViewChange={setView} />` (also when empty — pass `vms={[]}`)
- Containers: only `data-testid="vm-cards"` and `data-testid="vm-list"`
- Empty / loading / error copy can be lightly restyled; keep retry behavior

- [ ] **Step 1: Update dashboard tests**

- Assert command bar summary (e.g. running count) with mocked VMs  
- Toggle Cards ↔ List only  
- Power-off confirm still works on list  
- No compact testid / button  

- [ ] **Step 2: Run — fail**

- [ ] **Step 3: Wire page**

Remove duplicate Create/Settings/toggle from old header. Keep mutations/confirm dialogs identical.

- [ ] **Step 4: Full web + server smoke**

```bash
cd web && bun run test
cd ../server && bun test
```

Expected: all PASS

- [ ] **Step 5: Commit**

```bash
git add web/src/pages/dashboard.tsx web/tests/dashboard-view-modes.test.tsx web/tests/create-vm-navigation.test.tsx
git commit -m "feat(web): wire soft ops console home dashboard"
```

---

## Spec coverage (self-review)

| Spec item | Task |
|-----------|------|
| Memory MiB → bytes | 1 |
| Drop Compact + migrate | 2 |
| Command bar + summary counts | 3, 6 |
| Metric-tile cards | 4 |
| Chip-row list | 5 |
| Page atmosphere + empty states | 6 |
| Power actions unchanged | 4–6 (preserve handlers) |
| Tests listed in spec | 1–6 |

No placeholders; types consistent (`VmListView` without `compact` after Task 2).
