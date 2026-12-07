import {
  connectTrueNas,
  type AppContext,
} from "../app-context";
import { errorJson, json, readJson } from "../http";
import {
  connectFailureResponse,
  invalidIsoPathResponse,
  isTrueNasConnectionFailure,
} from "../truenas/connect-errors";
import {
  deleteTrueNasConfig,
  saveTrueNasConfig,
  type TrueNasConfig,
} from "../truenas/config-store";

const HTTP_API_KEY_MESSAGE =
  "TrueNAS disables API keys used over plain HTTP. Use https://192.168.1.10:443, not http://…:8080.";

function normalizeHost(host: string): string {
  const url = new URL(host.includes("://") ? host : `https://${host}`);
  if (url.username || url.password) {
    throw new Error("Invalid host URL");
  }
  if (url.protocol === "http:") {
    throw new Error("HTTP_NOT_ALLOWED");
  }
  if (url.protocol !== "https:") {
    throw new Error("Invalid host URL");
  }
  return url.origin;
}

export async function connectTrueNasRoute(
  ctx: AppContext,
  req: Request,
): Promise<Response> {
  if (req.method === "DELETE") {
    await deleteTrueNasConfig(ctx.env.dataDir);
    return json({ ok: true });
  }

  const body = await readJson<{
    host?: unknown;
    apiKey?: unknown;
    isoMediaPath?: unknown;
  }>(req);
  if (
    typeof body.host !== "string" ||
    !body.host.trim() ||
    typeof body.apiKey !== "string" ||
    !body.apiKey.trim()
  ) {
    return errorJson(400, "INVALID_REQUEST", "Host and API key are required");
  }

  let cfg: TrueNasConfig;
  try {
    cfg = {
      host: normalizeHost(body.host.trim()),
      apiKey: body.apiKey.trim(),
    };
  } catch (err) {
    if (err instanceof Error && err.message === "HTTP_NOT_ALLOWED") {
      return errorJson(400, "HTTPS_REQUIRED", HTTP_API_KEY_MESSAGE);
    }
    return errorJson(400, "INVALID_HOST", "Enter a valid TrueNAS host URL");
  }

  let isoMediaPath: string | undefined;
  if (
    typeof body.isoMediaPath === "string" &&
    body.isoMediaPath.trim() !== ""
  ) {
    isoMediaPath = body.isoMediaPath.trim();
  } else if (
    body.isoMediaPath !== undefined &&
    body.isoMediaPath !== null &&
    body.isoMediaPath !== ""
  ) {
    return errorJson(
      400,
      "INVALID_REQUEST",
      "isoMediaPath must be a string when provided",
    );
  }

  let client;
  try {
    client = await connectTrueNas(ctx, cfg);
  } catch (err) {
    return connectFailureResponse(err);
  }

  if (isoMediaPath) {
    try {
      await client.call("filesystem.listdir", [isoMediaPath]);
    } catch (err) {
      client.close();
      if (isTrueNasConnectionFailure(err)) {
        return connectFailureResponse(err);
      }
      return invalidIsoPathResponse();
    }
    cfg = { ...cfg, isoMediaPath };
  }

  client.close();

  await saveTrueNasConfig(
    ctx.env.dataDir,
    ctx.env.sessionSecret,
    cfg,
  );
  return json({ host: cfg.host });
}
