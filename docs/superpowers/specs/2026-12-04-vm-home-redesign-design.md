# VM Home Redesign — Design Spec

**Date:** 2026-12-04  
**Status:** Approved for planning  
**Surface:** Dashboard / home VM list (`/`)

## Goal

Redesign the home page into a soft light ops console: integrated command bar with summary counts, refined Cards and List layouts that share one visual language, and correct memory display. Drop Compact view.

## Decisions (locked)

| Topic | Choice |
|--------|--------|
| Visual tone | Soft light ops console (calm status colors; light atmospheric page background) |
| Shell | Integrated frosted command bar: title, summary counts, Cards\|List toggle, Create VM + Settings |
| Summary strip | Counts derived from current VM list: **total**, **running**, **stopped** (treat non-RUNNING non-STOPPED as neither running nor stopped; still counted in total) |
| Cards | Metric tiles + status dot; OS icon; name; bottom actions |
| List | Horizontal rows with the same mini metric chips + status dot |
| View modes | **Cards + List only** — remove Compact |
| Persistence | Keep `localStorage` key `vm-list-view`; valid values `cards` \| `list`; stored `compact` migrates to `cards` |
| Power actions | Unchanged behavior (Start / Restart / Power off + confirm dialogs) |
| Memory bug | TrueNAS `vm.query` `memory` is MiB; list mapping must convert to bytes (same rule as create path) so UI no longer shows `0 MiB` |

## Out of scope

- Create-wizard or Settings page restyle
- Dark mode theme
- Bulk select / bulk power actions
- Soft stop, suspend/resume, edit/delete VM
- New data fields beyond what cards already show (name, state, guest OS, vCPUs, memory, autostart)

## Visual system

- **Page:** Soft light gradient / muted wash (not flat gray slab); avoid purple-glow / cream-serif tropes.
- **Command bar:** One elevated frosted panel holding:
  - Title (“Virtual machines” or product-consistent label)
  - Inline summary: `N total` · `N running` · `N stopped` (running emerald, stopped rose/red, total neutral)
  - Segmented Cards / List icon toggle (`aria-label` / `aria-pressed`)
  - Primary **Create VM** + Settings link
- **Cards:** Soft surface; status as a small colored **dot** (not heavy badge blocks unless needed for a11y text); metric tiles for vCPU / RAM / autostart; OS icon; actions footer.
- **List rows:** Same chip/tile language as cards, laid out in a row; actions on the right; wraps cleanly on small screens.
- **Empty / loading / error:** Restyle to match the command-bar language; toggle remains available when empty.

## Architecture

Client-heavy redesign; one small server correctness fix for memory.

```
DashboardPage
  ├── VmCommandBar (summary + toggle + Create/Settings)
  ├── VmCardView | VmListRow
  └── existing mutations + ConfirmDialog
```

### Components / modules

| Piece | Change |
|--------|--------|
| `VmCommandBar` | **New** — integrated shell |
| `VmCardView` | Restyle to metric-tile language |
| `VmListRow` | Restyle to chip-row language |
| `VmCompactCard` | **Remove** |
| `VmViewToggle` | Two options only (Cards, List) |
| `vm-list-view` | Drop `compact`; migrate `compact` → `cards` on read |
| `listVms` / memory mapping | Convert MiB → bytes (reuse create-path normalization) |
| Dashboard tests | Update for two views + command bar counts; remove compact coverage |

### Memory fix

Today `listVms` sets `memoryBytes: row.memory ?? 0`, treating MiB as bytes → UI shows `0 MiB` after GiB formatting. Align with create path: values that look like MiB (e.g. below a byte threshold) multiply by `1024²`. Prefer extracting/sharing `normalizeMemoryBytes` used by create so list and create stay consistent.

## Testing

- Command bar renders summary counts for a mocked VM mix
- Toggle switches Cards ↔ List; `compact` in storage becomes `cards`
- Card and list still expose Start / Restart / Power off appropriately
- One power-action path still opens confirm (existing coverage)
- Server/unit: listed VM with `memory: 8192` (MiB) maps to ~8 GiB in API card payload / formatter

## Success criteria

- Home feels like one cohesive soft ops console (command bar + cards + list)
- Compact is gone without breaking saved preferences
- Memory shows real values for existing VMs
- Power actions unchanged in behavior
