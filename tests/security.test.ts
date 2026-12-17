import test from "node:test";
import assert from "node:assert/strict";
import { verifyToken } from "../lib/security";

test("verification checks hostname and action and fails closed on network errors", async t => {
  const secret = "unit-test-secret";
  const response = { hostname: "radio.example", action: "request_song", success: true };
  const verifier = t.mock.method(globalThis, "fetch", async () => Response.json(response));
  assert.equal(await verifyToken("test","radio.example", ""), false);
  assert.equal(await verifyToken("test","radio.example", "1x0000000000000000000000000000000AA"), false);
  assert.equal(await verifyToken("test","radio.example",secret), true);
  assert.equal(await verifyToken("test","different.example",secret), false);
  response.action = "login";
  assert.equal(await verifyToken("test","radio.example",secret), false);
  verifier.mock.mockImplementation(async () => { throw Error("offline"); });
  assert.equal(await verifyToken("test","radio.example",secret), false);
});
