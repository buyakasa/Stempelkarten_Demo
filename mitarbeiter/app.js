(() => {
  const $ = id => document.getElementById(id);
  const LS = 'stempeln-betriebe', PINK = 'stempeln-pin-';
  let lastHist = [], biz = null, pin = '', total = 10, stamps = 0, currentId = null, newV2 = true, cnt = 1, pending = null;

  const store = () => { try { return JSON.parse(localStorage.getItem(LS)) || []; } catch (e) { return []; } };
  const all = () => (window.BETRIEBE || []).concat(store());
  const show = v => ['vHome', 'vLogin', 'vApp'].forEach(x => $(x).classList.toggle('hidden', x !== v));
  const say = (t, ok) => { const r = $('result'); r.textContent = t || ''; r.className = 'msg ' + (t ? (ok ? 'ok' : 'err') : ''); };

  async function api(body) {
    const res = await fetch(biz.apiUrl, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(Object.assign({ pin }, body)) });
    return res.json();
  }

  // ---- Betriebe ----
  function renderList() {
    const l = $('list'); l.innerHTML = '';
    all().forEach(b => {
      const el = document.createElement('button');
      el.className = 'tile'; el.textContent = b.name;
      if (/DEINE_SCRIPT_ID/.test(b.apiUrl)) { const s = document.createElement('small'); s.textContent = 'Backend fehlt noch'; el.appendChild(s); }
      el.onclick = () => pick(b);
      l.appendChild(el);
    });
    const add = document.createElement('button');
    add.className = 'tile empty'; add.innerHTML = '<b>+</b>Betrieb hinzufügen';
    add.onclick = () => { $('addForm').classList.remove('hidden'); $('aName').focus(); };
    l.appendChild(add);
  }
  function pick(b) {
    biz = b; $('lName').textContent = b.name; $('loginMsg').textContent = '';
    if (/DEINE_SCRIPT_ID/.test(b.apiUrl)) { show('vLogin'); $('pin').value = ''; $('loginMsg').textContent = 'Für diesen Betrieb ist noch kein Backend eingerichtet (siehe README). Trag die Script-URL in betriebe.js ein.'; $('loginMsg').className = 'msg err'; return; }
    let saved = ''; try { saved = localStorage.getItem(PINK + b.id) || ''; } catch (e) {}
    $('pin').value = saved; $('remember').checked = !!saved;
    show('vLogin');
    if (saved) login();
  }
  $('addForm').onsubmit = e => {
    e.preventDefault();
    const api = $('aApi').value.trim();
    if (!/^https:\/\/script\.google\.com\/macros\/s\/.+\/exec$/.test(api)) { $('aMsg').textContent = 'Die Script-URL muss auf /exec enden.'; $('aMsg').className = 'msg err'; return; }
    const list = store();
    list.push({ id: 'x' + Date.now(), name: $('aName').value.trim(), apiUrl: api, siteUrl: $('aSite').value.trim(), eigen: true });
    localStorage.setItem(LS, JSON.stringify(list));
    $('addForm').reset(); $('addForm').classList.add('hidden'); renderList();
  };
  document.querySelectorAll('[data-go=home]').forEach(b => b.onclick = () => { stopCam(); pin = ''; biz = null; show('vHome'); renderList(); });

  // ---- Login ----
  async function login() {
    pin = $('pin').value.trim();
    if (!pin) return;
    $('loginMsg').textContent = 'Prüfe …'; $('loginMsg').className = 'msg';
    try {
      const r = await api({ action: 'ping' });
      if (!r.ok) { $('loginMsg').textContent = r.error || 'Fehler'; $('loginMsg').className = 'msg err'; try { localStorage.removeItem(PINK + biz.id); } catch (e) {} return; }
      total = r.total || 10; newV2 = (r.version || 1) >= 2;
      try { $('remember').checked ? localStorage.setItem(PINK + biz.id, pin) : localStorage.removeItem(PINK + biz.id); } catch (e) {}
      $('aTitle').textContent = biz.name; $('oldWarn').classList.toggle('hidden', newV2);
      ['removeBtn', 'undoBtn', 'clearBtn'].forEach(id => $(id).disabled = !newV2);
      $('cardPanel').classList.add('hidden'); $('newPanel').classList.add('hidden');
      show('vApp'); startCam();
    } catch (e) { $('loginMsg').textContent = 'Keine Verbindung.'; $('loginMsg').className = 'msg err'; }
  }
  $('loginBtn').onclick = login;
  $('pin').addEventListener('keydown', e => { if (e.key === 'Enter') login(); });

  // ---- Kamera ----
  let stream = null, raf = 0;
  async function startCam() {
    if (stream || typeof jsQR === 'undefined') return;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      const v = $('video'); v.srcObject = stream; await v.play(); scan();
    } catch (e) { $('video').classList.add('hidden'); }
  }
  function stopCam() { cancelAnimationFrame(raf); if (stream) stream.getTracks().forEach(t => t.stop()); stream = null; }
  function scan() {
    const v = $('video'), c = $('canvas');
    if (!currentId && v.readyState === v.HAVE_ENOUGH_DATA) {
      c.width = v.videoWidth; c.height = v.videoHeight;
      const x = c.getContext('2d'); x.drawImage(v, 0, 0);
      const img = x.getImageData(0, 0, c.width, c.height);
      const code = jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' });
      if (code) { const m = code.data.match(/[?&]id=([A-Za-z0-9]+)/); openCard((m ? m[1] : code.data).toUpperCase()); }
    }
    raf = requestAnimationFrame(scan);
  }
  $('useManual').onclick = () => { const v = $('manual').value.trim().toUpperCase(); if (v) openCard(v); };

  // ---- Karte ----
  async function openCard(id) {
    currentId = id; say('');
    try {
      const r = await api({ action: 'history', id });
      if (!r.ok) { say(r.error || 'Karte nicht gefunden'); currentId = null; return; }
      apply(r);
    } catch (e) {
      // altes Backend kennt "history" nicht → normaler Kartenabruf
      try {
        const r = await (await fetch(biz.apiUrl + '?action=card&id=' + encodeURIComponent(id))).json();
        if (!r.ok) { say(r.error || 'Karte nicht gefunden'); currentId = null; return; }
        apply(r);
      } catch (e2) { say('Keine Verbindung.'); currentId = null; }
    }
    $('cardPanel').classList.remove('hidden');
  }
  function apply(r) {
    stamps = r.stamps; total = r.total || total;
    $('cardInfo').textContent = 'Karte ' + currentId + ' · ' + stamps + ' von ' + total;
    const s = $('slots'); s.innerHTML = '';
    for (let i = 1; i <= total; i++) { const d = document.createElement('i'); if (i <= stamps) { d.className = 'on'; d.textContent = '✓'; } else d.textContent = i; s.appendChild(d); }
    const full = stamps >= total;
    $('redeemBtn').classList.toggle('hidden', !full);
    $('stampBtn').classList.toggle('hidden', full);
    cnt = Math.min(Math.max(1, cnt), Math.max(1, total - stamps)); $('cnt').textContent = cnt;
    $('stampBtn').textContent = cnt === 1 ? 'Stempel geben' : cnt + ' Stempel geben';
    $('removeBtn').textContent = cnt === 1 ? 'Stempel entfernen' : cnt + ' Stempel entfernen';
    if (r.history) lastHist = r.history;
    renderHist(lastHist);
  }
  const NAMES = { create: 'Karte angelegt', stamp: '+', remove: '−', clear: 'Karte geleert', redeem: 'Prämie eingelöst', undo: 'Rückgängig', restore: 'Stand wiederhergestellt' };
  function renderHist(h) {
    const ul = $('hist'); ul.innerHTML = '';
    if (!h.length) { ul.innerHTML = '<li class="muted">Noch nichts.</li>'; return; }
    h.forEach(e => {
      const li = document.createElement('li'); if (!e.undoable && e.aktion !== 'undo' && e.aktion !== 'create') li.className = 'gone';
      const d = new Date(e.zeit); const t = isNaN(d) ? '' : d.toLocaleString('de-DE', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
      const diff = e.nachher - e.vorher; const what = (e.aktion === 'stamp' || e.aktion === 'remove') ? NAMES[e.aktion] + Math.abs(diff) : NAMES[e.aktion] || e.aktion;
      const sp = document.createElement('span'); sp.textContent = t + ' · ' + what + ' (' + e.vorher + '→' + e.nachher + ')';
      li.appendChild(sp);
      if (e.nachher !== stamps) { const b = document.createElement('button'); b.textContent = 'Auf ' + e.nachher; b.title = 'Auf diesen Stand'; b.onclick = () => run({ action: 'restore', to: e.nachher }, 'Auf Stand ' + e.nachher + ' zurückgesetzt'); li.appendChild(b); }
      ul.appendChild(li);
    });
  }
  async function run(body, okText) {
    if (!currentId) return;
    say('…', true);
    try {
      const r = await api(Object.assign({ id: currentId }, body));
      if (r.stamps !== undefined) apply(r);
      say(r.ok ? okText : (r.error || 'Fehler'), r.ok);
      return r.ok;
    } catch (e) { say('Keine Verbindung – nichts wurde geändert.'); }
  }
  $('plus').onclick = () => { cnt = Math.min(cnt + 1, Math.max(1, total - stamps)); apply({ stamps, total }); };
  $('minus').onclick = () => { cnt = Math.max(1, cnt - 1); apply({ stamps, total }); };

  $('stampBtn').onclick = () => run(newV2 ? { action: 'stamp', count: cnt } : { action: 'stamp' }, cnt + ' Stempel gegeben ✓');
  $('removeBtn').onclick = () => ask('Wirklich ' + cnt + ' Stempel entfernen?', { action: 'remove', count: cnt }, cnt + ' Stempel entfernt');
  $('clearBtn').onclick = () => ask('Alle ' + stamps + ' Stempel von dieser Karte löschen? Über „Rückgängig“ holst du sie zurück.', { action: 'clear' }, 'Karte geleert – Rückgängig möglich');
  $('undoBtn').onclick = () => run({ action: 'undo' }, 'Letzte Änderung rückgängig gemacht');
  $('redeemBtn').onclick = () => run({ action: 'redeem' }, 'Prämie eingelöst – Karte ist wieder leer');
  $('nextBtn').onclick = () => { currentId = null; lastHist = []; $('cardPanel').classList.add('hidden'); $('manual').value = ''; say(''); };
  function ask(text, body, okText) { pending = [body, okText]; $('confirmText').textContent = text; $('confirm').classList.remove('hidden'); }
  $('confirmNo').onclick = () => { pending = null; $('confirm').classList.add('hidden'); };
  $('confirmYes').onclick = () => { const p = pending; pending = null; $('confirm').classList.add('hidden'); if (p) run(p[0], p[1]); };

  // ---- Neue Karte ----
  $('newBtn').onclick = async () => {
    try {
      const r = await api({ action: 'create' });
      if (!r.ok) { alert(r.error || 'Fehler'); return; }
      const base = biz.siteUrl || '';
      const link = base ? base + (base.includes('?') ? '&' : '?') + 'id=' + r.id : r.id;
      const qr = qrcode(0, 'M'); qr.addData(link); qr.make();
      $('newQr').innerHTML = qr.createImgTag(6);
      $('newLink').textContent = base ? link : 'Karten-ID: ' + r.id + ' (keine Kunden-Seite hinterlegt)';
      $('newPanel').classList.remove('hidden');
    } catch (e) { alert('Keine Verbindung.'); }
  };

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  renderList(); show('vHome');
})();
