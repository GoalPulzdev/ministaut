# Fase 4: ny nettside, første del

Tom valgte retning C, Stadionpuls, 26.12.2026. Dette er den ekte siden, ikke en skisse. Den er slått sammen til `main`, men **ikke publisert** på matchscore.no.

![Molde-kampen 9. november](web/molde-1536.webp)

## Hva som er bygget

| Del | Innhold |
|---|---|
| Oversikt | Neste kamp, ellers sesongkortet, med kart, felt og tribuner. Kamper og sesongkort under |
| Kart | Alle 60 feltene på Lerkendal og 6 på Koteng Arena. Ledige plasser eller endring siste døgn, og inngang per felt |
| Tidslinje | Dra for å se kartet på et tidligere tidspunkt. Piltaster flytter én måling, Page Up og Page Down ett døgn |
| Små kart | Inntil seks tidspunkt, fordelt etter hvor mye som var borte |
| Kampside | Prøveprognose, sammenligning, felt som gikk først, råd for flere sammen, når du bør kjøpe |
| Historikk | Rekorder, og to til fire kamper i samme graf og tabell |
| Deling | Nytt bilde med tall og kart |

Menyen er Oversikt, Kamper, Sesongkort og Historikk. Gamle lenker med `?lag=` og `?kamp=` virker som før, og tilbakeknappen følger sidene. V1-reserven er urørt.

## Mengde data

Målt lokalt med alle 3 978 målinger.

| Side | På nettstedet i dag | #41 | Ny side |
|---|---|---|---|
| Forside | 11,5 MB | 0,4 MB | 0,2 MB |
| Spilt kamp | 7,2–9,5 MB | 6,8–9,1 MB | 0,3 MB |
| Kommende kamp, helt ned | ikke målt | ikke målt | 2,9 MB |

Kartet for en annen dag henter bare den ene målingen og målingen et døgn før. Felthistorikken er tynnet til hver tredje time, og hver måling de siste to døgnene.

## Kontroll

| Kontroll | Resultat |
|---|---|
| Webtester, røyktest og eslint | 10 testfiler består |
| Bredder 320, 390, 820 og 1536 | Ingen vannrett rulling, ingen feil i konsollen |
| Automatisk tilgjengelighetssjekk (axe, WCAG 2.2 AA) | Ett funn på seks visninger, sjekket på nytt etter fargebyttet: tabellen i Historikk kunne ikke nås med tastatur. Rettet |
| Drag, piltaster, valg av felt, tilbakeknapp, rask bytting | Virker |
| Oppdatering mens en annen dag vises | Valgt tidspunkt beholdes |
| Koteng, Lerkendal, målinger, felt eller alt nede | Egen melding for hvert tilfelle, og gammelt kart blir aldri stående under nytt tall |

Kontrollen er gjort i Chrome mot en lokal kopi av datakilden. Kampen mot KFUM er brukt som «kommende» ved å stille klokken til 12. desember.

## Bevisste endringer

- Stadionfotoet, klubbmerket fra Sportmonks og seriffskriften er borte.
- Fargene er RBKs svart og hvitt, med gullet Ministaut alltid har brukt (`#dfc38d`). Tom ba om dette 27.12.2026, og den grønne bakgrunnen fra skissen er borte.
- Kartet går fra hvitt (god plass) via gull til svart (ingen ledige). Feltene skilles på lyshet, så ingen trenger å se forskjell på rødt og grønt.
- Skriften Barlow ligger i `web/assets/fonts` med åpen lisens. Siden henter ikke noe fra Google.
- Varselknappen sier «flere ledige», ikke «nye billetter».
- `app.mjs` er halvert. Datahenting, kart, tidslinje, varsler og deling har egne filer.

## Gjenstår

1. Test på ekte iPhone og Android, og i Safari og Firefox.
2. Test med skjermleser.
3. Varsler er bare flyttet til ny fil. De er ikke prøvd mot en ekte nettleser, og må testes sammen med #42.
4. Når `0001` er innført, må siden lese lagret type og intervall.
5. Historikk med år og filter når det finnes mer enn én sesong.
