import { createHash } from "node:crypto";
import { globSync, readFileSync, writeFileSync } from "node:fs";

// Next's static pages contain inline hydration scripts that change on every build.
// Only authorize the exact scripts emitted by this export.
export function secureExport() {
  const hashes = new Set();
  for (const file of globSync("out/**/*.html")) {
    const html = readFileSync(file, "utf8").replace(/\r\n?/g, "\n");
    for (const [,script] of html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)) {
      if (script) hashes.add(`'sha256-${createHash("sha256").update(script).digest("base64")}'`);
    }
  }
  const template = readFileSync("public/_headers", "utf8");
  if (!hashes.size || !template.includes("script-src 'self'")) {
    throw new Error("Cannot apply the script policy to the static export.");
  }
  const headers = template.replace("script-src 'self'", `script-src 'self' ${[...hashes].join(" ")}`);
  if (headers.split("\n").some(line => line.length > 2000)) {
    throw new Error("The generated _headers file exceeds Cloudflare's 2,000-character line limit.");
  }
  writeFileSync("out/_headers", headers);
}
