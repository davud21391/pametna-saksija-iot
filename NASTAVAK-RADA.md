# Nastavak rada na pametnoj saksiji

Zajednički ESP32 sada ima režim Saksija i režim Kuća. Odspoji USB prije promjene jumpera. D23 slobodan bira Saksiju, a D23 spojen na GND bira Kuću pri sljedećem uključivanju. Sonda OKY3442 je dvokraka, pa je spoj i kalibracija opisana u uputama SPOJEVI-ESP32.md u repozitoriju Pametna kuća IoT.

## Spojevi

| Komponenta | Spoj |
|---|---|
| Vanjska LED | GPIO25 → 330 Ω → anoda LED. Katoda → GND. |
| LDR modul | VCC → 3V3, GND → GND, AO → GPIO35. DO ostavi slobodan. |
| Sonda vlage | Predviđena za GPIO34. Dodavanje i kalibracija sonde ostaju za kasnije. |

Odspoji USB prije pomjeranja žica. Shema je u [rasporedu za ESP32 DevKit V1](output/hardware/Pametna%20saksija%20-%20ESP32%20DevKit%20V1%20breadboard.png).

## ESP32 i kalibracija svjetla

Otvori **firmware/PametnaSaksija/PametnaSaksija.ino** u Arduino IDE-u. Odaberi **DOIT ESP32 DEVKIT V1** i port uređaja, na ovom računaru **COM3**. Instaliraj **ArduinoJson 7.4.2** kroz Library Manager. Firmware je pripremljen za **Espressif Arduino ESP32 4.0.0**.

Firmware radi lokalno bez mrežnih podataka. Otvori Serial Monitor na **115200 baud** s opcijom **New Line**.

1. Pokrij LDR do nivoa svjetla na kojem želiš da se LED upali. Pošalji **dark**.
2. Osvijetli LDR normalnim svjetlom i pošalji **light**. Očitanja se moraju razlikovati za najmanje 100 ADC jedinica. Kalibracija ostaje spremljena nakon ponovnog pokretanja.
3. Lokalno možeš probati **on**, **off** i **auto**. U automatskom režimu LED se pali na 20% kalibriranog raspona ili manje, a gasi na 30% ili više. Fizički smjesti LDR tako da svjetlo vanjske LED ne pada direktno na njega.

## Povezivanje s Firebaseom

1. U Firebase Authentication uključi način prijave emailom i lozinkom ako već nije uključen. Kreiraj zaseban korisnički račun za ESP32 i zabilježi njegov UID.
2. Objavi pravila iz korijena repozitorija komandom **firebase deploy --only database --project pametna-saksija-iot**.
3. U Firebase Realtime Database Console postavi **deviceAccess/pot-01/uid** na UID tog računa, kao string. Demo zadržava postojeći račun i svoju putanju.
4. Kopiraj **firmware/PametnaSaksija/secrets.example.h** u **secrets.h** u istom folderu i popuni Wi-Fi podatke te email i lozinku ESP32 računa. ESP32 koristi mrežu na 2,4 GHz. Fajl **secrets.h** ostaje lokalno i Git ga ignoriše.
5. Učitaj firmware još jednom. Na dashboardu odaberi stvarnu saksiju i prijavi se kao vlasnik. Kad stigne svježe očitanje, provjeri **Uključi**, **Isključi** i **Auto**. Dashboard prikazuje potvrdu tek kad ESP32 upiše ID izvršene komande. Pri promjeni LED stanja ESP32 šalje događaj u historiju.
6. Za lokalni dashboard pokreni **npm --prefix web ci** pa **npm --prefix web start**. Za objavu dashboarda koristi upute za Firebase Hosting iz [README.md](README.md).

Uređaj šalje očitanja svjetla i stanje LED. Dashboard prikazuje da sonda vlage nije povezana dok ESP32 ne počne slati stvarne podatke o vlažnosti. Demo je i dalje dostupan za testiranje.
