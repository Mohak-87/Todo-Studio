/* Todo Studio – Weltkugel: reine Logik (Punktarten, Prüfung der Orte, Bündeln, Öffnen).
   AUTOMATISCH ERZEUGT aus zentrale/lib/weltlogik.mjs – nicht hier ändern, sondern dort und dann:
   node werkzeuge/logik-kopieren.mjs */
'use strict';
(function () {
// ==== KERN ANFANG ====
const WK_ARTEN = {
  rot: { name: 'Großer Einfluss', hilfe: 'Meldung mit großem Einfluss auf das Weltgeschehen', farbe: '#ef4444' },
  gruen: { name: 'Positive Nachricht', hilfe: 'Gute Nachricht', farbe: '#22c55e' },
  orange: { name: 'Weitere Meldung', hilfe: 'Übrige Meldungen des Lageberichts', farbe: '#f59e0b' },
  blau: { name: 'Zu Ihrer Frage', hilfe: 'Orte zu Ihrer Frage nach einem Weltthema', farbe: '#3b82f6' }
};
const WK_ART_IDS = ['rot', 'gruen', 'orange', 'blau'];
const WK_RANG = { rot: 0, blau: 1, gruen: 2, orange: 3 };          // welche Farbe ein Bündel trägt
const WK_MAX_PUNKTE = 40;          // auf der Kugel
const WK_MAX_GESPROCHEN = 8;       // Orte, die MO im gesprochenen Text nennt
const WK_JE_LAND = 3;              // Hauptmeldungen je Land
const WK_MIN_PUNKTE = 3;           // so viele sollen es mindestens sein, wenn die Quellen es hergeben
const WK_BUENDEL_KM = 10;          // Punkte näher als das gelten als „derselbe Ort“ (Krefeld und Düsseldorf bleiben getrennt)
const WK_ALIAS = { rot: 'rot', red: 'rot', gruen: 'gruen', 'grün': 'gruen', green: 'gruen', orange: 'orange', blau: 'blau', blue: 'blau' };

function wkArtNormal(a, standard) {
  const k = String(a == null ? '' : a).trim().toLowerCase();
  return WK_ALIAS[k] || standard || 'orange';
}

function wkLinkNormal(u) {
  const s = String(u || '').trim();
  return /^https?:\/\/[^\s<>"']+$/i.test(s) && s.length <= 500 ? s : '';
}

function wkDatumNormal(d) {
  const s = String(d || '').trim();
  if (/^\d{4}-\d{2}-\d{2}([T ][\d:.]+(Z|[+-]\d{2}:?\d{2})?)?$/.test(s)) return s.slice(0, 16).replace(' ', 'T');
  return '';
}

function wkKurz(s, max) {
  const t = String(s == null ? '' : s).replace(/\s+/g, ' ').trim();
  return t.length <= max ? t : t.slice(0, max - 1).replace(/[\s,;:.–-]+$/, '') + '…';
}

/**
 * Feld „orte“ prüfen und normalisieren. Ungültige Koordinaten fallen weg, „art“ wird auf rot|gruen|orange|blau gebracht
 * (sonst standardArt), Quellen nur als http(s)-Link, Datum als JJJJ-MM-TT[THH:MM]. Höchstens max Punkte.
 */
function wkOrteNormalisieren(liste, { standardArt = 'orange', max = WK_MAX_PUNKTE } = {}) {
  const r = [];
  for (const o of Array.isArray(liste) ? liste : []) {
    if (!o || typeof o !== 'object') continue;
    const lat = +o.lat, lon = +o.lon;
    if (o.lat === '' || o.lon === '' || o.lat == null || o.lon == null) continue;
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) continue;
    const p = { name: wkKurz(o.name, 60), lat: Math.round(lat * 100) / 100, lon: Math.round(lon * 100) / 100, text: wkKurz(o.text, 220), art: wkArtNormal(o.art, standardArt) };
    if (o.titel) p.titel = wkKurz(o.titel, 180);
    const q = wkLinkNormal(o.quelle);
    if (q) p.quelle = q;
    if (o.quelleName) p.quelleName = wkKurz(o.quelleName, 60);
    const d = wkDatumNormal(o.datum);
    if (d) p.datum = d;
    if (o.ebene) p.ebene = wkKurz(o.ebene, 20);
    r.push(p);
    if (r.length >= max) break;
  }
  return r;
}

function wkEntfernungKm(a, b) {
  const g = Math.PI / 180, dLat = (b.lat - a.lat) * g, dLon = (b.lon - a.lon) * g;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * g) * Math.cos(b.lat * g) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Punkte am selben Ort bündeln. Ein Bündel trägt die wichtigste Farbe (rot vor blau vor grün vor orange). */
function wkBuendeln(punkte, km = WK_BUENDEL_KM) {
  const buendel = [];
  for (const p of punkte || []) {
    const b = buendel.find((x) => wkEntfernungKm(x, p) <= km);
    if (b) b.punkte.push(p);
    else buendel.push({ lat: p.lat, lon: p.lon, name: p.name, punkte: [p] });
  }
  for (const b of buendel) {
    b.punkte.sort((x, y) => WK_RANG[x.art] - WK_RANG[y.art]);
    b.art = b.punkte[0].art;
    b.arten = [...new Set(b.punkte.map((p) => p.art))];
  }
  return buendel;
}

/**
 * Lagebericht: Kugelpunkte aus den Quellen (alle orange, mit Link) mit MOs Orten zusammenführen.
 * - MO-Ort mit demselben Quellenlink → färbt diesen Punkt (und darf Titel/Satz schärfen).
 * - MO-Ort mit eigenem Link (z. B. Websuche als Ersatz) → kommt dazu.
 * - MO-Ort ohne Link → färbt höchstens einen noch orangen Quellenpunkt am selben Ort; sonst entfällt er (nichts erfinden).
 * Danach höchstens WK_JE_LAND Punkte je Land/Ort-Schlüssel und WK_MAX_PUNKTE insgesamt; gefärbte zuerst behalten.
 */
function wkLageZusammenfuehren(quellenPunkte, moOrte, { max = WK_MAX_PUNKTE, jeLand = WK_JE_LAND } = {}) {
  const punkte = (quellenPunkte || []).map((p) => ({ ...p, art: wkArtNormal(p.art, 'orange') }));
  const nachLink = new Map(punkte.filter((p) => p.quelle).map((p) => [p.quelle, p]));
  for (const o of moOrte || []) {
    const mo = { ...o, art: wkArtNormal(o.art, 'orange') };
    const gleich = mo.quelle && nachLink.get(mo.quelle);
    if (gleich) {
      gleich.art = mo.art;
      if (mo.text) gleich.text = mo.text;
      if (mo.titel) gleich.titel = mo.titel;
      gleich.vonMo = true;
    } else if (mo.quelle) {
      const neu = { ...mo, land: mo.land || mo.name, vonMo: true };
      punkte.push(neu); nachLink.set(mo.quelle, neu);
    } else {
      // gleiches Land (falls bekannt) oder in der Nähe
      const nah = punkte.find((p) => p.art === 'orange' && !p.vonMo && ((mo.land && p.land === mo.land) || wkEntfernungKm(p, mo) <= 300));
      if (nah) { nah.art = mo.art; nah.vonMo = true; }
    }
  }
  // gefärbte (rot, grün) zuerst, dann die Reihenfolge der Quellen
  const sortiert = punkte.map((p, i) => ({ p, i })).sort((a, b) => (WK_RANG[a.p.art] - WK_RANG[b.p.art]) || (a.i - b.i)).map((x) => x.p);
  const jeSchluessel = new Map();
  const r = [];
  for (const p of sortiert) {
    const k = p.land || p.name;
    const n = jeSchluessel.get(k) || 0;
    if (n >= jeLand) continue;
    jeSchluessel.set(k, n + 1);
    r.push(p);
    if (r.length >= max) break;
  }
  return r;
}

// „Zeig mir die Weltkugel“, „öffne die Erde“, „Weltkarte zeigen“ …
const WK_BEFEHL = /(?:^|[\s,.!?„])(zeig\w*|öffne\w*|oeffne\w*|bring\w*|hol\w*)\b[^.?!]{0,40}\b(welt-?kugel|weltkarte|erdkugel|globus|die (?:welt|erde))\b|\b(welt-?kugel|erdkugel|globus|weltkarte)\b[^.?!]{0,20}\b(zeigen|öffnen|oeffnen|an)\b/i;
function wkIstKugelBefehl(text) { return WK_BEFEHL.test(String(text || '')); }

// Gezielte Frage nach einem Weltthema (Konflikt, Wahl, Katastrophe, Wirtschaft …) – nicht Reise, Termin oder Wetter
const WK_THEMA = /\b(krieg\w*|konflikt\w*|kämpf\w*|kaempf\w*|angriff\w*|waffenruhe|waffenstillstand|frieden\w*|wahl|wahlen|wahlkampf|präsident\w*|praesident\w*|regierung\w*|putsch|protest\w*|unruhen|sanktion\w*|zoll\w*|handelsstreit|nato|uno?\b|un-\w+|eu-\w+|gipfel\w*|krise\w*|erdbeben|tsunami|hurrikan\w*|taifun\w*|überschwemm\w*|ueberschwemm\w*|dürre|duerre|hunger\w*|flüchtling\w*|fluechtling\w*|klima\w*|epidemie|pandemie|ausbruch|inflation|wirtschaft\w*|weltlage|geopoliti\w*|atom\w*|nuklear\w*|terror\w*|weltgeschehen|nahost|naher osten|gaza|westjordanland|ukraine|russland|sudan|darfur|jemen|syrien|iran|israel|taiwan|nordkorea|kongo|sahel|haiti|venezuela|afghanistan)\b|\b(lage|situation)\s+(in|im|auf|der|des)\b/i;
const WK_FRAGE = /\?|^(wie|was|wo|warum|wieso|weshalb|welche\w*|wer|erklär\w*|erklaer\w*|erzähl\w*|erzaehl\w*|gibt es|steht|ist)\b|\b(lage in|lage im|los in|los im|stand in|stand im|news zu|nachrichten zu|neues aus)\b/i;
const WK_NICHT_THEMA = /\b(reise\w*|urlaub\w*|flug\w*|hotel\w*|termin\w*|meeting\w*|besprechung\w*|wetter|restaurant\w*|anfahrt|route|zug\w*verbindung)\b/i;
function wkIstWeltthemaFrage(text) {
  const t = String(text || '').trim();
  return !!t && WK_FRAGE.test(t) && WK_THEMA.test(t) && !WK_NICHT_THEMA.test(t);
}

/**
 * Art der Kugel an einer Antwort von MO (setzt die Zentrale):
 * 'befehl' – der Nutzer hat die Kugel ausdrücklich verlangt; 'thema' – gezielte Frage zu einem Weltthema
 * (MO hat Orte blau markiert oder die Frage ist eindeutig ein Weltthema); 'lage' – Lagebericht (nur Kugel-Symbol);
 * 'ort' – sonstiger Ortsbezug (Reise, Termin …, nur Kugel-Symbol); '' – keine Orte.
 */
function wkKugelArt({ text = '', orte = [], lagebericht = false } = {}) {
  if (wkIstKugelBefehl(text)) return 'befehl';
  if (!orte.length) return '';
  if (lagebericht) return 'lage';
  if (orte.some((o) => o.art === 'blau') || wkIstWeltthemaFrage(text)) return 'thema';
  return 'ort';
}

/** Öffnet sich die Kugel bei dieser Nachricht von selbst? Nur bei ausdrücklichem Wunsch (b) oder Themenfrage (c), nur frisch. */
function wkOeffnetVonSelbst(m, { jetzt = Date.now(), frischMs = 120000 } = {}) {
  if (!m || m.von !== 'jarvis') return false;
  if (!(m.kugel === 'befehl' || m.kugel === 'thema')) return false;
  return jetzt - Date.parse(m.zeit || 0) < frischMs;
}

/** Bekommt die Nachricht ein kleines Kugel-Symbol (öffnet erst beim Antippen)? */
function wkHatKugelSymbol(m) { return !!(m && m.von === 'jarvis' && Array.isArray(m.orte) && m.orte.length); }

const WeltLogik = {
  ARTEN: WK_ARTEN, ART_IDS: WK_ART_IDS, RANG: WK_RANG, MAX_PUNKTE: WK_MAX_PUNKTE, MAX_GESPROCHEN: WK_MAX_GESPROCHEN, JE_LAND: WK_JE_LAND,
  MIN_PUNKTE: WK_MIN_PUNKTE, BUENDEL_KM: WK_BUENDEL_KM,
  artNormal: wkArtNormal, linkNormal: wkLinkNormal, datumNormal: wkDatumNormal, orteNormalisieren: wkOrteNormalisieren,
  entfernungKm: wkEntfernungKm, buendeln: wkBuendeln, lageZusammenfuehren: wkLageZusammenfuehren,
  istKugelBefehl: wkIstKugelBefehl, istWeltthemaFrage: wkIstWeltthemaFrage, kugelArt: wkKugelArt,
  oeffnetVonSelbst: wkOeffnetVonSelbst, hatKugelSymbol: wkHatKugelSymbol
};
// ==== KERN ENDE ====
if (typeof module !== 'undefined' && module.exports) module.exports = WeltLogik;
if (typeof window !== 'undefined') window.WeltLogik = WeltLogik;
})();
