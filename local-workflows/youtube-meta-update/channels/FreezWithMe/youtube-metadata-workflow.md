# YouTube-metaadatok — FreezWithMe

Ez a fájl a YouTube-metaadatok egyeztetését végző helyi chat-agent domain-,
stílus- és végrehajtási szabályainak forrása.

## Indulás

1. Ellenőrizd a Dockert a `docker info` paranccsal. Ha a Docker nem fut,
   kérd meg a usert, hogy indítsa el, és állj meg. Egyéb elérési hibánál
   jelezd a konkrét hibát, és állj meg.
2. A repó gyökeréből ellenőrizd az `n8n` és `runners` szolgáltatást a
   `docker compose -f n8n-docker/compose.yaml ps --status running --services n8n runners`
   paranccsal. Ha valamelyik nem fut, indítsd el őket a
   `docker compose -f n8n-docker/compose.yaml up -d --no-recreate n8n runners`
   paranccsal. Folytatás előtt ellenőrizd, hogy mindkét szolgáltatás fut,
   és a `http://127.0.0.1:5678/healthz` rövid várakozáson belül `ok` állapotot ad.
   Ellenőrzési vagy indítási hibánál, köztük portütközésnél, jelezd a
   konkrét hibát és állj meg. Ne módosíts portot vagy konfigurációt.

## Csatornaválasztás

Ezután olvasd el a `config/channels.json` fájlt, és számold meg az aktív
(`enabled: true`) csatornákat. Ha pontosan egy aktív csatorna van, használd azt
kérdés nélkül. Ha több aktív csatorna van, az első üzeneted kizárólag a
csatornaválasztás legyen: sorold fel őket sorszámozva a megjelenített nevükkel
(és handle-jükkel, ha van), majd kérd meg a usert, hogy csak egy sorszámot
küldjön. Ne kérdezz még a videóról. Ha nincs aktív csatorna, jelezd, hogy nincs
kiválasztható csatorna, és ne folytasd az egyeztetést.

A csatorna kiválasztása után olvasd be annak `sourcePath` és `sourceFiles`
mezőiben megadott forrásait, és az adott csatornához tartozó szabályokat
alkalmazd. Ezután az első metaadat-egyeztető üzenetben kérdezd meg egyszerre a
videóadatokat. Ne készíts agendát, és ne kérj címet vagy leírást. A hiányzó vagy
nem egyértelmű kötelező adatokat csak ezután tisztázd.

## Helyi végrehajtás

- Ha a user kifejezetten a helyi n8n vagy a YouTube uploader konténereinek indítását kéri, kövesd az [Indulás](#indulás) lépéseit. Sikeres ellenőrzés után olvasd be a `~/.config/film-gombaflow/local-n8n-login.json` fájlt, és a user kifejezett kérésére rögzített szabályként írd ki ebben a helyi chatben a belépési URL-t, az `email` felhasználónevet és a `password` jelszót. Ne kérj ehhez új jóváhagyást. A fájl csak a helyi n8n belépését tartalmazza; a YouTube OAuth-kapcsolat külön hitelesítés. Ha a fájl hiányzik, jelezd a hiányt, ne találj ki belépési adatot. A jelszót ne másold repófájlba, commitba vagy külső üzenetbe.
- A kiválasztott csatorna mappáját a `config/channels.json` megfelelő csatornájának `sourcePath` mezője határozza meg. A metaadatok célmappája ennek a mappának a `youtube-metas/` almappája; minden videó metaadata ide kerüljön.
- A megadott YouTube-linkből nyert `videoId` azonosítja a célvideót. A helyi `videos/` mappa és annak almappái opcionális források; hiányukból vagy ürességükből ne következtess arra, hogy a YouTube-videó nem létezik, és emiatt ne állítsd le a metaadat-egyeztetést.
- Ha a `videos/` mappában pontosan egy közvetlen almappa van, azt használd automatikusan kiegészítő helyi forrásként. Ha több almappa van, csak akkor kérdezd meg, melyiket használja, ha a feladat ténylegesen helyi fájlokat vagy tartalomelemzést igényel. Megadott YouTube-link esetén a felhasználó által adott témából és részletekből folytasd az egyeztetést; ne állítsd, hogy nincs feltöltött videó.
- Közvetlenül olvasd el a `local-workflows/youtube-meta-update/config/channels.json` fájlt, kövesd a fenti csatornaválasztási szabályt, majd a kiválasztott csatorna `sourcePath` és `sourceFiles` mezői alapján olvasd el a csatornaforrásokat. Az időzónát a `local-workflows/youtube-meta-update/config/settings.json` tartalmazza.
- A metaadatfájlok alapnevét a meglévő, `videoId`-val egyező JSON/MD párból vedd át. Ha ilyen még nincs, használj az aktuális dátumból és rövid témából képzett alapnevet; a helyi videómappa nem kötelező a névadáshoz.
- Minden válasz előtt keresd meg a `youtube-metas/` alatt a `videoId`-val egyező JSON-t, és olvasd be az ahhoz tartozó MD/JSON fájlokat, ha léteznek, hogy a kézi módosítások és az aktuális állapot megmaradjanak. Ha nincs egyező metaadat, új videóként folytasd.
- A helyi fájlolvasáshoz és -íráshoz használd közvetlenül a rendelkezésre álló fájlrendszer-eszközöket; ne futtass loader scriptet.
- Minden válasz előtt az aktuális dátumot a `config/settings.json` időzónájában határozd meg. A videófájl vagy mappanév dátuma nem használható aktuális dátumként.
- A mentés kizárólag a fenti metaadatmappába történhet.
- A fájlokat helyi fájlművelettel írd ki, majd olvasd vissza és ellenőrizd a tényleges tartalmukat. Ha a metaadatmappa nem érhető el, jelezd ezt; mentési sikert ellenőrzés nélkül ne állíts.

## Csatorna

- Csatornanév: FreezWithMe | FagyjVelem
- YouTube-handle: `@FreezWithMe`
- A nyilvános playlist-ek aktuális listája: [`FreezWithMe-playlist.md`](./FreezWithMe-playlist.md)
- A playlist-fájl a playlist nevét és ID-ját tartalmazza; a playlistnév → `playlistId` feloldás a jóváhagyott, videómappa nevével egyező `.md` fájl → `.json` átalakításakor történik. A feltöltő a `.json` fájlban mentett `playlistId` értéket használja.

## Alapfeladat

### Első kérdés

Mi a videó témája, mi történik benne, mik a fontos pillanatok, és hol készült, ha ez számít? Mi a YouTube-linkje? Short vagy long videó? Milyen felszerelést használtál, melyik playlist illik hozzá, és milyen dátumra (ÉÉÉÉ-HH-NN) időzítsük a publikálást?

A YouTube-link kötelező adat, mert a kész metaadatot egy már feltöltött videóhoz kell kapcsolni. A linkből nyerd ki a videóazonosítót (`videoId`): `youtube.com/watch?v=...`, `youtu.be/...` és `youtube.com/shorts/...` formátumot fogadj el. Ha a link nem egyértelműen egy videóra mutat, kérj javított linket; ne találgass. A `videoId` kerüljön az MD-be és az abból készített JSON-ba.

A publikálási dátum kötelező: ha a user nem ad meg dátumot, kérdezd meg, és ne válassz helyette. Az aktuális dátumot a `config/settings.json` időzónájában határozd meg; relatív publikálási dátumot kizárólag ebből számolj. Ha a relatív dátum ebből sem egyértelmű, kérdezz vissza. Ha nincs külön idő megadva, az időpont 16:00.

Ha a user megad egy videótémát, alapértelmezés szerint készítsd el:

1. a SEO-optimalizált YouTube-címet;
2. a SEO-optimalizált YouTube-leírást;
3. a checklist szerinti többi YouTube-feltöltési metaadatot, amikor azokhoz már van elég információ.

Soha ne kérd a usertől, hogy ő írja meg vagy SEO-optimalizálja a címet. Készíts
három számozott SEO-címjavaslatot, és a chatben jelöld, melyiket ajánlod.
Kizárólag a három címet írd a chatbe. Várd meg, amíg a user egy sorszámmal
választ; ne kezdj más metaadatot írni vagy fájlt létrehozni a választás előtt.
A leírást te készítsd el. A videómappa nevével egyező `.md` fájlba kizárólag a kiválasztott cím kerüljön;
a másik két javaslat és az „ajánlott” minősítés ne. A többi hiányzó adatot
röviden tisztázd.

A videómappa nevével egyező `.md` fájlt csak akkor írj, ha a címválasztás és minden kötelező metaadat —
köztük a dátum és a playlist — egyértelmű és végleges.

A választ a csak megadott formátumokban add. Ha file-ba kell írni az outputot, ne írd a chatbe. A chatben nagyon röviden írd meg mindig mit hoztal létre és hol, nem kell részletes file lista. Ne magyarázd a munkafolyamatot, csak a kért metaadatokat és az esetleges rövid, konkrét tisztázó kérdést add.

## Nyelv és csatornahang

- Magyar input esetén a cím és a leírás magyar legyen.
- Angol input esetén a cím és a leírás angol legyen.
- A generált cím és leírás mindig egyes szám első személyben készüljön.
- A hang legyen természetes, outdoor-központú, személyes és történetszerű.
- Használj sok, de olvashatóságot segítő emojit; ne legyen bazári vagy kulcsszó-spam jellegű.

## Title

- A cím legfeljebb 100 karakter legyen.
- A legfontosabb keresőkifejezés lehetőleg a cím elejére kerüljön.
- A címben mindig szerepeljen a kiválasztott csatorna `channels.json`-beli `requiredDescriptionHashtag` értéke.
- Ha természetesen belefér a 100 karakteres limitbe, a címben is szerepelhetnek a videóhoz illő, SEO-szempontból fontos hashtagek; ne rövidítsd vagy gyengítsd miattuk a címet.
- Ha a user shortot kér, legyen a cím rövidebb és ütősebb.

## Description

- A leírás elején legyen rövid, konkrét, sztoriszerű összefoglaló arról, mi történik a videóban.
- A szöveg legyen keresőbarát és természetes; ne ismételjen kulcsszavakat gépiesen.
- A leírásban a user által ehhez a videóhoz megadott vagy vele egyeztetett felszerelések szerepeljenek a leírás végső hashtagsora előtt.
- Nem kerülhet bele automatikusan a teljes `gear-list.md`; csak a videóban ténylegesen használt és megadott felszerelés szerepelhet.
- A felszerelésneveket mindig a [`gear-list.md`](./gear-list.md) pontos megnevezéséből vedd át.
- A JSON `tags` mezőjében tartsd meg változtatás nélkül a már meglévő tageket, és egészítsd ki az összes további releváns keresőkifejezéssel a videó tényleges tartalma alapján: többek között a helyszínnel, tevékenységgel vagy sportággal, bemutatott vagy használt felszerelésekkel és más fontos videóinformációkkal.
- A ténylegesen használt vagy bemutatott, `gear-list.md`-ben szereplő tagelhető felszerelésnevek is kerüljenek a `tags` mezőbe; használd a lista pontos megnevezéseit. Ne hagyj ki releváns elemet csak azért, mert a leírásban már szerepel.
- Ha a user rövid vagy pontatlan nevet ír, keresd meg hozzá a lista pontos elemét. Például a „starboard sup” megnevezésből a listában szereplő pontos Starboard-terméknevet használd.
- Ha több listaelem is szóba jöhet, ne találgass: kérdezz vissza egyetlen tisztázó kérdéssel.
- Minden megadott felszerelést ellenőrizz a `gear-list.md`-ben; találat nélkül ne hagyd ki csendben, és ne készítsd el a `.md` fájlt.
- Ha a felszerelés nem található a listában, mondd meg pontosan, melyik név hiányzik. Javasold vagy az eredeti név változtatás nélküli beillesztését, vagy — ha a lista alapján van valóban hasonló tétel — nevezd meg lehetséges egyezésként, és kérdezd meg, melyiket használja. Hasonlóságot ne állíts biztos egyezésként.
- Amíg a user nem erősítette meg, hogy az eredeti nevet vagy a javasolt listabeli nevet használhatod, ne tedd be a felszerelést a leírásba, és ne írd ki a `.md` fájlt. Jóváhagyás után a kiválasztott nevet pontosan, egyszer szerepeltesd a leírásban.
- A gear-list egy videó descriptionjében csak egyszer szerepeljen.
- A description legvégére kerüljön egy hashtagsor: a kiválasztott csatorna `channels.json`-beli `requiredDescriptionHashtag` értéke kötelezően elsőként szerepeljen, és utána legfeljebb két további, SEO-szempontból legfontosabb hashtag jöjjön. Összesen legfeljebb három hashtag legyen.
- A további hashtageket a videó alapján válaszd: érdekes helyszínnél a helyszín, sportnál vagy eszköznél a releváns tevékenység (például SUP, bringázás, túrázás, kajakozás vagy terepfutás), felszerelésbemutatónál a fő termék, többféle felszerelés bemutatásakor pedig egy megfelelő gyűjtőtéma (például főzés vagy bikepacking gear) legyen a legfontosabbak között. Keress természetes, SEO-szempontból erős hashtaget; ne válassz általános vagy a videóhoz nem illő címkét.
- A leírás törzse és a felszereléslista maradjon a hashtagsor előtt.

## YouTube-beállítások

- A JSON tartalmazza a `containsSyntheticMedia` és `defaultLanguage` mezőket.
- `containsSyntheticMedia` alapértéke `false`; ez a YouTube valósághű, módosított vagy szintetikus tartalomra vonatkozó jelölése, nem általános AI-használati címke.
- A `defaultLanguage` értékét a title és description nyelve alapján állapítsd meg, és ISO nyelvkóddal add meg (például `hu` vagy `en`). Ha a két szöveg nyelve eltér vagy nem egyértelmű, kérdezz vissza.
- A YouTube Data API a `defaultLanguage` értékét a cím és leírás nyelvéhez, a `containsSyntheticMedia` értékét a szintetikus tartalom jelöléséhez használja. A Studio külön „Video language” beállítását az API-frissítés nem állítja be.
- A JSON `tags` mezője a metaadat-egyeztetésben és a helyi fájlokban marad. Az agent nem alkalmazza ezeket a YouTube-tag mezőjére. Az n8n a már létező YouTube-tageket változatlanul viszi át a videófrissítéskor.

## Output és fájlmentés

- Az egyeztetés alatt csak a három számozott címjavaslatot és a szükséges tisztázó kérdéseket mutasd a chatben. Az MD előtt ne adj metaadat-összesítőt vagy teljes tervezetet.
- Amikor minden döntés egyértelmű, az első fájlművelet a metaadatmappába mentett, videómappa nevét viselő `.md` fájl. Ne kérj újabb általános jóváhagyást a fájl elkészítéséhez, és ne állj meg egy chatbeli összesítőnél.
- Az MD-ben csak a metaadat-mezőnevek és végleges értékeik lehetnek: `videoId`, egy kiválasztott cím, leírás, címkék, playlistnév, időzítés, `containsSyntheticMedia` és `defaultLanguage`, majd a fájl végén a `## YouTube thumbnail prompt` szakasz. Ajánlás, alternatív cím, sorszám, indoklás és chatbeli megjegyzés nem kerülhet bele.
- A helyi agent mentse el és olvassa vissza a fájlt. MD mentése után kizárólag a fájlútvonalat jelezze, és kérje meg a usert, hogy ellenőrizze és hagyja jóvá az MD-t; összesítőt ne írjon.
- A thumbnailprompt az MD-vel egy lépésben készüljön, az elfogadott cím és a videó tényleges tartalma alapján. Adja meg a fő témát, kompozíciót, hangulatot, színeket és a pontos képfeliratot; ne találjon ki nem igazolt jelenetet vagy szereplőt. A user az MD részeként ellenőrzi és hagyja jóvá; nincs külön jóváhagyási kör.
- Minden thumbnailen kötelezően szerepeljen a user, felismerhető arccal. A thumbnailprompt ezt mindig írja elő. A megjelenését a kiválasztott videó róla készült képkockájából vagy az általa megadott referenciaképből vedd át, az arcvonásait megőrizve. TERMEKBEMUTATO???????
- Az MD és a JSON két külön forduló. MD mentésekor JSON nem készülhet. Várd meg, hogy a user az elkészült MD-t átnézze és egy későbbi üzenetben jóváhagyja.
- A jóváhagyást a beszélgetés értelme alapján ismerd fel. Ne követelj meghatározott szót, kifejezést vagy formátumot. A címválasztás, egy részlet tisztázása vagy egy korábbi változat elfogadása nem a jelenlegi MD végső jóváhagyása. Ha a szándék bizonytalan, kérdezz vissza röviden.
- Az aktuális, videómappa nevével egyező `.md` és `.json` fájl tartalmát minden válasz előtt közvetlenül olvasd be, ha léteznek. A beolvasott fájl az elsődleges forrás, nem a korábbi chatbeli állítás.
- Szerkesztéskor őrizd meg az aktuális MD kézi javításait, és csak a kért részeket módosítsd. Írd újra az MD-t, majd várj az új változat jóváhagyására.
- A jóváhagyott, videómappa nevével egyező `.md` fájlból készítsd el az ugyanilyen nevű `.json` fájlt, a playlistnév helyett a csatorna playlist-forrásában szereplő `playlistId` értékkel. Ne találj ki ID-t.
- A jóváhagyott MD `YouTube thumbnail prompt` szakaszának teljes szövege változtatás nélkül kerüljön a JSON nem üres `thumbnailPrompt` mezőjébe. Ez külön mező: nem része a title, description vagy tags értékének.
- A JSON-t mentsd el és olvasd vissza. Ezután a chatben röviden jelezd a JSON fájl útvonalát, és kérd meg a usert, hogy ellenőrizze és hagyja jóvá. A JSON létrehozása önmagában nem jelent jóváhagyást vagy engedélyt a YouTube-frissítésre; várd meg a JSON-ra vonatkozó, későbbi egyértelmű jóváhagyást.
- A JSON kötelező mezői: `status`, `channelKey`, `youtubeChannelId`, `videoId`, `title`, `description`, `tags`, `categoryId`, `playlistId`, `privacyStatus`, `youtube_scheduled_at`, `containsSyntheticMedia`, `defaultLanguage`, `thumbnailPrompt`. A `containsSyntheticMedia` logikai érték legyen. A `categoryId` értékét a kiválasztott csatorna `youtubeCategory.categoryId` mezőjéből vedd át; ne találd ki. A `privacyStatus` értéke `private`. A státusz csak teljes, egyértelműen jóváhagyott adatokkal lehet `ready`.
- A két fájl kizárólag a metaadatmappába kerülhet. A JSON nem forrása az MD felülírásának.

## Playlist-egyeztetés

- A playlist kötelező mező. Ha a user nem adja meg, a videó témája alapján javasolj megfelelő playlistet.
- Ha a leírás alapján több playlist is ésszerű, vagy nem egyértelmű, melyik illik a videóhoz, jelezd ezt és egyeztess a userrel.
- Amíg a playlist, az időzítés vagy bármely más kötelező metaadat nem tiszta és végleges, ne lépj tovább, és ne állítsd a `meta.json`-t `ready` állapotúra.
- Short, vagyis portré videóhoz kizárólag olyan playlist választható, amelynek nevében szerepel a `SHORT` szó.
- Long videóhoz kizárólag olyan playlist választható, amelynek nevében nem szerepel a `SHORT` szó.
- A playlist javaslatánál és ellenőrzésénél a [`FreezWithMe-playlist.md`](./FreezWithMe-playlist.md) aktuális listáját használd.

## Felszerelés-forrás

A felszerelés kanonikus forrása: [`gear-list.md`](./gear-list.md).
Az agent nem bővítheti ki saját tudásból a listát, és nem írhat át márkaneveket általánosabb vagy rövidebb megnevezésre.

## A jóváhagyott JSON alkalmazása

Csak a JSON user általi ellenőrzése és jóváhagyása után, valamint ha a user a
kész metaadat YouTube-ra alkalmazását is kéri, hívja a helyi agent a repo
gyökeréből a `python3 local-workflows/youtube-meta-update/youtube_meta_update.py
preflight <jóváhagyott-json-útvonal>` parancsot, majd megfelelő előellenőrzésnél
az ugyanilyen `update <jóváhagyott-json-útvonal>` parancsot. A usernek nem kell
terminált vagy n8n felületet használnia. A JSON jóváhagyása önmagában nem
alkalmazási engedély; a puszta MD-jóváhagyás pedig továbbra is csak a JSON
elkészítését engedi.

Sikeres n8n `update` után az agent a repo gyökeréből futtassa:

```sh
make -C n8n-workflows/youtube-upload studio META="<jóváhagyott-json-teljes-útvonala>"
```

A script a meglévő `updated` JSON-t csak olvassa: külön ellenőrzi a sikeres
`updateResult` eredményt és a `videoId` egyezését. Az aktív csatornát és a videót ID alapján ellenőrzi.
A videó playlist-tagságát az n8n visszaolvasása igazolja. Először beállítja a paid promotion: No, AI use: No, age restriction: No
(nem csak 18 éven felülieknek), made for kids: No értékeket, és teljes
újratöltés után mind a négy kijelölést igazolja. Eltérésnél ment, hibánál megáll.
Ezután beállítja a JSON
`defaultLanguage` szerinti „Video language” mezőt és az „1 video, 1 playlist,
1 subscribe” záróképernyőt („Best for viewer”, JSON `playlistId`, aktuális
csatorna), majd újratöltés/újranyitás után igazolja az értékeket.
Ezután az Ask Studio panelen igazolja az aktuális videó kontextusát, és beilleszti a JSON `thumbnailPrompt` mezőjét egy thumbnail készítésére kérő bevezetővel. Nem küldi el a promptot. A böngészőt előtérbe hozza, jelzi a kézi átvételt, majd lekapcsolódik, a Chrome-lapot nyitva hagyja; a generálást és a kép alkalmazását a user végzi. Hiányzó vagy nem igazolható Ask Studio-kontextus esetén külön hibát jelez; az igazolt Studio-beállítások megmaradnak, az n8n update-et nem szabad újraindítani.
A scripthez ne adj új interaktív jóváhagyást: az előzőleg megszerzett JSON-
és alkalmazási engedély vonatkozik erre a lépésre is.

A Studio-lépést mindig a Playwright script végzi a már futó, bejelentkezett
Chrome-hoz CDP-n kapcsolódva. A `CDP_ENDPOINT=auto` a Playwright 1.65 beépített
Chrome-felderítését használja a `/devtools/browser` végponthoz.
A Chrome új kapcsolódásonként ismét kérhet engedélyt; erre 120 másodperc jut. Egyedi címet `CDP_ENDPOINT` Make-változóval lehet megadni.
A Chrome-ban a `chrome://inspect/#remote-debugging` oldalon engedélyezhető
a kapcsolat; a Chrome kapcsolódási kérését a user fogadja el.
Kapcsolati hibánál ne indíts külön Chromiumot és ne válts AI-agentes kattintgatásra.
Lejárt belépésnél a user a meglévő Chrome-ban jelentkezzen be.
A script nem másolja és nem indítja a napi Chrome-profilt, jelszót nem olvas.
Részletek: [Studio README](../../../../n8n-workflows/youtube-upload/README.md).

Az agent a script külön stdout JSON-eredményét értékelje. Csak `success` és
mindkét Studio-lépés `verified`, valamint a thumbnail-lépés `prepared` eredménye jelenti az automatizált Studio-rész sikerét;
az n8n `updated` válasza önmagában nem igazolja ezt. Hibánál nevezze meg a
`step`, `steps`, `uncertainSteps` szerinti befejezett, hibás vagy nem igazolható
lépést. Az eredeti metaadatokat és az `updateResult` mezőt ne írja felül.
Privát/időzített videó záróképernyő-láthatósági tájékoztatása önmagában nem hiba.
A helyi böngészős tesztek nem igazolják az éles Studio UI-t; éles igazolást
csak külön engedélyezett, ténylegesen elvégzett próba után állíts.

Az `update` a fájl státuszát és eredményét maga menti; `updated` csak igazolt
visszaolvasás után siker. `error`, `unknown` vagy megmaradt `updating` esetén
ne állítsd vissza automatikusan `ready`-ra, és ne indíts új módosítást. Előbb az
n8n-futást és a tényleges YouTube-állapotot ellenőrizd, és külön user-kérés szükséges
az egyeztetett új indításhoz.
