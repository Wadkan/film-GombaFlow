---
name: youtube-short-related-video
description: Set the approved Related Video on the completed Shorts batch in YouTube Studio.
disable-model-invocation: true
---

# Short Related Video

1. A Shorts workflow lezárása után, a Related Video átadás kifejezett jóváhagyásával indulj. Használd az átadott `updated` JSON-fájlokat, a csatornaazonosítót és a jóváhagyott célvideó azonosítóját. A kereséshez használd a célvideó pontos, jelenlegi címét. Ha hiányzik, ebben a külön lépésben egyeztesd.
2. A repó gyökeréből futtasd a parancsot az adott sorozat pontos fájllistájával, idézőjelezve minden argumentumot. A bejelentkezett Chrome-ban a megfelelő csatornának és az Advanced features hozzáférésnek aktívnak kell lennie. A célvideó legyen nyilvános vagy nem listázott.

    ```sh
    n8n-workflows/youtube-upload/.venv/bin/python \
      n8n-workflows/youtube-upload/short_related_video.py \
      --channel-id "$channel_id" --related-id "$related_id" \
      --related-title "$related_title" "$short_json"
    ```

    Sorozatnál add át a többi Short JSON-útvonalát is külön argumentumként. A Chrome engedélykérése a meglévő [Studio-kapcsolat](../../../n8n-workflows/youtube-upload/README.md#kapcsolódás-a-bejelentkezett-chrome-hoz) szerint működik.

3. A JSON-eredmény alapján add meg a sikeres Shortok számát, és az első megakadás okát, Studio-linkjét és az esetleg hátralévő Shortokat. A `saved` és az `already-set` azonosítóval igazolt. A `saved-title-verified` esetén a kiválasztás azonosító alapján történt, az újranyitott mező címe egyezik. A `save-unverified` esetén kézzel ellenőrizd a linket újabb mentés előtt. Új próbához csak ezt a parancsot hívd az érintett Shortokkal.
