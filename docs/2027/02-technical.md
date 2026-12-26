# Fase 2: teknisk fundament

Status 26.12.2026. Alt ligger i draft-PR-er. Ingenting er slått sammen, publisert, kjørt i produksjonsdatabasen eller deployet.

## Leveranser

| PR | Innhold | Avhenger av |
|---|---|---|
| #39 | SQL `0001`: datakontrakt (type, intervall, feltstatus, kvalitetsflagg) | #38 |
| #40 | Prøveprognose med ett spenn | – |
| #41 | Nettsiden: sesongkort for seg, riktige rekorder, 12-timers måling, full historikk. Tar inn #32 | #40 |
| #42 | SQL `0002` og `0003`, nye versjoner av tre edge-funksjoner, databasetester og denne rapporten | #39 |
| #43 | Skannertestene i GitHub Actions | – |

Grenene kan slås sammen uten konflikt, og testene består samlet.

## Krav i manualen

| Krav | Status | Løsning |
|---|---|---|
| P1-01 atomisk inntak | Løst, ikke innført | `0002`: kamp, måling og felt i én transaksjon. Samme måling på nytt gir ingen dobling, avvikende tall med samme id avvises |
| P1-02 historikk og prognose | Løst | Rekorder, «Trøkk» og prognose bruker bare sammenlignbare kamper. Konklusjoner skjules når målingen er for gammel. Grafen brytes ved hull |
| P1-03 pålitelig varsling | Løst, ikke innført | `0003`: kø med inntil åtte forsøk. Ingen varsler på gamle målinger, endrede låser eller skjulte kamper |
| P2-04 historikk i stor skala | Delvis | Sidevis henting av hele serien, høyst fire samtidige felthentinger per kamp, felthistorikk først når leseren kommer dit. Se måling under |
| P2-05 feil-isolasjon | Løst | Feil hos én arena skjuler ikke den andre |
| P2-06 drift og skannerlås | Uendret | 53 av 53 tester i Scanner Control. Lås mellom flere PC-er er ikke nødvendig så lenge bare én PC skanner. Avlesning av PC-en gjenstår |
| P2-07 sesongkort og innganger | Delvis | Lagret type brukes når den finnes, ellers tittelen. Nettsiden må be om de nye kolonnene etter at `0001` er kjørt. Innganger er på plass for 59 av 60 felt |
| CI | Løst | Web, skanner, Scanner Control, Koteng og Supabase testes ved endring |

## Tester

| Del | Resultat |
|---|---|
| Web | 9 testfiler, røyktest og eslint består |
| Supabase på Postgres 17 i minnet | 28 av 28 |
| Skanner, Scanner Control, Koteng V2.4 | 55, 53 og 60 bestått |
| Edge-funksjoner i Deno mot lokal database | Lagring, dobling, avvisning, nedetid og nytt forsøk virker |
| 30 samtidige innsendinger av samme måling | Én lagret, 29 meldt som doble |
| SQL `0001`–`0003` på alle 3 978 målinger | Identisk sjekksum før, etter og etter tilbakeføring |

To skannertester ventet 3 timers intervall. Standarden er 1 time, og testene er rettet. Skannerkoden er ikke endret.

## Mengde data på forsiden

Målt lokalt mot en kopi av datakilden.

| Arkiv | Dagens side | Ny side |
|---|---|---|
| Dagens 8 arrangementer | 145 kall, 11,5 MB | 15 kall, 0,4 MB |
| 50 Lerkendal-arrangementer uten ekstra feltdata | 2 440 kall, 16,4 MB | 105 kall, 5,1 MB |

En kampside henter fortsatt 7–9 MB når leseren kommer til sammenligningen. Før arkivet vokser må databasen levere ferdige sammendrag per kamp og felt. Det bør utformes sammen med historikksiden i fase 4, når designet er valgt.

## Funnet underveis

- `ministaut-ingest` i Git var ikke versjonen som kjører. Den nye bygger på den kjørende.
- Varslene lenker i koden til en gammel adresse om ikke `MINISTAUT_SITE_URL` er satt i Supabase. Verdien der er ikke kontrollert.
- En databasefeil i dagens varselkjøring kan slette alle varslene til en kamp.
- Rå gjennomgang av grener og historikk etter kjente nøkkelformater ga ingen treff.

## Gjenstår før innføring

1. Prøvekjøring på en kopi i Supabase med Postgres 17.6.
2. Varselprøve med én kontrollert mottaker.
3. Avlesning av skanner-PC-en, og 720 minutter på begge sesongkortene.
4. `ministaut-register-match` må sende type når `0001` er innført.

Tilbakeføring står i `docs/2027/sql/forslag/README.md`. Nettsiden rulles tilbake ved å synkronisere forrige commit.
