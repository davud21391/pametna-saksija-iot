# Nastavak rada na pametnoj saksiji


## Spojevi

| Komponenta | Spoj |
|---|---|
| Vanjska LED | GPIO25 → 330 Ω → anoda LED. Katoda → GND. |
| LDR modul | VCC → 3V3, GND → GND, AO → GPIO35. DO ostavi slobodan. |
| Sonda vlage | D32 pobuđuje sondu, D34 očitava analogni signal. Tačne rupice su niže. |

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

Uređaj šalje očitanja svjetla, stanje LED i kalibriranu vlagu zemlje. Demo je i dalje dostupan za testiranje.

## Spajanje i kalibracija vlage

LED i LDR ostaju na D25 i D35. Za vlagu koristimo samo dvokraku sondu iz seta OKY3442. Izvuci njen dvopolni kabl iz plavog relejnog modula. Redoslijed dvije žice sonde je svejedno.

| Žica ili dio | Tačno gdje ide |
|---|---|
| Jumper s ESP32 D32 | A30 |
| Otpornik 2,2 kΩ (može 3,3 ili 4,7 kΩ) | C30 i C33 |
| Prva žica dvokrake sonde | A33 |
| Druga žica dvokrake sonde | A36 |
| Otpornik 100 kΩ, paralelno sa sondom | E33 i E36 |
| Jumper s ESP32 D34 | B36 |
| Otpornik 10 kΩ | C36 i C38 |
| Jumper do mase | D38 i E55 |
| Masa | Postojeći red 55 ostaje spojen na ESP32 GND preko B55 |

Provjeri da su redovi 30, 33 i 36 u grupi A–E slobodni prije slaganja. Ako kabl sonde ima ženske krajeve na oba kraja, u njih ubaci kratak muško–muški jumper pa ga ubodi u bijelu ploču. Gornji dio sonde i konektor ostaju suhi.

Nakon učitavanja otvori Serial Monitor na 115200 i uključi New Line. Zabodi sondu u suhu zemlju, sačekaj da se broj ustali i pošalji **dry**. U vlažnoj zemlji na istoj dubini pošalji **wet**. Program sprema kalibraciju na ESP32. Dashboard pokazuje relativnu vlagu između tih dviju tačaka, s upozorenjem na 30% ili manje. Kratko napajanje sonde tokom mjerenja smanjuje trošenje elektroda.

Za demonstraciju možeš kalibrirati suhu sondu na zraku i mokru u vodi. U tom slučaju odspojena sonda može dati isto očitanje kao suha. Za zalijevanje kalibriraj u zemlji.
