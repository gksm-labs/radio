import { readdirSync, readFileSync } from "node:fs";
import type { TestContext } from "node:test";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";
import { Store } from "../lib/store";

export async function database(t: TestContext) {
  const mf = new Miniflare(convertV4MiniflareOptions({
    modules: true, script: "export default {}", d1Databases: ["DB"],
    compatibilityDate: "2026-12-01"
  }));
  t.after(() => mf.dispose());
  const db = await mf.getD1Database("DB");
  for (const file of readdirSync("migrations").filter(f => f.endsWith(".sql")).sort()) {
    const statements = readFileSync(`migrations/${file}`, "utf8").split(";").filter(s => s.trim());
    await db.batch(statements.map(s => db.prepare(s)));
  }
  return db;
}

export async function newStore(t: TestContext) {
  return new Store(await database(t));
}
