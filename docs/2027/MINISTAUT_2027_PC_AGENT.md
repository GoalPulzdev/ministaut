# MINISTAUT 2027 — hovedmanual for PC-agenten
**Oppdragsgiver:** Tom / GoalPulz  
**Dato:** 26.12.2026  
**Repo:** https://github.com/GoalPulzdev/ministaut  
**Auditgrunnlag:** main, commit 1b276e2af372703af60fec9475bac0c47813c961  
**Mål:** Produksjonsklar før første ordinære kamp i mars 2027. Mål for release candidate: 15. februar; endelig godkjenning senest to uker før første kamp (bekreft terminliste og juster ved tidligere kamp).  
**Status:** Arbeidsbestilling, ikke påbegynt implementering. Dokumentasjons-PR skal ikke deploye noe.

## 0. Før du begynner – les dette
Ministaut ble bygget raskt som en enkel billettmåler. Ikke forsøk å redde en prototype gjennom kosmetiske smågrep alene, men ikke riv opp en skannermotor som virker. Vi har nå flere historiske kamper og må bruke den reelle historikken til et supporterprodukt som er interessant også mellom kampene. Vinteren gir tid til å løfte produktet uten å forstyrre ordinær kampdrift; sesongkort kan allerede være i aktiv overvåking og skal beskyttes.

**Viktigste leveranse er en riktig, visuelt sterk og pålitelig løsning – ikke flest mulig funksjoner.**
- Arbeid i separate grener og draft-PR per fase. Bruk aktuell main som base, kontroller eksisterende PR-er. Ingen blind merge av gamle grener.
- Bruk tester, dokumenterte eksempler og screenshots som bevis. Avslutt hver fase med rapport og vent på Toms/ kontrollørens godkjenning før neste fase. Feilrettinger innen samme fase er tillatt.
- Ingen endring i produksjonsdatabase, Edge Functions, planlagte jobber, secrets, aktiv scanner, DNS, hosting, RLS eller reelle varsler uten eksplisitt godkjenning. Bruk lokal/staging, syntetiske fixtures og godkjente anonymiserte/ikke-sensitive lesedata.
- Repoet er offentlig. Ikke legg inn tokens, service_role, DB-tilkoblingsstrenger, bruker-/push-identifikatorer, private nettleserprofiler, rå driftslogger eller dump av andre GoalPulz-data. Rapportér aggregater og offentlige data, ikke secrets.
- Bevar /ministaut, dyp-lenker, historiske arrangement-ID-er og den eksisterende V1-reserven. Bevar original data og eksisterende aksepterte målinger; ikke nullstill.
- Ikke bygg ny mobilapp, abonnement, kjøpsflyt, betalingsløsning, automatisert billettkjøp eller nye klubber nå. Ingen MatchScore-/TippeHub-integrasjon nødvendig. Ingen forsøk på å omgå barrierer hos billettleverandøren.
- For faktisk ledighet: si «ledige sitteplasser» / «målt endring». **Utilgjengelig er ikke lik solgt.** Ståplasser, låste felt, reservasjoner og reell publikumsinnpassering er ikke observert. Ikke påstå at personer kan sitte samlet basert bare på antall ledige seter i et felt.

## 1. Les kode og tidligere beslutninger
- README.md; MASTERPLAN_MINISTAUT_2026.md; RAPPORT_MINISTAUT_STATUS_2026-10-24.md.
- scanner/README.md; scanner-control/LES_MEG.md; docs/SCANNER_AGENT_MASTERPLAN_20261027.md; docs/SCANNER_BASELINES_20261027.md.
- baselines/koteng/v2.4/ (låst profilmotor); scanner/publication.py, match_config.py, schedule_control.py; scanner-control/app/{runner,storage,model,observations,locks}.py.
- supabase/README.md; supabase/functions/ministaut-{ingest,koteng-ingest,register-match,push,push-notify}/index.ts; supabase/push_alerts.sql; supabase/lerkendal_section_entrances.sql.
- web/README.md; web/V2_VISUAL_QA.md; web/assets/{app,models,stadium-layout,match-card}.mjs; status.html; build.js; sw.js; .github/workflows/web-quality.yml.

### Auditresultater fra 26.12
- Scanner Control 53/53, Koteng V2.4 60/60; web 6/6 testfiler og smoke/build (105 DOM-hooks, 60 felter).
- Eldre Lerkendal-suiten: 43/55 besto, 2 assertions om 3-timers intervall mot 1 time i kildekoden, 10 nettlesertester blokkert av Chromium-miljø. Disse 10 er ikke konstaterte produktfeil. Kjør dem på nytt i fungerende miljø og verifiser at timeskanning er ønsket.
- Siste main-endring 11.11.2026; #33 er merget (inngang per felt, 59/60, PRESSE mangler oppgitt inngang). Bekreft om SQL faktisk er anvendt.
- PR #32 er draft, grønne web-sjekker 10.11: separat sesongkortvisning og fjerner ugyldig card.spark ved tomme skannedata. Undersøk og integrer selektivt, ikke antag at hele PR-en er produksjonsgodkjent. PR #17 og #18 er eldre utkast (kampregister og V3); vurder mot dagens Scanner Control, dokumenter hva som er overtatt, hva som gjenstår, og anbefal eventuell lukking. Ingen merge uten godkjenning.
- #32 dokumenterte en måling 13 154 ledige sitteplasser, 60/60 for sesongkort 2027 den 10.11. Dette er historisk dokumentasjon, **ikke** fersk status eller bekreftet salg.
- Repoets dokumentasjon om Vercel/Tipspanelet rewrite/annen statisk host er ikke konsistent. Verifiser den faktiske produksjonskjeden; ikke endre den ved gjetning.

## 2. Arbeidsplan og kontrollporter
| Fase | Leveranse | Tidsmål | Port |
|---|---|---|---|
| 0 | Reproduserbar baseline og produksjonskart | snarest | G0 |
| 1 | Read-only dataaudit, historikk og datakontrakt | første del av januar | G1 |
| 2 | Dataintegritet, skanner/publisering, varsler, CI | januar | G2 |
| 3 | Produktdesign i 3 retninger og godkjente mocks | januar | G3 |
| 4 | Bygg godkjent web og historikksenter | jan–første del av februar | G4 |
| 5 | Ekte Windows-test, staging, end-to-end kvalitet | før 15. februar | G5 |
| 6 | Release, overvåking, rollback og overlevering | minst 14 dager før kamp | G6 |

Fase 3 kan forberedes mens fase 2 gjennomføres, men ikke beslutte datakrevende funksjoner før G1, eller implementere uavklart design før G3. Ikke utvid scope for å fylle tiden. Rapportér datoavvik og blokkeringer tidlig.

## Fase 0 – baseline og produksjonskart (G0)
1. Synkroniser main, noter SHA, åpne PR-er, aktive deploys og filer som faktisk kjører. Finn AGENTS.md og følg lokale regler. Kartlegg live scanner-versjon(er), PC/Edge-versjoner, mappe, lokal SQLite, venv, profile lock, per-arrangement plan og publiseringsflyt. Ikke kopier tokens eller kjør live-skanneren uten samtykke.
2. Verifiser nåværende offentlig URL, eventuell /ministaut-proxy (Tipspanelet), statisk host, deploy-kilde og build-artefakt; test kun offentlig GET. Dokumenter hvilke statiske ressurser som faktisk leveres. Ikke anta at Vercel er aktiv. Noter V1/V2 og service-worker/cache-versjon.
3. Verifiser lokal baseline med Python, Playwright + fungerende Chromium og Node 24. Kjør:
   - cd web; npm ci; npm run check; npm test; npm run build.
   - cd scanner; python -m unittest discover -s tests -v.
   - cd scanner-control; python -m unittest discover -s tests -v.
   - cd baselines/koteng/v2.4; python -m unittest discover -s tests -v.
   - På Windows kan py -3 benyttes; bruk respektive dokumenterte venv. Kontroller versjoner først.
4. Test med fixtures, aldri livebilletter eller prod-innskriving. Skill rød produktassertion fra manglende nettleser/avhengighet. Oppdater testplan for timeskanning etter avklaring, ikke bare fjern røde assertions.
5. Ta visuelle baseline-screenshots av offentlig side ved 320, 390, 820 og 1536 px, med kommende (hvis finnes), arkiv og sesongkort. Dokumenter konkrete visuelle svakheter i stedet for generiske «AI-slop»-karakteristikker. Ikke lagre screenshots med persondata.
**G0:** oversikt, reproduksjonskommandoer, testresultater, deployment-diagram, PR-triage, ingen endring i drift. Lever docs/2027/00-baseline.md.

## Fase 1 – full dataaudit (G1)
### 1A. Datakatalog
Bruk eksisterende autorisert **read-only** SQL-tilgang til GoalPulz SQL. Hvis den mangler, be om begrenset lesetilgang; ikke hent eller skriv ut service-role-nøkler. Undersøk faktiske schema og kolonner via information_schema/pg_catalog før spørringer; ikke anta at schema i Git dekker produksjon. Bruk korte, begrensede spørringer (timeout, read-only transaction, indeksvennlige betingelser, paginering). Unngå full scan av store urelaterte tabeller.

Kartlegg minst:
- ministaut_matches, ministaut_scans, ministaut_section_measurements, ministaut_sections
- ministaut_koteng_matches, ministaut_koteng_scans, ministaut_koteng_section_measurements, samt faktiske Koteng referansetabeller der de finnes
- Scan jobs, scanner-token metadata og push-tabeller: kun schema, status/antall og tilgangsmønster; ikke hent tokens, hash, endpoint eller push keys.
- Schema: PK/FK, unique/run-ID, indekser, RLS/policies og grants; les public availability som vanlig nettleserrolle, uten å bruke privilegert klient for å simulere anon. Sjekk om inngangskolonnen er deployet og at 59/60 er forventet.
- Registrer antall arrangementer per arena, lag og år; klassifiser kamp, sesongkort, ukjent; første/siste måling, status, avspark, antall målinger og felt, antall hull og duplikater, minst/maks ledighet, kilde/profil hvis tilgjengelig.
- Historikkrapport: tabell per arrangement med identitet, kategorisering, kvalitet, tidsdekning og hvilke visualiseringer som støttes. Skille arkiverte, kommende, aktive sesongkort og ukjent. Ikke gjett kampnavn, ID, dato eller sittende kapasitet.

### 1B. Anomalier og sammenlignbarhet
For hvert arrangement: sorter etter UTC; vis Europe/Oslo i brukergrensesnitt. Let etter duplikater, usorterte/fremtidige tider, etter-avspark, overraskende lange opphold, manglende felt, totalsum som ikke stemmer, negative/over-kapasitet tall, endret kapasitet/profil/låser og store hopp. Et stort hopp kan være reelt (frigivelse av billetter, endret tribune) og skal granskes før det omtales som feil. Lag kvalitetsflagg, ikke automatiske mutasjoner. Der statusreglene tillater Koteng observed, verifiser at offentlig lesing av observed er bevisst og dokumentert; ikke kall dem accepted hvis de ikke er det.

Verifiser:
- Lerkendal: 60 sittefelt, kartet 19 015 seter etter dokumentasjonen, total 21 423 inkluderer annen kapasitet; bekreft mot faktiske referanser. Bekreftet låst felt er ikke et målt nullfelt.
- Koteng: 6 felt / 601 målte sitteplasser etter låst profil; ståplasser holdes utenfor.
- Samme kamp/sesongkort, samme arena, samme profil/kapasitet/utelatte eller låste felt for differanser. Definer en sammenlignbar scope-nøkkel og en policy for gamle målinger hvor profilmetadata mangler. Ingen kryssarena-normalisering uten tydelig grunnlag.
- Mål observasjonsintervall og intervall rundt avspark, datadekning siste 24/72 timer og innen relevante tidsvinduer; siste måling er ikke nødvendigvis målingen ved avspark.
- Se på om vi har sammenlignbare historiske sesongkortmålinger. Ikke anta at historikk fra 2026 eksisterer.
- Fastsett minstekrav per analyse sammen med kontrollør. Forslag: minst 3 sammenlignbare historiske kamper for aggregert historisk referanse; vis n og faktisk dekning. To eller én kamp kan vises som navngitt direkte sammenligning dersom data er sammenlignbare, aldri som robust normal. Ikke lag sannsynligheter uten backtest.

### 1C. Analyseplan med faktiske data
Lag en matrise: analyse → nødvendig felt/observasjon → tilgjengelig dekning → «kan bygges nå», «begrenset» eller «må vente». Inkluder:
- ledighet, delta siste ca 24t og 7d med faktisk måleperiode, og lagvis/arenaoversikt
- samme antall dager/timer før avspark for tidligere kamper, med hull i kurvene og navngitte referanser
- historisk sesongoppsummering og rekorder med dokumentert målevindu
- felt/tribune: første observerte null, første under terskel, endring og andel av kartlagt kapasitet. Ikke likestill null synlige seter med faktisk utsolgt tribune.
- sesongkorttrend, absolutt endring siden første sammenlignbare observasjon, plassfordeling (ikke «solgte sesongkort» uten separat bekreftet kilde)
- prognoser: hold-out/backtesting, feil i seter (MAE/median absolutt feil), bias, n, horizon, baseline siste ledighet, empirisk intervall-dekning dersom nok data; kalibrerte påstander bare når faktisk validert. Ellers kall det scenario/estimat og vis usikkerhet.
**G1:** docs/2027/01-dataaudit.md med SQL-spørringer (ingen secrets), tidspunkt, per-arrangement tabell, avviksliste, eksempelkurver av verifisert data, analyse-/tilgjengelighetsmatrise og forslag til datakontrakt. Ny SQL eller korrigeringplan som egen draft; ingen anvendelse. Godkjennelse før videre arbeid.

## Fase 2 – teknisk fundament (G2)
Bruk dataauditen til å velge løsning. Bevar fungerende scanner adapters og låste kart; ikke endre ankerposisjoner eller produksjonsmotor uten regresjonsbevis. Egen PR per sammenhengende endring.

### P1-01: atomisk datainntak
Lerkendal ingest lagrer scan-header og detaljer separat; ved detaljfeil kan header ligge igjen. En retry med endret payload kan også blande detaljrader. Koteng har separat insert/kompenserende delete; det er ikke atomisk. Design en transaksjonell, server-side write (f.eks. begrenset RPC som validerer scope, skriver header + felt og publiserer atomisk). Valider event/arena, autorisert scanner, timestamp, status, kildeprofil, feltunikhet/komplett dekning, bekreftede låser, ledighet per kapasitet og total. Skanneren skal ikke selv kunne velge offentlig status uten serverregler. Samme run-ID/samme payload er idempotent; samme run-ID/avvikende payload avvises og logges uten sensitive data. Gjør ingen destruktiv migrering; bevar historikk, definer kompatibilitet og rollback. Test simulert feil mellom writes og samtidige retries; ingen halv snapshot offentlig. Sjekk eksisterende ufullstendige rader read-only; ikke slett dem.

### P1-02: historikk og prognose
web/assets/models.mjs har comparable() for låser, men curve() og mange historiske beregninger kan ignorere endret scope. Lag felles datakontrakt og rene testbare modeller; ikke regn delta, trend, ranking eller forecast over ikke-sammenlignbare snapshots. Segmentarisk visning ved scope-endring. Marker stale > avtalt terskel (i dag 95 min for timeskanning) og undertrykk «nå»/kjøpspress/prognose/varsler basert på foreldet data. Krev faktisk tidsdekning; ingen interpolasjon over store opphold. Null/ukjent/låst/0 skal være forskjellige tilstander. Bruk verifisert historikk, med kilde/utvalg/avgrensning synlig. Test gap >12h, locked-fields-endring, stor økning, én observasjon, duplikat, stale, null kickoff, DST, etter-avspark og endret feltkapasitet.

### P1-03: pålitelig varsling
push-notify kan slette engangsvarsler ved feilet levering og flytte last_scan_id selv ved transient feil. Design deduplisert leveransekø med unik hendelses-ID (abonnement + scan + type), begrenset retry/backoff, TTL, og permanent 404/410-håndtering. Slett engangsvarsel først etter akseptert sending eller dokumentert permanent feil. Unngå dobbeltvarsling ved overlappende cron og retry. Skille mellom faktisk ledighetsøkning og «nye billetter» som konklusjon; ved endret scope eller stale scan ingen alarm. Ikke varsle på ikke-publisert event eller ugyldig/arkivert kamp. Verifiser opt-in, avmelding, dataminimering, slettepolicy, mengde/rate-limit og at publiserbare nøkler ikke gir innsyn i abonnement. Test mock push-provider 2xx/429/5xx/404/410, samtidighet og gamle hendelser. Ingen ekte varsler før godkjent staging-test med kontrollert mottaker.

### P2-04: historikk i stor skala
app.mjs bruker limit=500 og 1000 og mange parallelle reads per kamp; med timeskann kan 500 være ca 21 dager. Innfør eksplisitt tidsvindu/cursor-paginering med stabil sekundærsortering og komplett dekning. Mål antall forespørsler, bytes, ytelse på 50+ arkivkamper, 90+ døgn historikk og mobilnett. Foretrekk aggregerte read models/metadata, paginert arkiv, lazy load av valgte sammenligninger og felt-historikk. Ikke ubegrenset parallell fan-out. Hold backend for beregninger der datasett blir store; vurder behovet med G1-data. Ingen SQL-deploy uten godkjenning.
### P2-05: feil-isolasjon og brukerfeedback
Separat lastestatus for arena/arrangement; hvis Koteng-feil ikke blokker Lerkendal. Bevar siste verifiserte data med synlig alder, ikke blank ut ved kort avbrudd. Fjern tom-data card.spark-referanse (#32); test tomt datasett og rask switching (race protection). Ingen silent catches som gir feil status. Skill ingen kamp fra ingen måling fra API-feil.
### P2-06: drift og skannerlås
Controller: behold SQLite-utboks, retry, separate profiler og låser. Verifiser to samtidige *ulike* arrangement og riktig port, krasj/restart, operatør-stopp, avspark-regler, feil nett, lås og on/off. Planlegg server-side, arenvise/eventvise leases (TTL, heartbeat, fencing, idempotens) for flere PC-er, men implementer bare hvis nødvendig etter G0/G1; ikke endre låste profiler. Ukjent arena/event stoppes sikkert. Avklar skanneintervallet og håndter sesongkort som arrangement uten avspark og med eksplisitt avslutning, ikke en syntetisk kampstart. Sjekk at off-season skannerdrift ikke avbrytes.
### P2-07: sesongkort og feltinnganger
Integrer #32-fiks etter rebase/gjennomgang. Gjør arrangementstype til eksplisitt felt (match/season_pass/unknown) i foreslått datamodell med konservativ fallback; title substring er overgangsløsning, ikke autoritativ klassifikasjon. Rutene, kampmeny, arkiv, sesongkortstatistikk, prognose, kampdag og varsling skal respektere typen. Ingen kickoff-fantasi. Inngang hent fra autorisert read model (59/60 ved referansen); vis «Ikke oppgitt» ved manglende verdi. Koteng kun om bekreftet.
### CI og rapport
Utvid .github/workflows med Python-suiter (korrekt dekkede dependencies, Chromium, gjerne kun fixtures), web check/test/build, Edge Function enhets- og kontrakttester i staging/mock, deploy smoke. Sjekk offentlig repo for utilsiktede secrets uten å rapportere verdier. Testfunksjonene skal ikke skrive til prod.
**G2:** ingen uløste P0/P1 i endret flyt; dokumenter testresultater og rollback, migration review, type/kontrakt, data før/etter på fixtures. Alle tidligere godkjente tester må passere eller eksplisitt avviksbehandles. Lever docs/2027/02-technical.md.

## Fase 3 – 3 designretninger (G3)
Lag først designkonsepter, ikke tre fullstendige kodebaser. Bruk **reelle, verifiserte data fra G1** i mocks når mulig, ellers tydelig merket illustrasjonsdata. Ikke oppgi oppdiktede salgstall, klubbhistorikk eller tilskuertall.

Retninger:
A. **Supporterens kampdag:** redaksjonelt, sort/hvitt, stadionfoto, sterk typografi, hovedtall, emosjonell men rolig atmosfære.
B. **Ministaut data lab:** kompakte og lesbare grafer, direkte sammenligninger, stadium/tribunefelt, ekspertleser uten dashboardsløyfe.
C. **Stadionpuls:** visuelt kart i sentrum, endringer og historikk, supporterbehov, tydelig kampvelger og sesongkort.

Alle kan ha samme funksjoner. Lag desktop 1440–1536 og mobil 390 for alle tre; vis en vinterforside og minst én historisk kamp/analysedetalj per retning. Vis innhold ved svært lang kamptittel, 0 ledige, manglende data og sesongkort. Velg ett felles design etter godkjenning, kombiner sterke detaljer hvis Tom ønsker det. Lever PNG og kort begrunnelse i docs/2027/design/; visuell referanse må være identifiserbar i PR. Bruk eksisterende/autoriserte klubb-/stadionbilder eller egne illustrasjoner (sjekk rettigheter før publisering), korrekt eksisterende stadiumgeometri, aldri kildesjekk fra generert stadionkart.

**Designkrav – ingen AI-slop:**
- Egen identitet, ikke generisk SaaS-dashboard, gradienter, glød, overdreven runding, overbruk av cards, 12 insignifikante KPI-bokser, fake badges, meningsløse ikoner eller repetitiv mikrotekst.
- Kontrast og typografisk hierarki, optisk justering, bevisst luft, tydelige enheter, komprimering på mobil. Gjennomgående visuelt språk; behold RBK-relevant svart/hvitt og ett dempet aksentvalg om hensiktsmessig. Ikke offisiell RBK-imitasjon, opplys om uavhengighet.
- Vis data direkte der data forklarer bedre enn tekst. Graf og tabell med samme tall, lesbare dato-/akseetiketter, tydelig tooltip, same-time kurver, farge + annen visuell markør, ikke falsk presisjon. Tastatur, fokus, redusert bevegelse, god touch og kontrast.
- Norsk, naturlig, kort. «Sist målt», «Ledige sitteplasser», «Endring siste døgn», «Historikk», «Sammenlign». Ingen marketing-fyll eller ubegrunnet «live». CTA: «Finn billetter» går til korrekt billettlenke.
**G3:** Tom godkjenner én retning og navigasjon, eksakte komponenter og vinter-/kampvisning. Ingen frontend-ombygging før G3.

## Fase 4 – bygg Ministaut 2027 (G4)
Arbeidsnavn, ikke endelig branding. Prioriter enkel komponentisert webarkitektur over rammeverksskifte. Eksisterende app.mjs er stor; del opp ved tydelige ansvarsgrenser, rene modeller, ingen unødvendig omskriving. Beslutt faktisk stack etter G0/G1 og godkjenning om større migrering er nødvendig. Bevar lenker (/ministaut/, /v1, /v2 og query), feilhåndtering og statisk build. Mobil-first med tests ved 320, 390, 820, 1536. Vinter-/sesongmodus styres av publiserte arrangementer og eksplisitt status, ikke hardkodet mars.

### 4A. Forside og nav
Foreslått nav: **Oversikt – Kamper – Sesongkort – Historikk**; stadionkart i relevante detaljer. Godkjenn i G3. Vinter: aktive sesongkort med siste godkjente måling, trend, kart, historiske høydepunkter. «Ingen kommende kamper publisert» ved behov, ikke stor tom kampboks; vis arkiv og sesonginformasjon. Sesong: hendelse nærmest avspark (velges ut fra type/status/tid), neste hjemmekamper, dyp-lenker og lagvalg (herrer/kvinner). Sesongkort forblir egen inngang. Arkiv er synlig året rundt. «Sist målt» og driftstilstand synlig uten teknisk tekstspråk.

### 4B. Kampdetalj
- Kjerne: ledige sitteplasser, døgnendring (faktisk intervall), siste måletidspunkt og dekning (f.eks. 60/60, låser separat); relevante data for valgt lag/arena.
- Trend med 24t/7d/hele perioden og samme tid til avspark mot valgte historiske kamper; rå siste måling kontra prognose tydelig forskjellig.
- Interaktivt kart (eksisterende korrekte felt), valg på kart/listen synkronisert, ledighet og endring per felt, inngang, status på låst/ukjent felt. Legend og tall. «Flere plasser i samme felt» er mulig å vise; ingen bekreftelse på sammenhengende seter.
- Kampdag for spilt kamp viser når siste observasjon var, uten kjøpsknapp eller fremtidig estimat.
- Valgfrie delingskort basert på samme datasett, dato og kilde. Ikke vis utdaterte tall uten tydelig dato.

### 4C. Sesongkortsenter
Sesongvalg kun for dokumentert dekning. Separate series, start/siste måling og faktisk delta; 7/30 dager/hele måleperioden, per tribune og felt. Ikke bruk avspark som referanse. Hvis flere år og sammenlignbar startdato/salgsfase, vis dem; ellers forklar kort at historikk ikke er komplett. Vis antall ledige sitteplasser, ikke beregnet antall solgte sesongkort. Ikke inkluder sesongkort i kamprekorder, press-indeks eller historiske kamp-prognoser.

### 4D. Historisk analysesenter (hovedløftet)
- Kampbibliotek med år/lag/arena og motstanderfilter basert på verifiserte metadata, paginering, faktiske dekningstall, sortering.
- «Sammenlign kamper»: velg 2–4 kamper; align x-akse (timer/dager før kamp) og samme y-enhet. Ikke hopp over manglende perioder via falsk interpolation; vis direkte tall og endring ved valgt avgjørende punkt hvis data finnes.
- Sesongrekorder: største observerte fall i sammenlignbart 24t-vindu, laveste observert ledighet, tidligste observert terskel per felt. Vis kamp, dato, målevindu, kilde/utvalg. Ingen sum over kamper som «solgte billetter».
- Stadionhistorikk: per felt og tribune, fold ut sammenligninger, terskler og andel av kartlagt kapasitet. Når data ikke kan sammenlignes, marker at analysen mangler dekning.
- Mønstre: salgsperiode, motstander, ukedag, tidspunkt til avspark – kun med nok eksempler. Vis n og usikkerhet, ikke årsakspåstander.
- Prognose: scenario med intervall og historisk referanse kun om G1/G2 viser at modellen slår enkel baseline, ikke prosent «utsolgt-sjanse» uten kalibrering. Ellers ingen prognose, behold målt trend.

### 4E. Supporter- og driftsflyt
Enkelt opt-in for godkjente relevante varseltyper, tydelig avmelding, egnede feilstater og varsler uten konto. Ingen sporing uten avklart formål/samtykke. Driftsstatus separat og ikke indeksert; ikke eksponer interne logg/PC-detaljer; kontrollert oppdatering, retries, throttling og alarm ved manglende ferskhet.

**G4:** screenshots av alle nøkkelflyter i godkjent visuell retning på mobil/desktop, sammenligning med G3, testbefaring, konkret liste over avvik og utbedringer; ingen klipping, CSS overflow, ulesbar graf, generisk AI-copy eller uriktige tall. Historiske målinger identiske med verifiserte testdata. Lever docs/2027/04-web.md.

## Fase 5 – verifisering og RC (G5)
- Full suite i fungerende miljø, reproduserbare logs, lokale/staging bygg og end-to-end med fixtures (ingen reelle varsler). Test Docker/hosting hvis faktisk driftsmodell krever det.
- Ekte Windows PC: planlagt kontroll med operatør, Edge/profil, minst 2 kontrollerte scanrunder per arena der autorisert legitimt arrangement finnes; vis 60/60 og 6/6 eller godkjent låsepolicy, riktig event-ID, kilde/profile, måletid, totalsum, outbox, retry. Ikke kjør mot produksjon på egen hånd. Hvis ingen aktuelle kampbilletter finnes før mars, test replay/staging og dokumenter restusikkerhet; test kontrollert første reelle arrangement så snart mulig. Skann ikke fiktive URL-er.
- Sesongkort uten avspark: flerdøgn replay, restart, aktive data og egen kategori, ingen kamp-/arkivforurensning.
- Les offentlig endpoint i staging og sammenlign måling mot original fixture/autoriserte lesedata; test RLS med anon, ingen dataendring uten godkjenning.
- Browser: Chromium, Safari/WebKit og etter mulighet fysisk iPhone/Android. Navigasjon, dyp-lenker, arkiv, tilbake, lagvalg, tomt datasett, stale, partial outage, kart og skjermleser/tastatur. Check service-worker cache invalidation, under-path /ministaut/ og versjonsoppgradering. Test 320/390/820/1536 px og nettverk, uten horisontal overflow.
- Definer mål etter målt baseline: prioritert side vises raskt på moderat mobilnett, ikke last alt arkivet ved oppstart; rapporter LCP, INP der målbart, CLS, payload og request-antall. Forslag: LCP ≤2,5s, CLS ≤0,1 på definert testprofil, dokumenter realistiske begrensninger.
- Stress og sikkerhet: 50+ arkivkamper, >1000 målinger, 90+ døgn, 0/1 scan, alle 60/6 felt, tids- og scope-endringer; test DB- og HTTP-feil, cron-konkurranse, retry og kontroll av hemmeligheter. Ingen «all tests pass» uten faktisk resultat.
- Release candidate senest 15. februar, med lista over resterende avklaringer og risiko. Fastsett eventuelt ny tidsplan med Tom.
**G5:** docs/2027/05-rc.md; verifiserte tester, screenshots, sammenligningsresultater, kjente begrensninger og explicit go/no-go. P0/P1 blokkerer release; P2 krever bevisst godkjent avvik.

## Fase 6 – kontrollert lansering (G6)
Etter uttrykkelig GO:
1. Avklar data- og deploy-eier, vedlikeholdsvindu, staging→prod, migreringsrekkefølge, backup/gjenoppretting, rollback til godkjent forrige bygg (V1-reserve også bevares), kontroll av aktiv sesongkortskanner. Kjør nødvendige migreringer **kun spesifikt godkjente** med etterkontroll og dokumentert versjon; aldri rull tilbake historikk destruktivt.
2. Verifiser offentlig /ministaut/ og eventuell alternativ host, manifest og service worker, status/sesongkort/arkiv, dyp-lenker, reell data på riktig arena og ingen secrets i frontend.
3. Canaries: første verifiserte scan, endret lås eller ingen scan; observer status, publisert data, kø og alarm. Ikke send bulkvarsler. Sjekk varsler med kontrollert mottaker etter samtykke.
4. Sett opp driftsplan som dokumentasjon: per-arrangement siste måling, feilgrad, manglende felt, uventet endring, outbox-lengde, cron heartbeat, stale, latency, DB-feil, feilvarsler, disk og backup. Eksplisitt ansvar og runbook ved havari. Ikke aktiver nye scheduled jobs uten GO.
5. Øv rollback med lokalt/staging miljø. Planlegg kontroll i uken før første kamp og første kampdag med operatør – ikke behold en utestet automatisk prod-endring.
**G6:** docs/2027/06-release.md, versjoner, kontrollpunkter, rollback og sign-off.

## Rapportformat ved hver fase
- Branch, PR, base/head SHA, dato og scope.
- Utført / ikke utført / blokkert; begrunnelse for beslutninger.
- Funn med ID, prioritet (P0 datatap/sikkerhet/driftsstopp; P1 alvorlig funksjons-/dataintegritetsfeil; P2 forbedring; P3 polish), alvorlighet, repro, kildefil, løsning, test og eier.
- Tester: kommando, pass/fail/miljøblokkert, faktiske tall og loggreferanser uten sensitive data.
- For UI: screenshots av samme representative scenario på mobil/desktop; for data: før/etter og kvalitetsflagg; for DB: SQL/migrasjon/rollback som forslag.
- Eksplisitt bekreftelse at prod ikke er endret med mindre endringen er autorisert, og at original historikk og skannermotor er intakt.
- Forslag til neste fase med GO/NO-GO; ingen automatisk videreføring.

## Første oppdrag
Start **kun fase 0 og read-only-forberedelser til fase 1**. Lever kartlegging av driftsoppsett og datagrunnlag, PR-vurdering og full testbaseline, så avklarer vi design og endringer på riktig fundament. Ikke merge denne manual-PR-en, ikke implementer hele roadmap i én PR, ikke gjør produksjonsendringer. Skriv til Tom når G0 er klar.
