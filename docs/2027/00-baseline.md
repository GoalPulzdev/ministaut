# Fase 0: baseline og produksjonskart (G0)

**Dato:** 26.12.2026 · **Base:** `main` `1b276e2` · **Gren:** `feat/ministaut-2027-phase0`
**Omfang:** kartlegging, tester og lesing. Ingen endring i database, funksjoner, skanner, hosting eller varsler. Ingen kode er endret.

## 1. Status mot G0

| Krav i manualen | Status |
|---|---|
| Åpne PR-er, SHA, lokale regler | Ferdig. Repoet har ingen `AGENTS.md` eller `CLAUDE.md` |
| Offentlig adresse, vert, byggkilde | Ferdig |
| Testbaseline | Ferdig. 2 røde assertions, begge forklart |
| Skjermbilder 320, 390, 820, 1536 | Ferdig, se forbehold i punkt 6 |
| PR-vurdering | Ferdig |
| Skanner-PC: versjoner, mappe, SQLite, låser, plan | **Mangler.** Må leses av på PC-en, se punkt 7 |

## 2. Produksjonskart

```
Skanner-PC (Windows, Edge, Scanner Control)
  │  én måling i timen per arrangement, 15 min i sluttfasen
  ▼
Supabase Edge Functions: ministaut-ingest (Lerkendal), ministaut-koteng-ingest (Koteng)
  ▼
GoalPulz Sql: egne tabeller per arena, RLS på alle
  ├─► nettleser (anon, bare publisert) ─► matchscore.no/ministaut/
  ├─► MatchScore-appens API (leser de samme tabellene)
  └─► ministaut-push-notify, pg_cron hvert 10. minutt

Kode til siden: GoalPulzdev/ministaut ─(sync-skript, manuell commit)─► MatchScore-repoet ─(deploy)─► matchscore.no
```

- **Offentlig side er `https://matchscore.no/ministaut/`.** Den virker og viser ekte målinger.
- `source.json` på siden oppgir kildecommit `cf61204`. Webkoden der er lik `web/` i dagens `main`; commits etterpå gjelder bare dokumentasjon og SQL.
- En merge i dette repoet endrer altså **ikke** siden. Den må synkroniseres til MatchScore-repoet og deployes derfra.
- Service worker lagrer ikke sider i cache og er avgrenset til `/ministaut/`.
- Vercel er ikke i bruk. README og `web/README.md` beskriver fortsatt Vercel og Tipspanelet, og må rettes.
- **MatchScore leser de samme tabellene.** Endringer i kolonner, `kickoff_at`, `is_published` eller `reading_status` kan ramme appen. Dette må inn i datakontrakten.

## 3. Drift nå

| | Lerkendal | Koteng |
|---|---|---|
| Aktivt arrangement | Sesongkort 2027 | Sesongkort 2027 |
| Siste måling (norsk tid) | 25.12. kl. 05:36 | 25.12. kl. 05:21 |
| Ledige da | 12 822 | 491 |

- Mottaksloggen har ingen innsendinger fra skanneren etter dette, heller ikke avviste. Stoppen ligger derfor før Supabase. Tom antar at PC-en har startet på nytt. Det haster ikke nå, fordi salget er rolig.
- Et tilsvarende opphold varte ca. 49 timer 21.–23. desember.
- Repoet har ingen automatisk oppstart av Scanner Control. Etter en omstart må noen starte programmet. Det bør løses før sesongen.
- Målingene bekrefter timeskanning: median 60 minutter for alle arrangementer.

**Avklart med Tom 26.12.:** utenfor sesong holder det med én måling hver 12. time. Scanner Control i Git støtter dette uten kodeendring: feltet «Intervall (minutter)» godtar opptil 720. Endringen gjøres på PC-en, per arrangement, og er ikke utført. Se B-16 for hva nettsiden må tåle.

## 4. Tester

Kjørt på uendret `main` i Linux med Node 24.24, Python 3.12.16, Playwright 1.66.1 og Chrome 159.

| Suite | Resultat | Merknad |
|---|---|---|
| `web`: check, test, build | Bestått | 6/6 testfiler, 105 DOM-hooks, 60 felt |
| `scanner` | **53 av 55** | De 10 nettlesertestene som var blokkert i auditen, består nå |
| `scanner-control` | 53 av 53 | Krever Python med tkinter |
| `baselines/koteng/v2.4` | 60 av 60 | |
| `web` med PR #32 flettet inn lokalt | Bestått | 6/6 testfiler, 108 DOM-hooks |

**De 2 røde testene** er `test_three_hour_timing` og `test_toggle_saves_persistence`. De venter 3 timer, mens standarden ble endret til 1 time i `898ffda` 23.10. Data fra produksjon viser at 1 time er det som brukes. Forslag: 1 time forblir standard i sesong, 12 timer settes per arrangement utenfor sesong, og testene oppdateres i fase 2.

CI kjører bare `web`. Ingen av Python-suitene kjøres automatisk.

```sh
cd web && npm ci && npm run check && npm test && npm run build
cd scanner && python -m unittest discover -s tests -v          # nettlesertestene krever /usr/bin/chromium
cd scanner-control && python -m unittest discover -s tests -v  # krever tkinter
cd baselines/koteng/v2.4 && python -m unittest discover -s tests -v
```

## 5. Funn

P1 = må løses før sesongstart. P2 = bør løses i vinter. P3 = polering.

| ID | Pri | Funn | Bevis |
|---|---|---|---|
| B-01 | P1 | **Kamper med ulikt salgsomfang behandles som sammenlignbare.** `locked_fields` er tom i alle 3 978 målinger. Mot HamKam viste 36 av 60 felt (8 420 seter) aldri ledighet, men kampen inngår i kjøpsråd og rekorder på linje med de andre | Q7, `dayDrops()` i `models.mjs` |
| B-02 | P1 | **Skanneren som kjører, er trolig ikke den som ligger i Git.** `Job` i Git krever avspark, mens begge sesongkortene er lagret uten | `scanner-control/app/model.py` |
| B-03 | P1 | **Skanningen kommer ikke i gang igjen av seg selv** etter omstart, og ingen varsles | Punkt 3 |
| B-04 | P1 | **Målinger lagres i to steg uten transaksjon, og det har skjedd en feil.** Én Koteng-måling (Røa, 01.11. kl. 10:07, 242 ledige) mangler feltdetaljer og er offentlig lesbar | Q6, begge ingest-funksjonene |
| B-05 | P1 | **Sammenligninger henter de 1 000 eldste målingene.** Sesongkortene har 955 og 964. Etter ca. to døgn med timeskanning, eller ca. 18 døgn med måling hver 12. time, faller de nyeste målingene ut av «Hetest nå» og sesongrekordene | `refScans()` og `renderSeason()` i `app.mjs` |
| B-06 | P1 | **Varsler kan gå tapt.** Feltvarsel slettes selv om sending feiler. Varsler på arrangementer uten avspark slettes ved neste kjøring. Ingen abonnementer er registrert nå | `ministaut-push-notify` |
| B-07 | P2 | «30 dager» og «Alle» viser bare de 500 siste målingene, ca. 22–24 døgn. For sesongkortet starter grafen 1. desember, ikke 10. november | `selectMatch()` i `app.mjs` |
| B-08 | P2 | Forsiden gjør 145 datakall og henter ca. 12 MB ukomprimert JSON. 132 av kallene er feltdata, nesten alt for spilte kamper | Målt lokalt med ekte data |
| B-09 | P2 | Sesongkort vises som «kommende hjemmekamp» med «Kampstart kommer» og «Anslag ved avspark» | Skjermbilde, løses delvis av #32 |
| B-10 | P2 | `ministaut-ingest` i produksjon er en annen versjon enn i Git. `ministaut-koteng-ingest` har mindre avvik. De tre andre er like | Sammenlignet kildekode |
| B-11 | P2 | Standardadressen i varsellenker peker til en nedlagt side. Om `MINISTAUT_SITE_URL` er satt riktig, må bekreftes | `ministaut-push-notify` |
| B-12 | P2 | Gammel adresse `tipspanelet.no/ministaut` viser en ødelagt side. Videresending til ny adresse er forberedt, men ikke tatt i bruk | Kontrollert i nettleser |
| B-13 | P2 | V1-reserven svarer 404 på `/ministaut/v1`. `/ministaut/v1.html` virker | Kontrollert i nettleser |
| B-14 | P2 | Stadionbilde og klubbmerke hentes direkte fra Wikimedia og Sportmonks. Faller de ut, blir toppen tom | `index.html`, `styles.css` |
| B-15 | P2 | Driftssiden viser «Målinger totalt 300» for alt over 300. KFUM har 732 | `status.html` |
| B-16 | P2 | **Nettsiden forutsetter timeskanning.** Etter 95 minutter står det «Ny telling avventes», og driftssiden melder FEIL. Med 12 timers intervall blir det nesten hele døgnet, selv når alt virker. Forventet intervall må følge arrangementet | `overdue()` i `models.mjs`, `expectedGap()` i `status.html` |

## 6. Visuell baseline

Bildene ligger i `baseline-skjermbilder/`. `matchscore-no-*` er tatt av den offentlige siden. `lokal-*` er samme kode med ekte målinger, men uten stadionbilde og klubbmerke, fordi testmiljøet ikke når disse adressene. Overlappende tekst ved logoen i de lokale bildene er derfor ikke en produktfeil.

1. **Forsiden mangler et vinterbudskap.** Et sesongkort ligger under «Kommende hjemmekamper», ved siden av et tomt felt.
2. **«For tidlig å si» står to ganger** i samme boks på sesongkort, som aldri får et avspark.
3. **«Ingen ledige» og «Ikke i salg / ukjent» har samme gråfarge** i kartet. Mot Molde er hele stadion grått, og det går ikke an å se forskjell på utsolgt og stengt.
4. **Grafen trekker rett strek over hullet 21.–23. desember.** Det ser ut som målte tall.
5. **«Når bør du kjøpe?» vises på spilte kamper**, og SpareBank 1 og Pepsi Max står to ganger med ulike tall uten forklaring.
6. **«Salgskurven mot tidligere kamper» har ingen kurve** for Molde, bare tekst og feltkort.
7. **Stor tom flate under tribunekartet** på desktop.
8. **Mobilsiden er svært lang:** ca. 5 600 px på 390 px bredde, mye av det like kort i kolonne.

## 7. Må leses av på skanner-PC-en

Ikke del token, nettleserprofil eller logger.

1. Versjon og mappe for Scanner Control, og om den er endret etter 0.2.
2. SHA-256 for `app/runner.py`, `app/model.py`, `engines/*.py` og Lerkendal-motorens `hurtigkart.py`. I Git starter de på `7e07f957857b`, `7a96487b4055` (`runner.py`, `model.py`) og `501cbbb3062e` (`hurtigkart.py`).
3. Hvordan sesongkortene er lagt inn, og hvilket avspark som eventuelt er satt.
4. Status per arrangement, særlig `TRENGER GJENNOMGANG`, og antall i utboksen.
5. Python-, Edge- og Windows-versjon, og om Windows Update startet PC-en på nytt 21. og 25. desember.

## 8. Åpne PR-er og saker

| | Vurdering | Anbefaling |
|---|---|---|
| **#32** Sesongkort for seg | Flettes uten konflikt, alle webtester består. Skiller ut sesongkort og fjerner prognose, «Trøkk» og feilen ved tomme data. Løser også B-05 for sesongkort. «Når bør du kjøpe?» vises fortsatt, og typen gjettes fra tittelen | Ta inn først i fase 2, med de to restene rettet |
| **#33** Innganger (merget) | SQL-en er i drift: 59 av 60 felt har inngang, PRESSE mangler, og en vanlig nettleser kan lese dem. Siden viser dem ikke ennå | Bruk i fase 4 |
| **#17** Kampregister | Kampliste, timesjekk og stopp ved avspark er overtatt av Scanner Control. PR-en endrer den aktive motoren | Lukk uten merge |
| **#18** V3-fundament | Profiler, jobber og Koteng-kontroll er overtatt av Scanner Control og Koteng V2.4 | Lukk uten merge, behold grenen som arkiv |
| **#34** Løssalgsindikator (sak) | Avhenger av datakontrakten i fase 1 | La stå til etter G1 |
| **#35** Manualen | Kun dokumentasjon | Toms avgjørelse |

## 9. Bekreftelse og forslag

Produksjon er ikke endret. Historikk, skannermotor og låste profiler er urørt. Databasen er bare lest, i skrivebeskyttede transaksjoner.

**Forslag: GO til fase 1.** Datagrunnlaget er tilgjengelig og godt nok til en full audit, og spørringene er klare. PC-avlesningen i punkt 7 kan gjøres parallelt, men må være ferdig før fase 2.
