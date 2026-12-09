/* Todo Studio – die 3D-Agenten-Wolke in Gehirnform: reine Logik ohne DOM und ohne Three.js (im Browser
   window.GehirnForm3D, in Node per require – tests/wolke3d.test.mjs). Gezeichnet wird mit web/wolke3d.js.
   - Körper:    Abstandsfunktion eines Gehirns (Einheiten: halbe Länge ≈ 1). x = links (−) / rechts (+), y = oben,
                z = Stirn (−) … Hinterhaupt (+). Zwei Großhirnhälften (vorn schmaler, hinten breiter, flache Innenseite),
                seitlich herabhängende Schläfenlappen, Kleinhirn hinten unten, Hirnstamm. Die Oberfläche ist gewellt
                (Windungen = Höhenlinien eines weichen Rauschens).
   - Dichte:    Gas und Sternenstaub entstehen nur im Körper: dicht unter der Oberfläche, innen schwächer, außen ein
                weicher Saum. Zur Mittelebene hin fällt die Dichte stark ab (Nebel-Tal) – aus jedem Blickwinkel ein Spalt.
                In den Furchen ist das Gas dünner, dort liegen die dunklen Staubbahnen.
   - lappen():  Stirn / Scheitel / Schläfe / Hinterhaupt / Kleinhirn / Stamm an einem Punkt.
   - haufen():  Plätze der Bereiche (Sternhaufen) im passenden Lappen ihrer Hälfte (web/gehirnkonfig.js, lappen),
                Mischbereiche und Neues nahe MO; Agenten (Spezialisten und Unteragenten) als Lichtpunkte im Haufen.
   - strom():   welche Synapsen gerade Strom führen (arbeitende Agenten, ihr Weg von MO, Brücke, Sitzungen); puls() = Takt
   - netz():    Synapsen zwischen ALLEN Agenten: jeder mit 3–5 nächsten Nachbarn (in seiner Hälfte), dazu Verbindungen
                zu benachbarten Haufen, alles zusammenhängend; über das Tal nur die Brücke (wie der Balken); feine
                Fasern von MO zu jedem Haufen. Stufen: 0 kräftig (MO, Brücke) · 1 mittel (zwischen Haufen) · 2 fein.
   - namenSetzen(): Namen ohne Überlappung (Kollisionsprüfung, Ausweichlagen, sonst ausblenden). */
'use strict';
(function () {
  // ---------- Zufall und Rauschen (reproduzierbar) ----------
  function zufall(saat) {
    let t = saat >>> 0;
    return () => { t += 0x6D2B79F5; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; };
  }
  function streuwert(text) { let h = 2166136261; for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; }
  function hash3(x, y, z) {
    let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  }
  function rauschen(x, y, z) {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    const xf = x - xi, yf = y - yi, zf = z - zi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), w = zf * zf * (3 - 2 * zf);
    const a = hash3(xi, yi, zi), b = hash3(xi + 1, yi, zi), c = hash3(xi, yi + 1, zi), d = hash3(xi + 1, yi + 1, zi);
    const e = hash3(xi, yi, zi + 1), f = hash3(xi + 1, yi, zi + 1), g = hash3(xi, yi + 1, zi + 1), h = hash3(xi + 1, yi + 1, zi + 1);
    const l1 = a + (b - a) * u, l2 = c + (d - c) * u, l3 = e + (f - e) * u, l4 = g + (h - g) * u;
    const m1 = l1 + (l2 - l1) * v, m2 = l3 + (l4 - l3) * v;
    return m1 + (m2 - m1) * w;
  }
  const glatt = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
  const smax = (a, b, k) => -smin(-a, -b, k);
  /** Näherung der Abstandsfunktion eines Ellipsoids (genau genug für Form und Saum) */
  function ellipsoid(px, py, pz, rx, ry, rz) {
    const k0 = Math.sqrt((px / rx) ** 2 + (py / ry) ** 2 + (pz / rz) ** 2);
    const k1 = Math.sqrt((px / (rx * rx)) ** 2 + (py / (ry * ry)) ** 2 + (pz / (rz * rz)) ** 2);
    return k1 > 1e-9 ? k0 * (k0 - 1) / k1 : -Math.min(rx, ry, rz);
  }
  function kapsel(px, py, pz, ax, ay, az, bx, by, bz, ra, rb) {
    const bax = bx - ax, bay = by - ay, baz = bz - az, pax = px - ax, pay = py - ay, paz = pz - az;
    const h = Math.max(0, Math.min(1, (pax * bax + pay * bay + paz * baz) / (bax * bax + bay * bay + baz * baz)));
    return Math.hypot(pax - bax * h, pay - bay * h, paz - baz * h) - (ra + (rb - ra) * h);
  }

  // ---------- Der Körper ----------
  const MO = [0, 0.1, 0.02];               // MO: violetter Kern im Tal, auf Höhe des Balkens
  const BRUECKE = { y: 0.0, z0: -0.34, z1: 0.42 };   // Balken (Corpus callosum): hier kreuzen die Fasern das Tal
  const ZIEL = [0, -0.1, 0.02];            // Drehpunkt der Kamera (Mitte des ganzen Körpers)
  const GRENZEN = { x: [-0.82, 0.82], y: [-1.0, 0.66], z: [-1.06, 1.02] };

  /** Großhirnhälfte (sx = −1 links, +1 rechts) – Abstand (negativ = innen) */
  function haelfte(sx, x, y, z) {
    const ax = x * sx;                                   // > 0 = zur Außenseite der eigenen Hälfte
    const breit = 0.74 + 0.3 * glatt(-0.95, 0.35, z);    // Stirn schmaler, Hinterhaupt breiter
    const cx = 0.355 * breit, rx = 0.375 * breit;
    const ry = y > 0.08 ? 0.5 + 0.1 * glatt(-0.85, 0.05, z) - 0.07 * glatt(0.45, 1.0, z) : 0.33;   // hoch gewölbt, unten flacher
    let d = ellipsoid(ax - cx, y - 0.08, z - 0.0, rx, ry, 0.95);
    d = smax(d, 0.032 - ax, 0.05);                       // flache Innenseite – die Hälften berühren sich nicht
    // Schläfenlappen: hängt seitlich herab, Pol vorn unten
    const breitS = 0.82 + 0.2 * glatt(-0.8, 0.5, z);
    const s = ellipsoid(ax - 0.47 * breitS, y + 0.2, z + 0.1, 0.22, 0.19, 0.5);
    d = smin(d, s, 0.12);
    return d;
  }
  function kleinhirn(x, y, z) {
    const l = ellipsoid(x + 0.19, y + 0.41, z - 0.64, 0.26, 0.17, 0.25);
    const r = ellipsoid(x - 0.19, y + 0.41, z - 0.64, 0.26, 0.17, 0.25);
    return smin(l, r, 0.1);
  }
  function stamm(x, y, z) {
    const k = kapsel(x, y, z, 0, -0.16, 0.26, 0, -0.98, 0.42, 0.115, 0.085);
    const bruecke = ellipsoid(x, y + 0.46, z - 0.24, 0.135, 0.12, 0.12);   // Pons
    return smin(k, bruecke, 0.06);
  }
  /** Abstand zum Gehirn und welcher Teil am nächsten liegt */
  function koerper(x, y, z) {
    const l = haelfte(-1, x, y, z), r = haelfte(1, x, y, z), k = kleinhirn(x, y, z), s = stamm(x, y, z);
    const gross = Math.min(l, r);
    let d = gross, teil = 'gross';
    if (k < d) { d = k; teil = 'klein'; }
    if (s < d) { d = s; teil = 'stamm'; }
    return { d, teil, gross, klein: k, stamm: s };
  }
  const abstand = (x, y, z) => koerper(x, y, z).d;
  /** Oberflächen-Normale (Gradient der Abstandsfunktion, normiert) */
  function normale(x, y, z) {
    const e = 0.01;
    const n = [abstand(x + e, y, z) - abstand(x - e, y, z), abstand(x, y + e, z) - abstand(x, y - e, z), abstand(x, y, z + e) - abstand(x, y, z - e)];
    const l = Math.hypot(n[0], n[1], n[2]) || 1;
    return [n[0] / l, n[1] / l, n[2] / l];
  }

  /** Windungen: Höhenlinien eines weichen Rauschens → mäandernde Bänder. 1 = mitten in einer Furche, 0 = auf der Windung.
      Dazu die großen Furchen: die seitliche (Sylvische) Furche über dem Schläfenlappen. */
  function furche(x, y, z) {
    const n = rauschen(x * 2.3 + 11.3, y * 2.3 + 4.1, z * 2.3 + 7.7) + 0.5 * rauschen(x * 4.6 + 2.2, y * 4.6 + 9.4, z * 4.6 + 1.6);
    const band = Math.abs(Math.sin(n * 15.5));
    return Math.max(1 - glatt(0, 0.28, band), sylvisch(x, y, z));
  }
  /** Seitliche Furche: trennt den Schläfenlappen von Stirn- und Scheitellappen (von vorn unten schräg nach hinten oben) */
  function sylvisch(x, y, z) {
    if (z < -0.62 || z > 0.42) return 0;
    const yf = 0.0 + (z + 0.62) * 0.16;                       // steigt nach hinten an
    return Math.exp(-(((y - yf) / 0.035) ** 2)) * glatt(0.3, 0.45, Math.abs(x));
  }
  /** Kleinhirn: feine waagerechte Rillen (Folia) */
  function folia(x, y, z) { return 1 - glatt(0, 0.45, Math.abs(Math.sin((y * 0.9 + (z - 0.67) * 0.45) * 70 + rauschen(x * 6, y * 6, z * 6) * 3))); }
  /** Nebel-Tal: Dichte-Faktor zur Mittelebene hin (Großhirn und Kleinhirn; der Stamm liegt in der Mitte) */
  const tal = (x) => glatt(0.035, 0.125, Math.abs(x));

  /** Dichte des Gases an einem Punkt (0 … 1) */
  function dichte(x, y, z, k) {
    k = k || koerper(x, y, z);
    const d = k.d;
    if (d > 0.07) return 0;
    // dicht unter der Oberfläche (Randaufhellung: die Form bleibt aus jedem Blickwinkel klar), innen dünn
    let saum = d < 0 ? 0.16 + 0.84 * Math.exp(-(((d + 0.045) / 0.055) ** 2)) : Math.exp(-((d / 0.022) ** 2)) * 0.85;
    if (k.teil === 'stamm') saum = Math.min(1, saum * 2.2);     // dünn – sonst im Profil kaum zu sehen
    else saum *= tal(x);
    if (d > -0.14 && k.teil === 'gross') saum *= 1 - 0.7 * furche(x, y, z);
    if (k.teil === 'klein' && d > -0.1) saum *= 1 - 0.55 * folia(x, y, z);
    // Spalt zwischen Hinterhaupt und Kleinhirn (Zelt) bleibt dunkel
    if (k.teil === 'gross' && k.klein < 0.05 && y < -0.1) saum *= 0.35;
    return saum;
  }

  /** Hirnlappen an einem Punkt */
  function lappen(x, y, z) {
    const k = koerper(x, y, z);
    if (k.teil === 'klein' || (k.klein < 0.04 && y < -0.2 && z > 0.42)) return 'kleinhirn';
    if (k.teil === 'stamm') return 'stamm';
    const ax = Math.abs(x);
    if (y < -0.04 && ax > 0.28 && z < 0.55) return 'schlaefe';
    if (z < -0.3 + 0.12 * y) return 'stirn';
    if (z > 0.5 - 0.1 * y) return 'hinterhaupt';
    return 'scheitel';
  }
  const LAPPEN = ['stirn', 'scheitel', 'schlaefe', 'hinterhaupt', 'kleinhirn'];
  const LAPPEN_TEXT = { stirn: 'Stirnlappen', scheitel: 'Scheitellappen', schlaefe: 'Schläfenlappen', hinterhaupt: 'Hinterhauptlappen', kleinhirn: 'Kleinhirn', mitte: 'nahe MO' };

  // ---------- Teilchen der Wolke ----------
  /** Punkte mit Dichte verteilen (Verwerfungsverfahren). art: gas | korn | staub (dunkle Bahnen in den Furchen) | sterne */
  function teilchen({ gas = 1600, korn = 7000, staub = 1400, saat = 7 } = {}) {
    const rnd = zufall(saat);
    const [x0, x1] = GRENZEN.x, [y0, y1] = GRENZEN.y, [z0, z1] = GRENZEN.z;
    const ziehen = (n, annehmen, max = n * 90) => {
      const p = new Float32Array(n * 4);
      let i = 0;
      for (let v = 0; i < n && v < max; v++) {
        const x = x0 + rnd() * (x1 - x0), y = y0 + rnd() * (y1 - y0), z = z0 + rnd() * (z1 - z0);
        const w = annehmen(x, y, z);
        if (w <= 0 || rnd() > w) continue;
        p[i * 4] = x; p[i * 4 + 1] = y; p[i * 4 + 2] = z; p[i * 4 + 3] = w; i++;
      }
      return p.subarray(0, i * 4);
    };
    const t0 = Date.now();
    const g = ziehen(gas, (x, y, z) => dichte(x, y, z));
    const k = ziehen(korn, (x, y, z) => { const kk = koerper(x, y, z); return kk.d > 0.05 ? 0 : Math.min(1, dichte(x, y, z, kk) * 1.15 + 0.04 * (kk.d < 0 ? tal(x) : 0)); });
    const s = ziehen(staub, (x, y, z) => {
      const kk = koerper(x, y, z);
      if (kk.d < -0.07 || kk.d > 0.01) return 0;
      if (kk.teil === 'klein') return folia(x, y, z) > 0.7 ? tal(x) * 0.8 : 0;
      if (kk.teil !== 'gross') return 0;
      return furche(x, y, z) > 0.62 ? tal(x) : 0;
    }, staub * 400);
    return { gas: g, korn: k, staub: s, ms: Date.now() - t0 };
  }

  // ---------- Sternhaufen der Bereiche ----------
  // Kandidaten: knapp unter der Oberfläche, nicht im Tal; je Hälfte und Lappen
  let kandidatenGemerkt = null;
  function kandidaten() {
    if (kandidatenGemerkt) return kandidatenGemerkt;
    const rnd = zufall(4242);
    const k = { links: {}, rechts: {} };
    for (const sd of ['links', 'rechts']) for (const l of LAPPEN.concat('mitte')) k[sd][l] = [];
    for (let v = 0; v < 26000; v++) {
      const x = GRENZEN.x[0] + rnd() * (GRENZEN.x[1] - GRENZEN.x[0]), y = GRENZEN.y[0] + rnd() * (GRENZEN.y[1] - GRENZEN.y[0]), z = GRENZEN.z[0] + rnd() * (GRENZEN.z[1] - GRENZEN.z[0]);
      const kk = koerper(x, y, z);
      if (kk.teil === 'stamm' || kk.d > -0.05 || kk.d < -0.13 || Math.abs(x) < 0.16) continue;
      const sd = x < 0 ? 'links' : 'rechts';
      const l = lappen(x, y, z);
      if (l === 'stamm') continue;
      // nur unter einer Oberfläche, die nach außen oder oben zeigt (nicht an der Innenwand am Tal, nicht unten am
      // Großhirn) – so liegen die Haufen dort, wo man sie von oben und von der Seite sieht
      const n = normale(x, y, z), aussen = n[0] * (x < 0 ? -1 : 1);
      if (aussen < -0.25) continue;
      if (l !== 'schlaefe' && l !== 'kleinhirn' && n[1] < -0.35) continue;
      k[sd][l].push([x, y, z]);
      if (Math.hypot(x - MO[0], y - MO[1], z - MO[2]) < 0.56 && y > -0.05) k[sd].mitte.push([x, y, z]);
    }
    kandidatenGemerkt = k;
    return k;
  }
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const schwerpunkt = (l) => { const s = [0, 0, 0]; for (const p of l) { s[0] += p[0] / l.length; s[1] += p[1] / l.length; s[2] += p[2] / l.length; } return s; };

  /** Nähe zu MO, wie man sie von oben sieht: MO liegt im Tal, die Mischbereiche rings um ihn oben auf der Wölbung */
  const moNaehe = (p) => Math.hypot((Math.abs(p[0]) - 0.16) * 1.25, p[2] - MO[2], Math.max(0, 0.45 - p[1]) * 0.8);
  /** n gut verteilte Punkte aus einer Menge (k-Mittel mit Start aus Fernpunkten), reproduzierbar; meiden: feste Punkte */
  function verteilen(menge, n, meiden = []) {
    if (!n || !menge.length) return [];
    const z = [];
    const mitte = schwerpunkt(menge);
    // Start: Fernpunkte (der erste nahe der Mitte des Lappens)
    let best = menge[0], bd = Infinity;
    for (const p of menge) { const d = dist(p, mitte); if (d < bd) { bd = d; best = p; } }
    if (!meiden.length) z.push(best);
    while (z.length < n) {
      let wahl = null, wd = -1;
      for (let i = 0; i < menge.length; i += 2) {
        const p = menge[i];
        let m = Infinity;
        for (const q of z) m = Math.min(m, dist(p, q));
        for (const q of meiden) m = Math.min(m, dist(p, q));
        if (m > wd) { wd = m; wahl = p; }
      }
      z.push(wahl);
    }
    // Lloyd-Schritte: jeder Punkt in die Mitte seiner Zelle (Punkte bleiben in der Menge, weil Mittel von Mengenpunkten
    // nahe der Oberfläche liegen – danach auf den nächsten Mengenpunkt gezogen)
    let c = z.map((p) => p.slice());
    for (let it = 0; it < 12; it++) {
      const s = c.map(() => [0, 0, 0, 0]);
      for (const p of menge) {
        let bi = 0, b = Infinity;
        for (let i = 0; i < c.length; i++) { const d = dist(p, c[i]); if (d < b) { b = d; bi = i; } }
        let fremd = Infinity; for (const q of meiden) fremd = Math.min(fremd, dist(p, q));
        if (fremd < b) continue;    // gehört eher zu einem festen Nachbarn
        s[bi][0] += p[0]; s[bi][1] += p[1]; s[bi][2] += p[2]; s[bi][3]++;
      }
      c = c.map((p, i) => s[i][3] ? [s[i][0] / s[i][3], s[i][1] / s[i][3], s[i][2] / s[i][3]] : p);
    }
    return c.map((p) => { let b = menge[0], bd2 = Infinity; for (const q of menge) { const d = dist(p, q); if (d < bd2) { bd2 = d; b = q; } } return b.slice(); });
  }

  /**
   * Plätze der Sternhaufen. bereiche: [{ id, seite: links|rechts, misch, offen }] (nach GehirnLogik.aufbereiten),
   * K: gehirnkonfig (lappen). Ergebnis: Map id → { p: [x,y,z], lappen, zone: lappen|'mitte' }.
   */
  function haufenPlaetze(bereiche, K) {
    const kand = kandidaten();
    const lp = (K && K.lappen) || {};
    const plaetze = new Map();
    for (const sd of ['links', 'rechts']) {
      const eigene = bereiche.filter((b) => b.seite === sd);
      const nachZone = {};
      for (const b of eigene) {
        const l = lp[b.id];
        const zone = b.misch || b.offen || !l || !LAPPEN.includes(l) ? 'mitte' : l;
        (nachZone[zone] = nachZone[zone] || []).push(b);
      }
      const fest = [];
      // Erst die Lappen (Reihenfolge der Liste in gehirnkonfig.js bleibt erhalten), dann die Mitte um die Lappen herum
      for (const zone of LAPPEN.concat('mitte')) {
        const liste = nachZone[zone];
        if (!liste || !liste.length) continue;
        let menge = kand[sd][zone];
        // Mitte: die MO nächsten Stellen der Hälfte (so viele, wie die Bereiche brauchen)
        if (zone === 'mitte') {
          menge = LAPPEN.flatMap((l) => kand[sd][l]).filter((p) => p[1] > 0.12).sort((a, b) => moNaehe(a) - moNaehe(b)).slice(0, Math.max(40, liste.length * 12));
        } else if (nachZone.mitte && nachZone.mitte.length) {
          // Der Ring um MO bleibt den Mischbereichen vorbehalten
          const frei = menge.filter((p) => moNaehe(p) >= 0.36);
          if (frei.length >= liste.length * 12) menge = frei;
        }
        if (zone !== 'mitte' && menge.length < liste.length * 12) {
          // Viele Bereiche in einem kleinen Lappen: Nachbarschaft dazunehmen (gleiche Hälfte, nahe am Lappen)
          const m = schwerpunkt(menge.length ? menge : kand[sd].scheitel);
          menge = menge.concat(LAPPEN.filter((l) => l !== zone).flatMap((l) => kand[sd][l]).filter((p) => dist(p, m) < 0.45));
        }
        // Mitte: nicht dort, wo schon Lappen-Haufen stehen
        const pl = verteilen(menge, liste.length, fest);
        if (zone === 'mitte') {
          // Mischbereiche mit Lappen-Richtung bekommen den Platz, der ihrem Lappen am nächsten liegt
          const frei = pl.slice();
          const ordnung = liste.slice().sort((a, b) => (lp[a.id] ? 0 : 1) - (lp[b.id] ? 0 : 1));
          for (const b of ordnung) {
            const l = lp[b.id];
            const ziel = l && kand[sd][l] && kand[sd][l].length ? schwerpunkt(kand[sd][l]) : MO;
            let bi = 0, bd = Infinity;
            frei.forEach((p, i) => { const d = dist(p, ziel); if (d < bd) { bd = d; bi = i; } });
            const p = frei.splice(bi, 1)[0];
            plaetze.set(b.id, { p, lappen: lappen(p[0], p[1], p[2]), zone, richtung: l || '' });
            fest.push(p);
          }
        } else {
          liste.forEach((b, i) => { plaetze.set(b.id, { p: pl[i], lappen: lappen(pl[i][0], pl[i][1], pl[i][2]), zone, richtung: zone }); fest.push(pl[i]); });
        }
      }
    }
    return plaetze;
  }

  /** Punkte gleichmäßig auf einer Kugel (Fibonacci) */
  function fibonacci(i, n) {
    const y = 1 - (i + 0.5) / n * 2, r = Math.sqrt(Math.max(0, 1 - y * y)), t = i * Math.PI * (3 - Math.sqrt(5));
    return [Math.cos(t) * r, y, Math.sin(t) * r];
  }

  /**
   * Sternhaufen mit Agenten: je Bereich ein Haufen, jeder Agent (Spezialist und Unteragent) ein eigener Lichtpunkt.
   * bereiche: [{ id, seite, misch, offen, agenten: [{ id, leitung, status, unterListe: [{ id, status }] }] }]
   * Ergebnis: { haufen: [{ id, seite, p, r, lappen, zone }], punkte: [{ id, bereich, seite, art, p, status, eltern }] }
   */
  function haufen(bereiche, K) {
    const plaetze = haufenPlaetze(bereiche, K);
    const liste = [], punkte = [];
    for (const b of bereiche) {
      const pl = plaetze.get(b.id);
      if (!pl) continue;
      const nSpez = b.agenten.length, nUnter = b.agenten.reduce((n, a) => n + (a.unterListe || []).length, 0);
      const r = 0.03 + 0.0045 * Math.sqrt(nSpez + nUnter * 0.4);
      const c = pl.p;
      // Haufen leicht zur Oberfläche hin abgeflacht wirkt natürlicher – hier genügt eine kleine Kugel
      liste.push({ id: b.id, seite: b.seite, p: c, r, lappen: pl.lappen, zone: pl.zone, richtung: pl.richtung });
      const dreh = streuwert(b.id) * Math.PI * 2;
      b.agenten.forEach((a, i) => {
        const f = a.leitung ? [0, 0, 0] : fibonacci(i, Math.max(2, nSpez));
        const rr = a.leitung ? 0 : r * (0.55 + 0.45 * ((i * 7) % 5) / 4);
        const cs = Math.cos(dreh), sn = Math.sin(dreh);
        const q = [c[0] + (f[0] * cs - f[2] * sn) * rr, c[1] + f[1] * rr, c[2] + (f[0] * sn + f[2] * cs) * rr];
        punkte.push({ id: a.id, bereich: b.id, seite: b.seite, art: a.leitung ? 'leitung' : 'spezialist', p: q, status: a.status || 'bereit', eltern: '' });
        const u = a.unterListe || [];
        u.forEach((x, m) => {
          const g = fibonacci(m, Math.max(2, u.length));
          const ru = 0.012 + 0.006 * ((m % 3) / 2) + 0.0015 * Math.sqrt(u.length);
          punkte.push({ id: x.id, bereich: b.id, seite: b.seite, art: 'unter', p: [q[0] + g[0] * ru, q[1] + g[1] * ru, q[2] + g[2] * ru], status: x.status || 'bereit', eltern: a.id });
        });
      });
    }
    return { haufen: liste, punkte };
  }

  // ---------- Synapsen-Netz ----------
  /**
   * Netz zwischen allen Agenten. Kanten: { a, b (Index in punkte bzw. -1 = MO), stufe 0|1|2, art: 'fein'|'nachbar'|'bruecke'|'mo'|'verbund' }
   * - jeder Agent: nächste Nachbarn in seiner Hälfte, bis er 3 hat (höchstens 5 je Agent, außer Verbund-Kanten)
   * - jeder Haufen: zu seinen 2 nächsten Nachbarhaufen (über die nächsten Agenten)
   * - Zusammenhang: getrennte Teile werden über die kürzeste Kante verbunden (Kruskal)
   * - über das Tal: nur Brücken-Kanten zwischen den Haufen, die dem Balken am nächsten liegen
   * - MO: eine Faser zu jedem Haufen (zum Leiter bzw. ersten Agenten)
   */
  function netz(h) {
    const P = h.punkte, n = P.length;
    const kanten = [], grad = new Uint8Array(n), schon = new Set();
    const schl = (a, b) => a < b ? a + ':' + b : b + ':' + a;
    const neu = (a, b, stufe, art) => { const s = schl(a, b); if (a === b || schon.has(s)) return false; schon.add(s); kanten.push({ a, b, stufe, art }); if (a >= 0) grad[a]++; if (b >= 0) grad[b]++; return true; };
    const d2 = (i, j) => { const a = P[i].p, b = P[j].p; return (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2; };
    // 1) nächste Nachbarn je Agent (nur eigene Hälfte), Grad 3 … 5
    // Raster (Zellen 0,1) für die Nachbarsuche – sonst wächst die Rechenzeit mit n²
    const Z = 0.1, raster = new Map();
    const zelle = (p) => [Math.floor(p[0] / Z), Math.floor(p[1] / Z), Math.floor(p[2] / Z)];
    P.forEach((p, i) => { const c = zelle(p.p).join(','); if (!raster.has(c)) raster.set(c, []); raster.get(c).push(i); });
    const naechste = [];
    for (let i = 0; i < n; i++) {
      const [cx, cy, cz] = zelle(P[i].p);
      let liste = [];
      for (let w = 1; w <= 4; w++) {
        liste = [];
        for (let a = -w; a <= w; a++) for (let b = -w; b <= w; b++) for (let c = -w; c <= w; c++) {
          const z = raster.get((cx + a) + ',' + (cy + b) + ',' + (cz + c));
          if (z) for (const j of z) if (j !== i && P[j].seite === P[i].seite) liste.push([d2(i, j), j]);
        }
        if (liste.length >= 14) break;
      }
      liste.sort((a, b) => a[0] - b[0]);
      naechste.push(liste.slice(0, 14).map((x) => x[1]));
    }
    for (let runde = 0; runde < 2; runde++) {
      for (let i = 0; i < n; i++) {
        for (const j of naechste[i]) {
          if (grad[i] >= 3) break;
          if (grad[j] >= 5 && runde === 0) continue;
          if (grad[j] >= 6) continue;
          neu(i, j, P[i].bereich === P[j].bereich ? 2 : 1, P[i].bereich === P[j].bereich ? 'fein' : 'nachbar');
        }
      }
    }
    // 2) benachbarte Haufen (2 nächste je Haufen, gleiche Hälfte) über die einander nächsten Agenten
    const jeHaufen = new Map();
    P.forEach((p, i) => { if (!jeHaufen.has(p.bereich)) jeHaufen.set(p.bereich, []); jeHaufen.get(p.bereich).push(i); });
    const hm = new Map(h.haufen.map((x) => [x.id, x]));
    const naechstesPaar = (A, B) => { let best = null, bd = Infinity; for (const i of A) for (const j of B) { const d = d2(i, j); if (d < bd) { bd = d; best = [i, j]; } } return best; };
    for (const x of h.haufen) {
      const andere = h.haufen.filter((y) => y !== x && y.seite === x.seite && jeHaufen.has(y.id)).sort((a, b) => dist(a.p, x.p) - dist(b.p, x.p)).slice(0, 2);
      for (const y of andere) { const pr = jeHaufen.has(x.id) && naechstesPaar(jeHaufen.get(x.id), jeHaufen.get(y.id)); if (pr) neu(pr[0], pr[1], 1, 'nachbar'); }
    }
    // 3) Zusammenhang je Hälfte (Union-Find, kürzeste Verbindung zwischen Teilen)
    const eltern = Int32Array.from({ length: n }, (_, i) => i);
    const wurzel = (i) => { while (eltern[i] !== i) { eltern[i] = eltern[eltern[i]]; i = eltern[i]; } return i; };
    for (const k of kanten) if (k.a >= 0 && k.b >= 0) eltern[wurzel(k.a)] = wurzel(k.b);
    for (const sd of ['links', 'rechts']) {
      for (let sicher = 0; sicher < n; sicher++) {
        const teile = new Map();
        P.forEach((p, i) => { if (p.seite === sd) { const w = wurzel(i); if (!teile.has(w)) teile.set(w, []); teile.get(w).push(i); } });
        if (teile.size <= 1) break;
        // kleinstes Teil mit dem nächsten anderen verbinden
        const liste = [...teile.values()].sort((a, b) => a.length - b.length);
        const A = liste[0], rest = liste.slice(1).flat();
        const pr = naechstesPaar(A, rest);
        neu(pr[0], pr[1], 1, 'verbund');
        eltern[wurzel(pr[0])] = wurzel(pr[1]);
      }
    }
    // 4) Brücke über das Tal: die Haufen, die dem Balken am nächsten liegen, paarweise (vorn → hinten)
    const brueckeNah = (x) => Math.abs(x.p[0]) + Math.abs(x.p[1] - BRUECKE.y) * 0.6 + Math.max(0, x.p[2] - BRUECKE.z1, BRUECKE.z0 - x.p[2]);
    const L = h.haufen.filter((x) => x.seite === 'links' && jeHaufen.has(x.id)).sort((a, b) => brueckeNah(a) - brueckeNah(b)).slice(0, 4).sort((a, b) => a.p[2] - b.p[2]);
    const R = h.haufen.filter((x) => x.seite === 'rechts' && jeHaufen.has(x.id)).sort((a, b) => brueckeNah(a) - brueckeNah(b)).slice(0, 4).sort((a, b) => a.p[2] - b.p[2]);
    const brueckenPaare = [];
    for (let i = 0; i < Math.min(L.length, R.length); i++) {
      const pr = naechstesPaar(jeHaufen.get(L[i].id), jeHaufen.get(R[i].id));
      if (pr && neu(pr[0], pr[1], 0, 'bruecke')) brueckenPaare.push([L[i].id, R[i].id]);
    }
    // 5) MO zu jedem Haufen (Leitung bzw. erster Agent)
    for (const x of h.haufen) {
      const liste = jeHaufen.get(x.id);
      if (!liste) continue;
      const ziel = liste.find((i) => P[i].art === 'leitung') ?? liste[0];
      neu(-1, ziel, 0, 'mo');
    }
    return { kanten, grad, brueckenPaare };
  }

  // ---------- Synapsen-Strom ----------
  /**
   * Welche Synapsen führen gerade Strom? Nur die von Agenten und Bereichen, die laut Live-Daten arbeiten – alle anderen
   * bleiben feine, dunkle Fäden.
   * h: Ergebnis von haufen() (punkte[].status = 'arbeitet' | …), n: Ergebnis von netz(),
   * d: { bereiche: [{ id, seite, aktiv }], teams: [{ bereiche, ueberBeide }], sitzungen: [{ bereich }] }
   * Regeln:
   *  - jede Kante an einem arbeitenden Agenten (Agent ↔ Agent)
   *  - die MO-Faser jedes Bereichs mit arbeitenden Agenten oder laufender Sitzung (Agent ↔ MO)
   *  - der kürzeste Weg im Bereich von der Leitung (dort endet die MO-Faser) zu jedem arbeitenden Agenten – der Strom
   *    fließt durchgehend von MO bis zum Agenten
   *  - laufende Sitzung: zusätzlich die Fasern im Bereich an seiner Leitung
   *  - Team über beide Hälften: die Brücken-Kanten im Nebel-Tal und je ein Bogen zwischen jedem linken und rechten
   *    Bereich des Teams
   * Ergebnis: { kanten: [Kanten-Index aufsteigend], grund: Map Index → 'agent'|'mo'|'weg'|'sitzung'|'bruecke',
   *   boegen: [[idLinks, idRechts]], bereiche: [ids mit Strom] }
   */
  function strom(h, n, d) {
    const P = h.punkte, K = n.kanten;
    const bereich = new Map(((d && d.bereiche) || []).map((b) => [b.id, b]));
    const grund = new Map();
    const an = (e, g) => { if (!grund.has(e)) grund.set(e, g); };
    const sitz = new Set(((d && d.sitzungen) || []).map((s) => s.bereich).filter(Boolean));
    const arbeitet = (i) => i >= 0 && P[i].status === 'arbeitet';
    const mitStrom = new Set();
    P.forEach((p) => { if (p.status === 'arbeitet') mitStrom.add(p.bereich); });
    for (const [id, b] of bereich) if (b.aktiv > 0) mitStrom.add(id);
    for (const id of sitz) mitStrom.add(id);
    // Nachbarn je Punkt (nur Kanten innerhalb desselben Bereichs) für den Weg von der Leitung
    const innen = new Map();
    const moZiel = new Map();
    K.forEach((k, e) => {
      if (k.art === 'mo') { moZiel.set(P[k.b].bereich, k.b); return; }
      if (k.a < 0 || P[k.a].bereich !== P[k.b].bereich) return;
      for (const [x, y] of [[k.a, k.b], [k.b, k.a]]) { if (!innen.has(x)) innen.set(x, []); innen.get(x).push([y, e]); }
    });
    const weg = (von, nach) => {   // Breitensuche, liefert Kanten-Indizes
      if (von === nach) return [];
      const vor = new Map([[von, null]]), schlange = [von];
      while (schlange.length) {
        const x = schlange.shift();
        if (x === nach) break;
        for (const [y, e] of innen.get(x) || []) if (!vor.has(y)) { vor.set(y, [x, e]); schlange.push(y); }
      }
      if (!vor.has(nach)) return [];
      const l = []; for (let x = nach; vor.get(x); x = vor.get(x)[0]) l.push(vor.get(x)[1]);
      return l;
    };
    K.forEach((k, e) => {
      if (k.art === 'mo') { if (mitStrom.has(P[k.b].bereich)) an(e, sitz.has(P[k.b].bereich) && !(bereich.get(P[k.b].bereich) || {}).aktiv ? 'sitzung' : 'mo'); return; }
      if (k.art === 'bruecke') return;
      if (arbeitet(k.a) || arbeitet(k.b)) an(e, 'agent');
    });
    P.forEach((p, i) => {
      if (p.status !== 'arbeitet') return;
      const z = moZiel.get(p.bereich);
      if (z !== undefined) for (const e of weg(z, i)) an(e, 'weg');
    });
    for (const id of sitz) {
      const z = moZiel.get(id);
      if (z !== undefined) for (const [, e] of innen.get(z) || []) an(e, 'sitzung');
    }
    const boegen = [];
    const teams = ((d && d.teams) || []).filter((t) => t.ueberBeide);
    if (teams.length) {
      K.forEach((k, e) => { if (k.art === 'bruecke') an(e, 'bruecke'); });
      const schon = new Set();
      for (const t of teams) {
        const L = t.bereiche.filter((id) => (bereich.get(id) || {}).seite === 'links'), R = t.bereiche.filter((id) => (bereich.get(id) || {}).seite === 'rechts');
        for (const a of L) for (const b of R) if (!schon.has(a + '|' + b)) { schon.add(a + '|' + b); boegen.push([a, b]); }
      }
    }
    return { kanten: [...grund.keys()].sort((x, y) => x - y), grund, boegen, bereiche: [...mitStrom] };
  }

  /**
   * Zeitlicher Verlauf des Stroms auf einer Bahn (gleich im Shader von web/wolke3d.js und in web/wolke.js):
   * zwei Pulszüge je Bahn (hin und zurück), jeder mit eigenem Tempo; in jeder Runde entscheidet ein Zufallswert, ob ein
   * Puls kommt – so entsteht ein unregelmäßiger, lebendiger Takt. Ein Puls ist kurz und hell (steile Front) mit
   * Nachglühen dahinter. x = Stelle auf der Bahn (0 … 1), t = Zeit (s), saat = 0 … 1 je Bahn.
   */
  function pulsTakt(saat, zug) { return { tempo: 0.42 + ((saat * 7.31 + zug * 0.37) % 1) * 0.5, versatz: (saat * 13.7 + zug * 0.53) % 1 }; }
  function pulsZufall(x) { const s = Math.sin(x * 12.9898 + 4.1414) * 43758.5453; return s - Math.floor(s); }
  function puls(x, t, saat) {
    let s = 0;
    for (let zug = 0; zug < 2; zug++) {
      const { tempo, versatz } = pulsTakt(saat, zug);
      const ph = t * tempo + versatz, runde = Math.floor(ph);
      if (pulsZufall(runde + saat * 101 + zug * 13) < 0.3) continue;   // Pause in dieser Runde
      const kopf = (ph - runde) * 1.5 - 0.25;                          // läuft von −0,25 bis 1,25 (ein- und austreten)
      const xx = zug === 0 ? x : 1 - x;
      const dd = kopf - xx;                                           // > 0: hinter dem Kopf (Nachglühen)
      s += dd >= 0 ? Math.exp(-dd * 11) : Math.exp(-(dd * dd) / 0.0004);
    }
    return Math.min(1.6, s);
  }

  /** Ist das Netz zusammenhängend (MO als Knoten −1 = n)? */
  function zusammenhaengend(n, kanten) {
    const e = Int32Array.from({ length: n + 1 }, (_, i) => i);
    const w = (i) => { while (e[i] !== i) { e[i] = e[e[i]]; i = e[i]; } return i; };
    for (const k of kanten) e[w(k.a < 0 ? n : k.a)] = w(k.b < 0 ? n : k.b);
    const r = w(0);
    for (let i = 1; i <= n; i++) if (w(i) !== r) return false;
    return true;
  }

  /**
   * Bogen einer Kante (für das Zeichnen): Kontrollpunkt einer quadratischen Kurve. Über das Tal läuft jede Kante durch
   * den Balken (unter dem Tal), MO-Fasern wölben sich leicht nach außen.
   */
  function bogen(a, b, art) {
    if (art === 'bruecke' || art === 'team') {
      const z = Math.max(BRUECKE.z0, Math.min(BRUECKE.z1, (a[2] + b[2]) / 2));
      return [0, BRUECKE.y - 0.05, z];
    }
    const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
    const l = dist(a, b);
    const aus = [m[0] - ZIEL[0], m[1] - ZIEL[1], m[2] - ZIEL[2]], al = Math.hypot(...aus) || 1;
    const hub = art === 'mo' ? 0.12 * l : art === 'fein' ? 0 : 0.18 * l;
    return [m[0] + aus[0] / al * hub, m[1] + aus[1] / al * hub, m[2] + aus[2] / al * hub];
  }
  function kurve(a, c, b, t) { const u = 1 - t; return [u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1], u * u * a[2] + 2 * u * t * c[2] + t * t * b[2]]; }

  // ---------- Namen ohne Überlappung ----------
  /**
   * Namen setzen: kandidaten [{ id, x, y (Anker px), w, h, prio (höher = wichtiger), r (Radius des Haufens px) }],
   * sperren: Rechtecke { l, t, r, b }, flaeche { b, h }, vorher: Map id → Lage (bevorzugt, gegen Flackern).
   * Lagen: unten, oben, rechts, links (jeweils knapp am Haufen). Wer nirgends frei ist, wird ausgeblendet.
   * Ergebnis: Map id → { l, t, r, b, lage } (nur sichtbare).
   */
  const LAGEN = ['unten', 'oben', 'rechts', 'links'];
  function namenSetzen(kandidaten, sperren = [], flaeche = { b: 1e9, h: 1e9 }, vorher = new Map(), luft = 2) {
    const gesetzt = new Map(), belegt = sperren.slice();
    const frei = (r) => r.l >= 2 && r.t >= 2 && r.r <= flaeche.b - 2 && r.b <= flaeche.h - 2 && !belegt.some((o) => r.l < o.r + luft && o.l < r.r + luft && r.t < o.b + luft && o.t < r.b + luft);
    const rechteck = (k, lage) => {
      const a = (k.r || 6) + 3;
      if (lage === 'unten') return { l: k.x - k.w / 2, t: k.y + a, r: k.x + k.w / 2, b: k.y + a + k.h };
      if (lage === 'oben') return { l: k.x - k.w / 2, t: k.y - a - k.h, r: k.x + k.w / 2, b: k.y - a };
      if (lage === 'rechts') return { l: k.x + a, t: k.y - k.h / 2, r: k.x + a + k.w, b: k.y + k.h / 2 };
      return { l: k.x - a - k.w, t: k.y - k.h / 2, r: k.x - a, b: k.y + k.h / 2 };
    };
    // Die Haufen-Kerne selbst sind auch Hindernisse (ein Name verdeckt keinen fremden Haufen)
    for (const k of kandidaten) belegt.push({ l: k.x - (k.r || 6), t: k.y - (k.r || 6), r: k.x + (k.r || 6), b: k.y + (k.r || 6), id: k.id });
    const reihe = kandidaten.slice().sort((a, b) => b.prio - a.prio);
    for (const k of reihe) {
      const eigen = belegt.findIndex((o) => o.id === k.id);
      const kern = eigen >= 0 ? belegt.splice(eigen, 1)[0] : null;
      const lagen = vorher.has(k.id) ? [vorher.get(k.id)].concat(LAGEN.filter((l) => l !== vorher.get(k.id))) : LAGEN;
      for (const lage of lagen) {
        const r = rechteck(k, lage);
        if (frei(r)) { gesetzt.set(k.id, { ...r, lage }); belegt.push(r); break; }
      }
      if (kern) belegt.push(kern);
    }
    return gesetzt;
  }

  const GehirnForm3D = { MO, ZIEL, BRUECKE, GRENZEN, LAPPEN, LAPPEN_TEXT, koerper, abstand, normale, dichte, furche, tal, lappen, teilchen, haufenPlaetze, haufen, netz, strom, puls, pulsTakt, pulsZufall, zusammenhaengend, bogen, kurve, namenSetzen, zufall, streuwert };
  if (typeof module !== 'undefined' && module.exports) module.exports = GehirnForm3D;
  if (typeof window !== 'undefined') window.GehirnForm3D = GehirnForm3D;
})();
