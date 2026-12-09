/* Todo Studio – Agenten-Wolke in Gehirnform (MO-Startseite und Team-Seite): reine Logik ohne DOM (im Browser
   window.GehirnLogik, in Node per require – tests/gehirn.test.mjs). Gezeichnet wird die Wolke von web/wolke.js,
   die Knöpfe und Namen setzt web/gehirn.js.
   - FORM:          Gehirn in der Draufsicht (Stirn oben, viewBox 0 0 1000 1230): Umriss je Hälfte, Furchen, Mittelspalt
   - seite():       Hälfte eines Bereichs laut Konfiguration (web/gehirnkonfig.js); Unbekanntes → Mitte
   - aufbereiten(): Bereiche mit Agenten und Status, aktive Bereiche (Zähler), Teams laufender Aufträge über beide Hälften
   - anordnen():    Plätze der Bereiche (Sternhaufen der Wolke) INNERHALB ihrer Hirnhälfte – gleichmäßig über die Fläche
                    verteilt (Lloyd-Verfahren), Mischbereiche am nächsten an MO, Namen IN der Wolke am Haufen, ohne
                    Überschneidung, Tippflächen ≥ 44 px. Immer unverzerrt (gleicher Maßstab in x und y).
   - wolkenPunkte(): reproduzierbare Gas-, Staub- und Sternpunkte, deren Dichte die Gehirn-Silhouette bildet. */
'use strict';
(function () {
  // viewBox und MO im Mittelspalt (Mitte der Länge); VERH = Höhe : Breite des Gehirns
  const VB = { b: 1000, h: 1230, mx: 500, my: 640 };
  const VERH = VB.h / VB.b;
  const ARBEITET = ['arbeitet', 'laeuft', 'prueft', 'ueberarbeitet'];
  const STATUS = { geplant: 'wartet', wartet: 'wartet', fertig: 'fertig', bestanden: 'fertig', fehler: 'fehler', abgebrochen: 'fehler', gestoppt: 'fehler' };
  const STATUS_TEXT = { arbeitet: 'arbeitet', wartet: 'wartet', fertig: 'fertig', fehler: 'Fehler', bereit: 'bereit' };
  const LAUFEND = ['geplant', 'laeuft', 'prueft'];
  // Maße je Gerät (px): sichtbarer Haufen-Kern, Tippfläche (quadratisch, unsichtbar größer als der Kern), Schrift und
  // Zeilenhöhe der Namen. Namen wie in der früheren Wolke: Großbuchstaben, leicht gesperrt (SPERRUNG · Schriftgröße).
  const MASSE = {
    handy: { d: 14, tap: 44, schrift: 12, zeile: 14 },
    tablet: { d: 18, tap: 44, schrift: 12, zeile: 14 },
    laptop: { d: 16, tap: 44, schrift: 12, zeile: 14 }
  };
  const SPERRUNG = 0.06;

  // ---------- Form des Gehirns ----------
  // Eine Hälfte in Koordinaten u (0 = Mittelspalt … 1 = äußerster Rand) und v (0 = Stirn … 1 = Hinterkopf).
  // Vorne schmaler (Stirnlappen), hinten breiter (Scheitel-/Hinterhauptlappen), an Stirn und Hinterkopf je eine
  // Kerbe am Mittelspalt. Die rechte Hälfte ist gespiegelt, aber leicht anders (echte Gehirne sind nicht symmetrisch).
  const SPALT = 9;             // halbe Breite des Mittelspalts (viewBox-Einheiten)
  const RAND_B = 479;          // Breite einer Hälfte bei u = 1 (das Gehirn füllt die Breite fast ganz)
  const OBEN = 16, LAENGE = 1198;
  const UMRISS = [
    [0.00, 0.060], [0.05, 0.024], [0.14, 0.006], [0.27, 0.000], [0.41, 0.012], [0.54, 0.045], [0.645, 0.096], [0.735, 0.160],
    [0.81, 0.238], [0.87, 0.325], [0.92, 0.420], [0.958, 0.515], [0.985, 0.610], [1.000, 0.700], [0.992, 0.785], [0.955, 0.858],
    [0.885, 0.918], [0.780, 0.962], [0.640, 0.990], [0.480, 1.000], [0.320, 0.995], [0.180, 0.980], [0.075, 0.960], [0.00, 0.935]
  ];
  // Kleine Einkerbungen am Außenrand, wo Furchen auf den Rand treffen (v-Lage, Tiefe in u)
  const KERBEN = [[0.105, 0.016], [0.205, 0.014], [0.335, 0.022], [0.44, 0.012], [0.545, 0.02], [0.66, 0.012], [0.80, 0.016], [0.90, 0.014]];
  // Furchen (Sulci) der linken Hälfte, je als Linienzug in (u, v)
  const FURCHEN = [
    [[0.03, 0.505], [0.13, 0.478], [0.24, 0.485], [0.36, 0.452], [0.47, 0.440], [0.58, 0.405], [0.69, 0.395], [0.78, 0.366], [0.84, 0.348]],  // Zentralfurche
    [[0.08, 0.410], [0.19, 0.392], [0.30, 0.372], [0.36, 0.350]],                                     // Präzentralfurche oben
    [[0.45, 0.352], [0.56, 0.318], [0.67, 0.305], [0.75, 0.278], [0.79, 0.262]],                      // Präzentralfurche unten
    [[0.07, 0.588], [0.18, 0.565], [0.30, 0.560], [0.42, 0.535]],                                     // Postzentralfurche oben
    [[0.53, 0.520], [0.65, 0.492], [0.77, 0.480], [0.88, 0.455]],                      // Postzentralfurche unten
    [[0.31, 0.060], [0.27, 0.115], [0.32, 0.175], [0.27, 0.235], [0.31, 0.300]],                      // obere Stirnfurche
    [[0.58, 0.090], [0.63, 0.145], [0.58, 0.200], [0.64, 0.255], [0.62, 0.285]],                      // untere Stirnfurche
    [[0.10, 0.110], [0.18, 0.150], [0.13, 0.205], [0.20, 0.250]],                                     // Stirn, innen
    [[0.42, 0.075], [0.46, 0.130], [0.42, 0.195], [0.47, 0.255]],                                     // Stirn, Mitte
    [[0.66, 0.200], [0.73, 0.225], [0.70, 0.250]],                                                    // Stirn, außen
    [[0.56, 0.585], [0.51, 0.645], [0.57, 0.705], [0.50, 0.770], [0.46, 0.840]],                      // Scheitelfurche (intraparietal)
    [[0.13, 0.665], [0.25, 0.640], [0.33, 0.695], [0.25, 0.730]],                                     // Scheitel, innen
    [[0.10, 0.760], [0.22, 0.790], [0.31, 0.770]],                                                    // Scheitel, innen hinten
    [[0.69, 0.575], [0.80, 0.615], [0.75, 0.680], [0.87, 0.725], [0.92, 0.705]],                      // Scheitel, außen
    [[0.03, 0.830], [0.10, 0.848], [0.20, 0.828], [0.27, 0.852]],                                     // Scheitel-Hinterhaupt-Furche
    [[0.30, 0.915], [0.42, 0.892], [0.55, 0.918], [0.67, 0.893], [0.76, 0.910]],                      // Hinterhaupt quer
    [[0.12, 0.930], [0.20, 0.958], [0.30, 0.962]],                                                    // Hinterhaupt innen
    [[0.66, 0.790], [0.60, 0.835], [0.68, 0.860]],                                                    // Hinterhaupt außen
    // kleinere Windungen dazwischen
    [[0.68, 0.150], [0.62, 0.125], [0.64, 0.165]],
    [[0.05, 0.300], [0.13, 0.318], [0.10, 0.360], [0.18, 0.352]],
    [[0.50, 0.035], [0.55, 0.065], [0.52, 0.090]],
    [[0.37, 0.600], [0.44, 0.628], [0.39, 0.675], [0.43, 0.705]],
    [[0.95, 0.575], [0.88, 0.615], [0.94, 0.655]],
    [[0.96, 0.775], [0.87, 0.795], [0.89, 0.845], [0.82, 0.870]],
    [[0.35, 0.795], [0.41, 0.760], [0.38, 0.725]],
    [[0.44, 0.955], [0.52, 0.980], [0.58, 0.965]],
    [[0.06, 0.655], [0.04, 0.700], [0.09, 0.725]],
    [[0.70, 0.445], [0.76, 0.430], [0.74, 0.470], [0.66, 0.465]],
    [[0.20, 0.880], [0.12, 0.885], [0.08, 0.910]],
    [[0.52, 0.230], [0.55, 0.275], [0.50, 0.300]]
  ];
  const HAUPTFURCHEN = 5;      // die ersten fünf (Zentral-, Prä- und Postzentralfurche) etwas kräftiger

  /** Catmull-Rom-Kurve durch die Punkte, je Abschnitt n Zwischenpunkte (offen oder geschlossen) */
  function glatt(p, n, zu) {
    const r = [];
    const at = (i) => zu ? p[(i + p.length) % p.length] : p[Math.max(0, Math.min(p.length - 1, i))];
    const ende = zu ? p.length : p.length - 1;
    for (let i = 0; i < ende; i++) {
      const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
      for (let k = 0; k < n; k++) {
        const t = k / n, t2 = t * t, t3 = t2 * t;
        r.push([0, 1].map((j) => 0.5 * (2 * b[j] + (-a[j] + c[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t2 + (-a[j] + 3 * b[j] - 3 * c[j] + d[j]) * t3)));
      }
    }
    if (!zu) r.push(p[p.length - 1]);
    return r;
  }

  /** (u, v) → viewBox; die rechte Hälfte leicht verändert (vorn rechts etwas breiter, hinten links – wie echte Gehirne) */
  function punkt(sd, u, v) {
    if (sd === 'rechts') { u = u * (1 + 0.025 * Math.cos(v * Math.PI)) + 0.012 * Math.sin(v * 9 + u * 4); v = v + 0.006 * Math.sin(u * 7 + 1); }
    const x = SPALT + Math.max(0, u) * RAND_B;
    return [Math.round((sd === 'links' ? VB.mx - x : VB.mx + x) * 10) / 10, Math.round((OBEN + v * LAENGE) * 10) / 10];
  }

  function umrissUV() {
    // Außenrand mit Kerben, dann der Mittelspalt (leicht gewellt) zurück zur Stirn
    const aussen = glatt(UMRISS, 10, false).map(([u, v]) => {
      let du = 0;
      for (const [kv, t] of KERBEN) du += t * Math.exp(-Math.pow((v - kv) / 0.012, 2));
      return [u > 0.3 ? u - du * Math.min(1, (u - 0.3) * 3) : u, v];
    });
    const spalt = [];
    for (let i = 1; i < 30; i++) { const v = 0.935 - (0.935 - 0.06) * i / 30; spalt.push([0.004 + 0.004 * Math.sin(v * 31), v]); }
    return aussen.concat(spalt);
  }

  const FORM = (() => {
    const f = {};
    for (const sd of ['links', 'rechts']) {
      f[sd] = {
        umriss: umrissUV().map(([u, v]) => punkt(sd, u, v)),
        furchen: FURCHEN.map((l) => glatt(l, 8, false).map(([u, v]) => punkt(sd, u, v)))
      };
    }
    return f;
  })();

  const pfad = (p, zu) => 'M' + p.map(([x, y]) => `${x} ${y}`).join(' L') + (zu ? ' Z' : '');
  /** SVG-Pfade (viewBox-Einheiten) für gehirn.js */
  function svgPfade() {
    return {
      links: pfad(FORM.links.umriss, true), rechts: pfad(FORM.rechts.umriss, true),
      furchen: { links: FORM.links.furchen.map((l) => pfad(l)), rechts: FORM.rechts.furchen.map((l) => pfad(l)) }, haupt: HAUPTFURCHEN,
      spalt: `M${VB.mx} ${OBEN + 0.045 * LAENGE} L${VB.mx} ${OBEN + 0.955 * LAENGE}`
    };
  }

  /** Abstand eines Punkts (viewBox) zum Rand der Hälfte; negativ = außerhalb */
  function randAbstand(sd, x, y) {
    const p = FORM[sd].umriss;
    let innen = false, min = Infinity;
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
      const [xi, yi] = p[i], [xj, yj] = p[j];
      if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) innen = !innen;
      const dx = xj - xi, dy = yj - yi, l = dx * dx + dy * dy;
      const t = l ? Math.max(0, Math.min(1, ((x - xi) * dx + (y - yi) * dy) / l)) : 0;
      min = Math.min(min, Math.hypot(x - xi - t * dx, y - yi - t * dy));
    }
    return innen ? min : -min;
  }
  // Raster der Randabstände (alle 5 Einheiten) – einmal berechnet, danach schnelle Abfrage
  const RASTER = 4;
  const abstandsKarte = {};
  function abstand(sd, x, y) {
    if (!abstandsKarte[sd]) {
      // Innen/außen je Zeile (Schnittpunkte mit dem Umriss), dann Abstand zum Rand per Zwei-Durchlauf-Verfahren
      const nx = Math.round(VB.b / RASTER) + 1, ny = Math.round(VB.h / RASTER) + 1, p = FORM[sd].umriss;
      const innen = new Uint8Array(nx * ny), d = new Float32Array(nx * ny).fill(1e9);
      for (let j = 0; j < ny; j++) {
        const y = j * RASTER + 1e-3, xs = [];
        for (let i = 0, k = p.length - 1; i < p.length; k = i++) { const [xi, yi] = p[i], [xk, yk] = p[k]; if ((yi > y) !== (yk > y)) xs.push(xi + (y - yi) * (xk - xi) / (yk - yi)); }
        xs.sort((u, v) => u - v);
        for (let q = 0; q + 1 < xs.length; q += 2) for (let i = Math.ceil(xs[q] / RASTER); i <= Math.floor(xs[q + 1] / RASTER); i++) if (i >= 0 && i < nx) innen[j * nx + i] = 1;
      }
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const o = innen[j * nx + i];
        if ((i > 0 && innen[j * nx + i - 1] !== o) || (i < nx - 1 && innen[j * nx + i + 1] !== o) || (j > 0 && innen[(j - 1) * nx + i] !== o) || (j < ny - 1 && innen[(j + 1) * nx + i] !== o)) d[j * nx + i] = RASTER / 2;
      }
      const R = RASTER, D = RASTER * Math.SQRT2;
      const nimm = (k, i, j, w) => { if (i >= 0 && j >= 0 && i < nx && j < ny) { const v = d[j * nx + i] + w; if (v < d[k]) d[k] = v; } };
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = j * nx + i; nimm(k, i - 1, j, R); nimm(k, i, j - 1, R); nimm(k, i - 1, j - 1, D); nimm(k, i + 1, j - 1, D); }
      for (let j = ny - 1; j >= 0; j--) for (let i = nx - 1; i >= 0; i--) { const k = j * nx + i; nimm(k, i + 1, j, R); nimm(k, i, j + 1, R); nimm(k, i + 1, j + 1, D); nimm(k, i - 1, j + 1, D); }
      const a = new Float32Array(nx * ny);
      for (let k = 0; k < a.length; k++) a[k] = innen[k] ? d[k] : -d[k];
      abstandsKarte[sd] = { a, nx, ny };
    }
    const k = abstandsKarte[sd];
    const i = Math.round(x / RASTER), j = Math.round(y / RASTER);
    if (i < 0 || j < 0 || i >= k.nx || j >= k.ny) return -100;
    return k.a[j * k.nx + i];
  }

  function agentStatus(st) {
    if (!st) return 'bereit';
    if (ARBEITET.includes(st)) return 'arbeitet';
    return STATUS[st] || 'wartet';
  }

  /** Hälfte eines Bereichs: { seite: 'links'|'rechts'|'mitte', misch } */
  function seite(id, K) {
    K = K || {};
    if ((K.mischLinks || []).includes(id)) return { seite: 'links', misch: true };
    if ((K.mischRechts || []).includes(id)) return { seite: 'rechts', misch: true };
    if ((K.links || []).includes(id)) return { seite: 'links', misch: false };
    if ((K.rechts || []).includes(id)) return { seite: 'rechts', misch: false };
    return { seite: 'mitte', misch: false };
  }

  /** Bereich eines Agenten: Präfix der ID („finanzen.liquiditaet.plan“ → „finanzen“), sonst Suche im Katalog. */
  function bereichVon(agentId, katalog) {
    const id = String(agentId || '');
    const bereiche = (katalog && katalog.bereiche) || [];
    const p = id.split('.')[0];
    if (bereiche.some((b) => b.id === p)) return p;
    for (const b of bereiche) if ((b.agenten || []).some((a) => a.id === id || (a.unter || []).some((u) => u.id === id))) return b.id;
    return '';
  }

  /** Status aller Agenten: Live-Liste der Zentrale + Schritte laufender Aufträge („arbeitet“ hat Vorrang). */
  function statusKarte(z) {
    const m = new Map();
    const setze = (id, st) => { if (!id) return; const s = agentStatus(st); if (m.get(id) !== 'arbeitet') m.set(id, s); };
    for (const [id, st] of Object.entries((z && z.aktiveAgenten) || {})) setze(id, st);
    for (const a of ((z && z.auftraege) || []).filter((x) => LAUFEND.includes(x.status))) {
      for (const s of a.schritte || []) { setze(s.agentId, s.status); for (const u of s.unter || []) setze(u.agentId, u.status); }
    }
    return m;
  }

  function kurzName(b, K) {
    const k = K && K.kurz && K.kurz[b.id];
    if (k) return k;
    const n = String(b.name || b.id).split(/[\s(&/]/)[0];
    return n.length > 12 ? n.slice(0, 11) + '…' : n;
  }
  /** ganz kurzer Name für die Blasen am Handy (höchstens etwa 7 Zeichen) */
  function handyName(b, K) {
    const k = K && K.handy && K.handy[b.id];
    if (k) return k;
    const n = kurzName(b, K).replace(/\u00ad/g, '');
    return n.length > 7 ? n.slice(0, 6) + '.' : n;
  }

  /**
   * Bereiche ohne Eintrag in gehirnkonfig.js (z. B. von MO neu angelegt) bekommen trotzdem einen sauberen Platz: grau
   * wie Mischbereiche (offen = true, „noch nicht zugeordnet“), nah an MO, in der Hälfte, in der die meisten Bereiche
   * ihrer Katalog-Gruppe stehen – sonst in der Hälfte mit weniger Bereichen. So verteilt sie die Anordnung wie alle
   * anderen Punkte (Abstand ≥ 44 px, Namen ohne Überschneidung), egal wie viele neu hinzukommen.
   */
  function offeneZuordnen(bereiche) {
    const zahl = { links: 0, rechts: 0 };
    for (const b of bereiche) if (b.seite !== 'mitte') zahl[b.seite]++;
    for (const b of bereiche) {
      if (b.seite !== 'mitte') continue;
      const gruppe = { links: 0, rechts: 0 };
      if (b.gruppe) for (const x of bereiche) if (x !== b && x.gruppe === b.gruppe && x.seite !== 'mitte' && !x.offen) gruppe[x.seite]++;
      const sd = gruppe.links !== gruppe.rechts ? (gruppe.links > gruppe.rechts ? 'links' : 'rechts') : zahl.links <= zahl.rechts ? 'links' : 'rechts';
      b.seite = sd; b.misch = true; b.offen = true;
      zahl[sd]++;
    }
  }

  /**
   * Bereiche fürs Gehirn: [{ id, name, kurz, handy, gruppe, seite, misch, agenten: [{ id, name, aufgabe, liefert, leitung, status, unter }],
   *   aktiv: Zahl arbeitender Agenten (auch Unteragenten) }] und Teams laufender Aufträge:
   * [{ id, titel, bereiche: [ids], ueberBeide }] – ueberBeide, sobald links UND rechts beteiligt sind.
   */
  function aufbereiten(katalog, z, K) {
    const st = statusKarte(z);
    const bereiche = ((katalog && katalog.bereiche) || []).map((b) => {
      const s = seite(b.id, K);
      const agenten = (b.agenten || []).map((a) => ({ id: a.id, name: a.name, aufgabe: a.aufgabe || '', liefert: a.liefert || '', leitung: !!a.leitung,
        status: st.get(a.id) || 'bereit', unter: (a.unter || []).length, unterAktiv: (a.unter || []).filter((u) => st.get(u.id) === 'arbeitet').length,
        unterListe: (a.unter || []).map((u) => ({ id: u.id, name: u.name || u.id, status: st.get(u.id) || 'bereit' })) }));
      return { id: b.id, name: b.name || b.id, kurz: kurzName(b, K), handy: handyName(b, K), gruppe: b.gruppe || '', seite: s.seite, misch: s.misch, agenten, aktiv: 0 };
    });
    offeneZuordnen(bereiche);
    const nachId = new Map(bereiche.map((b) => [b.id, b]));
    for (const [id, s] of st) { if (s !== 'arbeitet') continue; const b = nachId.get(bereichVon(id, katalog)); if (b) b.aktiv++; }
    const teams = [];
    for (const a of ((z && z.auftraege) || []).filter((x) => LAUFEND.includes(x.status))) {
      const ids = [];
      for (const s of a.schritte || []) { const b = bereichVon(s.agentId, katalog); if (b && nachId.has(b) && !ids.includes(b)) ids.push(b); }
      const seiten = new Set(ids.map((i) => nachId.get(i).seite));
      teams.push({ id: a.id, titel: a.titel || '', bereiche: ids, ueberBeide: seiten.has('links') && seiten.has('rechts') });
    }
    // Laufende Bau- und Claude-Sitzungen: Strom von MO in den Bereich aus gehirnkonfig.js (sitzungBereich)
    const sb = [(K && K.sitzungBereich) || 'software', 'entwicklung'].find((id) => nachId.has(id)) || '';
    const sitzungen = ((z && z.sitzungen) || []).filter((s) => s && s.status === 'laeuft').map((s) => ({ id: s.id, titel: s.titel || '', bereich: sb }));
    return { bereiche, teams, sitzungen };
  }

  // ---------- Anordnung ----------
  /** geschätzte Textbreite in px (Systemschrift, eher großzügig) */
  function textBreite(t, px) {
    let w = 0;
    for (const c of String(t).replace(/\u00ad/g, '')) w += /[iljtf.,:;'|!I ]/.test(c) ? 0.33 : /[mwMW@]/.test(c) ? 0.9 : /[A-ZÄÖÜ&]/.test(c) ? 0.7 : 0.58;
    return Math.ceil(w * px + 4);
  }
  const ueberschneidet = (a, b, luft) => a.l < b.r + luft && b.l < a.r + luft && a.t < b.b + luft && b.t < a.b + luft;

  /** Lloyd-Verfahren: n gleichmäßig verteilte Punkte in einer Hälfte (viewBox), reproduzierbar.
      rand: Mindestabstand zum Umriss · moFrei: freier Radius um MO · spaltFrei: Mindestabstand zur Mittellinie */
  const zielGemerkt = new Map();
  function zielpunkte(sd, n, rand, moFrei, spaltFrei, minD = 0) {
    if (!n) return [];
    const schluessel = [sd, n, rand, moFrei, spaltFrei, minD].map((v) => typeof v === 'number' ? v.toFixed(3) : v).join('|');
    if (!zielGemerkt.has(schluessel)) {
      if (zielGemerkt.size > 40) zielGemerkt.delete(zielGemerkt.keys().next().value);
      // Reicht der Abstand nicht, mit versetzten Startpunkten erneut – das beste Ergebnis gilt
      let best = null, bestMin = -1;
      for (const start of [0.5, 0.2, 0.8, 0.35]) {
        const z = zielpunkteRechnen(sd, n, rand, moFrei, spaltFrei, minD, start);
        let m = Infinity;
        for (let i = 0; i < z.length; i++) for (let j = i + 1; j < z.length; j++) m = Math.min(m, Math.hypot(z[i][0] - z[j][0], z[i][1] - z[j][1]));
        if (m > bestMin) { best = z; bestMin = m; }
        if (!minD || m >= minD - 0.01) break;
      }
      zielGemerkt.set(schluessel, best);
    }
    return zielGemerkt.get(schluessel).map((p) => p.slice());
  }
  function zielpunkteRechnen(sd, n, rand, moFrei, spaltFrei, minD, start) {
    const proben = [];
    for (let y = 0; y <= VB.h; y += 8) for (let x = sd === 'links' ? 0 : VB.mx; x <= (sd === 'links' ? VB.mx : VB.b); x += 8)
      if (abstand(sd, x, y) >= rand && Math.hypot(x - VB.mx, y - VB.my) >= moFrei && Math.abs(x - VB.mx) >= spaltFrei) proben.push([x, y]);
    if (!proben.length) return Array.from({ length: n }, () => [sd === 'links' ? 250 : 750, VB.my]);
    // Start: Proben der Reihe nach (von der Stirn zum Hinterkopf) gleichmäßig ausgewählt
    let z = [];
    for (let i = 0; i < n; i++) z.push(proben[Math.min(proben.length - 1, Math.floor((i + start) / n * proben.length))]);
    for (let it = 0; it < 40; it++) {
      const sx = new Float64Array(n), sy = new Float64Array(n), c = new Float64Array(n);
      for (const [x, y] of proben) {
        let best = 0, bd = Infinity;
        for (let i = 0; i < n; i++) { const d = (x - z[i][0]) ** 2 + (y - z[i][1]) ** 2; if (d < bd) { bd = d; best = i; } }
        sx[best] += x; sy[best] += y; c[best]++;
      }
      z = z.map((p, i) => c[i] ? [sx[i] / c[i], sy[i] / c[i]] : p);
    }
    // Danach auseinanderschieben, bis alle Punkte mindestens minD auseinanderliegen (bzw. so weit es geht);
    // wer dabei die erlaubte Fläche verlässt, springt auf die nächste erlaubte Probe
    const erlaubt = (x, y) => abstand(sd, x, y) >= rand && Math.hypot(x - VB.mx, y - VB.my) >= moFrei && Math.abs(x - VB.mx) >= spaltFrei;
    const naechsteProbe = (x, y) => { let b = proben[0], bd = Infinity; for (const p of proben) { const d = (p[0] - x) ** 2 + (p[1] - y) ** 2; if (d < bd) { bd = d; b = p; } } return b.slice(); };
    for (let it = 0; minD && it < 150; it++) {
      let bewegt = false;
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
        const dx = z[j][0] - z[i][0], dy = z[j][1] - z[i][1], d = Math.hypot(dx, dy) || 0.01;
        if (d >= minD) continue;
        const f = (minD - d) / d * 0.3;
        z[i] = [z[i][0] - dx * f, z[i][1] - dy * f]; z[j] = [z[j][0] + dx * f, z[j][1] + dy * f]; bewegt = true;
      }
      z = z.map((p) => erlaubt(p[0], p[1]) ? p : naechsteProbe(p[0], p[1]));
      if (!bewegt) break;
    }
    return z;
  }

  /**
   * Plätze für ein Gehirn der Breite Wb px (Höhe Wb · 1,23, unverzerrt). Jeder Bereich ist ein Sternhaufen,
   * gleichmäßig über seine Hälfte verteilt (Lloyd). Trefferfläche eines Haufens ist seine Zelle – alles, was näher an
   * ihm liegt als an einem anderen (gehirn.js wählt beim Antippen den nächsten Haufen bzw. den getroffenen Namen).
   * Liegen alle Haufen ≥ 44 px auseinander, enthält jede Trefferfläche einen Kreis von 44 px.
   * Namen stehen wie in der früheren Wolke IN der Wolke: unter, über oder neben ihrem Haufen, innerhalb des Umrisses.
   * namen: Stufe der Beschriftung (NAMEN_STUFEN: 'kurz-gross', 'kurz', 'handy').
   */
  function anordnenZellen(bereiche, Wb, modus, mass, namen) {
    const m = MASSE[modus];
    const halb = m.tap / 2;
    const ox = 0;
    const s = Wb / VB.b, H = Math.round(VB.h * s), W = Wb;
    const C = { x: ox + VB.mx * s, y: VB.my * s };
    const mo = { x: C.x, y: C.y, d: Math.round(Math.max(44, Math.min(64, Wb * 0.1))) };
    const rand = (sd, x, y) => abstand(sd, (x - ox) / s, y / s) * s;     // px innerhalb des Umrisses
    const punkte = [];
    for (const sd of ['links', 'rechts']) {
      const misch = bereiche.filter((b) => b.seite === sd && b.misch), rein = bereiche.filter((b) => b.seite === sd && !b.misch);
      const n = misch.length + rein.length;
      if (!n) continue;
      const z = zielpunkte(sd, n, (m.d / 2 + 3) / s, (mo.d / 2 + halb + 2) / s, (halb + 1) / s, (m.tap + 4) / s).map(([x, y]) => [ox + x * s, y * s]);
      // Die MO nächsten Punkte bekommen die Mischbereiche; die übrigen Bereiche in Listen-Reihenfolge von der Mitte
      // der Hälfte nach außen
      const mitte = z.reduce((a, p) => [a[0] + p[0] / n, a[1] + p[1] / n], [0, 0]);
      const nahMo = z.slice().sort((p, q) => Math.hypot(p[0] - C.x, p[1] - C.y) - Math.hypot(q[0] - C.x, q[1] - C.y));
      const fuerMisch = nahMo.slice(0, misch.length);
      const rest = z.filter((p) => !fuerMisch.includes(p)).sort((p, q) => Math.hypot(p[0] - mitte[0], p[1] - mitte[1]) - Math.hypot(q[0] - mitte[0], q[1] - mitte[1]));
      misch.forEach((b, i) => punkte.push({ b, x: fuerMisch[i][0], y: fuerMisch[i][1] }));
      rein.forEach((b, i) => punkte.push({ b, x: rest[i][0], y: rest[i][1] }));
    }
    // Nicht zugeordnete Bereiche: im Mittelspalt über und unter MO
    bereiche.filter((b) => b.seite === 'mitte').forEach((b, i) => {
      punkte.push({ b, x: C.x, y: C.y + (i % 2 ? 1 : -1) * (mo.d / 2 + halb + 4 + Math.floor(i / 2) * (m.tap + 4)) });
    });
    const knoten = [];
    let namenKonflikte = 0, mehrdeutig = 0;
    const neuerKnoten = (p, art, r, linie) => knoten.push({ id: p.b.id, x: p.x, y: p.y, px: p.x, py: p.y, d: m.d, tap: m.tap, art, lw: r.r - r.l, name: r, linie, text: namensText(p.b, namen),
      kasten: { l: p.x - halb, t: p.y - halb, r: p.x + halb, b: p.y + halb }, radius: Math.round(Math.hypot(p.x - C.x, p.y - C.y) / s) });
    {
      // Mehrere Durchgänge: Wer im vorigen Durchgang keinen freien Platz fand, wählt im nächsten zuerst
      // Lagen eines Namens: darunter, darüber, daneben, dann seitlich versetzt; je Lage die Grundfehler
      // (außerhalb des Umrisses/der Fläche: 10, näher an einem fremden Haufen als am eigenen: 3)
      const LAGEN = [['unten', 0], ['oben', 0], ['rechts', 0], ['links', 0], ['unten', 1], ['unten', -1], ['oben', 1], ['oben', -1], ['rechts', -1], ['rechts', 1], ['links', -1], ['links', 1],
        ['unten', 1.8], ['unten', -1.8], ['oben', 1.8], ['oben', -1.8], ['rechts', -2], ['rechts', 2], ['links', -2], ['links', 2],
        ['unten', 0, 7], ['oben', 0, 7], ['unten', 1, 7], ['unten', -1, 7], ['oben', 1, 7], ['oben', -1, 7]];
      const kandidaten = new Map(punkte.map((p) => {
        const lw = textBreiteVon(p.b, modus, mass, namen);
        return [p, LAGEN.map(([art, v, weiter = 0]) => {
          // weiter: etwas mehr Abstand vom Haufen (nur wenn es eng wird)
          const t = art === 'unten' ? p.y + m.d / 2 + 1 + weiter : art === 'oben' ? p.y - m.d / 2 - 1 - m.zeile - weiter : p.y - m.zeile / 2 + (art === 'rechts' || art === 'links' ? v * (m.zeile / 2 + 2) : 0);
          const l = art === 'rechts' ? p.x + m.d / 2 + 3 : art === 'links' ? p.x - m.d / 2 - 3 - lw : p.x - lw / 2 + v * (lw / 2 - 4);
          const r = { l, t, r: l + lw, b: t + m.zeile };
          const ecken = [[r.l, r.t], [r.r, r.t], [r.l, r.b], [r.r, r.b], [(r.l + r.r) / 2, r.t], [(r.l + r.r) / 2, r.b]];
          let grund = 0;
          if (p.b.seite !== 'mitte' && !ecken.every(([x, y]) => rand(p.b.seite, x, y) >= -8)) grund += 10;
          if (r.l < 0 || r.r > W || r.t < 0 || r.b > H) grund += 10;
          const nx = Math.max(r.l, Math.min(p.x, r.r)), ny = Math.max(r.t, Math.min(p.y, r.b)), eigen = Math.hypot(nx - p.x, ny - p.y);
          const mx = (r.l + r.r) / 2, my = (r.t + r.b) / 2, mitteEigen = Math.hypot(mx - p.x, my - p.y);
          const mehr = punkte.some((q) => q !== p && (Math.hypot(Math.max(r.l, Math.min(q.x, r.r)) - q.x, Math.max(r.t, Math.min(q.y, r.b)) - q.y) < eigen + 4 || Math.hypot(mx - q.x, my - q.y) < mitteEigen + 4));
          return { art, r, grund: grund + (mehr ? 3 : 0), mehr };
        })];
      }));
      const feste = punkte.map((p) => ({ l: p.x - m.d / 2, t: p.y - m.d / 2, r: p.x + m.d / 2, b: p.y + m.d / 2 }));
      feste.push({ l: C.x - mo.d / 2, t: C.y - mo.d / 2, r: C.x + mo.d / 2, b: C.y + mo.d / 2 });
      const stoesse = (r, wahlen, ohne) => {
        let n = 0;
        for (const o of feste) if (ueberschneidet(r, o, 1)) n++;
        for (const [q, w] of wahlen) if (q !== ohne && ueberschneidet(r, w.r, 1)) n++;
        return n;
      };
      // 1) der Reihe nach die erste Lage ohne Fehler (sonst die beste) …
      const setzeNamen = (reihe) => {
        const wahlen = new Map();
        for (const p of reihe) {
          let wahl = null, bestFehler = Infinity;
          for (const k of kandidaten.get(p)) {
            const f = k.grund + (stoesse(k.r, wahlen, p) ? 5 : 0);
            if (f < bestFehler) { bestFehler = f; wahl = k; }
            if (!f) break;
          }
          wahlen.set(p, wahl);
        }
        return wahlen;
      };
      // 2) … dann verbessern: Wer noch anstößt, sucht sich – bei festen Nachbarn – die Lage mit den wenigsten Stößen
      const verbessern = (wahlen) => {
        for (let runde = 0; runde < 8; runde++) {
          let geaendert = false;
          for (const p of punkte) {
            const jetzt = wahlen.get(p), fJetzt = jetzt.grund + 5 * stoesse(jetzt.r, wahlen, p);
            if (!fJetzt) continue;
            let best = jetzt, bf = fJetzt;
            for (const k of kandidaten.get(p)) { const f = k.grund + 5 * stoesse(k.r, wahlen, p); if (f < bf) { bf = f; best = k; } }
            if (best !== jetzt) { wahlen.set(p, best); geaendert = true; }
          }
          if (!geaendert) break;
        }
        const hart = [], schwer = [];
        for (const p of punkte) { const w = wahlen.get(p); const f = w.grund + (stoesse(w.r, wahlen, p) ? 5 : 0); if (f) schwer.push(p); if (f >= 5) hart.push(p); }
        return { wahlen, hart, schwer };
      };
      let reihe = punkte.slice(), best = verbessern(setzeNamen(reihe));
      for (let versuch = 0; versuch < 4 && best.schwer.length; versuch++) {
        reihe = best.schwer.concat(reihe.filter((p) => !best.schwer.includes(p)));
        const neu = verbessern(setzeNamen(reihe));
        if (neu.hart.length < best.hart.length || (neu.hart.length === best.hart.length && neu.schwer.length < best.schwer.length)) best = neu;
      }
      namenKonflikte = best.hart.length;          // Überschneidung oder außerhalb des Umrisses
      mehrdeutig = best.schwer.length - best.hart.length;   // Name näher an einem fremden Haufen
      for (const p of punkte) { const w = best.wahlen.get(p); neuerKnoten(p, w.art, w.r, null); }
    }
    let minAbstand = Infinity;
    for (let i = 0; i < punkte.length; i++) for (let j = i + 1; j < punkte.length; j++) minAbstand = Math.min(minAbstand, Math.hypot(punkte[i].x - punkte[j].x, punkte[i].y - punkte[j].y));
    // auch MO: Rand von MO mindestens 22 px vom Punkt (der 44-px-Kreis ragt nicht in MO)
    for (const p of punkte) minAbstand = Math.min(minAbstand, 2 * (Math.hypot(p.x - C.x, p.y - C.y) - mo.d / 2));
    return { modus, namen, breite: W, hoehe: H, gehirn: { x: ox, b: Wb, h: H }, ox, s, mo, knoten, fehlt: [], masse: m,
      minAbstand: Math.floor(minAbstand), namenKonflikte, mehrdeutig };
  }

  /** angezeigter Name je Stufe: 'kurz-gross' = Kurzname in Großbuchstaben wie die Haufen-Namen der früheren Wolke,
      'kurz' = Kurzname normal geschrieben (rund ein Viertel schmaler), 'handy' = ganz kurzer Name */
  const NAMEN_STUFEN = ['kurz-gross', 'kurz', 'handy'];
  const namensText = (b, namen) => { const t = String(namen === 'handy' ? b.handy : b.kurz).replace(/\u00ad/g, ''); return namen === 'kurz-gross' ? t.toLocaleUpperCase('de-DE') : t; };
  function textBreiteVon(b, modus, mass, namen) {
    const px = MASSE[modus].schrift, t = namensText(b, namen), sperr = t.length * px * SPERRUNG;
    return Math.ceil((mass ? mass(t, px) + 4 : textBreite(t, px)) + sperr);
  }

  /** Bereich zu einem Tipp/Klick (px in der Gehirnfläche): im 44-px-Kreis um einen Punkt dieser Punkt, sonst ein
      getroffener Name, sonst der nächste Punkt (seine Zelle). Außerhalb des Gehirns nur nah an einem Punkt. */
  function treffer(a, x, y) {
    let best = null, bd = Infinity;
    for (const k of a.knoten) { const d = Math.hypot(x - k.px, y - k.py); if (d < bd) { bd = d; best = k; } }
    if (!best) return null;
    if (bd <= a.masse.tap / 2) return best.id;       // der 44-px-Kreis um jeden Punkt gehört immer ihm
    for (const k of a.knoten) if (x >= k.name.l - 3 && x <= k.name.r + 3 && y >= k.name.t - 3 && y <= k.name.b + 3) return k.id;
    const imGehirn = ['links', 'rechts'].some((sd) => abstand(sd, (x - a.ox) / a.s, y / a.s) > -10 / a.s);
    return imGehirn || bd <= a.masse.tap / 2 + 8 ? best.id : null;
  }

  /**
   * Plätze in px. Handy: Wolke in voller Breite, ganz kurze Namen. Tablet/Laptop: so groß, dass die ganze Wolke in
   * `hoehe` passt (nie verzerrt) – erst mit Kurznamen in Großbuchstaben, bei Platzmangel normal geschrieben, zuletzt
   * mit den ganz kurzen. Liegen die Haufen dann
   * enger als 44 px oder überschneiden sich Namen, wird sie schrittweise größer (bis maxBreite) – dann scrollt die
   * Spalte senkrecht statt etwas wegzulassen.
   * mass(text, px): echte Textbreite (im Browser per Canvas), sonst Schätzung.
   */
  function anordnen(bereiche, { modus = 'laptop', breite = 1000, hoehe, maxBreite, mass } = {}) {
    // gut: Haufen ≥ 44 px auseinander, kein Name stößt an, höchstens wenige Namen stehen näher an einem fremden Haufen
    const gut = (x) => x.minAbstand >= x.masse.tap && !x.namenKonflikte && x.mehrdeutig <= Math.max(2, Math.round(bereiche.length * 0.06));
    const wert = (x) => (x.minAbstand >= x.masse.tap ? 0 : 1000) + x.namenKonflikte * 10 + x.mehrdeutig;
    const versuche = (w) => {
      let best = null;
      for (const namen of modus === 'handy' ? ['handy'] : NAMEN_STUFEN) {
        const a = anordnenZellen(bereiche, w, modus, mass, namen);
        if (gut(a)) return a;
        if (!best || wert(a) < wert(best)) best = a;
      }
      return best;
    };
    if (modus === 'handy') return versuche(Math.floor(breite));
    const grenze = Math.floor(Math.max(breite, maxBreite || breite));
    let w = Math.floor(Math.min(breite, hoehe ? hoehe / VERH : Infinity));
    let a = versuche(w);
    while (!gut(a) && w < grenze) { w = Math.min(grenze, Math.floor(w * 1.06)); a = versuche(w); }
    return a;
  }

  /** px der Fläche → viewBox-Einheiten des Gehirns */
  function inEinheiten(a, x, y) { return [Math.round((x - (a.ox || 0)) / a.s * 10) / 10, Math.round(y / a.s * 10) / 10]; }

  function modusFuer(breite) { return breite < 600 ? 'handy' : breite < 1024 ? 'tablet' : 'laptop'; }

  const GehirnLogik = { VB, VERH, MASSE, SPERRUNG, NAMEN_STUFEN, STATUS_TEXT, FORM, svgPfade, randAbstand, abstandRaster: abstand, treffer, agentStatus, seite, bereichVon, statusKarte, aufbereiten, anordnen, inEinheiten, textBreite, modusFuer };
  if (typeof module !== 'undefined' && module.exports) module.exports = GehirnLogik;
  if (typeof window !== 'undefined') window.GehirnLogik = GehirnLogik;
})();
