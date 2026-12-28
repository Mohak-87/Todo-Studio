/* Todo Studio – Ideen-Wand im Demo-Modus: Beispielkarten und die Schnittstelle /api/ideen/* im Speicher des Browsers.
   Nutzt dieselbe Logik wie die Zentrale (web/ideenlogik.js). Nichts wird gespeichert. */
'use strict';

const DemoIdeen = (() => {
  const L = window.IdeenLogik;
  const vorTagen = (n) => new Date(Date.now() - n * 86400000).toISOString();
  const PFAD = '/srv/jarvis/mo/projekte/';
  let nr = 100;

  const roh = [
    { id: '166ce69c', titel: 'Making Moves W05 – Präsenz im Raum: Ablauf für den Workshop', text: 'Making Moves W05 – Präsenz im Raum: Ablauf für den Workshop\n\n1. Ankommen und Raum nehmen (10 Min.): Blickkontakt, Stand, Atem.\n2. Spiegelübung in Paaren (15 Min.) mit kurzem Feedback.\n3. Bühne betreten: jeder zweimal, einmal „klein“, einmal „groß“ (20 Min.).\n4. Jury-Blick: Was wirkt präsent? Drei Kriterien gemeinsam festlegen.\n5. Abschluss: ein Satz, den jeder mitnimmt.\n\nOffen: Musikauswahl, Raumgröße, ob die Jury schon beim Workshop dabei ist.', quelle: 'manuell', spalte: 'funke', projekt: 'ideahub', erstellt: vorTagen(16), wirkung: 4, aufwand: 2 },
    { id: 'b7e1a002', titel: 'Geschwisterrabatt für Kinderkurse', text: 'Zweites Kind 30 % günstiger – bindet Familien länger.', quelle: 'brainstorming', spalte: 'funke', projekt: 'tanzschule', wirkung: 4, aufwand: 1, erstellt: vorTagen(1), reife: 'idee', bewertung: { zeitBisKunde: 4, kundennutzen: 3, kosten: 1 } },
    { id: 'b7e1a003', titel: 'Eltern-Kind-Kurs am Samstag', text: 'Eltern tanzen eine Stunde mit ihren Kindern; danach Café.', quelle: 'brainstorming', spalte: 'funke', projekt: 'tanzschule', wirkung: 3, aufwand: 3, erstellt: vorTagen(1) },
    { id: 'c1d2e3f4', titel: 'Newsletter mit Kundenstimmen', text: 'Einmal im Quartal: drei Stimmen, ein Termin, ein Angebot.', quelle: 'gespräch', spalte: 'funke', wirkung: 2, aufwand: 2, erstellt: vorTagen(3) },
    { id: 'd4e5f6a7', titel: 'Seite für Firmenkurse', text: 'Eigene Seite mit Paketen für Teamevents.', quelle: 'gedankenstrom', spalte: 'ausarbeiten', projekt: 'tanzschule', wirkung: 3, aufwand: 2, erstellt: vorTagen(6), bewegt: vorTagen(20) },
    { id: 'e8f9a0b1', titel: 'Tanz-Rallye im Park', text: 'Stationen mit kurzen Choreos, Abschluss-Battle. Vorschlag des Ideen-Teams.', quelle: 'team', spalte: 'ausarbeiten', projekt: 'event-saas-bau', wirkung: 4, aufwand: 4, teamAuftraege: ['auf12345'], erstellt: vorTagen(2), reife: 'konzept' },
    { id: 'f0a1b2c3', titel: 'Probestunde per QR-Code buchen', text: 'Plakat im Schaufenster → Formular → Termin.', quelle: 'gespräch', spalte: 'bereit', projekt: 'tanzschule', wirkung: 4, aufwand: 2, aufgaben: ['t1', 't2', 't3'], erstellt: vorTagen(9), reife: 'mvp', bewertung: { zeitBisKunde: 5, marktvalidierung: 4, umsatzpotenzial: 3, kundennutzen: 4, aufwand: 2, kosten: 1, skalierbarkeit: 3, risiko: 2, automatisierung: 4 } },
    { id: 'p1000001', titel: 'gernda', text: 'GERNDA – Lieblingsorte-Pass. Eine mandantenfähige Loyalty-Plattform: Kundinnen und Kunden sammeln Stempel bei ihren Lieblingsbetrieben, Betriebe verwalten Programme, Standorte und Team, und der Operator betreibt die Plattform.', quelle: 'projektordner', spalte: 'bereit', projekt: 'gernda', ordner: PFAD + 'gernda', markierungen: ['wartet auf apple-account', 'stand unklar'], projektordner: 'gernda', erstellt: vorTagen(0.2), projektInfo: { letzteArbeit: '2026-10-28', letzteArbeitQuelle: 'git', letzteArbeitHinweis: 'Commit „fix(dev): Entwicklungspfade am Projektstamm festmachen“', beschreibungAus: 'README.md', beleg: 'Laut Nutzer fertig, es fehlt nur der Apple-Developer-Account (docs/external-dependencies.md 2.3). Kein Prozentwert in den Dateien.' } },
    { id: 'p1000002', titel: 'personalvermittlung', text: 'Personalvermittlung – Arbeitsplattform mit KI-Unterstützung – Webplattform für eine branchenübergreifende Personalvermittlung in Festanstellungen.', quelle: 'projektordner', spalte: 'bereit', projekt: 'personalvermittlung', ordner: PFAD + 'personalvermittlung', fortschritt: 90, fortschrittHerkunft: 'manuell', projektordner: 'personalvermittlung', erstellt: vorTagen(0.2), projektInfo: { letzteArbeit: '2026-11-19', letzteArbeitQuelle: 'git', letzteArbeitHinweis: 'Commit „Tests und Anleitung für den Schnell-Import“', beschreibungAus: 'README.md', beleg: 'docs/UMSETZUNGSSTAND.md (15.11.2026): 65 von 72 Abnahmekriterien und Anforderungen „implementiert“.' } },
    { id: 'p1000003', titel: 'holding-steuerung', text: 'TAKT – Alles im Takt. – Every business in rhythm. Das Steuerungs-Tool für die Holding: Der Inhaber einer Holding sieht in 30 Sekunden, was mit dem Geld seiner Firmen passiert.', quelle: 'projektordner', spalte: 'umgesetzt', projekt: 'holding-steuerung', ordner: PFAD + 'holding-steuerung', fortschritt: 100, fortschrittHerkunft: 'manuell', markierungen: ['prüfung offen'], projektordner: 'holding-steuerung', erstellt: vorTagen(0.2), projektInfo: { letzteArbeit: '2026-12-03', letzteArbeitQuelle: 'git', letzteArbeitHinweis: 'Commit „MO: TAKT: unabhängige Prüfung aller Bereiche“', beschreibungAus: 'README.md', beleg: 'docs/STAND.md: alle Etappen „fertig“. Prüfbericht 03.12.2026: 3 hohe Funde offen.' } },
    { id: 'p1000004', titel: 'event-saas-bau', text: 'Event-SaaS (Arbeitstitel AREA) – mandantenfähiges Event-Management.', quelle: 'projektordner', spalte: 'umgesetzt', projekt: 'event-saas-bau', ordner: PFAD + 'event-saas-bau', fortschritt: 100, fortschrittHerkunft: 'manuell', projektordner: 'event-saas-bau', erstellt: vorTagen(0.2), projektInfo: { letzteArbeit: '2026-12-02', letzteArbeitQuelle: 'git', letzteArbeitHinweis: 'Commit „Öffentlicher Demo-Betrieb“', beschreibungAus: 'README.md', beleg: 'docs/STAND.md: Etappen 1–8 „fertig“.' } },
    { id: 'p1000005', titel: 'budgetplaner', text: 'Budgetplaner – Persönliche Budget-App für einen Nutzer.', quelle: 'projektordner', spalte: 'umgesetzt', projekt: 'budgetplaner', ordner: PFAD + 'budgetplaner', markierungen: ['stand unklar'], projektordner: 'budgetplaner', bauSitzungen: ['bau-demo'], erstellt: vorTagen(0.2), projektInfo: { letzteArbeit: '2026-11-09', letzteArbeitQuelle: 'git', letzteArbeitHinweis: 'Commit „README: Kontostand …“', beschreibungAus: 'README.md', beleg: 'README: läuft selbst gehostet, MO trägt Ausgaben ein. Kein Fortschrittswert in den Dateien.' } },
    { id: 'p1000006', titel: 'ideahub', text: 'Making Moves – Plattform der gleichnamigen Artist-Development-Journey.', quelle: 'projektordner', spalte: 'ausarbeiten', projekt: 'ideahub', ordner: PFAD + 'ideahub', markierungen: ['stand unklar'], projektordner: 'ideahub', erstellt: vorTagen(0.2), projektInfo: { letzteArbeit: '2026-11-20', letzteArbeitQuelle: 'dateien', letzteArbeitHinweis: 'Datum der jüngsten Datei.', beschreibungAus: 'README.md', beleg: 'README: „Stand: Phase 1 fertig“; zum Finale am 20.11.2026 im Einsatz.' } },
    { id: 'p1000007', titel: 'wortzaehler', text: 'Wortzähler – Kleines Kommandozeilen-Werkzeug.', quelle: 'projektordner', spalte: 'archiv', projekt: 'wortzaehler', ordner: PFAD + 'wortzaehler', markierungen: ['werkzeug'], projektordner: 'wortzaehler', erstellt: vorTagen(0.2), projektInfo: { letzteArbeit: '2026-11-02', letzteArbeitQuelle: 'dateien', letzteArbeitHinweis: 'Datum der jüngsten Datei.', beschreibungAus: 'README.md', beleg: 'Kleines Kommandozeilen-Werkzeug (README); Probe-Bau vom 02.11.2026.' } }
  ];
  let karten = roh.map((k) => L.karteNormalisieren(k));
  const aufgaben = { t1: 'erledigt', t2: 'erledigt', t3: 'offen' };
  const bau = { 'bau-demo': 'fertig' };
  const kopie = (x) => JSON.parse(JSON.stringify(x));
  const jetzt = () => new Date().toISOString();

  function wand() {
    const f = {};
    for (const k of karten) f[k.id] = L.fortschrittBerechnen(k, { aufgaben, bau });
    const werte = {};
    for (const id in f) werte[id] = f[id].wert;
    const st = L.spaltenStatistik(karten, werte);
    return kopie({
      spalten: L.SPALTEN.map((s) => Object.assign({}, s, st[s.id], { mitFortschritt: L.MIT_FORTSCHRITT.includes(s.id) })),
      karten: karten.map((k) => Object.assign({}, k, {
        wert: f[k.id].wert, herkunft: f[k.id].herkunft, automatisch: f[k.id].automatisch, detail: f[k.id].detail,
        umsetzenVorschlag: L.umsetzenVorschlagen(k, f[k.id].wert), quadrant: L.quadrant(k),
        teams: k.teamAuftraege.map((id) => ({ id, titel: 'Ideen-Team: Sommerfest', status: 'fertig' })),
        bau: k.bauSitzungen.map((id) => ({ id, titel: 'Budgetplaner: Kontostand', status: bau[id] || 'laeuft' }))
      })),
      projekte: [...new Set(karten.map((k) => k.projekt).filter(Boolean))].sort(),
      quellen: L.QUELLEN, projekteEingelesen: vorTagen(0.2), googleBereit: true
    });
  }

  function holen(id) { const k = karten.find((x) => x.id === id); if (!k) throw new Error('Karte nicht gefunden.'); return k; }

  function aendern(k, d) {
    for (const f of ['titel', 'text', 'projekt', 'quelle', 'wirkung', 'aufwand', 'markierungen']) if (d[f] !== undefined) k[f] = L.karteNormalisieren(Object.assign({}, k, { [f]: d[f] }))[f];
    if (d.reife !== undefined) { const r = d.reife === '' || d.reife === null ? null : L.reifeNormal(d.reife); if (d.reife && !r) throw new Error('Unbekannter Reifegrad.'); k.reife = r; }
    if (d.bewertung && typeof d.bewertung === 'object') {
      const b = Object.assign({}, k.bewertung || {});
      for (const [f, v] of Object.entries(d.bewertung)) { if (v === null || v === '') delete b[f]; else b[f] = v; }
      k.bewertung = L.bewertungNormal(b);
    }
    if (d.spalte !== undefined) { const s = L.spalteNormal(d.spalte); if (!s) throw new Error('Unbekannte Spalte.'); if (s !== k.spalte) { k.spalte = s; k.bewegt = jetzt(); } }
    if (d.fortschritt !== undefined) { k.fortschritt = L.prozent(d.fortschritt); k.fortschrittHerkunft = k.fortschritt === null ? 'unklar' : 'manuell'; }
    k.geaendert = jetzt();
    return k;
  }

  /** Antwort wie die Zentrale ({ ergebnis, wand }); bei team/bauen zusätzlich der Text für MO. */
  function aufruf(methode, pfad, b) {
    const body = b || {};
    if (pfad === '/api/ideen' && methode === 'GET') return wand();
    if (pfad === '/api/ideen/rueckblick') { const w = wand(); const werte = {}; w.karten.forEach((k) => { werte[k.id] = k.wert; }); return L.rueckblick(karten, werte, jetzt()); }
    const was = pfad.slice('/api/ideen/'.length);
    let ergebnis = null, nachricht = '';
    if (was === 'neu') {
      const text = String(body.text || '').trim(), titel = String(body.titel || '').trim();
      if (!text && !titel) throw new Error('Die Idee ist leer.');
      const k = L.karteNormalisieren(Object.assign({}, body, { id: 'demo' + (nr++), titel: titel || L.titelAusText(text), text: text || titel, erstellt: jetzt() }));
      karten.push(k); ergebnis = k;
    } else if (was === 'aendern') ergebnis = aendern(holen(body.id), body);
    else if (was === 'verschieben') ergebnis = aendern(holen(body.id), { spalte: body.spalte });
    else if (was === 'bestaetigen') {
      const k = aendern(holen(body.id), { spalte: body.spalte, fortschritt: body.fortschritt });
      k.markierungen = k.markierungen.filter((m) => m !== L.MARKE_UNKLAR); k.bestaetigt = jetzt(); ergebnis = k;
    } else if (was === 'loeschen') { const k = holen(body.id); karten = karten.filter((x) => x !== k); ergebnis = { id: k.id, geloescht: k.id }; }
    else if (was === 'aufgabe') { const k = holen(body.id); const id = 'demo-a' + (nr++); k.aufgaben.push(id); aufgaben[id] = 'offen'; ergebnis = { id }; }
    else if (was === 'einlesen') ergebnis = { neu: [], aktualisiert: [], unveraendert: karten.filter((k) => k.quelle === 'projektordner').length, fehlt: [], gesamt: karten.filter((k) => k.quelle === 'projektordner').length };
    else if (was === 'team' || was === 'bauen') {
      const k = holen(body.id);
      nachricht = was === 'team' ? `Team ansetzen für die Idee [${k.id}] „${k.titel}“` : `Bauen: Setz die Idee [${k.id}] „${k.titel}“ als Bau-Wunsch um.`;
      ergebnis = { id: k.id, ok: true };
    } else throw new Error('Unbekannte Ideen-Aktion.');
    return { ergebnis: kopie(ergebnis), wand: wand(), nachricht };
  }

  return { aufruf, wand };
})();
window.DemoIdeen = DemoIdeen;
