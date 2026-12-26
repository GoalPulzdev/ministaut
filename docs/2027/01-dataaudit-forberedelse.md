# Fase 1: forberedelse av dataauditen

**Dato:** 26.12.2026 · **Status:** forberedt, ikke godkjent audit. G1 leveres som `01-dataaudit.md` etter GO.
**Spørringer:** `sql/dataaudit_readonly.sql` (Q1–Q9). Tider er norske der ikke annet står.

## 1. Tilgang

Skrivebeskyttet lesing fungerer. En vanlig nettleser ser alle 8 arrangementer og 3 978 målinger, og har ikke tilgang til tokens, abonnementer, jobber eller skriving. `ministaut_scan_jobs` er tom og ser ikke ut til å være i bruk.

Alle Koteng-målinger har status `observed`, ikke `accepted`, og kategorien er «ukjent». At de vises offentlig er bevisst og dokumentert (PR #20), men de skal ikke omtales som godkjente.

## 2. Arrangementer

| Arrangement | Type | Målinger | Periode | Ledige, første → siste | Lengste opphold | Tidsdekning* |
|---|---|---:|---|---|---:|---:|
| Rosenborg – HamKam | Kamp | 43 | 26.10.–28.10. | 8 191 → 6 078 | 11 t | 77 % |
| Rosenborg – Start | Kamp | 338 | 23.10.–07.11. | 12 121 → 8 473 | 12 t | 92 % |
| Rosenborg – Molde | Kamp | 797 | 23.10.–28.11. | 6 594 → 0 | 22 t | 92 % |
| Rosenborg – KFUM | Kamp | 732 | 10.11.–13.12. | 12 921 → 8 226 | 22 t | 93 % |
| Sesongkort Lerkendal 2027 | Sesongkort | 955 | 10.11.–25.12. | 13 154 → 12 822 | 49 t | 91 % |
| Rosenborg – Brøndby (kvinner) | Kamp | 27 | 28.10.–29.10. | 296 → 123 | 12 t | 68 % |
| Rosenborg – Røa (kvinner) | Kamp | 122 | 26.10.–01.11. | 424 → 181 | 12 t | 84 % |
| Sesongkort Koteng Arena 2027 | Sesongkort | 964 | 11.11.–25.12. | 517 → 491 | 48 t | 93 % |

\* Andel av måleperioden der neste måling kom innen 95 minutter.

Siste måling for hver kamp er tatt ca. 5 minutter **etter** avspark, og den forrige ca. 10 minutter før. Teksten «ledige ved avspark» bør derfor bli «ved siste måling».

## 3. Datakvalitet

**I orden:** Ingen doble tidspunkt, ingen målinger fram i tid og ingen feil summer. Kapasiteten er lik referansen i alle målinger: 60 felt og 19 015 seter på Lerkendal, 6 felt og 601 på Koteng.

**Avvik som skal merkes, ikke rettes:**

| ID | Avvik | Betydning |
|---|---|---|
| D-01 | `locked_fields` er alltid tom | Stengte felt ser ut som «0 ledige» |
| D-02 | 1 Koteng-måling uten feltdetaljer (Røa 01.11. kl. 10:07) | Holdes utenfor feltanalyser |
| D-03 | Felles hull 28.–29.10., 19.–20.11., 08.–09.12., 12.12. og 21.–23.12. I tillegg 21.–22.11. bare på Lerkendal | Rammer flere arrangementer samtidig, altså drift og ikke salg |
| D-04 | Molde: felt RB gikk fra 0 til 216 ledige 23.11. | Trolig frigitte plasser |
| D-05 | KFUM: felt TB gikk fra 287 til 0 på én time 30.11. | Kan være sperring eller gruppesalg. Skal ikke telles som vanlig salg |
| D-06 | Sum av økninger: Molde 1 213, KFUM 505, Sesongkort Lerkendal 331 | Nettofall er ikke det samme som salg |

## 4. Kan kampene sammenlignes?

| Lerkendal | Felt som har vist ledighet | Seter i disse |
|---|---:|---:|
| Start | 51 | 17 862 |
| KFUM | 51 | 17 862 |
| Molde | 46 | 16 928 |
| Sesongkort 2027 | 43 | 16 699 |
| HamKam | 24 | 10 595 |

- **Start og KFUM** har nøyaktig samme åpne felt og er best egnet for direkte sammenligning.
- **Molde** kan trolig brukes, men 14 felt viste aldri ledighet. Dataene alene viser ikke om de var stengt eller allerede fulle.
- **HamKam** hadde et mye mindre salgsområde. Den kan bare sammenlignes på de felles feltene.
- Feltene A, B, C, E, F, G og PRESSE (571 seter) har aldri vist ledighet i noe arrangement.
- **Koteng** har bare to kamper. Det holder til en navngitt sammenligning, ikke til en «normal».
- **Sesongkort** har ingen målinger fra 2026. Sammenligning med tidligere år er ikke mulig.

Ledige sitteplasser på samme tid før avspark, nærmeste faktiske måling:

| Før avspark | HamKam | Start | Molde | KFUM | Brøndby (k) | Røa (k) |
|---|---:|---:|---:|---:|---:|---:|
| 30 døgn | – | – | 3 608 | 12 817 | – | – |
| 14 døgn | – | 11 985 | 373 | 12 387 | – | – |
| 7 døgn | – | 11 452 | 5 | 11 141 | – | – |
| 3 døgn | – | 10 286 | 0 | 9 458 | – | 325 |
| 1 døgn | 7 192 | 9 489 | 0 | 8 837 | 202 | 299 |
| 6 timer | 6 681 | 8 996 | 0 | 8 558 | 150 | 259 |
| 1 time | 6 209 | 8 528 | 0 | 8 253 | 120 | 213 |

HamKam-tallene gjelder et mindre salgsområde og skal ikke leses som lavere ledighet.

## 5. Hva dataene kan bære (foreløpig)

| Analyse | Vurdering | Hvorfor |
|---|---|---|
| Ledige nå, endring siste døgn og uke | Kan bygges nå | God dekning. Vis faktisk måleperiode |
| Kurve for hele salgsperioden | Kan bygges nå | Krever henting av hele serien og synlige hull |
| Sammenligne to navngitte kamper | Kan bygges nå | Start mot KFUM er tryggest |
| Sesongkorttrend siden første måling | Kan bygges nå | −332 på Lerkendal, −26 på Koteng |
| Felt og tribune over tid | Begrenset | Krever skille mellom 0, stengt og ukjent |
| Sesongrekorder | Begrenset | Bare innen samme salgsomfang |
| «Normal» salgskurve | Begrenset | 3 kamper på Lerkendal, om Molde godtas |
| Mønster per motstander, ukedag | Må vente | For få kamper |
| Prognose ved avspark | Må vente | For få kamper til å teste mot. Kan prøves internt |
| Sesongkort mot fjoråret | Må vente | Ingen data fra 2026 |

## 6. Forslag til datakontrakt

1. **Type:** eget felt `event_type` med `match`, `season_pass` eller `unknown`. Tittelen brukes bare til engangsklassifisering av de 8 som finnes.
2. **Felttilstand:** `ledig`, `null_observert`, `ikke_i_salg` eller `ukjent`. Et felt som aldri har vist ledighet, er `ukjent` til noen bekrefter det.
3. **Sammenligningsnøkkel:** arena, type, profilversjon og hvilke felt som er i salg. Ulik nøkkel gir ingen differanse, rekord eller prognose. Felles felt kan sammenlignes hvis det står tydelig.
4. **Gamle målinger:** profilversjon er ikke lagret. De merkes `profil ukjent` og beholdes uendret.
5. **Hull:** ingen strek over opphold lengre enn en avtalt grense. Forslag: 3 timer.
6. **MatchScore:** eksisterende kolonner beholdes. Nye felt legges til, ingen fjernes eller får ny betydning.

## 7. Gjenstår i fase 1

1. Gå gjennom hvert store hopp og foreslå kvalitetsflagg.
2. Avklare HamKam, og hvilke felt som var i salg per kamp.
3. Tegne eksempelkurver av verifiserte data.
4. Prøve enkle prognoser internt mot «siste måling» som grunnlinje, og rapportere feilen.
5. Skrive datakontrakten ferdig, med SQL som forslag i egen draft-PR.

## 8. Trenger svar fra Tom

1. Var bare deler av Lerkendal i salg mot HamKam, og vet vi hvilke tribuner?
2. Er feltene A–G og PRESSE aldri i ordinært salg?
3. Er 3 sammenlignbare kamper greit som minstekrav for en historisk referanse?
