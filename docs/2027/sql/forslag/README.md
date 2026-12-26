# Datakontrakt v1: SQL-forslag

**Ikke anvendt.** Skal bare kjøres etter eksplisitt godkjenning fra Tom, og ikke før fase 2.

| Fil | Innhold |
|---|---|
| `0001_datakontrakt.sql` | Nye kolonner for type, intervall, salgsomfang og feltstatus, en tabell for kvalitetsflagg, og metadata for de åtte arrangementene |
| `0001_datakontrakt_rollback.sql` | Fjerner bare det forslaget la til |

## Testet 26.12.2026

Lokal PostgreSQL 16 med gjenskapt skjema og alle 3 978 målinger. Produksjon kjører 17.6, så testen må gjentas på en kopi der før bruk.

| Kontroll | Resultat |
|---|---|
| Målinger og arrangementer før og etter | Identisk sjekksum |
| Vanlig nettleser | Leser flagg og feltstatus, kan ikke skrive eller lese notater |
| Flagg på skjult arrangement | Vises ikke |
| Innsending uten de nye feltene | Virker, får `unknown` |
| MatchScore-rollens lesing | Virker som før |
| Kjørt to ganger | Stopper uten endring |
| Tilbakeføring | Skjema og data identisk med utgangspunktet |

## Før bruk

1. Sesongkortene får forventet intervall 720 minutter. Det må stemme med det som er satt i Scanner Control.
2. Nye kamper får `unknown` til `ministaut-register-match` sender type. Det hører til fase 2.
3. Dagens nettside bruker ikke de nye feltene. Ingenting endrer seg for besøkende før webkoden oppdateres.
