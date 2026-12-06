/* Todo Studio – Aufgaben-Board: reine Logik (Spalten, Status, Migration, Verschieben).
   AUTOMATISCH ERZEUGT aus zentrale/lib/aufgabenlogik.mjs – nicht hier ändern, sondern dort und dann:
   node werkzeuge/logik-kopieren.mjs */
'use strict';
(function () {
// ==== KERN ANFANG ====
const AB_SPALTEN = [
  { id: 'offen', name: 'Offen', hilfe: 'Noch nicht eingeplant' },
  { id: 'heute', name: 'Heute', hilfe: 'Für heute vorgenommen oder fällig' },
  { id: 'arbeit', name: 'In Arbeit', hilfe: 'Gerade dran' },
  { id: 'wartet', name: 'Wartet', hilfe: 'Wartet auf jemand anderen' },
  { id: 'erledigt', name: 'Erledigt', hilfe: 'Letzte 7 Tage' }
];
const AB_SPALTEN_IDS = AB_SPALTEN.map((s) => s.id);
const AB_ERLEDIGT_TAGE = 7;          // so lange steht eine erledigte Aufgabe sichtbar in „Erledigt“
const AB_ERLEDIGT_AUFHEBEN = 30;     // ältere (einklappbar) bis zu diesem Alter, danach fallen sie weg
const AB_PRIO = { 1: { name: 'Wichtig', kurz: 'hoch' }, 2: { name: 'Normal', kurz: 'normal' }, 3: { name: 'Niedrig', kurz: 'niedrig' } };
// Frühere bzw. freie Schreibweisen des Status (z. B. aus Notizen oder Hand-Einträgen) → feste Spalten-ID
const AB_STATUS_ALIAS = {
  offen: 'offen', todo: 'offen', 'to-do': 'offen', neu: 'offen', backlog: 'offen',
  heute: 'heute', today: 'heute',
  arbeit: 'arbeit', 'in arbeit': 'arbeit', 'in-arbeit': 'arbeit', in_arbeit: 'arbeit', inarbeit: 'arbeit', laeuft: 'arbeit', 'läuft': 'arbeit', doing: 'arbeit', 'in progress': 'arbeit',
  wartet: 'wartet', warten: 'wartet', waiting: 'wartet', blockiert: 'wartet',
  erledigt: 'erledigt', fertig: 'erledigt', done: 'erledigt'
};

function abStatusNormal(s) {
  const k = String(s == null ? '' : s).trim().toLowerCase().replace(/\s+/g, ' ');
  return AB_STATUS_ALIAS[k] || '';
}

function abIsoTag(x) {
  const s = String(x || '');
  return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : '';
}

/** Tage zwischen zwei Kalendertagen (JJJJ-MM-TT), b − a. */
function abTageZwischen(a, b) {
  const t = (x) => Date.UTC(+x.slice(0, 4), +x.slice(5, 7) - 1, +x.slice(8, 10));
  return Math.round((t(b) - t(a)) / 86400000);
}

/** Ein Status-Eintrag in Normalform – oder null, wenn er unbrauchbar ist. */
function abEintragNormal(e) {
  if (typeof e === 'string') e = { status: e };
  if (!e || typeof e !== 'object') return null;
  const status = abStatusNormal(e.status);
  if (!status) return null;
  const n = { status, datum: abIsoTag(e.datum || e.gesetzt) || '', gesetzt: String(e.gesetzt || '') };
  if (status === 'erledigt') {
    n.erledigtAm = abIsoTag(e.erledigtAm) || n.datum;
    if (e.titel) n.titel = String(e.titel).slice(0, 300);
    for (const f of ['prio', 'dauer']) if (Number.isFinite(+e[f]) && +e[f] > 0) n[f] = +e[f];
    if (abIsoTag(e.faellig)) n.faellig = abIsoTag(e.faellig);
  }
  return n;
}

/**
 * Gespeicherten Stand in die aktuelle Form bringen (abwärtskompatibel):
 * - fehlt/defekt → leerer Stand
 * - ältere Form { id: "in-arbeit" } oder { id: { status } } ohne Hülle → { version: 1, eintraege }
 * Unbekannte Status fallen weg (die Aufgabe ordnet sich dann wieder aus Google ein).
 */
function abStandMigrieren(roh) {
  const quelle = roh && typeof roh === 'object' ? (roh.eintraege && typeof roh.eintraege === 'object' ? roh.eintraege : (roh.version ? {} : roh)) : {};
  const eintraege = {};
  for (const [id, e] of Object.entries(quelle)) {
    if (!id || id === 'version') continue;
    const n = abEintragNormal(e);
    if (n) eintraege[id] = n;
  }
  return { version: 1, eintraege };
}

function abUeberfaellig(a, heute) { return !a.erledigt && !!a.faellig && a.faellig < heute; }

/** In welche Spalte gehört die Aufgabe? Google (erledigt) geht immer vor, dann der Board-Status, sonst das Datum. */
function abSpalteFuer(a, eintrag, heute) {
  if (a.erledigt) return 'erledigt';
  const s = eintrag ? abStatusNormal(eintrag.status) : '';
  const faelligJetzt = !!a.faellig && a.faellig <= heute;
  if (s === 'arbeit' || s === 'wartet') return s;
  if (s === 'heute') return a.faellig && a.faellig > heute ? 'offen' : 'heute';
  // Bewusst nach „Offen“ gelegt: bleibt dort – außer die Fälligkeit ist erst danach gekommen
  if (s === 'offen') return faelligJetzt && eintrag.datum && a.faellig > eintrag.datum ? 'heute' : 'offen';
  // kein Eintrag oder „erledigt“, obwohl Google sie wieder offen führt → wie bisher aus dem Datum
  return faelligJetzt ? 'heute' : 'offen';
}

function abSortierung(heute) {
  return (a, b) => (abUeberfaellig(b, heute) - abUeberfaellig(a, heute))
    || String(a.faellig || '9999').localeCompare(String(b.faellig || '9999'))
    || ((a.prio || 2) - (b.prio || 2)) || String(a.titel || '').localeCompare(String(b.titel || ''), 'de');
}

/**
 * Board aus den Google-Daten und dem Status-Speicher.
 * daten: { offen: [...], erledigt: [... mit erledigtAm], status: { id: eintrag }, heute: 'JJJJ-MM-TT' }
 * Erledigte ohne Datum (ältere Google-Skripte: nur „heute erledigt“) gelten als heute erledigt.
 * Vermerke der Zentrale (Status „erledigt“ mit Titel) füllen Lücken, solange Google sie nicht selbst liefert.
 */
function abBoard({ offen = [], erledigt = [], status = {}, heute }) {
  const spalten = Object.fromEntries(AB_SPALTEN_IDS.map((id) => [id, []]));
  const aelter = [];
  const gesehen = new Set();
  for (const a of offen) {
    if (!a || !a.id || gesehen.has(a.id)) continue;
    gesehen.add(a.id);
    spalten[abSpalteFuer(a, status[a.id], heute)].push({ ...a, erledigt: false, ueberfaellig: abUeberfaellig(a, heute) });
  }
  const fertig = [];
  for (const a of erledigt) {
    if (!a || !a.id || gesehen.has(a.id)) continue;
    gesehen.add(a.id);
    fertig.push({ ...a, erledigt: true, erledigtAm: abIsoTag(a.erledigtAm) || (status[a.id] && status[a.id].erledigtAm) || heute });
  }
  for (const [id, e] of Object.entries(status)) {
    if (gesehen.has(id) || !e || e.status !== 'erledigt' || !e.titel || !e.erledigtAm) continue;
    gesehen.add(id);
    fertig.push({ id, titel: e.titel, prio: e.prio || 2, dauer: e.dauer || 0, faellig: e.faellig || null, notizen: '', erledigt: true, erledigtAm: e.erledigtAm, vermerkt: true });
  }
  for (const a of fertig) {
    const alter = abTageZwischen(a.erledigtAm, heute);
    if (alter < AB_ERLEDIGT_TAGE) spalten.erledigt.push(a);
    else if (alter <= AB_ERLEDIGT_AUFHEBEN) aelter.push(a);
  }
  const sort = abSortierung(heute);
  for (const id of AB_SPALTEN_IDS) if (id !== 'erledigt') spalten[id].sort(sort);
  const nachErledigt = (a, b) => b.erledigtAm.localeCompare(a.erledigtAm) || String(a.titel).localeCompare(String(b.titel), 'de');
  spalten.erledigt.sort(nachErledigt);
  aelter.sort(nachErledigt);
  return { spalten, aelter };
}

/**
 * Was beim Verschieben zu tun ist. Rückgabe: { api: [[aktion, daten], …] fürs Google-Skript, status: Eintrag für die Zentrale }.
 * Erledigt → aufgabe.erledigt; aus Erledigt heraus → wieder offen; Heute → Fälligkeit heute.
 */
function abVerschieben(a, nach, heute) {
  if (!a || !AB_SPALTEN_IDS.includes(nach)) return { api: [], status: null };
  const api = [];
  if (nach === 'erledigt') {
    if (!a.erledigt) api.push(['aufgabe.erledigt', { id: a.id, erledigt: true }]);
    const status = { status: 'erledigt', datum: heute, erledigtAm: heute, titel: a.titel || '', prio: a.prio || 2, dauer: a.dauer || 0 };
    if (a.faellig) status.faellig = a.faellig;
    return { api, status };
  }
  if (a.erledigt) api.push(['aufgabe.erledigt', { id: a.id, erledigt: false }]);
  if (nach === 'heute' && a.faellig !== heute) api.push(['aufgabe.aendern', { id: a.id, faellig: heute }]);
  return { api, status: { status: nach, datum: heute } };
}

/**
 * Bereich bzw. Projekt einer Aufgabe – Google Tasks kennt dafür kein Feld. Reihenfolge: Feld `projekt` bzw. `bereich`
 * (falls eine Quelle es liefert), sonst eine Zeile „Projekt: …“ oder „Bereich: …“ in den Notizen. Leer, wenn nichts da ist.
 */
const AB_PROJEKT_ZEILE = /^[ \t]*(?:projekt|bereich)[ \t]*:[ \t]*(.+?)[ \t]*$/im;
function abProjekt(a) {
  if (!a) return '';
  const feld = String(a.projekt || a.bereich || '').trim();
  if (feld) return feld.slice(0, 60);
  const m = AB_PROJEKT_ZEILE.exec(String(a.notizen || ''));
  return m ? m[1].slice(0, 60) : '';
}

/** Notizen mit gesetzter (bzw. bei leerem Wert entfernter) Zeile „Projekt: …“ – der übrige Text bleibt unverändert. */
function abProjektSetzen(notizen, projekt) {
  const text = String(notizen || '');
  const wert = String(projekt || '').replace(/\s+/g, ' ').trim().slice(0, 60);
  if (AB_PROJEKT_ZEILE.test(text)) {
    const neu = text.replace(AB_PROJEKT_ZEILE, wert ? 'Projekt: ' + wert : '');
    return wert ? neu : neu.replace(/^\s*\n/, '').replace(/\n{3,}/g, '\n\n');
  }
  if (!wert) return text;
  return 'Projekt: ' + wert + (text ? '\n' + text : '');
}

/**
 * Signale einer Board-Karte – höchstens zwei, in dieser Reihenfolge: „ueberfaellig“ (offen und Fälligkeit vor heute)
 * und „p1“ (Priorität 1). Priorität 2 und 3 zeigt nur das Detail-Blatt.
 */
function abSignale(a, heute) {
  const s = [];
  if (a && abUeberfaellig(a, heute)) s.push('ueberfaellig');
  if (a && Number(a.prio) === 1) s.push('p1');
  return s;
}

/** Nächste/vorige Spalte für die Tastatur (Alt + ← / →); null am Rand. */
function abNachbar(spalte, richtung) {
  const i = AB_SPALTEN_IDS.indexOf(spalte) + (richtung > 0 ? 1 : -1);
  return i >= 0 && i < AB_SPALTEN_IDS.length ? AB_SPALTEN_IDS[i] : null;
}

/**
 * Aufräumen gegen die aktuellen Google-Daten: Einträge zu Aufgaben, die es nicht mehr gibt, fallen weg
 * (nicht vorhanden in offen/erledigt und älter als 2 Tage, erledigte Vermerke nach AB_ERLEDIGT_AUFHEBEN Tagen).
 */
function abAbgleichen(stand, { offenIds = [], erledigtIds = [], heute }) {
  const da = new Set(offenIds.concat(erledigtIds));
  const eintraege = {};
  let entfernt = 0;
  for (const [id, e] of Object.entries((stand && stand.eintraege) || {})) {
    const alter = e.datum ? abTageZwischen(e.datum, heute) : 0;
    const weg = e.status === 'erledigt'
      ? (!!e.erledigtAm && abTageZwischen(e.erledigtAm, heute) > AB_ERLEDIGT_AUFHEBEN) || (!da.has(id) && !e.titel && alter > 2)
      : !da.has(id) && alter > 2;
    if (weg) entfernt++; else eintraege[id] = e;
  }
  return { stand: { version: 1, eintraege }, entfernt };
}

const AufgabenLogik = {
  SPALTEN: AB_SPALTEN, SPALTEN_IDS: AB_SPALTEN_IDS, ERLEDIGT_TAGE: AB_ERLEDIGT_TAGE, ERLEDIGT_AUFHEBEN: AB_ERLEDIGT_AUFHEBEN, PRIO: AB_PRIO,
  statusNormal: abStatusNormal, eintragNormal: abEintragNormal, standMigrieren: abStandMigrieren, tageZwischen: abTageZwischen,
  ueberfaellig: abUeberfaellig, spalteFuer: abSpalteFuer, board: abBoard, verschieben: abVerschieben, nachbar: abNachbar, abgleichen: abAbgleichen,
  projekt: abProjekt, projektSetzen: abProjektSetzen, signale: abSignale
};
// ==== KERN ENDE ====
if (typeof module !== 'undefined' && module.exports) module.exports = AufgabenLogik;
if (typeof window !== 'undefined') window.AufgabenLogik = AufgabenLogik;
})();
