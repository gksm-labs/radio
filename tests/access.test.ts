import test from "node:test";
import assert from "node:assert/strict";
import { database } from "./database";
import worker from "../worker/index";

const url = "https://radio.example/studio/api";
const json = { "content-type": "application/json" };
const post = (data: unknown, cookie = "") =>
  new Request(url, { method: "POST", headers: { ...json, cookie }, body: JSON.stringify(data) });
const get = (cookie = "") => new Request(url, { headers: { cookie } });
const limiter = {limit: async () => ({ success: true })};
async function setup(t: import("node:test").TestContext) {
  const env = {
    DB: await database(t), ADMIN_PASSWORD: "spravne-heslo-gympel", LOCAL_DEMO: "true",
    LOGIN_LIMIT: limiter, SEARCH_LIMIT: limiter, REQUEST_LIMIT: limiter, DEVICE_LIMIT: limiter
  };
  return {env, send: (req: Request) => worker.fetch(req, env)};
}

test("studio requires the configured password and a signed session cookie", async t => {
  const {env, send} = await setup(t);

  assert.equal((await send(get())).status, 401);
  assert.equal((await send(get("studio=1.2.3"))).status, 401);
  assert.equal((await send(post({ op: "close", version: 0 }))).status, 401);
  assert.equal((await send(post({ password: "zle-heslo" }))).status, 401);
  const crossSite = post({password:env.ADMIN_PASSWORD});
  crossSite.headers.set("origin","https://other.example");
  assert.equal((await send(crossSite)).status,403);

  const login = await send(post({ password: "spravne-heslo-gympel" }));
  assert.equal(login.status, 200);
  const cookie = login.headers.get("set-cookie") ?? "";
  assert.match(cookie, /HttpOnly/i);
  assert.match(cookie, /Secure/i);
  assert.match(cookie, /Path=\/studio/);
  const session = cookie.split(";")[0];

  assert.equal((await send(get(session))).status, 200);
  assert.equal((await (await send(post({ op: "close", version: 0 }, session))).json()).open, false);

  const tampered = session.slice(0, -1) + (session.endsWith("a") ? "b" : "a");
  assert.equal((await send(get(tampered))).status, 401);

  const logout = await send(post({ op: "logout" }, session));
  assert.match(logout.headers.get("set-cookie") ?? "", /Max-Age=0/i);

  env.ADMIN_PASSWORD = "iny-novy-dlhy-pass";
  assert.equal((await send(get(session))).status, 401, "changing the password ends old sessions");
});

test("production refuses to start a session without a long password", async t => {
  const {env,send} = await setup(t);
  env.ADMIN_PASSWORD = "kratke";
  assert.equal((await send(post({ password: "kratke" }))).status, 503);
  env.ADMIN_PASSWORD = "";
  assert.equal((await send(post({ password: "radio-local" }))).status, 503);
  env.LOGIN_LIMIT = {limit:async()=>({success:false})};
  assert.equal((await send(post({ password: "test" }))).status, 429);
});
