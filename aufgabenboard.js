/* Todo Studio – Aufgaben als Kanban-Board: Offen · Heute · In Arbeit · Wartet · Erledigt (letzte 7 Tage, ältere einklappbar).
   Ruhige Karten (Umbau 12/2026): genau vier Angaben – Titel (höchstens 2 Zeilen), Fälligkeit, Bereich/Projekt (falls
   vorhanden), Dauer – und höchstens zwei Signale (Überfällig, P1), jeweils Symbol + Text. Keine Knöpfe auf der Karte:
   die ganze Karte ist ein Knopf und öffnet das Detail-Blatt mit allen Aktionen (Erledigt, Bearbeiten, Priorität,
   Notizen, Status/Verschieben, Löschen mit Rückfrage).
   Spalten je Breite: unter 600 px 1 (Reiter je Spalte mit Zähler), bis 1023 px 2, bis 1279 px 3, ab 1280 px 4 –
   die übrigen Spalten erreicht man über die Reiter; die Seite scrollt nie waagerecht.
   Verschieben: Status-Auswahl im Blatt (überall), Ziehen mit der Maus, Langdruck auf Touch ab 600 px, Alt + ← / →
   (gemeinsamer Baustein web/brettziehen.js). Die Aufgaben bleiben in Google Tasks; den Spalten-Status merkt sich die
   Zentrale (/api/aufgaben/status), ohne Zentrale dieses Gerät. Umschalter Board ↔ Liste bleibt. */
'use strict';

const Aufgabenboard = (() => {
  const L = window.AufgabenLogik;
  const { esc, toast } = Studio;
  const $ = (s) => document.querySelector(s);
  const inhalt = $('#inhalt');
  const SPEICHER_STATUS = 'studio.aufgabenStatus';       // letzter bekannter Stand (auch offline sichtbar)
  const SPEICHER_OFFEN = 'studio.aufgabenStatusOffen';   // noch nicht an die Zentrale übergebene Änderungen
  const SPALTE = Object.fromEntries(L.SPALTEN.map((s) => [s.id, s]));
  const DAUERN = [5, 10, 15, 20, 30, 45, 60, 90, 120, 180, 240];
  const z = { ansicht: 'board', status: {}, laedt: false, geladen: false, ansage: '', ohneZentrale: false, start: 0, anzahl: 0 };
  try { z.ansicht = localStorage.getItem('studio.aufgabenAnsicht') === 'liste' ? 'liste' : 'board'; } catch (e) { /* egal */ }
  try { z.status = JSON.parse(localStorage.getItem(SPEICHER_STATUS) || '{}') || {}; } catch (e) { z.status = {}; }
  try { z.start = Math.max(0, Math.min(4, Number(localStorage.getItem('studio.aufgabenStart')) || 0)); } catch (e) { /* egal */ }

  // ---------- Zentrale ----------
  function zentraleBereit() { const c = Studio.cfg; return !!(c.zentrale && (c.zentrale === 'demo' || c.zentraleSchluessel)); }
  async function zentrale(methode, pfad, body) {
    const c = Studio.cfg;
    if (c.zentrale === 'demo') return DemoZentrale.aufruf(methode, pfad, body);
    const res = await fetch(c.zentrale + pfad, {
      method: methode, headers: { Authorization: 'Bearer ' + c.zentraleSchluessel, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(15000)
    });
    let r;
    try { r = await res.json(); } catch (e) { throw new Error('Zentrale antwortet unerwartet (HTTP ' + res.status + ').'); }
    if (!r.ok) throw new Error(r.fehler || 'Fehler der Zentrale');
    return r.daten;
  }
  function offeneAenderungen() { try { return JSON.parse(localStorage.getItem(SPEICHER_OFFEN) || '[]') || []; } catch (e) { return []; } }
  function statusMerken() {
    try { localStorage.setItem(SPEICHER_STATUS, JSON.stringify(z.status)); } catch (e) { /* privater Modus */ }
  }

  /** Status von der Zentrale holen; vorher noch nicht übergebene Änderungen nachreichen. */
  async function laden() {
    if (z.laedt) return;
    if (!zentraleBereit()) { z.ohneZentrale = true; z.geladen = true; return; }
    z.laedt = true;
    try {
      const offen = offeneAenderungen();
      for (const a of offen) await zentrale('POST', '/api/aufgaben/status', a);
      if (offen.length) { try { localStorage.removeItem(SPEICHER_OFFEN); } catch (e) { /* egal */ } }
      z.status = await zentrale('GET', '/api/aufgaben/status') || {};
      z.ohneZentrale = false;
      statusMerken();
    } catch (err) { z.ohneZentrale = true; }
    finally { z.laedt = false; z.geladen = true; if (sichtbar()) neuZeichnen(); }
  }

  async function statusSenden(id, eintrag) {
    z.status[id] = Object.assign({}, z.status[id], eintrag);
    statusMerken();
    const koerper = Object.assign({ id }, eintrag);
    if (!zentraleBereit()) { z.ohneZentrale = true; return; }
    try { const r = await zentrale('POST', '/api/aufgaben/status', koerper); if (r && r.status) { z.status = r.status; statusMerken(); } z.ohneZentrale = false; }
    catch (err) {
      z.ohneZentrale = true;
      const liste = offeneAenderungen().filter((a) => a.id !== id).concat([koerper]);
      try { localStorage.setItem(SPEICHER_OFFEN, JSON.stringify(liste.slice(-200))); } catch (e) { /* egal */ }
    }
  }

  // ---------- Daten ----------
  function sichtbar() { return Studio.z.ansicht === 'aufgaben'; }
  function daten() { return (Studio.z.heute && Studio.z.heute.aufgaben) || null; }
  function brettDaten() {
    const d = daten();
    if (!d) return null;
    const erledigt = Array.isArray(d.erledigtZuletzt) ? d.erledigtZuletzt : (d.erledigtHeute || []);
    return L.board({ offen: d.offen || [], erledigt, status: z.status, heute: Studio.heuteIso() });
  }
  function finde(id) {
    const b = brettDaten();
    if (!b) return null;
    for (const sid of L.SPALTEN_IDS) { const a = b.spalten[sid].find((x) => x.id === id); if (a) return { a, spalte: sid }; }
    const a = b.aelter.find((x) => x.id === id);
    return a ? { a, spalte: 'erledigt' } : null;
  }

  // ---------- Spalten je Breite ----------
  /** Wie viele Spalten nebeneinander passen: Umbruchpunkte 600/1024/1280, ab 1280 jede Spalte mindestens 280 px. */
  function spaltenAnzahl() {
    const w = innerWidth;
    const basis = w < 600 ? 1 : w < 1024 ? 2 : w < 1280 ? 3 : 4;
    const min = basis === 4 ? 280 : 220;
    const platz = Math.max(0, (inhalt.clientWidth || w) - 32);
    let k = basis;
    while (k > 1 && k * min + (k - 1) * 8 > platz) k--;
    return k;
  }
  function fenster() {
    const k = z.anzahl || spaltenAnzahl();
    const start = Math.max(0, Math.min(L.SPALTEN_IDS.length - k, z.start));
    return { k, start, ids: L.SPALTEN_IDS.slice(start, start + k) };
  }
  /** Spalte sichtbar machen (Fenster minimal verschieben bzw. am Handy: genau diese Spalte). */
  function spalteZeigen(sid) {
    const i = L.SPALTEN_IDS.indexOf(sid);
    if (i < 0) return;
    const f = fenster();
    if (f.k === 1) z.start = i;
    else if (i < f.start) z.start = i;
    else if (i >= f.start + f.k) z.start = i - f.k + 1;
    try { localStorage.setItem('studio.aufgabenStart', String(z.start)); } catch (e) { /* egal */ }
  }

  // ---------- Darstellung ----------
  function datumText(iso) { return iso ? Studio.datumKurz(iso) : ''; }
  function ueberfaelligText(a) {
    const tage = L.tageZwischen(a.faellig, Studio.heuteIso());
    return tage === 1 ? 'Überfällig seit gestern' : `Überfällig seit ${tage} Tagen`;
  }
  function erledigtText(a) {
    const t = datumText(a.erledigtAm);
    return /^(heute|gestern)$/.test(t) ? `${t} erledigt` : `erledigt ${t}`;
  }

  /** Die vier Angaben + Signale einer Karte (auch fürs Detail-Blatt und die Tests). */
  function karteDaten(a) {
    const heute = Studio.heuteIso();
    const signale = L.signale(a, heute);
    let faellig = null;
    if (a.erledigt) faellig = { symbol: '✓', text: erledigtText(a), art: 'erledigt' };
    else if (signale.includes('ueberfaellig')) faellig = { symbol: '⚠', text: ueberfaelligText(a), art: 'ueberfaellig' };
    else if (a.faellig) faellig = { symbol: '◷', text: 'fällig ' + datumText(a.faellig), art: a.faellig === heute ? 'heute' : 'normal' };
    return { titel: a.titel, faellig, projekt: L.projekt(a), dauer: a.dauer ? dauerText_(a.dauer) : '', signale };
  }

  function karteHtml(a, spalte) {
    const k = karteDaten(a);
    const p1 = k.signale.includes('p1');
    const ueber = k.signale.includes('ueberfaellig');
    const meta = [
      k.faellig ? `<span class="ab-angabe ab-faellig ab-${k.faellig.art}"><span class="ab-sym" aria-hidden="true">${k.faellig.symbol}</span>${esc(k.faellig.text)}</span>` : '',
      k.projekt ? `<span class="ab-angabe ab-projekt"><span class="ab-sym" aria-hidden="true">#</span><span class="unsichtbar">Bereich </span>${esc(k.projekt)}</span>` : '',
      k.dauer ? `<span class="ab-angabe ab-dauer"><span class="ab-sym" aria-hidden="true">⧗</span><span class="unsichtbar">Dauer </span>${esc(k.dauer)}</span>` : ''
    ].join('');
    return `<li class="ab-karte${ueber ? ' ab-ueber' : ''}${a.erledigt ? ' ab-fertig' : ''}" data-id="${esc(a.id)}" data-spalte="${spalte}">
      <button type="button" class="ab-karte-knopf" data-aktion="ab-oeffnen" data-id="${esc(a.id)}" aria-haspopup="dialog">
        <span class="ab-kopf"><span class="ab-titel">${esc(a.titel)}</span>${p1 ? '<span class="ab-p1" title="Priorität 1"><span class="ab-sym" aria-hidden="true">⚑</span>P1<span class="unsichtbar"> – Priorität 1.</span></span>' : ''}</span>
        ${meta ? `<span class="ab-meta">${meta}</span>` : ''}
      </button>
    </li>`;
  }

  function brettHtml(b) {
    const f = fenster();
    const reiter = L.SPALTEN.map((s) => {
      const drin = f.ids.includes(s.id);
      return `<button type="button" class="iw-reiter ab-reiter${drin ? ' aktiv' : ''}" data-aktion="ab-zu-spalte" data-spalte="${s.id}" aria-pressed="${drin}">${esc(s.name)} <span class="ab-reiter-zahl">${b.spalten[s.id].length}</span></button>`;
    }).join('');
    const spalten = f.ids.map((sid) => {
      const s = SPALTE[sid];
      const kk = b.spalten[sid];
      const ueber = sid !== 'erledigt' ? kk.filter((a) => a.ueberfaellig).length : 0;
      const aelter = sid === 'erledigt' && b.aelter.length
        ? `<details class="ab-aelter"><summary>Älter als ${L.ERLEDIGT_TAGE} Tage (${b.aelter.length})</summary><ul class="ab-karten ab-aelter-liste" role="list">${b.aelter.map((a) => karteHtml(a, 'erledigt')).join('')}</ul></details>` : '';
      return `<section class="iw-spalte ab-spalte s-${sid}" data-spalte="${sid}" aria-labelledby="abk-${sid}">
        <header class="ab-spalte-kopf"><h3 id="abk-${sid}">${esc(s.name)} <span class="ab-zahl" aria-label="${kk.length} Aufgaben">${kk.length}</span></h3>
          ${ueber ? `<span class="ab-ueber-zahl"><span class="ab-sym" aria-hidden="true">⚠</span>${ueber} überfällig</span>` : ''}</header>
        <ul class="ab-karten iw-karten" role="list" data-spalte="${sid}">${kk.map((a) => karteHtml(a, sid)).join('') || '<li class="iw-leer">Keine Aufgaben</li>'}</ul>
        ${aelter}
      </section>`;
    }).join('');
    return `<nav class="ab-reiterleiste" aria-label="Spalten – ${f.k === 1 ? 'eine' : f.k} zur Zeit sichtbar">${reiter}</nav>
      <div class="ab-brett" id="abBrettScroll" style="--ab-spalten:${f.k}">${spalten}</div>
      <p class="iw-tipp ab-tipp">Karte antippen oder Enter: Details und alle Aktionen. Verschieben im Blatt über „Status“, mit der Maus per Ziehen oder auf einer Karte mit Alt + ← / →.</p>`;
  }

  function hinweise(d) {
    const h = [];
    if (z.ohneZentrale && zentraleBereit()) h.push('Die Zentrale ist gerade nicht erreichbar – „In Arbeit“ und „Wartet“ merkt sich dieses Gerät und reicht sie nach.');
    else if (!zentraleBereit()) h.push('Ohne Zentrale merkt sich nur dieses Gerät, was „In Arbeit“ ist oder „Wartet“.');
    if (d && !Array.isArray(d.erledigtZuletzt)) h.push('„Erledigt“ zeigt die letzten 7 Tage, sobald das Google-Skript aktualisiert ist (siehe Anleitung) – bis dahin, was heute oder hier erledigt wurde.');
    return h.map((t) => `<p class="hinweis-zeile ab-hinweis">${esc(t)}</p>`).join('');
  }

  function zeichnen() {
    document.body.dataset.abAnsicht = z.ansicht;
    if (!z.geladen && !z.laedt) laden();
    z.anzahl = spaltenAnzahl();
    const d = daten();
    const b = brettDaten();
    const offen = d ? (d.offen || []).length : 0;
    const ueber = d ? (d.offen || []).filter((a) => L.ueberfaellig(a, Studio.heuteIso())).length : 0;
    const leiste = `<div class="iw-leiste" role="toolbar" aria-label="Aufgaben">
        <div class="iw-umschalter" role="group" aria-label="Ansicht">
          <button type="button" class="iw-seg ${z.ansicht === 'board' ? 'aktiv' : ''}" data-aktion="ab-ansicht" data-wert="board" aria-pressed="${z.ansicht === 'board'}">Board</button>
          <button type="button" class="iw-seg ${z.ansicht === 'liste' ? 'aktiv' : ''}" data-aktion="ab-ansicht" data-wert="liste" aria-pressed="${z.ansicht === 'liste'}">Liste</button>
        </div>
        ${d ? `<span class="ab-zahlen">${offen} offen${ueber ? ` · <b class="ab-rot"><span class="ab-sym" aria-hidden="true">⚠</span>${ueber} überfällig</b>` : ''}</span>` : ''}
        <span class="iw-leiste-rechts">
          <button type="button" class="knopf klein haupt-knopf" data-aktion="aufgabe-neu">＋ Aufgabe</button>
        </span>
      </div>`;
    if (!d) return `<div class="iw ab" data-ansicht="${z.ansicht}">${leiste}${Studio.aufgabenListeHtml()}</div>`;
    const koerper = z.ansicht === 'liste'
      ? `<div class="ab-liste">${Studio.aufgabenListeHtml()}</div>`
      : `${hinweise(d)}<div id="abBrett">${brettHtml(b)}</div>`;
    return `<div class="iw ab" data-ansicht="${z.ansicht}">${leiste}${koerper}<p class="unsichtbar" id="abAnsage" aria-live="assertive">${esc(z.ansage)}</p></div>`;
  }

  // Scroll-Stand je Spalte und „Älter“ aufgeklappt bleiben beim Neuzeichnen erhalten – auch wenn das Studio nach neuen
  // Google-Daten neu zeichnet (Studio.zeichnen ruft merken/wiederherstellen auf); ebenso der Fokus auf einer Karte
  function merken() {
    const oben = {};
    document.querySelectorAll('.ab-brett > .iw-spalte > .ab-karten').forEach((u) => { oben[u.dataset.spalte] = u.scrollTop; });
    const fokus = document.activeElement && document.activeElement.closest && document.activeElement.closest('.ab-karte');
    return { oben, aelterOffen: !!document.querySelector('.ab-aelter[open]'), erledigtOben: (document.querySelector('.ab-spalte.s-erledigt') || {}).scrollTop || 0, fokus: fokus ? fokus.dataset.id : '' };
  }
  function wiederherstellen(m) {
    document.querySelectorAll('.ab-brett > .iw-spalte > .ab-karten').forEach((u) => { if (m.oben[u.dataset.spalte]) u.scrollTop = m.oben[u.dataset.spalte]; });
    if (m.aelterOffen) { const d = document.querySelector('.ab-aelter'); if (d) d.open = true; }
    const e = document.querySelector('.ab-spalte.s-erledigt'); if (e && m.erledigtOben) e.scrollTop = m.erledigtOben;
    if (m.fokus) { const k = kartenKnopf(m.fokus); if (k) k.focus({ preventScroll: true }); }
  }
  function neuZeichnen() { if (sichtbar()) Studio.zeichnen(); }
  function ansagen(text) { z.ansage = text; const a = $('#abAnsage'); if (a) { a.textContent = ''; setTimeout(() => { a.textContent = text; }, 30); } }
  function kartenKnopf(id) { return document.querySelector(`.ab-karte[data-id="${CSS.escape(id)}"] .ab-karte-knopf`); }

  // ---------- Verschieben ----------
  async function verschieben(id, nach, { fokus = false } = {}) {
    const f = finde(id);
    if (!f || !SPALTE[nach] || f.spalte === nach) return;
    const { a } = f;
    const heute = Studio.heuteIso();
    const plan = L.verschieben(a, nach, heute);
    // Sofort zeigen; Google und die Zentrale bestätigen im Hintergrund
    const d = daten();
    if (nach === 'erledigt' && !a.erledigt) {
      const i = d.offen.findIndex((x) => x.id === id);
      if (i >= 0) { const [x] = d.offen.splice(i, 1); (d.erledigtZuletzt || (d.erledigtZuletzt = (d.erledigtHeute || []).slice())).unshift(Object.assign({}, x, { erledigt: true, erledigtAm: heute })); }
    } else if (a.erledigt && nach !== 'erledigt') {
      for (const liste of [d.erledigtZuletzt, d.erledigtHeute]) { if (!liste) continue; const i = liste.findIndex((x) => x.id === id); if (i >= 0) liste.splice(i, 1); }
      d.offen.push(Object.assign({}, a, { erledigt: false, erledigtAm: null, faellig: nach === 'heute' ? heute : a.faellig }));
    } else if (nach === 'heute') {
      const x = d.offen.find((y) => y.id === id); if (x) x.faellig = heute;
    }
    z.status[id] = plan.status;
    if (fokus) spalteZeigen(nach);
    neuZeichnen();
    blattAuffrischen();
    ansagen(`„${a.titel}“ nach ${SPALTE[nach].name} verschoben.`);
    if (fokus) { const b = kartenKnopf(id); if (b) b.focus(); }
    try {
      for (const [aktion, daten] of plan.api) await Studio.api(aktion, daten);
      await statusSenden(id, plan.status);
      if (nach === 'erledigt') toast('✓ ' + a.titel + ' – erledigt.');
    } catch (err) {
      toast('Hat nicht geklappt: ' + err.message, 6000);
    }
    await Studio.heuteLaden(true);
    blattAuffrischen();
    if (fokus && !blatt.open) { const b = kartenKnopf(id); if (b) b.focus(); }
  }

  // ---------- Detail-Blatt (Handy: von unten, 90 % Höhe · 600–1279 px: Seitenblatt · ab 1280 px: Panel neben dem Board) ----------
  const blatt = document.createElement('dialog');
  blatt.id = 'abBlatt';
  blatt.className = 'ab-blatt';
  blatt.setAttribute('aria-labelledby', 'abBlattTitel');
  document.body.appendChild(blatt);
  const bz = { id: '', bearbeiten: false, fokusNach: '' };

  function blattHtml(a, spalte) {
    const k = karteDaten(a);
    const prio = a.prio || 2;
    const projektAusNotizen = !(a.projekt || a.bereich) && !!k.projekt;
    const notizen = projektAusNotizen ? L.projektSetzen(a.notizen, '') : String(a.notizen || '');
    const signale = [
      k.signale.includes('ueberfaellig') ? `<span class="ab-signal ab-ueberfaellig"><span class="ab-sym" aria-hidden="true">⚠</span>${esc(ueberfaelligText(a))}</span>` : '',
      k.signale.includes('p1') ? '<span class="ab-signal ab-p1"><span class="ab-sym" aria-hidden="true">⚑</span>P1 · Wichtig</span>' : ''
    ].join('');
    const relativ = (iso) => { const t = datumText(iso); return /^(heute|morgen|übermorgen|gestern)$/.test(t) ? `${t} (${new Date(iso + 'T12:00').toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'numeric' })})` : t; };
    const info = [
      ['Fällig', a.faellig ? relativ(a.faellig) : 'kein Datum'],
      ['Dauer', a.dauer ? dauerText_(a.dauer) : '–'],
      ['Bereich', k.projekt || '–']
    ].concat(a.erledigt ? [['Erledigt', datumText(a.erledigtAm)]] : []);
    const bearbeiten = bz.bearbeiten ? `<section class="ab-b-abschnitt ab-b-form" aria-labelledby="abBlattForm">
        <h3 id="abBlattForm">Bearbeiten</h3>
        <label class="feld"><span>Was ist zu tun?</span><input name="titel" required maxlength="300" value="${esc(a.titel)}"></label>
        <div class="feld-reihe">
          <label class="feld"><span>Fällig am</span><input type="date" name="faellig" value="${esc(a.faellig || '')}"></label>
          <label class="feld"><span>Geschätzte Dauer</span><select name="dauer">${DAUERN.concat(DAUERN.includes(a.dauer) || !a.dauer ? [] : [a.dauer]).map((d) => `<option value="${d}" ${a.dauer === d ? 'selected' : ''}>${dauerText_(d)}</option>`).join('')}</select></label>
        </div>
        <label class="feld"><span>Bereich / Projekt (optional)</span><input name="projekt" maxlength="60" value="${esc(k.projekt)}" ${a.projekt || a.bereich ? 'readonly' : ''}></label>
        <label class="feld"><span>Notizen</span><textarea name="notizen">${esc(notizen)}</textarea></label>
        <div class="ab-b-reihe"><button type="button" class="knopf" data-blatt="bearbeiten-ende">Abbrechen</button><button type="button" class="knopf haupt-knopf" data-blatt="speichern">Speichern</button></div>
      </section>` : '';
    return `<div class="ab-b-griff" aria-hidden="true"></div>
      <header class="ab-b-kopf">
        <p class="ab-b-ober">${esc(SPALTE[spalte].name)}${a.vermerkt ? ' · nur in der Zentrale vermerkt' : ''}</p>
        <h2 id="abBlattTitel" tabindex="-1">${esc(a.titel)}</h2>
        ${signale ? `<p class="ab-b-signale">${signale}</p>` : ''}
        <button type="button" class="icon-knopf ab-b-zu" data-blatt="zu" aria-label="Schließen">✕</button>
      </header>
      <div class="ab-b-rumpf">
        <div class="ab-b-aktionen">
          ${a.erledigt
            ? '<button type="button" class="knopf haupt-knopf" data-blatt="wieder-offen"><span aria-hidden="true">↺</span> Wieder öffnen</button>'
            : '<button type="button" class="knopf haupt-knopf" data-blatt="erledigt"><span aria-hidden="true">✓</span> Erledigt</button>'}
          <button type="button" class="knopf" data-blatt="bearbeiten" aria-expanded="${bz.bearbeiten}"><span aria-hidden="true">✎</span> Bearbeiten</button>
        </div>
        <label class="feld ab-b-status"><span>Status (Spalte) – verschiebt sofort</span><select name="spalte" data-blatt="status">${L.SPALTEN.map((s) => `<option value="${s.id}" ${s.id === spalte ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label>
        <fieldset class="ab-b-prio"><legend>Priorität</legend>
          ${[1, 2, 3].map((p) => `<label class="ab-b-prio-wahl"><input type="radio" name="prio" value="${p}" data-blatt="prio" ${prio === p ? 'checked' : ''}><span>P${p} · ${esc(L.PRIO[p].name)}</span></label>`).join('')}
        </fieldset>
        <dl class="ab-b-info">${info.map(([t, w]) => `<dt>${t}</dt><dd>${esc(String(w))}</dd>`).join('')}</dl>
        ${bearbeiten}
        <section class="ab-b-abschnitt" aria-labelledby="abBlattNotiz">
          <h3 id="abBlattNotiz">Notizen</h3>
          ${notizen.trim() ? `<p class="ab-b-notiz">${esc(notizen)}</p>` : '<p class="ab-b-leer">Keine Notizen.</p>'}
          ${bz.bearbeiten ? '' : '<button type="button" class="knopf klein" data-blatt="notiz">Notiz bearbeiten</button>'}
        </section>
        ${a.link ? `<p class="ab-b-link"><a href="${esc(a.link)}" target="_blank" rel="noopener">In Google Tasks öffnen</a></p>` : ''}
      </div>
      <footer class="ab-b-fuss">
        <button type="button" class="knopf gefahr" data-blatt="loeschen"><span aria-hidden="true">🗑</span> Löschen …</button>
        <button type="button" class="knopf" data-blatt="zu">Schließen</button>
      </footer>`;
  }

  function panelModus() { return innerWidth >= 1280; }

  function detail(id) {
    const f = finde(id);
    if (!f) return;
    if (bz.id !== id) bz.bearbeiten = false;
    bz.id = id;
    blatt.innerHTML = blattHtml(f.a, f.spalte);
    if (!blatt.open) {
      if (panelModus()) { blatt.classList.add('ab-panel'); blatt.show(); document.body.classList.add('ab-panel-offen'); neuZeichnen(); }
      else { blatt.classList.remove('ab-panel'); blatt.showModal(); }
    }
    document.querySelectorAll('.ab-karte.ab-gewaehlt').forEach((k) => k.classList.remove('ab-gewaehlt'));
    const k = kartenKnopf(id); if (k) k.closest('.ab-karte').classList.add('ab-gewaehlt');
    const t = blatt.querySelector('#abBlattTitel'); if (t) t.focus({ preventScroll: true });
  }

  function blattAuffrischen() {
    if (!blatt.open || !bz.id) return;
    const f = finde(bz.id);
    if (!f) { blatt.close(); return; }
    const drin = document.activeElement && blatt.contains(document.activeElement);
    const fokus = drin ? (document.activeElement.dataset.blatt || document.activeElement.name || '') : '';
    const rumpf = blatt.querySelector('.ab-b-rumpf');
    const oben = rumpf ? rumpf.scrollTop : 0;
    blatt.innerHTML = blattHtml(f.a, f.spalte);
    const r2 = blatt.querySelector('.ab-b-rumpf'); if (r2) r2.scrollTop = oben;
    const ziel = bz.fokusNach || fokus;
    bz.fokusNach = '';
    const el = ziel && (blatt.querySelector(`[data-blatt="${ziel}"]:not([type="radio"])`) || blatt.querySelector(`[name="${ziel}"]:checked`) || blatt.querySelector(`[name="${ziel}"]`));
    if (el) el.focus({ preventScroll: true });
    else if (drin || ziel) blatt.querySelector('#abBlattTitel').focus({ preventScroll: true });
  }

  blatt.addEventListener('close', () => {
    const id = bz.id;
    bz.id = ''; bz.bearbeiten = false;
    const warPanel = document.body.classList.contains('ab-panel-offen');
    document.body.classList.remove('ab-panel-offen');
    document.querySelectorAll('.ab-karte.ab-gewaehlt').forEach((k) => k.classList.remove('ab-gewaehlt'));
    if (warPanel) neuZeichnen();
    // Fokus kehrt zur Karte zurück (auch nach dem Neuzeichnen)
    const k = id && kartenKnopf(id);
    if (k) k.focus();
  });
  // Esc schließt auch das Panel (nicht-modal) – und überall, solange der Fokus im Board steht
  document.addEventListener('keydown', (ev) => {
    if (ev.key !== 'Escape' || !blatt.open || !blatt.classList.contains('ab-panel')) return;
    if ($('#dialog').open) return; // Rückfrage offen: die schließt zuerst
    ev.preventDefault();
    blatt.close();
  });
  // Wechsel der Breite (z. B. Drehen): Panel ↔ modales Blatt
  let breiteVorher = innerWidth;
  // Chat auf-/zugeklappt ändert die Breite der Schublade (jarvis.js meldet „studio-layout“)
  window.addEventListener('studio-layout', () => { if (sichtbar() && z.ansicht === 'board' && spaltenAnzahl() !== z.anzahl) neuZeichnen(); });
  window.addEventListener('resize', () => {
    const panelVorher = breiteVorher >= 1280;
    breiteVorher = innerWidth;
    if (sichtbar() && z.ansicht === 'board' && spaltenAnzahl() !== z.anzahl) neuZeichnen();
    if (blatt.open && panelVorher !== panelModus()) { const id = bz.id; blatt.close(); if (id) detail(id); }
  });

  async function aendern(daten, erfolg) {
    const r = await Studio.ausfuehren('aufgabe.aendern', Object.assign({ id: bz.id }, daten), erfolg);
    blattAuffrischen();
    return r;
  }

  blatt.addEventListener('click', async (ev) => {
    if (ev.target === blatt && !blatt.classList.contains('ab-panel')) { blatt.close(); return; } // Tipp auf den Hintergrund
    const el = ev.target.closest('[data-blatt]');
    if (!el || el.matches('select, input')) return;
    const id = bz.id;
    const f = finde(id);
    if (!f) return;
    switch (el.dataset.blatt) {
      case 'zu': blatt.close(); break;
      case 'erledigt': bz.fokusNach = 'wieder-offen'; await verschieben(id, 'erledigt'); break;
      case 'wieder-offen': bz.fokusNach = 'erledigt'; await verschieben(id, 'offen'); break;
      case 'bearbeiten': case 'notiz': {
        bz.bearbeiten = el.dataset.blatt === 'notiz' ? true : !bz.bearbeiten;
        bz.fokusNach = bz.bearbeiten ? (el.dataset.blatt === 'notiz' ? 'notizen' : 'titel') : 'bearbeiten';
        blattAuffrischen();
        break;
      }
      case 'bearbeiten-ende': bz.bearbeiten = false; bz.fokusNach = 'bearbeiten'; blattAuffrischen(); break;
      case 'speichern': {
        const feld = (n) => blatt.querySelector(`[name="${n}"]`);
        const titel = feld('titel').value.trim();
        if (!titel) { feld('titel').focus(); toast('Bitte einen Titel eingeben.'); return; }
        const notizen = f.a.projekt || f.a.bereich ? feld('notizen').value : L.projektSetzen(feld('notizen').value, feld('projekt').value);
        bz.bearbeiten = false; bz.fokusNach = 'bearbeiten';
        await aendern({ titel, faellig: feld('faellig').value || '', dauer: Number(feld('dauer').value), notizen, prio: f.a.prio || 2 }, 'Aufgabe aktualisiert.');
        break;
      }
      case 'loeschen': {
        if (await Studio.bestaetigen('Aufgabe löschen?', `„${esc(f.a.titel)}“ wird aus Google Tasks entfernt.`, 'Löschen', true)) {
          blatt.close();
          await Studio.ausfuehren('aufgabe.loeschen', { id }, 'Aufgabe gelöscht.');
        } else { const l = blatt.querySelector('[data-blatt="loeschen"]'); if (l) l.focus(); }
        break;
      }
      default: break;
    }
  });
  blatt.addEventListener('change', async (ev) => {
    const el = ev.target;
    const f = finde(bz.id);
    if (!f) return;
    if (el.dataset.blatt === 'status' && el.value !== f.spalte) { bz.fokusNach = 'spalte'; await verschieben(bz.id, el.value); }
    if (el.dataset.blatt === 'prio' && Number(el.value) !== (f.a.prio || 2)) { bz.fokusNach = 'prio'; await aendern({ prio: Number(el.value) }, 'Priorität: ' + L.PRIO[el.value].name + '.'); }
  });

  // ---------- Klicks ----------
  function klick(el, ev) {
    if (brett.gesperrt()) { ev.preventDefault(); return; }
    const id = el.dataset.id;
    switch (el.dataset.aktion) {
      case 'ab-ansicht': z.ansicht = el.dataset.wert === 'liste' ? 'liste' : 'board'; try { localStorage.setItem('studio.aufgabenAnsicht', z.ansicht); } catch (e) { /* egal */ } neuZeichnen(); break;
      case 'ab-oeffnen': detail(id); break;
      case 'ab-zu-spalte': {
        spalteZeigen(el.dataset.spalte);
        neuZeichnen();
        const r = document.querySelector(`.ab-reiter[data-spalte="${el.dataset.spalte}"]`);
        if (r) r.focus({ preventScroll: true });
        const leiste = r && r.parentElement;
        if (leiste && leiste.scrollWidth > leiste.clientWidth) leiste.scrollTo({ left: Math.max(0, r.offsetLeft - (leiste.clientWidth - r.offsetWidth) / 2) });
        break;
      }
      default: break;
    }
  }

  const brett = BrettZiehen.einrichten({
    wurzel: inhalt,
    an: () => sichtbar() && z.ansicht === 'board',
    karte: '.ab-karte',
    titel: '.ab-karte-knopf',
    scroller: () => $('#abBrettScroll'),
    spalten: () => L.SPALTEN_IDS,
    // Touch: Langdruck ab 600 px; am Handy verschiebt man über die Status-Auswahl im Blatt (Wischen scrollt nur)
    get langdruck() { return innerWidth >= 600 ? 450 : 0; },
    verschieben: (id, ziel, { fokus }) => verschieben(id, ziel, { fokus })
  });

  // Auffrischen: neue Google-Daten zeichnet Studio selbst; Board-Änderungen der Zentrale (anderes Gerät, MO) holen
  window.addEventListener('mo:aufgaben', () => { if (!brett.zieht && !$('#dialog').open) { z.geladen = false; if (sichtbar()) laden(); } });
  document.addEventListener('studio:ansicht', (ev) => { if (ev.detail !== 'aufgaben') { delete document.body.dataset.abAnsicht; if (blatt.open) blatt.close(); } });
  // Nach neuen Google-Daten (Studio zeichnet) auch das offene Blatt auffrischen
  document.addEventListener('studio:daten', () => { if (blatt.open && !bz.bearbeiten) setTimeout(blattAuffrischen, 0); });

  Studio.ansichtRegistrieren('aufgaben', {
    zeichnen,
    klick,
    merken,
    wiederherstellen,
    geoeffnet() { z.geladen = false; laden(); }
  });

  return { get zustand() { return z; }, verschieben, laden, brettDaten, detail, karteDaten, get blatt() { return blatt; } };
})();
window.Aufgabenboard = Aufgabenboard;
