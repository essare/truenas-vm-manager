import { mapCreateVmRequest, toPptdev } from "./vm-create-mapper";
import type { CreateVmRequest, VmCreateOptions } from "./vm-create-types";
import { inferGuestOsFromIsoName, type GuestOs } from "./guest-os";
import {
  mapTrueNasError,
  type VmCallClient,
  type VmCard,
} from "./vm-service";
import { normalizeMemoryBytes } from "./memory";

type VmCreateRow = {
  id: number;
  name: string;
  vcpus?: number;
  memory?: number;
  autostart?: boolean;
  hyperv_enlightenments?: boolean;
  description?: string;
};

type VmStatus = { state: string };

type ListDirEntry = {
  name: string;
  path: string;
  type?: string;
  size?: number;
};

export type IsoListItem = {
  name: string;
  path: string;
  guestOs: GuestOs;
  sizeBytes: number | null;
};

type DatasetRow = {
  id: string;
  name: string;
  type?: string;
};

type InterfaceRow = {
  id?: string;
  name?: string;
  state?: string;
  aliases?: Array<{ type?: string; address?: string }>;
};

function guestOsFromRequest(
  guestOs: CreateVmRequest["guestOs"],
): GuestOs {
  return guestOs;
}

async function safeCall<T>(
  client: VmCallClient,
  method: string,
  params: unknown[] = [],
): Promise<T | null> {
  try {
    return await client.call<T>(method, params);
  } catch {
    return null;
  }
}

export async function listIsos(
  client: VmCallClient,
  isoMediaPath: string | null,
): Promise<IsoListItem[]> {
  if (!isoMediaPath) return [];
  const entries = await client.call<ListDirEntry[]>("filesystem.listdir", [
    isoMediaPath,
  ]);
  if (!Array.isArray(entries)) return [];
  return entries
    .filter(
      (e) =>
        e.type !== "DIRECTORY" && /\.iso$/i.test(e.name ?? ""),
    )
    .map((e) => ({
      name: e.name,
      path: e.path,
      guestOs: inferGuestOsFromIsoName(e.name),
      sizeBytes:
        typeof e.size === "number" && Number.isFinite(e.size) && e.size >= 0
          ? e.size
          : null,
    }));
}

async function listNics(
  client: VmCallClient,
): Promise<{ name: string; label: string }[]> {
  const choices = await safeCall<Record<string, string>>(
    client,
    "vm.device.nic_attach_choices",
    [],
  );
  if (choices && typeof choices === "object" && !Array.isArray(choices)) {
    const entries = Object.entries(choices);
    if (entries.length > 0) {
      return entries.map(([name, label]) => ({
        name,
        label: String(label ?? name),
      }));
    }
  }
  const ifaces = await safeCall<InterfaceRow[]>(client, "interface.query", []);
  if (!Array.isArray(ifaces)) return [];
  return ifaces
    .filter((i) => i.name)
    .map((i) => ({
      name: i.name!,
      label: i.name!,
    }));
}

async function listDatasetParents(
  client: VmCallClient,
): Promise<{ id: string; name: string }[]> {
  const rows = await safeCall<DatasetRow[]>(client, "pool.dataset.query", [
    [],
    { extra: { retrieve_properties: false } },
  ]);
  if (!Array.isArray(rows)) return [];
  return rows
    .filter(
      (d) =>
        d.type === "FILESYSTEM" &&
        typeof d.id === "string" &&
        typeof d.name === "string" &&
        !d.name.includes("@"),
    )
    .map((d) => ({ id: d.id, name: d.name }));
}

async function listCpuModels(client: VmCallClient): Promise<string[]> {
  const raw = await safeCall<unknown>(client, "vm.cpu_model_choices", []);
  if (Array.isArray(raw)) {
    return raw.map(String);
  }
  if (raw && typeof raw === "object") {
    return Object.keys(raw as Record<string, unknown>);
  }
  return [];
}

/**
 * `system.advanced.get_gpu_pci_choices` maps description -> pci slot in current
 * middleware; tolerate the inverse (slot -> description) too.
 */
function gpuLabelForSlot(
  slot: string,
  choices: Record<string, unknown> | null,
): string {
  if (!choices) return slot;
  const direct = choices[slot];
  if (typeof direct === "string" && direct.trim()) return direct;
  for (const [key, value] of Object.entries(choices)) {
    if (value === slot) return key;
  }
  return slot;
}

async function listGpus(
  client: VmCallClient,
): Promise<{ pci: string; slot: string; label: string }[]> {
  const config = await safeCall<{ isolated_gpu_pci_ids?: string[] }>(
    client,
    "system.advanced.config",
    [],
  );
  const ids = config?.isolated_gpu_pci_ids ?? [];
  if (ids.length === 0) return [];
  const [labels, pptChoices] = await Promise.all([
    safeCall<Record<string, unknown>>(
      client,
      "system.advanced.get_gpu_pci_choices",
      [],
    ),
    safeCall<Record<string, unknown>>(
      client,
      "vm.device.passthrough_device_choices",
      [],
    ),
  ]);
  const pptKeys =
    pptChoices && typeof pptChoices === "object" && !Array.isArray(pptChoices)
      ? new Set(Object.keys(pptChoices))
      : new Set<string>();
  return ids.map((slot) => {
    const converted = toPptdev(slot);
    // Prefer a key that TrueNAS actually lists; fall back to libvirt format.
    const pci =
      pptKeys.has(converted) || !pptKeys.has(slot) ? converted : slot;
    return { pci, slot, label: gpuLabelForSlot(slot, labels) };
  });
}

async function listDisplayBindChoices(client: VmCallClient): Promise<string[]> {
  const binds = new Set<string>(["0.0.0.0", "127.0.0.1"]);
  const ifaces = await safeCall<InterfaceRow[]>(client, "interface.query", []);
  if (Array.isArray(ifaces)) {
    for (const iface of ifaces) {
      for (const alias of iface.aliases ?? []) {
        if (alias.type === "INET" && alias.address) {
          binds.add(alias.address);
        }
      }
    }
  }
  return [...binds];
}

async function getAvailableMemoryBytes(client: VmCallClient): Promise<number> {
  const raw = await safeCall<number>(client, "vm.get_available_memory", []);
  if (raw == null || raw <= 0) return 0;
  if (raw < 1e9) return raw * 1024 ** 2;
  return raw;
}

export async function listCreateOptions(
  client: VmCallClient,
  isoMediaPath: string | null,
): Promise<VmCreateOptions> {
  const [nics, datasets, cpuModels, gpus, isos, displayBindChoices, mem] =
    await Promise.all([
      listNics(client).catch(() => [] as { name: string; label: string }[]),
      listDatasetParents(client).catch(() => [] as { id: string; name: string }[]),
      listCpuModels(client).catch(() => [] as string[]),
      listGpus(client).catch(() => [] as { pci: string; slot: string; label: string }[]),
      listIsos(client, isoMediaPath).catch(() => [] as IsoListItem[]),
      listDisplayBindChoices(client).catch(() => ["0.0.0.0", "127.0.0.1"]),
      getAvailableMemoryBytes(client).catch(() => 0),
    ]);

  return {
    nics,
    datasets,
    availableMemoryBytes: mem,
    cpuModels,
    gpus,
    isos,
    isoMediaPath,
    displayBindChoices,
  };
}

export async function createVm(
  client: VmCallClient,
  req: CreateVmRequest,
): Promise<{
  vm: VmCard;
  started: boolean;
  startError?: string;
  statusWarning?: string;
}> {
  const { vmPayload, devices, startAfterCreate } = mapCreateVmRequest(req);
  // vm.create does not accept `devices`; attach them afterwards.
  const created = await client.call<VmCreateRow>("vm.create", [vmPayload]);

  try {
    for (const attributes of devices) {
      await client.call("vm.device.create", [
        { vm: created.id, attributes },
      ]);
    }
  } catch (err) {
    // Best-effort rollback so a half-configured VM is not left behind.
    await safeCall(client, "vm.delete", [
      created.id,
      { zvols: true, force: true },
    ]);
    throw err;
  }

  let started = false;
  let startError: string | undefined;
  if (startAfterCreate) {
    try {
      await client.call("vm.start", [created.id, { overcommit: false }]);
      started = true;
    } catch (err) {
      startError = mapTrueNasError(
        err instanceof Error ? err : new Error(String(err)),
      ).message;
    }
  }

  let state = started ? "RUNNING" : "STOPPED";
  let statusWarning: string | undefined;
  try {
    const status = await client.call<VmStatus>("vm.status", [created.id]);
    state = status.state;
  } catch {
    statusWarning =
      "VM was created, but its current status could not be read from TrueNAS.";
  }

  const vm: VmCard = {
    id: created.id,
    name: created.name,
    state,
    vcpus: created.vcpus ?? 0,
    memoryBytes: normalizeMemoryBytes(created.memory),
    autostart: Boolean(created.autostart),
    description: (created.description ?? req.description ?? "").trim(),
    guestOs: guestOsFromRequest(req.guestOs),
  };

  return {
    vm,
    started,
    ...(startError ? { startError } : {}),
    ...(statusWarning ? { statusWarning } : {}),
  };
}
