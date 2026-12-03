# VM Create Wizard Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship Phase 1 — DigitalOcean-inspired multi-step VM create wizard plus ISO media path config — so users can create TrueNAS VMs from this app (not only start/restart/poweroff).

**Architecture:** Extend the Bun WebSocket proxy with a high-level `POST /api/vms` that maps a `CreateVmRequest` DTO to TrueNAS `vm.create` (+ optional `vm.start`), plus `GET /api/vms/options` for wizard pickers. Frontend adds `/vms/new` with a seven-step wizard; onboarding/settings gain `isoMediaPath`.

**Tech Stack:** Bun, TypeScript, Vite, React 19, React Router, TanStack Query, Tailwind + shadcn, Vitest / bun:test. Spec: `docs/superpowers/specs/2026-12-03-vm-create-wizard-design.md`. API: [TrueNAS 25.10](https://api.truenas.com/v25.10/) (`vm.create`, `vm.device.nic_attach_choices`, `filesystem.listdir`, `system.advanced.config` / `get_gpu_pci_choices`).

## Global Constraints

- Browser never stores or receives the TrueNAS API key in plaintext.
- Server owns all TrueNAS WebSocket calls via existing `withClient` / `VmCallClient` pattern.
- Error JSON: `{ error: { code: string, message: string } }`.
- Phase 1 only: create + media path; no edit/delete/upload/import disk.
- Display password max 8 characters (TrueNAS).
- `memory` in `vm.create` is MiB; disk `volume_size` is bytes.
- Follow TDD: failing test → implement → pass → commit per task.
- Prefer small focused files; match existing `server/src/truenas/*` and `web/src/*` style (manual validation on server, no new Zod dependency on server).

---

## File Structure

```
server/src/truenas/
  config-store.ts          # MODIFY: add isoMediaPath
  vm-plans.ts              # CREATE: curated CPU/memory plans
  vm-create-types.ts       # CREATE: CreateVmRequest + VmCreateOptions types
  vm-create-mapper.ts      # CREATE: DTO → vm.create payload
  vm-create-service.ts     # CREATE: createVm, listCreateOptions, listIsos
  vm-service.ts            # KEEP power actions; re-export create helpers if needed
server/src/routes/
  truenas-settings.ts      # CREATE: PATCH isoMediaPath
  truenas-connect.ts       # MODIFY: accept optional isoMediaPath on connect
  status.ts                # MODIFY: isoMediaPathConfigured + path
  vms.ts                   # MODIFY: options + create routes
server/src/router.ts       # MODIFY: wire new routes; allow PATCH in CORS
server/tests/
  config-store.test.ts     # CREATE or extend crypto/config tests
  vm-create-mapper.test.ts
  vm-create-service.test.ts
  routes-vms-create.test.ts
  routes-truenas-settings.test.ts

web/src/lib/
  types.ts                 # MODIFY: AppStatus, CreateVmRequest, options
  api.ts                   # MODIFY: createVm, getVmOptions, updateTrueNasSettings
  vm-draft.ts              # CREATE: wizard draft defaults + step validation
web/src/pages/
  create-vm.tsx            # CREATE
  onboarding.tsx           # MODIFY: iso path field
  settings.tsx             # MODIFY: iso path section
  dashboard.tsx            # MODIFY: Create VM CTA
web/src/components/create-vm/
  selection-card.tsx
  plan-row.tsx
  wizard-chrome.tsx
  basics-step.tsx
  cpu-memory-step.tsx
  disk-step.tsx
  network-step.tsx
  media-step.tsx
  gpu-step.tsx
  confirm-step.tsx
web/src/components/ui/
  checkbox.tsx             # ADD via shadcn if needed
  textarea.tsx             # ADD via shadcn if needed
web/src/App.tsx            # MODIFY: /vms/new route
web/tests/
  create-vm-draft.test.ts
  create-vm-navigation.test.tsx
  api.test.ts              # extend
```

---

### Task 1: Persist `isoMediaPath` in config + status

**Files:**
- Modify: `server/src/truenas/config-store.ts`
- Modify: `server/src/routes/status.ts`
- Modify: `web/src/lib/types.ts` (AppStatus only in this task’s web touch, or defer web until Task 7 — prefer update types here for compile alignment)
- Test: `server/tests/config-store-iso.test.ts`

**Interfaces:**
- Consumes: existing `TrueNasConfig`, `loadTrueNasConfig`, `saveTrueNasConfig`
- Produces: `TrueNasConfig.isoMediaPath?: string`; status fields `isoMediaPathConfigured: boolean`, `isoMediaPath: string | null` (only when unlocked + onboarded)

- [ ] **Step 1: Write the failing test**

Create `server/tests/config-store-iso.test.ts`:

```ts
import { afterEach, describe, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  loadTrueNasConfig,
  saveTrueNasConfig,
} from "../src/truenas/config-store";

describe("TrueNasConfig isoMediaPath", () => {
  let dataDir: string;
  const secret = "test-session-secret!!";

  afterEach(async () => {
    await rm(dataDir, { recursive: true, force: true });
  });

  test("round-trips isoMediaPath", async () => {
    dataDir = await mkdtemp(path.join(tmpdir(), "tvm-cfg-"));
    await saveTrueNasConfig(dataDir, secret, {
      host: "https://nas.example.test",
      apiKey: "key",
      isoMediaPath: "/mnt/tank/isos",
    });
    const cfg = await loadTrueNasConfig(dataDir, secret);
    expect(cfg?.isoMediaPath).toBe("/mnt/tank/isos");
  });

  test("older configs without isoMediaPath still load", async () => {
    dataDir = await mkdtemp(path.join(tmpdir(), "tvm-cfg-"));
    await saveTrueNasConfig(dataDir, secret, {
      host: "https://nas.example.test",
      apiKey: "key",
    });
    const cfg = await loadTrueNasConfig(dataDir, secret);
    expect(cfg).toEqual({
      host: "https://nas.example.test",
      apiKey: "key",
    });
    expect(cfg?.isoMediaPath).toBeUndefined();
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `cd server && bun test tests/config-store-iso.test.ts`

Expected: FAIL (or type error) until `isoMediaPath` is on the type / load path.

- [ ] **Step 3: Implement config + status**

Update `TrueNasConfig`:

```ts
export type TrueNasConfig = {
  host: string;
  apiKey: string;
  username?: string;
  isoMediaPath?: string;
};
```

In `loadTrueNasConfig`, preserve `isoMediaPath` when present (string, non-empty after trim).

In `statusRoute`, when `cfg` is loaded and unlocked:

```ts
result.isoMediaPathConfigured = Boolean(cfg.isoMediaPath);
result.isoMediaPath = cfg.isoMediaPath ?? null;
```

When not unlocked/onboarded, omit or set `isoMediaPathConfigured: false`, `isoMediaPath: null`.

Update `web/src/lib/types.ts` `AppStatus`:

```ts
export type AppStatus = {
  setupRequired: boolean;
  unlocked: boolean;
  onboarded: boolean;
  host?: string;
  isoMediaPathConfigured?: boolean;
  isoMediaPath?: string | null;
};
```

- [ ] **Step 4: Run tests**

Run: `cd server && bun test tests/config-store-iso.test.ts`

Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add server/src/truenas/config-store.ts server/src/routes/status.ts \
  server/tests/config-store-iso.test.ts web/src/lib/types.ts
git commit -m "$(cat <<'EOF'
feat(server): persist TrueNAS ISO media path in encrypted config

EOF
)"
```

---

### Task 2: Connect + settings API for `isoMediaPath`

**Files:**
- Modify: `server/src/routes/truenas-connect.ts`
- Create: `server/src/routes/truenas-settings.ts`
- Modify: `server/src/router.ts` (wire PATCH; CORS methods include PATCH)
- Test: `server/tests/routes-truenas-settings.test.ts`

**Interfaces:**
- Consumes: `loadTrueNasConfig`, `saveTrueNasConfig`, `withClient` / `connectTrueNas`
- Produces:
  - `POST /api/truenas/connect` body may include optional `isoMediaPath: string`
  - `PATCH /api/truenas/settings` body `{ isoMediaPath: string | null }` — updates path without rotating API key; empty/null clears
  - On set: validate path via `client.call("filesystem.listdir", [path])` (or catch and 400 `INVALID_ISO_PATH`)

- [ ] **Step 1: Write failing route tests**

```ts
// server/tests/routes-truenas-settings.test.ts
// Reuse the setup/unlock/connect pattern from routes-vms.test.ts
test("PATCH /api/truenas/settings updates isoMediaPath", async () => {
  ctx.connectTrueNas = async () =>
    ({
      async call<T>(method: string) {
        if (method === "filesystem.listdir") return [] as T;
        return undefined as T;
      },
      close() {},
    }) as TrueNasClient;

  const res = await request(
    "PATCH",
    "/api/truenas/settings",
    { isoMediaPath: "/mnt/tank/isos" },
    cookie,
  );
  expect(res.status).toBe(200);
  const status = await request("GET", "/api/status", undefined, cookie);
  const body = await status.json();
  expect(body.isoMediaPath).toBe("/mnt/tank/isos");
  expect(body.isoMediaPathConfigured).toBe(true);
});

test("PATCH rejects paths TrueNAS cannot list", async () => {
  ctx.connectTrueNas = async () =>
    ({
      async call() {
        throw new Error("ENOENT: /bad");
      },
      close() {},
    }) as TrueNasClient;

  const res = await request(
    "PATCH",
    "/api/truenas/settings",
    { isoMediaPath: "/bad" },
    cookie,
  );
  expect(res.status).toBe(400);
  const body = await res.json();
  expect(body.error.code).toBe("INVALID_ISO_PATH");
});
```

Also extend connect test: optional `isoMediaPath` saved on successful connect (validate list if provided).

- [ ] **Step 2: Run tests — expect FAIL (404)**

Run: `cd server && bun test tests/routes-truenas-settings.test.ts`

- [ ] **Step 3: Implement routes**

`truenas-settings.ts`:

```ts
export async function trueNasSettingsRoute(ctx: AppContext, req: Request) {
  if (req.method !== "PATCH") {
    return errorJson(405, "METHOD_NOT_ALLOWED", "PATCH only");
  }
  const existing = await loadTrueNasConfig(ctx.env.dataDir, ctx.env.sessionSecret);
  if (!existing) {
    return errorJson(403, "NOT_ONBOARDED", "TrueNAS connection required");
  }
  const body = await readJson<{ isoMediaPath?: unknown }>(req);
  let isoMediaPath: string | undefined;
  if (body.isoMediaPath === null || body.isoMediaPath === "") {
    isoMediaPath = undefined;
  } else if (typeof body.isoMediaPath === "string" && body.isoMediaPath.trim()) {
    isoMediaPath = body.isoMediaPath.trim();
    try {
      await withClient(ctx, (client) =>
        client.call("filesystem.listdir", [isoMediaPath]),
      );
    } catch {
      return errorJson(
        400,
        "INVALID_ISO_PATH",
        "Could not list that path on TrueNAS. Check the directory exists.",
      );
    }
  } else {
    return errorJson(400, "INVALID_REQUEST", "isoMediaPath must be a string or null");
  }
  const next = { ...existing, ...(isoMediaPath ? { isoMediaPath } : {}) };
  if (!isoMediaPath) delete next.isoMediaPath;
  await saveTrueNasConfig(ctx.env.dataDir, ctx.env.sessionSecret, next);
  return json({
    ok: true,
    isoMediaPath: isoMediaPath ?? null,
    isoMediaPathConfigured: Boolean(isoMediaPath),
  });
}
```

Wire in `router.ts`:

```ts
if (key === "PATCH /api/truenas/settings") return trueNasSettingsRoute(ctx, req);
```

CORS allow methods: `GET, POST, PATCH, DELETE, OPTIONS`.

Update `connectTrueNasRoute` to accept optional `isoMediaPath` string; if present, list it before save; merge into cfg.

- [ ] **Step 4: Run tests — expect PASS**

- [ ] **Step 5: Commit**

```bash
git commit -m "$(cat <<'EOF'
feat(server): add TrueNAS settings PATCH for ISO media path

EOF
)"
```

---

### Task 3: CPU plans + CreateVmRequest types + mapper

**Files:**
- Create: `server/src/truenas/vm-plans.ts`
- Create: `server/src/truenas/vm-create-types.ts`
- Create: `server/src/truenas/vm-create-mapper.ts`
- Test: `server/tests/vm-create-mapper.test.ts`

**Interfaces:**
- Produces:
  - `VM_PLANS: { id, label, vcpus, cores, threads, memoryMiB }[]`
  - `resolveCpu(cpu: CreateVmRequest["cpu"]): { vcpus, cores, threads, memoryMiB, minMemoryMiB, cpuMode?, cpuModel? }`
  - `mapCreateVmRequest(req: CreateVmRequest): { payload: TrueNasVmCreate; startAfterCreate: boolean }`
  - Devices in payload: DISK (`create_zvol`, `volume_name`, `volume_size`, `type`), NIC, optional CDROM, DISPLAY, PCI

- [ ] **Step 1: Write failing mapper tests**

```ts
import { describe, expect, test } from "bun:test";
import { mapCreateVmRequest } from "../src/truenas/vm-create-mapper";
import type { CreateVmRequest } from "../src/truenas/vm-create-types";

function baseRequest(over: Partial<CreateVmRequest> = {}): CreateVmRequest {
  return {
    name: "lab-linux",
    description: "test",
    guestOs: "linux",
    cpu: { planId: "2c-4g" },
    disk: { dataset: "tank/vms", sizeGiB: 40, mode: "VIRTIO" },
    network: { nic: "br0", adapterType: "VIRTIO" },
    media: { isoPath: "/mnt/tank/isos/ubuntu.iso" },
    gpu: { pciSlot: null },
    advanced: {
      time: "LOCAL",
      bootloader: "UEFI",
      enableSecureBoot: false,
      trustedPlatformModule: false,
      hypervEnlightenments: false,
      shutdownTimeout: 90,
      autostart: true,
      display: { bind: "0.0.0.0", password: "secret12" },
    },
    startAfterCreate: true,
    ...over,
  };
}

test("maps linux VM with disk, nic, cdrom, display", () => {
  const { payload, startAfterCreate } = mapCreateVmRequest(baseRequest());
  expect(startAfterCreate).toBe(true);
  expect(payload.name).toBe("lab-linux");
  expect(payload.memory).toBe(4096);
  expect(payload.vcpus).toBe(2);
  expect(payload.hyperv_enlightenments).toBe(false);
  const dtypes = payload.devices.map((d) => d.dtype);
  expect(dtypes).toEqual(["DISK", "NIC", "CDROM", "DISPLAY"]);
  const disk = payload.devices.find((d) => d.dtype === "DISK")!;
  expect(disk.create_zvol).toBe(true);
  expect(disk.volume_name).toBe("tank/vms/lab-linux");
  expect(disk.volume_size).toBe(40 * 1024 ** 3);
  expect(disk.type).toBe("VIRTIO");
});

test("windows enables hyperv and skips cdrom when media null", () => {
  const { payload } = mapCreateVmRequest(
    baseRequest({
      guestOs: "windows",
      media: { isoPath: null },
      gpu: { pciSlot: "0000:01:00.0" },
      advanced: {
        time: "LOCAL",
        bootloader: "UEFI",
        enableSecureBoot: true,
        trustedPlatformModule: true,
        hypervEnlightenments: true,
        shutdownTimeout: 90,
        autostart: true,
        display: null,
      },
    }),
  );
  expect(payload.hyperv_enlightenments).toBe(true);
  expect(payload.enable_secure_boot).toBe(true);
  expect(payload.trusted_platform_module).toBe(true);
  expect(payload.devices.map((d) => d.dtype)).toEqual(["DISK", "NIC", "PCI"]);
});

test("unknown planId throws", () => {
  expect(() =>
    mapCreateVmRequest(baseRequest({ cpu: { planId: "nope" } })),
  ).toThrow(/plan/i);
});
```

- [ ] **Step 2: Run — expect FAIL (module missing)**

- [ ] **Step 3: Implement plans, types, mapper**

`vm-plans.ts`:

```ts
export const VM_PLANS = [
  { id: "1c-1g", label: "1 vCPU · 1 GiB", vcpus: 1, cores: 1, threads: 1, memoryMiB: 1024 },
  { id: "1c-2g", label: "1 vCPU · 2 GiB", vcpus: 1, cores: 1, threads: 1, memoryMiB: 2048 },
  { id: "2c-2g", label: "2 vCPU · 2 GiB", vcpus: 2, cores: 1, threads: 1, memoryMiB: 2048 },
  { id: "2c-4g", label: "2 vCPU · 4 GiB", vcpus: 2, cores: 1, threads: 1, memoryMiB: 4096 },
  { id: "4c-8g", label: "4 vCPU · 8 GiB", vcpus: 4, cores: 1, threads: 1, memoryMiB: 8192 },
] as const;

export type VmPlanId = (typeof VM_PLANS)[number]["id"];
```

`vm-create-types.ts`: mirror the spec’s `CreateVmRequest` exactly (guestOs, cpu union, disk, network, media, gpu, advanced, startAfterCreate).

`vm-create-mapper.ts` key rules:

- Resolve plan or custom CPU.
- `volume_name`: `${dataset.replace(/\/$/, "")}/${sanitizeName(name)}` where sanitize allows alphanumeric + hyphen.
- `volume_size`: `sizeGiB * 1024 ** 3`.
- Omit DISPLAY when `advanced.display === null`.
- Omit CDROM when `media.isoPath === null`.
- PCI device: `{ dtype: "NIC" ...}` / `{ dtype: "PCI", pptdev: pciSlot }`.
- TrueNAS top-level fields: `name`, `description`, `vcpus`, `cores`, `threads`, `memory`, `min_memory`, `hyperv_enlightenments`, `bootloader`, `time`, `shutdown_timeout`, `autostart`, `enable_secure_boot`, `trusted_platform_module`, `devices`, optional `cpu_mode` / `cpu_model`.

- [ ] **Step 4: Run tests — PASS**

- [ ] **Step 5: Commit**

```bash
git commit -m "$(cat <<'EOF'
feat(server): map CreateVmRequest to TrueNAS vm.create payload

EOF
)"
```

---

### Task 4: `createVm` + `listCreateOptions` services

**Files:**
- Create: `server/src/truenas/vm-create-service.ts`
- Test: `server/tests/vm-create-service.test.ts`

**Interfaces:**
- Consumes: `VmCallClient`, `mapCreateVmRequest`, `loadTrueNasConfig` (for ISO path in options — or pass path in)
- Produces:
  - `createVm(client, req) → { vm: VmCard; started: boolean; startError?: string }`
  - `listCreateOptions(client, isoMediaPath: string | null) → VmCreateOptions`
  - ISO filter: entries ending in `.iso` (case-insensitive) from `filesystem.listdir`
  - NICs: prefer `vm.device.nic_attach_choices` (object map → `{ name, label }[]`); fallback `interface.query`
  - Datasets: `pool.dataset.query` → id/name list suitable as zvol parents (non-zvol datasets)
  - Memory: `vm.get_available_memory`
  - CPU models: `vm.cpu_model_choices`
  - GPUs: `system.advanced.config` → `isolated_gpu_pci_ids`; labels from `system.advanced.get_gpu_pci_choices` when available
  - Display binds: include at least `0.0.0.0`, `127.0.0.1` (extend via TrueNAS helper if one exists; otherwise static + interface IPs)

- [ ] **Step 1: Write service tests with mockClient**

```ts
test("createVm calls vm.create then vm.start", async () => {
  const client = mockClient({
    "vm.create": () => ({
      id: 9,
      name: "lab-linux",
      vcpus: 2,
      memory: 4096 * 1024 * 1024,
      autostart: true,
    }),
    "vm.start": () => null,
    "vm.status": () => ({ state: "RUNNING" }),
  });
  const result = await createVm(client, baseRequest());
  expect(result.vm.id).toBe(9);
  expect(result.started).toBe(true);
  expect(result.vm.state).toBe("RUNNING");
});

test("createVm returns startError when start fails after create", async () => {
  const client = mockClient({
    "vm.create": () => ({
      id: 9,
      name: "lab-linux",
      vcpus: 2,
      memory: 4096 * 1024 * 1024,
      autostart: true,
    }),
    "vm.start": () => {
      throw new Error("ENOMEM: not enough free memory");
    },
    "vm.status": () => ({ state: "STOPPED" }),
  });
  const result = await createVm(client, baseRequest({ startAfterCreate: true }));
  expect(result.started).toBe(false);
  expect(result.startError).toMatch(/memory/i);
});

test("listIsos filters iso files", async () => {
  const client = mockClient({
    "filesystem.listdir": () => [
      { name: "ubuntu.iso", path: "/mnt/tank/isos/ubuntu.iso", type: "FILE" },
      { name: "notes.txt", path: "/mnt/tank/isos/notes.txt", type: "FILE" },
      { name: "subdir", path: "/mnt/tank/isos/subdir", type: "DIRECTORY" },
    ],
  });
  expect(await listIsos(client, "/mnt/tank/isos")).toEqual([
    { name: "ubuntu.iso", path: "/mnt/tank/isos/ubuntu.iso" },
  ]);
});

test("listIsos returns [] when path null", async () => {
  const client = mockClient({});
  expect(await listIsos(client, null)).toEqual([]);
});
```

Note: TrueNAS `vm.create` memory field is MiB on input; query may return bytes — normalize card `memoryBytes` consistently with `listVms` (if create return uses MiB, multiply by `1024 ** 2` for the card).

- [ ] **Step 2: Run — FAIL**

- [ ] **Step 3: Implement service**

`createVm` flow:

1. `mapCreateVmRequest(req)`
2. `const created = await client.call("vm.create", [payload])`
3. If `startAfterCreate`: try `vm.start` `[id, { overcommit: false }]`; on failure set `startError` via `mapTrueNasError`
4. `vm.status` for state
5. Return VmCard with `inferGuestOs` / guestOs from request mapping (`windows`→windows, `linux`→linux, `freebsd`→freebsd)

`listCreateOptions`: Promise.allSettled or sequential calls; soft-fail empty arrays for optional lookups (GPUs/CPU models) so wizard still opens.

- [ ] **Step 4: Run — PASS**

- [ ] **Step 5: Commit**

```bash
git commit -m "$(cat <<'EOF'
feat(server): add createVm and wizard options services

EOF
)"
```

---

### Task 5: HTTP routes `GET /api/vms/options` + `POST /api/vms`

**Files:**
- Modify: `server/src/routes/vms.ts`
- Modify: `server/src/router.ts`
- Test: `server/tests/routes-vms-create.test.ts`

**Interfaces:**
- `GET /api/vms/options` → `{ options: VmCreateOptions }` (include `plans: VM_PLANS`)
- `POST /api/vms` → validate body → `createVm` →  
  - `201` `{ vm, started: true }`  
  - `201` `{ vm, started: false, warning: { code: "START_FAILED", message } }` when create OK / start fail  
  - `400` validation errors (`INVALID_REQUEST`, `INVALID_DISPLAY_PASSWORD`, etc.)

Validation rules (server):

- `name` non-empty alphanumeric/hyphen
- `guestOs` enum
- disk `sizeGiB` ≥ 1
- if `advanced.display`: password length 1–8
- if `media.isoPath` set: must be string path; optional check suffix `.iso`
- cpu: either known `planId` or custom with positive integers / memory ≥ 256

- [ ] **Step 1: Write route tests** (mock `connectTrueNas` like existing VM tests)

```ts
test("POST /api/vms creates and starts", async () => {
  // mock vm.create, vm.start, vm.status
  const res = await request("POST", "/api/vms", validBody, cookie);
  expect(res.status).toBe(201);
  const body = await res.json();
  expect(body.vm.name).toBe("lab-linux");
  expect(body.started).toBe(true);
});

test("GET /api/vms/options returns bundle", async () => {
  const res = await request("GET", "/api/vms/options", undefined, cookie);
  expect(res.status).toBe(200);
  const body = await res.json();
  expect(body.options.plans.length).toBeGreaterThan(0);
  expect(Array.isArray(body.options.nics)).toBe(true);
});
```

- [ ] **Step 2: Run — FAIL**

- [ ] **Step 3: Implement routes + router wiring**

Order matters in `router.ts`: match `GET /api/vms/options` **before** generic `GET /api/vms`. Match `POST /api/vms` for create (no id).

```ts
if (key === "GET /api/vms/options") return vmOptionsRoute(ctx);
if (key === "POST /api/vms") return createVmRoute(ctx, req);
if (key === "GET /api/vms") return listVmsRoute(ctx);
```

- [ ] **Step 4: Run full server tests — PASS**

Run: `cd server && bun test`

- [ ] **Step 5: Commit**

```bash
git commit -m "$(cat <<'EOF'
feat(server): expose VM create and options HTTP endpoints

EOF
)"
```

---

### Task 6: Web API client + draft helpers

**Files:**
- Modify: `web/src/lib/types.ts`
- Modify: `web/src/lib/api.ts`
- Create: `web/src/lib/vm-draft.ts`
- Test: `web/tests/api.test.ts` (extend), `web/tests/create-vm-draft.test.ts`

**Interfaces:**
- `api.getVmOptions()`, `api.createVm(body)`, `api.updateTrueNasSettings({ isoMediaPath })`
- `api.connectTrueNas(host, apiKey, isoMediaPath?)`
- `createDefaultDraft(guestOs?): VmDraft`
- `canAdvance(step, draft): boolean`
- Export shared plan ids matching server (`1c-1g`, …) in `vm-draft.ts` or import from a tiny shared constant duplicated intentionally (no monorepo shared pkg yet — **duplicate plan ids** in web to match server; comment “keep in sync with server/src/truenas/vm-plans.ts”)

- [ ] **Step 1: Failing tests**

```ts
// create-vm-draft.test.ts
test("basics cannot advance without name and os", () => {
  const d = createDefaultDraft();
  expect(canAdvance(0, d)).toBe(false);
  d.name = "box";
  d.guestOs = "linux";
  d.displayEnabled = true;
  d.displayPassword = "pass1234";
  expect(canAdvance(0, d)).toBe(true);
});

test("display password required when display enabled", () => {
  const d = createDefaultDraft();
  d.name = "box";
  d.guestOs = "linux";
  d.displayEnabled = true;
  d.displayPassword = "";
  expect(canAdvance(0, d)).toBe(false);
});
```

```ts
// api.test.ts
test("createVm posts to /api/vms", async () => {
  const fetchMock = vi.fn().mockResolvedValue(
    new Response(JSON.stringify({ vm: { id: 1 }, started: true }), { status: 201 }),
  );
  globalThis.fetch = fetchMock;
  await api.createVm({ name: "x" } as never);
  expect(fetchMock).toHaveBeenCalledWith(
    "/api/vms",
    expect.objectContaining({ method: "POST" }),
  );
});
```

- [ ] **Step 2: Run web tests — FAIL**

Run: `cd web && bun test tests/create-vm-draft.test.ts tests/api.test.ts`

- [ ] **Step 3: Implement types, api, draft**

`VmDraft` holds UI-friendly fields; `draftToCreateRequest(draft): CreateVmRequest` applies OS defaults (disk mode, adapter, hyperv).

Defaults per spec: display on, startAfterCreate true, plan `2c-4g`, etc.

- [ ] **Step 4: PASS**

- [ ] **Step 5: Commit**

```bash
git commit -m "$(cat <<'EOF'
feat(web): add create VM API client and wizard draft helpers

EOF
)"
```

---

### Task 7: Onboarding + Settings ISO path UI

**Files:**
- Modify: `web/src/pages/onboarding.tsx`
- Modify: `web/src/pages/settings.tsx`
- Optional test: smoke that connect payload includes `isoMediaPath` when set

**Interfaces:**
- Consumes: `api.connectTrueNas(host, apiKey, isoMediaPath?)`, `api.updateTrueNasSettings`
- Produces: optional path field on onboarding; Settings card “Installation media” with save

- [ ] **Step 1: Update onboarding form**

Add optional input:

```tsx
<Label htmlFor="iso-path">ISO media directory (optional)</Label>
<Input
  id="iso-path"
  placeholder="/mnt/tank/isos"
  value={isoMediaPath}
  onChange={(e) => setIsoMediaPath(e.target.value)}
/>
<p className="text-xs text-muted-foreground">
  Path on the TrueNAS host containing .iso installers for the create wizard.
</p>
```

Submit: `api.connectTrueNas(host, apiKey, isoMediaPath.trim() || undefined)`.

- [ ] **Step 2: Update settings**

New card: show current path from `useAppStatus()`, edit + Save calling `api.updateTrueNasSettings`. Clear button sets `null`. Show mutation errors inline.

- [ ] **Step 3: Manual / typecheck**

Run: `bun run typecheck`

- [ ] **Step 4: Commit**

```bash
git commit -m "$(cat <<'EOF'
feat(web): collect ISO media path in onboarding and settings

EOF
)"
```

---

### Task 8: Wizard shell, routing, dashboard CTA

**Files:**
- Create: `web/src/pages/create-vm.tsx`
- Create: `web/src/components/create-vm/wizard-chrome.tsx`
- Create: `web/src/components/create-vm/selection-card.tsx`
- Create: `web/src/components/create-vm/plan-row.tsx`
- Modify: `web/src/App.tsx`
- Modify: `web/src/pages/dashboard.tsx`
- Test: `web/tests/create-vm-navigation.test.tsx`
- Add shadcn `checkbox` / `textarea` if used (`bunx --bun shadcn@latest add checkbox textarea` from `web/`)

**Interfaces:**
- Route `/vms/new` inside `RouteGuards`
- `create-vm.tsx` owns step index + draft state; loads `api.getVmOptions()` via TanStack Query
- Chrome: title, step list (1–7), Back / Next / Cancel, Create on last step

- [ ] **Step 1: Navigation test**

```tsx
test("Create VM links to /vms/new", () => {
  // render dashboard with mocked useVms empty or one VM
  expect(screen.getByRole("link", { name: /create vm/i })).toHaveAttribute(
    "href",
    "/vms/new",
  );
});
```

- [ ] **Step 2: Implement shell with placeholder step panels** (`<p>Step N</p>` OK temporarily if Task 9 fills them — prefer stub components that accept draft/onChange)

- [ ] **Step 3: Dashboard empty state + header button**

```tsx
<Button asChild>
  <Link to="/vms/new">Create VM</Link>
</Button>
```

Empty copy: “Create your first virtual machine.” + same link.

- [ ] **Step 4: Run web tests + typecheck**

- [ ] **Step 5: Commit**

```bash
git commit -m "$(cat <<'EOF'
feat(web): add create VM wizard route and dashboard entry point

EOF
)"
```

---

### Task 9: Wizard steps UI (Basics → Confirm)

**Files:**
- Create/fill: all `web/src/components/create-vm/*-step.tsx`
- Modify: `web/src/pages/create-vm.tsx` to wire real steps + submit

**Step UI requirements:**

1. **Basics** — OS selection cards; name; description textarea; Enable Display + password; Start on Boot; Advanced disclosure (clock, bootloader, Secure Boot, TPM, Hyper-V if Windows, shutdown timeout, bind).
2. **CPU & Memory** — `plan-row` list from options.plans / local plans; Custom reveals numeric inputs; show `availableMemoryBytes` humanized.
3. **Disk** — dataset select from options.datasets; size number; mode select (default by OS).
4. **Network** — NIC cards/select from options.nics; adapter type.
5. **Media** — ISO cards or Skip; if `!isoMediaPathConfigured`, show link to `/settings`.
6. **GPU** — none + optional PCI cards from options.gpus.
7. **Confirm** — summary dl/grid; Start after create checkbox (default on); Create button.

Submit handler:

```ts
const body = draftToCreateRequest(draft);
const result = await api.createVm(body);
if (result.warning) toast.warning(result.warning.message);
else toast.success("Virtual machine created.");
navigate("/");
```

Visual language: selected card = `border-primary` ring; unselected = muted border; generous padding (DO-like).

- [ ] **Step 1: Implement steps + wire create-vm page**

- [ ] **Step 2: Add focused tests**

- media step shows settings guidance when path unset  
- confirm includes startAfterCreate true by default in `draftToCreateRequest`

- [ ] **Step 3: Run `bun run test` + `bun run typecheck` from repo root**

- [ ] **Step 4: Commit**

```bash
git commit -m "$(cat <<'EOF'
feat(web): implement multi-step VM create wizard UI

EOF
)"
```

---

### Task 10: README + role notes + smoke checklist

**Files:**
- Modify: `README.md`

- [ ] **Step 1: Document**

- Create VM wizard overview  
- Onboarding/settings ISO directory  
- API key roles: `VM_READ`, `VM_WRITE`, plus filesystem read for ISO listing (`READONLY_ADMIN` / filesystem roles as required by TrueNAS 25.10 for `filesystem.listdir`), and GPU listing may need advanced read  
- Note Phase 1 limits (no edit/delete/upload)

- [ ] **Step 2: Commit**

```bash
git commit -m "$(cat <<'EOF'
docs: document VM create wizard and ISO media path setup

EOF
)"
```

---

## Manual smoke (after Task 9)

1. Fresh or existing unlock → set ISO path in Settings to a real `/mnt/.../isos` with at least one `.iso`.
2. Dashboard → Create VM → complete Linux flow with ISO → Start after create ON → VM appears RUNNING.
3. Create again with Skip media and Start OFF → VM STOPPED.
4. Confirm power actions still work on both VMs.

---

## Spec coverage checklist

| Spec item | Task |
|-----------|------|
| `isoMediaPath` config + status | 1 |
| Onboarding + Settings path | 2, 7 |
| Create DTO + mapper + devices | 3 |
| createVm + options lookups | 4 |
| REST `POST /api/vms`, `GET /api/vms/options` | 5 |
| Web client + draft | 6 |
| `/vms/new` + dashboard CTA | 8 |
| Seven wizard steps + DO-like cards | 9 |
| Start-after-create default ON | 6, 9 |
| Create OK / start fail warning | 4, 5, 9 |
| README / roles | 10 |
| Out of scope edit/delete/upload | respected (no tasks) |
