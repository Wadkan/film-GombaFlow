# YouTube Studio automatizálás

Az n8n sikeres API-frissítése **után** futó, külön Python Playwright-lépés.
A meglévő CLI továbbra is csak `ready` bemenetet fogad; ez a script csak
`updated` JSON-t és egyező `updateResult.videoId` mellett sikeres
`updateResult.status: updated`, `step: verification`, `partialSuccess: false`
eredményt fogad. Nem hívja az n8n-t, és sem a metaadatfájlt, sem az
`updateResult` mezőt nem írja át. A jóváhagyást és az alkalmazási engedélyt
az agent kezeli; nincs új jóváhagyási kérdés a scriptben.

## Telepítés

Python 3.12+, grafikus munkamenet és a Playwright által támogatott operációs
rendszer szükséges. A repó gyökeréből:

```sh
python3 -m venv n8n-workflows/youtube-upload/.venv
n8n-workflows/youtube-upload/.venv/bin/python -m pip install -r n8n-workflows/youtube-upload/requirements.txt
n8n-workflows/youtube-upload/.venv/bin/python -m playwright install chromium
```

Linux CI-n a rendszerfüggőségekhez szükség lehet a
`python -m playwright install --with-deps chromium` parancsra is a fenti
virtuális környezetből. A `.venv/` és a Python cache Gitből kizárt.
A Playwright és tranzitív Python-függőségei rögzített verziójúak;
a böngészőverziót a Playwright telepítője választja hozzájuk.
Telepítési referencia: [Playwright Python](https://playwright.dev/python/docs/library).

## Kapcsolódás a bejelentkezett Chrome-hoz

A `studio` target Playwright scripttel, CDP-n kapcsolódik a már futó Chrome-hoz.
Nem indít külön böngészőt, nem másol profilt vagy munkamenetsütiket.
A Chrome 144+ `chrome://inspect/#remote-debugging` oldalán engedélyezd a távoli
hibakeresést, és fogadd el a Chrome kapcsolódási kérését, ha megjelenik.
A megfelelő Google-fiók és YouTube-csatorna ebben a Chrome-ban legyen bejelentkezve.
Forrás: [Chrome beállítások](https://developer.chrome.com/docs/devtools/agents/get-started/configuration/),
[Playwright CDP](https://playwright.dev/python/docs/api/class-browsertype#browser-type-connect-over-cdp).

A `CDP_ENDPOINT=auto` alapérték a Playwright 1.65 beépített `chrome`
felderítését használja, amely a Chrome helyi hibakeresési portját olvassa és
az új `/devtools/browser` végponthoz kapcsolódik. A rögzített 1.65 verzió az új Chrome-kapcsolódást és a kapcsolódást
blokkoló alvó lapok javítását is tartalmazza.
Forrás: [Playwright #41714](https://github.com/microsoft/playwright/issues/41714).
A Chrome minden új kapcsolódásnál ismételt engedélyt kérhet; erre a script
legfeljebb 120 másodpercet vár. A `no_defaults=True` megőrzi a csatlakoztatott
böngésző beállításait. Más Chrome-kiadás vagy egyedi
adatkönyvtár esetén add meg a címet a `CDP_ENDPOINT` Make-változóban vagy a
script `--cdp-endpoint` paraméterével. A közvetlen CLI alapértéke a
`YOUTUBE_STUDIO_CDP_ENDPOINT` környezeti változóval is megadható.
Csak helyi, porttal megadott HTTP/WS cím fogadható el.
Sikertelen kapcsolódáskor `CDP_CONNECTION_FAILED` hibával megáll; nincs új böngészős fallback.

A script a videó saját Studio-oldalát új lapon nyitja meg. A megnyitott lap
és a böngésző a futás után nyitva marad. Az Ask Studio előkészítése után azonnal visszaadja
az eredményt és lekapcsolódik; a kézi munkához nem kell a teljes böngészőt bezárni.
Egy CDP-címhez egyszerre egy helyi Studio-futás kapcsolódhat.

A régi `login` parancs kizárólag külön kérésre használható, külön profilos
munkamenet létrehozására; a `studio` target nem használja ezt a profilt.
A napi Chrome-profil indítását vagy másolását ez a parancs továbbra sem végzi.

## Futtatás

A JSON és az alkalmazás user általi engedélyezése után az agent előbb a
meglévő CLI `preflight`, majd `update` parancsát futtatja. Csak sikeres
n8n-eredmény után:

```sh
make -C n8n-workflows/youtube-upload studio META="/teljes/út/meta.json"
```

Az alapértelmezett `all` mód először a Studio-beállításokat alkalmazza, majd
előkészíti az Ask Studio promptját. A két rész önállóan is futtatható ugyanazzal
az igazolt `updated` JSON-nal:

```sh
make -C n8n-workflows/youtube-upload studio META="/teljes/út/meta.json" STUDIO_MODE=thumbnail
make -C n8n-workflows/youtube-upload studio META="/teljes/út/meta.json" STUDIO_MODE=settings
```

A `thumbnail` mód csak az Ask Studio promptját illeszti be, a `settings` mód
pedig külön lapon futtatja a négy nyilatkozat és a videó nyelvének beállítását.
A közvetlen Python-parancson ugyanezek a módok a `--mode` kapcsolóval választhatók.

A futás a JSON `videoId`, `defaultLanguage` és `thumbnailPrompt` mezőiből
dolgozik, angol Studio-felületen (`hl=en`). A videó playlist-tagságát az n8n
igazolja. A záróképernyőt a felhasználó kézzel állítja.

A script a Studio-ban négy alapértéket állít be:

- Paid promotion: „No, my video doesn’t include paid promotion”.
- AI use: „No, AI wasn’t used”.
- Age restriction: „No, don't restrict my video to viewers over 18 only”.
- Audience: „No, it's not made for kids”.

A változó értékeket menti, és legfeljebb 20 másodpercig vár a „Changes saved”
visszajelzésre. Ha a visszajelzés elmarad, az érintett mezők állapota
`save-unverified` marad, és a következő lépés elindul. A „Video language” mezőt
a JSON `defaultLanguage` értéke alapján állítja be. Ha a nyelvválasztó
kijelölési állapota hiányzik, kiválasztja a kért nyelvet. Egyetlen videóoldalon
dolgozik, újratöltés és a mentett értékek visszaolvasása nélkül.

## Ask Studio és kézi átvétel

A jóváhagyott MD végén, a metaadatokkal együtt készül a
`## YouTube thumbnail prompt` szakasz. Az MD jóváhagyásakor az agent a teljes
promptot változtatás nélkül a JSON `thumbnailPrompt` mezőjébe másolja.
Nincs külön jóváhagyási kör. A mező nem üres szöveg; nem része a YouTube
leírásának. A régi JSON-okból hiányzó promptot előbb egyeztesd a userrel.
Az API CLI a régi JSON-okat továbbra is elfogadja; a Studio-lépéshez a prompt
kötelező. Az n8n nem alkalmazza ezt a mezőt a YouTube Data API-n.

A script ugyanarról a videóoldalról nyitja meg az Ask Studiót. A panel
az aktuális videó kontextusát használja. Az „Ask something” mezőbe thumbnail
készítésére kérő bevezetőt és a JSON teljes promptját illeszti. Egy eltérő
meglévő piszkozat esetén hibával átadja a lapot.

A Studio-lap előtérbe kerül. A script jelzi a kézi átvételt, visszaadja a
JSON-eredményt, majd lekapcsolódik a Chrome-ról. A küldést, generálást,
képválasztást és alkalmazást a felhasználó végzi.

## Eredmény és hiba

A script stdoutja egyetlen JSON-sor; a napló stderrre megy. Gépi hívónál a
Make saját könyvtárüzenetei a `make --no-print-directory -C ...` kapcsolóval
elnyomhatók. A bemeneti fájl változatlan marad minden kimenet mellett.

- `status: success`, `step: handoff`, `steps.thumbnail: prepared`,
  `generationStarted: false`: a prompt ki van töltve, a generálás kézi feladat.
- `status: success`, `step: settings`: a beállítási kör lefutott. A mentések
  eredményét mezőnként a `steps` tartalmazza.
- A Studio-beállítások állapota `unchanged`, `saved`, `save-unverified` vagy
  `pending`. A `saved` a mentési visszajelzést jelzi.
- `status: error` esetén a `code`, `message` és `step` azonosítja a hibát.
  `status: unknown` esetén futási hiba mellett mentés is bizonytalan.
- Scriptkilépés: `0` siker, `2` bemeneti vagy indítás előtti hiba, `1`
  futás közbeni hiba. A Make a script hibáját saját kilépési kódjával jelzi.

Bizonytalan mentésnél ellenőrizd az érintett mezőt a nyitva hagyott Studio-lapon.
Új Studio-próbához használd a meglévő `updated` JSON-t ugyanazzal a `studio`
paranccsal. A helyi zárolás, a tesztprofilok és a segédfájlok a `/tmp` alá kerülnek.

## Automatizált ellenőrzés és igazolás határa

```sh
make test
# Csak ez a komponens:
make -C n8n-workflows/youtube-upload test
# Másik virtuális környezettel a teljes suite:
make test STUDIO_PYTHON=/teljes/út/python
```

A gyökér `make test` kötelezően futtatja ezt a suite-ot is. Hiányzó
Playwright/Chromium esetén hibázik, nem hagyja ki zöldként a böngészős teszteket.
Valódi headless Chromium egy loopback HTTP tesztoldallal dolgozik; a tesztek
minden külső hálózati kérést blokkolnak. Lefedik a Studio-beállítások mentését,
a prompt beillesztését, az egyetlen videóoldal használatát és a záróképernyő
érintetlenségét. Az éles YouTube Studio felületét és videókontextusát külön
éles próbával lehet igazolni.
