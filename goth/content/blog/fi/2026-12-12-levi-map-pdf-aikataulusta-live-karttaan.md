---
title: "Kyllästyin Levin skibussin PDF-aikatauluun, joten rakensin oman live-kartan yhdellä Go-binäärillä"
description: "Seuraavan skibussin selvittäminen Levillä on aina tarkoittanut PDF-taulukon tihrustamista pakkasessa. Ratkaisuksi rakensin map.levifinland.fi-palvelun. Se on yksi Go-binääri, jossa on selaimessa laskettava Dijkstra-reititys, omalta palvelimelta jaetut maastokartat Maanmittauslaitoksen 2 metrin korkeusmallista, palvelimella päivittyvä revontulitieto sekä MCP- ja GTFS-rajapinnat. Selain ei tee yhtäkään pyyntöä kolmansille osapuolille."
publishedAt: "2026-12-12"
slug: "levi-map-pdf-aikataulusta-live-karttaan"
draft: false
tags: ["Go", "kartat", "MapLibre", "PMTiles", "MCP", "GEO", "tekoäly", "arkkitehtuuri"]
---

Jos olet joskus seissyt Levillä monot jalassa ja yrittänyt selvittää puhelimesta, milloin seuraava skibussi oikeasti tulee lähimmälle pysäkille, tiedät tunteen. Virallinen aikataulu on PDF-taulukko, jossa on lähinnä tärkeimpien pysäkkien kellonajat. Etsit kartalta oman pysäkkisi, päättelet, kumpi linja (R1 vai R2) sen kautta kulkee, ja lasket päässäsi, kauanko bussilla kestää Zero Pointista juuri siihen risteykseen. Lopulta huomaat, että bussi meni kaksi minuuttia sitten.

Kävin saman läpi niin monta kertaa, että päätin ratkaista ongelman kerralla kunnolla. Lopputulos on [Levin kartta (map.levifinland.fi)](https://map.levifinland.fi/fi/): kevyt, kaksikielinen (FI/EN) karttasovellus. Se näyttää heti lähimmän pysäkin, kävelyajan sinne, seuraavat lähdöt ja liikkuvat bussit. Samalla näet, mitkä kaupat, apteekki, Alko, parkkipaikat ja sähköautojen latauspisteet ovat juuri nyt auki.

![Levin kartta kaamosteemassa: majoitus tallennettuna, lähin skibussipysäkki kävelyaikoineen, liikkuvat bussit ja revontulet](/media/levi-map-kaamos-yleiskuva.png)

Tässä kirjoituksessa kurkistetaan konepellin alle: millaisella arkkitehtuurilla kartta on tehty ja mitkä tekniset ratkaisut tekevät siitä kiinnostavamman kuin tavallisen "upotetaan Google Maps sivulle" -toteutuksen.

---

### 1. Yksi Go-binääri ilman build-putkea ja kolmansien osapuolten pyyntöjä

Palvelu pyörii samalla Hetzner CX23 -palvelimella kuin tämän sivuston Go-versio (portti 8087, edessä Caddy). Muutama arkkitehtuurivalinta ohjasi työtä alusta asti:

- **Yksi staattinen Go-binääri:** sivupohjat, kielitiedostot, JSON-data ja koko `web/`-frontend upotetaan suoraan binääriin (`embed`). Lukupolulla ei tehdä pyyntöä kohden yhtään tietokantakyselyä eikä ulkoista HTTP-kutsua.
- **Sovelluksessa ei ole npm:ää eikä bundleria:** selaimen JavaScript-moduulit ja CSS jaetaan sellaisenaan versioidun `/static/<version>/`-polun alta (`immutable`-välimuistilla). Nodea käytetään vain kehityksen aikana testien ajamiseen (`node --test`).
- **Selain puhuu vain omalle palvelimelle:** tuotannon Content Security Policy on tiukka (`default-src 'self'`, `connect-src 'self'`). Selain ei ota yhteyttä Google Mapsiin, Google Fontsiin, CDN-palveluihin eikä ulkoisiin sää-API:hin. Evästeetön Umami-analytiikka kulkee oman domainin kautta (`/s`, `/api/s`).

| Osa-alue | Toteutus tai mitattu luku |
|---|---|
| Palvelin | Yksi Go-binääri (`levimap`), muistissa pidettävä snapshot, ei tietokantaa lukupolulla |
| Pohjakartta (vektori) | Itse tuotettu `levi.pmtiles` (Planetiler), **3,1 Mt**, HTTP Range -pyynnöt |
| Korkeusmalli (varjostus ja 3D) | Maanmittauslaitoksen 2 metrin korkeusmallista tehty `relief.pmtiles`, **51,7 Mt** |
| Kävelyverkko | OSM-polut ja kevyen liikenteen väylät, **4 415 solmua ja 4 897 kaarta (43 kt gzip-pakattuna)** |
| Suorituskyky (Fast 4G, CPU ×4) | Käyttöliittymä **0,68 s**, pohjakartta **2,32 s** (tavoitteet 1,5 s ja 3 s) |
| Automaattinen testaus | Go:n `-race`-testit, 87 JavaScript-yksikkötestiä, **711 E2E-tarkistusta (Playwright ja axe)** |

---

### 2. Yksi aikataulu, kaksi moottoria ja yhteiset testivektorit

Skibussin koko kauden 2026–27 aikataulu on yhdessä JSON-tiedostossa (`skibus.json`): kaksi linjaa (R1 ja R2), 38 pysäkkiä, 77 lähtöä päivässä ja 1 502 pysäkkiaikaa.

Bussien pitää liikkua kartalla sulavasti ilman, että selain kyselee palvelimelta jatkuvasti. Toisaalta hakukoneiden ja tekoälyagenttien pitää nähdä palvelimella renderöidyillä sivuilla täsmälleen samat lähtöajat. Siksi aikataululogiikka on toteutettu kahteen paikkaan:

1. **Selaimessa (`web/static/js/lib.js`)** lasketaan bussien sijainti ja suunta sekä arvioidut ohitusajat välipysäkeille (`n. 10.16`). Arviot interpoloidaan sen mukaan, kuinka pitkän matkan bussi on kulkenut reitillä. Kartassa kerrotaan avoimesti, että sijainti perustuu aikatauluun eikä GPS:ään.
2. **Palvelimella (`internal/skibus`)** sama `skibus.json` käännetään käynnistyksen yhteydessä, ja siitä syntyvät HTML-aikataulusivut, JSON-rajapinta, MCP-työkalut ja GTFS-syöte.

Kahden toteutuksen tuttu riski on, että ne alkavat ajan myötä antaa eri tuloksia esimerkiksi kauden vaihtuessa, lisävuoroissa tai kesä- ja talviajan vaihteessa. Siksi molemmat käyttävät **yhteisiä testivektoreita** (`testdata/skibus-cases.json`, yli 4 200 riviä, ja aukioloajoille `testdata/hours-cases.json`). Sekä `go test` että `node --test` ajavat samat testitapaukset jokaisessa commitissa. Jos Go ja JavaScript eroavat edes minuutilla, CI pysähtyy.

Toinen yllättävän tärkeä yksityiskohta on **aikavyöhyke**. Suuri osa Levin kävijöistä tulee ulkomailta. Heidän puhelimensa voi olla yhä kotimaan ajassa, tai he suunnittelevat matkaa etukäteen esimerkiksi Lontoosta tai Keski-Euroopasta. Siksi kaikki aukioloajat ja bussilähdöt lasketaan aina Levin paikallisessa ajassa (`Europe/Helsinki`) eikä koskaan laitteen kellon mukaan.

![Levin kartta päiväteemassa: Zero Pointin pysäkkikortissa näkyvät seuraavat lähdöt yhdellä silmäyksellä](/media/levi-map-paiva-pysakki.png)

![Mobiilinäkymä kaamosteemassa: liikkuva R2-skibussi kartalla ja arvioidut ajat pysäkki pysäkiltä](/media/levi-map-mobiili-skibussi.png)

---

### 3. Dijkstra selaimessa: lähin pysäkki polkuja pitkin eikä linnuntietä

Kun käyttäjä merkitsee kartalle oman majoituksensa, kartan tärkein tehtävä on kertoa heti: *mikä on lähin skibussipysäkki ja kuinka kauan sinne kävellään?*

Tunturissa linnuntie ei kerro totuutta. Pysäkki 250 metrin päässä voi olla joen, järven tai laskettelurinteen väärällä puolella, jolloin todellinen kävelymatka on kilometrin. Toisaalta en halunnut rakentaa reitityspalvelinta enkä lähettää käyttäjän majoituksen koordinaatteja mihinkään ulkopuoliseen reititys-API:hin.

Ratkaisuna rakensin kävelyverkon etukäteen OpenStreetMapin aineistosta (`tools/places/walk.py`). Mukana ovat vain pysäkkien ympäristön kadut, kevyen liikenteen väylät ja valaistut kulkureitit, eikä laskettelurinteitä käytetä reitteinä. Tuloksena on yhtenäinen verkko (4 415 solmua ja 4 897 kaarta), joka vie gzip-pakattuna vain **43 kilotavua** (`walk.json`).

Tiedosto ladataan vasta, kun käyttäjä merkitsee majoituksensa. Sen jälkeen pelkällä JavaScriptillä toteutettu Dijkstran algoritmi (`web/static/js/walk.js`) laskee lähimmän pysäkin ja kävelyajan suoraan selaimessa millisekunneissa.

Ratkaisu suojaa myös yksityisyyttä. Majoitus tallentuu vain selaimen `localStorage`-muistiin ja poistuu automaattisesti 14 päivässä, eikä sitä koskaan lähetetä palvelimelle tai analytiikkaan. Kun käyttäjä painaa *Jaa linkkinä*, koordinaatit lisätään osoitteen `#`-merkin jälkeiseen osaan, jota selain ei lähetä palvelimelle lainkaan.

---

### 4. Omalta palvelimelta jaetut kartat ja Maanmittauslaitoksen 2 metrin korkeusmalli

Useimmat verkkokartat hakevat karttatiilet ulkoisista palveluista, ja lasku kasvaa kävijämäärän mukana. Levi on maantieteellisesti rajattu alue, joten koko alueen kartta-aineisto mahtuu yllättävän pieneen tilaan:

- **Vektoripohjakartta (`levi.pmtiles`, 3,1 Mt):** tehty OpenStreetMapin aineistosta Planetilerilla yhdeksi PMTiles-arkistoksi. Myös hiihtohissit (`class=aerialway`) tulevat suoraan pohjakartasta.
- **Maaston muodot (`relief.pmtiles`, 51,7 Mt):** muunnettu Maanmittauslaitoksen 2 metrin korkeusmallista Terrarium-muotoon (zoomitasot 8–14). Samasta arkistosta syntyvät sekä maaston varjostus (hillshade) että 3D-panoraamanäkymä.
- **Fontit ja karttatekstit:** Figtree-fontti (WOFF2, 21 kt) ja kartan SDF-glyfit (164 kt) tulevat omalta palvelimelta.

PMTiles sopii tähän erinomaisesti. Go-palvelin jakaa arkiston tavallisena tiedostona `http.ServeContent`-funktiolla, ja selaimen `pmtiles`-protokolla hakee tarvitsemansa tiilet HTTP:n `Range`-pyynnöillä. Erillistä tiilipalvelinta ei tarvita lainkaan.

Suorituskyvyn kannalta toinen tärkeä oivallus oli **MapLibren viivästetty lataus**. MapLibre GL JS vie pakattunakin yli 300 kt. Jos sivu odottaa karttakirjastoa ennen kuin piirtää mitään, mobiilikäyttäjä tuijottaa tyhjää ruutua. Levin kartassa käyttöliittymä, haku ja yläreunan *Seuraava skibussi* -palkki piirretään ensin, ja MapLibre ladataan vasta sen jälkeen taustalla. Hidastetussa testissä (Fast 4G ja nelinkertaisesti hidastettu suoritin) käyttöliittymä on käytettävissä **0,68 sekunnissa** ja pohjakartta valmis **2,32 sekunnissa**.

---

### 5. Palvelimelta päivittyvä taivas (`/api/v1/sky`) ja kaamosteema

Halusin karttaan ripauksen Lapin tunnelmaa, mutta vain silloin, kun se vastaa todellisuutta, eikä koskaan luettavuuden kustannuksella. Kartalla on kaksi teemaa, *kaamos* ja *päivä*, jotka vaihtuvat automaattisesti auringon korkeuskulman mukaan Levin koordinaateissa (67,80° N, 24,80° E).

Viimeisimpänä lisäsin kartalle taivaskerroksen (`SkyOverlay`), joka seuraa oikeaa säätä ja revontulitilannetta. Selain puhuu silti edelleen vain omalle palvelimelle:

- Go-palvelimen taustaprosessi (`internal/sky`) hakee **15 minuutin välein** pilvisyyden, lumisateen ja lämpötilan **MET Norwayn** avoimesta rajapinnasta sekä geomagneettisen Kp-indeksin **NOAA SWPC**:ltä. Jos ulkoinen lähde ei vastaa, viimeisin onnistunut arvo pysyy välimuistissa kaksi tuntia (*stale-while-error*), eikä katkos koskaan estä palvelun käynnistymistä.
- Selain hakee tiedot vain omasta rajapinnasta `GET /api/v1/sky` (HTTP-välimuisti 5 minuuttia).
- HTML5 Canvasilla piirretty revontulikaari syttyy vain, kun **kaikki kolme ehtoa** täyttyvät: taivas on oikeasti pimeä (auringon korkeuskulma alle −6°), pilvisyys on enintään 40 % ja Kp-indeksi vähintään 3,0 (`medium`). Kun Kp on vähintään 5,0, revontulet voimistuvat (`high`). Lumisade seuraa ennustetta vuorokaudenajasta riippumatta. Animaatio noudattaa `prefers-reduced-motion`-asetusta ja pysähtyy, kun karttaa liikutetaan.

---

### 6. Tehty sekä ihmisille että tekoälyagenteille

Jatkoin tässä samaa linjaa, josta kerroin aiemmin [Chalet Nulkan sivustoa käsittelevässä kirjoituksessa](/fi/blog/chatgpt-suosittelee-mokkia-ykkosena-case-experiencelevi). Kartta itsessään on interaktiivinen WebGL-sovellus, mutta hakukoneet ja kielimallit eivät klikkaile karttamerkkejä. Siksi sama Go-binääri julkaisee samat aikataulu- ja paikkatiedot myös näissä muodoissa:

| Muoto | Esimerkki | Kenelle |
|---|---|---|
| Palvelimella renderöidyt sivut | `/fi/skibussi/`, `/fi/skibussi/pysakit/zero-point/`, `/fi/paikat/...` | Ihmiset ilman JavaScriptiä, Google, Bing |
| Markdown-versiot | `/fi/skibussi.md`, `/llms.txt`, `/llms-full.txt` | Kielimallit ja agentit |
| REST API ja OpenAPI 3.1 | `/api/v1/skibus/next`, `/api/v1/places`, `/api/v1/sky`, `/openapi.json` | Muut ohjelmat ja integraatiot |
| MCP-palvelin | `POST /mcp` (viisi vain lukevaa työkalua) | Tekoälyavustajat suoraan |
| GTFS-syöte | `/gtfs/levi-skibus.zip` | Joukkoliikenteen reittioppaat |
| Upotustila (`?embed=1`) | Mökki, sen lähin pysäkki ja kaksi seuraavaa bussia | `experiencelevi.fi`, `hiihtogreeni.fi` |

![Palvelimella renderöity skibussisivu ilman JavaScriptiä: samat ajantasaiset lähdöt ja pysäkkilistat ihmisille, hakukoneille ja agenteille](/media/levi-map-skibussi-sivu.png)

---

### 7. Testaus ja tuotannon kovennus: 711 E2E-tarkistusta

Projekti on pieni, mutta laatuvaatimukset ovat tuotantotasoa:

- **E2E-testit Playwrightilla ja axe-corella (`make e2e` ja `make e2e-prod`):** **711 automaattista tarkistusta** käyvät läpi molemmat kielet, molemmat teemat, mobiilin (390 px) ja työpöydän sekä saavutettavuuden (vähintään 44 px:n kosketusalueet, joihin osuu hanskat kädessäkin, ja kontrastit). Jokainen ajo varmistaa myös, ettei selain ota yhteyttä kolmansiin osapuoliin (`third-party hosts contacted: none`).
- **Tuotannon kovennus:** palvelinpuolen analytiikalla on rajattu määrä työprosesseja (worker pool), jotta rajapintaan kohdistuva piikki ei synnytä rajattomasti gorutiineja. Julkisessa selainvirheiden keräyspisteessä (`POST /api/client-error`) on tuotannossa pakollinen `Origin`-tarkistus ja suolattu lähdekohtainen pyyntörajoitus, eikä raakoja IP-osoitteita tallenneta. Julkaisut kulkevat GitHub Actionsin kautta tarkistussummien ja automaattisen palautuksen (rollback) kanssa.

---

### Yhteenveto

Projekti lähti liikkeelle yhdestä arjen ärsytyksestä: PDF-aikataulun selaamisesta pakkasessa. Kun rakensin ratkaisun huolella yhden Go-binäärin, omalta palvelimelta jaettujen karttojen ja yhteisen datamallin varaan, samalla vaivalla syntyi kartta kävijöille, upotus omille mökkisivuille sekä koneluettava joukkoliikenne- ja paikkatieto tekoälyagenteille. Kartta-API:sta ei tule kuukausilaskua.

**Kokeile itse:**
- Interaktiivinen kartta: [map.levifinland.fi](https://map.levifinland.fi/fi/)
- Skibussin aikataulut ja pysäkit ilman JavaScriptiä: [map.levifinland.fi/fi/skibussi/](https://map.levifinland.fi/fi/skibussi/)
- Tekoälyagenteille: [map.levifinland.fi/llms.txt](https://map.levifinland.fi/llms.txt) ja [map.levifinland.fi/openapi.json](https://map.levifinland.fi/openapi.json)
