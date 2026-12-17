# Rádio Gympel

Študenti GKŠM pošlú pesničku zo svojho mobilu bez účtu. Moderátori ju skontrolujú a pustia v správnom poradí v školskom rozhlase. Dátum v hlavičke sa nezobrazuje.

## Spôsoby vyhľadávania

Samotné odkazy nútia študenta prepínať aplikácie. iTunes používateľ vylúčil. Predvolená kvóta YouTube Data API je 100 vyhľadávaní denne. Volíme YouTube.js bez prihlasovania, najskôr YouTube Music, potom videá z YouTube. Rozhranie je neoficiálne, preto musí fungovať aj vloženie odkazu a ručné zadanie interpreta a názvu počas výpadku vyhľadávača.

## Študent

Jedno vyhľadávacie pole. Mobil rozpozná odkazy Spotify, YouTube, YouTube Music, vyhľadáva po 300 ms, ruší staré požiadavky a krátkodobo uchová výsledky. Server zdieľa výsledky medzi klientmi. Študent môže pridať adresáta a krátke venovanie. Každé odoslanie overí server cez Cloudflare Turnstile. Súkromný odkaz ukáže stav bez zverejnenia iných žiadostí.

## Štúdio

Panel s heslom, QR kódom pre návštevníkov a vypínačom príjmu. Po schválení sa skladby zoradia podľa príchodu, moderátor ich môže presunúť. Duplicity označiť, venovania uchovať samostatne. Moderátor môže vynechať venovanie, zamietnuť žiadosť, otvoriť zdroj alebo dohľadať skladbu, označiť práve hrajúcu a odohranú skladbu. Ručné prehrávanie v pôvodnej službe. Bez platených filtrov. Zmeny sa prejavia na ostatných zariadeniach.

## Vizuál

Space Grotesk, školské logo, ilustrácia rádia, výrazný nadpis a vlna. Kobalt #244AD7, jantár #FFBA00, atrament #091B45, ľad #F4F8FF, biela #FFFFFF. Na mobile je formulár v jednom stĺpci; na väčšej obrazovke je výber vedľa ilustrácie. Štúdio dáva prednosť čitateľnosti poradia.
