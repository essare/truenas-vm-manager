import { describe, expect, test } from "bun:test";
import {
  connectFailureResponse,
  isTrueNasConnectionFailure,
} from "../src/truenas/connect-errors";

describe("connect-errors", () => {
  test("bare EINVAL is not a connection/auth failure", () => {
    const err = new Error("[EINVAL] vm_create.name: invalid");
    expect(isTrueNasConnectionFailure(err)).toBe(false);
    expect(connectFailureResponse(err).status).toBe(502);
  });

  test("auth failures are still detected", () => {
    expect(isTrueNasConnectionFailure(new Error("auth failed"))).toBe(true);
    expect(connectFailureResponse(new Error("AUTH_ERR")).status).toBe(401);
  });
});
