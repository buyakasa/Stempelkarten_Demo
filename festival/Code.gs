// Google Apps Script als Backend fuer "Wo bist du?"
// Einrichtung: Google Sheet anlegen > Erweiterungen > Apps Script > diesen Code einfuegen
// > Bereitstellen > Neue Bereitstellung > Typ: Web-App
// > Ausfuehren als: Ich | Zugriff: Jeder > Bereitstellen > URL kopieren.

const SHEET_NAME = 'Status';
const MAX_ROWS = 501; // Kopfzeile + 500 Eintraege
const MAX_PHOTO = 45000; // Zellen fassen max. 50.000 Zeichen

function sheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(SHEET_NAME);
    sh.appendRow(['ts', 'name', 'where', 'meet', 'photo']);
  }
  return sh;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

// Liefert die letzten 60 Eintraege, neueste zuerst
function doGet(e) {
  const sh = sheet_();
  const last = sh.getLastRow();
  let entries = [];
  if (last >= 2) {
    const start = Math.max(2, last - 59);
    const rows = sh.getRange(start, 1, last - start + 1, 5).getValues();
    entries = rows.map(r => ({
      at: Number(r[0]) || 0,
      name: String(r[1] || ''),
      where: String(r[2] || ''),
      meet: String(r[3] || ''),
      photo: String(r[4] || '')
    })).reverse();
  }
  return json_({ entries: entries });
}

// Speichert einen neuen Status als neue Zeile
function doPost(e) {
  let data;
  try {
    data = JSON.parse(e.postData.contents);
  } catch (err) {
    return json_({ ok: false, error: 'ungueltige Daten' });
  }
  const where = String(data.where || '').trim().slice(0, 40);
  if (!where) return json_({ ok: false, error: 'Ort fehlt' });

  const photo = (data.photo && String(data.photo).length < MAX_PHOTO) ? String(data.photo) : '';
  const at = Date.now();
  const sh = sheet_();
  sh.appendRow([
    at,
    String(data.name || '').trim().slice(0, 16),
    where,
    String(data.meet || '').trim().slice(0, 60),
    photo
  ]);

  // Alte Eintraege entfernen, damit das Sheet klein bleibt
  const last = sh.getLastRow();
  if (last > MAX_ROWS) sh.deleteRows(2, last - MAX_ROWS);

  return json_({ ok: true, at: at });
}
