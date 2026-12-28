/* Todo Studio – Ideen-Wand: reine Logik (Spalten, Quellen, Fortschritt, Spaltenschnitt, Matrix, Rückblick).
   AUTOMATISCH ERZEUGT aus zentrale/lib/ideenlogik.mjs – nicht hier ändern, sondern dort und dann:
   node werkzeuge/ideenlogik-kopieren.mjs */
'use strict';
(function () {
// ==== KERN ANFANG ====
const SPALTEN = [
  { id: 'funke', name: 'Funke', hilfe: 'Roher Einfall, noch nicht durchdacht' },
  { id: 'ausarbeiten', name: 'Ausarbeiten', hilfe: 'Wird gerade durchdacht, geplant oder gebaut' },
  { id: 'bereit', name: 'Bereit', hilfe: 'Steht kurz vor dem Einsatz' },
  { id: 'umgesetzt', name: 'Umgesetzt', hilfe: 'Läuft oder ist abgeschlossen' },
  { id: 'archiv', name: 'Archiv', hilfe: 'Abgelegt, Werkzeuge und Verworfenes' }
];
const SPALTEN_IDS = SPALTEN.map((s) => s.id);
/** In diesen Spalten zeigt jede Karte einen Fortschrittsbalken; der Spaltenkopf zeigt den Durchschnitt. */
const MIT_FORTSCHRITT = ['bereit', 'umgesetzt'];
const QUELLEN = { 'gespräch': 'Gespräch', gedankenstrom: 'Gedankenstrom', brainstorming: 'Brainstorming', team: 'Team', projektordner: 'Projektordner', manuell: 'Manuell' };
const HERKUNFT = { aufgaben: 'aus verknüpften Aufgaben', bau: 'aus Bau-Sitzungen', manuell: 'von Hand eingestellt', unklar: 'noch kein Wert' };
const MARKE_UNKLAR = 'stand unklar';
const MARKE_WERKZEUG = 'werkzeug';
const QUADRANTEN = {
  treffer: { name: 'Schnelle Treffer', hilfe: 'Hohe Wirkung, wenig Aufwand' },
  wuerfe: { name: 'Große Würfe', hilfe: 'Hohe Wirkung, viel Aufwand' },
  nebenbei: { name: 'Nebenbei', hilfe: 'Wenig Wirkung, wenig Aufwand' },
  lieberNicht: { name: 'Lieber nicht', hilfe: 'Wenig Wirkung, viel Aufwand' },
  offen: { name: 'Noch nicht eingeschätzt', hilfe: 'Wirkung oder Aufwand fehlt' }
};
// Geschäftlicher Reifegrad (optionales Feld „reife“; fehlt es, ist die Karte nicht eingestuft – keine Migration nötig).
// Eine Einstufung löst nichts nach außen aus.
const REIFEGRADE = [
  { id: 'idee', name: 'Idee', kurz: 'Idee' },
  { id: 'konzept', name: 'Konzept', kurz: 'Konzept' },
  { id: 'prototyp', name: 'Prototyp', kurz: 'Prototyp' },
  { id: 'mvp', name: 'MVP', kurz: 'MVP' },
  { id: 'pilot', name: 'Pilot', kurz: 'Pilot' },
  { id: 'erster-zahlender-kunde', name: 'Erster zahlender Kunde', kurz: '1. Kunde' },
  { id: 'wiederkehrender-umsatz', name: 'Wiederkehrender Umsatz', kurz: 'Umsatz' }
];
const REIFE_IDS = REIFEGRADE.map((r) => r.id);
// Gewichtete Bewertung (optionales Feld „bewertung“: { kriterium: 1–5 }). „umkehren“: niedriger Wert ist besser.
const KRITERIEN = [
  { id: 'zeitBisKunde', name: 'Zeit bis zum Kunden', hilfe: '5 = sehr schnell beim zahlenden Kunden' },
  { id: 'marktvalidierung', name: 'Marktvalidierung', hilfe: '5 = Nachfrage klar belegt' },
  { id: 'umsatzpotenzial', name: 'Umsatzpotenzial', hilfe: '5 = sehr hoch' },
  { id: 'kundennutzen', name: 'Kundennutzen', hilfe: '5 = sehr hoch' },
  { id: 'aufwand', name: 'Aufwand', hilfe: '1 = sehr gering (niedriger ist besser)', umkehren: true },
  { id: 'kosten', name: 'Kosten', hilfe: '1 = sehr gering (niedriger ist besser)', umkehren: true },
  { id: 'skalierbarkeit', name: 'Skalierbarkeit', hilfe: '5 = sehr gut' },
  { id: 'risiko', name: 'Risiko', hilfe: '1 = sehr gering (niedriger ist besser)', umkehren: true },
  { id: 'automatisierung', name: 'Automatisierung', hilfe: '5 = läuft weitgehend von selbst' }
];
const KRITERIEN_IDS = KRITERIEN.map((k) => k.id);
const STANDARD_GEWICHTE = { zeitBisKunde: 25, marktvalidierung: 15, umsatzpotenzial: 15, kundennutzen: 15, aufwand: 10, kosten: 5, skalierbarkeit: 5, risiko: 5, automatisierung: 5 };
// Bau-Sitzungen: fertig zählt voll, laufend halb, gescheitert gar nicht; unbekannte Stände zählen nicht mit
const BAU_ANTEIL = { fertig: 1, beendet: 1, laeuft: 0.5, bereit: 0.5, frage: 0.5, angehalten: 0.5, unklar: 0.5, fehler: 0, gestoppt: 0, abgebrochen: 0 };

function klein(x) {
  return String(x == null ? '' : x).trim().toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss');
}

/** Spalte aus Name oder ID („Bereit“, „ausarbeiten“, „Umgesetzt“); unbekannt → null. */
function spalteNormal(x) {
  const k = klein(x);
  return SPALTEN_IDS.find((id) => id === k) || (SPALTEN.find((s) => klein(s.name) === k) || {}).id || null;
}

/** Quelle normalisieren; „gespraech“ und „Gespräch“ → „gespräch“. Unbekannt → „manuell“. */
function quelleNormal(x) {
  const k = klein(x);
  if (k === 'gespraech') return 'gespräch';
  return Object.keys(QUELLEN).find((q) => klein(q) === k) || 'manuell';
}

/** Wirkung/Aufwand: ganze Zahl 1–5, sonst null (= nicht eingeschätzt). */
function stufe(x) {
  if (x === null || x === undefined || x === '') return null;
  const n = Math.round(Number(x));
  return Number.isFinite(n) && n >= 1 && n <= 5 ? n : null;
}

/** Prozent 0–100 (gerundet), sonst null. */
function prozent(x) {
  if (x === null || x === undefined || x === '') return null;
  const n = Math.round(Number(String(x).replace(',', '.').replace('%', '')));
  return Number.isFinite(n) ? Math.max(0, Math.min(100, n)) : null;
}

function idListe(x) {
  return [...new Set((Array.isArray(x) ? x : x ? [x] : []).map((v) => String(v).trim()).filter(Boolean))].slice(0, 200);
}

function markenListe(x) {
  return [...new Set((Array.isArray(x) ? x : x ? String(x).split(',') : []).map((v) => String(v).trim().toLowerCase()).filter(Boolean))].slice(0, 20);
}

/** Reifegrad aus ID oder Name („MVP“, „Erster zahlender Kunde“, „erster_zahlender_kunde“); leer oder unbekannt → null. */
function reifeNormal(x) {
  const k = klein(x).replace(/[\s_]+/g, '-');
  if (!k) return null;
  return REIFE_IDS.find((id) => id === k) || (REIFEGRADE.find((r) => klein(r.name).replace(/\s+/g, '-') === k || klein(r.kurz) === k) || {}).id || null;
}

/** Bewertung: nur bekannte Kriterien mit Stufe 1–5; alles andere fällt weg. Ergebnis ist immer ein Objekt. */
function bewertungNormal(x) {
  const r = {};
  if (!x || typeof x !== 'object') return r;
  for (const id of KRITERIEN_IDS) { const v = stufe(x[id]); if (v !== null) r[id] = v; }
  return r;
}

/** Gewichte aus den Einstellungen: bekannte Kriterien, Zahl ≥ 0; Fehlendes → Standard. */
function gewichteNormal(g) {
  const r = {};
  for (const id of KRITERIEN_IDS) {
    const v = g && typeof g === 'object' ? Number(g[id]) : NaN;
    r[id] = Number.isFinite(v) && v >= 0 ? v : STANDARD_GEWICHTE[id];
  }
  return r;
}

/**
 * Gewichtete Bewertung 0–100. Jede Stufe 1–5 wird auf 0–1 abgebildet (umgekehrte Kriterien: 1 → 1, 5 → 0),
 * dann nach Gewicht gemittelt. Fehlen Kriterien, zählen nur die vorhandenen (vollstaendig: false).
 * Ohne ein einziges bewertetes Kriterium (mit Gewicht > 0): wert null.
 */
function bewertung(karte, gewichte) {
  const g = gewichteNormal(gewichte);
  const b = bewertungNormal(karte && karte.bewertung);
  const relevant = KRITERIEN.filter((k) => g[k.id] > 0);
  const vorhanden = relevant.filter((k) => b[k.id] !== undefined);
  const fehlen = relevant.filter((k) => b[k.id] === undefined).map((k) => k.id);
  let summe = 0, gewicht = 0;
  for (const k of vorhanden) {
    const anteil = (b[k.id] - 1) / 4;
    summe += g[k.id] * (k.umkehren ? 1 - anteil : anteil);
    gewicht += g[k.id];
  }
  return { wert: gewicht ? Math.round((summe / gewicht) * 100) : null, vollstaendig: !fehlen.length, vorhanden: vorhanden.length, gesamt: relevant.length, fehlen };
}

/** Sortierung nach Bewertung: höchster Wert zuerst, unbewertete ans Ende; stabile Reihenfolge sonst. */
function nachBewertung(karten, gewichte) {
  const w = new Map(karten.map((k) => [k, bewertung(k, gewichte).wert]));
  return karten.slice().sort((a, b) => (w.get(b) ?? -1) - (w.get(a) ?? -1));
}

/** Karten je Reifegrad (in Stufenreihenfolge) plus „offen“ für nicht eingestufte. */
function nachReife(karten) {
  const r = { offen: [] };
  for (const id of REIFE_IDS) r[id] = [];
  for (const k of karten) (r[reifeNormal(k.reife)] || r.offen).push(k);
  return r;
}

/** Kurzer Titel aus einem (auch sehr langen) Text: erste Zeile ohne Markdown-Zeichen, höchstens 80 Zeichen an einer Wortgrenze. */
function titelAusText(text, max = 80) {
  const erste = String(text || '').split('\n').map((z) => z.replace(/^[\s#>*\-–•\d.)]+/, '').replace(/[*_`]/g, '').trim()).find(Boolean) || '';
  if (erste.length <= max) return erste || 'Ohne Titel';
  const schnitt = erste.slice(0, max - 1);
  const wort = schnitt.lastIndexOf(' ');
  return (wort > max * 0.5 ? schnitt.slice(0, wort) : schnitt).replace(/[\s,;:–-]+$/, '') + '…';
}

/** Vollständige Karte mit allen Feldern (fehlende mit Standardwerten). Unbekannte Zusatzfelder bleiben erhalten. */
function karteNormalisieren(roh, jetzt) {
  const r = roh && typeof roh === 'object' ? roh : {};
  const zeit = jetzt || new Date().toISOString();
  const text = String(r.text == null ? '' : r.text);
  const fortschritt = prozent(r.fortschritt);
  const herkunft = ['aufgaben', 'bau', 'manuell', 'unklar'].includes(r.fortschrittHerkunft) ? r.fortschrittHerkunft : (fortschritt === null ? 'unklar' : 'manuell');
  return Object.assign({}, r, {
    id: String(r.id || ''),
    titel: String(r.titel || '').trim().slice(0, 160) || titelAusText(text),
    text,
    projekt: String(r.projekt || '').trim().slice(0, 80),
    quelle: quelleNormal(r.quelle),
    spalte: spalteNormal(r.spalte) || 'funke',
    wirkung: stufe(r.wirkung),
    aufwand: stufe(r.aufwand),
    fortschritt,
    fortschrittHerkunft: herkunft,
    aufgaben: idListe(r.aufgaben),
    bauSitzungen: idListe(r.bauSitzungen),
    teamAuftraege: idListe(r.teamAuftraege),
    ordner: String(r.ordner || ''),
    markierungen: markenListe(r.markierungen),
    erstellt: String(r.erstellt || zeit),
    geaendert: String(r.geaendert || r.erstellt || zeit),
    bewegt: String(r.bewegt || r.erstellt || zeit)
  },
  // Optionale Felder: nur, wenn vorhanden (alte Karten bleiben unverändert)
  'reife' in r ? { reife: reifeNormal(r.reife) } : {},
  'bewertung' in r ? { bewertung: bewertungNormal(r.bewertung) } : {});
}

/**
 * Fortschritt einer Karte. stand.aufgaben: { id: 'erledigt' | 'offen' }, stand.bau: { sitzungsId: status }.
 * Verknüpfte Aufgaben und Bau-Sitzungen gehen vor (erledigt ÷ alle, Bau: fertig = 1, läuft = ½);
 * ohne auswertbare Verknüpfung gilt der von Hand eingestellte Wert, sonst „unklar“.
 */
function fortschrittBerechnen(karte, stand) {
  const s = stand || {};
  const a = s.aufgaben || {}, b = s.bau || {};
  let summe = 0, anzahl = 0, erledigt = 0, aufgabenGezaehlt = 0, bauGezaehlt = 0;
  for (const id of karte.aufgaben || []) {
    if (a[id] !== 'erledigt' && a[id] !== 'offen') continue;
    anzahl++; aufgabenGezaehlt++;
    if (a[id] === 'erledigt') { summe += 1; erledigt++; }
  }
  const bauTeile = [];
  for (const id of karte.bauSitzungen || []) {
    const st = b[id];
    if (!(st in BAU_ANTEIL)) continue;
    anzahl++; bauGezaehlt++;
    summe += BAU_ANTEIL[st];
    bauTeile.push(st === 'fertig' || st === 'beendet' ? 'fertig' : BAU_ANTEIL[st] ? 'läuft' : 'gescheitert');
  }
  if (anzahl) {
    const teile = [];
    if (aufgabenGezaehlt) teile.push(`${erledigt} von ${aufgabenGezaehlt} Aufgabe${aufgabenGezaehlt === 1 ? '' : 'n'} erledigt`);
    if (bauGezaehlt) teile.push(`Bau-Sitzung${bauGezaehlt === 1 ? '' : 'en'}: ${bauTeile.join(', ')}`);
    return { wert: Math.round((summe / anzahl) * 100), herkunft: aufgabenGezaehlt ? 'aufgaben' : 'bau', automatisch: true, detail: teile.join(' · ') };
  }
  if (karte.fortschritt !== null && karte.fortschritt !== undefined) {
    const h = karte.fortschrittHerkunft && karte.fortschrittHerkunft !== 'unklar' ? karte.fortschrittHerkunft : 'manuell';
    return { wert: karte.fortschritt, herkunft: h, automatisch: false, detail: HERKUNFT[h] };
  }
  return { wert: null, herkunft: 'unklar', automatisch: false, detail: HERKUNFT.unklar };
}

/** Je Spalte: Anzahl, Karten mit Wert und Durchschnitt (ganze Prozent, null ohne Werte). werte: { kartenId: wert|null } */
function spaltenStatistik(karten, werte) {
  const r = {};
  for (const s of SPALTEN_IDS) r[s] = { anzahl: 0, mitWert: 0, ohneWert: 0, schnitt: null };
  let summen = {};
  for (const k of karten) {
    const z = r[k.spalte] || r.funke;
    z.anzahl++;
    const w = werte ? werte[k.id] : k.fortschritt;
    if (w === null || w === undefined) { z.ohneWert++; continue; }
    z.mitWert++;
    summen[k.spalte] = (summen[k.spalte] || 0) + w;
  }
  for (const s of SPALTEN_IDS) if (r[s].mitWert) r[s].schnitt = Math.round(summen[s] / r[s].mitWert);
  return r;
}

/** Erreicht eine Karte in „Bereit“ 100 %, schlägt die Wand „Umgesetzt“ vor (verschoben wird nicht automatisch). */
function umsetzenVorschlagen(karte, wert) {
  return karte.spalte === 'bereit' && wert === 100;
}

/** Matrix Wirkung × Aufwand: hoch = 3–5, niedrig = 1–2; fehlt ein Wert → „offen“. */
function quadrant(karte) {
  const w = stufe(karte.wirkung), a = stufe(karte.aufwand);
  if (w === null || a === null) return 'offen';
  if (w >= 3) return a <= 2 ? 'treffer' : 'wuerfe';
  return a <= 2 ? 'nebenbei' : 'lieberNicht';
}

/** Filter der Wand: projekt ('' = alle, '-' = ohne Projekt), quelle ('' = alle), suche (Titel, Text, Projekt, Markierungen). */
function filtern(karten, f) {
  const o = f || {};
  const q = klein(o.suche);
  return karten.filter((k) => (!o.projekt || (o.projekt === '-' ? !k.projekt : k.projekt === o.projekt))
    && (!o.quelle || k.quelle === o.quelle)
    && (!q || klein([k.titel, k.text, k.projekt, (k.markierungen || []).join(' ')].join(' ')).includes(q)));
}

/** Daten für den wöchentlichen Ideen-Rückblick (Routine). werte wie bei spaltenStatistik. */
function rueckblick(karten, werte, jetzt) {
  const t = Date.parse(jetzt || new Date().toISOString());
  const tage = (iso) => (t - Date.parse(iso || 0)) / 86400000;
  const kurz = (k) => ({ id: k.id, titel: k.titel, projekt: k.projekt, spalte: k.spalte, quelle: k.quelle, fortschritt: werte ? werte[k.id] : k.fortschritt });
  const aktiv = karten.filter((k) => k.spalte !== 'archiv');
  const statistik = spaltenStatistik(karten, werte);
  return {
    stand: new Date(t).toISOString(),
    neueDerWoche: karten.filter((k) => tage(k.erstellt) <= 7).map(kurz),
    ohneBewegung14Tage: aktiv.filter((k) => k.spalte !== 'umgesetzt' && tage(k.bewegt || k.erstellt) > 14).map((k) => Object.assign(kurz(k), { tageOhneBewegung: Math.floor(tage(k.bewegt || k.erstellt)) })),
    fortschrittJeSpalte: SPALTEN.map((s) => ({ spalte: s.id, name: s.name, anzahl: statistik[s.id].anzahl, durchschnitt: statistik[s.id].schnitt, ohneWert: statistik[s.id].ohneWert })),
    standUnklar: karten.filter((k) => (k.markierungen || []).includes(MARKE_UNKLAR)).map(kurz)
  };
}

const IdeenLogik = {
  SPALTEN, SPALTEN_IDS, MIT_FORTSCHRITT, QUELLEN, HERKUNFT, MARKE_UNKLAR, MARKE_WERKZEUG, QUADRANTEN, BAU_ANTEIL,
  REIFEGRADE, REIFE_IDS, KRITERIEN, KRITERIEN_IDS, STANDARD_GEWICHTE,
  spalteNormal, quelleNormal, stufe, prozent, idListe, markenListe, titelAusText, karteNormalisieren,
  reifeNormal, bewertungNormal, gewichteNormal, bewertung, nachBewertung, nachReife,
  fortschrittBerechnen, spaltenStatistik, umsetzenVorschlagen, quadrant, filtern, rueckblick
};
// ==== KERN ENDE ====
if (typeof module !== 'undefined' && module.exports) module.exports = IdeenLogik;
if (typeof window !== 'undefined') window.IdeenLogik = IdeenLogik;
})();
