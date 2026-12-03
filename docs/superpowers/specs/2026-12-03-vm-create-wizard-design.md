# TrueNAS VM Create Wizard — Design Spec (Phase 1)

**Date:** 2026-12-03  
**Status:** Approved for planning  
**TrueNAS target:** SCALE 25.10 (JSON-RPC WebSocket API)  
**UI references:** DigitalOcean Droplet create (interaction patterns); TrueNAS Create VM wizard (field/API parity source)

## Goal

Evolve TrueNAS VM Manager from power-actions-only into a full create experience: a modern, multi-step VM creation wizard with DigitalOcean-like selection cards, backed by TrueNAS `vm.create`. Phase 1 also adds an ISO media directory to onboarding/settings so the wizard can list installers.

## Phasing

| Phase | Scope |
|-------|--------|
| **1 (this spec)** | Create wizard, ISO media path config, lookup APIs, optional start-after-create |
| **2 (later)** | Edit VM + delete VM |
| **3 (later)** | Broader dashboard / app UI refresh around full lifecycle |

Power actions (start / restart / poweroff) remain as implemented today.

## Decisions (locked)

| Topic | Choice |
|--------|--------|
| Scope | Phase 1: create + media path only |
| Wizard chrome | Multi-step (Next/Back) with modern DO-like controls inside each step |
| Entry | Dashboard **Create VM** → full-page `/vms/new` |
| Architecture | High-level create DTO + lookup APIs; server maps to TrueNAS (Approach 2) |
| Disks | Create **new** disk image only (zvol location + size + AHCI/VirtIO) |
| Installation media | List `.iso` from configured TrueNAS path, or **Skip**; no upload in Phase 1 |
| Field density | Essentials first; Advanced toggle for clock, boot, Secure Boot, TPM, Hyper-V, shutdown timeout, display bind. Display password stays on Basics whenever display is enabled |
| CPU & memory | Curated plan cards + **Custom** (full topology) |
| GPU | Optional step; list isolated GPUs; default skip |
| After create | Checkbox **Start VM after creation**, **default ON** |
| Media path for existing users | Onboarding + Settings field; path optional to save. Selecting an ISO requires a configured path; Skip always allowed. Entire create wizard is not blocked if path unset |
| Draft persistence | None — in-memory only; Cancel discards |

## Out of scope (Phase 1)

- Edit / delete / clone VM
- Soft stop (`vm.stop`), suspend / resume
- Existing zvol or import disk image
- ISO upload through this app
- Multiple disks / NICs at create time
- Console / embedded VNC viewer
- Server-side wizard draft persistence
- Full visual redesign of dashboard cards (beyond Create CTA / empty-state copy)

## Architecture

```
Browser (React)
  → Bun REST API (session cookie)
    → TrueNAS WebSocket JSON-RPC
         vm.create / vm.start / vm.query / …
         interface.query, pool.dataset.query, filesystem.listdir, …
```

Same trust model as today: browser never holds the TrueNAS API key; server owns WebSocket calls.

### Create orchestration (server)

1. Validate `CreateVmRequest` (required fields, path constraints, display password rules).
2. Map to TrueNAS `vm.create` payload including `devices`:
   - `DISK` with `create_zvol: true`, volume name/size, mode
   - `NIC` with adapter type + attach interface
   - optional `CDROM` when ISO selected
   - optional `DISPLAY` when display enabled
   - optional `PCI` when GPU selected
3. Call `vm.create`.
4. If `startAfterCreate`, call `vm.start`.
5. Return created VM card DTO (same shape as list cards, plus any useful ids).

Partial failure: if create succeeds and start fails, return success for create with a distinct error/warning code so the UI can say “VM created but failed to start” and still navigate to the dashboard.

## Config

Extend encrypted `TrueNasConfig`:

```ts
type TrueNasConfig = {
  host: string;
  apiKey: string;
  username?: string; // legacy
  isoMediaPath?: string; // e.g. "/mnt/tank/isos"
};
```

- Missing `isoMediaPath` on older blobs = unset (backward compatible).
- Path is not secret; may appear in settings/status DTOs.
- Validate on save by listing the directory (or equivalent exists check) via TrueNAS.

**Onboarding:** host + API key + optional ISO media path.  
**Settings:** edit ISO path without rotating the API key.

## REST API

Existing auth and power routes unchanged.

| Method | Path | Auth | Purpose |
|--------|------|------|---------|
| `GET` | `/api/vms/options` | session + onboarded | Wizard lookups bundle |
| `POST` | `/api/vms` | session + onboarded | Create VM from high-level DTO |
| `PATCH` | `/api/truenas/settings` | session + onboarded | Update `isoMediaPath` without re-entering the API key |
| `GET` | `/api/status` | optional | Extend with `isoMediaPathConfigured: boolean` and `isoMediaPath: string \| null` |

### `GET /api/vms/options` (illustrative)

```ts
type VmCreateOptions = {
  nics: { name: string; type?: string }[];
  datasets: { id: string; name: string }[]; // valid zvol parents
  availableMemoryBytes: number;
  cpuModels: string[];
  gpus: { pci: string; label: string }[];
  isos: { path: string; name: string }[]; // empty if path unset
  isoMediaPath: string | null;
  displayBindChoices: string[];
};
```

Implementation may fan out to TrueNAS methods such as:

- `interface.query`
- `pool.dataset.query` (filter suitable parents)
- `vm.get_available_memory`
- `vm.cpu_model_choices`
- GPU / PCI choices (TrueNAS VM GPU isolation APIs as used by SCALE UI)
- `filesystem.listdir` on `isoMediaPath`, filter `*.iso` / `*.ISO`
- Display bind IP choices (existing TrueNAS helpers used by UI)

### `POST /api/vms` body

```ts
type CreateVmRequest = {
  name: string;
  description?: string;
  guestOs: "windows" | "linux" | "freebsd";

  // CPU: either a known plan id or custom topology
  cpu:
    | { planId: string }
    | {
        vcpus: number;
        cores: number;
        threads: number;
        memoryMiB: number;
        minMemoryMiB?: number | null;
        cpuMode?: "CUSTOM" | "HOST-MODEL" | "HOST-PASSTHROUGH";
        cpuModel?: string | null;
      };

  disk: {
    dataset: string; // zvol location parent
    sizeGiB: number;
    mode: "AHCI" | "VIRTIO";
  };

  network: {
    nic: string;
    adapterType: "E1000" | "VIRTIO";
  };

  media: { isoPath: string | null };

  gpu: { pciSlot: string | null };

  advanced: {
    time: "LOCAL" | "UTC";
    bootloader: "UEFI" | "UEFI_CSM";
    enableSecureBoot: boolean;
    trustedPlatformModule: boolean;
    hypervEnlightenments: boolean; // meaningful for Windows
    shutdownTimeout: number; // seconds, TrueNAS 5–300
    autostart: boolean;
    display: null | {
      bind: string;
      password: string; // TrueNAS limit: 8 characters
    };
  };

  startAfterCreate: boolean;
};
```

**Defaults (when Advanced collapsed / unset in UI):**

| Field | Default |
|-------|---------|
| time | `LOCAL` |
| bootloader | `UEFI` |
| enableSecureBoot | `false` |
| trustedPlatformModule | `false` |
| hypervEnlightenments | `true` if Windows else `false` |
| shutdownTimeout | `90` |
| autostart | `true` |
| display | enabled by default; Basics always collects password when enabled (required, max 8 chars); bind defaults to `0.0.0.0` under Advanced |
| disk.mode | `AHCI` for Windows, `VIRTIO` for Linux/FreeBSD |
| network.adapterType | `E1000` for Windows, `VIRTIO` for Linux/FreeBSD |
| startAfterCreate | `true` |

Plan catalog (server or shared constants): small curated set such as 1/1 GiB, 1/2 GiB, 2/2 GiB, 2/4 GiB, 4/8 GiB — exact numbers finalized in implementation; Custom always available. Plans expand to fixed `vcpus=N, cores=1, threads=1, memoryMiB=…` unless defined otherwise.

### TrueNAS methods (Phase 1)

| Need | API |
|------|-----|
| Create | `vm.create` |
| Start after create | `vm.start` |
| List (existing) | `vm.query` + `vm.status` |
| NICs | `interface.query` |
| Datasets | `pool.dataset.query` |
| ISO list | `filesystem.listdir` |
| Memory headroom | `vm.get_available_memory` |
| CPU models | `vm.cpu_model_choices` |
| GPUs | Resolve during implementation from 25.10 docs (SCALE VM GPU isolation / PCI passthrough choices); expose as `{ pci, label }[]` in options |

API key roles: at least `VM_READ` and `VM_WRITE`; media listing may require filesystem read roles — document required roles in README when implementing.

Reference: [TrueNAS API 25.10](https://api.truenas.com/v25.10/), especially `vm.create`, `vm.update`, `vm.delete`, `vm.device.*`.

## Wizard UX

### Steps

1. **Basics** — Name*, description, guest OS cards (Windows | Linux | FreeBSD), Enable Display (default on) + password* when enabled, start on boot. Advanced: system clock, boot method, Secure Boot, TPM, Hyper-V (Windows), shutdown timeout, display bind.
2. **CPU & Memory** — Plan cards + Custom; show available host memory.
3. **Disk** — New disk only: dataset*, size*, disk type.
4. **Network** — Attach NIC*, adapter type.
5. **Installation media** — ISO cards from configured path, or Skip. If path unset: message + link to Settings (user may still Skip).
6. **GPU** — Optional isolated GPU list; default none.
7. **Confirm** — Summary + Start-after-create checkbox (default ON) → Create.

### Chrome

- Full page at `/vms/new` with step progress indicator.
- Next gated by per-step validation; Back preserves draft.
- Cancel → dashboard; draft discarded.
- Selection language: large clickable cards / rows, clear selected border, radios — inspired by DigitalOcean, not dense TrueNAS forms.

### Dashboard changes (minimal)

- Primary **Create VM** button.
- Empty state: encourage create in-app (not “create in TrueNAS”).

## Frontend structure

```
web/src/pages/create-vm.tsx
web/src/components/create-vm/
  basics-step.tsx
  cpu-memory-step.tsx
  disk-step.tsx
  network-step.tsx
  media-step.tsx
  gpu-step.tsx
  confirm-step.tsx
  selection-card.tsx   # shared
  plan-row.tsx         # shared
```

- TanStack Query: load options; mutate create.
- Route registered in `App.tsx` behind existing unlocked + onboarded guards.

## Error handling

| Case | Behavior |
|------|----------|
| Step validation | Block Next; inline field errors |
| Options fetch fail | Full-page error on wizard + Retry |
| Create rejected by TrueNAS | Stay on Confirm; inline alert + toast |
| Create OK, start fail | Toast/warning; navigate to dashboard; VM listed stopped |
| Insufficient memory on start | Existing `INSUFFICIENT_MEMORY` mapping |
| Bad / missing ISO path on create when ISO selected | `400` with clear message |
| Session expired | Existing `401` → unlock |

Never echo API key or raw stack traces to the client.

## Testing

**Server**

- DTO → `vm.create` mapping (Windows vs Linux defaults; with/without CDROM, DISPLAY, PCI).
- ISO listing filters; unset path → empty `isos`.
- `POST /api/vms` success, validation errors, create-ok/start-fail.
- Config round-trip for `isoMediaPath`; older configs without the field still load.

**Web**

- Basics gating (name + OS required).
- Media: list vs skip; unset path guidance.
- Confirm default `startAfterCreate === true` and payload shape.
- Dashboard Create navigates to `/vms/new`.

**Manual smoke**

1. Onboard with ISO path.
2. Create Linux VM with ISO + default start.
3. Confirm running on dashboard.
4. Create without media (Skip); VM exists stopped or running per checkbox.

## Success criteria

1. User can set ISO media path during onboarding or in Settings.
2. User can open a modern multi-step create wizard from the dashboard.
3. User can create a VM with new disk, NIC, optional ISO, optional GPU, and sensible OS defaults.
4. Start-after-create defaults on and can be turned off.
5. Existing list + power actions keep working; older TrueNAS configs without `isoMediaPath` remain valid.
6. API key never appears in frontend storage or API responses.

## Follow-ups (not this spec)

- Phase 2: edit + delete (including device management parity where needed).
- Phase 3: dashboard redesign for full lifecycle.
- Later: ISO upload, existing/import disks, soft stop, console.
