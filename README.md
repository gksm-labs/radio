# Rádio Gympel

Žiadosti o pesničky pre Gymnázium Karola Štúra v Modre. Rozhranie pre študentov je na `/`, štúdio na `/studio`.

## Lokálny vývoj bez účtu Cloudflare

Na inštaláciu a spúšťanie skriptov používaj Bun. Next.js, Wrangler a testy potrebujú aj Node.js 24. Wrangler je súčasťou projektu. Next.js zostaví statické stránky do `out/`, Wrangler obslúži stránky aj Worker a pripojí lokálnu D1.

```sh
bun install --frozen-lockfile
bun run cf:dev
```

Otvor [rádio](http://127.0.0.1:8787) a [štúdio](http://127.0.0.1:8787/studio). Heslo je `radio-local`, Turnstile používa verejné testovacie kľúče. Na overenie Turnstile a vyhľadávanie potrebuješ internet. `bun run dev` a `bun run start` sú skratky pre `cf:dev`. Pri zmene stránok, CSS alebo migrácií reštartuj príkaz, aby sa obnovil export. Zmeny Workera sleduje Wrangler.

Lokálne migrácie sa aplikujú automaticky do `.wrangler/state/`. Samostatne ich spustíš cez `bun run db:migrate:local`. Stará databáza `data/radio.sqlite` sa nečíta, nemaže ani nenahráva. Nová lokálna aj vzdialená D1 začínajú prázdne a majú oddelené dáta.

## Prvé nasadenie na Cloudflare

1. Spusť `bun install --frozen-lockfile` a `bun run cf:login`. Pri viacerých účtoch nastav `CLOUDFLARE_ACCOUNT_ID` na správny účet. Na prvé použitie `workers.dev` si v Cloudflare Workers & Pages nastav subdoménu účtu.
2. Spusť **raz** `bun run db:create`. Vytvorí vzdialenú databázu `radio-gympel`. Skopíruj jej UUID z výstupu do `d1_databases[0].database_id` vo [wrangler.jsonc](wrangler.jsonc) namiesto núl. Ak už máš D1 pre rádio, použi jej názov a ID. Konfiguráciu ponechaj vo formáte JSON bez komentárov, číta ju aj skript.
3. V Cloudflare Turnstile vytvor widget typu **Managed**. Povoľ hostname `radio-gympel.<tvoja-subdoména>.workers.dev` a prípadnú vlastnú doménu, bez `https://` a ciest.
4. Skopíruj `.env.example` do `.env.deploy` a doplň tri hodnoty. `ADMIN_PASSWORD` je jedinečné heslo štúdia (aspoň 12 znakov). `NEXT_PUBLIC_TURNSTILE_SITE_KEY` je verejný kľúč prehliadača. `TURNSTILE_SECRET_KEY` je tajný kľúč toho istého widgetu. Súbor `.env.deploy` je ignorovaný Gitom. Premenné prostredia majú prednosť pred súborom.
5. Z koreňa projektu spusti:

   ```sh
   bun run deploy
   ```

Skript skontroluje nastavenia, spustí testy a kontrolu typov, zostaví web s verejným kľúčom a preverí balík cez `wrangler deploy --dry-run`. Potom aplikuje čakajúce migrácie do vzdialenej D1 a publikuje Worker so statickými súbormi. Heslo a tajný kľúč odovzdáva cez `--secrets-file` ako Workers Secrets. Migrácie aj publikovanie sú samostatné kroky: ak publikovanie zlyhá, migrácie zostávajú aplikované. Po oprave zopakuj `bun run deploy`. Nové migrácie pridávaj ako ďalší očíslovaný súbor do `migrations/`.

Pri ďalších zmenách stačí `bun run deploy`. Nepublikuj priamo `out/` z `cf:dev` alebo `cf:check`: obsahuje testovací kľúč. V CI nastav tri hodnoty z `.env.example`, `CLOUDFLARE_ACCOUNT_ID` a `CLOUDFLARE_API_TOKEN` s oprávneniami upravovať Workers Scripts a D1. Cloudflare token patrí do prostredia CI, nie do webu.

Pre vlastnú doménu pridaj v **Workers & Pages → radio-gympel → Settings → Domains & Routes → Add → Custom Domain** napríklad `radio.gksm.sk`. Povoľ ju aj v Turnstile. Otvor `/studio` cez túto adresu, aby na ňu smeroval QR kód. Vyskúšaj vyhľadanie, odoslanie a moderovanie z telefónu.

## Prihlásenie do štúdia

Štúdio používa spoločné heslo `ADMIN_PASSWORD`. Podpísaná HttpOnly cookie platí 12 hodín. Nasadenie nového hesla zruší platnosť starých relácií. Worker využíva Cloudflare Rate Limiting pre prihlásenia, vyhľadávania, žiadosti z IP a žiadosti podľa zariadenia. Limity vo `wrangler.jsonc` sa počítajú samostatne pre každú lokalitu Cloudflare.

## Vysielanie

- Hľadanie používa YouTube Music a pri výpadku alebo prázdnom zozname YouTube cez neoficiálnu knižnicu `youtubei.js`, bez používateľských cookies. Pre videá je aj samostatný prepínač. Ponuka nie je zaručená; pri problémoch sa dá vložiť odkaz alebo použiť „Zadať ručne“.
- Prijímajú sa odkazy na skladby `open.spotify.com/track/...`, videá YouTube, `youtu.be` aj YouTube Music. Moderátor vie pri ručnom zadaní otvoriť predvyplnené vyhľadávanie.
- Žiadosti schváľ alebo zamietni. Značka explicitného obsahu závisí od údajov vyhľadávača a slúži len ako pomôcka. Skladbu aj venovanie skontroluj pred odvysielaním. Venovanie môžeš vynechať samostatne.
- V štúdiu klikni na **Prehrať cez Spotify**. Pri žiadosti s odkazom zo Spotify sa otvorí priamo skladba. Pri ostatných sa na Spotify otvorí vyhľadávanie podľa názvu a interpreta. Vyber správnu verziu a spusti ju v prehrávači. Ak Spotify vyžaduje prihlásenie, aj pri skladbe zo Spotify môžeš použiť **Dohľadať na YouTube**.
- V poradí upravuj pozície šípkami. Tlačidlá v štúdiu menia stav, neovládajú prehrávač. Príjem môžeš pozastaviť a znovu otvoriť.
- „Moje žiadosti“ uchová v prehliadači posledných 25 súkromných odkazov. Odkaz ukazuje stav pesničky bez venovania, vrátane času odoslania, spustenia („Práve hrá od…“) a odohrania („Odohrané dnes o…“, pri starších s dátumom). Čas spustenia pri žiadostiach zo staršej verzie databázy neexistuje, preto sa nezobrazuje.
- Pod formulárom je verejná časť **Vo vysielaní**: práve hrajúca skladba a posledných päť odohraných s časom. Nikdy neobsahuje venovania, mená príjemcov ani zamietnuté či preskočené žiadosti. Obnovuje sa každých 30 sekúnd, súkromné stavy každých 10 sekúnd. Na skrytej karte sa študentské obnovovanie pozastaví.
- V štúdiu je pri histórii a práve hrajúcej skladbe čas udalosti. Čas odohrania sa nemení pri presune v poradí ani pri skrytí venovania; po vrátení preskočenej skladby do poradia sa pri novom spustení zapíše nový čas. Žiadosti s venovaniami ostávajú v D1.

## Overenie

- `bun run cf:check` – testy s lokálnou D1, typy, statický build a Wrangler dry-run bez vzdialených zmien a bez prihlásenia.
- `bun run test:browser` – test cez lokálny Wrangler s dočasnou D1 a testovacím Turnstile. Potrebuje Google Chrome, internet a voľný port 3100. Overí formulár, prihlásenie, moderovanie, časy a súkromie venovaní.
- `bun run test` – samotné testy logiky a lokálnej D1. `bun run typecheck` – kontrola typov.

Logo školy pochádza z [EduPage GKŠM](https://gymmo.edupage.org/). Písmo Space Grotesk je poskytované lokálne cez Fontsource.
