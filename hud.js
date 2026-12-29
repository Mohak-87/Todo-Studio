/* Todo Studio – linke Spalte der MO-Startseite (wie ein Jarvis-HUD): Lage (mit Kugel-Symbol für die Weltkugel), Team und
   System untereinander in einem Behälter (#hudLinks). Laptop/Tablet links neben der Agenten-Wolke, Handy kompakt darüber.
   „Heute“ und „Eingang“ stehen nicht mehr auf der MO-Seite – Aufgaben, Termine und Mails sind über das Dock erreichbar.
   Liest nur, was Studio (Google) und Jarvis (Zentrale) ohnehin geladen haben. */
'use strict';

(() => {
  const $ = (s) => document.querySelector(s);
  const esc = (s) => Studio.esc(s);
  const AN = 'studio.hud';
  const spalte = $('#hudLinks');
  const knopf = $('#knopfHud');

  let sichtbar = true;
  try { sichtbar = localStorage.getItem(AN) !== 'aus'; } catch (e) { /* privater Modus */ }

  const minuten = (hhmm) => { const [h, m] = String(hhmm || '0:0').split(':').map(Number); return h * 60 + (m || 0); };
  const jetztMin = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
  const dauer = (min) => (min >= 60 ? Math.floor(min / 60) + ' Std. ' + (min % 60 ? (min % 60) + ' Min.' : '') : min + ' Min.').trim();

  function heute() { return Studio.z.heute; }
  function zentrale() { return window.Jarvis ? Jarvis.zustand : null; }

  /** Nächster Termin heute (oder in der Vorschau), der noch nicht vorbei ist. */
  function naechsterTermin(d) {
    const jetzt = jetztMin();
    const t = (d.termine || []).filter((x) => !x.ganztags && minuten(x.ende) > jetzt).sort((a, b) => minuten(a.start) - minuten(b.start))[0];
    if (t) return { ...t, heute: true };
    const v = (d.vorschau || []).find((x) => x.datum > Studio.heuteIso() && !x.ganztags);
    return v ? { ...v, heute: false } : null;
  }

  function panel(titel, inhalt, ziel, extra = '') {
    return `<section class="hud-panel glas" ${ziel ? `data-ziel="${ziel}" role="button" tabindex="0"` : ''}>
      <header><span>${titel}</span>${extra}</header>${inhalt}</section>`;
  }
  // Kugel-Symbol bei „Lage“: öffnet die Weltkugel mit den Meldungen des letzten Lageberichts
  const KUGEL = '<button type="button" class="hud-kugel" data-kugel="lage" title="Weltkugel mit dem Lagebericht öffnen" aria-label="Weltkugel mit dem Lagebericht öffnen">🌍</button>';
  const zeile = (links, rechts, klasse = '') => `<li class="${klasse}"><span>${links}</span>${rechts != null ? `<b>${rechts}</b>` : ''}</li>`;

  function lageHtml(d) {
    const jetzt = new Date();
    let h = `<div class="hud-uhr">${jetzt.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}</div>
      <div class="hud-datum">${jetzt.toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })}</div>`;
    if (d) {
      const n = naechsterTermin(d);
      if (n && n.heute) {
        const bis = minuten(n.start) - jetztMin();
        h += `<p class="hud-naechst"><small>${bis > 0 ? 'Nächster Termin in ' + dauer(bis) : 'Läuft gerade'}</small>${esc(n.titel)}<em>${n.start}–${n.ende}${n.ort ? ' · ' + esc(n.ort) : ''}</em></p>`;
      } else if (n) {
        h += `<p class="hud-naechst"><small>Heute kein Termin mehr · danach</small>${esc(n.titel)}<em>${Studio.datumKurz(n.datum)} · ${n.start}</em></p>`;
      } else h += '<p class="hud-naechst"><small>Keine Termine in Sicht</small></p>';
      const a = d.plan && d.plan.auslastung;
      if (a) h += `<div class="hud-balken ${a.prozent > 100 ? 'voll' : ''}"><i style="width:${Math.min(100, a.prozent)}%"></i></div><small class="hud-leise">Auslastung ${a.prozent} % · frei ${dauer(a.freiMin)}</small>`;
    }
    return panel('Lage', h, 'heute', KUGEL);
  }

  /** Statuspunkte: Welches Modell arbeitet gerade? Farbe, Form und Text sagen dasselbe. */
  function modelleHtml() {
    const liste = window.Jarvis ? Jarvis.modelle : TeamLogik.modellAnzeige(null);
    return `<div class="hud-modelle">${liste.map((m) => `<span class="hud-modell" role="img" aria-label="${m.ansage}" data-modell="${m.id}" data-status="${m.status}"><i></i><span>${m.name}</span><b>${m.status}</b></span>`).join('')}</div>`;
  }
  /** Nur die Statuspunkte tauschen: Der Tastatur-Fokus im Team-Bereich bleibt, die übrige Spalte unverändert. */
  function modelleZeichnen() {
    const alt = spalte.querySelector('.hud-modelle'), neu = modelleHtml();
    if (alt && alt.outerHTML !== neu) alt.outerHTML = neu;
  }

  function teamHtml(z) {
    if (!z) return panel('Team', modelleHtml() + '<p class="hud-leise">Zentrale nicht verbunden.</p>', 'sitzungen');
    // Gleiche Zahlen wie in der Kopfzeile der Team-Seite (web/teamlogik.js)
    const laufend = (z.auftraege || []).filter(TeamLogik.auftragLaeuft);
    const { agenten: aktiv, freigaben } = TeamLogik.kopfzahlen(z);
    const sitzungen = (z.sitzungen || []).filter((s) => ['laeuft', 'wartet'].includes(s.status));
    let h = `${modelleHtml()}<div class="hud-kennzahlen">
      <div><b>${aktiv}</b><small>Agenten aktiv</small></div>
      <div><b>${laufend.length}</b><small>Aufträge</small></div>
      <div class="${freigaben ? 'warn' : ''}"><b>${freigaben}</b><small>Freigaben</small></div></div><ul class="hud-liste">`;
    laufend.slice(0, 3).forEach((a) => {
      const fertig = a.schritte.filter((s) => s.status === 'fertig').length;
      h += zeile(`<i class="punkt aktiv"></i><span class="hud-titel">${esc(a.titel)}</span>`, `${fertig}/${a.schritte.length}`);
    });
    sitzungen.slice(0, 2).forEach((s) => {
      const l = s.live || { plan: [] };
      const fertig = l.plan.filter((p) => p.status === 'fertig').length;
      h += zeile(`<i class="punkt aktiv"></i><span class="hud-titel">${esc(s.titel)}</span>${l.jetzt ? `<small class="hud-jetzt">${esc(l.jetzt)}</small>` : ''}`, s.status === 'wartet' ? 'wartet' : l.plan.length ? `${fertig}/${l.plan.length}` : 'läuft');
    });
    if (!laufend.length && !sitzungen.length) h += zeile('<i class="punkt"></i>Kein Auftrag in Arbeit', null, 'leise');
    return panel('Team', h + '</ul>', 'sitzungen');
  }

  /** Nächste geplante Routine (Ablauf nach Zeitplan), z. B. „Mo 08:00 Morgen-Lagebericht“. */
  function routineHtml(z) {
    const r = ((z && z.routinen) || []).filter((x) => x.aktiv && x.naechster).sort((a, b) => a.naechster.localeCompare(b.naechster))[0];
    if (!r) return '';
    const n = new Date(r.naechster), istHeute = Studio.heuteIso(n) === Studio.heuteIso();
    const wann = (istHeute ? 'heute' : n.toLocaleDateString('de-DE', { weekday: 'short' })) + ' ' + r.zeit;
    return `<ul class="hud-liste">${zeile(`<i class="punkt aktiv"></i>${esc(r.name)}`, wann)}</ul>`;
  }

  function systemHtml(z) {
    const gz = Studio.google ? Studio.google.zustand : (heute() ? 'an' : 'aus');
    const g = gz === 'an', verbunden = !!z;
    const st = z && z.stimme, ge = z && z.gedaechtnis;
    const mo = z && z.jarvis ? ({ denkt: 'denkt nach', bereit: 'bereit', fehler: 'Störung' }[z.jarvis.status] || z.jarvis.status) : 'getrennt';
    const h = `<ul class="hud-liste">
      ${zeile(`<i class="punkt ${verbunden ? 'ok' : 'fehler'}"></i>Zentrale`, verbunden ? 'verbunden' : 'getrennt')}
      ${zeile(`<i class="punkt ${g ? 'ok' : gz === 'prueft' || !gz ? '' : 'fehler'}"></i>Google`, g ? 'verbunden' : gz === 'prueft' ? 'prüft …' : !gz ? '–' : 'getrennt')}
      ${zeile(`<i class="punkt mo"></i>MO`, esc(mo))}
      ${zeile(`<i class="punkt ${st && st.bereit ? 'ok' : ''}"></i>Stimme`, st && st.bereit ? esc(st.name.replace(/\s*\(.*\)/, '')) : 'Browser')}
      ${ge ? zeile('<i class="punkt mo"></i>Gedächtnis', `${ge.erinnerungen} Erinn. · ${ge.tage} Tage`) : ''}
    </ul>${routineHtml(z)}`;
    return panel('System', h, '');
  }

  function zeichnen() {
    document.body.classList.toggle('hud-aus', !sichtbar);
    knopf.setAttribute('aria-pressed', String(sichtbar));
    if (!sichtbar) return;
    const d = heute(), z = zentrale();
    // Reihenfolge fest: Lage, Team, System
    spalte.innerHTML = lageHtml(d) + teamHtml(z) + systemHtml(z);
  }

  function klick(ev) {
    const k = ev.target.closest('[data-kugel]');
    if (k) { ev.stopPropagation(); if (window.Weltkugel) Weltkugel.lageOeffnen({ ausloeser: k }); return; }
    const el = ev.target.closest('[data-ziel]');
    if (el && el.dataset.ziel) Studio.oeffne(el.dataset.ziel);
  }
  spalte.addEventListener('click', klick);
  spalte.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); klick(ev); } });
  knopf.addEventListener('click', () => {
    sichtbar = !sichtbar;
    try { localStorage.setItem(AN, sichtbar ? 'an' : 'aus'); } catch (e) { /* egal */ }
    zeichnen();
    window.dispatchEvent(new Event('studio-layout')); // Agenten-Wolke (buehne.js) neu einpassen
  });

  document.addEventListener('studio:daten', zeichnen);
  document.addEventListener('studio:modelle', modelleZeichnen);
  setInterval(zeichnen, 30000); // Uhr und Countdown
  zeichnen();
  window.Hud = { zeichnen };
})();
