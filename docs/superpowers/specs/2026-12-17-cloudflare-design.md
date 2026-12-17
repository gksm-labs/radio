# Rádio Gympel na Cloudflare

Schválený variant: Cloudflare ako hlavná verzia. Zachovať stránky `/` a `/studio`, ich funkcie a súkromie venovaní. Next.js vyexportuje statické súbory, Worker obslúži pôvodné API, D1 uloží žiadosti, stav aj časy. Na lokálny vývoj použiť Wrangler a oddelenú lokálnu D1. Produkčná D1 začne prázdna, súbor `data/radio.sqlite` sa nemení.

## Prístupy

- Jeden natívny Worker s D1 (zvolené): rovnaká logika lokálne a v produkcii, statické stránky nevyžadujú beh servera. Treba nahradiť synchrónne SQLite transakcie.
- Súbežné udržiavanie Node servera aj Workeru by zachovalo pôvodný spôsob štartu, ale pridalo by druhú implementáciu a testovanie.

## Nasadenie

`npm run cf:dev` pre lokálny vývoj, `npm run cf:check` na kontrolu bez publikovania, `npm run deploy` na migrácie a publikovanie po nastavení D1 a Turnstile. Heslo štúdia a tajný kľúč len na serveri, lokálne testovacie hodnoty nesmú odomknúť verejný Worker. V tomto kroku sa nič nepublikuje ani nezapisuje do účtu Cloudflare.
