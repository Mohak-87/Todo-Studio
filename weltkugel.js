/* Todo Studio – Weltkugel als Vollbild-Ebene (ersetzt die frühere Erdkugel in der Wolke).
   Orthografische 3D-Kugel auf Canvas mit d3-geo (lokal in web/vendor) und Natural-Earth-Daten (lokal in web/welt):
   Ozeane, Landflächen, Küsten- und Ländergrenzen. Drehen per Finger/Maus (mit Schwung), Zoomen per Mausrad, zwei Fingern,
   Knöpfen oder Tastatur (Pfeile, + / −); weiche Animation zu einem Ort. Punkte in vier Farben mit Legende, gebündelt,
   wenn mehrere am selben Ort liegen; Antippen zeigt Titel, einen Satz, die Quelle als Link und das Datum.
   Öffnet sich nur (a) per Kugel-Symbol, (b) auf ausdrücklichen Wunsch, (c) bei einer Themenfrage (Regeln: WeltLogik). */
'use strict';

const Weltkugel = (() => {
  const W = window.WeltLogik;
  const esc = (s) => Studio.esc(s);
  const reduziert = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const D = Math.PI / 180;

  const z = {
    offen: false, bereit: false, punkte: [], buendel: [], titel: 'Weltlage', quelle: '', gewaehlt: null,
    rot: [-10, -30, 0], skala: 1, ziehen: null, schwung: null, anim: null, fein: null, grob: null, laedt: null, zuletztFokus: null
  };

  // ---------- Ebene ----------
  const ebene = document.createElement('div');
  ebene.className = 'wk-ebene';
  ebene.hidden = true;
  ebene.setAttribute('role', 'dialog');
  ebene.setAttribute('aria-modal', 'true');
  ebene.setAttribute('aria-labelledby', 'wkTitel');
  ebene.innerHTML = `
    <header class="wk-kopf">
      <div class="wk-titel"><small id="wkQuelle">Weltkugel</small><h2 id="wkTitel">Weltlage</h2></div>
      <div class="wk-kopf-knoepfe">
        <button type="button" class="wk-knopf" data-wk="liste" aria-expanded="false" aria-controls="wkListe" title="Alle Punkte als Liste">☰ <span>Liste</span></button>
        <button type="button" class="wk-knopf wk-zu" data-wk="zu" aria-label="Weltkugel schließen" title="Schließen (Esc)">✕</button>
      </div>
    </header>
    <div class="wk-buehne">
      <canvas class="wk-canvas" tabindex="0" role="img" aria-roledescription="drehbare Weltkugel"
        aria-label="Weltkugel. Ziehen oder Pfeiltasten zum Drehen, Mausrad, zwei Finger oder Plus und Minus zum Zoomen. Punkte stehen auch in der Liste."></canvas>
      <p class="wk-laden" aria-live="polite">Weltkarte wird geladen …</p>
    </div>
    <div class="wk-legende" role="group" aria-label="Legende">
      ${W.ART_IDS.map((a) => `<span class="wk-leg" data-art="${a}"><i style="background:${W.ARTEN[a].farbe}" aria-hidden="true"></i>${esc(legendeText(a))}</span>`).join('')}
    </div>
    <div class="wk-zoom" role="group" aria-label="Zoom">
      <button type="button" class="wk-knopf" data-wk="plus" aria-label="Hineinzoomen">＋</button>
      <button type="button" class="wk-knopf" data-wk="minus" aria-label="Herauszoomen">−</button>
      <button type="button" class="wk-knopf" data-wk="mitte" aria-label="Ganze Kugel zeigen" title="Ganze Kugel">◯</button>
    </div>
    <p class="wk-leer" hidden></p>
    <section class="wk-karte" id="wkKarte" hidden aria-live="polite"></section>
    <nav class="wk-liste" id="wkListe" hidden aria-label="Alle Punkte"></nav>
    <p class="unsichtbar" id="wkAnsage" aria-live="polite"></p>`;
  document.body.appendChild(ebene);
  const $ = (s) => ebene.querySelector(s);
  const canvas = $('.wk-canvas');
  const ctx = canvas.getContext('2d');
  const karte = $('#wkKarte');
  const liste = $('#wkListe');

  function legendeText(a) { return { rot: 'Rot: großer Einfluss', gruen: 'Grün: positive Nachricht', orange: 'Orange: weitere Meldungen', blau: 'Blau: zu Ihrer Frage' }[a]; }

  // ---------- Kartendaten (TopoJSON, ohne Zusatzbibliothek gelesen) ----------
  function topoLesen(topo) {
    const t = topo.transform;
    const arcs = topo.arcs.map((arc) => {
      let x = 0, y = 0;
      return arc.map((p) => { x += p[0]; y += p[1]; return t ? [x * t.scale[0] + t.translate[0], y * t.scale[1] + t.translate[1]] : [p[0], p[1]]; });
    });
    const bogen = (i) => (i < 0 ? arcs[~i].slice().reverse() : arcs[i]);
    const ring = (idx) => { const r = []; idx.forEach((i, k) => { const b = bogen(i); r.push(...(k ? b.slice(1) : b)); }); return r; };
    const geo = (g) => g.type === 'Polygon' ? { type: 'Polygon', coordinates: g.arcs.map(ring) }
      : g.type === 'MultiPolygon' ? { type: 'MultiPolygon', coordinates: g.arcs.map((p) => p.map(ring)) } : null;
    const land = { type: 'GeometryCollection', geometries: topo.objects.land.geometries.map(geo).filter(Boolean) };
    // Ländergrenzen: Bögen, die zwei verschiedene Länder teilen (ohne Küsten)
    const nutzer = new Map();
    topo.objects.countries.geometries.forEach((g, gi) => {
      const alle = g.type === 'Polygon' ? g.arcs.flat() : g.type === 'MultiPolygon' ? g.arcs.flat(2) : [];
      for (const i of alle) { const k = i < 0 ? ~i : i; const s = nutzer.get(k) || new Set(); s.add(gi); nutzer.set(k, s); }
    });
    const grenzen = { type: 'MultiLineString', coordinates: [...nutzer].filter(([, s]) => s.size > 1).map(([k]) => arcs[k]) };
    const kueste = { type: 'MultiLineString', coordinates: [...nutzer].filter(([, s]) => s.size === 1).map(([k]) => arcs[k]) };
    return { land, grenzen, kueste };
  }

  async function datenLaden(datei) {
    const r = await fetch(datei);
    if (!r.ok) throw new Error('Kartendaten fehlen (' + r.status + ')');
    return topoLesen(await r.json());
  }

  function laden() {
    if (z.laedt) return z.laedt;
    z.laedt = (async () => {
      if (!window.d3 || !d3.geoOrthographic) throw new Error('Kartenbibliothek fehlt');
      z.grob = await datenLaden('welt/countries-110m.json');
      z.bereit = true;
      $('.wk-laden').hidden = true;
      zeichnen();
      // Feine Küsten (1:50 Mio.) im Hintergrund – gezeichnet, sobald die Kugel ruht
      datenLaden('welt/countries-50m.json').then((d) => { z.fein = d; zeichnen(); }).catch(() => { /* grob reicht */ });
    })().catch((err) => { $('.wk-laden').textContent = 'Die Weltkarte konnte nicht geladen werden: ' + err.message; throw err; });
    return z.laedt;
  }

  // ---------- Projektion und Zeichnen ----------
  const proj = window.d3 ? d3.geoOrthographic().clipAngle(90).precision(0.6) : null;
  const pfad = window.d3 ? d3.geoPath(proj, ctx) : null;
  const netz = window.d3 ? d3.geoGraticule10() : null;
  let breite = 0, hoehe = 0, dpr = 1, grundRadius = 1;

  function groesse() {
    const r = canvas.getBoundingClientRect();
    dpr = Math.min(2, window.devicePixelRatio || 1);
    breite = Math.max(1, r.width); hoehe = Math.max(1, r.height);
    canvas.width = Math.round(breite * dpr); canvas.height = Math.round(hoehe * dpr);
    grundRadius = Math.min(breite, hoehe) * 0.44;
    zeichnen();
  }

  function farben() {
    const hell = document.body.dataset.thema === 'hell';
    return hell
      ? { meerInnen: '#cfe6f7', meerAussen: '#9cc7e6', land: '#f4efe2', landRand: '#556070', grenze: 'rgba(85, 96, 112, .55)', netz: 'rgba(60, 90, 130, .14)', glanz: 'rgba(255,255,255,.55)', schatten: 'rgba(30, 50, 80, .25)', atmo: 'rgba(80, 150, 230, .28)', punktRand: '#ffffff', text: '#151821' }
      : { meerInnen: '#123a63', meerAussen: '#061a33', land: '#2f4a3a', landRand: '#c9d8e6', grenze: 'rgba(214, 226, 240, .45)', netz: 'rgba(160, 200, 255, .10)', glanz: 'rgba(255,255,255,.10)', schatten: 'rgba(0, 0, 0, .45)', atmo: 'rgba(90, 160, 255, .35)', punktRand: '#0b1220', text: '#f3f5f8' };
  }

  let malt = 0;
  function zeichnen() { if (!malt) malt = requestAnimationFrame(() => { malt = 0; malen(); }); }

  function malen() {
    if (!z.offen || !proj) return;
    const f = farben();
    const r = grundRadius * z.skala;
    proj.translate([breite / 2, hoehe / 2]).scale(r).rotate(z.rot);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, breite, hoehe);
    const cx = breite / 2, cy = hoehe / 2;
    // Atmosphäre
    const atmo = ctx.createRadialGradient(cx, cy, r * 0.96, cx, cy, r * 1.12);
    atmo.addColorStop(0, f.atmo); atmo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = atmo; ctx.beginPath(); ctx.arc(cx, cy, r * 1.12, 0, 2 * Math.PI); ctx.fill();
    // Meer mit Lichteinfall von links oben
    const meer = ctx.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.1, cx, cy, r);
    meer.addColorStop(0, f.meerInnen); meer.addColorStop(1, f.meerAussen);
    ctx.fillStyle = meer; ctx.beginPath(); pfad({ type: 'Sphere' }); ctx.fill();
    // Gradnetz
    ctx.beginPath(); pfad(netz); ctx.strokeStyle = f.netz; ctx.lineWidth = 0.7; ctx.stroke();
    const daten = (z.fein && !z.ziehen && !z.anim && !z.schwung) ? z.fein : z.grob;
    if (daten) {
      ctx.beginPath(); pfad(daten.land); ctx.fillStyle = f.land; ctx.fill();
      ctx.beginPath(); pfad(daten.grenzen); ctx.strokeStyle = f.grenze; ctx.lineWidth = Math.min(1.1, 0.5 + z.skala * 0.15); ctx.stroke();
      ctx.beginPath(); pfad(daten.kueste); ctx.strokeStyle = f.landRand; ctx.lineWidth = Math.min(1.6, 0.8 + z.skala * 0.15); ctx.stroke();
    }
    // Glanz und Schatten für die Plastizität
    const glanz = ctx.createRadialGradient(cx - r * 0.45, cy - r * 0.5, 0, cx - r * 0.2, cy - r * 0.25, r * 1.1);
    glanz.addColorStop(0, f.glanz); glanz.addColorStop(0.5, 'rgba(255,255,255,0)'); glanz.addColorStop(1, f.schatten);
    ctx.fillStyle = glanz; ctx.beginPath(); pfad({ type: 'Sphere' }); ctx.fill();
    punkteMalen(f, r);
  }

  /** Sichtbar, wenn der Punkt auf der Vorderseite liegt. */
  function sichtbar(lon, lat) {
    const c = proj.invert([breite / 2, hoehe / 2]);
    return c && d3.geoDistance([lon, lat], c) < Math.PI / 2 - 0.02;
  }

  function punkteMalen(f, r) {
    const gross = Math.max(7, Math.min(11, r / 34));
    z.treffer = [];
    for (const b of z.buendel) {
      if (!sichtbar(b.lon, b.lat)) continue;
      const [x, y] = proj([b.lon, b.lat]);
      const n = b.punkte.length;
      const rad = gross + (n > 1 ? 3 : 0);
      const gew = z.gewaehlt === b;
      ctx.beginPath(); ctx.arc(x, y, rad + (gew ? 5 : 3), 0, 2 * Math.PI); ctx.fillStyle = W.ARTEN[b.art].farbe + '40'; ctx.fill();
      // Bündel mit mehreren Farben: Ring in den weiteren Farben
      if (b.arten.length > 1) {
        b.arten.forEach((a, i) => { ctx.beginPath(); ctx.arc(x, y, rad + 2, (i / b.arten.length) * 2 * Math.PI - Math.PI / 2, ((i + 1) / b.arten.length) * 2 * Math.PI - Math.PI / 2); ctx.strokeStyle = W.ARTEN[a].farbe; ctx.lineWidth = 3; ctx.stroke(); });
      }
      ctx.beginPath(); ctx.arc(x, y, rad, 0, 2 * Math.PI); ctx.fillStyle = W.ARTEN[b.art].farbe; ctx.fill();
      ctx.lineWidth = gew ? 3 : 2; ctx.strokeStyle = gew ? f.text : f.punktRand; ctx.stroke();
      if (n > 1) { ctx.fillStyle = '#ffffff'; ctx.font = `700 ${Math.round(rad * 1.1)}px system-ui, sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(n), x, y + 0.5); }
      z.treffer.push({ b, x, y, rad: Math.max(rad + 8, 22) });   // großzügige Tippfläche (mind. 44 px)
    }
  }

  // ---------- Punkte setzen ----------
  function punkteSetzen(liste, { titel = 'Weltlage', quelle = '' } = {}) {
    z.punkte = W.orteNormalisieren(liste, { max: W.MAX_PUNKTE });
    z.buendel = W.buendeln(z.punkte);
    z.titel = titel; z.quelle = quelle; z.gewaehlt = null;
    $('#wkTitel').textContent = titel;
    $('#wkQuelle').textContent = quelle || 'Weltkugel';
    const vorhanden = new Set(z.punkte.map((p) => p.art));
    ebene.querySelectorAll('.wk-leg').forEach((l) => l.classList.toggle('ohne', !vorhanden.has(l.dataset.art)));
    const leer = $('.wk-leer');
    leer.hidden = !!z.punkte.length;
    leer.textContent = z.punkte.length ? '' : 'Noch keine Meldungen auf der Kugel. Sagen Sie „Lagebericht“, dann färbt MO die wichtigsten Meldungen ein.';
    karte.hidden = true;
    listeZeichnen();
    zeichnen();
  }

  function datumText(d) {
    if (!d) return '';
    const x = new Date(d.length === 10 ? d + 'T12:00:00' : d);
    return isNaN(x) ? d : x.toLocaleString('de-DE', d.length === 10 ? { day: 'numeric', month: 'long', year: 'numeric' } : { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) + (d.length === 10 ? '' : ' Uhr');
  }
  function quelleHtml(p) {
    if (!p.quelle) return '';
    let host = '';
    try { host = new URL(p.quelle).hostname.replace(/^www\./, ''); } catch (e) { host = 'Quelle'; }
    return `<a href="${esc(p.quelle)}" target="_blank" rel="noopener noreferrer">${esc(p.quelleName || host)} ↗</a>`;
  }
  function punktHtml(p) {
    const a = W.ARTEN[p.art];
    return `<article class="wk-meldung" data-art="${p.art}">
      <p class="wk-art"><i style="background:${a.farbe}" aria-hidden="true"></i>${esc(a.name)}${p.name ? ' · ' + esc(p.name) : ''}</p>
      <h3>${esc(p.titel || p.name)}</h3>
      ${p.text && p.text !== p.titel ? `<p class="wk-satz">${esc(p.text)}</p>` : ''}
      <p class="wk-fuss">${quelleHtml(p)}${p.datum ? `<time datetime="${esc(p.datum)}">${esc(datumText(p.datum))}</time>` : ''}</p>
    </article>`;
  }

  function karteZeigen(b) {
    z.gewaehlt = b;
    karte.innerHTML = `<div class="wk-karte-kopf"><b>${esc(b.name)}${b.punkte.length > 1 ? ` · ${b.punkte.length} Meldungen` : ''}</b>
      <button type="button" class="wk-knopf klein" data-wk="karte-zu" aria-label="Meldung schließen">✕</button></div>
      <div class="wk-karte-liste">${b.punkte.map(punktHtml).join('')}</div>`;
    karte.hidden = false;
    $('#wkAnsage').textContent = `${b.name}: ${b.punkte.length === 1 ? (b.punkte[0].titel || b.punkte[0].text) : b.punkte.length + ' Meldungen'}`;
    zeichnen();
  }

  function listeZeichnen() {
    liste.innerHTML = z.buendel.length
      ? `<ul>${z.buendel.map((b, i) => `<li><button type="button" data-wk="punkt" data-i="${i}"><i style="background:${W.ARTEN[b.art].farbe}" aria-hidden="true"></i><span><b>${esc(b.name)}</b> ${esc(b.punkte[0].titel || b.punkte[0].text)}${b.punkte.length > 1 ? ` <em>+${b.punkte.length - 1}</em>` : ''}</span></button></li>`).join('')}</ul>`
      : '<p>Keine Punkte.</p>';
  }

  // ---------- Bewegung ----------
  function begrenzen() { z.skala = Math.max(0.6, Math.min(8, z.skala)); z.rot[1] = Math.max(-89, Math.min(89, z.rot[1])); }

  /** Weich zu einem Ort drehen (und etwas heranzoomen). */
  function zuOrt(lon, lat, { skala = Math.max(z.skala, 1.6), dauer = 1300 } = {}) {
    stoppen();
    const von = z.rot.slice(), nach = [-lon, -lat, 0];
    // kürzester Weg in der Länge
    let dl = ((nach[0] - von[0]) % 360 + 540) % 360 - 180;
    const s0 = z.skala;
    if (reduziert || dauer <= 0) { z.rot = [(((von[0] + dl) % 360) + 540) % 360 - 180, nach[1], 0]; z.skala = skala; begrenzen(); return zeichnen(); }
    const t0 = performance.now();
    const schritt = (t) => {
      const u = Math.min(1, (t - t0) / dauer);
      const e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
      // beim Weg über die halbe Erde kurz herauszoomen, dann wieder heran
      const bogen = Math.sin(u * Math.PI) * Math.min(0.35, Math.abs(dl) / 360);
      z.rot = [von[0] + dl * e, von[1] + (nach[1] - von[1]) * e, 0];
      z.skala = (s0 + (skala - s0) * e) * (1 - bogen);
      malen();
      z.anim = u < 1 ? requestAnimationFrame(schritt) : null;
      if (!z.anim) { z.rot[0] = ((z.rot[0] % 360) + 540) % 360 - 180; zeichnen(); }
    };
    z.anim = requestAnimationFrame(schritt);
  }
  function stoppen() { if (z.anim) cancelAnimationFrame(z.anim); if (z.schwung) cancelAnimationFrame(z.schwung); z.anim = null; z.schwung = null; }

  const zeiger = new Map();
  canvas.addEventListener('pointerdown', (ev) => {
    canvas.setPointerCapture(ev.pointerId);
    zeiger.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    stoppen();
    if (zeiger.size === 1) z.ziehen = { x: ev.clientX, y: ev.clientY, rot: z.rot.slice(), t: performance.now(), vx: 0, vy: 0, bewegt: 0, lx: ev.clientX, ly: ev.clientY };
    else if (zeiger.size === 2) { const [a, b] = [...zeiger.values()]; z.pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), skala: z.skala }; }
  });
  canvas.addEventListener('pointermove', (ev) => {
    if (!zeiger.has(ev.pointerId)) return;
    zeiger.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
    if (zeiger.size >= 2 && z.pinch) {
      const [a, b] = [...zeiger.values()];
      z.skala = z.pinch.skala * Math.hypot(a.x - b.x, a.y - b.y) / Math.max(1, z.pinch.d);
      begrenzen(); zeichnen(); return;
    }
    const g = z.ziehen;
    if (!g) return;
    const k = 90 / (grundRadius * z.skala);      // Grad je Pixel – fühlt sich bei jedem Zoom gleich an
    const jetzt = performance.now(), dt = Math.max(1, jetzt - g.t);
    g.vx = (ev.clientX - g.lx) / dt; g.vy = (ev.clientY - g.ly) / dt; g.lx = ev.clientX; g.ly = ev.clientY; g.t = jetzt;
    g.bewegt = Math.max(g.bewegt, Math.hypot(ev.clientX - g.x, ev.clientY - g.y));
    z.rot = [g.rot[0] + (ev.clientX - g.x) * k, g.rot[1] - (ev.clientY - g.y) * k, 0];
    begrenzen(); zeichnen();
  });
  function loslassen(ev) {
    if (!zeiger.has(ev.pointerId)) return;
    zeiger.delete(ev.pointerId);
    if (zeiger.size < 2) z.pinch = null;
    const g = z.ziehen;
    if (zeiger.size || !g) return;
    z.ziehen = null;
    if (g.bewegt < 6) { tippen(ev); zeichnen(); return; }
    // Schwung: langsam auslaufen lassen
    let vx = g.vx, vy = g.vy;
    if (reduziert || Math.hypot(vx, vy) < 0.05) return zeichnen();
    const k = 90 / (grundRadius * z.skala);
    const lauf = () => {
      vx *= 0.93; vy *= 0.93;
      z.rot = [z.rot[0] + vx * 16 * k, z.rot[1] - vy * 16 * k, 0];
      begrenzen(); malen();
      z.schwung = Math.hypot(vx, vy) > 0.01 ? requestAnimationFrame(lauf) : null;
      if (!z.schwung) zeichnen();
    };
    z.schwung = requestAnimationFrame(lauf);
  }
  canvas.addEventListener('pointerup', loslassen);
  canvas.addEventListener('pointercancel', loslassen);
  canvas.addEventListener('wheel', (ev) => { ev.preventDefault(); stoppen(); z.skala *= Math.exp(-ev.deltaY * 0.0015); begrenzen(); zeichnen(); }, { passive: false });

  function tippen(ev) {
    const r = canvas.getBoundingClientRect();
    const x = ev.clientX - r.left, y = ev.clientY - r.top;
    const t = (z.treffer || []).map((h) => ({ h, d: Math.hypot(h.x - x, h.y - y) })).filter((o) => o.d <= o.h.rad).sort((a, b) => a.d - b.d)[0];
    if (t) karteZeigen(t.h.b); else { karte.hidden = true; z.gewaehlt = null; }
  }

  canvas.addEventListener('keydown', (ev) => {
    const schritt = 12 / z.skala;
    const tasten = { ArrowLeft: () => { z.rot[0] += schritt; }, ArrowRight: () => { z.rot[0] -= schritt; }, ArrowUp: () => { z.rot[1] -= schritt; }, ArrowDown: () => { z.rot[1] += schritt; },
      '+': () => { z.skala *= 1.25; }, '=': () => { z.skala *= 1.25; }, '-': () => { z.skala /= 1.25; } };
    if (!tasten[ev.key]) return;
    ev.preventDefault(); stoppen(); tasten[ev.key](); begrenzen(); zeichnen();
  });

  // ---------- Bedienung ----------
  ebene.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-wk]');
    if (!b) return;
    const w = b.dataset.wk;
    if (w === 'zu') schliessen();
    if (w === 'plus') { stoppen(); z.skala *= 1.4; begrenzen(); zeichnen(); }
    if (w === 'minus') { stoppen(); z.skala /= 1.4; begrenzen(); zeichnen(); }
    if (w === 'mitte') { stoppen(); zuOrt(-z.rot[0], -z.rot[1], { skala: 1, dauer: 600 }); }
    if (w === 'karte-zu') { karte.hidden = true; z.gewaehlt = null; zeichnen(); canvas.focus(); }
    if (w === 'liste') { const auf = liste.hidden; liste.hidden = !auf; b.setAttribute('aria-expanded', String(auf)); if (auf) { const e = liste.querySelector('button'); if (e) e.focus(); } }
    if (w === 'punkt') {
      const bd = z.buendel[Number(b.dataset.i)];
      if (bd) { if (innerWidth <= 860) { liste.hidden = true; $('[data-wk="liste"]').setAttribute('aria-expanded', 'false'); } zuOrt(bd.lon, bd.lat); karteZeigen(bd); }
    }
  });
  document.addEventListener('keydown', (ev) => {
    if (!z.offen || ev.key !== 'Escape') return;
    ev.stopPropagation(); ev.preventDefault();
    if (!karte.hidden) { karte.hidden = true; z.gewaehlt = null; zeichnen(); return; }
    schliessen();
  }, true);
  // Fokus innerhalb der Ebene halten (Tab / Umschalt+Tab)
  ebene.addEventListener('keydown', (ev) => {
    if (ev.key !== 'Tab') return;
    const f = [...ebene.querySelectorAll('button, a[href], [tabindex="0"]')].filter((e) => e.offsetParent !== null);
    if (!f.length) return;
    if (ev.shiftKey && document.activeElement === f[0]) { ev.preventDefault(); f[f.length - 1].focus(); }
    else if (!ev.shiftKey && document.activeElement === f[f.length - 1]) { ev.preventDefault(); f[0].focus(); }
  });
  window.addEventListener('resize', () => { if (z.offen) groesse(); });
  document.addEventListener('studio:thema', () => { if (z.offen) zeichnen(); });
  // MO spricht einen Satz → zum darin genannten Ort drehen (wie früher bei der Erdkugel)
  window.addEventListener('mo:satz', (ev) => {
    if (!z.offen || z.ziehen) return;
    const satz = String(ev.detail || '').toLowerCase();
    const b = z.buendel.find((x) => x !== z.gewaehlt && x.name && satz.includes(x.name.toLowerCase().split(/[ ,(]/)[0]));
    if (b) { zuOrt(b.lon, b.lat); karteZeigen(b); }
  });

  // ---------- Öffnen / Schließen ----------
  async function oeffnen(punkte, opt = {}) {
    // Fokus kehrt beim Schließen zum auslösenden Knopf zurück (Safari fokussiert Knöpfe beim Antippen nicht von selbst)
    if (!z.offen) z.zuletztFokus = opt.ausloeser || document.activeElement;
    z.offen = true;
    ebene.hidden = false;
    document.body.classList.add('wk-an');
    punkteSetzen(punkte || [], opt);
    groesse();
    canvas.focus({ preventScroll: true });
    try { await laden(); } catch (e) { return; }
    groesse();
    // Erst zum wichtigsten Punkt drehen (rot vor blau vor grün vor orange), sonst Europa
    const ziel = z.buendel.slice().sort((a, b) => W.RANG[a.art] - W.RANG[b.art])[0];
    if (opt.ohneFlug) return;
    if (ziel && opt.zuPunkt !== false) zuOrt(ziel.lon, ziel.lat, { skala: z.punkte.length > 6 ? 1.15 : 1.5, dauer: 1600 });
    else zuOrt(10, 45, { skala: 1, dauer: 900 });
  }

  function schliessen() {
    if (!z.offen) return;
    stoppen();
    z.offen = false;
    ebene.hidden = true;
    karte.hidden = true; liste.hidden = true;
    document.body.classList.remove('wk-an');
    // Fokus zurück – wurde der Knopf inzwischen neu gezeichnet (Seitenanzeigen, Chat), den gleichwertigen sichtbaren nehmen
    let f = z.zuletztFokus;
    if (f && !f.isConnected && f.dataset) {
      const sel = f.dataset.kugel ? `[data-kugel="${f.dataset.kugel}"]` : f.dataset.j && f.dataset.id ? `[data-j="${f.dataset.j}"][data-id="${f.dataset.id}"]` : '';
      f = sel ? [...document.querySelectorAll(sel)].find((e) => e.offsetParent !== null) : null;
    }
    if (f && f.focus) { try { f.focus(); } catch (e) { /* egal */ } }
  }

  function zentraleBereit() { const c = Studio.cfg; return !!(c.zentrale && (c.zentrale === 'demo' || c.zentraleSchluessel)); }
  async function zentrale(pfad) {
    const c = Studio.cfg;
    if (c.zentrale === 'demo') return DemoZentrale.aufruf('GET', pfad);
    const res = await fetch(c.zentrale + pfad, { headers: { Authorization: 'Bearer ' + c.zentraleSchluessel }, signal: AbortSignal.timeout(20000) });
    const r = await res.json();
    if (!r.ok) throw new Error(r.fehler || 'Fehler der Zentrale');
    return r.daten;
  }

  /** (a) Kugel-Symbol bei „Lage“: Punkte des heutigen Lageberichts (von MO gefärbt), sonst frisch aus den Quellen. */
  async function lageOeffnen({ ausloeser = null } = {}) {
    const chat = (window.Jarvis && Jarvis.zustand && Jarvis.zustand.chat) || [];
    const heute = Studio.heuteIso();
    const lage = chat.filter((m) => m.von === 'jarvis' && m.kugel === 'lage' && Array.isArray(m.orte) && m.orte.length && Studio.heuteIso(new Date(m.zeit)) === heute).pop();
    if (lage) return oeffnen(lage.orte, { titel: 'Weltlage', quelle: 'Lagebericht von ' + new Date(lage.zeit).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) + ' Uhr', ausloeser });
    oeffnen([], { titel: 'Weltlage', quelle: 'Meldungen werden geholt …', ohneFlug: true, ausloeser });
    if (!zentraleBereit()) { punkteSetzen([], { titel: 'Weltlage', quelle: 'Ohne Zentrale keine Meldungen' }); return; }
    try {
      const w = await zentrale('/api/weltlage');
      if (!z.offen) return;
      punkteSetzen(w.punkte || [], { titel: 'Weltlage', quelle: `Aus den Nachrichtenquellen · ${new Date(w.zeit).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr` });
      const ziel = z.buendel.slice().sort((a, b) => W.RANG[a.art] - W.RANG[b.art])[0];
      if (ziel) zuOrt(ziel.lon, ziel.lat, { skala: 1.15, dauer: 1600 });
    } catch (err) { punkteSetzen([], { titel: 'Weltlage', quelle: 'Meldungen nicht abrufbar: ' + err.message }); }
  }

  /** Antwort von MO mit Orten: Themenfrage zeigt die blauen Orte und, falls vorhanden, die Lage von heute dazu. */
  function nachrichtOeffnen(m, ausloeser = null) {
    if (!m || !Array.isArray(m.orte)) return;
    let punkte = m.orte;
    if (m.kugel === 'thema') {
      const chat = (window.Jarvis && Jarvis.zustand && Jarvis.zustand.chat) || [];
      const lage = chat.filter((x) => x.kugel === 'lage' && Studio.heuteIso(new Date(x.zeit)) === Studio.heuteIso()).pop();
      if (lage) punkte = m.orte.concat(lage.orte.filter((p) => p.art !== 'blau'));
    }
    const titel = { lage: 'Weltlage', thema: 'Zu Ihrer Frage', befehl: 'Weltkugel' }[m.kugel] || 'Orte aus der Antwort';
    oeffnen(punkte, { titel, quelle: 'MO · ' + new Date(m.zeit).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) + ' Uhr', ausloeser });
  }

  /** Für die Bildschirmfotos (Demo): Lage von heute plus Themenfrage – alle vier Farben. */
  function demoZeigen() {
    const demo = typeof DemoZentrale !== 'undefined' ? DemoZentrale : null;
    const lage = demo && demo.demoWeltlage ? demo.demoWeltlage() : [];
    const frage = demo && demo.demoThema ? demo.demoThema() : [];
    return oeffnen(frage.concat(lage), { titel: 'Zu Ihrer Frage: Sudan', quelle: 'Demo · Lagebericht und Themenfrage' });
  }
  function demoAntippen() {
    const b = z.buendel.filter((x) => x.punkte.length > 1).sort((a, c) => c.punkte.length - a.punkte.length)[0] || z.buendel[0];
    if (b) { zuOrt(b.lon, b.lat, { skala: 1.7, dauer: reduziert ? 0 : 700 }); karteZeigen(b); }
  }

  /** Messhilfe für Tests: n Bilder wie beim Drehen zeichnen (grobe Küsten), mittlere Zeit je Bild in ms. */
  function bildZeit(n = 30) {
    if (!z.offen || !z.grob) return -1;
    const war = z.ziehen; z.ziehen = { messung: true };
    const t0 = performance.now();
    for (let i = 0; i < n; i++) { z.rot[0] += 3; malen(); }
    z.ziehen = war; zeichnen();
    return (performance.now() - t0) / n;
  }

  return {
    oeffnen, schliessen, lageOeffnen, nachrichtOeffnen, demoZeigen, demoAntippen, zuOrt, bildZeit,
    get offen() { return z.offen; }, get bereit() { return z.bereit; }, get zustand() { return z; }
  };
})();
window.Weltkugel = Weltkugel;
