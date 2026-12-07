# VM Search, OS Filter, and Toolbar Toggle — Design Spec

**Date:** 2026-12-05  
**Status:** Approved  
**Surface:** Dashboard (`/`)

## Goal

Add a toolbar above the VM list with text search and an OS filter, and move the Cards/List toggle to the top right of that toolbar (out of the header).

## Decisions (locked)

| Topic | Choice |
|--------|--------|
| Toggle placement | Top right of the toolbar directly above the VM cards/list; removed from `VmCommandBar` |
| Text search | Case-insensitive substring match against VM `name` and `description` |
| OS filter | `All` · `Windows` · `Linux` · `FreeBSD` (single select, default All), with icons |
| OS bucketing | `windows` → Windows; `freebsd` → FreeBSD; `ubuntu`, `debian`, `fedora`, `centos`, `rhel`, `arch`, `suse`, `alpine`, `kali`, `linux`, `raspberrypi` → Linux; `macos`, `android`, `unknown` → only visible under All |
| Combine | Text AND OS |
| Persistence | None for filters; view mode persistence unchanged |
| Header counts | `VmCommandBar` summary stays totals of all VMs |
| Filter feedback | When any filter is active show `N of M` and a Clear filters action |
| Empty results | "No VMs match your filters" state with Clear filters (distinct from "No virtual machines yet") |
| Description | Server returns `description` on each VM card payload; cards and list rows show it as a muted one-line subtitle when non-empty |

## Out of scope

- Sorting, state filter, saved filters, URL query params
- Server-side search
- Changes to create wizard or settings

## Architecture

```
DashboardPage
  ├── VmCommandBar            (title, totals, Create VM, Settings) — no toggle
  ├── VmToolbar               (search input, OS filter, count + clear, VmViewToggle at right)
  ├── filterVms(vms, filters) (pure helper)
  └── VmCardView | VmListRow  (show description subtitle)
```

### Modules

| Piece | Responsibility |
|--------|----------------|
| `web/src/lib/vm-filter.ts` | `VmOsFilter`, `osFamilyOf(guestOs)`, `filterVms` |
| `web/src/components/vm-os-filter.tsx` | Segmented OS filter with icons |
| `web/src/components/vm-toolbar.tsx` | Search + OS filter + count/clear + view toggle (right) |
| `server vm-service.ts` | Add `description` to `VmCard` / `listVms` |
| `web types.ts` | `VmCard.description?: string` |

## Testing

- `filterVms`: name match, description match, case-insensitivity, each OS bucket, combined, empty query returns all
- Server: `listVms` includes `description`
- Toolbar: toggle is inside toolbar; typing calls onChange
- Dashboard: typing filters visible VMs; OS filter filters; no-match state with Clear; header counts unchanged by filters
- Command bar no longer renders the view toggle
