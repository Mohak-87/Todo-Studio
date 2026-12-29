/* Demo-Zentrale: simuliert MO, Sub-Agenten, Freigaben und eine Claude-Sitzung – rein im Browser, nichts verlässt das Gerät. */
'use strict';

const DemoZentrale = (() => {
  let nr = 0;
  const ereignisse = [];
  const jetzt = () => new Date().toISOString();
  const agenten = [
    ['aufgaben', 'Aufgaben-Agent', 'Legt Aufgaben in Google Tasks an, ändert sie und hakt sie ab. Löschen nur nach Freigabe.'],
    ['termine', 'Termin-Agent', 'Liest den Google Kalender und trägt neue Termine ein. Ändern und Löschen nur nach Freigabe.'],
    ['mails', 'Mail-Agent', 'Liest ungelesene Gmail-Nachrichten. Nur lesen – sendet und löscht nie.'],
    ['ideen', 'Ideen-Agent', 'Verwaltet den Ideen- und Erinnerungsspeicher.'],
    ['planer', 'Planer-Agent', 'Erstellt Tagesplan und morgendliches Briefing.'],
    ['impuls', 'Impuls-Agent', 'Meldet sich von selbst: Termin-Erinnerungen, neue wichtige Mails, Konflikte, freie Lücken – mit Vorschlag.'],
    ['freigabe', 'Freigabe-Wächter', 'Prüft jeden Vorschlag und lässt nur ausdrücklich freigegebene Schritte ausführen.'],
    ['waechter', 'Sitzungs-Wächter', 'Überwacht laufende Claude-Sitzungen auf Fehler, Zeitlimit und Stillstand.'],
    ['promptstudio', 'Prompt.Studio', 'Schreibt aus Ihren Aussagen einsatzbereite Prompts mit Ampel, Rückfragen und Platzhaltern – nur auf ausdrücklichen Wunsch („baue mir einen Prompt“, „verbessere meinen Prompt“). Führt nie selbst aus.'],
    ['bau', 'Bau-Leiter', 'Setzt einen freigegebenen Prompt in einer neuen Claude-Code-Sitzung um – je Projekt ein eigener Unterordner in Downloads. Meldet Zwischenstände, setzt nach Abbrüchen fort, testet nur auf Zuruf.'],
    ['bote', 'Briefkasten-Agent', 'Hält die Verbindung zum Google-Skript für Apple Watch und Briefing.']
  ].map(([id, name, aufgabe]) => ({ id, name, aufgabe, art: 'fest', status: 'bereit', zuletzt: jetzt(), letzteAktion: '' }));
  const z = { jarvis: { status: 'bereit' }, vorschlaege: [], sitzungen: [], chat: [], ordner: ['todo-studio', 'kunden-website'], maxSitzungen: 3, google: true,
    auftraege: [], aktiveAgenten: {}, ntfy: { an: false, kanal: 'jarvis-demo0000000000000000' } };
  const bibliothek = [];
  const heuteTag = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  const aufgabenStatus = { a1: { status: 'arbeit', datum: heuteTag() }, a8: { status: 'wartet', datum: heuteTag() } };
  // Weltkugel: Beispiel-Meldungen (frei erfunden, nur für die Demo – die echte Zentrale nimmt abgerufene Quellen mit Link)
  const B = (pfad) => 'https://example.org/demo/' + pfad;
  const tagMit = (h, m) => { const d = new Date(); d.setHours(h, m, 0, 0); return d.toISOString().slice(0, 16); };
  function demoWeltlage() {
    return [
      { name: 'Kyjiw', lat: 50.45, lon: 30.52, art: 'rot', titel: 'Beispiel: Großangriff auf die Energieversorgung', text: 'In der Nacht fielen in mehreren Regionen Strom und Heizung aus.', quelle: B('kyjiw-energie'), quelleName: 'Beispielquelle', datum: tagMit(7, 10) },
      { name: 'Kyjiw', lat: 50.45, lon: 30.52, art: 'orange', titel: 'Beispiel: Neue Gespräche über Gefangenenaustausch', text: 'Beide Seiten bestätigen ein Treffen in der kommenden Woche.', quelle: B('kyjiw-austausch'), quelleName: 'Beispielquelle', datum: tagMit(8, 5) },
      { name: 'Washington', lat: 38.90, lon: -77.04, art: 'rot', titel: 'Beispiel: Neue Zölle auf Halbleiter angekündigt', text: 'Die Maßnahme betrifft Lieferketten in Asien und Europa.', quelle: B('zoelle'), quelleName: 'Beispielquelle', datum: tagMit(6, 40) },
      { name: 'Nairobi', lat: -1.29, lon: 36.82, art: 'gruen', titel: 'Beispiel: Impfkampagne erreicht Millionen Kinder', text: 'Die Gesundheitsbehörde meldet die höchste Quote seit Jahren.', quelle: B('impfung'), quelleName: 'Beispielquelle', datum: tagMit(9, 15) },
      { name: 'Brasília', lat: -15.79, lon: -47.88, art: 'gruen', titel: 'Beispiel: Abholzung im Amazonas deutlich gesunken', text: 'Satellitendaten zeigen den niedrigsten Stand seit zehn Jahren.', quelle: B('amazonas'), quelleName: 'Beispielquelle', datum: tagMit(5, 50) },
      { name: 'Peking', lat: 39.90, lon: 116.40, art: 'orange', titel: 'Beispiel: Exportzahlen über den Erwartungen', text: 'Vor allem die Ausfuhren nach Südostasien legten zu.', quelle: B('exporte'), quelleName: 'Beispielquelle', datum: tagMit(4, 30) },
      { name: 'Tokio', lat: 35.68, lon: 139.69, art: 'orange', titel: 'Beispiel: Notenbank lässt Zinsen unverändert', text: 'Die Entscheidung fiel einstimmig.', quelle: B('zinsen'), quelleName: 'Beispielquelle', datum: tagMit(5, 5) },
      { name: 'Paris', lat: 48.86, lon: 2.35, art: 'orange', titel: 'Beispiel: Streik im Nahverkehr angekündigt', text: 'Betroffen sind Metro und Regionalzüge am Donnerstag.', quelle: B('streik'), quelleName: 'Beispielquelle', datum: tagMit(7, 45) },
      { name: 'Berlin', lat: 52.52, lon: 13.40, art: 'orange', titel: 'Beispiel: Bundestag berät Haushalt 2027', text: 'Die Opposition kündigt Änderungsanträge an.', quelle: B('haushalt'), quelleName: 'Beispielquelle', datum: tagMit(8, 30) },
      { name: 'Berlin', lat: 52.52, lon: 13.40, art: 'gruen', titel: 'Beispiel: Arbeitslosigkeit sinkt im November', text: 'Die Zahl ist so niedrig wie seit zwei Jahren nicht.', quelle: B('arbeitsmarkt'), quelleName: 'Beispielquelle', datum: tagMit(9, 0) },
      { name: 'Düsseldorf', lat: 51.23, lon: 6.77, art: 'orange', titel: 'Beispiel: Landtag beschließt Schulgesetz', text: 'Mehr Lehrkräfte für Grundschulen ab dem Sommer.', quelle: B('schulgesetz'), quelleName: 'Beispielquelle', datum: tagMit(7, 20) },
      { name: 'Krefeld', lat: 51.33, lon: 6.56, art: 'orange', titel: 'Beispiel: Weihnachtsmarkt öffnet länger', text: 'An den Adventssamstagen bis 22 Uhr.', quelle: B('weihnachtsmarkt'), quelleName: 'Beispielquelle', datum: tagMit(6, 55) },
      { name: 'Krefeld', lat: 51.33, lon: 6.56, art: 'orange', titel: 'Beispiel: Baustelle an der Rheinstraße', text: 'Umleitung für zwei Wochen eingerichtet.', quelle: B('baustelle'), quelleName: 'Beispielquelle', datum: tagMit(6, 20) }
    ];
  }
  function demoThema() {
    return [
      { name: 'Khartum', lat: 15.50, lon: 32.56, art: 'blau', titel: 'Beispiel: Kämpfe um die Hauptstadt', text: 'Die Versorgungslage in Khartum bleibt angespannt.', quelle: B('sudan-khartum'), quelleName: 'Beispielquelle', datum: tagMit(6, 0) },
      { name: 'El Fasher', lat: 13.63, lon: 25.35, art: 'blau', titel: 'Beispiel: Hilfskonvoi erreicht Darfur', text: 'Erstmals seit Wochen kommen Lebensmittel an.', quelle: B('sudan-darfur'), quelleName: 'Beispielquelle', datum: tagMit(8, 0) },
      { name: 'Port Sudan', lat: 19.62, lon: 37.22, art: 'blau', titel: 'Beispiel: Regierung arbeitet von der Küste aus', text: 'Ministerien sind seit Monaten nach Port Sudan verlegt.', quelle: B('sudan-port'), quelleName: 'Beispielquelle' }
    ];
  }

  // Team-Seite: ein gestern fertig gewordener Auftrag (Ergebnis in der Bibliothek) und eine laufende Bau-Sitzung
  const vorStd = (h) => new Date(Date.now() - h * 3600000).toISOString();
  bibliothek.push(
    { id: 'b-alt1', auftragId: 'a-alt', agentId: 'markt.wettbewerb', agentName: 'Wettbewerbs-Analyst', bereich: 'Markt & Strategie', titel: 'Wettbewerbs-Analyst: Preise der Tanzschulen in Krefeld', zeit: vorStd(26), inhalt: '## Preise im Vergleich\n\n| Schule | Monatsbeitrag |\n|---|---|\n| A | 49 € |\n| B | 55 € |\n\n(Demo-Ergebnis)', auszug: 'Preise im Vergleich: Schule A 49 €, Schule B 55 € …' },
    { id: 'b-alt2', auftragId: 'a-alt', agentId: 'vertrieb.angebot', agentName: 'Angebots-Schreiber', bereich: 'Vertrieb', titel: 'Angebots-Schreiber: Preise der Tanzschulen in Krefeld', zeit: vorStd(25.6), inhalt: '## Empfehlung\n\nEinstiegsangebot 45 € mit Probemonat.\n\n(Demo-Ergebnis)', auszug: 'Empfehlung: Einstiegsangebot 45 € mit Probemonat …' }
  );
  z.auftraege.push({ id: 'a-alt', titel: 'Preise der Tanzschulen in Krefeld', ablauf: 'kette', modus: 'schnell', status: 'fertig', start: vorStd(26.3), ende: vorStd(25.5), pruefen: false,
    schritte: [{ agentId: 'markt.wettbewerb', name: 'Wettbewerbs-Analyst', status: 'fertig', ergebnisId: 'b-alt1', fehler: '' }, { agentId: 'vertrieb.angebot', name: 'Angebots-Schreiber', status: 'fertig', ergebnisId: 'b-alt2', fehler: '' }] });
  z.sitzungen.push({ id: 's-bau', art: 'bau', titel: 'Kundenportal: Login-Seite', ziel: 'Login-Seite mit Passwort-Vergessen bauen', ordner: 'kunden-website', pfad: 'kundenportal', rechte: 'bauen', hoechstMin: 30, status: 'laeuft', phase: 'bau',
    haengt: false, start: new Date(Date.now() - 23 * 60000).toISOString(), letzteZeilen: ['→ Edit login.html', '→ Bash node --test'], ausgabe: ['Gestartet'], auftrag: 'Login-Seite bauen', ergebnis: '', fehler: '',
    live: { plan: [{ text: 'Formular bauen', status: 'fertig' }, { text: 'Passwort vergessen', status: 'fertig' }, { text: 'Tests schreiben', status: 'laeuft' }, { text: 'Anleitung', status: 'offen' }], jetzt: 'Führt die Tests aus', gedanke: '', schritte: [] } });
  const KATALOG = window.DEMO_KATALOG || { version: 'leer', bereiche: [] };
  const katalogAgent = (id) => { for (const b of KATALOG.bereiche) { const a = b.agenten.find((x) => x.id === id); if (a) return { ...a, bereichName: b.name }; } return null; };

  /** Nur für Vorführung und Tests: alles ruht – laufende Aufträge und Sitzungen enden, kein Agent arbeitet. */
  function ruhe() {
    for (const a of z.auftraege) if (['geplant', 'laeuft', 'prueft'].includes(a.status)) { a.status = 'fertig'; for (const s of a.schritte || []) if (s.status === 'arbeitet') s.status = 'fertig'; }
    for (const s of z.sitzungen) if (s.status === 'laeuft') { s.status = 'fertig'; s.ergebnis = s.ergebnis || 'Demo: beendet'; }
    for (const id of Object.keys(z.aktiveAgenten)) delete z.aktiveAgenten[id];
    ereignis('auftrag');
    return true;
  }

  /** Nur für Vorführung und Tests: ein Team arbeitet sofort und bleibt aktiv (kein Ablauf, keine Ergebnisse). */
  function teamVorfuehren({ titel = 'Vorführung', ablauf = 'parallel', schritte = [] } = {}) {
    const auftrag = { id: 'a' + (nr + 1), titel, ablauf, status: 'laeuft', start: jetzt(), schritte: schritte.map((s) => ({ agentId: s.agentId, name: s.name || (katalogAgent(s.agentId) || {}).name || s.agentId, status: s.status || 'arbeitet', fehler: '', ergebnisId: null })) };
    for (const s of auftrag.schritte) if (s.status === 'arbeitet') z.aktiveAgenten[s.agentId] = 'arbeitet';
    z.auftraege.push(auftrag);
    ereignis('auftrag');
    return auftrag.id;
  }

  function teamStarten(v) {
    const auftrag = { id: 'a' + (nr + 1), titel: v.titel, ablauf: v.ablauf, status: 'laeuft', start: jetzt(), schritte: v.schritte.map((s) => ({ agentId: s.agentId, name: s.name, status: 'geplant', fehler: '', ergebnisId: null })) };
    z.auftraege.push(auftrag);
    ereignis('auftrag');
    const texte = {"marketing.zielgruppe": "## Zielgruppen PLUGGED\n\n1. **Crews (16–25)** – wollen Bühne und Battle-Erfahrung. Kanal: Instagram, TikTok.\n2. **Fans & Familien** – wollen Show-Erlebnis. Kanal: Instagram, lokale Presse.\n3. **Tanzschulen** – wollen Sichtbarkeit für ihre Teams. Kanal: E-Mail, persönliche Ansprache.", "branding.slogan": "## Slogans\n\n- „Plug in. Stand out.“\n- „Eine Bühne. Alle Styles.“\n- „Dein Moment. Live in Krefeld.“ (Annahme: Austragung in Krefeld)\n\n**Empfehlung:** „Plug in. Stand out.“ – kurz, international, passt zum Namen.", "instagram.redaktionsplan": "## 4-Wochen-Plan Instagram\n\n| Woche | Reel | Story |\n|---|---|---|\n| 1 | Teaser Halle | Umfrage Lieblingsstyle |\n| 2 | Crew-Vorstellung | Countdown |\n| 3 | Jury-Reveal | Q&A |\n| 4 | Ticket-Endspurt | Behind the Scenes |"};
    auftrag.schritte.forEach((s, i) => {
      setTimeout(() => { s.status = 'arbeitet'; z.aktiveAgenten[s.agentId] = 'arbeitet'; ereignis('fachagent', { agent: s.agentId, status: 'arbeitet' }); ereignis('auftrag'); }, 1200 + i * 8000);
      setTimeout(() => {
        const id = 'b' + (nr + 1);
        bibliothek.push({ id, auftragId: auftrag.id, agentId: s.agentId, agentName: s.name, bereich: (katalogAgent(s.agentId) || {}).bereichName || '', titel: `${s.name}: ${auftrag.titel}`, zeit: jetzt(), inhalt: texte[s.agentId] || 'Demo-Ergebnis.', auszug: (texte[s.agentId] || '').replace(/[#*|]/g, '').slice(0, 200) });
        s.status = 'fertig'; s.ergebnisId = id; z.aktiveAgenten[s.agentId] = 'fertig';
        ereignis('fachagent', { agent: s.agentId, status: 'fertig' }); ereignis('auftrag');
        if (auftrag.schritte.every((x) => x.status === 'fertig')) {
          auftrag.status = 'fertig'; ereignis('auftrag');
          (async () => {
            agent('jarvis', 'denkt', 'Fasst zusammen');
            await tippen('Das Team ist fertig. Kernaussage: Drei Zielgruppen, Leitmotiv „Plug in. Stand out.“, dazu ein Vier-Wochen-Plan für Instagram. Mein Vorschlag: zuerst der Teaser in Woche 1 – soll ich dafür den Hook-Schreiber beauftragen?');
            chat('jarvis', 'Das Team ist fertig. Kernaussage: Drei Zielgruppen, Leitmotiv „Plug in. Stand out.“, dazu ein Vier-Wochen-Plan für Instagram. Alles liegt in der Bibliothek.\nMein Vorschlag: zuerst der Teaser in Woche 1 – soll ich dafür den Hook-Schreiber beauftragen?', { sprechen: 'Das Team ist fertig. Alles liegt in der Bibliothek.' });
            agent('jarvis', 'bereit', '');
          })();
        }
      }, 1000 + (i + 1) * 8000);
    });
  }

  // Bilder der Demo (hochgeladene Dateien und von MO gezeichnete SVG-Grafiken) – nur im Speicher dieses Browsers
  const demoBilder = new Map();
  const DEMO_SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 440"><rect width="800" height="440" fill="#14161f"/>' +
    '<g font-family="system-ui, sans-serif" fill="#f3f5f8"><text x="40" y="56" font-size="26" font-weight="600">Ablauf: Idee bis Veröffentlichung</text>' +
    '<text x="40" y="86" font-size="16" fill="#b9bfca">Beispielskizze (Demo) – so zeichnet MO Diagramme als SVG</text></g>' +
    '<defs><marker id="pfeil" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto"><path d="M0 0 L10 5 L0 10 z" fill="#a78bfa"/></marker></defs>' +
    [['Idee', 40], ['Prompt', 230], ['Bau', 420], ['Live', 610]].map(([t, x], i) =>
      `<rect x="${x}" y="170" width="150" height="90" rx="16" fill="${i === 3 ? '#1f3b2c' : '#232637'}" stroke="${i === 3 ? '#4ade80' : '#a78bfa'}" stroke-width="2"/>` +
      `<text x="${x + 75}" y="223" font-family="system-ui, sans-serif" font-size="22" text-anchor="middle" fill="#f3f5f8">${t}</text>` +
      (i < 3 ? `<line x1="${x + 152}" y1="215" x2="${x + 186}" y2="215" stroke="#a78bfa" stroke-width="3" marker-end="url(#pfeil)"/>` : '')).join('') +
    '<text x="400" y="330" font-family="system-ui, sans-serif" font-size="17" text-anchor="middle" fill="#b9bfca">Jeder Schritt wartet auf Ihre Freigabe, bevor der nächste beginnt.</text></svg>';
  function bild(quelle, id) {
    const b = demoBilder.get(quelle + ':' + id);
    return Promise.resolve(b || null);
  }

  function ereignis(art, daten = {}) { ereignisse.push({ nr: ++nr, zeit: jetzt(), art, ...daten }); }
  async function tippen(text) { // wie die echte Zentrale: Antwort erscheint schon beim Schreiben
    for (let i = 12; i < text.length; i += 12) { ereignis('teil', { text: text.slice(0, i) }); await new Promise((r) => setTimeout(r, 90)); }
  }
  function chat(von, text, extra = {}) {
    const m = { id: 'd' + (nr + 1), von, text, zeit: jetzt(), ...extra };
    z.chat.push(m);
    ereignis('chat', { nachricht: m });
  }
  function agent(id, status, aktion) {
    const a = id === 'jarvis' ? z.jarvis : agenten.find((x) => x.id === id);
    if (!a) return;
    a.status = status; if (aktion) a.letzteAktion = aktion; a.zuletzt = jetzt();
    ereignis('agent', { agent: id, status });
  }
  function sitzungAgenten() {
    return z.sitzungen.map((s) => ({
      id: 'sitzung:' + s.id, sitzungId: s.id, art: 'sitzung', name: 'Sitzung: ' + s.titel, aufgabe: s.ziel,
      status: s.status, zuletzt: jetzt(), letzteAktion: s.letzteZeilen[s.letzteZeilen.length - 1] || ''
    }));
  }

  chat('jarvis', 'Guten Abend. Dies ist die Demo: Ich simuliere Zentrale, Sub-Agenten und Claude-Sitzungen. Versuchen Sie etwa „Prüfe die Website auf kaputte Links“ oder „Notiere: Steuerberater anrufen“.');
  setTimeout(() => agent('bote', 'arbeitet', 'Verbindung zum Google-Skript prüfen'), 3000);
  setTimeout(() => agent('bote', 'bereit', 'Verbindung steht'), 5000);
  setTimeout(() => { agent('impuls', 'meldet', 'Neue wichtige Mail'); chat('jarvis', 'Neue wichtige Mail von Sabine Müller: „Rückfrage zum Angebot“. Soll ich daraus eine Aufgabe für heute machen?', { sprechen: 'Neue wichtige Mail von Sabine Müller.', impuls: true }); }, 9000);

  function sitzungStarten(s) {
    const sitz = {
      id: 's' + (nr + 1), titel: s.titel, ziel: s.ziel, ordner: s.ordner, rechte: s.rechte, hoechstMin: s.hoechstMin, status: 'laeuft',
      haengt: false, start: jetzt(), letzteZeilen: ['Gestartet in ' + s.ordner], ausgabe: ['Gestartet in ' + s.ordner], auftrag: s.auftrag, ergebnis: '', fehler: '',
      live: { plan: [{ text: 'Seiten finden', status: 'laeuft' }, { text: 'Links prüfen', status: 'offen' }, { text: 'Bericht schreiben', status: 'offen' }], jetzt: 'Sucht Dateien **/*.html', gedanke: '', schritte: [] }
    };
    z.sitzungen.push(sitz);
    agent('waechter', 'arbeitet', '1 Sitzung unter Beobachtung');
    const schritte = ['→ Glob **/*.html', '→ Read index.html', '→ Read kontakt.html', 'Prüfe 42 Links …', '→ Grep href="http', '2 defekte Links gefunden: /impressum-alt, /preise-2024'];
    schritte.forEach((zeile, i) => setTimeout(() => {
      if (sitz.status !== 'laeuft') return;
      sitz.ausgabe.push(zeile); sitz.letzteZeilen = sitz.ausgabe.slice(-4);
      const l = sitz.live, stufe = i < 2 ? 0 : i < 5 ? 1 : 2;
      l.plan.forEach((p, k) => { p.status = k < stufe ? 'fertig' : k === stufe ? 'laeuft' : 'offen'; });
      l.jetzt = zeile.replace('→ Read ', 'Liest ').replace('→ Grep ', 'Durchsucht den Code nach ').replace('→ Glob ', 'Sucht Dateien ');
      l.schritte.push({ zeit: jetzt(), text: l.jetzt });
      ereignis('ausgabe', { sitzungId: sitz.id });
    }, 1800 * (i + 1)));
    setTimeout(() => {
      if (sitz.status !== 'laeuft') return;
      sitz.status = 'fertig'; sitz.ende = jetzt(); sitz.live.plan.forEach((p) => { p.status = 'fertig'; }); sitz.live.jetzt = '';
      sitz.ergebnis = 'Ich habe **42 Links** geprüft. Zwei verweisen ins Leere; geändert habe ich nichts.\n\n| Seite | Link | Status |\n|---|---|---|\n| kontakt.html | /impressum-alt | 404 |\n| index.html | /preise-2024 | 404 |\n\n**Vorschlag:** auf `/impressum` und `/preise` umleiten, z. B.:\n\n```bash\nRedirect 301 /impressum-alt /impressum\nRedirect 301 /preise-2024 /preise\n```\n\n(Demo-Ergebnis)';
      ereignis('sitzung', { sitzungId: sitz.id });
      agent('waechter', 'bereit', '');
      chat('jarvis', `Sitzung „${sitz.titel}“ ist abgeschlossen.\n\n${sitz.ergebnis}`, { sprechen: `Die Sitzung ${sitz.titel} ist abgeschlossen. Zwei defekte Links.`, sitzungId: sitz.id, karte: { art: 'sitzung', titel: sitz.titel, status: 'fertig', ton: 'ok' } });
    }, 1800 * (schritte.length + 1));
  }

  async function nachricht(text) {
    chat('nutzer', text);
    agent('jarvis', 'denkt', 'Denkt nach');
    await new Promise((r) => setTimeout(r, 1400));
    if (/prompt/i.test(text)) {
      chat('jarvis', 'Sehr wohl. Prompt.Studio arbeitet daran – ich lege Ihnen den Prompt gleich vor.', { sprechen: 'Sehr wohl.' });
      agent('jarvis', 'bereit', '');
      agent('promptstudio', 'arbeitet', 'Schreibt Ihren Prompt');
      await new Promise((r) => setTimeout(r, 2600));
      agent('promptstudio', 'bereit', 'Prompt vorgelegt');
      const prompt = '<role>\nDu bist eine erfahrene Web-Entwicklerin für schlanke, lokale Apps.\n</role>\n<context>\nDer Nutzer möchte eine einfache Notiz-App, die nur im Browser läuft.\n</context>\n<task>\n1. Baue eine Seite zum Anlegen, Bearbeiten und Löschen von Notizen.\n2. Speichere die Notizen im Browser (localStorage).\n</task>\n<constraints>\n- Keine kostenpflichtigen Dienste, kein Server.\n</constraints>\n<output_format>\nEin Ordner mit index.html, style.css und app.js sowie eine kurze Startanleitung.\n</output_format>\n<edge_cases>\n- Leere Notizen werden nicht gespeichert.\n</edge_cases>';
      chat('jarvis', 'Ampel: Grün – Einsatzbereit, klar und vollständig.\n\nZielordner: C:\\Users\\…\\Downloads\\notiz-app – die neue Sitzung legt erst mit Ihrem Bau-Befehl los.\n\n(Demo: In der echten Zentrale folgt auf „baue die App“ eine Nachfrage, dann baut eine neue Claude-Sitzung.)',
        { sprechen: 'Ihr Prompt liegt vor. Ampel Grün.', prompt });
      return;
    }
    if (/zeichne|skizze|diagramm|schaubild|grafik|illustration|bild (von|vom|zu|für)/i.test(text)) {
      const id = 'b' + (nr + 1);
      demoBilder.set('mo:' + id, new Blob([DEMO_SVG], { type: 'image/svg+xml' }));
      const antwort = 'Hier ist eine Skizze des Ablaufs – **vier Schritte**, jeder mit Ihrer Freigabe. Tippen Sie das Bild an, um es zu vergrößern.\n\n(Demo: Die echte Zentrale zeichnet das Bild passend zu Ihrer Bitte.)';
      await tippen(antwort);
      chat('jarvis', antwort, { sprechen: 'Hier ist eine Skizze des Ablaufs. Die Einzelheiten sehen Sie im Chat.', bilder: [{ quelle: 'mo', id, titel: 'Ablauf: Idee bis Veröffentlichung' }] });
      agent('jarvis', 'bereit', '');
      return;
    }
    if (/markdown|formatier|tabelle|beispielantwort/i.test(text)) {
      const antwort = 'Gern – so sehen formatierte Antworten aus:\n\n**Fettdruck** für das Wichtigste, *Kursiv* für Betonung und `code` für Befehle im Satz.\n\n- Aufzählungen für lose Punkte\n- mit kurzen Einträgen\n  - auch verschachtelt\n\n1. Schritt eins\n2. Schritt zwei\n\n| Gerät | Ansicht | Schrift |\n|---|---|---:|\n| Laptop | Chat rechts | 15 px |\n| iPad | Chat-Panel | 16 px |\n| Handy | Chat unten | 16 px |\n\n```js\n// Code mit Hervorhebung und Kopierknopf\nconst gruss = (name) => `Guten Tag, ${name}!`;\nconsole.log(gruss(\'Sir\'));\n```\n\nLinks sind anklickbar: [Markdown-Grundlagen](https://commonmark.org/help/). Ein Bild-Link, der nicht lädt, wird zum Link: ![Beispielbild](https://example.org/beispiel-bild.png)\n\n(Demo)';
      await tippen(antwort);
      chat('jarvis', antwort, { sprechen: 'Gern. So sehen formatierte Antworten aus. Die Beispiele stehen im Chat.' });
      agent('jarvis', 'bereit', '');
      return;
    }
    if (window.WeltLogik && WeltLogik.istKugelBefehl(text)) {
      chat('jarvis', 'Sehr wohl – die Weltkugel mit der Lage von heute. Tippen Sie auf einen Punkt für Einzelheiten.\n\n(Demo)', { sprechen: 'Sehr wohl, die Weltkugel.', kugel: 'befehl' });
      agent('jarvis', 'bereit', '');
      return;
    }
    if (/\b(reise|flug|fliege|urlaub)\w*/i.test(text)) {
      // Reise mit Ortsbezug: nur das kleine Kugel-Symbol, die Kugel öffnet sich nicht von selbst
      chat('jarvis', 'Gute Reise! Madrid ist im Dezember mild, um die 12 Grad. Ihr Hotel liegt nahe der Puerta del Sol.\n\n(Demo)', { sprechen: 'Gute Reise nach Madrid.', orte: [{ name: 'Madrid', lat: 40.42, lon: -3.70, text: 'Reiseziel', art: 'orange' }], kugel: 'ort' });
      agent('jarvis', 'bereit', '');
      return;
    }
    if (window.WeltLogik && WeltLogik.istWeltthemaFrage(text)) {
      // Gezielte Frage zu einem Weltthema: Orte blau, die Kugel öffnet sich von selbst
      chat('jarvis', 'Zum Sudan, Sir: Um Khartum wird weiter gekämpft, in Darfur ist erstmals seit Wochen ein Hilfskonvoi angekommen, und die Regierung arbeitet von Port Sudan aus.\n\n(Demo – Beispielmeldungen)',
        { sprechen: 'Zum Sudan: Um Khartum wird weiter gekämpft. In Darfur ist ein Hilfskonvoi angekommen.', orte: demoThema(), kugel: 'thema' });
      agent('jarvis', 'bereit', '');
      return;
    }
    if (/welt|nachrichten|lagebericht|wo liegt/i.test(text)) {
      // Lagebericht: Punkte mit Farben, aber nur das Kugel-Symbol – geöffnet wird per Tipp
      chat('jarvis', 'Lagebericht, Sir. In der Ukraine trifft ein Großangriff die Energieversorgung, Washington kündigt neue Zölle an. Gute Nachrichten aus Kenia und Brasilien. Der Bundestag berät den Haushalt, in Krefeld öffnet der Weihnachtsmarkt länger.\n\n(Demo-Nachrichten – Beispiele)',
        { sprechen: 'Lagebericht, Sir. In der Ukraine trifft ein Großangriff die Energieversorgung. Washington kündigt neue Zölle an.', orte: demoWeltlage(), kugel: 'lage' });
      agent('jarvis', 'bereit', '');
      return;
    }
    if (/kampagne|werbung|marketing|plane|event/i.test(text)) {
      const team = ['marketing.zielgruppe', 'branding.slogan', 'instagram.redaktionsplan'].map((id) => katalogAgent(id)).filter(Boolean);
      const v = {
        id: 'v' + (nr + 1), titel: 'Werbung für PLUGGED', begruendung: 'Drei Spezialisten nacheinander – jeder baut auf dem vorherigen auf.', ablauf: 'kette',
        schritte: team.map((a) => ({ typ: 'agent', agentId: a.id, name: a.name, bereich: a.bereichName, rechte: a.rechte, hoechstMin: 5, briefing: `Für PLUGGED (Tanzwettbewerb): ${a.aufgabe}.` })),
        pruefsumme: 'demo' + nr, status: 'offen', erstellt: jetzt()
      };
      z.vorschlaege.push(v);
      agent('freigabe', 'wartet', 'Wartet auf Ihre Freigabe');
      ereignis('vorschlag', { vorschlag: v });
      await tippen('Sehr wohl. Ich stelle ein Team aus drei Fach-Agenten zusammen: Zielgruppen-Analyst, Slogan-Schmied und Redaktionsplaner Instagram – nacheinander. Darf ich?');
      chat('jarvis', 'Sehr wohl. Ich stelle ein Team aus drei Fach-Agenten zusammen: Zielgruppen-Analyst, Slogan-Schmied und Redaktionsplaner Instagram – nacheinander, jeder baut auf dem vorherigen auf. Darf ich?',
        { sprechen: 'Ich stelle ein Team aus drei Fach-Agenten zusammen. Darf ich?', vorschlagId: v.id });
    } else if (/prüf|sitzung|claude|code|link|test|website|repo/i.test(text)) {
      const v = {
        id: 'v' + (nr + 1), titel: 'Website auf defekte Links prüfen', begruendung: 'Eine lesende Sitzung genügt; geändert wird nichts.',
        schritte: [{ typ: 'sitzung', titel: 'Link-Prüfung', ziel: 'Alle internen und externen Links der Kunden-Website prüfen und defekte auflisten.', ordner: 'kunden-website', rechte: 'lesen', hoechstMin: 15, auftrag: 'Prüfe alle Links der Website und liste defekte auf. Ändere nichts.' }],
        pruefsumme: 'demo' + nr, status: 'offen', erstellt: jetzt()
      };
      z.vorschlaege.push(v);
      agent('freigabe', 'wartet', 'Wartet auf Ihre Freigabe');
      ereignis('vorschlag', { vorschlag: v });
      await tippen('Sehr wohl. Ich schlage eine Claude-Code-Sitzung im Ordner „kunden-website“ vor: nur lesen, höchstens 15 Minuten, Ergebnis ist eine Liste defekter Links. Geändert wird nichts. Darf ich?');
      chat('jarvis', 'Sehr wohl. Ich schlage eine Claude-Code-Sitzung im Ordner „kunden-website“ vor: nur lesen, höchstens 15 Minuten, Ergebnis ist eine Liste defekter Links. Geändert wird nichts. Darf ich?',
        { sprechen: 'Ich schlage eine lesende Sitzung vor. Darf ich?', vorschlagId: v.id });
    } else if (!/(\b(erstell|anleg|leg|trag|speicher|setz|plan|mach)\w*\b[^.?!]{0,40}\b(aufgabe|todo|to-do|termin|idee|notiz|erinnerung|kalender|liste)\b|\b(aufgabe|todo|to-do|termin|idee|notiz|erinnerung)\w*\b[^.?!]{0,30}\b(erstell|anleg|eintrag|notier|aufschreib|speicher|festhalt|anlegen|eintragen)\w*|\b(notier\w*|schreib\w*\s+(\w+\s+){0,3}auf|merk\w*\s+(dir|mir)|halt\w*\s+(\w+\s+)?fest|vergiss\s+nicht)\b|\berinner\w*\s+(mich|mir)\b|^(aufgabe|todo|to-do|termin|idee|notiz|erinnerung)\s*:)/i.test(text)) {
      const antwort = 'Gern. In der Demo kann ich nur so tun, als ob – mit Ihrer Zentrale antworte ich hier ganz normal auf Fragen und Gedanken. Eintragen tue ich nur, wenn Sie es sagen, etwa „Erstelle eine Aufgabe: Steuerberater anrufen“.';
      await tippen(antwort);
      chat('jarvis', antwort, { sprechen: 'Gern.' });
    } else {
      agent('aufgaben', 'arbeitet', 'Aufgabe anlegen');
      await DemoStudio.aufruf('schnell', { text: text.replace(/^notiere:?\s*/i, ''), typ: 'aufgabe' }).catch(() => {});
      agent('aufgaben', 'bereit', 'Aufgabe angelegt');
      await tippen('Erledigt. „' + text.replace(/^notiere:?\s*/i, '') + '“ steht auf Ihrer Liste. Sonst noch etwas?');
      chat('jarvis', 'Erledigt. „' + text.replace(/^notiere:?\s*/i, '') + '“ steht auf Ihrer Liste. Sonst noch etwas?', { sprechen: 'Erledigt.' });
    }
    agent('jarvis', 'bereit', '');
  }

  // Demo: Morgen-Lagebericht Mo–Fr 08:00, Gedächtnis mit ein paar Einträgen
  function demoRoutinen() {
    const n = new Date(); n.setHours(8, 0, 0, 0);
    do { n.setDate(n.getDate() + 1); } while (n.getDay() === 0 || n.getDay() === 6);
    return [{ id: 'r1', name: 'Morgen-Lagebericht', zeit: '08:00', tage: [1, 2, 3, 4, 5], tageText: 'Mo–Fr', aktiv: true, letzterLauf: '', naechster: n.toISOString() }];
  }
  // Welches Modell „arbeitet“, ergibt sich in der Demo aus dem simulierten Ablauf; für Fotos und Tests fest einstellbar
  let modelleFest = null;
  function modelle() {
    if (modelleFest) return modelleFest;
    const claude = z.jarvis.status === 'denkt' || Object.values(z.aktiveAgenten).includes('arbeitet') || z.sitzungen.some((s) => s.status === 'laeuft');
    return { claude: claude ? 'arbeitet' : 'ruht', codex: 'ruht' };
  }
  function modelleVorfuehren(m) { modelleFest = m || null; ereignis('modelle'); }
  function zustand() { return { ...z, modelle: modelle(), agenten: agenten.concat(sitzungAgenten()), letzteNr: nr, katalogVersion: KATALOG.version, routinen: demoRoutinen(), gedaechtnis: { erinnerungen: 12, tage: 3 } }; }
  const kopie = (x) => JSON.parse(JSON.stringify(x));

  const vorTagen = (n) => new Date(Date.now() - n * 86400000).toISOString();
  const demoNotizen = {
    ideen: [
      { art: 'idee', id: 'i1', text: 'Newsletter für Bestandskunden einmal im Quartal', zeit: vorTagen(1) },
      { art: 'idee', id: 'i2', text: 'Podcast-Folge über Fokus-Routinen aufnehmen', zeit: vorTagen(4) }
    ],
    mentor: [{ art: 'mentor', id: 'm1', text: 'Ziel: bis Jahresende drei Stammkunden mehr gewinnen.', zeit: vorTagen(2).slice(0, 10) }]
  };
  const demoDateien = [{ id: 'u1', name: 'Exposé Musterstraße 5.pdf', pfad: '/demo/uploads/u1-Expose_Musterstrasse_5.pdf', groesse: 842000, typ: 'application/pdf', art: 'pdf', zeit: vorTagen(0.2), textStatus: 'ok', textZeichen: 5400, textHinweis: '', auszug: 'Helle 3-Zimmer-Wohnung, 78 m², Balkon nach Süden, ruhige Seitenstraße …' }];

  function antworten(methode, pfad, body) {
    if (pfad === '/api/zustand') return kopie(zustand());
    if (pfad === '/api/katalog') return KATALOG;
    if (pfad.startsWith('/api/bibliothek/eintrag')) { const id = new URLSearchParams(pfad.split('?')[1]).get('id'); return kopie(bibliothek.find((b) => b.id === id)); }
    if (pfad.startsWith('/api/bibliothek')) { const q = (new URLSearchParams(pfad.split('?')[1]).get('q') || '').toLowerCase(); return kopie(bibliothek.filter((b) => !q || (b.titel + b.auszug).toLowerCase().includes(q)).reverse()); }
    // Aufgaben-Board: Spalten-Status (In Arbeit, Wartet …) wie in der echten Zentrale
    if (pfad === '/api/weltlage') return { zeit: new Date().toISOString(), punkte: demoWeltlage().map((p) => Object.assign({}, p, { art: 'orange' })) };
    if (pfad === '/api/aufgaben/status' && methode === 'GET') return kopie(aufgabenStatus);
    if (pfad === '/api/aufgaben/status') {
      const e = window.AufgabenLogik ? AufgabenLogik.eintragNormal(Object.assign({ datum: new Date().toISOString().slice(0, 10) }, body)) : null;
      if (!e) throw new Error('Unbekannter Status.');
      aufgabenStatus[body.id] = e;
      ereignis('aufgaben');
      return { eintrag: Object.assign({ id: body.id }, e), status: kopie(aufgabenStatus) };
    }
    if (pfad === '/api/einstellung') { z.ntfy.an = !!body.ntfy; return { ntfy: z.ntfy }; }
    if (pfad.startsWith('/api/ereignisse')) {
      const seit = Number(new URLSearchParams(pfad.split('?')[1]).get('seit') || 0);
      return { ereignisse: kopie(ereignisse.filter((e) => e.nr > seit)), letzteNr: nr, modelle: modelle() };
    }
    if (pfad === '/api/nachricht') { nachricht(body.text); return { ok: true }; }
    // Ideen-Wand (web/demo-ideen.js); „Team ansetzen“ und „Bauen“ gehen wie in der Zentrale als Nachricht an MO
    if (pfad.startsWith('/api/ideen')) {
      const r = DemoIdeen.aufruf(methode, pfad, body);
      if (r && r.nachricht) setTimeout(() => nachricht(r.nachricht), 50);
      return r;
    }
    // Notizen und Dateien (nur im Speicher dieser Demo)
    if (pfad === '/api/notizen' && methode === 'GET') return kopie({ ideen: demoNotizen.ideen, mentor: demoNotizen.mentor, ideenFehler: '' });
    if (pfad === '/api/notizen/neu') { const i = { art: 'idee', id: 'i' + Date.now(), text: String(body.text || '').trim(), zeit: new Date().toISOString() }; demoNotizen.ideen.unshift(i); return { id: i.id, text: i.text, erstellt: i.zeit }; }
    if (pfad === '/api/notizen/loeschen') { const l = body.art === 'mentor' ? demoNotizen.mentor : demoNotizen.ideen; const k = l.findIndex((x) => x.id === body.id); if (k >= 0) l.splice(k, 1); return { geloescht: body.id }; }
    if (pfad === '/api/uploads' && methode === 'GET') return kopie({ ordner: '/demo/uploads', maxMB: 20, dateien: demoDateien });
    if (pfad === '/api/uploads') {
      const d = { id: 'u' + Date.now(), name: body.name, pfad: '/demo/uploads/' + body.name, groesse: body.groesse || 1, typ: body.typ || '', art: /^image\//.test(body.typ) ? 'bild' : /pdf/.test(body.typ) ? 'pdf' : 'text', zeit: new Date().toISOString(), textStatus: 'ok', textZeichen: 1200, textHinweis: '', auszug: 'Demo: Hier stünde der Anfang des ausgelesenen Textes.' };
      if (d.art === 'bild') {
        d.textStatus = 'bild'; d.auszug = ''; d.textHinweis = 'Bild – kein Text.';
        if (body.datei) { demoBilder.set('upload:' + d.id, body.datei); chat('nutzer', `Bild hochgeladen: „${d.name}“`, { upload: true, uploadId: d.id, bilder: [{ quelle: 'upload', id: d.id, titel: d.name }] }); }
      }
      demoDateien.unshift(d); return kopie(d);
    }
    if (pfad === '/api/uploads/loeschen') { const k = demoDateien.findIndex((x) => x.id === body.id); if (k >= 0) demoDateien.splice(k, 1); return { geloescht: body.id }; }
    if (pfad === '/api/freigabe') {
      const v = z.vorschlaege.find((x) => x.id === body.id);
      if (!v || !['offen', 'zurueckgestellt'].includes(v.status)) throw new Error('Über diesen Vorschlag wurde bereits entschieden.');
      if (body.entscheidung === 'ja') {
        v.status = 'freigegeben';
        agent('freigabe', 'bereit', 'Freigegeben');
        chat('jarvis', v.schritte[0].typ === 'agent' ? 'Freigabe erhalten. Das Team arbeitet – ich melde mich mit den Ergebnissen.' : 'Freigabe erhalten. „' + v.schritte[0].titel + '“ läuft.', { sprechen: 'Freigabe erhalten. Ich kümmere mich darum.' });
        if (v.schritte[0].typ === 'agent') teamStarten(v); else v.schritte.forEach(sitzungStarten);
      } else if (body.entscheidung === 'verwerfen') {
        v.status = 'verworfen'; ereignis('entscheidung');
      } else {
        v.status = 'zurueckgestellt';
        agent('freigabe', 'bereit', 'Zurückgestellt');
        chat('jarvis', 'Verstanden. Ich unternehme nichts. Der Vorschlag bleibt zurückgestellt sichtbar.', { sprechen: 'Verstanden. Ich unternehme nichts.' });
      }
      return { id: v.id, status: v.status };
    }
    if (pfad === '/api/sitzung/stopp') {
      const s = z.sitzungen.find((x) => x.id === body.id);
      s.status = 'gestoppt'; s.ausgabe.push('Gestoppt per Stopp-Knopf.'); s.letzteZeilen = s.ausgabe.slice(-4);
      agent('waechter', 'bereit', '');
      ereignis('sitzung', { sitzungId: s.id });
      return kopie(s);
    }
    if (pfad.startsWith('/api/sitzung')) {
      const id = new URLSearchParams(pfad.split('?')[1]).get('id');
      return kopie(z.sitzungen.find((x) => x.id === id));
    }
    if (pfad === '/api/veroeffentlichen') return { eingerichtet: true, laeuft: false, sitzungen: { anzahl: 0, todoStudio: 0 }, live: 'd'.repeat(40), ziel: 'd'.repeat(40), neu: 0, commits: [], dateien: [], konflikt: false, konfliktDateien: [], fehler: '', letzte: [] };
    if (pfad === '/api/veroeffentlichen/start') throw new Error('In der Demo wird nichts veröffentlicht.');
    throw new Error('Demo: unbekannter Pfad ' + pfad);
  }

  return {
    demoWeltlage, demoThema,
    bild, teamVorfuehren, modelleVorfuehren, ruhe,
    aufruf(methode, pfad, body) {
      if (pfad.startsWith('/api/ereignisse')) {
        // Wie die echte Zentrale: sofort antworten, sobald es etwas Neues gibt (höchstens 2 s warten)
        const seit = Number(new URLSearchParams(pfad.split('?')[1]).get('seit') || 0);
        return new Promise((ok) => {
          const ende = Date.now() + 2000;
          const pruefen = () => (nr > seit || Date.now() > ende ? ok(antworten(methode, pfad, body)) : setTimeout(pruefen, 40));
          setTimeout(pruefen, 40);
        });
      }
      return new Promise((ok, fehler) => {
        setTimeout(() => { try { ok(antworten(methode, pfad, body)); } catch (err) { fehler(err); } }, 150);
      });
    }
  };
})();
