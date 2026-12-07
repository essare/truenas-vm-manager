import {
  withClient,
  type AppContext,
} from "../app-context";
import { errorJson, json, readJson } from "../http";
import { loadTrueNasConfig } from "../truenas/config-store";
import { createVm, listCreateOptions } from "../truenas/vm-create-service";
import { validateCreateVmBody } from "../truenas/vm-create-validate";
import { VM_PLANS } from "../truenas/vm-plans";
import {
  listVms,
  mapTrueNasError,
  poweroffVm,
  restartVm,
  startVm,
} from "../truenas/vm-service";

function mappedError(err: unknown): Response {
  if (err instanceof Error && err.message === "NOT_ONBOARDED") {
    return errorJson(403, "NOT_ONBOARDED", "TrueNAS connection required");
  }
  const mapped = mapTrueNasError(
    err instanceof Error ? err : new Error("TrueNAS request failed"),
  );
  return errorJson(mapped.status, mapped.code, mapped.message);
}

/** TrueNAS validation failures on create are client errors, not gateway errors. */
function createError(err: unknown): Response {
  const message = err instanceof Error ? err.message : "";
  if (
    /\[EINVAL\]|\[EEXIST\]|ValidationError|\bvm_create\.|\bvm_device_create\./i.test(
      message,
    )
  ) {
    return errorJson(422, "VM_CREATE_INVALID", message);
  }
  return mappedError(err);
}

export async function listVmsRoute(ctx: AppContext): Promise<Response> {
  try {
    const vms = await withClient(ctx, listVms);
    return json({ vms });
  } catch (err) {
    return mappedError(err);
  }
}

export async function vmOptionsRoute(ctx: AppContext): Promise<Response> {
  const cfg = await loadTrueNasConfig(
    ctx.env.dataDir,
    ctx.env.sessionSecret,
  );
  if (!cfg) {
    return errorJson(403, "NOT_ONBOARDED", "TrueNAS connection required");
  }
  const isoMediaPath = cfg.isoMediaPath ?? null;
  try {
    const options = await withClient(ctx, (client) =>
      listCreateOptions(client, isoMediaPath),
    );
    return json({
      options: {
        ...options,
        plans: VM_PLANS,
      },
    });
  } catch (err) {
    return mappedError(err);
  }
}

export async function createVmRoute(
  ctx: AppContext,
  req: Request,
): Promise<Response> {
  const body = await readJson<unknown>(req);
  const cfg = await loadTrueNasConfig(ctx.env.dataDir, ctx.env.sessionSecret);
  if (!cfg) {
    return errorJson(403, "NOT_ONBOARDED", "TrueNAS connection required");
  }
  const validated = validateCreateVmBody(body, cfg.isoMediaPath ?? null);
  if (!validated.ok) {
    return errorJson(400, validated.error.code, validated.error.message);
  }

  try {
    const result = await withClient(ctx, (client) =>
      createVm(client, validated.req),
    );
    const payload: {
      vm: typeof result.vm;
      started: boolean;
      warning?: { code: string; message: string };
    } = {
      vm: result.vm,
      started: result.started,
    };
    if (!result.started && result.startError) {
      payload.warning = {
        code: "START_FAILED",
        message: result.startError,
      };
    } else if (result.statusWarning) {
      payload.warning = {
        code: "STATUS_UNAVAILABLE",
        message: result.statusWarning,
      };
    }
    return json(payload, { status: 201 });
  } catch (err) {
    return createError(err);
  }
}

export async function vmPowerRoute(
  ctx: AppContext,
  idText: string,
  action: string,
): Promise<Response> {
  const id = Number(idText);
  if (!Number.isSafeInteger(id) || id <= 0) {
    return errorJson(
      400,
      "INVALID_VM_ID",
      "VM id must be a positive integer",
    );
  }

  try {
    await withClient(ctx, async (client) => {
      if (action === "start" || action === "restart") {
        const status = await client.call<{ state: string }>("vm.status", [id]);
        if (status.state === "SUSPENDED") {
          throw new Error("VM_SUSPENDED");
        }
        if (action === "start") return startVm(client, id);
        return restartVm(client, id);
      }
      return poweroffVm(client, id);
    });
    return json({ ok: true });
  } catch (err) {
    return mappedError(err);
  }
}
