import { test } from "node:test";
import assert from "node:assert/strict";
import { productionConfig } from "../scripts/config.mjs";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync, symlinkSync } from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";

test("deploy rejects placeholder bindings, missing secrets and demo keys before remote writes", () => {
  const id = "17c5c615-cb3f-4dc2-a813-2b3a4307faba";
  const values = {
    ADMIN_PASSWORD: "test-password-for-config",
    TURNSTILE_SECRET_KEY: "0x" + "S".repeat(33),
    NEXT_PUBLIC_TURNSTILE_SITE_KEY: "0x" + "P".repeat(22)
  };
  assert.throws(() => productionConfig("00000000-0000-0000-0000-000000000000", values), /database_id/);
  assert.throws(() => productionConfig(id, {...values, ADMIN_PASSWORD:"radio-local"}), /ADMIN_PASSWORD/);
  assert.throws(() => productionConfig(id, {...values, TURNSTILE_SECRET_KEY:""}), /TURNSTILE_SECRET_KEY/);
  assert.throws(() => productionConfig(id, {...values, NEXT_PUBLIC_TURNSTILE_SITE_KEY:"1x00000000000000000000AA"}), /SITE_KEY/);
  assert.throws(() => productionConfig(id, {...values, TURNSTILE_SECRET_KEY:"2x0000000000000000000000000000000AA"}), /SECRET_KEY/);
  assert.throws(() => productionConfig(id, {...values,
    NEXT_PUBLIC_TURNSTILE_SITE_KEY: values.TURNSTILE_SECRET_KEY,
    TURNSTILE_SECRET_KEY: values.NEXT_PUBLIC_TURNSTILE_SITE_KEY
  }), /SITE_KEY|SECRET_KEY/);
  assert.throws(() => productionConfig(id, {...values, ADMIN_PASSWORD:values.NEXT_PUBLIC_TURNSTILE_SITE_KEY}), /ADMIN_PASSWORD/);
  const result = productionConfig(id, {...values, CLOUDFLARE_API_TOKEN:"never-upload"});
  assert.equal(result.sitekey, values.NEXT_PUBLIC_TURNSTILE_SITE_KEY);
  assert.deepEqual(result.secrets, {ADMIN_PASSWORD:values.ADMIN_PASSWORD, TURNSTILE_SECRET_KEY:values.TURNSTILE_SECRET_KEY});
});

// Exercise the real CLI in a disposable checkout. Only the child tools are stand-ins.
test("deployment restricts child credentials, stops on failed checks and removes temporary secrets", t => {
  const cwd = mkdtempSync(join(tmpdir(),"radio-cli-"));
  t.after(() => rmSync(cwd,{recursive:true,force:true}));
  const env = {
    ...process.env, ADMIN_PASSWORD:"deployment-test-password",
    TURNSTILE_SECRET_KEY:"0x" + "S".repeat(33), NEXT_PUBLIC_TURNSTILE_SITE_KEY:"0x" + "P".repeat(22),
    CLOUDFLARE_API_TOKEN:"only-for-remote-wrangler", CLOUDFLARE_ACCOUNT_ID:"test-account",
    CI_PRIVATE_TOKEN:"other-job"
  };
  const write = (file:string, text:string) => {
    mkdirSync(join(cwd,file,".."),{recursive:true});
    writeFileSync(join(cwd,file),text);
  };
  write("wrangler.jsonc", JSON.stringify({d1_databases:[{binding:"DB", database_id:"17c5c615-cb3f-4dc2-a813-2b3a4307faba"}]}));
  write("public/_headers",readFileSync("public/_headers","utf8"));
  write("out/index.html","<script>console.log(1)</script>");
  const stub = `
    const fs = require("node:fs");
    const args = process.argv.slice(2);
    const file = args[args.indexOf("--secrets-file")+1];
    const secrets = args.includes("--secrets-file") ? JSON.parse(fs.readFileSync(file, "utf8")) : undefined;
    const stage = args[0] || "check";
    fs.appendFileSync("calls", JSON.stringify({stage, args,
      privateEnv: !!(process.env.ADMIN_PASSWORD || process.env.TURNSTILE_SECRET_KEY || process.env.CI_PRIVATE_TOKEN),
      cloud: process.env.CLOUDFLARE_API_TOKEN, site: process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY, secrets
    })+"\\n");
    if (fs.existsSync("fail-"+stage) || (secrets && fs.existsSync("fail-publish"))) process.exit(1);
  `;
  for (const file of ["tests/sample.test.ts","node_modules/next/dist/bin/next","node_modules/typescript/bin/tsc","node_modules/wrangler/bin/wrangler.js"]) write(file,stub);
  symlinkSync(resolve("node_modules/tsx"),join(cwd,"node_modules/tsx"),"junction");
  function run(mode:string) {
    write("calls","");
    execFileSync(process.execPath,[resolve("scripts/cloudflare.mjs"),mode],{cwd,env,stdio:"pipe"});
  }
  const calls = () => readFileSync(join(cwd,"calls"),"utf8").trim().split("\n").map(line => JSON.parse(line));
  run("check");
  const check = calls();
  assert.ok(check.every(c => !c.cloud && !c.privateEnv));
  assert.ok(check.at(-1).args.includes("--dry-run"));
  assert.ok(!check.some(c => c.args.includes("--remote") || c.secrets));
  write("fail-build","");
  assert.throws(() => run("deploy"));
  assert.equal(calls().at(-1).stage,"build");
  rmSync(join(cwd,"fail-build"));
  write("fail-publish","");
  assert.throws(() => run("deploy"));
  const steps = calls();
  assert.ok(steps.every(c => !c.privateEnv));
  assert.ok(steps.slice(0,-2).every(c => !c.cloud));
  assert.equal(steps.find(c => c.stage === "build").site,env.NEXT_PUBLIC_TURNSTILE_SITE_KEY);
  assert.ok(steps.at(-3).args.includes("--dry-run"));
  assert.ok(steps.at(-2).args.includes("--remote"));
  assert.ok(steps.slice(-2).every(c => c.cloud === env.CLOUDFLARE_API_TOKEN));
  assert.deepEqual(steps.at(-1).secrets,{ADMIN_PASSWORD:env.ADMIN_PASSWORD,TURNSTILE_SECRET_KEY:env.TURNSTILE_SECRET_KEY});
  assert.ok(!existsSync(steps.at(-1).args.at(-1)));
});
