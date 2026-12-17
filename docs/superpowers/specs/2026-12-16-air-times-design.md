# Časy vysielania — krátky dizajn

## Zámer a prečo
Študent chce vedieť, či jeho pesničku už hrali, alebo ju zmeškal. Moderátor chce v histórii vidieť, čo sa kedy stalo. Ostatní majú vidieť atmosféru rádia: čo práve hrá a čo hralo naposledy.

## Ciele
1. **Moje žiadosti:** „Odohrané o 14:32“, „Práve hrá od 14:28“, pri ostatných stavoch čas odoslania alebo zmeny stavu.
2. **Štúdio:** pri histórii a práve hrajúcej skladbe čas udalosti.
3. **Verejnosť:** pásik „Vo vysielaní“ s práve hrajúcou skladbou a poslednými odohranými s časom.

## Ne-ciele a anti-ciele
- Žiadny odhad „tvoja pesnička bude o…“ — poradie mení moderátor, dĺžky nemáme spoľahlivo.
- Verejne **nikdy** venovanie, príjemca, ani zamietnuté/preskočené žiadosti.
- Neprepisovať čas odohrania pri presune v poradí alebo skrytí venovania.

## Prístupy
- **A (zvolený):** nové stĺpce `started` a `finished`, doplnené pri prechode stavu; verejný prehľad z existujúceho `GET /api/requests`. Malá migrácia, žiadna nová závislosť, žiadny nový endpoint.
- **B:** odvodiť časy z `updated` — zamietnutý, lebo `updated` sa mení aj pri iných akciách.
- **C:** samostatný denník udalostí — zbytočne veľké pre tri zobrazenia.

## Rozhodnutia o implementácii (moje)
- `started` sa zapíše pri `play`, `finished` pri `finish`, `skip`, `reject`. Oba nullable.
- Staré záznamy: `finished` sa dopočíta z `updated`; `started` ostane neznámy a nezobrazí sa.
- Verejný prehľad: `now` (track + started) a `recent` (max. 5 odohraných: track + finished).
- Formát: dnes „dnes o HH:MM“, inak „D. M. o HH:MM“, slovenské locale, čas servera uložený ako epoch ms.
- Existujúce 12-sekundové obnovovanie na študentskej stránke načíta aj verejný prehľad.

## Ponechané na implementátora
Presné CSS triedy a rozloženie pásika v rámci existujúceho vianočného vzhľadu.
