import type { AppContext } from "../app-context";
import { parseSession } from "../auth/session";
import { json } from "../http";
import { loadTrueNasConfig } from "../truenas/config-store";
import { isSetupComplete } from "../auth/app-password";

export async function statusRoute(
  ctx: AppContext,
  req: Request,
): Promise<Response> {
  const setupComplete = await isSetupComplete(ctx.env.dataDir);
  const unlocked = Boolean(
    parseSession(
      req.headers.get("cookie"),
      ctx.env.sessionSecret,
      ctx.sessionEpoch,
    ),
  );
  // Prefer a successful decrypt over file presence: a rotated SESSION_SECRET
  // leaves an undecryptable blob that must surface as "not onboarded".
  const cfg = await loadTrueNasConfig(
    ctx.env.dataDir,
    ctx.env.sessionSecret,
  );
  const result: {
    setupRequired: boolean;
    unlocked: boolean;
    onboarded: boolean;
    host?: string;
    isoMediaPathConfigured?: boolean;
    isoMediaPath?: string | null;
  } = {
    setupRequired: !setupComplete,
    unlocked,
    onboarded: cfg !== null,
  };

  if (setupComplete && unlocked && cfg) {
    result.host = cfg.host;
    result.isoMediaPathConfigured = Boolean(cfg.isoMediaPath);
    result.isoMediaPath = cfg.isoMediaPath ?? null;
  }

  return json(result);
}
