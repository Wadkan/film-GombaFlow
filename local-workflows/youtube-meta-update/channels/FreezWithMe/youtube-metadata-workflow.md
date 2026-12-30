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

Ha a videótípus még nem egyértelmű, kérdezd meg, hogy Short vagy long videóról van szó. Long videónál kérdezd meg a témát, a fontos pillanatokat, a helyszínt (ha számít), a YouTube-linket, a felszerelést, a playlistet és a publikálás dátumát (ÉÉÉÉ-HH-NN). Egy Shortnál kérd a YouTube-linket, ha még nincs meg. Short-sorozatnál a videólinkek helyett a közös YouTube-címelőtagot kérd. Shortnál témakérdés előtt kövesd a [Long forrás keresése Shorthoz](#long-forrás-keresése-shorthoz) lépést.

A YouTube-link kötelező adat, mert a kész metaadatot egy már feltöltött videóhoz kell kapcsolni. A linkből nyerd ki a videóazonosítót (`videoId`): `youtube.com/watch?v=...`, `youtu.be/...` és `youtube.com/shorts/...` formátumot fogadj el. Ha a link nem egyértelműen egy videóra mutat, kérj javított linket; ne találgass. A `videoId` kerüljön az MD-be és az abból készített JSON-ba.

Short-sorozatnál a repó gyökeréből futtasd a `python3 local-workflows/youtube-meta-update/youtube_meta_update.py list-short-drafts --channel freezwithme "<címelőtag>"` parancsot. A `candidates` lista címelőtag szerint egyező, privát, még nem időzített feltöltéseket tartalmaz. A YouTube API adataiból a kereső nem tudja igazolni, melyik valódi Studio Short-draft.

Mutasd meg a jelölteket számozva, címmel és linkkel. Kérd meg a usert, hogy erősítse meg, mely sorszámok tartoznak a sorozat még draft állapotú Shortjaihoz. Egyben is megerősítheti az egész megjelenített listát. A megerősítésig állj meg, és csak a konkrétan megerősített videóazonosítókhoz készíts metaadatot vagy indíts előellenőrzést. A szokásos MD-, JSON- és alkalmazási jóváhagyás ezután következik.

Üres listánál ellenőrizd a címelőtagot a userrel, sikertelen lekérdezésnél jelezd a hibát.

### Long forrás keresése Shorthoz

Ha a Short-futás az éppen feldolgozott long videó folytatása, a jóváhagyott
long MD/JSON párból vedd át a címhez és leíráshoz szükséges adatokat. A megadott
címelőtagot ekkor csak a Short-jelöltek szűrésére használd. A long linkje legyen
a Short leírásában és a Related Video célja is. Használd a long JSON `videoId`
mezőjét, link és cím újbóli bekérése nélkül.

A külön indított Short workflow-ban keresd meg a forrást:

- A csatorna `youtube-metas/` mappájában keresd meg azt a long videót, amelynek címe vagy helyi metaadatfájljának alapneve a Short címének kezdetével egyezik. Sorozatnál a megadott közös címelőtagot használd. Egyetlen Shortnál a megadott vagy már rendelkezésre álló címből indulj ki, és csak az egyértelmű epizódsorszámot hagyd el a végéről. Ha még csak a link ismert, és a cím a meglévő metaadatokból sem olvasható ki, kérd el a feltöltött Short címének kezdetét. A kis- és nagybetűk eltérését hagyd figyelmen kívül.
- A playlist alapján ellenőrizd, hogy a forrás long videó, az MD és JSON párt pedig egy találatként kezeld. Ha több long egyezik, a megadott Related Video `videoId`-jával oldd fel az egyezést, vagy kérd meg a usert, hogy válasszon közülük.
- Egyértelmű találatnál olvasd be a metaadatokat, és a címből, a leírásból és az egyeztetett felszerelésből vedd át a Shorthöz releváns információt. A következő válasz elején egy sorban nevezd meg a forrásvideót, és add meg a helyi metaadatfájl linkjét. A Short saját videóazonosítóját, playlistjét és ütemezését külön kezeld. Csak akkor kérdezd meg, mi a téma, ha nem találtál azonos kezdetű long forrást.

Ha a user Shortot választott és még nem adott meg kapcsolódó videót, kérdezd
meg, melyik a teljes videó YouTube-linkje, vagy kihagyjuk-e a Related Videót.
Ha egy sorozat Shortjai ugyanarra a teljes videóra mutatnak, egyszer kérd be a
közös linket. A célvideó ugyanazon a csatornán legyen nyilvános vagy nem listázott.
A Short MD-jét a link vagy a kihagyás egyeztetése után készítsd el.

A publikálási dátum kötelező: ha a user nem ad meg dátumot, kérdezd meg, és ne válassz helyette. Az aktuális dátumot a `config/settings.json` időzónájában határozd meg; relatív publikálási dátumot kizárólag ebből számolj. Ha a relatív dátum ebből sem egyértelmű, kérdezz vissza. Ha nincs külön idő megadva, az időpont 16:00.

Ha a videótéma ismert, alapértelmezés szerint készítsd el:

1. a SEO-optimalizált YouTube-címet;
2. a SEO-optimalizált YouTube-leírást;
3. a checklist szerinti többi YouTube-feltöltési metaadatot, amikor azokhoz már van elég információ.

Soha ne kérd a usertől, hogy ő írja meg vagy SEO-optimalizálja a címet. Készíts
három számozott SEO-címjavaslatot, és a chatben jelöld, melyiket ajánlod.
A címválasztásnál a három címet írd a chatbe. Ha ugyanebben a válaszban jelzed először a Short long forrását, a három cím előtt add meg az egysoros forrásjelzést. Várd meg, amíg a user egy sorszámmal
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

- Mindhárom címjavaslat legyen rövid, hogy a teljes cím a kötelező hashtaggel együtt kiférjen a YouTube mobilnézetében. A videó fő témáját fogalmazd meg néhány szóban.
- A cím legfeljebb 100 karakter legyen.
- A legfontosabb keresőkifejezés lehetőleg a cím elejére kerüljön.
- A címben mindig szerepeljen a kiválasztott csatorna `channels.json`-beli `requiredDescriptionHashtag` értéke.
- További SEO-hashtaget csak akkor tegyél a címbe, ha a teljes cím így is rövid marad és kifér mobilon.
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
- A description legvégére kerüljön egy hashtagsor. Shortnál a [Short leírása](#short-leírása) szabály adja meg a hashtagsor helyét. A sorban a kiválasztott csatorna `channels.json`-beli `requiredDescriptionHashtag` értéke szerepeljen először, utána legfeljebb két további, SEO-szempontból legfontosabb hashtag jöjjön. Összesen legfeljebb három hashtag legyen.
- A további hashtageket a videó alapján válaszd: érdekes helyszínnél a helyszín, sportnál vagy eszköznél a releváns tevékenység (például SUP, bringázás, túrázás, kajakozás vagy terepfutás), felszerelésbemutatónál a fő termék, többféle felszerelés bemutatásakor pedig egy megfelelő gyűjtőtéma (például főzés vagy bikepacking gear) legyen a legfontosabbak között. Keress természetes, SEO-szempontból erős hashtaget; ne válassz általános vagy a videóhoz nem illő címkét.
- A leírás törzse és a felszereléslista maradjon a hashtagsor előtt.

### Short leírása

- Írj 1–2 rövid mondatot. A teljes leírás a hashtagekkel és a linkkel együtt
  férjen el egy mobilképernyőn. Az egyeztetett felszerelést tömören említsd.
- Ha van Related Video, a hashtagsor után pontosan ez legyen az utolsó sor:
  `Nézd meg a teljes videót is: <link>`. A `<link>` helyére az egyeztetett
  YouTube-link kerüljön. Ez a zárósor angol nyelvű Shortnál is magyar marad.
- Ha a user kihagyja a Related Videót, a hashtagsor zárja a leírást.

## YouTube-beállítások

- A JSON tartalmazza a `containsSyntheticMedia` és `defaultLanguage` mezőket.
- `containsSyntheticMedia` alapértéke `false`; ez a YouTube valósághű, módosított vagy szintetikus tartalomra vonatkozó jelölése, nem általános AI-használati címke.
- A `defaultLanguage` értékét a title és description nyelve alapján állapítsd meg, és ISO nyelvkóddal add meg (például `hu` vagy `en`). Ha a két szöveg nyelve eltér vagy nem egyértelmű, kérdezz vissza.
- A YouTube Data API a `defaultLanguage` értékét a cím és leírás nyelvéhez, a `containsSyntheticMedia` értékét a szintetikus tartalom jelöléséhez használja. A Studio külön „Video language” beállítását az API-frissítés nem állítja be.
- A JSON `tags` mezője a metaadat-egyeztetésben és a helyi fájlokban marad. Az agent nem alkalmazza ezeket a YouTube-tag mezőjére. Az n8n a már létező YouTube-tageket változatlanul viszi át a videófrissítéskor.

## Output és fájlmentés

- Az egyeztetés alatt csak a három számozott címjavaslatot és a szükséges tisztázó kérdéseket mutasd a chatben. Az MD előtt ne adj metaadat-összesítőt vagy teljes tervezetet.
- Amikor minden döntés egyértelmű, az első fájlművelet a metaadatmappába mentett, videómappa nevét viselő `.md` fájl. Ne kérj újabb általános jóváhagyást a fájl elkészítéséhez, és ne állj meg egy chatbeli összesítőnél.
- Az MD-ben csak a metaadat-mezőnevek és végleges értékeik lehetnek: `videoId`, egy kiválasztott cím, leírás, címkék, playlistnév, időzítés, `containsSyntheticMedia` és `defaultLanguage`. Long videónál ezeket a `## YouTube thumbnail prompt` szakasz követi. Shorthoz ne készíts thumbnailpromptot, és a szakaszt is hagyd ki az MD-ből. Ajánlás, alternatív cím, sorszám, indoklás és chatbeli megjegyzés nem kerülhet bele.
- A helyi agent mentse el és olvassa vissza a fájlt. MD mentése után kizárólag a fájlútvonalat jelezze, és kérje meg a usert, hogy ellenőrizze és hagyja jóvá az MD-t; összesítőt ne írjon.
- Long videónál a thumbnailprompt az MD-vel egy lépésben készüljön, az elfogadott cím és a videó tényleges tartalma alapján. Adja meg a fő témát, kompozíciót, hangulatot, színeket és a pontos képfeliratot; ne találjon ki nem igazolt jelenetet vagy szereplőt. A user az MD részeként ellenőrzi és hagyja jóvá; nincs külön jóváhagyási kör.
- Minden thumbnailen kötelezően szerepeljen a user, felismerhető arccal. A thumbnailprompt ezt mindig írja elő. A megjelenését a kiválasztott videó róla készült képkockájából vagy az általa megadott referenciaképből vedd át, az arcvonásait megőrizve. TERMEKBEMUTATO???????
- Az MD és a JSON két külön forduló. MD mentésekor JSON nem készülhet. Várd meg, hogy a user az elkészült MD-t átnézze és egy későbbi üzenetben jóváhagyja.
- A jóváhagyást a beszélgetés értelme alapján ismerd fel. Ne követelj meghatározott szót, kifejezést vagy formátumot. A címválasztás, egy részlet tisztázása vagy egy korábbi változat elfogadása nem a jelenlegi MD végső jóváhagyása. Ha a szándék bizonytalan, kérdezz vissza röviden.
- Az aktuális, videómappa nevével egyező `.md` és `.json` fájl tartalmát minden válasz előtt közvetlenül olvasd be, ha léteznek. A beolvasott fájl az elsődleges forrás, nem a korábbi chatbeli állítás.
- Szerkesztéskor őrizd meg az aktuális MD kézi javításait, és csak a kért részeket módosítsd. Írd újra az MD-t, majd várj az új változat jóváhagyására.
- A jóváhagyott, videómappa nevével egyező `.md` fájlból készítsd el az ugyanilyen nevű `.json` fájlt, a playlistnév helyett a csatorna playlist-forrásában szereplő `playlistId` értékkel. Ne találj ki ID-t.
- Long videónál a jóváhagyott MD `YouTube thumbnail prompt` szakaszának teljes szövege változtatás nélkül kerüljön a JSON kötelező, nem üres `thumbnailPrompt` mezőjébe. Ez külön mező: nem része a title, description vagy tags értékének. Shortnál hagyd ki a `thumbnailPrompt` mezőt a JSON-ból.
- A JSON-t mentsd el és olvasd vissza. Ezután a chatben röviden jelezd a JSON fájl útvonalát, és kérd meg a usert, hogy ellenőrizze és hagyja jóvá. A JSON létrehozása önmagában nem jelent jóváhagyást vagy engedélyt a YouTube-frissítésre; várd meg a JSON-ra vonatkozó, későbbi egyértelmű jóváhagyást.
- A JSON mindkét videótípusnál kötelező mezői: `status`, `channelKey`, `youtubeChannelId`, `videoId`, `title`, `description`, `tags`, `categoryId`, `playlistId`, `privacyStatus`, `youtube_scheduled_at`, `containsSyntheticMedia`, `defaultLanguage`. A `containsSyntheticMedia` logikai érték legyen. A `categoryId` értékét a kiválasztott csatorna `youtubeCategory.categoryId` mezőjéből vedd át; ne találd ki. A `privacyStatus` értéke longnál `unlisted`, Shortnál `private`. Longnál a `youtube_scheduled_at` a végső időzítés dátuma, amelyet az első API-frissítés megőriz. A státusz csak teljes, egyértelműen jóváhagyott adatokkal lehet `ready`.
- A két fájl kizárólag a metaadatmappába kerülhet. A JSON nem forrása az MD felülírásának.

## Playlist-egyeztetés

- A playlist kötelező mező. Ha a user nem adja meg, a videó témája alapján javasolj megfelelő playlistet.
- Ha a leírás alapján több playlist is ésszerű, vagy nem egyértelmű, melyik illik a videóhoz, jelezd ezt és egyeztess a userrel.
- Amíg a playlist, az időzítés vagy bármely más kötelező metaadat nem tiszta és végleges, ne lépj tovább, és ne állítsd a `meta.json`-t `ready` állapotúra.
- Short, vagyis portré videóhoz kizárólag olyan playlist választható, amelynek nevében szerepel a `SHORT` szó.
- Long videóhoz kizárólag olyan playlist választható, amelynek nevében nem szerepel a `SHORT` szó.
- A playlist javaslatánál és ellenőrzésénél a [`FreezWithMe-playlist.md`](./FreezWithMe-playlist.md) aktuális listáját használd.
- A longból indított Short-futásnál a long JSON `playlistId` értékéből keresd ki a long playlist nevét. Válaszd az azonos témanevű `SHORT` vagy `SHORTS` jelölésű párt. Az összevetésnél a kis- és nagybetűk, az emojik és a csatornahashtag eltérése figyelmen kívül hagyható. Ha nincs pontosan egy egyértelmű pár, kérdezd meg, melyik Short-playlistet használja.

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

Short esetén az alkalmazás az n8n `update` eredményével zárul. Hagyd ki a
lent leírt long Studio-lépést és az Ask Studio megnyitását. A külön Related
Video átadást a [Commitüzenet](#commitüzenet) szakasz írja le.

### Long videó előkészítése és kézi átadása

Long videónál az első `preflight` a privát, még nem időzített feltöltést
ellenőrzi. Az `update` előtt a jóváhagyott JSON-ban `privacyStatus: unlisted`
és nem üres `thumbnailPrompt` szükséges. Ha a `ready` JSON még `private`,
javítsd a láthatóság mezőjét és várd meg a javított JSON jóváhagyását és az
alkalmazási engedélyt. Csak az igazolt `updated` eredmény után futtasd:

```sh
make -C n8n-workflows/youtube-upload studio META="<long-json-teljes-útvonala>" STUDIO_MODE=thumbnail
```

Ez megnyitja a videóhoz tartozó Ask Studiót, beilleszti a jóváhagyott
thumbnailpromptot és nyitva hagyja a lapot. Az első long szakasz végén a
YouTube Studio felületén a videó továbbra is `Draft` állapotú. Ez a várt
állapot a kézi átadáskor, `unlisted` láthatósággal és időzítés nélkül.
Az Ask Studio eredményét a user
nézi meg. A chatben kérd meg, hogy küldje el a promptot, készítse el és
alkalmazza a thumbnailt, állítsa be kézzel az end screent, majd jelezze, ha
mindkettő kész, és indulhatnak a hátralévő Studio-beállítások. Ezután állj meg.
Ha a promptbeillesztés megakad, a kézi munkához add meg a Studio-linket és a
másolható promptot.

A user egyértelmű visszajelzése után, ugyanazzal az igazolt `updated` JSON-nal futtasd:

```sh
make -C n8n-workflows/youtube-upload studio META="<long-json-teljes-útvonala>" STUDIO_MODE=settings
```

A meglévő script beállítja a Paid promotion, AI use, Age restriction és Made
for kids mezőket, valamint a JSON `defaultLanguage` értéke alapján a Video
language mezőt. A long `unlisted` marad. A stdout JSON `steps` mezőjéből
röviden jelezd, mi sikerült, mi akadt el és melyik mentés `save-unverified`.
A `settings` kör akkor kész, ha a futás sikeres, és az öt mező `saved` vagy
`unchanged`, illetve a `save-unverified` állapotú mezőket a user kézzel
megerősítette. Külön Playwright-ellenőrzés nem fut. Hiba esetén csak az
érintett Studio-lépés próbálható újra az `updated` JSON-nal.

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

### Short ág és végső long időzítés

A long Studio-beállítások sikeres befejezése után kérdezd meg, van-e hozzá
Short, ha a user ezt még nem tisztázta. Egyértelmű nem esetén lépj a végső
időzítésre. Igen esetén kérd be a Short-címek közös előtagját és az első Short
publikálási dátumát. Használd a meglévő előtagszűrést és jelöltjóváhagyást.
A jóváhagyott sorozatot a kezdődátumtól naponta, az egyeztetett időben
ütemezd. Külön időpont hiányában az alapérték 16:00 a beállított időzónában.

A Shortokhoz az aktuális long adatait és Short-playlistpárját használd a fenti
forrás- és playlistszabályok szerint. Tartsd meg a Short MD-, JSON- és
alkalmazási jóváhagyását. Csak az összes kijelölt Short igazolt API-frissítése
után kérj kifejezett jóváhagyást a külön
[Related Video workflow-hoz](../../short-related-video/SKILL.md), és jelezd,
hogy melyik long videót állítod be. Add át a Shortok `updated` JSON-jait és a
long jóváhagyott azonosítóját és címét. A futás végén röviden jelezd a Short
eredményét. A long maradjon `unlisted`, amíg a Related Video eredménye minden
kijelölt Shorthoz `saved`, `already-set` vagy `saved-title-verified`. Részleges
eredménynél csak a hátralévő Shortokkal folytasd a Related Video lépést.

A végső időzítéshez használd az eredeti, igazolt `updated` long JSON-t:

```sh
python3 local-workflows/youtube-meta-update/youtube_meta_update.py schedule-long "<long-json-teljes-útvonala>"
```

Ekkor már csak ezt az API-parancsot futtasd, a long Studio-lépéseinek
ismétlése nélkül. A long akkor van időzítve, ha a
mentett `scheduleResult.status` értéke `scheduled`. Ha várakozás, megszakítás
vagy hiba miatt ez a lépés még nem futott le, jelezd röviden, hogy a long
időzítése hátravan. Sikertelen vagy bizonytalan API-válasznál a mentett
eredmény szerint jelezd, hogy az időzítés elmaradt vagy bizonytalan. A
visszajelzéshez a mentett eredményt használd, automatikus újrapróbálás nélkül.

Az `update` a fájl státuszát és eredményét maga menti; `updated` csak igazolt
visszaolvasás után siker. `error`, `unknown` vagy megmaradt `updating` esetén
ne állítsd vissza automatikusan `ready`-ra, és ne indíts új módosítást. Előbb az
n8n-futást és a tényleges YouTube-állapotot ellenőrizd, és külön user-kérés szükséges
az egyeztetett új indításhoz.

## Commitüzenet

A workflow sikeres befejezésekor vagy hibás leállásakor írj pontosan egy
másolható commitüzenetet. Előtte hagyj üres sort. Az üzenet önálló sorba
kerüljön, címke, felsorolásjel, idézőjel vagy kódformázás nélkül. Ez legyen a
chatválasz utolsó sora, kivéve az alábbi Short Related Video átadást.

Egy videónál a formátum `add yt <alapnév>`. Az alapnév a videó
metaadatfájljának pontos neve kiterjesztés nélkül. Ha a fájl még nem készült
el, a szokásos névadási szabály szerint képzett alapnevet használd.

Short-sorozathoz egy közös commitüzenetet adj a közös fájlalapnévvel és a
sorszámtartománnyal, például `add yt 20261227 thaifold kajak short 01-08`.

Ha a külön indított Short-futás összes jóváhagyott Shortja igazolt `updated` eredményt
kapott, és van egyeztetett Related Video, a commitüzenet után, külön
bekezdésben írd ki: „Ha jóváhagyod, indítom a kapcsolódó videó beállítását
[N] Shorthoz.” Ugyanott add meg az egyeztetett célvideó linkjét.

A Short workflow ezzel befejeződött. A user kifejezett igenje után indítsd
a külön [Related Video workflow-t](../../short-related-video/SKILL.md) az
adott futás `updated` JSON-jaival és a jóváhagyott célvideóval. A külön
futás eredménye nem része a Short alkalmazási eredményének. Jóváhagyás vagy
egyeztetett célvideó hiányában az átadás nem indít Studio-műveletet.

A közbenső egyeztetés és jóváhagyáskérés alatt még ne adj commitüzenetet.
Longból indított Short-futásnál a Related Video jóváhagyása közbenső átadás.
A commitüzenetet a teljes long workflow lezárásakor add meg.
