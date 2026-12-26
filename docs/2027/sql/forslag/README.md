# SQL-forslag for 2027

**Ikke anvendt.** Skal bare kjøres etter eksplisitt godkjenning fra Tom.

| Fil | Innhold |
|---|---|
| `0001_datakontrakt.sql` | Nye kolonner for type, intervall, salgsomfang og feltstatus, en tabell for kvalitetsflagg, og metadata for de åtte arrangementene |
| `0002_lagre_maaling.sql` | Lagrer kamp, måling og felt i ett steg. Feiler noe, lagres ingenting |
| `0003_varselko.sql` | Kø for varsler. Et varsel er først ferdig når leverandøren har tatt imot |

Hver fil har en egen `_rollback.sql`. Forslagene er uavhengige av hverandre.

## Testet 26.12.2026

| Kontroll | Resultat |
|---|---|
| Alle tre forslag på lokal PostgreSQL 16 med alle 3 978 målinger | Identisk sjekksum før, etter og etter tilbakeføring. Skjemaet er likt utgangspunktet etterpå |
| `supabase/tests` på Postgres 17 i minnet | 28 av 28 |
| Mottak og varsler kjørt i Deno mot lokal database og simulert leverandør | Lagring, dobbel innsending, nedetid og nytt forsøk virker |
| 30 samtidige innsendinger av samme måling på PostgreSQL 16 | Én lagret, 29 meldt som doble, 60 felt |
| Vanlig nettleser | Kan ikke kalle funksjonene, lese varselkøen eller lese notater |
| `0001`: innsending uten de nye feltene, og MatchScore-rollens lesing | Virker som før |

Produksjon kjører 17.6. Prøv likevel alt på en kopi der før bruk. Ingen ekte varsler er sendt.

## Rekkefølge ved innføring

Skanneren må stå stille eller ha tom kø mens mottaket byttes. Den prøver på nytt selv hvis noe feiler.

1. `0001`. Sesongkortene får forventet intervall 720 minutter, som må stemme med Scanner Control. Nye kamper får `unknown` til registreringen sender type.
2. `0002`, og deretter `ministaut-ingest` og `ministaut-koteng-ingest`.
3. Kontroller at hemmelighetene `VAPID_CONTACT` og `MINISTAUT_SITE_URL` er satt. Den første er nå påkrevd. Den andre må være `https://matchscore.no/ministaut/` eller utelates.
4. `0003`, og deretter `ministaut-push-notify`. Planen på hvert tiende minutt er uendret.

Ved tilbakeføring rulles edge-funksjonen tilbake før SQL-en.

## Oppførsel som endres

- Samme måling sendt på nytt gir samme svar som før. Samme id med andre tall ble tidligere overskrevet, og avvises nå med 409.
- En databasefeil under innlogging gir 503 i stedet for 401.
- Et varsel som feiler, prøves på nytt i opptil åtte forsøk. Varsler om nye billetter utløper etter tre timer.
- Varselet heter «Flere ledige», ikke «Nye billetter», for det er bare endringen i ledige plasser vi har målt.
- Målinger eldre enn tre timer og skjulte arrangementer varsler ikke.
- Arrangementer uten avspark beholder varslene sine.
