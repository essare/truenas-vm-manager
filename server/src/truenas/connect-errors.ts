import { errorJson } from "../http";

export function connectFailureMessage(err: unknown): string {
  return err instanceof Error && err.message.trim()
    ? err.message
    : "Could not connect to TrueNAS";
}

export function isTrueNasConnectionFailure(err: unknown): boolean {
  const message = connectFailureMessage(err);
  if (message === "NOT_ONBOARDED") return true;
  if (/timed out/i.test(message)) return true;
  if (/plain HTTP|disables API keys/i.test(message)) return true;
  if (
    /auth failed|AUTH_ERR|EXPIRED|api key|rejected the API key/i.test(
      message,
    )
  ) {
    return true;
  }
  if (/WebSocket closed|Could not connect|ECONNREFUSED|ENOTFOUND/i.test(message)) {
    return true;
  }
  return false;
}

export function isIsoPathListFailure(err: unknown): boolean {
  const message = connectFailureMessage(err);
  return /ENOENT|ENOTDIR|not a directory|no such file|does not exist|listdir|EISDIR/i.test(
    message,
  );
}

export function connectFailureResponse(err: unknown): Response {
  const message = connectFailureMessage(err);

  if (/timed out/i.test(message)) {
    return errorJson(504, "TIMEOUT", message);
  }
  if (/plain HTTP|disables API keys/i.test(message)) {
    return errorJson(400, "HTTPS_REQUIRED", message);
  }
  if (
    /auth failed|AUTH_ERR|EXPIRED|api key|rejected the API key/i.test(
      message,
    )
  ) {
    return errorJson(401, "TRUENAS_AUTH_FAILED", message);
  }
  return errorJson(502, "TRUENAS_CONNECTION_FAILED", message);
}

export const INVALID_ISO_PATH_MESSAGE =
  "Could not list that path on TrueNAS. Check the directory exists.";

export function invalidIsoPathResponse(): Response {
  return errorJson(400, "INVALID_ISO_PATH", INVALID_ISO_PATH_MESSAGE);
}