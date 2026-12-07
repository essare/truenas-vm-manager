import { type AppContext, withClient } from "../app-context";
import { errorJson, json, readJson } from "../http";
import { loadTrueNasConfig, saveTrueNasConfig } from "../truenas/config-store";
import {
  connectFailureResponse,
  invalidIsoPathResponse,
  isIsoPathListFailure,
  isTrueNasConnectionFailure,
} from "../truenas/connect-errors";

export async function trueNasSettingsRoute(
  ctx: AppContext,
  req: Request,
): Promise<Response> {
  if (req.method !== "PATCH") {
    return errorJson(405, "METHOD_NOT_ALLOWED", "PATCH only");
  }
  const existing = await loadTrueNasConfig(
    ctx.env.dataDir,
    ctx.env.sessionSecret,
  );
  if (!existing) {
    return errorJson(403, "NOT_ONBOARDED", "TrueNAS connection required");
  }
  const body = await readJson<{ isoMediaPath?: unknown }>(req);
  let isoMediaPath: string | undefined;
  if (body.isoMediaPath === null || body.isoMediaPath === "") {
    isoMediaPath = undefined;
  } else if (
    typeof body.isoMediaPath === "string" &&
    body.isoMediaPath.trim()
  ) {
    isoMediaPath = body.isoMediaPath.trim();
    try {
      await withClient(ctx, (client) =>
        client.call("filesystem.listdir", [isoMediaPath]),
      );
    } catch (err) {
      if (isTrueNasConnectionFailure(err)) {
        return connectFailureResponse(err);
      }
      if (isIsoPathListFailure(err)) {
        return invalidIsoPathResponse();
      }
      return connectFailureResponse(err);
    }
  } else {
    return errorJson(
      400,
      "INVALID_REQUEST",
      "isoMediaPath must be a string or null",
    );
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