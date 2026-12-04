/* Todo Studio – Ideen-Wand (ersetzt die frühere Ideen-Seite).
   Kanban mit Funke · Ausarbeiten · Bereit · Umgesetzt · Archiv, Matrix Wirkung × Aufwand, Detailansicht.
   Verschieben per Ziehen (Maus: ganze Karte, Touch/Stift: Griff ⠿), per Menü „⋮“ und per Tastatur (Alt + ← / →).
   Fortschritt in Bereit/Umgesetzt (automatisch aus Aufgaben/Bau-Sitzungen, sonst Schieberegler), Durchschnitt im Spaltenkopf.
   Daten kommen von der Zentrale (/api/ideen…); ohne Zentrale zeigt die Wand die Ideen aus Google nur an. */
'use strict';

const Ideenwand = (() => {
  const L = window.IdeenLogik;
  const { esc, toast } = Studio;
  const $ = (s) => document.querySelector(s);
  const THEMA = 'studio.ideenThema';
  const z = {
    wand: null, laedt: false, fehler: '', ansicht: 'kanban', filter: { projekt: '', quelle: '', suche: '' },
    ohneZentrale: null, ziehen: null, sperreKlick: 0, ansage: ''
  };
  try { z.ansicht = localStorage.getItem('studio.ideenAnsicht') === 'matrix' ? 'matrix' : 'kanban'; } catch (e) { /* egal */ }

  // ---------- Zentrale ----------
  function zentraleBereit() { const c = Studio.cfg; return !!(c.zentrale && (c.zentrale === 'demo' || c.zentraleSchluessel)); }
  async function zentrale(methode, pfad, body) {
    const c = Studio.cfg;
    if (c.zentrale === 'demo') return DemoZentrale.aufruf(methode, pfad, body);
    const res = await fetch(c.zentrale + pfad, {
      method: methode, headers: { Authorization: 'Bearer ' + c.zentraleSchluessel, 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(30000)
    });
    let r;
    try { r = await res.json(); } catch (e) { throw new Error('Zentrale antwortet unerwartet (HTTP ' + res.status + ').'); }
    if (!r.ok) throw new Error(r.fehler || 'Fehler der Zentrale');
    return r.daten;
  }
  function netzFehler(err) { return err && (err.name === 'TimeoutError' || err instanceof TypeError) ? 'Zentrale nicht erreichbar.' : (err && err.message) || 'Unbekannter Fehler'; }

  // ---------- Hell / Dunkel ----------
  function themaWahl() { try { return localStorage.getItem(THEMA) || 'auto'; } catch (e) { return 'auto'; } }
  function themaAnwenden() {
    const offen = Studio.z.ansicht === 'ideen';
    const w = themaWahl();
    const hell = w === 'hell' || (w === 'auto' && window.matchMedia && matchMedia('(prefers-color-scheme: light)').matches);
    if (offen) document.body.dataset.iwThema = hell ? 'hell' : 'dunkel';
    else delete document.body.dataset.iwThema;
  }
  if (window.matchMedia) matchMedia('(prefers-color-scheme: light)').addEventListener('change', themaAnwenden);

  // ---------- Laden ----------
  async function laden() {
    if (z.laedt) return;
    z.laedt = true; z.fehler = '';
    try {
      if (zentraleBereit()) { z.wand = await zentrale('GET', '/api/ideen'); z.ohneZentrale = null; }
      else {
        // Ohne Zentrale: nur die Ideen aus Google anzeigen (als Funken, ohne Bearbeitung)
        const ideen = Studio.cfg.url ? await Studio.api('ideen.liste') : [];
        z.ohneZentrale = (ideen || []).map((i) => L.karteNormalisieren({ id: i.id, text: i.text, erstellt: i.erstellt }));
        z.wand = null;
      }
    } catch (err) { z.fehler = netzFehler(err); }
    finally { z.laedt = false; if (sichtbar()) neuZeichnen(); }
  }
  function sichtbar() { return Studio.z.ansicht === 'ideen'; }

  // ---------- Hilfen ----------
  const SPALTE = Object.fromEntries(L.SPALTEN.map((s) => [s.id, s]));
  function karte(id) { return z.wand && z.wand.karten.find((k) => k.id === id); }
  function datum(iso) { if (!iso) return ''; const d = new Date(iso.length === 10 ? iso + 'T12:00:00' : iso); return isNaN(d) ? iso : d.toLocaleDateString('de-DE', { day: 'numeric', month: 'short', year: 'numeric' }); }
  function punkte(wert, art) {
    const n = wert || 0;
    const name = art === 'w' ? 'Wirkung' : 'Aufwand';
    if (!wert) return `<span class="iw-punkte ohne" title="${name} noch nicht eingeschätzt"><span class="iw-kurz" aria-hidden="true">${art === 'w' ? 'W' : 'A'}</span><span class="unsichtbar">${name} nicht eingeschätzt</span><i></i><i></i><i></i><i></i><i></i></span>`;
    return `<span class="iw-punkte ${art === 'w' ? 'wirkung' : 'aufwand'}" title="${name} ${n} von 5"><span class="iw-kurz" aria-hidden="true">${art === 'w' ? 'W' : 'A'}</span><span class="unsichtbar">${name} ${n} von 5</span>${[1, 2, 3, 4, 5].map((i) => `<i class="${i <= n ? 'an' : ''}"></i>`).join('')}</span>`;
  }
  function markeHtml(m) {
    if (m === L.MARKE_UNKLAR) return '<span class="iw-marke unklar" title="Stand unklar – bitte bestätigen"><b aria-hidden="true">?</b> Stand unklar</span>';
    return `<span class="iw-marke ${m === L.MARKE_WERKZEUG ? 'werkzeug' : ''}">${esc(m)}</span>`;
  }
  function balken(k, gross) {
    if (k.wert === null || k.wert === undefined) {
      return `<div class="iw-fortschritt ohne"><span class="iw-balken" role="img" aria-label="Fortschritt: noch kein Wert"><span style="width:0"></span></span><span class="iw-prozent">– %</span></div>`;
    }
    return `<div class="iw-fortschritt ${k.wert === 100 ? 'voll' : ''}${gross ? ' gross' : ''}"><span class="iw-balken" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${k.wert}" aria-label="Fortschritt ${k.wert} Prozent, ${esc(L.HERKUNFT[k.herkunft] || '')}"><span style="width:${k.wert}%"></span></span><span class="iw-prozent">${k.wert} %</span></div>`;
  }
  function gefiltert() { return z.wand ? L.filtern(z.wand.karten, z.filter) : []; }

  // ---------- Darstellung ----------
  function zeichnen() {
    themaAnwenden();
    if (!zentraleBereit()) {
      if (z.ohneZentrale === null && !z.laedt) laden();
      let h = '<div class="iw"><p class="hinweis-zeile">Die Ideen-Wand braucht die Zentrale (⚙ Einstellungen). Bis dahin sehen Sie Ihre Ideen aus Google nur als Liste.</p>';
      if (!z.ohneZentrale) return h + '<p class="laden">Einen Moment …</p></div>';
      if (!z.ohneZentrale.length) return h + '<p class="leer">Noch keine Ideen gespeichert.</p></div>';
      return h + '<ul class="iw-liste-einfach">' + z.ohneZentrale.map((k) => `<li><b>${esc(k.titel)}</b>${k.text !== k.titel ? `<p>${esc(k.text.slice(0, 400))}${k.text.length > 400 ? ' …' : ''}</p>` : ''}</li>`).join('') + '</ul></div>';
    }
    if (!z.wand) {
      if (!z.laedt) laden();
      return `<div class="iw">${z.fehler ? `<p class="hinweis-zeile">${esc(z.fehler)} <button class="knopf klein" data-aktion="iw-neu-laden">Erneut versuchen</button></p>` : '<p class="laden">Einen Moment, ich hole die Ideen-Wand …</p>'}</div>`;
    }
    const w = z.wand;
    const projektOpt = ['<option value="">Alle Projekte</option>', '<option value="-">Ohne Projekt</option>'].concat(w.projekte.map((p) => `<option value="${esc(p)}" ${z.filter.projekt === p ? 'selected' : ''}>${esc(p)}</option>`));
    const quelleOpt = ['<option value="">Alle Quellen</option>'].concat(Object.entries(w.quellen).map(([id, n]) => `<option value="${esc(id)}" ${z.filter.quelle === id ? 'selected' : ''}>${esc(n)}</option>`));
    const thema = themaWahl();
    return `<div class="iw" data-ansicht="${z.ansicht}">
      <div class="iw-leiste" role="toolbar" aria-label="Ideen-Wand">
        <div class="iw-umschalter" role="group" aria-label="Ansicht">
          <button type="button" class="iw-seg ${z.ansicht === 'kanban' ? 'aktiv' : ''}" data-aktion="iw-ansicht" data-wert="kanban" aria-pressed="${z.ansicht === 'kanban'}">Wand</button>
          <button type="button" class="iw-seg ${z.ansicht === 'matrix' ? 'aktiv' : ''}" data-aktion="iw-ansicht" data-wert="matrix" aria-pressed="${z.ansicht === 'matrix'}">Matrix</button>
        </div>
        <label class="iw-suche"><span class="unsichtbar">Suchen</span><input type="search" id="iwSuche" placeholder="Suchen …" value="${esc(z.filter.suche)}" autocomplete="off"></label>
        <label class="iw-filter"><span class="unsichtbar">Projekt</span><select id="iwProjekt">${projektOpt.join('')}</select></label>
        <label class="iw-filter"><span class="unsichtbar">Quelle</span><select id="iwQuelle">${quelleOpt.join('')}</select></label>
        <span class="iw-leiste-rechts">
          <button type="button" class="knopf klein haupt-knopf" data-aktion="iw-plus">＋ Idee</button>
          <button type="button" class="knopf klein" data-aktion="iw-einlesen" title="Projektordner neu einlesen (nur lesend, ohne Dubletten)">⟳ Projekte neu einlesen</button>
          <button type="button" class="knopf klein iw-thema" data-aktion="iw-thema" title="Darstellung: Automatisch → Hell → Dunkel" aria-label="Darstellung umschalten, jetzt ${thema === 'auto' ? 'automatisch' : thema}">${thema === 'hell' ? '☀ Hell' : thema === 'dunkel' ? '☾ Dunkel' : '◐ Auto'}</button>
        </span>
      </div>
      <div id="iwBrett">${brettHtml()}</div>
      <p class="unsichtbar" id="iwAnsage" aria-live="assertive">${esc(z.ansage)}</p>
    </div>`;
  }

  function brettHtml() {
    return z.ansicht === 'matrix' ? matrixHtml() : kanbanHtml();
  }

  function kanbanHtml() {
    const liste = gefiltert();
    const w = z.wand;
    const reiter = w.spalten.map((s) => `<button type="button" class="iw-reiter" data-aktion="iw-zu-spalte" data-spalte="${s.id}">${esc(s.name)} <span>${liste.filter((k) => k.spalte === s.id).length}</span></button>`).join('');
    const spalten = w.spalten.map((s) => {
      const kk = liste.filter((k) => k.spalte === s.id);
      // Durchschnitt der Spalte (aus dem ungefilterten Stand der Zentrale bzw. bei Filter aus den sichtbaren Karten)
      const st = L.spaltenStatistik(kk, Object.fromEntries(kk.map((k) => [k.id, k.wert])))[s.id];
      const schnitt = s.mitFortschritt ? (st.schnitt === null ? '<span class="iw-schnitt ohne" title="Noch keine Karte mit Wert">Ø – %</span>' : `<span class="iw-schnitt" title="Durchschnitt der ${st.mitWert} Karte(n) mit Wert${st.ohneWert ? `, ${st.ohneWert} ohne Wert` : ''}">Ø ${st.schnitt} %</span>`) : '';
      return `<section class="iw-spalte" data-spalte="${s.id}" aria-labelledby="iwk-${s.id}">
        <header class="iw-spalte-kopf"><h3 id="iwk-${s.id}">${esc(s.name)} <span class="iw-zahl" aria-label="${kk.length} Karten">${kk.length}</span></h3>${schnitt}
          <p class="iw-spalte-hilfe">${esc(s.hilfe)}</p></header>
        <ul class="iw-karten" role="list" data-spalte="${s.id}">${kk.map(karteHtml).join('') || '<li class="iw-leer">Keine Karten</li>'}</ul>
      </section>`;
    }).join('');
    return `<nav class="iw-reiterleiste" aria-label="Zu Spalte springen">${reiter}</nav><div class="iw-brett" id="iwBrettScroll">${spalten}</div>
      <p class="iw-tipp">Ziehen mit der Maus oder am Griff ⠿ (am Handy auch auf die Reiter oben), „⋮“ für das Menü, auf einer Karte Alt + ← / → zum Verschieben.</p>`;
  }

  function karteHtml(k) {
    const mitF = L.MIT_FORTSCHRITT.includes(k.spalte);
    const unklar = k.markierungen.includes(L.MARKE_UNKLAR);
    const meta = [
      k.projekt ? `<span class="iw-chip projekt" title="Projekt">${esc(k.projekt)}</span>` : '',
      `<span class="iw-chip quelle q-${esc(k.quelle.replace('ä', 'ae'))}" title="Quelle">${esc(L.QUELLEN[k.quelle] || k.quelle)}</span>`
    ].join('');
    return `<li class="iw-karte${unklar ? ' unklar' : ''}" data-id="${esc(k.id)}" data-spalte="${k.spalte}">
      <span class="iw-griff" data-griff aria-hidden="true" title="Zum Verschieben ziehen">⠿</span>
      <div class="iw-karte-inhalt">
        <button type="button" class="iw-titel" data-aktion="iw-oeffnen" data-id="${esc(k.id)}" aria-describedby="iwm-${esc(k.id)}">${unklar ? '<b class="iw-frage" aria-hidden="true">?</b>' : ''}${esc(k.titel)}</button>
        <div class="iw-meta" id="iwm-${esc(k.id)}"><span class="unsichtbar">Spalte ${esc(SPALTE[k.spalte].name)}. </span>${meta}<span class="iw-bewertung">${punkte(k.wirkung, 'w')}${punkte(k.aufwand, 'a')}</span>
          ${k.markierungen.length ? `<span class="iw-marken">${k.markierungen.map(markeHtml).join('')}</span>` : ''}</div>
        ${mitF ? balken(k) : ''}
        ${k.umsetzenVorschlag ? `<button type="button" class="knopf klein iw-vorschlag" data-aktion="iw-umsetzen" data-id="${esc(k.id)}">✓ 100 % – nach „Umgesetzt“ verschieben?</button>` : ''}
        ${unklar ? `<button type="button" class="knopf klein iw-bestaetigen" data-aktion="iw-bestaetigen" data-id="${esc(k.id)}">Stand bestätigen</button>` : ''}
      </div>
      <button type="button" class="iw-menue" data-aktion="iw-menue" data-id="${esc(k.id)}" aria-haspopup="dialog" aria-label="Verschieben und weitere Aktionen für „${esc(k.titel)}“">⋮</button>
    </li>`;
  }

  function matrixHtml() {
    const liste = gefiltert().filter((k) => k.spalte !== 'archiv');
    const feld = (q) => {
      const kk = liste.filter((k) => L.quadrant(k) === q);
      return `<section class="iw-quadrant q-${q}" aria-labelledby="iwq-${q}"><h3 id="iwq-${q}">${esc(L.QUADRANTEN[q].name)} <span class="iw-zahl">${kk.length}</span></h3><p class="iw-spalte-hilfe">${esc(L.QUADRANTEN[q].hilfe)}</p>
        <ul class="iw-mini" role="list">${kk.map(miniHtml).join('') || '<li class="iw-leer">–</li>'}</ul></section>`;
    };
    const offen = liste.filter((k) => L.quadrant(k) === 'offen');
    return `<div class="iw-matrix" role="group" aria-label="Matrix Wirkung gegen Aufwand (ohne Archiv)">
      <div class="iw-achse y" aria-hidden="true"><span>Wirkung hoch</span><span>Wirkung niedrig</span></div>
      <div class="iw-felder">${feld('treffer')}${feld('wuerfe')}${feld('nebenbei')}${feld('lieberNicht')}</div>
      <div class="iw-achse x" aria-hidden="true"><span>Aufwand niedrig (1–2)</span><span>Aufwand hoch (3–5)</span></div>
    </div>
    <details class="iw-offen" ${offen.length ? '' : 'hidden'}><summary>${esc(L.QUADRANTEN.offen.name)} (${offen.length}) – Wirkung oder Aufwand fehlt</summary><ul class="iw-mini" role="list">${offen.map(miniHtml).join('')}</ul></details>`;
  }

  function miniHtml(k) {
    return `<li class="iw-minikarte"><button type="button" data-aktion="iw-oeffnen" data-id="${esc(k.id)}"><span class="iw-mini-titel">${esc(k.titel)}</span>
      <span class="iw-meta">${k.projekt ? `<span class="iw-chip projekt">${esc(k.projekt)}</span>` : ''}<span class="iw-chip">${esc(SPALTE[k.spalte].name)}</span>${punkte(k.wirkung, 'w')}${punkte(k.aufwand, 'a')}</span></button></li>`;
  }

  // Nur das Brett neu zeichnen (Suche behält den Fokus); Scrollstand bleibt erhalten
  function brettAktualisieren() {
    const b = $('#iwBrett');
    if (!b) return neuZeichnen();
    const s = $('#iwBrettScroll');
    const links = s ? s.scrollLeft : 0;
    const oben = {};
    document.querySelectorAll('.iw-karten').forEach((u) => { oben[u.dataset.spalte] = u.scrollTop; });
    b.innerHTML = brettHtml();
    const s2 = $('#iwBrettScroll');
    if (s2) s2.scrollLeft = links;
    document.querySelectorAll('.iw-karten').forEach((u) => { if (oben[u.dataset.spalte]) u.scrollTop = oben[u.dataset.spalte]; });
  }
  function neuZeichnen() {
    if (!sichtbar()) return;
    const fokus = document.activeElement && document.activeElement.id === 'iwSuche';
    const s = $('#iwBrettScroll');
    const links = s ? s.scrollLeft : 0;
    Studio.zeichnen();
    const s2 = $('#iwBrettScroll');
    if (s2) s2.scrollLeft = links;
    if (fokus) { const e = $('#iwSuche'); e.focus(); e.setSelectionRange(e.value.length, e.value.length); }
  }
  function ansagen(text) { z.ansage = text; const a = $('#iwAnsage'); if (a) { a.textContent = ''; setTimeout(() => { a.textContent = text; }, 30); } }

  // ---------- Aktionen ----------
  async function senden(was, body, erfolg) {
    try {
      const r = await zentrale('POST', '/api/ideen/' + was, body);
      if (r && r.wand) z.wand = r.wand;
      if (erfolg) toast(typeof erfolg === 'function' ? erfolg(r && r.ergebnis) : erfolg);
      if (sichtbar()) brettAktualisieren();
      return r ? r.ergebnis : null;
    } catch (err) {
      toast('Hat nicht geklappt: ' + netzFehler(err), 6000);
      await laden();
      return null;
    }
  }

  async function verschieben(id, spalte, { fokus = false } = {}) {
    const k = karte(id);
    if (!k || !L.spalteNormal(spalte) || k.spalte === spalte) return;
    const alt = k.spalte;
    k.spalte = spalte; // sofort zeigen, die Zentrale bestätigt
    brettAktualisieren();
    ansagen(`„${k.titel}“ nach ${SPALTE[spalte].name} verschoben.`);
    await senden('verschieben', { id, spalte });
    if (fokus) { const b = document.querySelector(`.iw-karte[data-id="${CSS.escape(id)}"] .iw-titel`); if (b) b.focus(); }
    return alt;
  }

  function spaltenAuswahl(name, aktuell) {
    return `<fieldset class="iw-wahl"><legend>${esc(name)}</legend>${L.SPALTEN.map((s) => `<label><input type="radio" name="spalte" value="${s.id}" ${s.id === aktuell ? 'checked' : ''}> ${esc(s.name)}</label>`).join('')}</fieldset>`;
  }

  async function menue(id) {
    const k = karte(id);
    if (!k) return;
    const r = await Studio.dialogOeffnen(`<h2>${esc(k.titel)}</h2>
      ${spaltenAuswahl('Verschieben nach', k.spalte)}
      <div class="knopf-reihe" style="flex-direction:row-reverse;justify-content:flex-start">
        <button class="knopf haupt-knopf" value="verschieben">Verschieben</button>
        <button class="knopf" value="oeffnen" formnovalidate>Details …</button>
        <button class="knopf" value="abbrechen" formnovalidate>Abbrechen</button></div>`);
    if (r.wert === 'verschieben' && r.daten.spalte) await verschieben(id, r.daten.spalte, { fokus: true });
    else if (r.wert === 'oeffnen') detail(id);
  }

  function prozentFeld(wert) {
    const ohne = wert === null || wert === undefined;
    return `<div class="iw-regler"><label class="feld"><span>Fortschritt von Hand: <output id="iwProzentAnzeige">${ohne ? 'kein Wert' : wert + ' %'}</output></span>
      <input type="range" name="fortschritt" min="0" max="100" step="5" value="${ohne ? 0 : wert}" id="iwProzent" aria-valuetext="${ohne ? 'kein Wert' : wert + ' Prozent'}"></label>
      <label class="check"><input type="checkbox" name="ohneWert" id="iwOhneWert" ${ohne ? 'checked' : ''}> noch kein Wert</label></div>`;
  }
  function reglerVerbinden() {
    const r = $('#iwProzent'), o = $('#iwOhneWert'), a = $('#iwProzentAnzeige');
    if (!r) return;
    const zeigen = () => { const t = o && o.checked ? 'kein Wert' : r.value + ' %'; a.textContent = t; r.setAttribute('aria-valuetext', t.replace('%', 'Prozent')); };
    r.addEventListener('input', () => { if (o) o.checked = false; zeigen(); });
    if (o) o.addEventListener('change', zeigen);
  }

  async function bestaetigen(id) {
    const k = karte(id);
    if (!k) return;
    const info = k.projektInfo || {};
    const warten = Studio.dialogOeffnen(`<h2>Stand bestätigen</h2><p class="leise"><b>${esc(k.titel)}</b>${info.beleg ? ' – ' + esc(info.beleg) : ''}</p>
      ${spaltenAuswahl('Spalte', k.spalte)}${prozentFeld(k.automatisch ? k.wert : k.fortschritt)}
      <p class="hilfe">Stimmt die Einordnung, genügt „Bestätigen“. Ihre Angaben bleiben auch beim nächsten Einlesen erhalten.</p>
      <div class="knopf-reihe" style="flex-direction:row-reverse;justify-content:flex-start">
        <button class="knopf haupt-knopf" value="ja">Bestätigen</button><button class="knopf" value="abbrechen" formnovalidate>Abbrechen</button></div>`);
    reglerVerbinden();
    const r = await warten;
    if (r.wert !== 'ja') return;
    await senden('bestaetigen', { id, spalte: r.daten.spalte || k.spalte, fortschritt: r.daten.ohneWert === 'on' ? null : Number(r.daten.fortschritt) }, 'Stand bestätigt.');
  }

  function verknuepfungenHtml(k) {
    const z1 = [];
    if (k.aufgaben.length) z1.push(`<li>${k.aufgaben.length} verknüpfte Aufgabe${k.aufgaben.length === 1 ? '' : 'n'}${k.automatisch && k.herkunft === 'aufgaben' ? ' – ' + esc(k.detail) : ''}</li>`);
    (k.bau || []).forEach((s) => z1.push(`<li>Bau-Sitzung „${esc(s.titel)}“ – ${esc(s.status)}</li>`));
    (k.teams || []).forEach((t) => z1.push(`<li>Team-Auftrag „${esc(t.titel)}“ – ${esc(t.status)}</li>`));
    return z1.length ? `<ul class="iw-verkn">${z1.join('')}</ul>` : '<p class="leise">Noch nichts verknüpft.</p>';
  }

  async function detail(id) {
    const k = karte(id);
    if (!k) return;
    const info = k.projektInfo;
    const projekte = z.wand.projekte.map((p) => `<option value="${esc(p)}">`).join('');
    const stufen = (name, wert) => `<select name="${name}"><option value="">–</option>${[1, 2, 3, 4, 5].map((n) => `<option value="${n}" ${wert === n ? 'selected' : ''}>${n}</option>`).join('')}</select>`;
    const mitF = L.MIT_FORTSCHRITT.includes(k.spalte);
    const warten = Studio.dialogOeffnen(`<div class="iw-detail">
      <p class="iw-detail-ober">${esc(SPALTE[k.spalte].name)} · ${esc(L.QUELLEN[k.quelle] || k.quelle)} · erstellt ${esc(datum(k.erstellt))}</p>
      <label class="feld"><span>Titel</span><input name="titel" required maxlength="160" value="${esc(k.titel)}"></label>
      ${k.markierungen.length ? `<p class="iw-marken">${k.markierungen.map(markeHtml).join('')}</p>` : ''}
      <label class="feld"><span>Text</span><textarea name="text" rows="8">${esc(k.text)}</textarea></label>
      <div class="feld-reihe">
        <label class="feld"><span>Projekt</span><input name="projekt" list="iwProjekte" value="${esc(k.projekt)}" autocomplete="off"><datalist id="iwProjekte">${projekte}</datalist></label>
        <label class="feld"><span>Spalte</span><select name="spalte">${L.SPALTEN.map((s) => `<option value="${s.id}" ${s.id === k.spalte ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label>
      </div>
      <div class="feld-reihe">
        <label class="feld"><span>Wirkung (1–5)</span>${stufen('wirkung', k.wirkung)}</label>
        <label class="feld"><span>Aufwand (1–5)</span>${stufen('aufwand', k.aufwand)}</label>
      </div>
      <div class="iw-detail-fortschritt"><p class="abschnitt">Fortschritt${mitF ? '' : ' <small>(sichtbar in Bereit und Umgesetzt)</small>'}</p>
        ${k.automatisch ? `${balken(k, true)}<p class="hilfe">Automatisch ${esc(L.HERKUNFT[k.herkunft])}: ${esc(k.detail)}.</p>` : prozentFeld(k.fortschritt)}</div>
      <p class="abschnitt">Verknüpft</p>${verknuepfungenHtml(k)}
      ${info ? `<p class="abschnitt">Projektordner</p><dl class="iw-info"><dt>Ordner</dt><dd><code>${esc(k.ordner)}</code></dd>
        <dt>Letzte Arbeit</dt><dd>${esc(datum(info.letzteArbeit))} <small>(${esc(info.letzteArbeitHinweis || '')})</small></dd>
        <dt>Einordnung</dt><dd>${esc(info.beleg || '')}</dd><dt>Beschreibung aus</dt><dd>${esc(info.beschreibungAus || '–')}</dd></dl>` : ''}
      <div class="iw-detail-knoepfe">
        <button class="knopf" value="aufgabe" title="Legt eine Aufgabe in Google Tasks an und verknüpft sie">✓ Als Aufgabe</button>
        <button class="knopf" value="team" title="MO schlägt ein passendes Ideen-Team vor – Start erst nach Ihrer Freigabe">✦ Team ansetzen</button>
        <button class="knopf" value="bauen" title="MO bekommt den Bau-Wunsch – es gelten die Regeln für Bau-Sitzungen">⚒ Bauen</button>
      </div>
      <div class="knopf-reihe" style="flex-direction:row-reverse;justify-content:flex-start">
        <button class="knopf haupt-knopf" value="speichern">Speichern</button>
        <button class="knopf" value="abbrechen" formnovalidate>Schließen</button>
        <button class="knopf gefahr" value="loeschen" formnovalidate style="margin-right:auto">Löschen …</button>
      </div></div>`);
    $('#dialog').classList.add('iw-dialog');
    reglerVerbinden();
    const r = await warten;
    $('#dialog').classList.remove('iw-dialog');
    if (['speichern', 'aufgabe', 'team', 'bauen'].includes(r.wert)) {
      const d = r.daten;
      const neu = { id, titel: (d.titel || '').trim() || k.titel, text: d.text, projekt: (d.projekt || '').trim(), wirkung: d.wirkung || null, aufwand: d.aufwand || null };
      if (!k.automatisch) neu.fortschritt = d.ohneWert === 'on' ? null : Number(d.fortschritt);
      const geaendert = ['titel', 'text', 'projekt', 'wirkung', 'aufwand', 'fortschritt'].some((f) => neu[f] !== undefined && String(neu[f] == null ? '' : neu[f]) !== String(k[f] == null ? '' : k[f]));
      if (geaendert) await senden('aendern', neu, r.wert === 'speichern' ? 'Gespeichert.' : '');
      if (d.spalte && d.spalte !== k.spalte) await verschieben(id, d.spalte);
    }
    if (r.wert === 'aufgabe') await senden('aufgabe', { id }, (e) => e && e.id ? 'Aufgabe angelegt und verknüpft.' : 'Aufgabe angelegt.');
    if (r.wert === 'team') { await senden('team', { id }, 'MO stellt ein passendes Team zusammen – Start erst nach Ihrer Freigabe.'); chatZeigen(); }
    if (r.wert === 'bauen') { await senden('bauen', { id }, 'MO hat den Bau-Wunsch.'); chatZeigen(); }
    if (r.wert === 'loeschen') {
      if (await Studio.bestaetigen('Karte löschen?', `„${esc(k.titel)}“<p class="leise">Steht die Idee auch in der Google-Tabelle, wird sie dort ebenfalls gelöscht. Das lässt sich nicht rückgängig machen.</p>`, 'Löschen', true)) {
        await senden('loeschen', { id }, 'Karte gelöscht.');
      }
    }
  }

  function chatZeigen() { if (!document.body.classList.contains('chat-offen')) { const k = $('#chatKnopf'); if (k && getComputedStyle(k).display !== 'none') k.click(); } }

  async function plus() {
    const projekte = z.wand.projekte.map((p) => `<option value="${esc(p)}">`).join('');
    const stufen = (name) => `<select name="${name}"><option value="">–</option>${[1, 2, 3, 4, 5].map((n) => `<option value="${n}">${n}</option>`).join('')}</select>`;
    const r = await Studio.dialogOeffnen(`<h2>Neue Idee</h2>
      <label class="feld"><span>Titel</span><input name="titel" required maxlength="160"></label>
      <label class="feld"><span>Beschreibung (optional)</span><textarea name="text" rows="4"></textarea></label>
      <div class="feld-reihe"><label class="feld"><span>Projekt</span><input name="projekt" list="iwProjekteNeu" autocomplete="off"><datalist id="iwProjekteNeu">${projekte}</datalist></label>
        <label class="feld"><span>Spalte</span><select name="spalte">${L.SPALTEN.map((s) => `<option value="${s.id}">${esc(s.name)}</option>`).join('')}</select></label></div>
      <div class="feld-reihe"><label class="feld"><span>Wirkung (1–5)</span>${stufen('wirkung')}</label><label class="feld"><span>Aufwand (1–5)</span>${stufen('aufwand')}</label></div>
      <div class="knopf-reihe" style="flex-direction:row-reverse;justify-content:flex-start"><button class="knopf haupt-knopf" value="speichern">Anlegen</button><button class="knopf" value="abbrechen" formnovalidate>Abbrechen</button></div>`);
    if (r.wert !== 'speichern') return;
    const d = r.daten;
    await senden('neu', { titel: d.titel.trim(), text: d.text.trim() || d.titel.trim(), projekt: d.projekt.trim(), spalte: d.spalte, wirkung: d.wirkung || null, aufwand: d.aufwand || null, quelle: 'manuell' }, 'Idee angelegt.');
  }

  async function einlesen() {
    toast('Ich lese die Projektordner (nur lesend) …');
    await senden('einlesen', {}, (e) => e ? `Projektordner eingelesen: ${e.neu.length} neu, ${e.aktualisiert.length} aktualisiert, ${e.unveraendert} unverändert${e.fehlt && e.fehlt.length ? `, ${e.fehlt.length} fehlen` : ''}.` : 'Eingelesen.');
  }

  function klick(el, ev) {
    if (Date.now() < z.sperreKlick) { ev.preventDefault(); return; }
    const id = el.dataset.id;
    switch (el.dataset.aktion) {
      case 'iw-ansicht': z.ansicht = el.dataset.wert; try { localStorage.setItem('studio.ideenAnsicht', z.ansicht); } catch (e) { /* egal */ } neuZeichnen(); break;
      case 'iw-oeffnen': detail(id); break;
      case 'iw-menue': menue(id); break;
      case 'iw-bestaetigen': bestaetigen(id); break;
      case 'iw-umsetzen': verschieben(id, 'umgesetzt', { fokus: true }); break;
      case 'iw-plus': plus(); break;
      case 'iw-einlesen': einlesen(); break;
      case 'iw-neu-laden': z.wand = null; laden(); neuZeichnen(); break;
      case 'iw-thema': {
        const naechstes = { auto: 'hell', hell: 'dunkel', dunkel: 'auto' }[themaWahl()];
        try { localStorage.setItem(THEMA, naechstes); } catch (e) { /* egal */ }
        neuZeichnen(); toast('Darstellung: ' + { auto: 'automatisch (wie das Gerät)', hell: 'hell', dunkel: 'dunkel' }[naechstes]); break;
      }
      case 'iw-zu-spalte': {
        const s = document.querySelector(`.iw-spalte[data-spalte="${el.dataset.spalte}"]`);
        if (s) { s.scrollIntoView({ behavior: 'smooth', inline: 'start', block: 'nearest' }); const h = s.querySelector('h3'); if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); } }
        // Reiter mittig in die Leiste holen, damit die Nachbarn (auch als Ablageziel) sichtbar sind
        const leiste = el.parentElement;
        if (leiste) leiste.scrollTo({ left: Math.max(0, el.offsetLeft - (leiste.clientWidth - el.offsetWidth) / 2), behavior: 'smooth' });
        break;
      }
      default: break;
    }
  }

  // ---------- Filter & Suche ----------
  const inhalt = $('#inhalt');
  inhalt.addEventListener('input', (ev) => {
    if (!sichtbar()) return;
    if (ev.target.id === 'iwSuche') { z.filter.suche = ev.target.value; brettAktualisieren(); }
  });
  inhalt.addEventListener('change', (ev) => {
    if (!sichtbar()) return;
    if (ev.target.id === 'iwProjekt') { z.filter.projekt = ev.target.value; brettAktualisieren(); }
    if (ev.target.id === 'iwQuelle') { z.filter.quelle = ev.target.value; brettAktualisieren(); }
  });

  // ---------- Tastatur: Alt + ← / → verschiebt die fokussierte Karte ----------
  inhalt.addEventListener('keydown', (ev) => {
    if (!sichtbar() || !ev.altKey || !['ArrowLeft', 'ArrowRight'].includes(ev.key)) return;
    const li = ev.target.closest && ev.target.closest('.iw-karte');
    if (!li) return;
    const i = L.SPALTEN_IDS.indexOf(li.dataset.spalte) + (ev.key === 'ArrowRight' ? 1 : -1);
    if (i < 0 || i >= L.SPALTEN_IDS.length) return;
    ev.preventDefault();
    verschieben(li.dataset.id, L.SPALTEN_IDS[i], { fokus: true });
  });

  // ---------- Ziehen (Maus: ganze Karte; Touch/Stift: am Griff) ----------
  const SCHWELLE = 6;
  inhalt.addEventListener('pointerdown', (ev) => {
    if (!sichtbar() || z.ansicht !== 'kanban' || ev.button > 0) return;
    const li = ev.target.closest('.iw-karte');
    if (!li) return;
    const amGriff = !!ev.target.closest('[data-griff]');
    if (ev.pointerType !== 'mouse' && !amGriff) return;            // Touch: Wischen scrollt, Ziehen nur am Griff
    if (!amGriff && ev.target.closest('button, a, input, select, textarea')) {
      // Maus auf Titel-Knopf: Ziehen erlaubt, aber erst nach Bewegung – Klick öffnet weiterhin die Details
      if (!ev.target.closest('.iw-titel')) return;
    }
    z.ziehen = { id: li.dataset.id, von: li.dataset.spalte, x: ev.clientX, y: ev.clientY, li, aktiv: false, pointerId: ev.pointerId, art: ev.pointerType, ziel: null };
    if (amGriff) { ev.preventDefault(); try { li.setPointerCapture(ev.pointerId); } catch (e) { /* egal */ } }
  });

  function ziehenStarten(ev) {
    const zz = z.ziehen;
    const r = zz.li.getBoundingClientRect();
    const geist = zz.li.cloneNode(true);
    geist.classList.add('iw-geist');
    geist.setAttribute('aria-hidden', 'true');
    geist.style.width = r.width + 'px';
    document.body.appendChild(geist);
    zz.geist = geist; zz.dx = ev.clientX - r.left; zz.dy = ev.clientY - r.top; zz.aktiv = true;
    zz.li.classList.add('iw-zieht');
    document.body.classList.add('iw-ziehen-aktiv');
    try { zz.li.setPointerCapture(zz.pointerId); } catch (e) { /* egal */ }
  }

  // Ziel: eine Spalte oder (Handy) ein Spalten-Reiter oben
  function zielSpalte(x, y) {
    const unter = document.elementsFromPoint(x, y).find((e) => e.classList && (e.classList.contains('iw-spalte') || e.classList.contains('iw-reiter')));
    return unter ? unter.dataset.spalte : null;
  }

  let rollen = 0;
  function randRollen(x) {
    const brett = $('#iwBrettScroll');
    if (!brett) return;
    const r = brett.getBoundingClientRect();
    cancelAnimationFrame(rollen);
    const tempo = x < r.left + 50 ? -14 : x > r.right - 50 ? 14 : 0;
    if (!tempo) return;
    const schritt = () => { brett.scrollLeft += tempo; if (z.ziehen && z.ziehen.aktiv) rollen = requestAnimationFrame(schritt); };
    rollen = requestAnimationFrame(schritt);
  }

  document.addEventListener('pointermove', (ev) => {
    const zz = z.ziehen;
    if (!zz || ev.pointerId !== zz.pointerId) return;
    if (!zz.aktiv) {
      if (Math.hypot(ev.clientX - zz.x, ev.clientY - zz.y) < SCHWELLE) return;
      ziehenStarten(ev);
    }
    ev.preventDefault();
    zz.geist.style.transform = `translate(${ev.clientX - zz.dx}px, ${ev.clientY - zz.dy}px) rotate(1.5deg)`;
    const ziel = zielSpalte(ev.clientX, ev.clientY);
    if (ziel !== zz.ziel) {
      document.querySelectorAll('.iw-ziel').forEach((s) => s.classList.remove('iw-ziel'));
      if (ziel) document.querySelectorAll(`.iw-spalte[data-spalte="${ziel}"], .iw-reiter[data-spalte="${ziel}"]`).forEach((s) => s.classList.add('iw-ziel'));
      zz.ziel = ziel;
    }
    randRollen(ev.clientX);
  }, { passive: false });

  function ziehenBeenden(ev, abbrechen) {
    const zz = z.ziehen;
    if (!zz || (ev && ev.pointerId !== zz.pointerId)) return;
    z.ziehen = null;
    cancelAnimationFrame(rollen);
    if (!zz.aktiv) return;
    zz.geist.remove();
    zz.li.classList.remove('iw-zieht');
    document.body.classList.remove('iw-ziehen-aktiv');
    document.querySelectorAll('.iw-ziel').forEach((s) => s.classList.remove('iw-ziel'));
    z.sperreKlick = Date.now() + 400; // der Klick nach dem Loslassen öffnet nicht die Details
    if (!abbrechen && zz.ziel && zz.ziel !== zz.von) verschieben(zz.id, zz.ziel);
  }
  document.addEventListener('pointerup', (ev) => ziehenBeenden(ev, false));
  document.addEventListener('pointercancel', (ev) => ziehenBeenden(ev, true));
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && z.ziehen && z.ziehen.aktiv) { ev.stopPropagation(); ziehenBeenden(null, true); } }, true);
  // Touch am Griff: Seite darf dabei nicht scrollen
  inhalt.addEventListener('touchmove', (ev) => { if (z.ziehen && z.ziehen.aktiv) ev.preventDefault(); }, { passive: false });

  // ---------- Auffrischen ----------
  window.addEventListener('mo:ideen', () => { if (sichtbar() && !z.ziehen && !$('#dialog').open) laden(); });
  document.addEventListener('studio:ansicht', themaAnwenden);

  Studio.ansichtRegistrieren('ideen', {
    zeichnen() { return zeichnen(); },
    klick,
    geoeffnet() { z.wand = z.wand || null; laden(); }
  });

  return { laden, get zustand() { return z; }, verschieben };
})();
window.Ideenwand = Ideenwand;
