// Gemeinsames Backend für die Stempelkarte – läuft in Google Apps Script, Daten in einem Google Sheet.
// Derselbe Code für jeden Betrieb. Pro Betrieb gibt es ein eigenes Sheet mit eigenem Skript und eigener PIN.
// Einstellungen pro Betrieb (Skripteigenschaften): PIN (Pflicht), STAMPS_TOTAL (Standard 10), COOLDOWN_MIN (Standard 0).
// Einrichtung: siehe README.md

const SHEET_NAME = 'Karten';
const LOG_NAME = 'Verlauf';

function prop_(key, fallback) {
  const v = PropertiesService.getScriptProperties().getProperty(key);
  return v === null || v === '' ? fallback : Number(v);
}
function stampsTotal_() { return prop_('STAMPS_TOTAL', 10); }
// Abstand zwischen zwei Einzelstempeln in Minuten. 0 = beliebig oft. Für echten Betrieb z. B. 120 setzen.
function cooldownMin_() { return prop_('COOLDOWN_MIN', 0); }

function getPin_() {
  const pin = PropertiesService.getScriptProperties().getProperty('PIN');
  if (!pin) throw new Error('PIN fehlt: unter Projekteinstellungen > Skripteigenschaften eintragen');
  return pin;
}

function sheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(SHEET_NAME);
  if (!sh) {
    sh = ss.insertSheet(SHEET_NAME);
    sh.appendRow(['id', 'erstellt', 'stempel', 'letzter_stempel']);
  }
  return sh;
}

// Jede Änderung wird hier mit Stand vorher und nachher festgehalten. Es wird nie etwas gelöscht.
function logSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(LOG_NAME);
  if (!sh) {
    sh = ss.insertSheet(LOG_NAME);
    sh.appendRow(['zeit', 'id', 'aktion', 'vorher', 'nachher', 'rueckgaengig']);
  }
  return sh;
}

function findRow_(sh, id) {
  const data = sh.getDataRange().getValues();
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][0]) === String(id)) return { row: i + 1, values: data[i] };
  }
  return null;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function log_(id, action, before, after, undoable) {
  logSheet_().appendRow([new Date(), id, action, before, after, undoable ? '' : '-']);
}

// Die letzten Einträge einer Karte, neueste zuerst
function history_(id, limit) {
  const data = logSheet_().getDataRange().getValues();
  const out = [];
  for (let i = data.length - 1; i >= 1 && out.length < limit; i--) {
    if (String(data[i][1]) !== String(id)) continue;
    out.push({
      nr: i + 1,
      zeit: data[i][0],
      aktion: data[i][2],
      vorher: Number(data[i][3]),
      nachher: Number(data[i][4]),
      undoable: data[i][5] === '',
    });
  }
  return out;
}

function state_(id, stamps, extra) {
  return Object.assign({ ok: true, stamps: stamps, total: stampsTotal_(), history: history_(id, 8) }, extra || {});
}

function setStamps_(sh, r, value, resetTime) {
  sh.getRange(r.row, 3).setValue(value);
  if (resetTime) sh.getRange(r.row, 4).setValue('');
}

// Kundenseite liest den Stand (ohne PIN, ohne Verlauf)
function doGet(e) {
  const action = e.parameter.action;
  if (action === 'card') {
    const r = findRow_(sheet_(), e.parameter.id);
    if (!r) return json_({ ok: false, error: 'Karte nicht gefunden' });
    return json_({ ok: true, stamps: Number(r.values[2]), total: stampsTotal_() });
  }
  return json_({ ok: false, error: 'Unbekannte Aktion' });
}

// Personal-Aktionen (mit PIN)
function doPost(e) {
  const body = JSON.parse(e.postData.contents);
  if (String(body.pin) !== getPin_()) return json_({ ok: false, error: 'PIN falsch' });

  if (body.action === 'ping') return json_({ ok: true, total: stampsTotal_(), version: 2 });

  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sh = sheet_();
    const TOTAL = stampsTotal_();

    if (body.action === 'create') {
      const id = Utilities.getUuid().replace(/-/g, '').slice(0, 8).toUpperCase();
      sh.appendRow([id, new Date(), 0, '']);
      log_(id, 'create', 0, 0, false);
      return json_({ ok: true, id: id, stamps: 0, total: TOTAL });
    }

    const r = findRow_(sh, body.id);
    if (!r) return json_({ ok: false, error: 'Karte nicht gefunden' });
    const current = Number(r.values[2]);

    // Stempel vergeben: count = Anzahl (Standard 1)
    if (body.action === 'stamp') {
      const count = Math.max(1, Math.floor(Number(body.count) || 1));
      const last = r.values[3];
      const now = new Date();
      if (count === 1 && last && now - new Date(last) < cooldownMin_() * 60 * 1000) {
        return json_(Object.assign(state_(body.id, current), { ok: false, error: 'Schon gestempelt – bitte etwas warten' }));
      }
      if (current >= TOTAL) {
        return json_(Object.assign(state_(body.id, current), { ok: false, error: 'Karte ist voll – bitte Prämie einlösen' }));
      }
      if (current + count > TOTAL) {
        return json_(Object.assign(state_(body.id, current), { ok: false, error: 'Es passen nur noch ' + (TOTAL - current) + ' Stempel auf die Karte' }));
      }
      const stamps = current + count;
      sh.getRange(r.row, 3, 1, 2).setValues([[stamps, now]]);
      log_(body.id, 'stamp', current, stamps, true);
      return json_(state_(body.id, stamps));
    }

    // Stempel entfernen: count = Anzahl; Verlauf bleibt erhalten
    if (body.action === 'remove') {
      const count = Math.max(1, Math.floor(Number(body.count) || 1));
      if (current === 0) return json_(Object.assign(state_(body.id, current), { ok: false, error: 'Karte ist schon leer' }));
      const stamps = Math.max(0, current - count);
      setStamps_(sh, r, stamps, false);
      log_(body.id, 'remove', current, stamps, true);
      return json_(state_(body.id, stamps));
    }

    // Karte komplett leeren
    if (body.action === 'clear') {
      if (current === 0) return json_(Object.assign(state_(body.id, current), { ok: false, error: 'Karte ist schon leer' }));
      setStamps_(sh, r, 0, true);
      log_(body.id, 'clear', current, 0, true);
      return json_(state_(body.id, 0));
    }

    // Prämie einlösen (nur bei voller Karte)
    if (body.action === 'redeem') {
      if (current < TOTAL) return json_(Object.assign(state_(body.id, current), { ok: false, error: 'Karte ist noch nicht voll' }));
      setStamps_(sh, r, 0, true);
      log_(body.id, 'redeem', current, 0, true);
      return json_(state_(body.id, 0));
    }

    // Rückgängig: der letzte noch nicht zurückgenommene Schritt wird auf den Stand davor zurückgesetzt.
    // Mehrmals drücken geht Schritt für Schritt weiter zurück.
    if (body.action === 'undo') {
      const log = logSheet_();
      const entries = history_(body.id, 200).filter(function (h) { return h.undoable; });
      if (!entries.length) return json_(Object.assign(state_(body.id, current), { ok: false, error: 'Nichts zum Rückgängigmachen' }));
      const h = entries[0];
      log.getRange(h.nr, 6).setValue('ja');
      setStamps_(sh, r, h.vorher, true);
      log_(body.id, 'undo', current, h.vorher, false);
      return json_(state_(body.id, h.vorher));
    }

    // Auf einen bestimmten früheren Stand springen: to = Anzahl Stempel dieses Standes
    if (body.action === 'restore') {
      const to = Math.floor(Number(body.to));
      if (!(to >= 0 && to <= TOTAL)) return json_({ ok: false, error: 'Ungültiger Stand' });
      if (to === current) return json_(Object.assign(state_(body.id, current), { ok: false, error: 'Karte hat diesen Stand schon' }));
      setStamps_(sh, r, to, true);
      log_(body.id, 'restore', current, to, true);
      return json_(state_(body.id, to));
    }

    // Verlauf einer Karte anzeigen
    if (body.action === 'history') return json_(state_(body.id, current));

    return json_({ ok: false, error: 'Unbekannte Aktion' });
  } finally {
    lock.releaseLock();
  }
}
