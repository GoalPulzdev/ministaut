# Fase 3: tre designretninger

Skisser for valg i G3. Ingen kode på nettsiden er endret.

Alle tall er ekte målinger, hentet fram til 25. desember 2026. Tribunekartet bruker den verifiserte geometrien i `web/assets/stadium-layout.mjs`. Bare den lange kamptittelen i «Spesielle tilfeller» er et oppdiktet eksempel.

Alle retninger har samme meny: Oversikt, Kamper, Sesongkort, Historikk.

## A. Supporterens kampdag

![A forside](A-forside.png)

Svart og hvitt med stor skrift. Hver prikk er ti sitteplasser, så tallet får en størrelse du kan se.

- **Sterkt:** egen identitet, lett å forstå med en gang, godt å dele.
- **Svakt:** minst plass til detaljer. Felt og sammenligning krever egne sider.
- **Stadionbilde:** ikke med i skissen. Det kan legges øverst om rettighetene er i orden.

[Molde-kampen](A-kamp.png) · [Mobil forside](A-forside-mobil.png) · [Mobil kamp](A-kamp-mobil.png) · [Spesielle tilfeller](A-tilstander.png)

## B. Ministaut data lab

![B sammenligning](B-kamp.png)

Lys arbeidsflate med alle arrangementer i en fast liste, og graf og tabell med samme tall.

- **Sterkt:** best til å sammenligne kamper og finne detaljer.
- **Svakt:** mest nøktern, og på mobil havner listen under innholdet.

[Forside](B-forside.png) · [Mobil forside](B-forside-mobil.png) · [Mobil sammenligning](B-kamp-mobil.png) · [Spesielle tilfeller](B-tilstander.png)

## C. Stadionpuls

![C Molde-kampen](C-kamp.png)

Kartet er siden. Tidslinjen under flytter hele kartet til en annen dag.

- **Sterkt:** svarer direkte på hvor det er plass, og viser hvordan feltene ble tomme.
- **Svakt:** mest å bygge. Kart for gamle dager krever ferdige sammendrag i databasen. På mobil vises antallet når du trykker på et felt.

[Forside](C-forside.png) · [Mobil forside](C-forside-mobil.png) · [Mobil kamp](C-kamp-mobil.png) · [Spesielle tilfeller](C-tilstander.png)

## Anbefaling

C som grunnlag, med sammenligningen fra B under Historikk og prikkbildet fra A til delingskort. Supporteren vil først vite hvor det er plass, og kartet er det bare Ministaut som har.

## Teknisk

Skrifter er Schibsted Grotesk (A), IBM Plex Sans (B) og Barlow (C), alle fra Google Fonts med åpen lisens. Skissene er tegnet i 1440 og 390 piksler uten vannrett rulling. Kontroll med tastatur og skjermleser gjøres når valgt retning bygges.
