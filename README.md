# Pametna saksija | IoT projekat

[Otvori live dashboard](https://pametna-saksija-iot.web.app)

ESP32 mjeri relativnu vlažnost zemlje i okolno svjetlo te automatski pali LED diodu u mraku. Angular stranica prikazuje očitanja uživo, upozorenje za zalijevanje i trendove mjerenja. Firebase Realtime Database čuva očitanja, a Firebase Hosting služi za objavu stranice.

Prva verzija koristi simulirana očitanja. Nakon spajanja senzora, ESP32 će slati podatke u istom formatu.

## Objava na Firebase Hosting

Iz korijena repozitorija pokreni produkcijski build i objavi rezultat putem Firebase CLI-ja:

```sh
npm --prefix web ci
npm --prefix web run build
npx firebase-tools login
npx firebase-tools deploy --only hosting --project pametna-saksija-iot
```

Hosting koristi `web/dist/web/browser`. Za svježa demo očitanja i potvrde LED komandi pokreni simulator prema uputama u [web/README.md](web/README.md).
