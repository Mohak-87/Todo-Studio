/* Todo Studio – Ideen-Wand: reine Anzeige-Regeln der Oberfläche (ohne DOM), im Browser als window.IdeenAnsicht,
   in Node per require/import testbar (tests/ideenansicht.test.mjs). Die Fach-Logik bleibt in ideenlogik.js.
   Regeln aus dem Gestaltungsplan 12/2026:
   - „Stand unklar“ ohne Rauschen: je Spalte ein Chip mit der Zahl DIESER Spalte, Summe = Zahl am Filter „Stand klären“;
     ein dezentes Symbol auf der Karte nur, wenn in der Spalte weniger als die Hälfte betroffen ist.
   - Höchstens ein Status-Symbol auf der kompakten Karte; mehrere Markierungen → ein Sammelsymbol.
   - Ausarbeiten lässt sich nach Wirkung ÷ Aufwand sortieren. */
'use strict';
(function (wurzel) {
  const UNKLAR = 'stand unklar';
  const VORSCHLAG = 'vorschlag-umgesetzt';

  function istUnklar(k) { return !!(k && Array.isArray(k.markierungen) && k.markierungen.includes(UNKLAR)); }

  /** Zahlen für die Chips: { je: { spalte: n }, gesamt } – aus genau den Karten, die die Spalten zeigen. */
  function unklarZahlen(jeSpalte) {
    const je = {};
    let gesamt = 0;
    for (const [s, karten] of Object.entries(jeSpalte || {})) { je[s] = (karten || []).filter(istUnklar).length; gesamt += je[s]; }
    return { je, gesamt };
  }

  /** Dezentes Symbol auf der Karte erlaubt? Nur wenn weniger als die Hälfte der Karten dieser Spalte betroffen ist. */
  function unklarSymbolErlaubt(karten) {
    const n = (karten || []).length;
    if (!n) return false;
    return (karten || []).filter(istUnklar).length * 2 < n;
  }

  /** Bekannte Markierungen → Symbol (Lucide-Name) und kurzer Text. */
  function marke(m) {
    const t = String(m || '').trim();
    const k = t.toLowerCase();
    if (k === UNKLAR) return { id: t, icon: 'kreisFrage', text: 'Stand unklar' };
    if (k === VORSCHLAG) return { id: t, icon: 'kreisHaken', text: '100 % – nach Umgesetzt?' };
    if (k === 'werkzeug') return { id: t, icon: 'schluessel', text: 'Werkzeug' };
    if (k.startsWith('wartet')) return { id: t, icon: 'uhr', text: t.charAt(0).toUpperCase() + t.slice(1) };
    if (k.startsWith('prüfung') || k.startsWith('pruefung')) return { id: t, icon: 'fahne', text: t.charAt(0).toUpperCase() + t.slice(1) };
    if (k === 'ordner fehlt') return { id: t, icon: 'warnung', text: 'Ordner fehlt' };
    return { id: t, icon: 'etikett', text: t.charAt(0).toUpperCase() + t.slice(1) };
  }

  /** Markierungen, die eine Karte zeigen darf (ohne „stand unklar“, außer das Symbol ist in der Spalte erlaubt). */
  function sichtbareMarken(k, { unklarSymbol = false } = {}) {
    const liste = (k.markierungen || []).filter((m) => m !== UNKLAR || unklarSymbol).map(marke);
    if (k.umsetzenVorschlag) liste.push(marke(VORSCHLAG));
    return liste;
  }

  /** Höchstens ein Symbol: keins, das eine, oder ein Sammelsymbol mit Anzahl. */
  function statusSymbol(marken) {
    if (!marken.length) return null;
    if (marken.length === 1) return Object.assign({ sammel: false }, marken[0]);
    return { sammel: true, icon: 'stapel', text: marken.length + ' Hinweise', anzahl: marken.length, liste: marken.map((m) => m.text) };
  }

  /** „W4 · A2“ (fehlende Werte als „–“). */
  function waText(k) { return `W${k.wirkung || '–'} · A${k.aufwand || '–'}`; }
  function waLang(k) { return `Wirkung ${k.wirkung ? k.wirkung + ' von 5' : 'nicht eingeschätzt'}, Aufwand ${k.aufwand ? k.aufwand + ' von 5' : 'nicht eingeschätzt'}`; }

  /** Verhältnis Wirkung ÷ Aufwand; ohne beide Werte null. */
  function verhaeltnis(k) { return k.wirkung && k.aufwand ? k.wirkung / k.aufwand : null; }
  /** Sortiert nach Wirkung ÷ Aufwand (hoch zuerst), bei Gleichstand höhere Wirkung; ohne Werte ans Ende (stabil). */
  function nachVerhaeltnis(karten) {
    return (karten || []).map((k, i) => ({ k, i, v: verhaeltnis(k) })).sort((a, b) => {
      if (a.v === null && b.v === null) return a.i - b.i;
      if (a.v === null) return 1;
      if (b.v === null) return -1;
      return b.v - a.v || (b.k.wirkung || 0) - (a.k.wirkung || 0) || a.i - b.i;
    }).map((x) => x.k);
  }

  /** Kürzel für die Matrix-Punkte am Handy: zwei Zeichen aus dem Titel, eindeutig (sonst mit Ziffer). */
  function kuerzel(karten) {
    const r = {}, vergeben = new Set();
    for (const k of karten || []) {
      const woerter = String(k.titel || '?').replace(/[^\p{L}\p{N}\s-]/gu, ' ').split(/[\s-]+/).filter(Boolean);
      let basis = woerter.length >= 2 ? woerter[0][0] + woerter[1][0] : (woerter[0] || '?').slice(0, 2);
      basis = basis.charAt(0).toUpperCase() + basis.slice(1).toLowerCase();
      let kz = basis, n = 2;
      while (vergeben.has(kz)) kz = basis.charAt(0) + (n++);
      vergeben.add(kz);
      r[k.id] = kz;
    }
    return r;
  }

  const api = { UNKLAR, VORSCHLAG, istUnklar, unklarZahlen, unklarSymbolErlaubt, marke, sichtbareMarken, statusSymbol, waText, waLang, verhaeltnis, nachVerhaeltnis, kuerzel };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else wurzel.IdeenAnsicht = api;
})(typeof window !== 'undefined' ? window : globalThis);
