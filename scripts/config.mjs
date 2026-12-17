export function productionConfig(id, values) {
  if (!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id) || /^0{8}-0{4}-0{4}-0{4}-0{12}$/.test(id)) {
    throw new Error("Nastav database_id pre DB vo wrangler.jsonc podľa výstupu bun run db:create.");
  }
  const { ADMIN_PASSWORD, TURNSTILE_SECRET_KEY, NEXT_PUBLIC_TURNSTILE_SITE_KEY } = values;
  if (!ADMIN_PASSWORD || ADMIN_PASSWORD.trim().length < 12) {
    throw new Error("ADMIN_PASSWORD musí mať aspoň 12 znakov.");
  }
  // Next inlines the sitekey in public JS. Turnstile sitekeys are at most 32 characters.
  if (!/^0x[A-Za-z0-9_-]{14,30}$/.test(NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "")) {
    throw new Error("Nastav produkčný NEXT_PUBLIC_TURNSTILE_SITE_KEY. Skontroluj, či si nezamenil kľúče.");
  }
  if (!/^0x[A-Za-z0-9_-]{31,}$/.test(TURNSTILE_SECRET_KEY ?? "")) {
    throw new Error("Nastav produkčný TURNSTILE_SECRET_KEY.");
  }
  if (NEXT_PUBLIC_TURNSTILE_SITE_KEY === ADMIN_PASSWORD.trim()) {
    throw new Error("ADMIN_PASSWORD sa nesmie zhodovať s verejným kľúčom.");
  }
  return {sitekey: NEXT_PUBLIC_TURNSTILE_SITE_KEY, secrets: {ADMIN_PASSWORD, TURNSTILE_SECRET_KEY}};
}
