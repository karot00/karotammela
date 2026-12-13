---
title: "ChatGPT suosittelee mökkiämme ensimmäisenä: mitä tapahtui, kun rakensin sivuston tekoälyagentteja varten"
description: "Edellisessä kirjoituksessa kävin läpi, mitä llms.txt ja GEO voivat tehdä. Nyt kokeilin samoja periaatteita käytännössä ja rakensin mökkisivuston tekoälyagentteja varten. Puolessatoista vuorokaudessa ChatGPT:stä tuli 32 kävijää, yksi varauskysely ja ensimmäinen sija sen vastauksissa. Tässä luvut, syyt ja mittaustapa."
publishedAt: "2026-10-27"
slug: "chatgpt-suosittelee-mokkia-ykkosena-case-experiencelevi"
draft: false
tags: ["tekoäly", "GEO", "llms.txt", "agentit", "MCP", "analytiikka", "Go", "HTMX"]
---

Edellisessä kirjoituksessani [llms.txt:stä ja GEO:sta](/fi/blog/agenttinen-shoppailu-ja-tekoalyn-nettiselaus) kävin läpi, mitä nämä keinot voivat tehdä ja mitä eivät. Esimerkkinä oli UTM-työkaluni Kanavoi, johon toteutin kirjoittamisen lomassa tekoälyajan perusasiat.

Tämä kirjoitus jatkaa siitä, mihin edellinen jäi. Nyt esimerkkinä on mökkisivusto, josta on jo ensimmäiset mittaustulokset. Rakensin syyskuussa perheemme Levin mökille Chalet Nulkalle uuden sivuston [experiencelevi.fi](https://experiencelevi.fi) alusta asti lähtien siitä, että sen tärkein vierailija voi olla matkailijan puolesta toimiva kielimalli. Otin analytiikan käyttöön 24. lokakuuta. Puolessatoista vuorokaudessa sivustolla kävi 51 ihmistä kuudestatoista maasta, ja **heistä 32 tuli ChatGPT:stä.** Yksi heistä lähetti varauskyselyn. Kun kysyin itse ChatGPT:ltä vuokramökkiä Leviltä, se suositteli Nulkkaa ensimmäisenä ja kertoi hinnan ja vapaat päivät. Muiden kohteiden kohdalla se neuvoi kysymään hintaa ja saatavuutta suoraan omistajalta.

Tässä kirjoituksessa kerron, mitä sivustolle rakennettiin, mitä data näyttää, miksi uskon sivuston nousevan ensimmäiseksi ja miten kaikkea mitataan ilman evästeitä.

---

### 1. Mitä tekoälyagenttien huomioiminen tarkoitti käytännössä

Sivusto on yksi Go-binääri, joka näyttää ihmisille HTML-sivut ja tarjoaa agenteille samat tiedot koneluettavassa muodossa. Kaikki tieto tulee yhdestä paikasta, omistajan varausjärjestelmän tietokannasta, josta sivusto lukee hinnat, kaudet ja varaukset 90 sekunnin välein. Siksi hintasivu, kalenteri, JSON-rajapinta, llms.txt ja rakenteinen data eivät voi olla ristiriidassa keskenään.

| Muoto | Osoite | Kenelle |
|---|---|---|
| HTML-sivut ja kalenteri hintoineen | `/en/book/`, `/fi/varaa/` | ihmiset ja botit, jotka eivät suorita JavaScriptiä |
| llms.txt ja llms-full.txt | `/llms.txt` | perustiedot kielimallille: faktat, ajantasaiset hinnat ja varaustapa |
| JSON-rajapinta | `/api/v1/availability`, `/quote`, `/inquiries` | agentit, jotka tarkistavat saatavuuden ja jättävät kyselyn |
| OpenAPI-kuvaus | `/openapi.json` | rajapinnan kuvaus |
| MCP-palvelin | `/mcp` | työkalut `get_availability`, `get_quote` ja `submit_booking_request` |
| JSON-LD | jokainen sivu | `VacationRental`, `AggregateOffer` (ajantasainen hintahaarukka), `FAQPage` |
| robots.txt | `/robots.txt` | sallii nimeltä GPTBotin, OAI-SearchBotin, ClaudeBotin, PerplexityBotin ja muut |

Tärkein yksittäinen päätös oli, että **kalenteri renderöidään palvelimella.** Jokainen päivä on tavallinen linkki, jonka tekstissä näkyvät hinta ja tila. HTMX tekee kalenterista ihmisille sulavan, mutta kaikki toimii myös ilman JavaScriptiä, ja botti näkee saman kuin ihminen.

Analytiikaksi valitsin itse ylläpidetyn [Umamin](https://umami.is) GA4:n sijaan. Se ei käytä evästeitä, joten sivustolla ei tarvita evästebanneria. Se tunnistaa myös UTM-parametrit ja omat tapahtumat, mikä riitti tähän tarkoitukseen.

---

### 2. Mitä data näyttää

Ensimmäiset 36 tuntia 24.10. aamusta alkaen:

| Mittari | Luku |
|---|---|
| Istuntoja | 51 |
| Sivun katseluja | 155 |
| Istuntoja ChatGPT:stä (`utm_source=chatgpt.com`) | 32 |
| Maita | 16 (Saksa 10, Yhdysvallat 6, Britannia 6, Alankomaat 5, Belgia 5, Sveitsi 4) |
| Istuntoja mobiililaitteella | 33/51 |
| ChatGPT-kävijöistä varaussivulle edenneitä | 16/32 |
| Istuntoja, joissa valittiin päivät kalenterista | 14 |
| Varauskyselyitä ulkopuolisilta | 1 |

Googlesta tuli kolme kävijää ja Facebookista yksi. Kukaan heistä ei edennyt varaussivulle.

ChatGPT lisää vastauksissaan antamiinsa linkkeihin automaattisesti tunnisteen `?utm_source=chatgpt.com`, joten liikenteen lähde näkyy ilman omia toimia. Kun kävijä tulee sovelluksesta, viittaavaa osoitetta (referrer) ei välity lainkaan, joten UTM-tunniste on ainoa luotettava merkki.

Yksittäiset käynnit kertovat paljon. Brittiläinen iPhone-käyttäjä tuli etusivulle, painoi neljän sekunnin kuluttua Book-painiketta ja yritti varata pidemmän jakson kuin sivusto salli. Hän sai virheilmoituksen, klikkasi jo varattua päivää ja poistui. Käynti kesti alle 30 sekuntia, ja siihen mahtui kaksi hylättyä yritystä. Saman vuorokauden aikana kolme kävijää törmäsi samaan öiden enimmäismäärään. Raja on asetus omistajan hallintanäkymässä, ja se on nyt muutettu.

Belgialainen perhe tuli illalla ChatGPT:n linkistä etusivulle, katsoi kuvat, kartan ja hinnat, valitsi helmikuulle neljä yötä neljälle hengelle ja lähetti kyselyn. Kysely tallentui samaan tietokantaan ja näkyi samassa hallintanäkymässä kuin omistajan omat varaukset. Sähköposti-ilmoituksesta näkyi, että kysely tuli lomakkeen kautta eikä agentilta.

---

### 3. Miksi ChatGPT nostaa esiin juuri tämän sivuston

Aloitan rajoituksista: en näe, miten ChatGPT järjestää lähteensä, ensimmäinen sija vaihtelee kysymyksen mukaan, ja otoksena on yksi mökki puolentoista vuorokauden ajalta. Toimintaperiaate tunnetaan kuitenkin pääpiirteissään. ChatGPT:n haku poimii ehdokkaat omasta hakuindeksistään, lukee muutaman sivun kysymyshetkellä ja kirjoittaa vastauksen sen perusteella, mitä se sai luettua. Se suosii lähdettä, jonka avulla se voi vastata **kysyjän kysymykseen** konkreettisesti.

Tärkeysjärjestyksessä:

1. **Botit päästetään sisään.** Sivuston robots.txt sallii nimeltä OpenAI:n haku- ja käyttäjäbotit. Kaikki sivustot eivät tee niin: osa estää ne kokonaan tai osittain, ja moni näyttää hinnat vasta JavaScriptin avulla.
2. **Hinnat ja kalenteri ovat HTML:ssä.** Kun sivu näyttää botille "145–500 €/yö, 20.–23.12. vapaana", ChatGPT voi kertoa sen vastauksessaan. Jos sivulla on vain tyhjä laatikko, jonka JavaScript täyttäisi myöhemmin, se ei voi.
3. **llms.txt kertoo perustiedot suoraan** ja ilmoittaa, että tiedot ovat ajantasaisia ja tulevat varausjärjestelmästä.
4. **JSON-LD kertoo saman koneluettavasti** ja ilmaisee, että kyse on yhdestä nimetystä kohteesta omassa osoitteessaan eikä listaussivusta.
5. **Yksi kohde, yksi domain ja sama nimi kaikkialla.** Kohde on helppo tunnistaa.
6. **Nopeus ja ajantasaisuus.** Go-palvelin vastaa millisekunneissa, kaudet on päivätty, ja hinnat päivittyvät 90 sekunnin välein.

Huomaa, mikä ei ole listan kärjessä: llms.txt. Se on kohta kolme, ja se toimii vain, koska kohdat yksi ja kaksi ovat kunnossa. Tämä vahvistaa edellisen kirjoitukseni johtopäätöksen: ydinfaktat selkeästi yhteen paikkaan, rakenteinen data ja mittaaminen. Tämä sivusto on sama ajatus vietynä loppuun asti.

---

### 4. Ihminen vai agentti?

Varauskyselyn voi lähettää kolmea reittiä: lomakkeella, JSON-rajapinnan kautta tai MCP:llä. Lomaketta voi käyttää vain selaimella, kahta muuta vain ohjelmallisesti. Jokainen kysely saa analytiikkaan ja omistajan sähköpostiin `channel`-kentän, jonka arvo on `web`, `api` tai `mcp`. Rajapinnan kautta tuleva agentti voi lisäksi kertoa nimensä, ja pyynnön User-Agent-tunniste tallentuu.

Yksi opetus tuli tässä vaiheessa: Umamin bottisuodatin hylkää palvelimelta lähetetyt tapahtumat, joiden User-Agent ei näytä selaimelta. Rajapinnan ja MCP:n kyselyt raportoidaan Go-palvelimelta, koska agentit eivät suorita JavaScriptiä. Ne menivät läpi vasta, kun palvelin käytti selaimen muotoista User-Agentia ja tallensi agentin oikean tunnisteen tapahtuman tietoihin.

Toistaiseksi kaikki kolme kyselyä ovat tulleet lomakkeen kautta. Se on odotettua: ChatGPT:n haku ohjaa ihmisen sivustolle, mutta se ei vielä tee varauksia itse. Kun ensimmäinen agentti käyttää rajapintaa, se näkyy datassa.

Tällä tavalla ei kuitenkaan erota tekoälyagenttia, joka käyttää oikeaa selainta. Se näyttää ihmiseltä, jolla on tavallisesta poikkeava selain.

---

### 5. Mitä opin mittaamisesta

Kaksi virhettä löytyi vasta oikeasta datasta eikä testeistä. Ensin tapahtumat kirjautuivat yhden HTMX-päivityksen myöhässä, koska koodi luki elementtiä, joka oli jo korvattu. Päivien valinta kirjautui vasta lähetyshetkellä, eikä onnistunut kysely kirjautunut lainkaan. Sitten tapahtumat kirjautuivat kahdesti, kun kävijä painoi selaimen Takaisin-painiketta: HTMX palauttaa sivun välimuistista ja suorittaa bodyn lopussa olevat script-tagit uudelleen. Korjaus oli siirtää skriptit `<head>`-osioon.

Molemmat virheet näkyivät datassa ennen kuin kukaan huomasi niitä sivustolla. Analytiikka on siis myös testausväline.

Kolmas opetus on tuttu edellisestä kirjoituksesta: UTM-parametrit ovat ainoa luotettava tapa nähdä tekoälyliikenne, koska sovellukset eivät välitä viittaavaa osoitetta. ChatGPT lisää ne itse. Muihin lähteisiin, kuten omille sisarsivustoille ja Google Business -profiiliin, ne lisätään käsin, ja niiden pitää olla johdonmukaisia. Juuri tähän Kanavoi on tehty.

---

### 6. Mitä seuraavaksi

Teen saman kolmelle muulle perheemme sivustolle: Levin Hiihtogreenille (kaksi 14 hengen huoneistoa, Next.js), levifinland.fi:lle ja greenfee.levifinland.fi:lle. Ne on toteutettu eri tekniikoilla kuin Nulkan sivusto, joten sama periaate pitää toteuttaa niissä eri tavoin. Kirjoitan niistä, kun tuloksia on mitattavissa.

Odotan myös ensimmäistä rajapinnan kautta tulevaa kyselyä. Sinä päivänä tiedämme, että tekoälyagentit varaavat majoituksia myös Suomessa.

---

### Yhteenveto

- Tekoälyhaussa ei ole tuloslistaa vaan yksi vastaus. Siihen pääsee lähde, jonka avulla malli voi vastata kysyjän kysymykseen konkreettisesti: hinta, saatavuus ja ehdot.
- Tärkeimmät asiat ovat arkisia: päästä botit sisään, laita hinnat HTML:ään ja pidä kaikki tiedot yhdessä lähteessä. llms.txt ja JSON-LD tukevat näitä mutta eivät korvaa niitä.
- Mittaa ilman evästeitä ja UTM-tunnisteilla, ja katso myös yksittäisiä käyntejä. Ne kertovat, missä kohtaa varauspolku katkeaa ja miksi.
- 51 istuntoa ja yksi kysely eivät ole tutkimus, mutta ne ovat ensimmäinen merkki, ja suunta on selvä.

---

**Haluatko nähdä oman sivustosi tekoälyn silmin?** Robots.txt:n, lähdekoodissa näkyvät hinnat ja llms.txt:n voi tarkistaa tunnissa. Teen näitä tarkistuksia yrityksille [Staffbiten](https://staffbite.fi) kautta. Jos haluat ensin kokeilla itse, ohjaa oma agenttisi osoitteeseen [experiencelevi.fi/llms.txt](https://experiencelevi.fi/llms.txt) ja pyydä sitä tarkistamaan, onko mökki vapaana ensi helmikuussa.

#### Lähteet

- OpenAI: [Overview of OpenAI crawlers](https://platform.openai.com/docs/bots) (OAI-SearchBot, ChatGPT-User, GPTBot)
- Umami: [Tracker functions](https://docs.umami.is/docs/tracker-functions) ja [Sending stats](https://docs.umami.is/docs/api/sending-stats)
- Model Context Protocol: [modelcontextprotocol.io](https://modelcontextprotocol.io)
- Jeremy Howard / Answer.AI: [The /llms.txt file](https://llmstxt.org) (2024)
- Edellinen kirjoitukseni: [llms.txt, GEO ja agenttinen verkko](/fi/blog/agenttinen-shoppailu-ja-tekoalyn-nettiselaus) (2026)
