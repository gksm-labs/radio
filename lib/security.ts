import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { Buffer } from "node:buffer";
import { InputError } from "./store";

const sessionHours = 12;

function sign(password: string, value: string) {
  return createHmac("sha256", password).update(value).digest("hex");
}
function equal(a: string, b: string) {
  return a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
}
export function cookie(req: Request, name: string) {
  return req.headers.get("cookie")?.split(";").map(s => s.trim())
    .find(pair => pair.startsWith(`${name}=`))?.slice(name.length + 1) ?? "";
}

// Stateless session: changing ADMIN_PASSWORD invalidates every existing cookie.
export function session(input: string | null, password: string, local: boolean) {
  let value = "";
  if (input !== null) {
    if (!password || (!local && password.trim().length < 12)) throw new InputError("Správca musí nastaviť ADMIN_PASSWORD (aspoň 12 znakov).", 503);
    if (!equal(sign(password, "pass:" + input), sign(password, "pass:" + password))) throw new InputError("Nesprávne heslo.", 401);
    const body = `${Date.now() + sessionHours * 3_600_000}.${randomBytes(16).toString("hex")}`;
    value = `${body}.${sign(password, body)}`;
  }
  const maxAge = value ? sessionHours * 3600 : 0;
  return Response.json({ok:true}, {headers:{
    "Set-Cookie": `studio=${value}; Path=/studio; Max-Age=${maxAge}; HttpOnly; SameSite=Strict${local ? "" : "; Secure"}`
  }});
}

export function authorize(req: Request, password: string, local: boolean) {
  const value = cookie(req, "studio");
  const [expires, nonce, mac] = value.split(".");
  if (!password || (!local && password.trim().length < 12) || !/^\d{13}\.[a-f0-9]{32}\.[a-f0-9]{64}$/.test(value) ||
      Number(expires) <= Date.now() || !equal(mac, sign(password, `${expires}.${nonce}`))) {
    throw new InputError("Prihlás sa do štúdia.", 401);
  }
}

export async function verifyToken(token: string, host: string, secret: string, local = false) {
  if (!secret || (!local && /^[123]x0{10}/.test(secret))) return false;
  const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ secret, response: token }), signal: AbortSignal.timeout(6000)
  }).catch(() => null);
  if (!response?.ok) return false;
  const data = await response.json();
  if (!data.success) return false;
  if (local) return true;
  return data.action === "request_song" && data.hostname === host;
}

export async function body(req: Request) {
  if (req.headers.get("content-type")?.split(";")[0] !== "application/json" ||
      (req.headers.has("origin") && req.headers.get("origin") !== new URL(req.url).origin)) {
    throw new InputError("Neplatná požiadavka.", 403);
  }
  if (!req.body) throw new InputError("Chýbajú údaje.");
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    if ((size += value.length) > 16384) {
      await reader.cancel();
      throw new InputError("Požiadavka je príliš veľká.", 413);
    }
    chunks.push(value);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString("utf8")); }
  catch { throw new InputError("Chybné údaje."); }
}

export function failure(e: unknown) {
  if (e instanceof InputError) return Response.json({ error: e.message, priorReceipt: e.priorReceipt }, { status: e.status });
  console.error(e instanceof Error ? e.name : "Server error");
  return Response.json({ error: "Rádio je dočasne nedostupné. Skús to znova." }, { status: 500 });
}
