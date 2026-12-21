import { spawn, execFileSync } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseEnv } from "node:util";
import { productionConfig } from "./config.mjs";
import { secureExport } from "./headers.mjs";

const next = "node_modules/next/dist/bin/next";
const wrangler = "node_modules/wrangler/bin/wrangler.js";
const testSitekey = "1x00000000000000000000AA";

// Pass only toolchain settings to local tools, tests and the static build.
const toolEnv = Object.fromEntries([
  "PATH", "HOME", "USER", "USERPROFILE", "SystemRoot", "TEMP", "TMP", "TMPDIR",
  "LANG", "LC_ALL", "TZ", "CI", "TERM", "NO_COLOR", "XDG_CONFIG_HOME", "XDG_CACHE_HOME",
  "NODE_EXTRA_CA_CERTS", "NEXT_TELEMETRY_DISABLED", "WRANGLER_SEND_METRICS", "WRANGLER_HIDE_BANNER"
].filter(key => process.env[key] !== undefined).map(key => [key, process.env[key]]));

function run(args, env = toolEnv) {
  execFileSync(process.execPath, args, {stdio:"inherit", env});
}

function credentials() {
  const config = JSON.parse(readFileSync("wrangler.jsonc", "utf8"));
  const db = config.d1_databases.find(entry => entry.binding === "DB");
  const file = existsSync(".env.deploy") ? parseEnv(readFileSync(".env.deploy", "utf8")) : {};
  return productionConfig(db?.database_id, {...file, ...process.env});
}

function deploy(secrets) {
  const remoteEnv = {
    ...toolEnv,
    CLOUDFLARE_API_TOKEN: process.env.CLOUDFLARE_API_TOKEN,
    CLOUDFLARE_ACCOUNT_ID: process.env.CLOUDFLARE_ACCOUNT_ID
  };
  run([wrangler, "d1", "migrations", "apply", "DB", "--remote", "--force"], remoteEnv);
  const dir = mkdtempSync(join(tmpdir(), "radio-deploy-"));
  try {
    const file = join(dir, "secrets.json");
    writeFileSync(file, JSON.stringify(secrets), {mode:0o600});
    run([wrangler, "deploy", "--no-autoconfig", "--secrets-file", file], remoteEnv);
  } finally {
    rmSync(dir, {recursive:true, force:true});
  }
}

async function local(browser) {
  const dir = browser ? mkdtempSync(join(tmpdir(), "radio-browser-")) : null;
  const persistence = dir ? ["--persist-to", dir] : [];
  const args = [wrangler, "dev", "--local", "--ip", "127.0.0.1", "--port", browser ? "3100" : "8787",
    "--var", "LOCAL_DEMO:true", "--show-interactive-dev-session=false", ...persistence];
  try {
    run([wrangler, "d1", "migrations", "apply", "DB", "--local", "--force", ...persistence]);
    if (!browser) return run(args);
    const server = spawn(process.execPath, args, {stdio:["ignore","pipe","inherit"], env:toolEnv});
    const exit = once(server, "exit");
    server.stdout.pipe(process.stdout);
    try {
      await new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(Error("Wrangler did not start within 30 seconds.")), 30000);
        server.stdout.on("data", chunk => {
          if (/Ready on http/i.test(String(chunk))) { clearTimeout(timer); resolve(); }
        });
        server.once("exit", () => { clearTimeout(timer); reject(Error("Wrangler exited before it was ready.")); });
      });
      const test = spawn(process.execPath, ["tests/browser.mjs"], {
        stdio:"inherit", env:{...toolEnv, RADIO_SCREENSHOTS:process.env.RADIO_SCREENSHOTS}
      });
      const [code] = await once(test, "exit");
      if (code !== 0) throw new Error("The Chrome browser test failed.");
    } finally {
      server.kill();
      await exit;
    }
  } finally {
    if (dir) rmSync(dir, {recursive:true, force:true});
  }
}

async function main(mode) {
  if (!["build","check","deploy","dev","browser"].includes(mode)) throw new Error("Expected one of: build, check, deploy, dev, browser.");
  const production = mode === "deploy" ? credentials() : null;
  if (production || mode === "check") {
    run(["--import", "tsx", "--test", "tests/*.test.ts"]);
    run([next, "typegen"]);
    run(["node_modules/typescript/bin/tsc", "--noEmit"]);
  }
  const sitekey = mode === "build" ? process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY : production?.sitekey ?? testSitekey;
  run([next, "build"], {...toolEnv, NEXT_PUBLIC_TURNSTILE_SITE_KEY: sitekey});
  secureExport();
  if (mode === "build") return;
  if (mode === "dev" || mode === "browser") return local(mode === "browser");
  run([wrangler, "deploy", "--no-autoconfig", "--dry-run"]);
  if (production) deploy(production.secrets);
}

main(process.argv[2]).catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
