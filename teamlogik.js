/* Todo Studio – Team-Seite: reine Logik (Kopfzahlen, Fortschritt je Auftrag, Agenten-Status, Laufzeiten, Sitzungen).
   Liest nur den Zustand, den die Zentrale ohnehin schickt (/api/zustand). Im Browser als window.TeamLogik,
   in Node per require (tests/teamseite.test.mjs). */
'use strict';
(function () {
  const LAUFEND = ['geplant', 'laeuft', 'prueft'];                 // Auftrag gilt als „läuft“
  const SITZUNG_AKTIV = ['laeuft', 'wartet', 'bereit', 'frage', 'angehalten', 'unklar'];
  // Status eines Agenten (Fach- oder Unteragent) → eine der vier Anzeigen
  const AGENT = {
    geplant: 'wartet', wartet: 'wartet',
    arbeitet: 'arbeitet', laeuft: 'arbeitet', prueft: 'arbeitet', ueberarbeitet: 'arbeitet',
    fertig: 'fertig', bestanden: 'fertig',
    fehler: 'fehler', abgebrochen: 'fehler', gestoppt: 'fehler'
  };
  const AGENT_TEXT = { wartet: 'wartet', arbeitet: 'arbeitet', fertig: 'fertig', fehler: 'Fehler' };

  // Statuspunkte der Modelle. Die Zentrale antwortet spätestens nach 25 s; danach gilt der letzte Stand nicht mehr als aktuell.
  const MODELLE = [{ id: 'claude', name: 'Claude' }, { id: 'codex', name: 'ChatGPT/Codex' }];
  const MODELLE_FRISCH_MS = 30000;
  const MODELL_ANSAGE = { arbeitet: 'arbeitet gerade', ruht: 'ruht, arbeitet gerade nicht', unbekannt: 'Status unbekannt' };

  /** [{ id, name, status: 'arbeitet'|'ruht'|'unbekannt', ansage }] – ohne aktuelle, gültige Meldung immer „unbekannt“. */
  function modellAnzeige(modelle, alterMs = 0) {
    const aktuell = modelle && alterMs >= 0 && alterMs <= MODELLE_FRISCH_MS;
    return MODELLE.map((m) => {
      const s = aktuell ? modelle[m.id] : '';
      const status = s === 'arbeitet' || s === 'ruht' ? s : 'unbekannt';
      return { ...m, status, ansage: `${m.name}: ${MODELL_ANSAGE[status]}` };
    });
  }

  function agentStatus(s) { return AGENT[String(s || '')] || 'wartet'; }

  function auftragLaeuft(a) { return !!a && LAUFEND.includes(a.status); }

  /**
   * Die drei Zahlen der Kopfzeile.
   * agenten: Fach- und Unteragenten, die gerade arbeiten – aus der Live-Liste der Zentrale (aktiveAgenten) und aus den
   *          Schritten laufender Aufträge; jeder Agent zählt einmal.
   */
  function kopfzahlen(z) {
    z = z || {};
    const aktiv = new Set();
    for (const [id, st] of Object.entries(z.aktiveAgenten || {})) if (agentStatus(st) === 'arbeitet') aktiv.add(id);
    const laufend = (z.auftraege || []).filter(auftragLaeuft);
    for (const a of laufend) {
      for (const s of a.schritte || []) {
        if (agentStatus(s.status) === 'arbeitet') aktiv.add(s.agentId || s.name);
        for (const u of s.unter || []) if (agentStatus(u.status) === 'arbeitet') aktiv.add(u.agentId || u.name);
      }
    }
    return {
      agenten: aktiv.size,
      auftraege: laufend.length,
      freigaben: (z.vorschlaege || []).filter((v) => v.status === 'offen').length
    };
  }

  /**
   * Fortschritt eines Auftrags: fertige Schritte (auch mit Fehler abgeschlossene) von allen, plus Qualitätsprüfung als
   * eigener Schritt, wenn sie angesetzt ist. Text: „Schritt 2 von 4“ (Kette) bzw. „2 von 4 fertig“ (parallel).
   */
  function fortschritt(a) {
    const schritte = (a && a.schritte) || [];
    const mitPruefung = !!(a && (a.pruefen || a.pruefung));
    const gesamt = schritte.length + (mitPruefung ? 1 : 0);
    const fertigSchritte = schritte.filter((s) => ['fertig', 'fehler'].includes(agentStatus(s.status))).length;
    const pruefungFertig = mitPruefung && a.pruefung && ['bestanden', 'ueberarbeitet', 'fehler'].includes(a.pruefung.status) ? 1 : 0;
    let fertig = fertigSchritte + pruefungFertig;
    if (a && ['fertig', 'teilweise', 'fehler'].includes(a.status)) fertig = gesamt;
    const prozent = gesamt ? Math.round(fertig / gesamt * 100) : 0;
    let text;
    if (!gesamt) text = 'Noch keine Schritte';
    else if (fertig >= gesamt) text = `Alle ${gesamt} Schritte abgeschlossen`;
    else if (a.status === 'prueft' || (fertigSchritte === schritte.length && mitPruefung)) text = `Schritt ${gesamt} von ${gesamt}: Qualitätsprüfung`;
    else if (a.ablauf === 'kette') {
      const i = schritte.findIndex((s) => !['fertig', 'fehler'].includes(agentStatus(s.status)));
      text = `Schritt ${i + 1} von ${gesamt}`;
    } else text = `${fertig} von ${gesamt} fertig`;
    return { fertig, gesamt, prozent, text };
  }

  /** Laufzeit in Worten: „unter 1 Min.“, „12 Min.“, „1 Std. 5 Min.“, „2 Tg. 3 Std.“. */
  function dauerText(ms) {
    if (!Number.isFinite(ms) || ms < 0) return '–';
    const min = Math.floor(ms / 60000);
    if (min < 1) return 'unter 1 Min.';
    if (min < 60) return `${min} Min.`;
    const std = Math.floor(min / 60);
    if (std < 24) return `${std} Std.${min % 60 ? ' ' + (min % 60) + ' Min.' : ''}`;
    return `${Math.floor(std / 24)} Tg.${std % 24 ? ' ' + (std % 24) + ' Std.' : ''}`;
  }

  function laufzeit(start, ende, jetzt) {
    const s = Date.parse(start || '');
    if (!Number.isFinite(s)) return '–';
    const e = ende ? Date.parse(ende) : (jetzt || Date.now());
    return dauerText(e - s);
  }

  /** Laufende Claude- und Bau-Sitzungen (inkl. Rückfrage/angehalten), neueste zuerst. */
  function sitzungenAktiv(sitzungen) {
    return (sitzungen || []).filter((s) => SITZUNG_AKTIV.includes(s.status)).slice().reverse();
  }

  /** Abgeschlossene Aufträge (bzw. Sitzungen) der letzten `tage` Tage, neueste zuerst. */
  function fertigZuletzt(liste, tage, jetzt) {
    const grenze = (jetzt || Date.now()) - (tage || 3) * 86400000;
    return (liste || []).filter((a) => !auftragLaeuft(a) && !SITZUNG_AKTIV.includes(a.status) && Date.parse(a.ende || a.start || 0) >= grenze)
      .sort((x, y) => String(y.ende || y.start || '').localeCompare(String(x.ende || x.start || '')));
  }

  /** Bestes Endergebnis eines Auftrags für den Bibliotheks-Link: letzter Schritt mit Ergebnis (Kette: der letzte). */
  function endergebnis(a) {
    const mit = ((a && a.schritte) || []).filter((s) => s.ergebnisId);
    return mit.length ? mit[mit.length - 1].ergebnisId : '';
  }

  const TeamLogik = { LAUFEND, SITZUNG_AKTIV, AGENT_TEXT, agentStatus, auftragLaeuft, kopfzahlen, fortschritt, dauerText, laufzeit, sitzungenAktiv, fertigZuletzt, endergebnis, modellAnzeige, MODELLE_FRISCH_MS };
  if (typeof module !== 'undefined' && module.exports) module.exports = TeamLogik;
  if (typeof window !== 'undefined') window.TeamLogik = TeamLogik;
})();
