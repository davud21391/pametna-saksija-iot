# Pametna saksija | IoT projekat

ESP32 mjeri relativnu vlažnost zemlje i okolno svjetlo te automatski pali LED diodu u mraku. Angular stranica prikazuje očitanja uživo, upozorenje za zalijevanje i trendove mjerenja. Firebase Realtime Database čuva očitanja, a Firebase Hosting služi za objavu stranice.

Prva verzija koristi simulirana očitanja. Nakon spajanja senzora, ESP32 će slati podatke u istom formatu.
