# Ristorante Roma · Online-Bestellung (Demo)

Vorführ-Version einer Bestellseite mit Abholung per QR-Code für Ristorante Roma, Bad Nauheim.

- Gäste: Speisekarte, Warenkorb, Abholzeit, Bestellseite mit QR-Code und 4-stelligem Code
- Team: Link mit `#team` am Ende öffnen, PIN eingeben (Start-PIN 1234). Ausgabe mit Kamera-Scan, Küchen-Board, Einstellungen
- Daten: Supabase (live auf allen Geräten). Ohne Eintrag in `config.js` nur im jeweiligen Browser

## Einrichtung
1. In Supabase ein Projekt anlegen und `supabase-setup.sql` im SQL Editor ausführen.
2. Project URL und anon public Key in `config.js` eintragen.
3. GitHub Pages aktivieren: Settings > Pages > Branch `main`, Ordner `/ (root)`.

Fotos: Pexels. Die Seite ist für Suchmaschinen gesperrt (`noindex`, `robots.txt`).
