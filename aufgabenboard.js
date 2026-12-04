/* Todo Studio – Aufgaben als Kanban-Board: Offen · Heute · In Arbeit · Wartet · Erledigt (letzte 7 Tage, ältere einklappbar).
   Karten in der Sprache der Ideen-Wand (Griff ⠿, Titel, Chips, Menü ⋮); Verschieben per Ziehen (Maus, Touch am Griff),
   per Menü und per Tastatur (Alt + ← / →) über den gemeinsamen Baustein web/brettziehen.js.
   Die Aufgaben bleiben in Google Tasks: Erledigt → aufgabe.erledigt, Heute → Fälligkeit heute (aufgabe.aendern).
   Den Spalten-Status (In Arbeit, Wartet …) merkt sich die Zentrale (/api/aufgaben/status); ohne Zentrale bleibt er
   auf diesem Gerät gespeichert und wird nachgereicht. Umschalter Board ↔ Liste (die bisherige Liste bleibt erhalten). */
'use strict';

const Aufgabenboard = (() => {
  const L = window.AufgabenLogik;
  const { esc, toast } = Studio;
  const $ = (s) => document.querySelector(s);
  const inhalt = $('#inhalt');
  const SPEICHER_STATUS = 'studio.aufgabenStatus';       // letzter bekannter Stand (auch offline sichtbar)
  const SPEICHER_OFFEN = 'studio.aufgabenStatusOffen';   // noch nicht an die Zentrale übergebene Änderungen
  const SPALTE = Object.fromEntries(L.SPALTEN.map((s) => [s.id, s]));
  const z = { ansicht: 'board', status: {}, laedt: false, geladen: false, ansage: '', ohneZentrale: false };
  try { z.ansicht = localStorage.getItem('studio.aufgabenAnsicht') === 'liste' ? 'liste' : 'board'; } catch (e) { /* egal */ }
  try { z.status = JSON.parse(localStorage.getItem(SPEICHER_STATUS) || '{}') || {}; } catch (e) { z.status = {}; }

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
  function merken() {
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
      merken();
    } catch (err) { z.ohneZentrale = true; }
    finally { z.laedt = false; z.geladen = true; if (sichtbar()) neuZeichnen(); }
  }

  async function statusSenden(id, eintrag) {
    z.status[id] = Object.assign({}, z.status[id], eintrag);
    merken();
    const koerper = Object.assign({ id }, eintrag);
    if (!zentraleBereit()) { z.ohneZentrale = true; return; }
    try { const r = await zentrale('POST', '/api/aufgaben/status', koerper); if (r && r.status) { z.status = r.status; merken(); } z.ohneZentrale = false; }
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

  // ---------- Darstellung ----------
  function datumText(iso) { return iso ? Studio.datumKurz(iso) : ''; }
  function dauerText(min) { return min ? dauerText_(min) : ''; }
  function ueberfaelligText(a) {
    const tage = L.tageZwischen(a.faellig, Studio.heuteIso());
    return tage === 1 ? 'Überfällig seit gestern' : `Überfällig seit ${tage} Tagen`;
  }

  function karteHtml(a, spalte) {
    const prio = L.PRIO[a.prio] || L.PRIO[2];
    const mid = 'abm-' + a.id;
    const meta = [
      `<span class="ab-prio p${a.prio || 2}" title="Priorität: ${esc(prio.name)}"><i aria-hidden="true"></i>${esc(prio.name)}</span>`,
      a.faellig && !a.erledigt ? `<span class="iw-chip ab-faellig${a.ueberfaellig ? ' rot' : a.faellig === Studio.heuteIso() ? ' heute' : ''}" title="Fällig am"><span aria-hidden="true">◷ </span><span class="unsichtbar">fällig </span>${esc(datumText(a.faellig))}</span>` : '',
      a.dauer ? `<span class="iw-chip" title="Geschätzte Dauer"><span aria-hidden="true">⧗ </span><span class="unsichtbar">Dauer </span>${esc(dauerText(a.dauer))}</span>` : '',
      a.erledigt ? `<span class="iw-chip ab-erledigt-am" title="Erledigt am">✓ ${esc(datumText(a.erledigtAm))}</span>` : ''
    ].join('');
    return `<li class="iw-karte ab-karte prio-${a.prio || 2}${a.ueberfaellig ? ' ab-ueber' : ''}${a.erledigt ? ' ab-fertig' : ''}" data-id="${esc(a.id)}" data-spalte="${spalte}">
      <span class="iw-griff" data-griff aria-hidden="true" title="Zum Verschieben ziehen">⠿</span>
      <div class="iw-karte-inhalt">
        <button type="button" class="iw-titel" data-aktion="ab-oeffnen" data-id="${esc(a.id)}" aria-describedby="${esc(mid)}">${esc(a.titel)}</button>
        ${a.ueberfaellig ? `<span class="ab-ueberfaellig" role="note"><b aria-hidden="true">!</b>${esc(ueberfaelligText(a))}</span>` : ''}
        <div class="iw-meta" id="${esc(mid)}"><span class="unsichtbar">Spalte ${esc(SPALTE[spalte].name)}. </span>${meta}</div>
      </div>
      <button type="button" class="iw-menue" data-aktion="ab-menue" data-id="${esc(a.id)}" aria-haspopup="dialog" aria-label="Verschieben und weitere Aktionen für „${esc(a.titel)}“">⋮</button>
    </li>`;
  }

  function brettHtml(b) {
    const reiter = L.SPALTEN.map((s) => `<button type="button" class="iw-reiter" data-aktion="ab-zu-spalte" data-spalte="${s.id}">${esc(s.name)} <span>${b.spalten[s.id].length}</span></button>`).join('');
    const spalten = L.SPALTEN.map((s) => {
      const kk = b.spalten[s.id];
      const ueber = s.id !== 'erledigt' ? kk.filter((a) => a.ueberfaellig).length : 0;
      const aelter = s.id === 'erledigt' && b.aelter.length
        ? `<details class="ab-aelter"><summary>Älter als ${L.ERLEDIGT_TAGE} Tage (${b.aelter.length})</summary><ul class="iw-karten ab-aelter-liste" role="list">${b.aelter.map((a) => karteHtml(a, 'erledigt')).join('')}</ul></details>` : '';
      return `<section class="iw-spalte ab-spalte s-${s.id}" data-spalte="${s.id}" aria-labelledby="abk-${s.id}">
        <header class="iw-spalte-kopf"><h3 id="abk-${s.id}">${esc(s.name)} <span class="iw-zahl" aria-label="${kk.length} Aufgaben">${kk.length}</span></h3>
          ${ueber ? `<span class="ab-ueber-zahl" title="davon überfällig">${ueber} überfällig</span>` : ''}
          <p class="iw-spalte-hilfe">${esc(s.hilfe)}</p></header>
        <ul class="iw-karten" role="list" data-spalte="${s.id}">${kk.map((a) => karteHtml(a, s.id)).join('') || '<li class="iw-leer">Keine Aufgaben</li>'}</ul>
        ${aelter}
      </section>`;
    }).join('');
    return `<nav class="iw-reiterleiste" aria-label="Zu Spalte springen">${reiter}</nav><div class="iw-brett ab-brett" id="abBrettScroll">${spalten}</div>
      <p class="iw-tipp">Ziehen mit der Maus oder am Griff ⠿ (am Handy auch auf die Reiter oben), „⋮“ für das Menü, auf einer Karte Alt + ← / → zum Verschieben. Antippen öffnet die Details.</p>`;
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
    const d = daten();
    const b = brettDaten();
    const offen = d ? (d.offen || []).length : 0;
    const ueber = d ? (d.offen || []).filter((a) => L.ueberfaellig(a, Studio.heuteIso())).length : 0;
    const leiste = `<div class="iw-leiste" role="toolbar" aria-label="Aufgaben">
        <div class="iw-umschalter" role="group" aria-label="Ansicht">
          <button type="button" class="iw-seg ${z.ansicht === 'board' ? 'aktiv' : ''}" data-aktion="ab-ansicht" data-wert="board" aria-pressed="${z.ansicht === 'board'}">Board</button>
          <button type="button" class="iw-seg ${z.ansicht === 'liste' ? 'aktiv' : ''}" data-aktion="ab-ansicht" data-wert="liste" aria-pressed="${z.ansicht === 'liste'}">Liste</button>
        </div>
        ${d ? `<span class="ab-zahlen">${offen} offen${ueber ? ` · <b class="ab-rot">${ueber} überfällig</b>` : ''}</span>` : ''}
        <span class="iw-leiste-rechts">
          <button type="button" class="knopf klein haupt-knopf" data-aktion="aufgabe-neu">＋ Aufgabe</button>
          ${Thema.knopfHtml('ab-thema')}
        </span>
      </div>`;
    if (!d) return `<div class="iw ab" data-ansicht="${z.ansicht}">${leiste}${Studio.aufgabenListeHtml()}</div>`;
    const koerper = z.ansicht === 'liste'
      ? `<div class="ab-liste">${Studio.aufgabenListeHtml()}</div>`
      : `${hinweise(d)}<div id="abBrett">${brettHtml(b)}</div>`;
    return `<div class="iw ab" data-ansicht="${z.ansicht}">${leiste}${koerper}<p class="unsichtbar" id="abAnsage" aria-live="assertive">${esc(z.ansage)}</p></div>`;
  }

  // Scroll-Stand (waagerecht und je Spalte) und „Älter“ aufgeklappt bleiben beim Neuzeichnen erhalten – auch wenn
  // das Studio nach neuen Google-Daten neu zeichnet (Studio.zeichnen ruft merken/wiederherstellen auf)
  function merken() {
    const s = $('#abBrettScroll');
    const oben = {};
    document.querySelectorAll('.ab-brett > .iw-spalte > .iw-karten').forEach((u) => { oben[u.dataset.spalte] = u.scrollTop; });
    return { links: s ? s.scrollLeft : 0, oben, aelterOffen: !!document.querySelector('.ab-aelter[open]'), erledigtOben: (document.querySelector('.ab-spalte.s-erledigt') || {}).scrollTop || 0 };
  }
  function wiederherstellen(m) {
    const s = $('#abBrettScroll');
    if (s) s.scrollLeft = m.links;
    document.querySelectorAll('.ab-brett > .iw-spalte > .iw-karten').forEach((u) => { if (m.oben[u.dataset.spalte]) u.scrollTop = m.oben[u.dataset.spalte]; });
    if (m.aelterOffen) { const d = document.querySelector('.ab-aelter'); if (d) d.open = true; }
    const e = document.querySelector('.ab-spalte.s-erledigt'); if (e && m.erledigtOben) e.scrollTop = m.erledigtOben;
  }
  function neuZeichnen() { if (sichtbar()) Studio.zeichnen(); }
  function ansagen(text) { z.ansage = text; const a = $('#abAnsage'); if (a) { a.textContent = ''; setTimeout(() => { a.textContent = text; }, 30); } }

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
    neuZeichnen();
    ansagen(`„${a.titel}“ nach ${SPALTE[nach].name} verschoben.`);
    if (fokus) { const b = document.querySelector(`.ab-karte[data-id="${CSS.escape(id)}"] .iw-titel`); if (b) b.focus(); }
    try {
      for (const [aktion, daten] of plan.api) await Studio.api(aktion, daten);
      await statusSenden(id, plan.status);
      if (nach === 'erledigt') toast('✓ ' + a.titel + ' – erledigt.');
    } catch (err) {
      toast('Hat nicht geklappt: ' + err.message, 6000);
    }
    await Studio.heuteLaden(true);
    if (fokus) { const b = document.querySelector(`.ab-karte[data-id="${CSS.escape(id)}"] .iw-titel`); if (b) b.focus(); }
  }

  async function menue(id) {
    const f = finde(id);
    if (!f) return;
    const r = await Studio.dialogOeffnen(`<h2>${esc(f.a.titel)}</h2>
      <fieldset class="iw-wahl"><legend>Verschieben nach</legend>${L.SPALTEN.map((s) => `<label><input type="radio" name="spalte" value="${s.id}" ${s.id === f.spalte ? 'checked' : ''}> ${esc(s.name)}</label>`).join('')}</fieldset>
      <p class="hilfe">„Heute“ setzt die Fälligkeit auf heute, „Erledigt“ hakt die Aufgabe in Google Tasks ab.</p>
      <div class="knopf-reihe" style="flex-direction:row-reverse;justify-content:flex-start">
        <button class="knopf haupt-knopf" value="verschieben">Verschieben</button>
        <button class="knopf" value="oeffnen" formnovalidate>Details …</button>
        <button class="knopf" value="abbrechen" formnovalidate>Abbrechen</button></div>`);
    if (r.wert === 'verschieben' && r.daten.spalte) await verschieben(id, r.daten.spalte, { fokus: true });
    else if (r.wert === 'oeffnen') detail(id);
  }

  function detail(id) {
    const f = finde(id);
    if (!f) return;
    // Der bekannte Bearbeiten-Dialog (Titel, Fälligkeit, Priorität, Dauer, Notizen, Löschen) – hier zusätzlich mit Spalte
    Studio.aufgabeDialog(Studio.findeAufgabe(id) || f.a, { spalten: L.SPALTEN, spalte: f.spalte, beiSpalte: (neu) => verschieben(id, neu, { fokus: true }) });
  }

  // ---------- Klicks ----------
  function klick(el, ev) {
    if (brett.gesperrt()) { ev.preventDefault(); return; }
    const id = el.dataset.id;
    switch (el.dataset.aktion) {
      case 'ab-ansicht': z.ansicht = el.dataset.wert === 'liste' ? 'liste' : 'board'; try { localStorage.setItem('studio.aufgabenAnsicht', z.ansicht); } catch (e) { /* egal */ } neuZeichnen(); break;
      case 'ab-oeffnen': detail(id); break;
      case 'ab-menue': menue(id); break;
      case 'ab-thema': { const name = Thema.weiter(); neuZeichnen(); toast('Darstellung: ' + name); break; }
      case 'ab-zu-spalte': {
        const s = document.querySelector(`.ab-spalte[data-spalte="${el.dataset.spalte}"]`);
        if (s) { s.scrollIntoView({ behavior: 'smooth', inline: 'start', block: 'nearest' }); const h = s.querySelector('h3'); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); } }
        const leiste = el.parentElement;
        if (leiste) leiste.scrollTo({ left: Math.max(0, el.offsetLeft - (leiste.clientWidth - el.offsetWidth) / 2), behavior: 'smooth' });
        break;
      }
      default: break;
    }
  }

  const brett = BrettZiehen.einrichten({
    wurzel: inhalt,
    an: () => sichtbar() && z.ansicht === 'board',
    karte: '.ab-karte',
    titel: '.iw-titel',
    scroller: () => $('#abBrettScroll'),
    spalten: () => L.SPALTEN_IDS,
    verschieben: (id, ziel, { fokus }) => verschieben(id, ziel, { fokus })
  });

  // Auffrischen: neue Google-Daten zeichnet Studio selbst; Board-Änderungen der Zentrale (anderes Gerät, MO) holen
  window.addEventListener('mo:aufgaben', () => { if (!brett.zieht && !$('#dialog').open) { z.geladen = false; if (sichtbar()) laden(); } });
  document.addEventListener('studio:ansicht', (ev) => { if (ev.detail !== 'aufgaben') delete document.body.dataset.abAnsicht; });

  Studio.ansichtRegistrieren('aufgaben', {
    zeichnen,
    klick,
    merken,
    wiederherstellen,
    geoeffnet() { z.geladen = false; laden(); }
  });

  return { get zustand() { return z; }, verschieben, laden, brettDaten };
})();
window.Aufgabenboard = Aufgabenboard;
