# VM List View Modes — Design Spec

**Date:** 2026-12-04  
**Status:** Approved for planning  
**Surface:** Dashboard VM list (`/`)

## Goal

Let users switch how VMs are displayed on the dashboard among three layouts — **Cards**, **List**, and **Compact** — via a segmented icon toggle. Remember the choice in `localStorage`.

## Decisions (locked)

| Topic | Choice |
|--------|--------|
| Views | Cards + List + Compact (dense grid) |
| Control | Segmented icon toggle in the dashboard header |
| Persistence | `localStorage` key `vm-list-view` |
| Default | `cards` when missing or invalid |
| Architecture | Shared action wiring on dashboard; three presentational layouts |
| API | No server or TrueNAS changes |

## Out of scope

- Multi-select VMs / bulk actions
- Sorting, filtering, or search
- Server-stored preference
- Create-wizard or settings changes
- Soft stop / suspend / resume or other power-action changes

## UX

### View toggle

- Placed in the dashboard header alongside **Create VM** / **Settings**.
- Three icon buttons side-by-side; active mode uses a clear pressed/selected style.
- Each button has an accessible name (`aria-label`): “Cards view”, “List view”, “Compact view”.
- Active button uses `aria-pressed="true"`.
- Visible whenever the dashboard header is shown (including empty list).

### Layouts

| Mode | Id | Layout |
|------|-----|--------|
| Cards | `cards` | Existing responsive card grid (`sm:grid-cols-2`, `lg:grid-cols-3`) |
| List | `list` | Full-width rows: OS icon, name, state badge, vCPU / memory / autostart, actions on the right |
| Compact | `compact` | Denser cards, tighter padding, denser grid (`sm:grid-cols-3`, `lg:grid-cols-4`) |

All three expose the same fields and the same Start / Restart / Power off actions. Confirm dialogs and busy/pending behavior stay identical to today.

Loading, error, and empty states are unchanged aside from the header toggle remaining available.

## Architecture

Client-only feature.

```
DashboardPage
  ├── useVmListView()          // view + setView, localStorage
  ├── VmViewToggle             // segmented icon control
  ├── VmCardView / VmListRow / VmCompactCard
  └── existing mutations + ConfirmDialog
```

### Pieces

1. **`useVmListView`** (or equivalent small module under `web/src/`)
   - Type: `VmListView = "cards" | "list" | "compact"`
   - Read on mount; write on change
   - Invalid / missing → `"cards"`

2. **`VmViewToggle`**
   - Props: `value`, `onChange`
   - Lucide (or current icon set) icons, one per mode

3. **Layouts**
   - Keep current **`VmCardView`** for Cards
   - New **`VmListRow`** for List
   - New **`VmCompactCard`** for Compact (separate component preferred over overloading card density props unless a shared shell stays clearly simpler)

4. **Shared display helpers**
   - Extract memory formatting and state badge styling from `vm-card.tsx` into a small shared module (e.g. `vm-display.ts`) used by all layouts

5. **`DashboardPage`**
   - Continues to own queries, mutations, `pendingVmIds`, and confirmation
   - Renders the container + item component based on `view`

## Persistence

- Key: `vm-list-view`
- Values: `cards` | `list` | `compact`
- Scope: per browser / origin
- No migration beyond “unknown → cards”

## Testing

- Storage / hook: default, persist round-trip, invalid value → `cards`
- Toggle: selecting each mode updates selection UI
- Dashboard (mocked VMs): each mode renders the expected structure; one power action path still works

## Success criteria

- User can switch among Cards, List, and Compact with icon buttons
- Choice survives reload in the same browser
- Power actions behave the same in every view
- No backend changes required
