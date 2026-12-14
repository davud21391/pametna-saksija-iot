# Pametna saksija IoT

Otvori korijen ovog repozitorija u VS Codeu ili Codexu. Angular aplikacija je u folderu `web/`.

## Pokretanje na drugom laptopu

```bash
npm --prefix web ci
npm --prefix web start
```

Dashboard je na [localhost:4200](http://localhost:4200/). Objavljena verzija je na [Firebase Hostingu](https://pametna-saksija-iot.web.app/).

Za test bez ESP32 kopiraj `web/.env.example` u `web/.env` i lokalno upiši email i lozinku Firebase naloga simulatora. Pokreni `npm --prefix web run simulate` u drugom terminalu, pa se na dashboard prijavi kao vlasnik. Fajl `.env` drži lokalno.

## ESP32 i breadboard

Koristi [raspored za ESP32 DevKit V1 sa 30 pinova](output/hardware/Pametna%20saksija%20-%20ESP32%20DevKit%20V1%20breadboard.png). Prije pomjeranja žica izvuci USB.

| Komponenta | Spoj |
|---|---|
| Vanjska LED | GPIO25 → otpornik od 330 Ω → anoda LED. Katoda → GND. |
| LDR modul | VCC → 3V3, GND → GND, AO → GPIO35. DO ostavi slobodan. |
| Kapacitivna sonda vlage, kad je nabaviš | Analogni izlaz → GPIO34, GND → GND. Za model koji podržava napajanje na 3,3 V koristi 3V3. |

## Gdje smo stali

Dashboard i Firebase simulator već rade. Prvi korak na drugom laptopu je spojiti ESP32 podatkovnim USB kablom i kroz Arduino IDE učitati Blink test na GPIO25. Zatim provjeri mijenja li se `analogRead(35)` kad pokriješ ili osvijetliš LDR.

Firmware za ESP32 i Firebase još treba napisati. Kao referencu za postojeće komande, potvrde i historiju koristi `web/scripts/simulate.mjs` i `database.rules.json`. Kad ESP32 preuzme potvrđivanje komandi, ugasi simulator. Sondu vlage dodaj i kalibriraj kad je nabaviš.
