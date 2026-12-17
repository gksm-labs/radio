import { test } from "node:test";
import assert from "node:assert/strict";
import { productionConfig } from "../scripts/config.mjs";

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
