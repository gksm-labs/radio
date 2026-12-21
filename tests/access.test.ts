import test from "node:test";
import assert from "node:assert/strict";
import { database } from "./database";
import worker from "../worker/index";

const url = "https://radio.example/studio/api";
const json = { "content-type": "application/json" };
const post = (data: unknown, cookie = "") =>
  new Request(url, { method: "POST", headers: { ...json, cookie }, body: JSON.stringify(data) });
const get = (cookie = "") => new Request(url, { headers: { cookie } });
const limiter = {limit: async (_: {key:string}) => ({ success: true })};
async function setup(t: import("node:test").TestContext) {
  const env = {
    DB: await database(t), ADMIN_PASSWORD: "spravne-heslo-gympel", LOCAL_DEMO: "true",
    LOGIN_LIMIT: limiter, SEARCH_LIMIT: limiter, REQUEST_LIMIT: limiter, DEVICE_LIMIT: limiter, READ_LIMIT: limiter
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
  assert.match(cookie, /SameSite=Strict/i);
  assert.match(cookie, /Max-Age=43200\b/);
  assert.match(cookie, /Path=\/studio/);
  const session = cookie.split(";")[0];

  assert.equal((await send(get(session))).status, 200);
  assert.equal((await (await send(post({ op: "close", version: 0 }, session))).json()).open, false);

  const tampered = session.slice(0, -1) + (session.endsWith("a") ? "b" : "a");
  assert.equal((await send(get(tampered))).status, 401);

  const logout = await send(post({ op: "logout" }, session));
  assert.match(logout.headers.get("set-cookie") ?? "", /Max-Age=0/i);
  assert.equal((await send(get(session))).status, 401);

  const second = (await send(post({ password: env.ADMIN_PASSWORD }))).headers.get("set-cookie")!.split(";")[0];
  env.ADMIN_PASSWORD = "iny-novy-dlhy-pass";
  assert.equal((await send(get(second))).status, 401, "changing the password ends old sessions");
});

test("studio logout revokes one device or all devices, and a fresh login still works", async t => {
  const {env, send} = await setup(t);
  const login = async () => (await send(post({password:env.ADMIN_PASSWORD}))).headers.get("set-cookie")!.split(";")[0];
  const one = await login(), two = await login(), three = await login();
  assert.equal((await send(post({op:"logoutAll"}))).status, 401);
  assert.equal((await send(post({op:"logout"}, one))).status, 200);
  assert.equal((await send(get(one))).status, 401);
  assert.equal((await send(get(two))).status, 200);
  const revoked = await send(post({op:"logoutAll"}, two));
  assert.equal(revoked.status, 200);
  assert.match(revoked.headers.get("set-cookie")!, /Max-Age=0/);
  assert.equal((await send(get(two))).status, 401);
  assert.equal((await send(post({op:"close",version:0}, three))).status, 401);
  assert.equal((await send(get(await login()))).status, 200);
});

test("studio sessions expire after 12 hours even without a logout", async t => {
  const {env, send} = await setup(t);
  const login = await send(post({password:env.ADMIN_PASSWORD}));
  const session = login.headers.get("set-cookie")!.split(";")[0];
  const now = Date.now();
  t.mock.method(Date, "now", () => now + 12 * 3600_000);
  assert.equal((await send(get(session))).status, 401);
});

test("read limits cover public, receipt and studio polling without sharing the studio budget", async t => {
  const {env, send} = await setup(t);
  const session = (await send(post({password:env.ADMIN_PASSWORD}))).headers.get("set-cookie")!.split(";")[0];
  const feed = () => new Request(new URL("/api/requests",url));
  const status = () => new Request(new URL("/api/status",url), {method:"POST", headers:json, body:"[]"});
  for (const request of [feed(), status(), get(session)]) {
    const response = await send(request);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "private, no-store");
  }
  const keys:string[] = [];
  env.READ_LIMIT = {limit: async ({key}: {key:string}) => { keys.push(key); return {success:false}; }};
  for (const request of [feed(), status(), get(session)]) assert.equal((await send(request)).status,429);
  assert.notEqual(keys[0],keys[2]);
  assert.notEqual(keys[1],keys[2]);
  assert.equal((await send(post({op:"logout"},session))).status,200);
});

test("search, submission and device limits stop work before provider or D1 writes", async t => {
  const {env,send} = await setup(t);
  const denied = {limit: async () => ({success:false})};
  env.SEARCH_LIMIT = denied;
  assert.equal((await send(new Request(new URL("/api/search",url)))).status,429);
  const submit = (cookie:string) => new Request(new URL("/api/requests",url), {method:"POST",headers:{...json,cookie},body:"{}"});
  env.DEVICE_LIMIT = denied;
  assert.equal((await send(submit("radio-device=sample"))).status,429);
  env.REQUEST_LIMIT = denied;
  assert.equal((await send(submit(""))).status,429);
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
