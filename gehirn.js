/* Todo Studio – Agenten-Gehirn auf der Team-Seite (ersetzt dort die Agenten-Wolke). SVG ohne Bibliothek, viewBox 0 0 1000 720:
   linke Hälfte Rechnen/Logik/Struktur, rechte Hälfte Kreatives/Gestalten, MO in der Mitte, Mischbereiche nah an MO.
   Zuordnung: web/gehirnkonfig.js · Logik/Anordnung: web/gehirnlogik.js · Einbau: jarvis.js (Team-Übersicht).
   Je Gerät: unter 600 px Bereichs-Blasen ≥ 56 px, Antippen → Blatt mit Agentenliste · 600–1023 px Blasen ≥ 48 px,
   Antippen → Liste darunter · ab 1024 px Knoten (28 px sichtbar, 44 px Tippfläche) mit Beschriftung daneben,
   Fokus/Hover → Kurzinfo, Antippen → Seitenpanel (ab 1280 px neben dem Gehirn 420 px, sonst Seitenblatt 380 px).
   Aktiv = 2-px-Ring in Glow-Farbe + weicher Halo; Teams über beide Hälften → Linien über MO in Glow-Farbe. */
'use strict';

const Gehirn = (() => {
  const G = window.GehirnLogik;
  const K = window.GehirnKonfig;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const z = { auswahl: '', agent: '', geo: null, daten: null };
  const SEITE_TEXT = { links: 'linke Hälfte', rechts: 'rechte Hälfte', mitte: 'Mitte' };

  const blatt = document.createElement('dialog');
  blatt.id = 'ghBlatt';
  blatt.className = 'gh-blatt';
  blatt.setAttribute('aria-labelledby', 'ghDetailTitel');
  document.body.appendChild(blatt);

  /** Gerät, Breite des Gehirns und ob das Panel daneben passt (ab 1280 px und genug Platz) */
  function geometrie() {
    const inhalt = document.getElementById('inhalt');
    const iw = Math.max(240, (inhalt ? inhalt.clientWidth : innerWidth) - 32);
    const modus = G.modusFuer(innerWidth);
    const panel = innerWidth >= 1280 ? 420 : 380;
    const breit = modus === 'laptop' && innerWidth >= 1280 && iw - panel - 16 >= 860;
    const spalte = breit ? iw - panel - 16 : iw;
    const breite = spalte;
    // Laptop: möglichst so hoch, dass das ganze Gehirn ohne Scrollen sichtbar ist (Kopfzeile abgezogen), höchstens 1000:720.
    // Die Anordnung macht es wieder höher, falls sonst Mischbereiche aus dem Ring 120–160 fallen würden.
    const frei = (inhalt ? inhalt.clientHeight : innerHeight) - 48;
    const hoehe = modus === 'laptop' ? Math.round(Math.max(breite * 0.3, Math.min(breite * 0.72, frei))) : undefined;
    return { modus, breit, panel, spalte, breite, hoehe, vw: innerWidth };
  }

  function bereich(id) { return z.daten && z.daten.bereiche.find((b) => b.id === id); }

  // ---------- Gehirn ----------
  function lappen(sd) {
    // Umriss einer Hälfte: Superellipse (wie die Platzregel in gehirnlogik.js), zur Mitte hin offen
    const cx = sd === 'links' ? 262 : 738, rx = 236, ry = 336, p = [];
    for (let i = 0; i <= 72; i++) {
      const t = (i / 72) * 2 * Math.PI, c = Math.cos(t), s = Math.sin(t);
      let x = cx + rx * Math.sign(c) * Math.pow(Math.abs(c), 2 / 3), y = 360 + ry * Math.sign(s) * Math.pow(Math.abs(s), 2 / 3);
      x = sd === 'links' ? Math.min(x, 494) : Math.max(x, 506);
      p.push(`${x.toFixed(1)},${Math.max(14, Math.min(706, y)).toFixed(1)}`);
    }
    return `M${p.join(' L')} Z`;
  }
  const WINDUNGEN = {
    links: ['M70 230 Q150 190 230 240 T400 220', 'M50 380 Q140 330 240 380 T420 360', 'M90 520 Q180 480 260 530 T410 510', 'M170 110 Q240 90 300 130 T430 120', 'M150 630 Q230 600 300 640 T420 620'],
    rechts: ['M930 230 Q850 190 770 240 T600 220', 'M950 380 Q860 330 760 380 T580 360', 'M910 520 Q820 480 740 530 T590 510', 'M830 110 Q760 90 700 130 T570 120', 'M850 630 Q770 600 700 640 T580 620']
  };

  function svgHtml(a, teams) {
    const mo = G.inEinheiten(a, a.mo.x, a.mo.y);
    const linien = [];
    for (const t of teams.filter((x) => x.ueberBeide)) {
      for (const id of t.bereiche) {
        const k = a.knoten.find((x) => x.id === id);
        const b = bereich(id);
        if (!k || !b) continue;
        const p = G.inEinheiten(a, k.x, k.y);
        linien.push(`<path class="gh-teamlinie s-${b.seite}" data-team="${esc(t.id)}" d="M${p[0]} ${p[1]} L${mo[0]} ${mo[1]}" vector-effect="non-scaling-stroke"/>`);
      }
    }
    return `<svg class="gh-svg" viewBox="0 0 1000 720" preserveAspectRatio="none" width="${a.breite}" height="${a.hoehe}" aria-hidden="true" focusable="false">
      <path class="gh-lappen s-links" d="${lappen('links')}" vector-effect="non-scaling-stroke"/>
      <path class="gh-lappen s-rechts" d="${lappen('rechts')}" vector-effect="non-scaling-stroke"/>
      ${WINDUNGEN.links.concat(WINDUNGEN.rechts).map((d) => `<path class="gh-windung" d="${d}" vector-effect="non-scaling-stroke"/>`).join('')}
      <line class="gh-spalt" x1="500" y1="24" x2="500" y2="696" vector-effect="non-scaling-stroke"/>
      ${linien.join('')}
    </svg>`;
  }

  function zielHtml(a, k) {
    const b = bereich(k.id);
    const m = a.masse;
    const breite = k.kasten.r - k.kasten.l, hoehe = k.kasten.b - k.kasten.t;
    const px = k.x - k.kasten.l, py = k.y - k.kasten.t;     // Mittelpunkt im Knopf
    let name;
    if (k.art === 'rechts') name = `left:${px + m.tap / 2 + 4}px;top:${py - m.zeile / 2}px;width:${k.lw}px;text-align:left`;
    else if (k.art === 'links') name = `left:0;top:${py - m.zeile / 2}px;width:${k.lw}px;text-align:right`;
    else if (k.art === 'oben') name = `left:0;top:0;width:${breite}px;text-align:center`;
    else name = `left:0;top:${py + m.tap / 2 + 2}px;width:${breite}px;text-align:center${k.zeilen > 1 ? ';white-space:normal;hyphens:manual' : ''}`;
    const aktiv = b.aktiv > 0;
    const offen = z.auswahl === b.id;
    const status = aktiv ? `${b.aktiv} ${b.aktiv === 1 ? 'Agent arbeitet' : 'Agenten arbeiten'} gerade` : 'ruhig';
    const label = `${b.name}, ${SEITE_TEXT[b.seite]}${b.misch ? ' (Mischbereich)' : ''}, ${b.agenten.length} Agenten, ${status}`;
    const tip = a.modus === 'laptop' ? `<span class="gh-tip${py < 70 ? ' unten' : ''}" aria-hidden="true"><b>${esc(b.name)}</b><span>${esc(SEITE_TEXT[b.seite].replace(/^./, (c) => c.toUpperCase()))}${b.misch ? ' · Mischbereich' : ''} · ${esc(b.gruppe)}</span><span>${b.agenten.length} Agenten · ${esc(status)}</span></span>` : '';
    return `<button type="button" class="gh-ziel art-${k.art}${aktiv ? ' aktiv' : ''}${offen ? ' gewaehlt' : ''}" data-j="gh-wahl" data-id="${esc(b.id)}" data-bereich="${esc(b.id)}" data-seite="${b.seite}"${b.misch ? ' data-misch="1"' : ''}
        aria-label="${esc(label)}" ${a.modus === 'tablet' ? `aria-expanded="${offen}" aria-controls="ghListe"` : 'aria-haspopup="dialog"'}
        style="left:${k.kasten.l}px;top:${k.kasten.t}px;width:${breite}px;height:${hoehe}px">
      <span class="gh-punkt" style="left:${px - m.d / 2}px;top:${py - m.d / 2}px;width:${m.d}px;height:${m.d}px"></span>
      ${aktiv ? `<span class="gh-zahl" style="left:${px + m.d / 2 - 12}px;top:${py - m.d / 2 - 8}px" aria-hidden="true">${b.aktiv}</span>` : ''}
      <span class="gh-name" style="${name}">${esc(b.kurz)}</span>${tip}
    </button>`;
  }

  // ---------- Agentenliste eines Bereichs (Panel, Blatt, aufgeklappt) ----------
  function detailHtml(mitSchliessen) {
    const b = bereich(z.auswahl);
    if (!b) return '';
    const st = (s) => `<span class="tm-st st-${s === 'bereit' ? 'wartet' : s}"><i aria-hidden="true"></i>${esc(G.STATUS_TEXT[s] || s)}</span>`;
    const liste = b.agenten.map((a) => {
      const offen = z.agent === a.id;
      return `<li class="gh-agent-zeile s-${b.seite}${a.status === 'arbeitet' ? ' aktiv' : ''}">
        <button type="button" class="gh-agent" data-j="gh-agent" data-id="${esc(a.id)}" aria-expanded="${offen}" aria-label="${esc(a.name)}, ${esc(b.kurz)}, ${esc(G.STATUS_TEXT[a.status])}">
          <span class="gh-agent-punkt" aria-hidden="true"></span><span class="gh-agent-name">${esc(a.name)}${a.leitung ? ' <small>Leitung</small>' : ''}</span>${st(a.status)}</button>
        ${offen ? `<div class="gh-agent-info"><p>${esc(a.aufgabe)}</p>${a.liefert ? `<p class="leise">Liefert: ${esc(a.liefert)}</p>` : ''}${a.unter ? `<p class="leise">${a.unter} Unteragenten${a.unterAktiv ? ` · ${a.unterAktiv} arbeiten gerade` : ''}</p>` : ''}
          <div class="knopf-reihe"><button class="knopf klein" data-j="agent-beauftragen" data-id="${esc(a.id)}">Beauftragen …</button></div></div>` : ''}
      </li>`;
    }).join('');
    return `<div class="gh-detail s-${b.seite}">
      <header class="gh-detail-kopf">
        <p class="gh-ober">${esc(SEITE_TEXT[b.seite].replace(/^./, (c) => c.toUpperCase()))}${b.misch ? ' · Mischbereich' : ''}${b.gruppe ? ' · ' + esc(b.gruppe) : ''}</p>
        <h3 id="ghDetailTitel" tabindex="-1">${esc(b.name)}</h3>
        <p class="gh-unter">${b.agenten.length} Agenten · ${b.aktiv ? `${b.aktiv} ${b.aktiv === 1 ? 'arbeitet' : 'arbeiten'} gerade` : 'gerade ruhig'}</p>
        ${mitSchliessen ? '<button type="button" class="icon-knopf gh-zu" data-j="gh-zu" aria-label="Schließen">✕</button>' : ''}
      </header>
      <ul class="gh-agenten" aria-label="Agenten in ${esc(b.kurz)}">${liste}</ul>
    </div>`;
  }

  /** HTML der Gehirn-Sektion; panel/liste: Agentenliste für Panel (breit) bzw. aufgeklappt (Tablet). */
  function html(zustand, katalog) {
    if (!katalog) return { gehirn: '<p class="laden">Lade Agenten-Katalog …</p>', detail: '', geo: geometrie() };
    z.daten = G.aufbereiten(katalog, zustand, K);
    if (z.auswahl && !bereich(z.auswahl)) { z.auswahl = ''; z.agent = ''; }
    const geo = z.geo = geometrie();
    const a = G.anordnen(z.daten.bereiche, { modus: geo.modus, breite: geo.breite, hoehe: geo.hoehe, maxBreite: geo.breite });
    const aktiv = z.daten.bereiche.filter((b) => b.aktiv).length;
    const ueberBeide = z.daten.teams.filter((t) => t.ueberBeide).length;
    const zusammen = `${z.daten.bereiche.length} Bereiche · ${aktiv ? `${aktiv} aktiv` : 'gerade alle ruhig'}${ueberBeide ? ` · ${ueberBeide} ${ueberBeide === 1 ? 'Team arbeitet' : 'Teams arbeiten'} über beide Hälften` : ''}`;
    const gehirn = `<div class="gh" role="region" data-modus="${geo.modus}" aria-labelledby="ghTitel">
      <div class="gh-zeile"><header class="gh-kopf"><h3 id="ghTitel">Agenten-Gehirn</h3><p class="gh-zusammen" aria-live="polite">${esc(zusammen)}</p></header>
      <p class="gh-legende"><span class="gh-leg s-links"><i aria-hidden="true"></i>Links: Rechnen, Logik, Struktur</span><span class="gh-leg s-rechts"><i aria-hidden="true"></i>Rechts: Kreatives, Gestalten</span><span class="gh-leg gh-leg-aktiv"><i aria-hidden="true"></i>Ring: arbeitet gerade</span></p></div>
      <div class="gh-flaeche" style="width:${a.breite}px;height:${a.hoehe}px">
        ${svgHtml(a, z.daten.teams)}
        <div class="gh-mo${aktiv ? ' aktiv' : ''}" role="img" aria-label="MO in der Mitte – verteilt die Aufträge" style="left:${a.mo.x - a.mo.d / 2}px;top:${a.mo.y - a.mo.d / 2}px;width:${a.mo.d}px;height:${a.mo.d}px"><span>MO</span></div>
        ${a.knoten.map((k) => zielHtml(a, k)).join('')}
      </div>
    </div>`;
    blattAuffrischen();
    return { gehirn, detail: z.auswahl && !blattModus(geo) ? detailHtml(true) : '', geo, anordnung: a };
  }

  // ---------- Blatt (Handy: von unten · 1024–1279 px bzw. ohne Platz fürs Panel: Seitenblatt 380 px) ----------
  function blattModus(geo) { return geo.modus === 'handy' || (geo.modus === 'laptop' && !geo.breit); }
  function blattAuffrischen() {
    if (!blatt.open) return;
    const neu = detailHtml(true);
    if (!neu) { blatt.close(); return; }
    const f = document.activeElement && blatt.contains(document.activeElement) ? document.activeElement : null;
    const merk = f ? (f.dataset.j || '') + '|' + (f.dataset.id || '') : '';
    const oben = blatt.scrollTop;
    blatt.innerHTML = `<div class="gh-blatt-griff" aria-hidden="true"></div>${neu}`;
    blatt.scrollTop = oben;
    if (merk) { const [j, id] = merk.split('|'); const el = blatt.querySelector(`[data-j="${j}"]${id ? `[data-id="${CSS.escape(id)}"]` : ''}`) || blatt.querySelector('#ghDetailTitel'); if (el) el.focus({ preventScroll: true }); }
  }
  blatt.addEventListener('close', () => {
    const id = z.auswahl;
    if (blattModus(z.geo || geometrie())) { z.auswahl = ''; z.agent = ''; }
    document.querySelectorAll('.gh-ziel.gewaehlt').forEach((e) => e.classList.remove('gewaehlt'));
    const k = id && document.querySelector(`.gh-ziel[data-id="${CSS.escape(id)}"]`);
    if (k) k.focus();
  });
  blatt.addEventListener('click', (ev) => { if (ev.target === blatt) blatt.close(); });

  /** Klicks aus jarvis.js (data-j="gh-…") */
  function klick(was, id, el, agentId) {
    const geo = z.geo || geometrie();
    if (was === 'gh-wahl') {
      if (blattModus(geo)) {
        z.auswahl = id; z.agent = agentId || '';
        blatt.classList.toggle('seite', geo.modus !== 'handy');
        blatt.innerHTML = `<div class="gh-blatt-griff" aria-hidden="true"></div>${detailHtml(true)}`;
        if (!blatt.open) blatt.showModal();
        document.querySelectorAll('.gh-ziel.gewaehlt').forEach((e) => e.classList.remove('gewaehlt'));
        if (el) el.classList.add('gewaehlt');
        const t = blatt.querySelector('#ghDetailTitel'); if (t) t.focus({ preventScroll: true });
        return false;
      }
      z.agent = agentId || '';
      z.auswahl = z.auswahl === id && geo.modus === 'tablet' && !agentId ? '' : id;
      return true;  // neu zeichnen (Panel bzw. Liste darunter)
    }
    if (was === 'gh-agent') { z.agent = z.agent === id ? '' : id; if (blatt.open) { blattAuffrischen(); return false; } return true; }
    if (was === 'gh-zu') { if (blatt.open) { blatt.close(); return false; } const alt = z.auswahl; z.auswahl = ''; z.agent = ''; z.fokusNach = alt; return true; }
    return false;
  }

  /** Bereich (bzw. Agent) von außen auswählen, z. B. „Im Gehirn zeigen“ aus der Agentenliste */
  function zeigen(agentOderBereich, katalog) {
    const b = G.bereichVon(agentOderBereich, katalog) || agentOderBereich;
    z.auswahl = b; z.agent = b === agentOderBereich ? '' : agentOderBereich;
  }

  return { html, klick, zeigen, geometrie, blattModus, get zustand() { return z; }, get blatt() { return blatt; } };
})();
window.Gehirn = Gehirn;
