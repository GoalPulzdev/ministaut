# Fase 1: dataaudit (G1)

**Datauttrekk:** 26.12.2026 kl. 21:11 norsk tid, skrivebeskyttet · **Base:** `main` `1b276e2` · **Gren:** `feat/ministaut-2027-phase1`
**Vedlegg:** `sql/dataaudit_readonly.sql`, `data/avviksliste.csv`, `data/prognosetest.csv`, `kurver/`
Tider er norske. «Ledige» betyr synlig ledige sitteplasser, aldri bekreftet salg.

## 1. Konklusjon

Målingene er til å stole på, og historikken kan brukes. Problemet er hvordan siden tolker den: fire regler må på plass før tall fra ulike arrangementer blandes.

1. **HamKam holdes utenfor** referanser og rekorder. Mange plasser var holdt av til gratisbilletter.
2. **Sesongkort holdes utenfor kampstatistikken.** De trekker ned det siden kaller et vanlig salgsdøgn, så «Trøkk» blir for høyt når kampene starter i mars.
3. **Felt som åpnes eller stenges, telles ikke som salg.** Mot KFUM forsvant 287 plasser på én time.
4. **Prognoseintervallet på siden er for smalt.** Det bommet på fasit i 15 av 16 tester for Start og KFUM. Tom har valgt å prøve prognosen videre, så den får nytt spenn og merkes som prøve.

## 2. Arrangementer

| Arrangement | Kamp-ID | Målinger | Første → siste ledige | Dekning siste 24 t / 72 t | Klasse |
|---|---|---:|---|---|---|
| Rosenborg – Start | `6a9a7c2b…21f3` | 338 | 12 121 → 8 473 | 28 / 76 | Referanse |
| Rosenborg – Molde | `6a9a7e3f…0675` | 797 | 6 594 → 0 | 28 / 76 | Referanse, med åpninger |
| Rosenborg – KFUM | `6a9a7ec2…9e28` | 732 | 12 921 → 8 226 | 28 / 68 | Referanse, med felt TB stengt |
| Rosenborg – HamKam | `6aba3ddc…048c` | 43 | 8 191 → 6 078 | 26 / 42 | Kun egen historikk |
| Sesongkort Lerkendal 2027 | `6abe50bc…96ee` | 955 | 13 154 → 12 822 | – | Aktivt sesongkort |
| Rosenborg – Røa (kvinner) | `6aaceece…12dd` | 122 | 424 → 181 | 28 / 75 | Navngitt sammenligning |
| Rosenborg – Brøndby (kvinner) | `6ac39096…278f` | 27 | 296 → 123 | 16 / 26 | Navngitt sammenligning, tynn |
| Sesongkort Koteng 2027 | `6acc9e4a…cfb4` | 964 | 517 → 491 | – | Aktivt sesongkort |

Full dekning med timeskanning og tettere sluttfase er ca. 28 målinger siste døgn og 76 siste tre døgn. Ingen kommende kamper er registrert.

**Hva hvert arrangement støtter**

| | Trend og endring | Felt og kart | Mot avspark | Referanse og rekord |
|---|---|---|---|---|
| Start, KFUM | Ja | Ja | Ja | Ja |
| Molde | Ja | Ja, med merkede åpninger | Ja | Ja, men sier lite siste uke fordi den var tom |
| HamKam | Ja, med hull | Bare 24 åpne felt | Ja, med forklaring | Nei |
| Røa | Ja | Ja, uten én måling | Ja | Nei, bare to kamper |
| Brøndby | Bare siste 33 timer | Ja | Delvis | Nei |
| Sesongkortene | Ja | Ja | Nei, intet avspark | Eget område |

## 3. Datakvalitet

**Kontrollert uten feil:** 3 978 målinger. Ingen doble tidspunkt, ingen fram i tid, ingen negative tall eller tall over kapasitet. Feltsum er lik totalsum, og kapasiteten er lik referansen (19 015 og 601) i alle målinger med feltdata.

**Avviksliste:** 165 hendelser er merket i `data/avviksliste.csv`. Ingen er rettet.

| Flagg | Antall | Hva det betyr |
|---|---:|---|
| Endring over hull | 46 | Feltet endret seg mens målingene sto. Tidspunkt og tempo er ukjent |
| Hull over 3 timer | 34 | 8 på Molde, 6 på sesongkort Lerkendal, 5 på KFUM |
| Økning på 10 eller mer | 28 | Plasser kom tilbake eller ble frigitt |
| Ned og opp igjen | 20 | Ofte 10–15 plasser borte i én time. Kan være handlekurver, men er ikke bekreftet |
| Stort fall på 50 eller mer | 14 | Gruppesalg, reservasjon eller sperring |
| Felt åpnet | 13 | Alle mot Molde |
| Felt tømt i ett steg | 7 | Alvorligst: TB mot KFUM |
| Felt utenfor salg | 2 | Felt D viste 2 ledige i én måling mot Molde |
| Uten feltdata | 1 | Røa 01.11. kl. 10:07 |

**Tre hendelser som endrer tolkningen**

- **KFUM 30.11. kl. 11–12:** Felt TB gikk fra 287 av 287 ledige til 0 og kom aldri tilbake. Hele feltet var ledig rett før. Det er nesten sikkert en sperring, ikke salg.
- **Molde 23.11. kl. 12–13:** Felt RB viste 216 ledige for første gang. Ifølge Tom kan RB være bortefelt i populære kamper, så dette kan være ubrukte borteplasser. Ledigheten steg fra 5 til 320 på tre timer.
- **Molde 04.11. kl. 10:27:** 187 flere ledige, mest i OA og QA.

## 4. Sammenligning av kamper

![Kamper mot avspark](kurver/01-kamper-mot-avspark.png)

| Før avspark | Start | KFUM | Forskjell | Start uten TB | KFUM uten TB | Forskjell |
|---|---:|---:|---:|---:|---:|---:|
| 14 døgn | 11 985 | 12 387 | +402 | 11 698 | 12 100 | +402 |
| 7 døgn | 11 452 | 11 141 | −311 | 11 165 | 11 141 | −24 |
| 3 døgn | 10 286 | 9 458 | −828 | 10 001 | 9 458 | −543 |
| 1 døgn | 9 489 | 8 837 | −652 | 9 204 | 8 837 | −367 |
| 1 time | 8 528 | 8 253 | −275 | 8 248 | 8 253 | +5 |

Når TB holdes utenfor begge, er kampene så godt som like en time før avspark. Med TB ser KFUM ut til å ligge 275 plasser foran. Derfor må sammenligninger bruke felt som var i salg i begge kampene.

![HamKam og salgsomfang](kurver/02-hamkam-salgsomfang.png)

## 5. Hva siden viser feil i dag

| Element | Vises nå | Etter reglene |
|---|---|---|
| Største døgnfall | 1 170 mot HamKam | 1 042 mot Molde, tett fulgt av Start med 1 035 |
| «Et vanlig salgsdøgn» på Lerkendal | 77 færre ledige | 132 (Start, Molde og KFUM) |
| «Trøkk» på et helt vanlig salgsdøgn | 171, «Høyt trøkk» | 100, «Normalt» |
| Kapasitet i mulig salg | 19 015 | 17 862, eller 18 392 når RB er åpnet |
| Felt A–G og PRESSE | 0 ledige | Ikke i salg |
| «Ledige ved avspark» | Målt 5 minutter etter | «Ledige ved siste måling» |

## 6. Sesongkort

![Sesongkort Lerkendal](kurver/03-sesongkort-lerkendal.png)

**Lerkendal: 332 færre ledige siden 10. november.** Fordelt på tribune: Pepsi Max −168, SpareBank 1 −95, Coop −58, Adressa −11. Felt PA falt mest, med 48. Uken 14.–20. desember var klart sterkest med 112 færre, mot 28–62 i de fulle ukene før.

**Koteng: 26 færre ledige siden 11. november.** Felt 2 −17, VIP −5, Felt 3 −4. Felt 1 og 4 er uendret, og Felt 5 har aldri vist ledighet.

Tallene kan vises som endring i ledige plasser, ikke som solgte sesongkort. Det finnes ingen målinger fra 2026.

## 7. Test av prognosen

Modellen på siden ble kjørt på nytt slik den ville sett ut 14 døgn til 3 timer før avspark, og sammenlignet med siste måling før avspark. Alle enkelttester ligger i `data/prognosetest.csv`.

**Gjennomsnittlig feil i seter, Start, Molde og KFUM**

| Før avspark | Siste måling gjentatt | Modellen på siden | Antall kamper |
|---|---:|---:|---:|
| 14 døgn | 2 684 | 2 058 | 3 |
| 7 døgn | 2 948 | 2 326 | 2 |
| 3 døgn | 1 021 | 276 | 3 |
| 1 døgn | 541 | 290 | 3 |
| 6 timer | 318 | 247 | 3 |
| 3 timer | 173 | 127 | 3 |

- **Bedre enn ingenting:** modellen slår «siste måling» på alle tidspunkt.
- **Alltid for høy:** i alle 16 tester for Start og KFUM ble det færre ledige enn anslått. Den fanger ikke opp at salget øker mot slutten.
- **Intervallet er for smalt:** fasit havnet innenfor i 1 av 16 tester for Start og KFUM.
- **Modellen som bruker tidligere kamper**, bommer motsatt vei: under fasit i 13 av 13 tester. Den bygger på én til tre kamper og regner med HamKam.
- **Molde teller lite:** kampen var tom, så feilen blir nær null uansett modell.

**Vurdering:** tre kamper er nok til å vise at intervallet er feil, men ikke til å lage et riktig.

**Besluttet av Tom 26.12.:** prognosen prøves allerede nå. Den vises som «Prøveprognose» med et bredere spenn fra lignende kamper, i egen draft-PR. Treffsikkerheten vurderes på nytt når det finnes minst 6 vanlige hjemmekamper.

## 8. Hva kan bygges

| Analyse | Status | Vilkår |
|---|---|---|
| Ledige nå, endring siste døgn og uke | **Nå** | Vis faktisk måleperiode |
| Hele salgskurven | **Nå** | Hent hele serien, vis hull som brudd |
| Sammenligne 2–4 navngitte kamper | **Nå** | Bare felles felt i salg |
| Sesongkortsenter med trend per tribune og felt | **Nå** | Eget område, uten avspark |
| Tribunekart med «ikke i salg» for seg | **Nå** | A–G og PRESSE er avklart |
| Sesongrekorder | **Begrenset** | Bare referansekamper, uten åpninger og stenginger |
| Felt som gikk først | **Begrenset** | Bare felt som faktisk var i salg |
| Historisk referanse for Lerkendal | **Begrenset** | 3 kamper. Vis antallet, og nevn at Molde var utsolgt |
| Koteng-referanse | **Må vente** | 2 kamper, kravet er 3 |
| Prøveprognose med bredt spenn | **Begrenset** | Bare når en lignende kamp finnes, og tydelig merket |
| Prognose uten forbehold | **Må vente** | Minst 6 kamper og ny test |
| Mønster per motstander, ukedag eller tid | **Må vente** | For få kamper |
| Sesongkort mot fjoråret | **Må vente** | Tidligst høsten 2027 |

## 9. Datakontrakt v1 (forslag)

1. **Type** lagres som `match`, `season_pass` eller `unknown`. Tittelen brukes ikke lenger til å gjette.
2. **Salgsomfang** lagres som `ordinary`, `partly_reserved` eller `unknown`. Bare `ordinary` kan være referanse.
3. **Felt utenfor salg** er en egen tilstand. Den er aldri «0 ledige» og regnes ikke med i kapasiteten. RB er `conditional`: det kan være bortefelt i populære kamper, og regnes bare med når det har vist ledighet i den aktuelle kampen.
4. **Sammenligning** skjer på felt som var i salg i alle valgte kamper, og siden viser hvor mange felt det gjelder.
5. **Forventet intervall** lagres per arrangement. En måling er utdatert etter 1,5 intervall. Kurven brytes etter 3 intervaller.
6. **Flagg** merker åpning, stenging og feil. Tallene endres aldri. Endring gjennom et flagg inngår ikke i døgnfall, tempo eller rekord.
7. **Minstekrav:** 3 sammenlignbare kamper for en historisk referanse. Færre vises med navn. Antallet er alltid synlig.
8. **MatchScore:** eksisterende kolonner er uendret. `locked_fields` skal ikke brukes til felt utenfor salg, fordi appen leser den og databasen krever at den stemmer med antall målte felt.

SQL-forslaget ligger i en egen draft-PR og er **ikke anvendt**. Det er testet på en lokal kopi med alle målingene: tallene var uendret, gammel innsending og MatchScore-lesing virket som før, og tilbakeføringen ga identisk skjema.

## 10. Fortsatt åpent

1. Feltene N, O, P og Q var i salg mot Start og KFUM, men viste aldri ledighet mot Molde. De kan ha vært fulle før målingene startet. Det samme gjelder TB, UB og XB.
2. Hvorfor TB ble stengt mot KFUM.
3. Kategorien på Koteng er fortsatt «ukjent» i alle målinger.

Ingen av disse stopper fase 2. Feltene behandles som `ukjent` til de er avklart.

## 11. Bekreftelse

Databasen er bare lest. Ingen måling, funksjon, skanner eller nettside er endret. **Forslag: GO til fase 2.** Fase 3 (design) kan starte parallelt, fordi det nå er klart hvilke analyser dataene bærer.
