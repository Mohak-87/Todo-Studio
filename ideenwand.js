/* Todo Studio – Ideen-Wand (Dock „Ideen“). Gestaltung nach dem Plan 12/2026:
   - dunkel wie das übrige Studio, nur Studio-Farbvariablen, keine eigene Theme-Logik (web/thema.js gilt);
   - Karten zeigen nur, was zur Entscheidung nötig ist (Titel, Projekt, Wirkung/Aufwand, ein Status);
   - Handeln im Detail-Blatt (Handy: von unten, Laptop: Seitenblatt); am Laptop zusätzlich eine Primäraktion je Spalte,
     ⋮-Menü, Ziehen am Griff und Alt + ← / →; am Handy eine Spalte zur Zeit mit Reitern, Wischen und Langdruck;
   - „Stand unklar“ als Chip je Spalte und Filter „Stand klären“ mit Bestätigen und Rückgängig.
   Daten kommen von der Zentrale (/api/ideen…); ohne Zentrale zeigt die Wand die Ideen aus Google nur an.
   Anzeige-Regeln ohne DOM: web/ideenansicht.js. Ziehen: web/brettziehen.js. */
'use strict';

const Ideenwand = (() => {
  const L = window.IdeenLogik;
  const A = window.IdeenAnsicht;
  const { esc, toast } = Studio;
  const $ = (s) => document.querySelector(s);
  const schmal = window.matchMedia ? matchMedia('(max-width: 860px)') : { matches: false };
  const z = {
    wand: null, laedt: false, fehler: '', ansicht: 'kanban', filter: { projekt: '', quelle: '', suche: '' },
    aus: { projekt: '', sortieren: false },            // Werkzeuge der Spalte „Ausarbeiten“
    klaeren: false, archivOffen: false, filterOffen: false, aktiveSpalte: 'bereit',
    ohneZentrale: null, ansage: '', meldung: null,
    matrixSortieren: false                             // Matrix: Karten je Feld nach Bewertung (höchste zuerst)
  };
  try { const a = localStorage.getItem('studio.ideenAnsicht'); z.ansicht = ['matrix', 'reife'].includes(a) ? a : 'kanban'; } catch (e) { /* egal */ }
  const handy = () => schmal.matches;

  // ---------- Symbole (Lucide, ISC-Lizenz, als Pfade eingebettet) ----------
  const PFADE = {
    kreisFrage: '<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><path d="M12 17h.01"/>',
    kreisHaken: '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>',
    uhr: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
    fahne: '<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><path d="M4 22v-7"/>',
    schluessel: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>',
    warnung: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
    etikett: '<path d="M12.59 2.59A2 2 0 0 0 11.17 2H4a2 2 0 0 0-2 2v7.17a2 2 0 0 0 .59 1.42l8.7 8.7a2.43 2.43 0 0 0 3.42 0l6.58-6.58a2.43 2.43 0 0 0 0-3.42z"/><circle cx="7.5" cy="7.5" r=".5" fill="currentColor"/>',
    stapel: '<path d="m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z"/><path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65"/><path d="m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65"/>',
    punkte: '<circle cx="12" cy="12" r="1"/><circle cx="12" cy="5" r="1"/><circle cx="12" cy="19" r="1"/>',
    griff: '<circle cx="9" cy="12" r="1"/><circle cx="9" cy="5" r="1"/><circle cx="9" cy="19" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="15" cy="5" r="1"/><circle cx="15" cy="19" r="1"/>',
    hammer: '<path d="m15 12-8.5 8.5c-.83.83-2.17.83-3 0 0 0 0 0 0 0a2.12 2.12 0 0 1 0-3L12 9"/><path d="M17.64 15 22 10.64"/><path d="m20.91 11.7-1.25-1.25c-.6-.6-.93-1.4-.93-2.25v-.86L16.01 4.6a5.56 5.56 0 0 0-3.94-1.64H9l.92.82A6.18 6.18 0 0 1 12 8.4v1.56l2 2h2.47l2.26 1.91"/>',
    aufgabe: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="m9 12 2 2 4-4"/>',
    team: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    verschieben: '<path d="m16 3 4 4-4 4"/><path d="M20 7H4"/><path d="m8 21-4-4 4-4"/><path d="M4 17h16"/>',
    pfeilRechts: '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>',
    archiv: '<rect width="20" height="5" x="2" y="3" rx="1"/><path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8"/><path d="M10 12h4"/>',
    haken: '<path d="M20 6 9 17l-5-5"/>',
    plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
    neu: '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
    filter: '<path d="M10 20a1 1 0 0 0 .55.89l2 1A1 1 0 0 0 14 21v-7a2 2 0 0 1 .52-1.34L21.74 4.67A1 1 0 0 0 21 3H3a1 1 0 0 0-.74 1.67l7.22 7.99A2 2 0 0 1 10 14z"/>',
    sortieren: '<path d="m3 16 4 4 4-4"/><path d="M7 20V4"/><path d="M11 4h10"/><path d="M11 8h7"/><path d="M11 12h4"/>',
    zu: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
    auf: '<path d="m6 9 6 6 6-6"/>',
    rueck: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
    suche: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
    loeschen: '<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>'
  };
  const ico = (n, k = '') => `<svg class="iwn-ico${k ? ' ' + k : ''}" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${PFADE[n] || PFADE.etikett}</svg>`;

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

  // ---------- Laden ----------
  async function laden() {
    if (z.laedt) return;
    z.laedt = true; z.fehler = '';
    try {
      if (zentraleBereit()) { z.wand = await zentrale('GET', '/api/ideen'); z.ohneZentrale = null; }
      else {
        // Ohne Zentrale: nur die Ideen aus Google anzeigen (ohne Bearbeitung)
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
  const PRIMAER = {
    funke: { was: 'verschieben', ziel: 'ausarbeiten', text: 'Ausarbeiten', icon: 'pfeilRechts' },
    ausarbeiten: { was: 'team', text: 'Team ansetzen', icon: 'team' },
    bereit: { was: 'bauen', text: 'Bauen', icon: 'hammer' },
    umgesetzt: { was: 'verschieben', ziel: 'archiv', text: 'Archivieren', icon: 'archiv' }
  };
  // ---------- Reifegrad und Bewertung (SEA L2/L3; per Schalter in der Zentrale abschaltbar) ----------
  const fn = (was) => !z.wand || !z.wand.funktionen || z.wand.funktionen[was] !== false;
  const reifegrade = () => (z.wand && z.wand.reifegrade) || L.REIFEGRADE;
  const kriterien = () => (z.wand && z.wand.kriterien) || L.KRITERIEN;
  function reifeVon(k) { return fn('reife') ? reifegrade().find((r) => r.id === L.reifeNormal(k.reife)) || null : null; }
  /** Bewertung der Karte: von der Zentrale gerechnet, sonst (Demo) hier mit denselben Gewichten. */
  function punkteVon(k) {
    if (!fn('bewertung')) return null;
    const p = k.punkte || L.bewertung(k, (z.wand && z.wand.gewichte) || L.STANDARD_GEWICHTE);
    return p && p.wert !== null && p.wert !== undefined ? p : null;
  }
  function punkteLang(p) { return `Bewertung ${p.wert} von 100${p.vollstaendig ? '' : `, unvollständig (${p.vorhanden} von ${p.gesamt} Kriterien)`}`; }
  /** Kleine Anzeigen für die Meta-Zeile: Stufe und Bewertung. lang: „unvollständig“ auch als Text. */
  function reifePunkteHtml(k, lang) {
    const r = reifeVon(k), p = punkteVon(k);
    let h = '';
    if (r) h += `<span class="iwn-reife-chip" data-reife="${esc(r.id)}" data-angabe="reife" title="Reifegrad: ${esc(r.name)}"><span class="unsichtbar">Reifegrad </span>${esc(r.kurz || r.name)}</span>`;
    if (p) h += `<span class="iwn-wertchip${p.vollstaendig ? '' : ' unvollstaendig'}" data-angabe="bewertung" title="${esc(punkteLang(p))}"><span aria-hidden="true">${p.wert}${p.vollstaendig ? '' : lang ? ' · unvollständig' : '*'}</span><span class="unsichtbar">${esc(punkteLang(p))}</span></span>`;
    return h;
  }

  /** Handy: höchstens 4 Angaben je Karte – Stufe und Bewertung teilen sich dort den Platz von W·A (W·A bleibt in Matrix und Detail). */
  function handyAngabe(k, wa) {
    const r = reifeVon(k), p = punkteVon(k);
    if (!r && !p) return wa;
    const lang = [r ? 'Reifegrad ' + r.name : '', p ? punkteLang(p) : '', A.waLang(k)].filter(Boolean).join(', ');
    return `<span class="iwn-handy-angabe" data-angabe="reife"><span aria-hidden="true">${r ? `<span class="iwn-reife-chip">${esc(r.kurz || r.name)}</span>` : ''}${p ? `<span class="iwn-wertchip${p.vollstaendig ? '' : ' unvollstaendig'}">${p.wert}${p.vollstaendig ? '' : '*'}</span>` : ''}</span><span class="unsichtbar">${esc(lang)}</span></span>`;
  }

  function karte(id) { return z.wand && z.wand.karten.find((k) => k.id === id); }
  function datum(iso) { if (!iso) return ''; const d = new Date(iso.length === 10 ? iso + 'T12:00:00' : iso); return isNaN(d) ? iso : d.toLocaleDateString('de-DE', { day: 'numeric', month: 'short', year: 'numeric' }); }
  function gefiltert() { return z.wand ? L.filtern(z.wand.karten, z.filter) : []; }

  /** Karten je Spalte nach allen Filtern (ohne „Stand klären“); Ausarbeiten zusätzlich mit eigenem Projektfilter/Sortierung. */
  function spaltenKarten() {
    const liste = gefiltert();
    const r = {};
    for (const s of L.SPALTEN) {
      let kk = liste.filter((k) => k.spalte === s.id);
      if (s.id === 'ausarbeiten') {
        if (z.aus.projekt) kk = kk.filter((k) => (z.aus.projekt === '-' ? !k.projekt : k.projekt === z.aus.projekt));
        if (z.aus.sortieren) kk = A.nachVerhaeltnis(kk);
      }
      r[s.id] = kk;
    }
    return r;
  }
  function sichtbareKarten(jeSpalte, id) { return z.klaeren ? jeSpalte[id].filter(A.istUnklar) : jeSpalte[id]; }

  // ---------- Bausteine der Karte ----------
  function statusHtml(sym) {
    if (!sym) return '';
    const lang = sym.sammel ? `${sym.text}: ${sym.liste.join(', ')}` : sym.text;
    return `<span class="iwn-status${sym.sammel ? ' sammel' : ''}" data-icon="${sym.icon}" role="img" aria-label="${esc(lang)}" title="${esc(lang)}">${ico(sym.icon)}${sym.sammel ? `<b aria-hidden="true">${sym.anzahl}</b>` : ''}</span>`;
  }
  function markenHtml(marken, klasse = '') {
    return `<ul class="iwn-marken ${klasse}" aria-label="Markierungen">${marken.map((m) => `<li class="iwn-marke m-${esc(m.icon)}">${ico(m.icon)}<span>${esc(m.text)}</span></li>`).join('')}</ul>`;
  }
  function balkenHtml(k, mitProzent, zusatz = '') {
    const ohne = k.wert === null || k.wert === undefined;
    const balken = ohne
      ? `<span class="iwn-balken" role="img" aria-label="Fortschritt: noch kein Wert"><span style="width:0"></span></span>`
      : `<span class="iwn-balken" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${k.wert}" aria-label="Fortschritt ${k.wert} Prozent"><span style="width:${k.wert}%"></span></span>`;
    return `<div class="iwn-fortschritt${k.wert === 100 ? ' voll' : ''}${ohne ? ' ohne' : ''}" data-angabe="status">${balken}${mitProzent ? `<span class="iwn-prozent">${ohne ? '– %' : k.wert + ' %'}</span>` : ''}${zusatz}</div>`;
  }

  function karteHtml(k, ctx) {
    const h = ctx.handy;
    const mitF = L.MIT_FORTSCHRITT.includes(k.spalte);
    const marken = A.sichtbareMarken(k, { unklarSymbol: ctx.unklarSymbol && !ctx.klaeren });
    const sym = A.statusSymbol(marken);
    const titelId = 'iwm-' + k.id;
    const projekt = k.projekt ? `<span class="iwn-projekt" data-angabe="projekt"><span class="unsichtbar">Projekt </span>${esc(k.projekt)}</span>` : '';
    const wa = `<span class="iwn-wa" data-angabe="wa"><span aria-hidden="true">${esc(A.waText(k))}</span><span class="unsichtbar">${esc(A.waLang(k))}</span></span>`;
    const quelle = h ? '' : `<span class="iwn-quelle">${ico('etikett')}<span class="unsichtbar">Quelle </span>${esc(L.QUELLEN[k.quelle] || k.quelle)}</span>`;
    // Handy: höchstens ein Status-Symbol – in Bereit/Umgesetzt neben dem Balken, sonst in der Meta-Zeile.
    // Laptop: alle Markierungen mit Symbol und Text; „Stand unklar“ nur als dezentes Symbol in der Meta-Zeile.
    const unklarMarke = marken.find((m) => m.id === A.UNKLAR);
    const laptopMarken = marken.filter((m) => m !== unklarMarke);
    const symMeta = h ? (sym && !mitF ? `<span data-angabe="status">${statusHtml(sym)}</span>` : '') : (unklarMarke ? statusHtml(Object.assign({ sammel: false }, unklarMarke)) : '');
    const p = PRIMAER[k.spalte];
    return `<li class="iwn-karte${A.istUnklar(k) ? ' unklar' : ''}" data-id="${esc(k.id)}" data-spalte="${k.spalte}">
      ${h ? '' : `<span class="iwn-griff" data-griff aria-hidden="true" title="Zum Verschieben ziehen">${ico('griff')}</span>`}
      <div class="iwn-k">
        <button type="button" class="iwn-titel" data-aktion="iw-oeffnen" data-id="${esc(k.id)}" data-angabe="titel" aria-describedby="${esc(titelId)}">${esc(k.titel)}</button>
        <div class="iwn-meta" id="${esc(titelId)}"><span class="unsichtbar">Spalte ${esc(SPALTE[k.spalte].name)}. </span>${projekt}${h ? handyAngabe(k, wa) : wa + reifePunkteHtml(k, false)}${symMeta}${quelle}</div>
        ${!h && laptopMarken.length ? markenHtml(laptopMarken) : ''}
        ${mitF ? balkenHtml(k, !h, h && sym ? statusHtml(sym) : '') : ''}
        ${ctx.klaeren && A.istUnklar(k) ? `<button type="button" class="knopf iwn-bestaetigen" data-aktion="iw-schnell-bestaetigen" data-id="${esc(k.id)}">${ico('haken')}Stand bestätigen</button>` : ''}
        ${!h && !ctx.klaeren && p ? `<button type="button" class="knopf klein iwn-primaer" data-aktion="iw-primaer" data-id="${esc(k.id)}">${ico(p.icon)}${esc(p.text)}</button>` : ''}
      </div>
      ${h ? '' : `<button type="button" class="iwn-menue-knopf" data-aktion="iw-menue" data-id="${esc(k.id)}" aria-haspopup="menu" aria-expanded="false" aria-label="Weitere Aktionen für „${esc(k.titel)}“">${ico('punkte')}</button>`}
    </li>`;
  }

  // ---------- Darstellung ----------
  function zeichnen() {
    if (!zentraleBereit()) {
      if (z.ohneZentrale === null && !z.laedt) laden();
      const h = '<div class="iwn"><p class="hinweis-zeile">Die Ideen-Wand braucht die Zentrale (⚙ Einstellungen). Bis dahin sehen Sie Ihre Ideen aus Google nur als Liste.</p>';
      if (!z.ohneZentrale) return h + '<p class="laden">Einen Moment …</p></div>';
      if (!z.ohneZentrale.length) return h + '<p class="leer">Noch keine Ideen gespeichert.</p></div>';
      return h + '<ul class="iwn-liste-einfach">' + z.ohneZentrale.map((k) => `<li><b>${esc(k.titel)}</b>${k.text !== k.titel ? `<p>${esc(k.text.slice(0, 400))}${k.text.length > 400 ? ' …' : ''}</p>` : ''}</li>`).join('') + '</ul></div>';
    }
    if (!z.wand) {
      if (!z.laedt) laden();
      return `<div class="iwn">${z.fehler ? `<p class="hinweis-zeile">${esc(z.fehler)} <button class="knopf klein" data-aktion="iw-neu-laden">Erneut versuchen</button></p>` : '<p class="laden">Einen Moment, ich hole die Ideen-Wand …</p>'}</div>`;
    }
    const h = handy();
    if (z.ansicht === 'reife' && !fn('reife')) z.ansicht = 'kanban';
    return `<div class="iwn" data-ansicht="${z.ansicht}" data-geraet="${h ? 'handy' : 'laptop'}"${z.klaeren ? ' data-klaeren' : ''}>
      <div class="iwn-kopf" role="toolbar" aria-label="Ideen-Wand">
        <div class="iwn-umschalter" role="group" aria-label="Ansicht">
          <button type="button" class="iwn-seg ${z.ansicht === 'kanban' ? 'aktiv' : ''}" data-aktion="iw-ansicht" data-wert="kanban" aria-pressed="${z.ansicht === 'kanban'}">Wand</button>
          <button type="button" class="iwn-seg ${z.ansicht === 'matrix' ? 'aktiv' : ''}" data-aktion="iw-ansicht" data-wert="matrix" aria-pressed="${z.ansicht === 'matrix'}">Matrix</button>
          ${fn('reife') ? `<button type="button" class="iwn-seg ${z.ansicht === 'reife' ? 'aktiv' : ''}" data-aktion="iw-ansicht" data-wert="reife" aria-pressed="${z.ansicht === 'reife'}">Reife</button>` : ''}
        </div>
        <span id="iwKlaerenFilter">${klaerenFilterHtml()}</span>
        ${h ? '' : filterFelderHtml()}
        <span class="iwn-kopf-rechts">
          ${h ? '' : `<button type="button" class="knopf klein haupt-knopf iwn-funke-knopf" data-aktion="iw-plus">${ico('plus')}Funke</button>`}
          <button type="button" class="iwn-icon-knopf" data-aktion="iw-kopfmenue" aria-haspopup="menu" aria-expanded="false" aria-label="Weitere Funktionen der Ideen-Wand">${ico('punkte')}</button>
        </span>
      </div>
      ${h && z.filterOffen ? `<div class="iwn-filterfeld" role="search">${filterFelderHtml()}<button type="button" class="knopf klein" data-aktion="iw-filter-zu">Fertig</button></div>` : ''}
      ${h && !z.filterOffen ? filterHinweisHtml() : ''}
      <div id="iwBrett">${brettHtml()}</div>
      ${h ? `<button type="button" class="iwn-fab" data-aktion="iw-plus" aria-label="Neuer Funke">${ico('plus')}<span>Funke</span></button>` : ''}
      <div id="iwMeldung">${meldungHtml()}</div>
      <p class="unsichtbar" id="iwAnsage" aria-live="assertive">${esc(z.ansage)}</p>
    </div>`;
  }

  function klaerenFilterHtml() {
    const { gesamt } = A.unklarZahlen(spaltenKarten());
    if (!gesamt && !z.klaeren) return '';
    return `<button type="button" class="iwn-filterknopf${z.klaeren ? ' aktiv' : ''}" data-aktion="iw-klaeren" aria-pressed="${z.klaeren}">${ico(z.klaeren ? 'haken' : 'kreisFrage')}<span>Stand klären</span><b class="iwn-anzahl" aria-label="${gesamt} Karten">${gesamt}</b></button>`;
  }

  function filterFelderHtml() {
    const w = z.wand;
    const projektOpt = ['<option value="">Alle Projekte</option>', `<option value="-" ${z.filter.projekt === '-' ? 'selected' : ''}>Ohne Projekt</option>`].concat(w.projekte.map((p) => `<option value="${esc(p)}" ${z.filter.projekt === p ? 'selected' : ''}>${esc(p)}</option>`));
    const quelleOpt = ['<option value="">Alle Quellen</option>'].concat(Object.entries(w.quellen).map(([id, n]) => `<option value="${esc(id)}" ${z.filter.quelle === id ? 'selected' : ''}>${esc(n)}</option>`));
    return `<label class="iwn-suche">${ico('suche')}<span class="unsichtbar">Suchen</span><input type="search" id="iwSuche" placeholder="Suchen …" value="${esc(z.filter.suche)}" autocomplete="off"></label>
      <label class="iwn-auswahl"><span class="unsichtbar">Projekt</span><select id="iwProjekt">${projektOpt.join('')}</select></label>
      <label class="iwn-auswahl"><span class="unsichtbar">Quelle</span><select id="iwQuelle">${quelleOpt.join('')}</select></label>`;
  }
  function filterHinweisHtml() {
    const teile = [];
    if (z.filter.suche) teile.push(`„${esc(z.filter.suche)}“`);
    if (z.filter.projekt) teile.push(z.filter.projekt === '-' ? 'ohne Projekt' : esc(z.filter.projekt));
    if (z.filter.quelle) teile.push(esc(L.QUELLEN[z.filter.quelle] || z.filter.quelle));
    if (!teile.length) return '';
    return `<p class="iwn-filterhinweis">${ico('filter')}<span>Filter: ${teile.join(' · ')}</span><button type="button" class="iwn-textknopf" data-aktion="iw-filter-weg">Zurücksetzen</button></p>`;
  }
  function meldungHtml() {
    const m = z.meldung;
    if (!m) return '';
    return `<div class="iwn-meldung" role="status"><span>${esc(m.text)}</span>${m.rueck ? `<button type="button" class="iwn-meldung-knopf" data-aktion="iw-rueckgaengig">${ico('rueck')}Rückgängig</button>` : ''}</div>`;
  }

  function brettHtml() { return z.ansicht === 'matrix' ? matrixHtml() : z.ansicht === 'reife' ? reifeHtml() : kanbanHtml(); }

  /** Kompakter Eintrag (Matrix und Reife): Titel, Projekt, W/A, Stufe und Bewertung, Spalte. ohneReife: nur die Bewertung. */
  function miniHtml(k, { ohneReife = false } = {}) {
    const p = punkteVon(k);
    const angaben = ohneReife
      ? (p ? `<span class="iwn-wertchip${p.vollstaendig ? '' : ' unvollstaendig'}" title="${esc(punkteLang(p))}"><span aria-hidden="true">${p.wert}${p.vollstaendig ? '' : ' · unvollständig'}</span><span class="unsichtbar">${esc(punkteLang(p))}</span></span>` : '')
      : reifePunkteHtml(k, true);
    return `<li><button type="button" class="iwn-mini" data-aktion="iw-oeffnen" data-id="${esc(k.id)}"><span class="iwn-mini-titel">${esc(k.titel)}</span>
      <span class="iwn-meta">${k.projekt ? `<span class="iwn-projekt">${esc(k.projekt)}</span>` : ''}<span class="iwn-wa"><span aria-hidden="true">${esc(A.waText(k))}</span><span class="unsichtbar">${esc(A.waLang(k))}</span></span>${angaben}<span class="iwn-quelle">${esc(SPALTE[k.spalte].name)}</span></span></button></li>`;
  }

  /** Ansicht „Reife“: Karten (ohne Archiv) nach geschäftlichem Reifegrad gruppiert, je Stufe nach Bewertung. */
  function reifeHtml() {
    const liste = gefiltert().filter((k) => k.spalte !== 'archiv');
    const je = L.nachReife(liste);
    const g = (z.wand && z.wand.gewichte) || L.STANDARD_GEWICHTE;
    const sortiert = (kk) => (fn('bewertung') ? L.nachBewertung(kk, g) : kk);
    const stufe = (id, name, hilfe) => {
      const kk = sortiert(je[id] || []);
      return `<section class="iwn-reife-stufe${kk.length ? '' : ' leer'}" data-reife="${esc(id)}" aria-labelledby="iwr2-${esc(id)}">
        <h3 id="iwr2-${esc(id)}">${esc(name)} <span class="iwn-zahl" aria-label="${kk.length} Karten">${kk.length}</span></h3>${hilfe ? `<p class="iwn-hilfe">${esc(hilfe)}</p>` : ''}
        <ul class="iwn-minis" role="list">${kk.map((k) => miniHtml(k, { ohneReife: true })).join('') || '<li class="iwn-leer">–</li>'}</ul></section>`;
    };
    return `<div class="iwn-reife" role="group" aria-label="Karten nach Reifegrad (ohne Archiv)">
      ${reifegrade().map((r, i) => stufe(r.id, `${i + 1}. ${r.name}`, '')).join('')}
    </div>
    ${je.offen.length ? `<div class="iwn-reife-offen">${stufe('offen', 'Noch nicht eingestuft', 'Reifegrad im Detail-Blatt setzen oder MO bitten, die Karte einzustufen.')}</div>` : ''}
    <p class="iwn-tipp">Die Stufe ist nur eine Einstufung und löst nichts aus.${fn('bewertung') ? ' Je Stufe nach Bewertung sortiert; „unvollständig“ = nicht alle Kriterien bewertet.' : ''}</p>`;
  }

  function kanbanHtml() {
    const h = handy();
    const je = spaltenKarten();
    const zahlen = A.unklarZahlen(je);
    const sichtbar = Object.fromEntries(L.SPALTEN.map((s) => [s.id, sichtbareKarten(je, s.id)]));
    const reiter = h ? `<div class="iwn-reiter" role="tablist" aria-label="Spalten">${L.SPALTEN.map((s) => {
      const an = s.id === z.aktiveSpalte;
      const punkt = s.id === 'funke' && je.funke.length > 0 && !z.klaeren;
      return `<button type="button" class="iwn-reiter-knopf${an ? ' aktiv' : ''}" role="tab" id="iwr-${s.id}" aria-selected="${an}" aria-controls="iws-${s.id}" data-aktion="iw-zu-spalte" data-spalte="${s.id}">${esc(s.name)} <span class="iwn-reiter-zahl">${sichtbar[s.id].length}</span>${punkt ? '<i class="iwn-hinweispunkt" aria-hidden="true"></i><span class="unsichtbar">, neue Funken</span>' : ''}</button>`;
    }).join('')}</div>` : '';
    let leiste = '';
    if (z.klaeren) {
      const n = alleSichtbarenUnklar(je).length;
      leiste = `<div class="iwn-klaerleiste" role="region" aria-label="Stand klären">
        <p>${ico('kreisFrage')}<span><b>Stand klären</b> · ${zahlen.gesamt} ${zahlen.gesamt === 1 ? 'Karte' : 'Karten'}${h ? ` · hier ${sichtbar[z.aktiveSpalte].length}` : ''}</span>
          <button type="button" class="iwn-textknopf" data-aktion="iw-klaeren">Fertig</button></p>
        ${n ? `<button type="button" class="knopf iwn-alle" data-aktion="iw-alle-bestaetigen">${ico('haken')}Alle sichtbaren bestätigen (${n})</button>` : ''}
      </div>`;
    }
    const spalten = L.SPALTEN.map((s) => {
      const kk = sichtbar[s.id];
      const nUnklar = zahlen.je[s.id];
      const archivZu = s.id === 'archiv' && !z.archivOffen && !z.klaeren;
      const chip = !z.klaeren && nUnklar > 0 ? `<button type="button" class="iwn-chip-klaeren" data-aktion="iw-klaeren" data-spalte="${s.id}">${ico('kreisFrage')}<span>${nUnklar} Stand unklar · Klären</span></button>` : '';
      const werkzeuge = s.id === 'ausarbeiten' && !z.klaeren ? ausarbeitenWerkzeuge() : '';
      const ctx = { handy: h, klaeren: z.klaeren, unklarSymbol: A.unklarSymbolErlaubt(je[s.id]) };
      const leer = z.klaeren ? 'Hier ist nichts zu klären.' : 'Keine Karten';
      return `<section class="iwn-spalte${archivZu ? ' zu' : ''}" id="iws-${s.id}" data-spalte="${s.id}" ${h ? `role="tabpanel" aria-labelledby="iwr-${s.id}"` : `aria-labelledby="iwk-${s.id}"`} title="${esc(s.hilfe)}">
        <header class="iwn-spalte-kopf"><h3 id="iwk-${s.id}">${esc(s.name)} <span class="iwn-zahl" aria-label="${kk.length} Karten">${kk.length}</span></h3>${chip}${werkzeuge}</header>
        ${s.id === 'archiv' && !z.klaeren ? `<button type="button" class="iwn-archiv-knopf" data-aktion="iw-archiv" aria-expanded="${!archivZu}" aria-controls="iwl-archiv">${ico('auf', archivZu ? '' : 'gedreht')}${archivZu ? `Archiv anzeigen` : 'Archiv einklappen'}</button>` : ''}
        <ul class="iwn-karten" id="iwl-${s.id}" role="list" data-spalte="${s.id}"${archivZu ? ' hidden' : ''}>${kk.map((k) => karteHtml(k, ctx)).join('') || `<li class="iwn-leer">${leer}</li>`}</ul>
      </section>`;
    }).join('');
    return `${reiter}${leiste}<div class="iwn-brett" id="iwBrettScroll">${spalten}</div>
      ${h ? '' : '<p class="iwn-tipp">Ziehen am Griff oder an der Karte, „⋮“ für das Menü, Alt + ← / → auf einer Karte verschiebt sie.</p>'}`;
  }

  function ausarbeitenWerkzeuge() {
    const opt = ['<option value="">Alle Projekte</option>', `<option value="-" ${z.aus.projekt === '-' ? 'selected' : ''}>Ohne Projekt</option>`]
      .concat(z.wand.projekte.map((p) => `<option value="${esc(p)}" ${z.aus.projekt === p ? 'selected' : ''}>${esc(p)}</option>`));
    return `<div class="iwn-werkzeuge" role="group" aria-label="Ausarbeiten filtern und sortieren">
      <label class="iwn-auswahl klein">${ico('filter')}<span class="unsichtbar">Projekt in Ausarbeiten</span><select id="iwAusProjekt">${opt.join('')}</select></label>
      <button type="button" class="iwn-umschaltknopf${z.aus.sortieren ? ' aktiv' : ''}" data-aktion="iw-sortieren" aria-pressed="${z.aus.sortieren}">${ico(z.aus.sortieren ? 'haken' : 'sortieren')}<span>Wirkung ÷ Aufwand</span></button>
    </div>`;
  }

  function alleSichtbarenUnklar(je) {
    const jeS = je || spaltenKarten();
    if (handy()) return jeS[z.aktiveSpalte].filter(A.istUnklar);
    return L.SPALTEN.flatMap((s) => jeS[s.id].filter(A.istUnklar));
  }

  function matrixHtml() {
    const liste = gefiltert().filter((k) => k.spalte !== 'archiv');
    const h = handy();
    const kz = A.kuerzel(liste);
    const punkt = (k) => `<li><button type="button" class="iwn-punkt" data-aktion="iw-oeffnen" data-id="${esc(k.id)}" aria-label="${esc(k.titel)} – ${esc(SPALTE[k.spalte].name)}, ${esc(A.waLang(k))}${punkteVon(k) ? ', ' + esc(punkteLang(punkteVon(k))) : ''}" title="${esc(k.titel)}${punkteVon(k) ? ' · ' + punkteVon(k).wert : ''}">${esc(kz[k.id])}</button></li>`;
    const mini = (k) => miniHtml(k);
    const eintrag = h ? punkt : mini;
    const sortieren = fn('bewertung') && z.matrixSortieren;
    const reihe = (kk) => (sortieren ? L.nachBewertung(kk, (z.wand && z.wand.gewichte) || L.STANDARD_GEWICHTE) : kk);
    const feld = (q) => {
      const kk = reihe(liste.filter((k) => L.quadrant(k) === q));
      return `<section class="iwn-quadrant q-${q}" aria-labelledby="iwq-${q}"><h3 id="iwq-${q}">${esc(L.QUADRANTEN[q].name)} <span class="iwn-zahl">${kk.length}</span></h3><p class="iwn-hilfe">${esc(L.QUADRANTEN[q].hilfe)}</p>
        <ul class="${h ? 'iwn-punkte' : 'iwn-minis'}" role="list">${kk.map(eintrag).join('') || '<li class="iwn-leer">–</li>'}</ul></section>`;
    };
    const offen = reihe(liste.filter((k) => L.quadrant(k) === 'offen'));
    const werkzeug = fn('bewertung') ? `<div class="iwn-werkzeuge iwn-matrix-werkzeuge" role="group" aria-label="Matrix sortieren">
      <button type="button" class="iwn-umschaltknopf${sortieren ? ' aktiv' : ''}" data-aktion="iw-matrix-sortieren" aria-pressed="${sortieren}">${ico(sortieren ? 'haken' : 'sortieren')}<span>Nach Bewertung</span></button></div>` : '';
    const legende = h && liste.length ? `<details class="iwn-legende"><summary>Kürzel erklärt (${liste.length})</summary><dl>${liste.map((k) => `<div><dt>${esc(kz[k.id])}</dt><dd>${esc(k.titel)}${punkteVon(k) ? ` <span class="iwn-wertchip${punkteVon(k).vollstaendig ? '' : ' unvollstaendig'}">${punkteVon(k).wert}${punkteVon(k).vollstaendig ? '' : ' · unvollständig'}</span>` : ''}</dd></div>`).join('')}</dl></details>` : '';
    return `${werkzeug}<div class="iwn-matrix" role="group" aria-label="Matrix Wirkung gegen Aufwand (ohne Archiv)">
      <div class="iwn-achse y" aria-hidden="true"><span>Wirkung hoch ↑</span><span>Wirkung niedrig</span></div>
      <div class="iwn-felder">${feld('treffer')}${feld('wuerfe')}${feld('nebenbei')}${feld('lieberNicht')}</div>
      <div class="iwn-achse x" aria-hidden="true"><span>Aufwand niedrig (1–2)</span><span>Aufwand hoch (3–5) →</span></div>
    </div>
    ${offen.length ? `<section class="iwn-offen" aria-labelledby="iwq-offen"><h3 id="iwq-offen">${esc(L.QUADRANTEN.offen.name)} <span class="iwn-zahl">${offen.length}</span></h3><p class="iwn-hilfe">Wirkung oder Aufwand fehlt</p><ul class="${h ? 'iwn-punkte' : 'iwn-minis'}" role="list">${offen.map(eintrag).join('')}</ul></section>` : ''}
    ${legende}`;
  }

  // ---------- Neuzeichnen mit Scroll- und Fokus-Stand (Studio ruft merken/wiederherstellen) ----------
  function merken() {
    const s = $('#iwBrettScroll');
    const oben = {};
    document.querySelectorAll('.iwn-karten').forEach((u) => { oben[u.dataset.spalte] = u.scrollTop; });
    const a = document.activeElement;
    let fokus = null;
    if (a && a.id && a.closest && a.closest('.iwn')) fokus = { id: a.id, start: a.selectionStart, ende: a.selectionEnd };
    else if (a && a.closest && a.closest('.iwn-karte') && a.classList.contains('iwn-titel')) fokus = { karte: a.closest('.iwn-karte').dataset.id };
    const menue = pop ? { id: pop.knopf.dataset.id || '', kopf: pop.knopf.dataset.aktion === 'iw-kopfmenue' } : null;
    return { links: s ? s.scrollLeft : 0, oben, fokus, brettOben: $('#iwBrett') ? $('#iwBrett').scrollTop : 0, menue };
  }
  function wiederherstellen(m) {
    const s = $('#iwBrettScroll');
    if (s) {
      if (handy()) s.scrollLeft = L.SPALTEN_IDS.indexOf(z.aktiveSpalte) * s.clientWidth;
      else s.scrollLeft = m ? m.links : 0;
    }
    const b = $('#iwBrett'); if (b && m) b.scrollTop = m.brettOben;
    if (m) document.querySelectorAll('.iwn-karten').forEach((u) => { if (m.oben[u.dataset.spalte]) u.scrollTop = m.oben[u.dataset.spalte]; });
    reiterZeigen(false);
    // Ein offenes Menü überlebt das Neuzeichnen (z. B. neue Daten im Hintergrund)
    if (m && m.menue) {
      const k = m.menue.kopf ? $('[data-aktion="iw-kopfmenue"]') : document.querySelector(`.iwn-karte[data-id="${CSS.escape(m.menue.id)}"] [data-aktion="iw-menue"]`);
      if (k) { if (m.menue.kopf) kopfMenue(k); else kartenMenue(m.menue.id, k); return; }
    }
    if (m && m.fokus) {
      const e = m.fokus.id ? document.getElementById(m.fokus.id) : document.querySelector(`.iwn-karte[data-id="${CSS.escape(m.fokus.karte)}"] .iwn-titel`);
      if (e) { e.focus({ preventScroll: true }); if (m.fokus.id && e.setSelectionRange && m.fokus.start != null) try { e.setSelectionRange(m.fokus.start, m.fokus.ende); } catch (err) { /* egal */ } }
    }
  }
  function neuZeichnen() { if (sichtbar()) Studio.zeichnen(); }
  /** Beim Tippen in der Suche nur Brett und Zähler tauschen (das Suchfeld bleibt, wie es ist). */
  function brettAktualisieren() {
    if (!sichtbar()) return;
    if (document.activeElement && document.activeElement.id === 'iwSuche' && $('#iwBrett')) {
      const m = merken();
      $('#iwBrett').innerHTML = brettHtml();
      const k = $('#iwKlaerenFilter'); if (k) k.innerHTML = klaerenFilterHtml();
      wiederherstellen(Object.assign(m, { fokus: null }));
      return;
    }
    neuZeichnen();
  }
  function ansagen(text) { z.ansage = text; const a = $('#iwAnsage'); if (a) { a.textContent = ''; setTimeout(() => { a.textContent = text; }, 30); } }

  // ---------- Reiter (Handy) ----------
  function reiterZeigen(sanft) {
    const leiste = document.querySelector('.iwn-reiter');
    if (!leiste) return;
    leiste.querySelectorAll('.iwn-reiter-knopf').forEach((r) => { const an = r.dataset.spalte === z.aktiveSpalte; r.classList.toggle('aktiv', an); r.setAttribute('aria-selected', String(an)); });
    const r = leiste.querySelector('.iwn-reiter-knopf.aktiv');
    if (!r) return;
    // nur so weit rollen, dass der aktive Reiter samt etwas Nachbar sichtbar ist (Funke bleibt beim Start sichtbar)
    const rand = 28, l = r.offsetLeft - leiste.offsetLeft, re = l + r.offsetWidth;
    let ziel = leiste.scrollLeft;
    if (l - rand < ziel) ziel = Math.max(0, l - rand);
    else if (re + rand > ziel + leiste.clientWidth) ziel = re + rand - leiste.clientWidth;
    if (ziel !== leiste.scrollLeft) leiste.scrollTo({ left: ziel, behavior: sanft ? 'smooth' : 'auto' });
  }
  function zuSpalte(id, sanft = true) {
    if (!SPALTE[id]) return;
    z.aktiveSpalte = id;
    const s = $('#iwBrettScroll');
    if (s && handy()) s.scrollTo({ left: L.SPALTEN_IDS.indexOf(id) * s.clientWidth, behavior: sanft ? 'smooth' : 'auto' });
    else { const sp = document.getElementById('iws-' + id); if (sp) sp.scrollIntoView({ behavior: sanft ? 'smooth' : 'auto', inline: 'start', block: 'nearest' }); }
    reiterZeigen(sanft);
  }

  // ---------- Meldung mit „Rückgängig“ ----------
  let meldungTimer = 0;
  function melden(text, rueck) {
    clearTimeout(meldungTimer);
    z.meldung = { text, rueck: rueck || null };
    const m = $('#iwMeldung'); if (m) m.innerHTML = meldungHtml();
    meldungTimer = setTimeout(() => { z.meldung = null; const e = $('#iwMeldung'); if (e) e.innerHTML = ''; }, 10000);
  }

  // ---------- Aktionen ----------
  async function senden(was, body, erfolg, { still = false } = {}) {
    try {
      const r = await zentrale('POST', '/api/ideen/' + was, body);
      if (r && r.wand) z.wand = r.wand;
      if (erfolg) toast(typeof erfolg === 'function' ? erfolg(r && r.ergebnis) : erfolg);
      if (sichtbar() && !still) brettAktualisieren();
      return r ? (r.ergebnis || true) : null;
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
    if (spalte === 'archiv') z.archivOffen = z.archivOffen || false;
    brettAktualisieren();
    ansagen(`„${k.titel}“ nach ${SPALTE[spalte].name} verschoben.`);
    await senden('verschieben', { id, spalte });
    if (fokus) { const b = document.querySelector(`.iwn-karte[data-id="${CSS.escape(id)}"] .iwn-titel`); if (b) b.focus(); }
    return alt;
  }

  function spaltenAuswahl(name, aktuell) {
    return `<fieldset class="iwn-wahl"><legend>${esc(name)}</legend>${L.SPALTEN.map((s) => `<label><input type="radio" name="spalte" value="${s.id}" ${s.id === aktuell ? 'checked' : ''}> ${esc(s.name)}${s.id === aktuell ? ' <small>(jetzt)</small>' : ''}</label>`).join('')}</fieldset>`;
  }

  /** „Verschieben nach …“ – Auswahl der Spalte (aus dem Detail-Blatt, nach Langdruck oder per Menü). */
  async function verschiebenDialog(id) {
    const k = karte(id);
    if (!k) return;
    $('#dialog').classList.add('iwn-blatt', 'iwn-klein');
    const r = await Studio.dialogOeffnen(`<div class="iwn-wahl-dialog"><h2>Verschieben nach …</h2><p class="leise">${esc(k.titel)}</p>
      ${spaltenAuswahl('Spalte', k.spalte)}
      <div class="knopf-reihe iwn-fussreihe">
        <button class="knopf" value="abbrechen" formnovalidate>Abbrechen</button>
        <button class="knopf haupt-knopf" value="verschieben">Verschieben</button></div></div>`);
    $('#dialog').classList.remove('iwn-blatt', 'iwn-klein');
    if (r.wert === 'verschieben' && r.daten.spalte) await verschieben(id, r.daten.spalte, { fokus: !handy() });
  }

  function prozentFeld(wert) {
    const ohne = wert === null || wert === undefined;
    return `<div class="iwn-regler"><label class="feld"><span>Fortschritt von Hand: <output id="iwProzentAnzeige">${ohne ? 'kein Wert' : wert + ' %'}</output></span>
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

  /** Ausführlich bestätigen (aus dem Detail-Blatt): Spalte und Prozent prüfen. */
  async function bestaetigen(id) {
    const k = karte(id);
    if (!k) return;
    const info = k.projektInfo || {};
    $('#dialog').classList.add('iwn-blatt', 'iwn-klein');
    const warten = Studio.dialogOeffnen(`<div class="iwn-wahl-dialog"><h2>Stand bestätigen</h2><p class="leise"><b>${esc(k.titel)}</b>${info.beleg ? ' – ' + esc(info.beleg) : ''}</p>
      ${spaltenAuswahl('Spalte', k.spalte)}${prozentFeld(k.automatisch ? k.wert : k.fortschritt)}
      <p class="hilfe">Stimmt die Einordnung, genügt „Bestätigen“. Ihre Angaben bleiben auch beim nächsten Einlesen erhalten.</p>
      <div class="knopf-reihe iwn-fussreihe">
        <button class="knopf" value="abbrechen" formnovalidate>Abbrechen</button><button class="knopf haupt-knopf" value="ja">Bestätigen</button></div></div>`);
    reglerVerbinden();
    const r = await warten;
    $('#dialog').classList.remove('iwn-blatt', 'iwn-klein');
    if (r.wert !== 'ja') return;
    const vorher = { id, markierungen: k.markierungen.slice(), spalte: k.spalte, fortschritt: k.fortschritt };
    if (await senden('bestaetigen', { id, spalte: r.daten.spalte || k.spalte, fortschritt: r.daten.ohneWert === 'on' ? null : Number(r.daten.fortschritt) })) {
      melden('Stand bestätigt.', () => rueckgaengig([vorher]));
    }
  }

  /** Schnell bestätigen (Ansicht „Stand klären“): Spalte und Wert bleiben, nur „stand unklar“ fällt weg. */
  async function schnellBestaetigen(ids) {
    const vorher = ids.map((id) => karte(id)).filter(Boolean).map((k) => ({ id: k.id, markierungen: k.markierungen.slice() }));
    let ok = 0;
    for (const v of vorher) if (await senden('bestaetigen', { id: v.id }, '', { still: true })) ok++;
    brettAktualisieren();
    if (ok) {
      melden(ok === 1 ? 'Stand bestätigt.' : `${ok} Karten bestätigt.`, () => rueckgaengig(vorher));
      ansagen(ok === 1 ? 'Stand bestätigt.' : `${ok} Karten bestätigt.`);
    }
    return ok;
  }
  async function rueckgaengig(vorher) {
    for (const v of vorher) await senden('aendern', v, '', { still: true });
    brettAktualisieren();
    melden(vorher.length === 1 ? 'Rückgängig gemacht – Stand wieder unklar.' : `Rückgängig gemacht – ${vorher.length} Karten wieder unklar.`);
    ansagen('Rückgängig gemacht.');
  }
  async function alleBestaetigen() {
    const kk = alleSichtbarenUnklar();
    if (!kk.length) return;
    const liste = `<ul class="iwn-rueckfrage-liste">${kk.map((k) => `<li>${esc(k.titel)} <small>(${esc(SPALTE[k.spalte].name)})</small></li>`).join('')}</ul><p class="leise">Spalte und Fortschritt bleiben, wie sie sind. Sie können es danach rückgängig machen.</p>`;
    if (!(await Studio.bestaetigen(`${kk.length} ${kk.length === 1 ? 'Karte' : 'Karten'} bestätigen?`, liste, `${kk.length} bestätigen`))) return;
    await schnellBestaetigen(kk.map((k) => k.id));
  }

  function verknuepfungenHtml(k) {
    const z1 = [];
    if (k.aufgaben.length) z1.push(`<li>${k.aufgaben.length} verknüpfte Aufgabe${k.aufgaben.length === 1 ? '' : 'n'}${k.automatisch && k.herkunft === 'aufgaben' ? ' – ' + esc(k.detail) : ''}</li>`);
    (k.bau || []).forEach((s) => z1.push(`<li>Bau-Sitzung „${esc(s.titel)}“ – ${esc(s.status)}</li>`));
    (k.teams || []).forEach((t) => z1.push(`<li>Team-Auftrag „${esc(t.titel)}“ – ${esc(t.status)}</li>`));
    return z1.length ? `<ul class="iwn-verkn">${z1.join('')}</ul>` : '<p class="leise">Noch nichts verknüpft.</p>';
  }

  /** Detail-Blatt: Reifegrad und Bewertungskriterien (je 1–5, „–“ = nicht bewertet). */
  function reifeBewertungHtml(k) {
    const reife = L.reifeNormal(k.reife) || '';
    const p = punkteVon(k);
    const b = k.bewertung || {};
    const g = (z.wand && z.wand.gewichte) || L.STANDARD_GEWICHTE;
    const wahl = (id, wert) => `<select name="krit_${id}"><option value="">–</option>${[1, 2, 3, 4, 5].map((n) => `<option value="${n}" ${wert === n ? 'selected' : ''}>${n}</option>`).join('')}</select>`;
    let h = '';
    if (fn('reife')) {
      h += `<label class="feld"><span>Reifegrad</span><select name="reife"><option value="">Nicht eingestuft</option>${reifegrade().map((r) => `<option value="${esc(r.id)}" ${reife === r.id ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}</select></label>`;
    }
    if (fn('bewertung')) {
      h += `<section class="iwn-abschnitt iwn-bewertung" aria-labelledby="iwdB"><h3 id="iwdB">Bewertung ${p ? `<span class="iwn-wertchip${p.vollstaendig ? '' : ' unvollstaendig'}">${p.wert} / 100${p.vollstaendig ? '' : ' · unvollständig'}</span>` : '<small>(noch keine Kriterien)</small>'}</h3>
        ${p && !p.vollstaendig ? `<p class="hilfe">Berechnet aus ${p.vorhanden} von ${p.gesamt} Kriterien – fehlende zählen nicht mit.</p>` : ''}
        <details${p ? '' : ' open'}><summary class="leise">Kriterien (1–5) und Gewichte</summary>
        <div class="iwn-kriterien">${kriterien().map((kr) => `<label class="feld"><span>${esc(kr.name)} <small>· Gewicht ${g[kr.id]}</small></span>${wahl(kr.id, b[kr.id])}<small class="hilfe">${esc(kr.hilfe)}</small></label>`).join('')}</div></details>
      </section>`;
    }
    return h;
  }

  /** Detail-Blatt: alles zur Karte und alle Aktionen (Handy: von unten, Laptop: Seitenblatt). */
  async function detail(id) {
    const k = karte(id);
    if (!k) return;
    const info = k.projektInfo;
    const projekte = z.wand.projekte.map((p) => `<option value="${esc(p)}">`).join('');
    const stufen = (name, wert) => `<select name="${name}"><option value="">–</option>${[1, 2, 3, 4, 5].map((n) => `<option value="${n}" ${wert === n ? 'selected' : ''}>${n}</option>`).join('')}</select>`;
    const mitF = L.MIT_FORTSCHRITT.includes(k.spalte);
    const marken = A.sichtbareMarken(k, { unklarSymbol: true });
    const sp = (z.wand.spalten || []).find((s) => s.id === k.spalte) || {};
    const schnitt = mitF && sp.schnitt !== null && sp.schnitt !== undefined ? `<p class="hilfe">Durchschnitt der Spalte ${esc(SPALTE[k.spalte].name)}: ${sp.schnitt} %</p>` : '';
    const unklar = A.istUnklar(k);
    const knopf = (wert, icon, text, haupt = false, titel = '') => `<button class="knopf iwn-aktion${haupt ? ' haupt-knopf' : ''}" value="${wert}"${titel ? ` title="${esc(titel)}"` : ''}>${ico(icon)}${esc(text)}</button>`;
    $('#dialog').classList.add('iwn-blatt');
    const warten = Studio.dialogOeffnen(`<div class="iwn-blatt-griff" aria-hidden="true"></div>
      <header class="iwn-blatt-kopf">
        <p class="iwn-blatt-ober">${esc(SPALTE[k.spalte].name)} · ${esc(L.QUELLEN[k.quelle] || k.quelle)} · erstellt ${esc(datum(k.erstellt))}</p>
        <label class="iwn-blatt-titel"><span class="unsichtbar">Titel</span><input name="titel" required maxlength="160" value="${esc(k.titel)}"></label>
        <button class="iwn-icon-knopf iwn-blatt-zu" value="abbrechen" formnovalidate aria-label="Schließen">${ico('zu')}</button>
      </header>
      <div class="iwn-blatt-rumpf">
        ${marken.length ? markenHtml(marken, 'gross') : ''}
        <section class="iwn-abschnitt" aria-labelledby="iwdA"><h3 id="iwdA">Aktionen</h3><div class="iwn-aktionen">
          ${knopf('aufgabe', 'aufgabe', 'Als Aufgabe', false, 'Legt eine Aufgabe in Google Tasks an und verknüpft sie')}
          ${knopf('team', 'team', 'Team ansetzen', k.spalte === 'ausarbeiten', 'MO schlägt ein passendes Ideen-Team vor – Start erst nach Ihrer Freigabe')}
          ${knopf('bauen', 'hammer', 'Bauen', k.spalte === 'bereit', 'MO bekommt den Bau-Wunsch – es gelten die Regeln für Bau-Sitzungen')}
          ${unklar ? knopf('bestaetigen', 'kreisFrage', 'Stand bestätigen …') : ''}
          ${k.umsetzenVorschlag ? knopf('umsetzen', 'kreisHaken', 'Nach Umgesetzt') : ''}
          ${knopf('verschieben', 'verschieben', 'Verschieben nach …')}
        </div></section>
        <section class="iwn-abschnitt" aria-labelledby="iwdF"><h3 id="iwdF">Fortschritt${mitF ? '' : ' <small>(auf der Karte nur in Bereit und Umgesetzt)</small>'}</h3>
          ${balkenHtml(k, true)}
          ${k.automatisch ? `<p class="hilfe">Automatisch ${esc(L.HERKUNFT[k.herkunft])}: ${esc(k.detail)}.</p>` : prozentFeld(k.fortschritt)}${schnitt}</section>
        <div class="feld-reihe">
          <label class="feld"><span>Wirkung (1–5)</span>${stufen('wirkung', k.wirkung)}</label>
          <label class="feld"><span>Aufwand (1–5)</span>${stufen('aufwand', k.aufwand)}</label>
        </div>
        ${fn('reife') || fn('bewertung') ? reifeBewertungHtml(k) : ''}
        <div class="feld-reihe">
          <label class="feld"><span>Projekt</span><input name="projekt" list="iwProjekte" value="${esc(k.projekt)}" autocomplete="off"><datalist id="iwProjekte">${projekte}</datalist></label>
          <div class="feld"><span>Quelle</span><p class="iwn-wert">${esc(L.QUELLEN[k.quelle] || k.quelle)}</p></div>
        </div>
        <label class="feld"><span>Text</span><textarea name="text" rows="7">${esc(k.text)}</textarea></label>
        <section class="iwn-abschnitt"><h3>Verknüpft</h3>${verknuepfungenHtml(k)}</section>
        ${info ? `<section class="iwn-abschnitt"><h3>Projektordner</h3><dl class="iwn-info"><dt>Ordner</dt><dd><code>${esc(k.ordner)}</code></dd>
          <dt>Letzte Arbeit</dt><dd>${esc(datum(info.letzteArbeit))} <small>(${esc(info.letzteArbeitHinweis || '')})</small></dd>
          <dt>Einordnung</dt><dd>${esc(info.beleg || '')}</dd><dt>Beschreibung aus</dt><dd>${esc(info.beschreibungAus || '–')}</dd></dl></section>` : ''}
      </div>
      <footer class="iwn-blatt-fuss">
        <button class="knopf gefahr" value="loeschen" formnovalidate>${ico('loeschen')}Löschen …</button>
        <button class="knopf" value="abbrechen" formnovalidate>Schließen</button>
        <button class="knopf haupt-knopf" value="speichern">Speichern</button>
      </footer>`);
    reglerVerbinden();
    const r = await warten;
    $('#dialog').classList.remove('iwn-blatt');
    if (['speichern', 'aufgabe', 'team', 'bauen', 'bestaetigen', 'umsetzen', 'verschieben'].includes(r.wert)) {
      const d = r.daten;
      const neu = { id, titel: (d.titel || '').trim() || k.titel, text: d.text, projekt: (d.projekt || '').trim(), wirkung: d.wirkung || null, aufwand: d.aufwand || null };
      if (!k.automatisch && d.fortschritt !== undefined) neu.fortschritt = d.ohneWert === 'on' ? null : Number(d.fortschritt);
      let geaendert = ['titel', 'text', 'projekt', 'wirkung', 'aufwand', 'fortschritt'].some((f) => neu[f] !== undefined && String(neu[f] == null ? '' : neu[f]) !== String(k[f] == null ? '' : k[f]));
      if (fn('reife') && d.reife !== undefined && (d.reife || '') !== (L.reifeNormal(k.reife) || '')) { neu.reife = d.reife || ''; geaendert = true; }
      if (fn('bewertung')) {
        const alt = k.bewertung || {}, b = {};
        for (const kr of kriterien()) {
          const v = d['krit_' + kr.id];
          if (v === undefined) continue;
          const n = v === '' ? null : Number(v);
          if ((alt[kr.id] ?? null) !== n) b[kr.id] = n;
        }
        if (Object.keys(b).length) { neu.bewertung = b; geaendert = true; }
      }
      if (geaendert) await senden('aendern', neu, r.wert === 'speichern' ? 'Gespeichert.' : '');
    }
    if (r.wert === 'aufgabe') await senden('aufgabe', { id }, (e) => e && e.id ? 'Aufgabe angelegt und verknüpft.' : 'Aufgabe angelegt.');
    if (r.wert === 'team') await team(id);
    if (r.wert === 'bauen') await bauen(id);
    if (r.wert === 'bestaetigen') await bestaetigen(id);
    if (r.wert === 'umsetzen') await verschieben(id, 'umgesetzt');
    if (r.wert === 'verschieben') await verschiebenDialog(id);
    if (r.wert === 'loeschen') {
      if (await Studio.bestaetigen('Karte löschen?', `„${esc(k.titel)}“<p class="leise">Steht die Idee auch in der Google-Tabelle, wird sie dort ebenfalls gelöscht. Das lässt sich nicht rückgängig machen.</p>`, 'Löschen', true)) {
        await senden('loeschen', { id }, 'Karte gelöscht.');
      }
    }
  }
  async function team(id) { await senden('team', { id }, 'MO stellt ein passendes Team zusammen – Start erst nach Ihrer Freigabe.'); chatZeigen(); }
  async function bauen(id) { await senden('bauen', { id }, 'MO hat den Bau-Wunsch.'); chatZeigen(); }

  function chatZeigen() { if (!document.body.classList.contains('chat-offen')) { const k = $('#chatKnopf'); if (k && getComputedStyle(k).display !== 'none') k.click(); } }

  async function plus() {
    const projekte = z.wand.projekte.map((p) => `<option value="${esc(p)}">`).join('');
    const stufen = (name) => `<select name="${name}"><option value="">–</option>${[1, 2, 3, 4, 5].map((n) => `<option value="${n}">${n}</option>`).join('')}</select>`;
    $('#dialog').classList.add('iwn-blatt', 'iwn-klein');
    const r = await Studio.dialogOeffnen(`<div class="iwn-wahl-dialog"><h2>Neuer Funke</h2>
      <label class="feld"><span>Titel</span><input name="titel" required maxlength="160"></label>
      <label class="feld"><span>Beschreibung (optional)</span><textarea name="text" rows="4"></textarea></label>
      <div class="feld-reihe"><label class="feld"><span>Projekt</span><input name="projekt" list="iwProjekteNeu" autocomplete="off"><datalist id="iwProjekteNeu">${projekte}</datalist></label>
        <label class="feld"><span>Spalte</span><select name="spalte">${L.SPALTEN.map((s) => `<option value="${s.id}">${esc(s.name)}</option>`).join('')}</select></label></div>
      <div class="feld-reihe"><label class="feld"><span>Wirkung (1–5)</span>${stufen('wirkung')}</label><label class="feld"><span>Aufwand (1–5)</span>${stufen('aufwand')}</label></div>
      <div class="knopf-reihe iwn-fussreihe"><button class="knopf" value="abbrechen" formnovalidate>Abbrechen</button><button class="knopf haupt-knopf" value="speichern">Anlegen</button></div></div>`);
    $('#dialog').classList.remove('iwn-blatt', 'iwn-klein');
    if (r.wert !== 'speichern') return;
    const d = r.daten;
    await senden('neu', { titel: d.titel.trim(), text: d.text.trim() || d.titel.trim(), projekt: d.projekt.trim(), spalte: d.spalte, wirkung: d.wirkung || null, aufwand: d.aufwand || null, quelle: 'manuell' }, 'Idee angelegt.');
  }

  async function einlesen() {
    toast('Ich lese die Projektordner (nur lesend) …');
    await senden('einlesen', {}, (e) => e ? `Projektordner eingelesen: ${e.neu.length} neu, ${e.aktualisiert.length} aktualisiert, ${e.unveraendert} unverändert${e.fehlt && e.fehlt.length ? `, ${e.fehlt.length} fehlen` : ''}.` : 'Eingelesen.');
  }

  // ---------- Aufklapp-Menü (⋮ an der Karte und in der Kopfzeile) ----------
  let pop = null;
  function menueZu(fokusZurueck) {
    if (!pop) return;
    const { el, knopf } = pop;
    pop = null;
    el.remove();
    if (knopf && knopf.isConnected) { knopf.setAttribute('aria-expanded', 'false'); if (fokusZurueck) knopf.focus(); }
  }
  function menueAuf(knopf, titel, eintraege) {
    menueZu(false);
    const wurzel = knopf.closest('.iwn');
    if (!wurzel) return;
    const el = document.createElement('div');
    el.className = 'iwn-pop';
    el.setAttribute('role', 'menu');
    el.setAttribute('aria-label', titel);
    el.innerHTML = eintraege.map((e) => e.gruppe ? `<p class="iwn-pop-gruppe" role="presentation">${esc(e.gruppe)}</p>`
      : `<button type="button" role="menuitem" tabindex="-1" class="iwn-pop-eintrag" data-aktion="iw-m" data-was="${e.was}" data-id="${esc(e.id || '')}" data-ziel="${e.ziel || ''}">${ico(e.icon)}<span>${esc(e.text)}</span></button>`).join('');
    wurzel.appendChild(el);
    const w = wurzel.getBoundingClientRect(), k = knopf.getBoundingClientRect();
    const breite = el.offsetWidth, hoehe = el.offsetHeight;
    let links = k.right - w.left - breite; if (links < 4) links = 4;
    let oben = k.bottom - w.top + 4;
    if (k.bottom + hoehe + 8 > Math.min(innerHeight, w.bottom + 40) && k.top - hoehe - 4 > 0) oben = k.top - w.top - hoehe - 4;
    el.style.left = links + 'px'; el.style.top = oben + 'px';
    knopf.setAttribute('aria-expanded', 'true');
    pop = { el, knopf };
    const erste = el.querySelector('[role="menuitem"]'); if (erste) erste.focus();
  }
  function kartenMenue(id, knopf) {
    const k = karte(id);
    if (!k) return;
    const p = PRIMAER[k.spalte] || {};
    const e = [{ was: 'oeffnen', id, icon: 'pfeilRechts', text: 'Details öffnen' }, { was: 'aufgabe', id, icon: 'aufgabe', text: 'Als Aufgabe' }];
    if (p.was !== 'team') e.push({ was: 'team', id, icon: 'team', text: 'Team ansetzen' });
    if (p.was !== 'bauen') e.push({ was: 'bauen', id, icon: 'hammer', text: 'Bauen' });
    if (A.istUnklar(k)) e.push({ was: 'bestaetigen', id, icon: 'kreisFrage', text: 'Stand bestätigen …' });
    if (k.umsetzenVorschlag) e.push({ was: 'verschieben', id, ziel: 'umgesetzt', icon: 'kreisHaken', text: '100 % – nach Umgesetzt' });
    e.push({ gruppe: 'Verschieben nach …' });
    L.SPALTEN.filter((s) => s.id !== k.spalte).forEach((s) => e.push({ was: 'verschieben', id, ziel: s.id, icon: 'verschieben', text: s.name }));
    menueAuf(knopf, `Aktionen für „${k.titel}“`, e);
  }
  function kopfMenue(knopf) {
    const e = [];
    if (handy()) e.push({ was: 'filter', icon: 'suche', text: 'Suchen und filtern …' });
    e.push({ was: 'einlesen', icon: 'neu', text: '⟳ Projekte neu einlesen' });
    menueAuf(knopf, 'Weitere Funktionen', e);
  }
  async function menueAusfuehren(el) {
    const { was, id, ziel } = el.dataset;
    menueZu(was === 'verschieben' && false);
    switch (was) {
      case 'oeffnen': return detail(id);
      case 'aufgabe': return senden('aufgabe', { id }, (e) => e && e.id ? 'Aufgabe angelegt und verknüpft.' : 'Aufgabe angelegt.');
      case 'team': return team(id);
      case 'bauen': return bauen(id);
      case 'bestaetigen': return bestaetigen(id);
      case 'verschieben': return verschieben(id, ziel, { fokus: true });
      case 'filter': z.filterOffen = true; neuZeichnen(); { const s = $('#iwSuche'); if (s) s.focus(); } return;
      case 'einlesen': return einlesen();
      default: return null;
    }
  }

  async function primaer(id) {
    const k = karte(id);
    const p = k && PRIMAER[k.spalte];
    if (!p) return;
    if (p.was === 'verschieben') return verschieben(id, p.ziel, { fokus: true });
    if (p.was === 'team') return team(id);
    if (p.was === 'bauen') return bauen(id);
  }

  function klick(el, ev) {
    if (brett.gesperrt()) { ev.preventDefault(); return; }
    const id = el.dataset.id;
    switch (el.dataset.aktion) {
      case 'iw-ansicht': z.ansicht = el.dataset.wert; try { localStorage.setItem('studio.ideenAnsicht', z.ansicht); } catch (e) { /* egal */ } neuZeichnen(); break;
      case 'iw-oeffnen': detail(id); break;
      case 'iw-menue': if (pop && pop.knopf === el) menueZu(true); else kartenMenue(id, el); break;
      case 'iw-kopfmenue': if (pop && pop.knopf === el) menueZu(true); else kopfMenue(el); break;
      case 'iw-m': menueAusfuehren(el); break;
      case 'iw-primaer': primaer(id); break;
      case 'iw-schnell-bestaetigen': schnellBestaetigen([id]); break;
      case 'iw-alle-bestaetigen': alleBestaetigen(); break;
      case 'iw-rueckgaengig': { const m = z.meldung; if (m && m.rueck) { z.meldung = null; const e = $('#iwMeldung'); if (e) e.innerHTML = ''; m.rueck(); } break; }
      case 'iw-klaeren': {
        z.klaeren = !z.klaeren;
        if (z.klaeren) {
          if (el.dataset.spalte) z.aktiveSpalte = el.dataset.spalte;
          else if (handy()) { const je = spaltenKarten(); if (!je[z.aktiveSpalte].some(A.istUnklar)) { const s = L.SPALTEN.find((x) => je[x.id].some(A.istUnklar)); if (s) z.aktiveSpalte = s.id; } }
        }
        neuZeichnen();
        if (z.klaeren && !handy() && el.dataset.spalte) zuSpalte(el.dataset.spalte, false);
        ansagen(z.klaeren ? 'Ansicht „Stand klären“: nur Karten mit unklarem Stand.' : 'Alle Karten.');
        break;
      }
      case 'iw-archiv': z.archivOffen = !z.archivOffen; neuZeichnen(); break;
      case 'iw-sortieren': z.aus.sortieren = !z.aus.sortieren; neuZeichnen(); break;
      case 'iw-matrix-sortieren': z.matrixSortieren = !z.matrixSortieren; neuZeichnen(); ansagen(z.matrixSortieren ? 'Matrix nach Bewertung sortiert.' : 'Matrix in normaler Reihenfolge.'); break;
      case 'iw-filter-zu': z.filterOffen = false; neuZeichnen(); break;
      case 'iw-filter-weg': z.filter = { projekt: '', quelle: '', suche: '' }; neuZeichnen(); break;
      case 'iw-plus': plus(); break;
      case 'iw-neu-laden': z.wand = null; laden(); neuZeichnen(); break;
      case 'iw-zu-spalte': zuSpalte(el.dataset.spalte); break;
      default: break;
    }
  }

  // ---------- Filter, Suche, Wischen, Menü-Tastatur ----------
  const inhalt = $('#inhalt');
  inhalt.addEventListener('input', (ev) => {
    if (!sichtbar()) return;
    if (ev.target.id === 'iwSuche') { z.filter.suche = ev.target.value; brettAktualisieren(); }
  });
  inhalt.addEventListener('change', (ev) => {
    if (!sichtbar()) return;
    if (ev.target.id === 'iwProjekt') { z.filter.projekt = ev.target.value; brettAktualisieren(); }
    if (ev.target.id === 'iwQuelle') { z.filter.quelle = ev.target.value; brettAktualisieren(); }
    if (ev.target.id === 'iwAusProjekt') { z.aus.projekt = ev.target.value; brettAktualisieren(); }
  });
  // Wischen am Handy: die Spalte, die nach dem Einrasten sichtbar ist, wird der aktive Reiter
  let wischTimer = 0;
  inhalt.addEventListener('scroll', (ev) => {
    if (!sichtbar() || ev.target.id !== 'iwBrettScroll' || !handy()) return;
    clearTimeout(wischTimer);
    wischTimer = setTimeout(() => {
      const s = ev.target;
      const id = L.SPALTEN_IDS[Math.max(0, Math.min(L.SPALTEN_IDS.length - 1, Math.round(s.scrollLeft / Math.max(1, s.clientWidth))))];
      if (id && id !== z.aktiveSpalte) {
        z.aktiveSpalte = id; reiterZeigen(true);
        if (z.klaeren) { const n = $('.iwn-klaerleiste'); if (n) brettAktualisieren(); }
      }
    }, 90);
  }, true);
  inhalt.addEventListener('keydown', (ev) => {
    if (!pop || !pop.el.contains(ev.target)) return;
    const eintraege = [...pop.el.querySelectorAll('[role="menuitem"]')];
    const i = eintraege.indexOf(document.activeElement);
    if (ev.key === 'Escape') { ev.preventDefault(); ev.stopPropagation(); menueZu(true); }
    else if (ev.key === 'ArrowDown') { ev.preventDefault(); eintraege[(i + 1) % eintraege.length].focus(); }
    else if (ev.key === 'ArrowUp') { ev.preventDefault(); eintraege[(i - 1 + eintraege.length) % eintraege.length].focus(); }
    else if (ev.key === 'Home') { ev.preventDefault(); eintraege[0].focus(); }
    else if (ev.key === 'End') { ev.preventDefault(); eintraege[eintraege.length - 1].focus(); }
    else if (ev.key === 'Tab') menueZu(false);
  });
  document.addEventListener('pointerdown', (ev) => { if (pop && !pop.el.contains(ev.target) && ev.target !== pop.knopf && !(pop.knopf.contains && pop.knopf.contains(ev.target))) menueZu(false); }, true);
  if (schmal.addEventListener) schmal.addEventListener('change', () => { menueZu(false); neuZeichnen(); });

  // ---------- Ziehen (Laptop: Griff oder ganze Karte; Handy: Langdruck) und Alt + ← / → – gemeinsamer Baustein ----------
  const brett = BrettZiehen.einrichten({
    wurzel: inhalt,
    an: () => sichtbar() && z.ansicht === 'kanban',
    karte: '.iwn-karte',
    titel: '.iwn-titel',
    ziele: '.iwn-spalte, .iwn-reiter-knopf',
    langdruck: 450,
    scroller: () => $('#iwBrettScroll'),
    spalten: () => L.SPALTEN_IDS,
    verschieben: (id, ziel, { fokus }) => verschieben(id, ziel, { fokus }),
    ohneZiel: (id) => verschiebenDialog(id),
    an_geist: (g, li) => {
      // Das Abbild hängt am <body>: Farben der Wand übernehmen, Hintergrund deckend aus der Schublade
      const quelle = getComputedStyle(li.closest('.iwn') || li);
      for (const v of ['--text', '--text-2', '--text-3', '--kante', '--kante-hell', '--glas-hell', '--ok', '--iwn-rand', '--iwn-fokus']) g.style.setProperty(v, quelle.getPropertyValue(v));
      const m = (getComputedStyle($('#schublade')).backgroundColor.match(/[\d.]+/g) || []).map(Number);
      if (m.length >= 3) g.style.background = `linear-gradient(var(--glas-hell), var(--glas-hell)), rgb(${m[0]}, ${m[1]}, ${m[2]})`;
      g.style.color = quelle.getPropertyValue('--text');
    }
  });

  // ---------- Auffrischen ----------
  window.addEventListener('mo:ideen', () => { if (sichtbar() && !brett.zieht && !$('#dialog').open) laden(); });

  Studio.ansichtRegistrieren('ideen', {
    zeichnen() { if (pop) { pop.el.remove(); pop = null; } return zeichnen(); },
    klick,
    merken,
    wiederherstellen,
    geoeffnet() { z.aktiveSpalte = 'bereit'; z.klaeren = false; laden(); }
  });

  return { laden, get zustand() { return z; }, verschieben, detail, zuSpalte };
})();
window.Ideenwand = Ideenwand;
