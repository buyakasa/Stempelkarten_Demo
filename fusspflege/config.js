// Hier kommen alle Einstellungen für einen Betrieb hin.
// Für jeden neuen Kunden: Kopie des Ordners, nur diese Datei anpassen.
window.STEMPEL_CONFIG = {
  name: "Fußpflege Musterschritt",          // Name des Betriebs
  subtitle: "Treuekarte",                   // Untertitel auf der Karte
  stampsTotal: 8,                           // Anzahl Stempel bis zur Prämie (muss mit backend/Code.gs übereinstimmen)
  reward: "1 Wellness-Fußbad mit Massage",  // Was es bei voller Karte gibt
  apiUrl: "https://script.google.com/macros/s/DEINE_SCRIPT_ID/exec", // URL nach dem Bereitstellen eintragen; solange der Platzhalter drinsteht, läuft die Karte im Demo-Modus
  color: "#0e7c72",                         // Hauptfarbe
  accent: "#f4f8f7",                        // Hintergrundfarbe
  demoNotice: "Demo – fiktiver Betrieb"     // Hinweis für Demos; bei echten Kunden leer lassen ("")
};
