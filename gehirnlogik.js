/* Todo Studio – Agenten-Gehirn auf der Team-Seite: reine Logik ohne DOM (im Browser window.GehirnLogik, in Node per
   require – tests/gehirn.test.mjs).
   - seite():       Hälfte eines Bereichs laut Konfiguration (web/gehirnkonfig.js); Unbekanntes → Mitte
   - aufbereiten(): Bereiche mit Agenten und Status, aktive Bereiche (Zähler), Teams laufender Aufträge über beide Hälften
   - anordnen():    Plätze im Gehirn (viewBox 0 0 1000 720) für Handy (Blasen in zwei Hälften), Tablet (Blasen) und
                    Laptop (Knoten mit Beschriftung daneben) – ohne Überschneidung, Tippflächen ≥ 44 px, Abstand ≥ 8 px. */
'use strict';
(function () {
  const VB = { b: 1000, h: 720, mx: 500, my: 360, mo: 72 };      // viewBox und MO in der Mitte (Durchmesser 72)
  const MISCH_RADIUS = [120, 160];                                 // Mischbereiche im Radius 120–160 um MO
  const ARBEITET = ['arbeitet', 'laeuft', 'prueft', 'ueberarbeitet'];
  const STATUS = { geplant: 'wartet', wartet: 'wartet', fertig: 'fertig', bestanden: 'fertig', fehler: 'fehler', abgebrochen: 'fehler', gestoppt: 'fehler' };
  const STATUS_TEXT = { arbeitet: 'arbeitet', wartet: 'wartet', fertig: 'fertig', fehler: 'Fehler', bereit: 'bereit' };
  const LAUFEND = ['geplant', 'laeuft', 'prueft'];
  // Maße je Gerät (px): sichtbarer Kreis, Tippfläche, Schrift der Beschriftung
  const MASSE = {
    handy: { d: 56, tap: 56, schrift: 12, zeile: 16, abstand: 8 },
    tablet: { d: 48, tap: 48, schrift: 12, zeile: 16, abstand: 8 },
    laptop: { d: 28, tap: 44, schrift: 12, zeile: 16, abstand: 8 }
  };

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

  /**
   * Bereiche fürs Gehirn: [{ id, name, kurz, gruppe, seite, misch, agenten: [{ id, name, aufgabe, liefert, leitung, status, unter }],
   *   aktiv: Zahl arbeitender Agenten (auch Unteragenten) }] und Teams laufender Aufträge:
   * [{ id, titel, bereiche: [ids], ueberBeide }] – ueberBeide, sobald links UND rechts beteiligt sind.
   */
  function aufbereiten(katalog, z, K) {
    const st = statusKarte(z);
    const bereiche = ((katalog && katalog.bereiche) || []).map((b) => {
      const s = seite(b.id, K);
      const agenten = (b.agenten || []).map((a) => ({ id: a.id, name: a.name, aufgabe: a.aufgabe || '', liefert: a.liefert || '', leitung: !!a.leitung,
        status: st.get(a.id) || 'bereit', unter: (a.unter || []).length, unterAktiv: (a.unter || []).filter((u) => st.get(u.id) === 'arbeitet').length }));
      return { id: b.id, name: b.name || b.id, kurz: kurzName(b, K), gruppe: b.gruppe || '', seite: s.seite, misch: s.misch, agenten, aktiv: 0 };
    });
    const nachId = new Map(bereiche.map((b) => [b.id, b]));
    for (const [id, s] of st) { if (s !== 'arbeitet') continue; const b = nachId.get(bereichVon(id, katalog)); if (b) b.aktiv++; }
    const teams = [];
    for (const a of ((z && z.auftraege) || []).filter((x) => LAUFEND.includes(x.status))) {
      const ids = [];
      for (const s of a.schritte || []) { const b = bereichVon(s.agentId, katalog); if (b && nachId.has(b) && !ids.includes(b)) ids.push(b); }
      const seiten = new Set(ids.map((i) => nachId.get(i).seite));
      teams.push({ id: a.id, titel: a.titel || '', bereiche: ids, ueberBeide: seiten.has('links') && seiten.has('rechts') });
    }
    return { bereiche, teams };
  }

  // ---------- Anordnung ----------
  /** geschätzte Textbreite in px (Systemschrift, eher großzügig) */
  function textBreite(t, px) {
    let w = 0;
    for (const c of String(t)) w += /[iljtf.,:;'|!I ]/.test(c) ? 0.33 : /[mwMW@]/.test(c) ? 0.9 : /[A-ZÄÖÜ&]/.test(c) ? 0.7 : 0.58;
    return Math.ceil(w * px + 4);
  }
  const ueberschneidet = (a, b, luft) => a.l < b.r + luft && b.l < a.r + luft && a.t < b.b + luft && b.t < a.b + luft;

  /** Kasten eines Knotens (Tippfläche + Beschriftung) bei Mittelpunkt x,y */
  function kasten(x, y, m, lw, art) {
    const h = m.tap / 2;
    if (art === 'rechts') return { l: x - h, t: y - h, r: x + h + 4 + lw, b: y + h };
    if (art === 'links') return { l: x - h - 4 - lw, t: y - h, r: x + h, b: y + h };
    const w = Math.max(m.tap, lw) / 2;
    if (art === 'oben') return { l: x - w, t: y - h - 2 - m.zeile, r: x + w, b: y + h };
    return { l: x - w, t: y - h, r: x + w, b: y + h + 2 + m.zeile };
  }

  /** Handy: zwei Hälften nebeneinander (je zwei Spalten Blasen), MO oben in der Mitte, Mischbereiche zuerst (innen). */
  function anordnenHandy(bereiche, breite) {
    const m = MASSE.handy;
    const W = Math.max(280, Math.floor(breite));
    const mitteSpalt = 12;
    const halb = (W - mitteSpalt) / 2;
    const zelle = halb / 2;
    const lw = Math.floor(zelle - 8);
    const zeilen = (b) => (textBreite(b.kurz, m.schrift) > lw ? 2 : 1);   // lange Namen umbrechen (weiches Trennzeichen)
    const zeileH = (n) => m.tap + 2 + n * m.zeile + 12;
    const mo = { x: W / 2, y: 8 + m.d / 2, d: m.d };
    let y = mo.y + mo.d / 2 + 16;
    const knoten = [];
    const setzen = (b, x, yy) => {
      const n = zeilen(b);
      const k = { l: x - lw / 2, t: yy - m.tap / 2, r: x + lw / 2, b: yy + m.tap / 2 + 2 + n * m.zeile };
      knoten.push({ id: b.id, x, y: yy, d: m.d, tap: m.tap, art: 'unten', kasten: k, lw, zeilen: n });
    };
    const mitte = bereiche.filter((b) => b.seite === 'mitte');
    const proZeile = Math.max(1, Math.floor(W / zelle));
    for (let r = 0; r * proZeile < mitte.length; r++) {
      const reihe = mitte.slice(r * proZeile, (r + 1) * proZeile);
      reihe.forEach((b, pos) => setzen(b, W / 2 + (pos - (reihe.length - 1) / 2) * zelle, y + m.tap / 2));
      y += zeileH(Math.max(...reihe.map(zeilen)));
    }
    const listen = ['links', 'rechts'].map((s) => bereiche.filter((b) => b.seite === s && b.misch).concat(bereiche.filter((b) => b.seite === s && !b.misch)));
    const reihen = Math.max(...listen.map((l) => Math.ceil(l.length / 2)));
    for (let r = 0; r < reihen; r++) {
      let n = 1;
      listen.forEach((liste, si) => liste.slice(r * 2, r * 2 + 2).forEach((b, i) => {
        const innen = i === 0;
        const x = si === 0 ? (innen ? halb - zelle / 2 : zelle / 2) : (innen ? W - halb + zelle / 2 : W - zelle / 2);
        setzen(b, x, y + m.tap / 2);
        n = Math.max(n, zeilen(b));
      }));
      y += zeileH(n);
    }
    return { modus: 'handy', breite: W, hoehe: Math.ceil(y + 4), mo, knoten, fehlt: [], masse: m };
  }

  /** Tablet/Laptop: freie Plätze in der jeweiligen Hälfte (gierig, ohne Überschneidung), Mischbereiche auf dem Ring um MO. */
  function anordnenGehirn(bereiche, breite, modus, hoehe) {
    const m = MASSE[modus];
    const W = Math.floor(breite);
    const H = Math.round(hoehe || VB.h * W / VB.b);
    // Maßstab je Achse (px je viewBox-Einheit): gleich, außer das Gehirn wird flacher, damit es ganz ins Bild passt
    const s = W / VB.b, sy = H / VB.h;
    const C = { x: VB.mx * s, y: VB.my * sy };
    const mo = { x: C.x, y: C.y, d: VB.mo * Math.min(s, sy) };
    const luft = m.abstand;
    const belegt = [{ l: C.x - mo.d / 2, t: C.y - mo.d / 2, r: C.x + mo.d / 2, b: C.y + mo.d / 2 }];
    const knoten = [];
    const fehlt = [];
    const innen = (x, y, sd) => {
      const cx = (sd === 'links' ? 262 : 738) * s, rx = 236 * s, ry = 336 * sy;
      return Math.pow(Math.abs(x - cx) / rx, 3) + Math.pow(Math.abs(y - C.y) / ry, 3) <= 1 && (sd === 'links' ? x <= C.x - 8 : x >= C.x + 8);
    };
    const frei = (k) => k.l >= 0 && k.t >= 0 && k.r <= W && k.b <= H && !belegt.some((o) => ueberschneidet(k, o, luft));
    // Beschriftung neben dem Knoten, bevorzugt nach außen; nur wenn dort kein Platz ist, darunter
    const seitenArt = (sd, misch) => misch ? (sd === 'links' ? ['links', 'unten', 'oben'] : ['rechts', 'unten', 'oben'])
      : sd === 'links' ? ['links', 'unten', 'rechts'] : ['rechts', 'unten', 'links'];
    function setzen(b, kandidaten, pruefe, nurVersuch) {
      const lw = textBreite(b.kurz, m.schrift);
      for (const [x, y] of kandidaten) {
        if (pruefe && !pruefe(x, y)) continue;
        for (const art of seitenArt(b.seite, b.misch)) {
          const k = kasten(x, y, m, lw, art);
          if (frei(k)) { belegt.push(k); knoten.push({ id: b.id, x, y, d: m.d, tap: m.tap, art, kasten: k, lw, radius: Math.round(Math.hypot((x - C.x) / s, (y - C.y) / sy)) }); return true; }
        }
      }
      if (!nurVersuch) fehlt.push(b.id);
      return false;
    }
    // Suche ab einem Zielpunkt spiralförmig nach außen – der erste freie Platz gewinnt
    const spirale = function* (zx, zy) {
      yield [zx, zy];
      for (let r = 4; r < W + H; r += 4) { const n = Math.max(8, Math.round(2 * Math.PI * r / 5)); for (let i = 0; i < n; i++) yield [zx + r * Math.cos(2 * Math.PI * i / n), zy + r * Math.sin(2 * Math.PI * i / n)]; }
    };
    // 1) Mischbereiche auf dem Ring (Radius 120–160 Einheiten), gleichmäßig über die Seite verteilt
    for (const sd of ['links', 'rechts']) {
      const liste = bereiche.filter((b) => b.seite === sd && b.misch);
      const [von, bis] = sd === 'links' ? [118, 242] : [-62, 62];
      const ring = (ziel, rMax) => {
        const kand = [];
        for (let r = MISCH_RADIUS[0]; r <= rMax; r += 5) for (let w = (sd === 'links' ? 92 : -88); w <= (sd === 'links' ? 268 : 88); w += 2) kand.push([r, w]);
        kand.sort((p, q) => (Math.abs(p[1] - ziel) + Math.abs(p[0] - 140) * 0.4) - (Math.abs(q[1] - ziel) + Math.abs(q[0] - 140) * 0.4));
        return kand.map(([r, w]) => [C.x + r * s * Math.cos(w * Math.PI / 180), C.y + r * sy * Math.sin(w * Math.PI / 180)]);
      };
      liste.forEach((b, i) => {
        const ziel = liste.length === 1 ? (von + bis) / 2 : von + (bis - von) * i / (liste.length - 1);
        // Erst streng im Radius 120–160; reicht der Platz dort nicht (schmale Geräte), so nah wie möglich daneben
        if (!setzen(b, ring(ziel, MISCH_RADIUS[1]), null, true)) setzen(b, ring(ziel, 240));
      });
    }
    // 2) Reine Bereiche je Hälfte: Zielpunkte gleichmäßig über die Hälfte verteilt, dann der nächste freie Platz
    for (const sd of ['links', 'rechts']) {
      const liste = bereiche.filter((b) => b.seite === sd && !b.misch);
      const n = liste.length;
      if (!n) continue;
      const x0 = (sd === 'links' ? 40 : 540) * s, x1 = (sd === 'links' ? 460 : 960) * s, y0 = 50 * sy, y1 = 670 * sy;
      const spalten = Math.max(1, Math.round(Math.sqrt(n * (x1 - x0) / (y1 - y0))));
      const zeilen = Math.ceil(n / spalten);
      liste.forEach((b, i) => {
        const zr = Math.floor(i / spalten), zs = i % spalten;
        const inZeile = Math.min(spalten, n - zr * spalten);
        const zx = x0 + (x1 - x0) * (zs + 0.5 + (spalten - inZeile) / 2) / spalten;
        const zy = y0 + (y1 - y0) * (zr + 0.5) / zeilen;
        setzen(b, spirale(zx, zy), (x, y) => innen(x, y, sd));
      });
    }
    // 3) Mitte (nicht zugeordnet): über und unter MO
    bereiche.filter((b) => b.seite === 'mitte').forEach((b, i) => {
      const zy = C.y + (i % 2 ? 1 : -1) * (230 + Math.floor(i / 2) * 60) * sy;
      setzen(b, spirale(C.x, zy), (x) => Math.abs(x - C.x) < 90 * s);
    });
    return { modus, breite: W, hoehe: H, mo, knoten, fehlt, masse: m };
  }

  /**
   * Plätze in px für eine verfügbare Breite. Tablet/Laptop: findet nicht jeder Bereich Platz, wird das Gehirn
   * schrittweise breiter (bis maxBreite) – dann scrollt die Spalte senkrecht statt etwas wegzulassen.
   */
  function anordnen(bereiche, { modus = 'laptop', breite = 1000, hoehe, maxBreite } = {}) {
    if (modus === 'handy') return anordnenHandy(bereiche, breite);
    const voll = (w) => Math.round(VB.h * w / VB.b);
    let w = breite, h = Math.min(voll(w), hoehe || voll(w));
    // gut = alle Bereiche haben Platz und alle Mischbereiche liegen im Radius 120–160
    const misch = new Set(bereiche.filter((b) => b.misch).map((b) => b.id));
    const gut = (x) => !x.fehlt.length && x.knoten.every((k) => !misch.has(k.id) || k.radius <= MISCH_RADIUS[1]);
    let a = anordnenGehirn(bereiche, w, modus, h);
    // Nicht gut? Erst höher (bis zum vollen Seitenverhältnis 1000:720), dann breiter (bis maxBreite) – nie etwas weglassen
    while (!gut(a) && h < voll(w)) { h = Math.min(voll(w), Math.round(h * 1.08)); a = anordnenGehirn(bereiche, w, modus, h); }
    const grenze = Math.max(breite, maxBreite || breite * 1.6);
    while (a.fehlt.length && w < grenze) { w = Math.min(grenze, w * 1.08); a = anordnenGehirn(bereiche, w, modus, voll(w)); }
    a.imRing = gut(a);
    return a;
  }

  /** px → viewBox-Einheiten (für Linien im SVG) */
  function inEinheiten(a, x, y) { return [Math.round(x / a.breite * VB.b * 10) / 10, Math.round(y / a.hoehe * VB.h * 10) / 10]; }

  function modusFuer(breite) { return breite < 600 ? 'handy' : breite < 1024 ? 'tablet' : 'laptop'; }

  const GehirnLogik = { VB, MISCH_RADIUS, MASSE, STATUS_TEXT, agentStatus, seite, bereichVon, statusKarte, aufbereiten, anordnen, inEinheiten, textBreite, modusFuer };
  if (typeof module !== 'undefined' && module.exports) module.exports = GehirnLogik;
  if (typeof window !== 'undefined') window.GehirnLogik = GehirnLogik;
})();
