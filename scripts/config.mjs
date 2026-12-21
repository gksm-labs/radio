export function productionConfig(id, values) {
  if (!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id) || /^0{8}-0{4}-0{4}-0{4}-0{12}$/.test(id)) {
    throw new Error("Set database_id for DB in wrangler.jsonc to your existing D1 ID or the ID from bun run db:create.");
  }
  const { ADMIN_PASSWORD, TURNSTILE_SECRET_KEY, NEXT_PUBLIC_TURNSTILE_SITE_KEY } = values;
  if (!ADMIN_PASSWORD || ADMIN_PASSWORD.trim().length < 12) {
    throw new Error("ADMIN_PASSWORD must be at least 12 characters long.");
  }
  // Next inlines the sitekey in public JS. Turnstile sitekeys are at most 32 characters.
  if (!/^0x[A-Za-z0-9_-]{14,30}$/.test(NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "")) {
    throw new Error("Set NEXT_PUBLIC_TURNSTILE_SITE_KEY to the production site key, not the secret key.");
  }
  if (!/^0x[A-Za-z0-9_-]{31,}$/.test(TURNSTILE_SECRET_KEY ?? "")) {
    throw new Error("Set TURNSTILE_SECRET_KEY to the production widget's secret key.");
  }
  if (NEXT_PUBLIC_TURNSTILE_SITE_KEY === ADMIN_PASSWORD.trim()) {
    throw new Error("ADMIN_PASSWORD must differ from the public site key.");
  }
  return {sitekey: NEXT_PUBLIC_TURNSTILE_SITE_KEY, secrets: {ADMIN_PASSWORD, TURNSTILE_SECRET_KEY}};
}
