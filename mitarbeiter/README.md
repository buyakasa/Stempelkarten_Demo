# Stempeln – eine App für alle Betriebe

Live: https://buyakasa.github.io/Stempelkarten_Demo/mitarbeiter/ (aufs Handy: Safari > Teilen > Zum Home-Bildschirm)

## Was sie kann
- Betrieb wählen, PIN eingeben (optional merken), Karte scannen oder Code tippen
- Mehrere Stempel auf einmal geben (+/−), Stempel entfernen, Karte leeren
- Rückgängig (Schritt für Schritt) und „Auf diesen Stand“ im Verlauf – nichts wird je gelöscht, jede Änderung steht im Sheet-Blatt „Verlauf“
- Neue Karte anlegen mit QR-Code für den Kunden
- Weitere Betriebe direkt in der App hinzufügen (nur auf diesem Gerät gespeichert) oder fest in `betriebe.js` eintragen

## Backend pro Betrieb aktualisieren (einmal, je Betrieb ca. 2 Minuten)
1. Sheet des Betriebs öffnen > Erweiterungen > Apps Script
2. Inhalt von `Code.gs` durch `backend/Code.gs` aus diesem Ordner ersetzen, speichern
3. Bereitstellen > Bereitstellungen verwalten > Stift > Version: **Neue Version** > Bereitstellen (die URL bleibt gleich)
4. Optional in Projekteinstellungen > Skripteigenschaften: `STAMPS_TOTAL` (Standard 10), `COOLDOWN_MIN` (0 = Test, für echten Betrieb z. B. 120). Die PIN bleibt, wie sie ist.

Neuer Betrieb: Sheet anlegen, Code.gs einfügen, Skripteigenschaft `PIN` setzen, als Web-App bereitstellen (Ausführen als: ich, Zugriff: Alle), URL in der App eintragen.
Solange ein Betrieb noch das alte Backend hat, zeigt die App einen Hinweis und nur +1 und Einlösen gehen.
