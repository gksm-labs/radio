import type { D1Database, RateLimit } from "@cloudflare/workers-types";
import { z } from "zod";
import { operations } from "../lib/queue";
import { authorize, body, cookie, failure, login, logout, verifyToken } from "../lib/security";
import { InputError, Store } from "../lib/store";
import { submit } from "../lib/submission";
import { searchResponse } from "./search";

type Env = {
  DB: D1Database;
  ADMIN_PASSWORD?: string;
  TURNSTILE_SECRET_KEY?: string;
  LOCAL_DEMO?: string;
  LOGIN_LIMIT: RateLimit;
  SEARCH_LIMIT: RateLimit;
  REQUEST_LIMIT: RateLimit;
  DEVICE_LIMIT: RateLimit;
  READ_LIMIT: RateLimit;
};

const action = z.object({
  op: z.enum(operations), id: z.number().int().positive().optional(), version: z.number().int().nonnegative()
});
const receipts = z.array(z.string().regex(/^[a-f0-9]{48}$/)).max(25);

async function limit(binding: RateLimit, key: string) {
  if (!(await binding.limit({key})).success) {
    throw new InputError("Priveľa pokusov. O chvíľu to skús znova.", 429);
  }
}

async function route(req: Request, env: Env): Promise<Response> {
  const url = new URL(req.url);
  const local = env.LOCAL_DEMO === "true" && ["127.0.0.1", "localhost"].includes(url.hostname);
  const address = req.headers.get("cf-connecting-ip") || "local";
  const db = new Store(env.DB);
  const path = `${req.method} ${url.pathname}`;

  if (path === "GET /api/search") {
    await limit(env.SEARCH_LIMIT, address);
    return searchResponse(url.searchParams);
  }
  if (path === "GET /api/requests") {
    await limit(env.READ_LIMIT, `broadcast:${address}`);
    return Response.json(await db.broadcast());
  }
  if (path === "POST /api/requests") {
    await limit(env.REQUEST_LIMIT, address);
    const device = cookie(req, "radio-device");
    if (device) await limit(env.DEVICE_LIMIT, device);
    const secret = local ? "1x0000000000000000000000000000000AA" : env.TURNSTILE_SECRET_KEY ?? "";
    const receipt = await submit(db, await body(req), token => verifyToken(token, url.hostname, secret, local));
    const response = Response.json({receipt});
    if (!device) response.headers.set("Set-Cookie",
      `radio-device=${crypto.randomUUID()}; Path=/api; Max-Age=86400; HttpOnly; SameSite=Lax${local ? "" : "; Secure"}`);
    return response;
  }
  if (path === "POST /api/status") {
    await limit(env.READ_LIMIT, `status:${address}`);
    const result = receipts.safeParse(await body(req));
    if (!result.success) throw new InputError("Neplatný odkaz.");
    return Response.json(await db.status(result.data));
  }
  if (path === "GET /studio/api" || path === "POST /studio/api") {
    if (req.method === "GET") await limit(env.READ_LIMIT, `studio:${address}`);
    const password = local ? "radio-local" : env.ADMIN_PASSWORD ?? "";
    const data = req.method === "POST" ? await body(req) : null;
    if (typeof data?.password === "string") {
      await limit(env.LOGIN_LIMIT, address);
      return login(env.DB, data.password, password, local);
    }
    const sessionId = await authorize(env.DB, req, password, local);
    if (req.method === "POST") {
      if (data?.op === "logout" || data?.op === "logoutAll") {
        return logout(env.DB, sessionId, data.op === "logoutAll", local);
      }
      const result = action.safeParse(data);
      if (!result.success) throw new InputError("Neplatná akcia.");
      await db.update(result.data);
    }
    const param = url.searchParams.get("history");
    const page = param && /^\d{1,6}$/.test(param) ? Number(param) : undefined;
    return Response.json(await db.snapshot(page));
  }
  return Response.json({error:"Neznáma adresa."}, {status:404});
}

export default {
  async fetch(req: Request, env: Env) {
    const response = await route(req, env).catch(failure);
    if (!response.headers.has("Cache-Control")) response.headers.set("Cache-Control", "private, no-store");
    response.headers.set("X-Content-Type-Options", "nosniff");
    return response;
  }
};
