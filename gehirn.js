/* Todo Studio – die Agenten-Wolke in Gehirnform auf der MO-Startseite (Bühne, web/buehne.js) und auf der Team-Seite.
   Die Wolke selbst (Gas, Staubbahnen, Sternenstaub, Sternhaufen, Synapsen, MO-Kern) zeichnet web/wolke.js auf ein
   Canvas; ihre Dichte bildet die Draufsicht eines Gehirns (Stirn oben, viewBox 0 0 1000 1230, immer unverzerrt).
   Darüber liegt hier nur, was bedienbar sein muss: ein blasser Umriss als Hilfe, MO im Mittelspalt, je Bereich ein
   Knopf mit Haufen-Kern und Namen IN der Wolke (wie früher), Ring und Zähler aktiver Bereiche, Teamlinien über MO.
   Linke Hälfte Petrol = Rechnen/Logik/Struktur, rechte Hälfte Terrakotta = Kreatives/Gestalten, schiefergrau = MO,
   Mischbereiche (nah an MO) und noch nicht Zugeordnetes. Anordnung: web/gehirnlogik.js · Zuordnung:
   web/gehirnkonfig.js · Einbau: jarvis.js (Team-Übersicht), buehne.js (MO-Startseite). Die Fläche trägt data-ort
   („team“ bzw. „buehne“); auf der Bühne öffnet ein Bereich immer das Blatt mit seiner Agentenliste.
   Trefferfläche = Zelle um den Haufen (enthält immer einen 44-px-Kreis), per Tab + Enter erreichbar (Knopf mit
   aria-label). Handy: Wolke in voller Bildschirmbreite, ganz kurze Namen; Antippen → Blatt mit Agentenliste ·
   Tablet: Liste darunter · ab 1024 px: Hover/Fokus → Kurzinfo, Klick → Seitenpanel (ab 1280 px neben der Wolke
   420 px, sonst Seitenblatt 380 px). Aktiv = 2-px-Ring in Glow-Farbe + weicher Halo + Synapse vom Kern;
   Teams über beide Hälften → Linien über MO in Glow-Farbe. */
'use strict';

const Gehirn = (() => {
  const G = window.GehirnLogik;
  const K = window.GehirnKonfig;
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const z = { auswahl: '', agent: '', geo: null, daten: null, anordnung: null };
  const SEITE_TEXT = { links: 'linke Hälfte', rechts: 'rechte Hälfte', mitte: 'Mitte' };
  /** Lage eines Bereichs in Worten („linke Hälfte · Mischbereich“, neue Bereiche: „Mitte · noch nicht zugeordnet“) */
  const lageText = (b, gross) => {
    const t = b.offen ? 'Mitte · noch nicht zugeordnet' : SEITE_TEXT[b.seite] + (b.misch ? ' · Mischbereich' : '');
    return gross ? t.replace(/^./, (c) => c.toUpperCase()) : t;
  };
  const buehne = { geo: null, anordnung: null };   // Gehirn auf der MO-Startseite (web/buehne.js)
  let blattOrt = 'team';

  // Anordnung merken: hängt nur von Bereichen, Namen, Gerät und Größe ab – nicht vom Status (Lloyd kostet ~100 ms)
  const gemerkt = new Map();
  function anordnenGemerkt(bereiche, opt) {
    const schluessel = JSON.stringify([bereiche.map((b) => [b.id, b.seite, b.misch, b.kurz, b.handy]), opt.modus, opt.breite, opt.hoehe, opt.maxBreite]);
    if (!gemerkt.has(schluessel)) {
      if (gemerkt.size > 12) gemerkt.delete(gemerkt.keys().next().value);
      gemerkt.set(schluessel, G.anordnen(bereiche, { ...opt, mass }));
    }
    return gemerkt.get(schluessel);
  }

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
    // Handy: die Wolke reicht über den Innenabstand hinaus bis an beide Ränder der Schublade
    const voll = inhalt ? inhalt.clientWidth : innerWidth;
    const panel = innerWidth >= 1280 ? 420 : 380;
    const breit = modus === 'laptop' && innerWidth >= 1280 && iw - panel - 16 >= 560;
    const spalte = breit ? iw - panel - 16 : iw;
    const breite = modus === 'handy' ? voll : spalte;
    // Tablet/Laptop: so hoch, dass das ganze Gehirn ohne Scrollen sichtbar ist (Kopfzeile abgezogen); Handy: volle Breite
    // Erst geschätzt; nach dem Zeichnen misst passtPruefen() nach und zeichnet bei Abweichung einmal neu
    const schluessel = `${innerWidth}x${innerHeight}|${inhalt ? inhalt.clientWidth + 'x' + inhalt.clientHeight : ''}`;
    const kopf = modus === 'laptop' ? 52 : 92;
    const frei = korrektur.schluessel === schluessel ? korrektur.hoehe : (inhalt ? inhalt.clientHeight : innerHeight) - kopf;
    const hoehe = modus === 'handy' ? undefined : Math.max(360, frei);
    return { modus, breit, panel, spalte, breite, hoehe, vw: innerWidth, schluessel, rand: modus === 'handy' && inhalt ? parseFloat(getComputedStyle(inhalt).paddingLeft) || 0 : 0 };
  }
  let korrektur = { schluessel: '', hoehe: 0 };
  /** Passt das Gehirn (Tablet/Laptop) ganz in die sichtbare Höhe seiner Spalte? Sonst einmal mit gemessener Höhe neu. */
  function passtPruefen() {
    const f = document.querySelector('.gh-flaeche[data-ort="team"]');
    const geo = z.geo;
    if (!f || !geo || geo.modus === 'handy' || korrektur.schluessel === geo.schluessel) return;
    const behaelter = f.closest('.tm-spalte-gehirn') || document.getElementById('inhalt');
    const gh = f.closest('.gh');
    if (!behaelter || !gh) return;
    const kopf = f.getBoundingClientRect().top - gh.getBoundingClientRect().top;
    korrektur = { schluessel: geo.schluessel, hoehe: Math.floor(behaelter.clientHeight - kopf - 12) };
    if (Math.abs(korrektur.hoehe - geo.hoehe) > 6 && window.Studio && Studio.zeichnen) Studio.zeichnen();
  }

  // Echte Textbreite der Beschriftungen (Canvas, gleiche Schrift wie die Seite)
  let zeichner = null;
  function mass(text, px) {
    if (!zeichner) zeichner = document.createElement('canvas').getContext('2d');
    zeichner.font = `600 ${px}px ${getComputedStyle(document.body).fontFamily}`;
    return zeichner.measureText(text).width;
  }

  function bereich(id) { return z.daten && z.daten.bereiche.find((b) => b.id === id); }

  // ---------- Hilfslinien über der Wolke: blasser Umriss (nur Hilfe) und Teams über beide Hälften ----------
  function svgHtml(a, teams) {
    const P = G.svgPfade();
    const r1 = (v) => Math.round(v * 10) / 10;
    const linien = [];
    for (const t of teams.filter((x) => x.ueberBeide)) {
      for (const id of t.bereiche) {
        const k = a.knoten.find((x) => x.id === id);
        const b = bereich(id);
        if (!k || !b) continue;
        linien.push(`<path class="gh-teamlinie s-${b.seite}" data-team="${esc(t.id)}" d="M${r1(k.px)} ${r1(k.py)} L${r1(a.mo.x)} ${r1(a.mo.y)}"/>`);
      }
    }
    return `<svg class="gh-svg" viewBox="0 0 ${G.VB.b} ${G.VB.h}" style="left:${a.gehirn.x}px;width:${a.gehirn.b}px;height:${a.gehirn.h}px" aria-hidden="true" focusable="false">
      <path class="gh-lappen s-links" d="${P.links}" vector-effect="non-scaling-stroke"/>
      <path class="gh-lappen s-rechts" d="${P.rechts}" vector-effect="non-scaling-stroke"/>
    </svg>
    <svg class="gh-linien" viewBox="0 0 ${a.breite} ${a.hoehe}" aria-hidden="true" focusable="false">${linien.join('')}</svg>`;
  }

  /** Zähler am Ring – auf der Seite, auf der der Name NICHT steht (er verdeckt ihn nie) */
  function zahlLage(k, t, d) {
    const oben = k.art !== 'oben' && !(k.art !== 'unten' && k.name.t < k.py - 4);
    const rechts = k.art !== 'rechts';
    return `${rechts ? `left:${t / 2 + d / 2 - 6}px` : `right:${t / 2 + d / 2 - 6}px`};top:${oben ? t / 2 - d / 2 - 14 : t / 2 + d / 2 - 6}px`;
  }

  function zielHtml(a, k, ort) {
    const b = bereich(k.id);
    const m = a.masse;
    const t = m.tap;
    const name = `left:${Math.round(k.name.l - k.kasten.l)}px;top:${Math.round(k.name.t - k.kasten.t)}px;width:${Math.ceil(k.name.r - k.name.l)}px;text-align:${k.art === 'links' ? 'right' : k.art === 'rechts' ? 'left' : 'center'}`;
    const aktiv = b.aktiv > 0;
    const offen = z.auswahl === b.id;
    const status = aktiv ? `${b.aktiv} ${b.aktiv === 1 ? 'Agent arbeitet' : 'Agenten arbeiten'} gerade` : 'ruhig';
    const label = `${b.name}, ${lageText(b)}, ${b.agenten.length} Agenten, ${status}`;
    const tip = a.modus === 'laptop' ? `<span class="gh-tip${k.py < 90 ? ' unten' : ''}" aria-hidden="true"><b>${esc(b.name)}</b><span>${esc(lageText(b, true))}${b.gruppe ? ' · ' + esc(b.gruppe) : ''}</span><span>${b.agenten.length} Agenten · ${esc(status)}</span></span>` : '';
    return `<button type="button" class="gh-ziel art-${k.art}${aktiv ? ' aktiv' : ''}${offen ? ' gewaehlt' : ''}" data-j="gh-wahl" data-id="${esc(b.id)}" data-bereich="${esc(b.id)}" data-seite="${b.seite}"${b.misch ? ' data-misch="1"' : ''}${b.offen ? ' data-offen="1"' : ''}
        aria-label="${esc(label)}" ${a.modus === 'tablet' && ort === 'team' ? `aria-expanded="${offen}" aria-controls="ghListe"` : 'aria-haspopup="dialog"'}
        style="left:${Math.round(k.kasten.l)}px;top:${Math.round(k.kasten.t)}px;width:${t}px;height:${t}px">
      <span class="gh-punkt" style="left:${(t - m.d) / 2}px;top:${(t - m.d) / 2}px;width:${m.d}px;height:${m.d}px"></span>
      ${aktiv ? `<span class="gh-zahl" style="${zahlLage(k, t, m.d)}" aria-hidden="true">${b.aktiv}</span>` : ''}
      <span class="gh-name" style="${name}">${esc(k.text)}</span>${tip}
    </button>`;
  }

  // Trefferflächen: Die Knöpfe selbst nehmen keine Zeigerereignisse an; ein Tipp/Klick irgendwo im Gehirn wählt den
  // nächsten Punkt (bzw. den getroffenen Namen) – so ist jede Trefferfläche größer als 44 px, auch am Handy.
  let schwebt = null;
  function trefferBei(ev) {
    const f = ev.target && ev.target.closest && ev.target.closest('.gh-flaeche');
    const a = f && (f.dataset.ort === 'buehne' ? buehne.anordnung : z.anordnung);
    if (!a) return null;
    const r = f.getBoundingClientRect();
    const id = G.treffer(a, ev.clientX - r.left, ev.clientY - r.top);
    return id ? f.querySelector(`.gh-ziel[data-id="${CSS.escape(id)}"]`) : null;
  }
  document.addEventListener('click', (ev) => {
    if (ev.target.closest && ev.target.closest('.gh-ziel')) return;
    const k = trefferBei(ev);
    if (k) { ev.preventDefault(); k.click(); }
  });
  document.addEventListener('pointermove', (ev) => {
    const k = ev.pointerType === 'mouse' ? trefferBei(ev) : null;
    if (k === schwebt) return;
    if (schwebt) schwebt.classList.remove('schwebt');
    schwebt = k;
    if (k) k.classList.add('schwebt');
    document.querySelectorAll('.gh-flaeche').forEach((f) => f.classList.toggle('zeigt', !!k && f.contains(k)));
  });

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
        <p class="gh-ober">${esc(lageText(b, true))}${b.gruppe ? ' · ' + esc(b.gruppe) : ''}</p>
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
    const a = z.anordnung = anordnenGemerkt(z.daten.bereiche, { modus: geo.modus, breite: geo.breite, hoehe: geo.hoehe, maxBreite: geo.breite });
    schwebt = null;
    const aktiv = z.daten.bereiche.filter((b) => b.aktiv).length;
    const ueberBeide = z.daten.teams.filter((t) => t.ueberBeide).length;
    const zusammen = `${z.daten.bereiche.length} Bereiche · ${aktiv ? `${aktiv} aktiv` : 'gerade alle ruhig'}${ueberBeide ? ` · ${ueberBeide} ${ueberBeide === 1 ? 'Team arbeitet' : 'Teams arbeiten'} über beide Hälften` : ''}`;
    const gehirn = `<div class="gh" role="region" data-modus="${geo.modus}" aria-labelledby="ghTitel">
      <div class="gh-zeile"><header class="gh-kopf"><h3 id="ghTitel">Agenten-Wolke</h3><p class="gh-zusammen" aria-live="polite">${esc(zusammen)}</p></header>
      <p class="gh-legende"><span class="gh-leg s-links"><i aria-hidden="true"></i>Links: Rechnen, Logik, Struktur</span><span class="gh-leg s-rechts"><i aria-hidden="true"></i>Rechts: Kreatives, Gestalten</span><span class="gh-leg s-mitte"><i aria-hidden="true"></i>Mitte: MO und Mischbereiche</span><span class="gh-leg gh-leg-aktiv"><i aria-hidden="true"></i>Ring: arbeitet gerade</span></p></div>
      ${flaecheHtml(a, 'team', aktiv, geo.rand)}
    </div>`;
    blattAuffrischen();
    requestAnimationFrame(passtPruefen);
    return { gehirn, detail: z.auswahl && !blattModus(geo) ? detailHtml(true) : '', geo, anordnung: a };
  }

  function flaecheHtml(a, ort, aktiv, rand = 0) {
    const hell = ort === 'team' && document.body.dataset.iwThema === 'hell';
    if (window.Wolke) Wolke.setze(ort, { a, bereiche: z.daten.bereiche, teams: z.daten.teams, hell });
    return `<div class="gh-flaeche" data-ort="${ort}" data-modus="${a.modus}" data-namen="${a.namen}" style="width:${a.breite}px;height:${a.hoehe}px${rand ? `;margin-left:${-rand}px;margin-right:${-rand}px` : ''}">
        <canvas class="gh-wolke" data-ort="${ort}" aria-hidden="true" style="width:${a.breite}px;height:${a.hoehe}px"></canvas>
        ${svgHtml(a, z.daten.teams)}
        <div class="gh-mo${aktiv ? ' aktiv' : ''}"${ort === 'buehne' ? ' id="moKern"' : ''} role="img" aria-label="MO, der Kern der Wolke – verteilt die Aufträge" style="left:${a.mo.x - a.mo.d / 2}px;top:${a.mo.y - a.mo.d / 2}px;width:${a.mo.d}px;height:${a.mo.d}px"><span>MO</span></div>
        ${a.knoten.map((k) => zielHtml(a, k, ort)).join('')}
      </div>`;
  }

  /**
   * Wolke für die MO-Startseite (web/buehne.js): nur Kopfzeile und Fläche, so groß wie der freie Platz
   * (breite × hoehe px) es erlaubt – immer ganz sichtbar und unverzerrt, Namen in der Wolke.
   */
  function buehnenHtml(zustand, katalog, { breite, hoehe }) {
    z.daten = G.aufbereiten(katalog, zustand, K);
    if (z.auswahl && !bereich(z.auswahl)) { z.auswahl = ''; z.agent = ''; }
    const modus = breite < 600 ? 'handy' : innerWidth < 1024 ? 'tablet' : 'laptop';
    const kopf = 26;
    const h = Math.max(200, hoehe - kopf);
    // Handy: Wolke so breit, dass sie auch in der Höhe ganz passt (Breite · 1,23 ≤ Höhe). Reicht die Höhe dafür nicht
    // (kleine Telefone, viele Bereiche: Haufen < 44 px oder Namen stoßen an), volle Breite – die Bühne rollt dann senkrecht
    const opt = modus === 'handy' ? { modus, breite: Math.floor(Math.min(breite, h / G.VERH)) } : { modus, breite: Math.floor(breite), hoehe: Math.floor(h), maxBreite: Math.floor(breite) };
    let a = anordnenGemerkt(z.daten.bereiche, opt);
    let rollt = false;
    if (modus === 'handy' && opt.breite < Math.floor(breite) && (a.minAbstand < a.masse.tap || a.namenKonflikte)) {
      a = anordnenGemerkt(z.daten.bereiche, { modus, breite: Math.floor(breite) });
      rollt = a.hoehe > h;
    }
    buehne.anordnung = a;
    buehne.geo = { modus, breite, hoehe, rollt };
    const aktiv = z.daten.bereiche.filter((b) => b.aktiv).length;
    const zusammen = `${z.daten.bereiche.length} Bereiche · ${aktiv ? `${aktiv} aktiv` : 'gerade alle ruhig'}`;
    blattAuffrischen();
    return `<div class="gh gh-buehne" role="region" data-modus="${modus}"${rollt ? ' data-rollt="1"' : ''} aria-labelledby="ghBuehneTitel">
      <p class="gh-buehne-kopf"><b id="ghBuehneTitel">Agenten-Wolke</b><span>${esc(zusammen)}</span></p>
      ${flaecheHtml(a, 'buehne', aktiv)}
    </div>`;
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
    if (blattOrt === 'buehne' || blattModus(z.geo || geometrie())) { z.auswahl = ''; z.agent = ''; }
    document.querySelectorAll('.gh-ziel.gewaehlt').forEach((e) => e.classList.remove('gewaehlt'));
    const k = id && document.querySelector(`.gh-flaeche[data-ort="${blattOrt}"] .gh-ziel[data-id="${CSS.escape(id)}"]`);
    if (k) k.focus();
  });
  blatt.addEventListener('click', (ev) => { if (ev.target === blatt) blatt.close(); });

  /** Klicks aus jarvis.js (data-j="gh-…") */
  function klick(was, id, el, agentId) {
    const geo = z.geo || geometrie();
    if (was === 'gh-wahl') {
      const aufBuehne = !!(el && el.closest && el.closest('.gh-flaeche[data-ort="buehne"]'));
      if (aufBuehne || blattModus(geo)) {
        blattOrt = aufBuehne ? 'buehne' : 'team';
        z.auswahl = id; z.agent = agentId || '';
        blatt.classList.toggle('seite', aufBuehne ? innerWidth >= 600 : geo.modus !== 'handy');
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

  return { html, buehnenHtml, klick, zeigen, geometrie, blattModus, get zustand() { return z; }, get buehne() { return buehne; }, get blatt() { return blatt; } };
})();
window.Gehirn = Gehirn;
