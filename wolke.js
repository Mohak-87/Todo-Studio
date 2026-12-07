/* Todo Studio – die Agenten-Wolke, in Gehirnform (MO-Startseite und Team-Seite).
   Wie die frühere 3D-Wolke (Three.js, bis 12/2026): leuchtende Gasschwaden, dunkle Staubbahnen, funkelnder
   Sternenstaub, Hintergrundsterne, MO als heller Kern mit violettem Halo, jeder Fach-Bereich als Sternhaufen mit
   seinen Agenten als Lichtpunkten, feine Nebelarme vom Kern zu jedem Haufen und Synapsen mit wandernden Signalen zu
   allem, was gerade arbeitet. Neu: Die Wolke hat keine Kugelform mehr – ihre Dichte folgt der Draufsicht eines
   Gehirns (web/gehirnlogik.js, FORM): zwei Hälften, dazwischen ein dunkler Mittelspalt, vorne schmaler, hinten
   breiter, der Rand leicht gewellt; die Staubbahnen folgen den Windungen. Links tönt sich das Gas Richtung Petrol,
   rechts Richtung Terrakotta, um MO bleibt es violett.
   Canvas 2D ohne Bibliothek (läuft überall, auch ohne WebGL). Die ruhenden Teile werden je Anordnung einmal
   vorgezeichnet; je Bild kommen nur Funkeln, kreisende Agenten, Synapsen und der MO-Kern dazu (höchstens 30 Bilder/s,
   nur solange sichtbar). Bei „Bewegung reduzieren“ steht die Wolke still.
   Bedienung, Namen und Bildschirmleser-Texte liegen als Knöpfe darüber (web/gehirn.js) – die Wolke ist nur Bild
   (aria-hidden). Daten: Wolke.setze(ort, { a: Anordnung, bereiche, teams, hell }) aus gehirn.js. */
'use strict';

const Wolke = (() => {
  const G = window.GehirnLogik;
  const bewegungAus = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  const quellen = new Map();     // ort -> { a, bereiche: Map, teams, hell, schluessel }
  const vorrat = new Map();      // Schlüssel der Anordnung -> vorgezeichnete Wolke
  const dpr = () => Math.min(2, window.devicePixelRatio || 1);
  const optionen = { schilde: true };   // schilde: false nur für Prüf-Fotos der Silhouette ohne Beschriftung

  // ---------- Zufall und Rauschen (reproduzierbar: dieselbe Anordnung ergibt dieselbe Wolke) ----------
  function zufall(saat) {
    let t = saat >>> 0;
    return () => { t += 0x6D2B79F5; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; };
  }
  function streuwert(text) { let h = 2166136261; for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; }
  function hash2(x, y) { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; }
  function rauschen(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const s = (t) => t * t * (3 - 2 * t), u = s(xf), v = s(yf), l = (a, b, t) => a + (b - a) * t;
    return l(l(hash2(xi, yi), hash2(xi + 1, yi), u), l(hash2(xi, yi + 1), hash2(xi + 1, yi + 1), u), v);
  }
  function fbm(x, y) { let s = 0, a = 0.5, f = 1; for (let o = 0; o < 4; o++) { s += a * rauschen(x * f, y * f); f *= 2.03; a *= 0.5; } return s; }
  const glatt = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

  // ---------- Farben ----------
  const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
  const mische = (a, b, t) => [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * t);
  const rgba = (c, a) => `rgba(${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])},${Math.max(0, Math.min(1, a)).toFixed(3)})`;
  const PALETTE = {
    dunkel: {
      // wie die frühere Wolke: heller Kern → Magenta → Violett → Indigo; die Hälften getönt
      stufen: ['#f5d0fe', '#d46ef0', '#a855f7', '#7c3aed', '#4c2fb0'].map(hex),
      links: hex('#2fb3b5'), rechts: hex('#e8784a'), mitte: hex('#8a93a5'), weiss: [255, 255, 255],
      glowLinks: hex('#6fd3d5'), glowRechts: hex('#ffa070'), glowMitte: hex('#e6e9f0'),
      staub: [4, 5, 10], sterne: hex('#cfd9ee'), halo: hex('#7c4dff'), kern: hex('#fff4ff'),
      mischen: 'lighter', gasAlpha: [0.05, 0.055], kornAlpha: [0.28, 0.5], staubAlpha: 0.34, spaltAlpha: 0.9, schildAlpha: 0.8
    },
    hell: {
      stufen: ['#b9a2f7', '#a78bfa', '#9673f0', '#8a6de0', '#7f72d0'].map(hex),
      links: hex('#2a9a9c'), rechts: hex('#dc7445'), mitte: hex('#8a93a5'), weiss: [255, 255, 255],
      glowLinks: hex('#1a7375'), glowRechts: hex('#b44a1f'), glowMitte: hex('#5a6375'),
      staub: hex('#f6f7fa'), sterne: hex('#5b6476'), halo: hex('#8b6fe0'), kern: hex('#ffffff'),
      mischen: 'source-over', gasAlpha: [0.1, 0.17], kornAlpha: [0.35, 0.45], staubAlpha: 0.36, spaltAlpha: 0.95, schildAlpha: 0.5
    }
  };
  const seitenFarbe = (P, sd) => sd === 'links' ? P.links : sd === 'rechts' ? P.rechts : P.mitte;
  const glowFarbe = (P, b) => b.misch || b.seite === 'mitte' ? P.glowMitte : b.seite === 'links' ? P.glowLinks : P.glowRechts;

  /** Farbe des Gases an einer Stelle (viewBox): violett um MO, zum Rand hin in die Farbe der Hälfte getönt */
  function gasFarbe(P, sd, x, y) {
    const r = Math.min(0.999, Math.hypot(x - G.VB.mx, (y - G.VB.my) * 0.8) / 560) * (P.stufen.length - 1);
    const i = Math.floor(r);
    let c = mische(P.stufen[i], P.stufen[i + 1], r - i);
    c = mische(c, seitenFarbe(P, sd), glatt(30, 330, Math.abs(x - G.VB.mx)) * 0.78);
    return c;
  }

  // ---------- Vorzeichnen: alles, was sich nur mit der Anordnung ändert ----------
  function vorzeichnen(q) {
    const { a, hell } = q;
    const P = PALETTE[hell ? 'hell' : 'dunkel'];
    const k = dpr();
    const W = a.breite, H = a.hoehe, s = a.s, ox = a.ox || 0;
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(W * k)); c.height = Math.max(1, Math.round(H * k));
    const g = c.getContext('2d');
    g.setTransform(k, 0, 0, k, 0, 0);
    const rnd = zufall(Math.round(W * 7 + H * 13 + a.knoten.length * 101));
    const px = (x) => ox + x * s, py = (y) => y * s;
    const flaeche = W * H;
    const funkeln = [];

    // 1) Hintergrundsterne (nur dunkel – im hellen Thema wäre das nur Schmutz)
    if (!hell) {
      g.globalCompositeOperation = 'lighter';
      for (let i = 0, n = Math.round(flaeche / 2600); i < n; i++) {
        const x = rnd() * W, y = rnd() * H, r = 0.35 + rnd() ** 3 * 0.9;
        g.fillStyle = rgba(P.sterne, 0.18 + rnd() * 0.4);
        g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
      }
    }

    // Ort im Gehirn: Dichte = Saum am Rand × Mittelspalt × Schwaden (Rauschen)
    const ort = (sd) => {
      const x = sd === 'links' ? rnd() * G.VB.mx : G.VB.mx + rnd() * G.VB.mx, y = rnd() * G.VB.h;
      const d = G.abstandRaster(sd, x, y), sp = Math.abs(x - G.VB.mx);
      return { x, y, d, sp, rand: glatt(-12, 46, d), spalt: glatt(12, 40, sp) };
    };

    // 2) Gasschwaden – große, weiche Flocken ergeben das Volumen; am Rand und am Spalt kleiner, damit die Form klar bleibt
    g.globalCompositeOperation = P.mischen;
    const nGas = Math.round(flaeche / 230);
    for (let i = 0, versuche = 0; i < nGas && versuche < nGas * 12; versuche++) {
      const sd = rnd() < 0.5 ? 'links' : 'rechts';
      const o = ort(sd);
      if (o.d < -12) continue;
      const schwaden = 0.2 + Math.pow(Math.max(0, fbm(o.x * 0.0065 + (sd === 'links' ? 3.1 : 9.4), o.y * 0.0065 + 1.7) - 0.28) / 0.6, 1.25) * 1.5;
      if (rnd() > o.rand * o.spalt * Math.min(1, schwaden)) continue;
      i++;
      let r = 20 + rnd() * 42;
      r = Math.min(r, Math.max(7, o.d + 16), Math.max(6, o.sp - 8));
      const farbe = gasFarbe(P, sd, o.x, o.y);
      const al = P.gasAlpha[0] + P.gasAlpha[1] * o.rand * Math.min(1.4, schwaden);
      const grad = g.createRadialGradient(px(o.x), py(o.y), 0, px(o.x), py(o.y), r * s);
      grad.addColorStop(0, rgba(farbe, al)); grad.addColorStop(0.45, rgba(farbe, al * 0.55)); grad.addColorStop(1, rgba(farbe, 0));
      g.fillStyle = grad;
      g.beginPath(); g.arc(px(o.x), py(o.y), r * s, 0, 7); g.fill();
    }

    // 3) Dunkle Staubbahnen entlang der Windungen – geben der Wolke Tiefe und die Gehirn-Furchen
    g.globalCompositeOperation = 'source-over';
    for (const sd of ['links', 'rechts']) {
      G.FORM[sd].furchen.forEach((linie, nr) => {
        const haupt = nr < 5;
        for (let i = 1; i < linie.length; i++) {
          const [x1, y1] = linie[i - 1], [x2, y2] = linie[i];
          const schritte = Math.max(1, Math.ceil(Math.hypot(x2 - x1, y2 - y1) / 9));
          for (let j = 0; j < schritte; j++) {
            const t = j / schritte, x = x1 + (x2 - x1) * t, y = y1 + (y2 - y1) * t;
            const r = (haupt ? 11 : 8.5) * (0.85 + rnd() * 0.3) * s;
            const grad = g.createRadialGradient(px(x), py(y), 0, px(x), py(y), r);
            grad.addColorStop(0, rgba(P.staub, P.staubAlpha * (haupt ? 1.1 : 0.9))); grad.addColorStop(1, rgba(P.staub, 0));
            g.fillStyle = grad; g.beginPath(); g.arc(px(x), py(y), r, 0, 7); g.fill();
          }
        }
      });
    }
    // Mittelspalt: ein dunkles Band trennt die Hälften (MO bleibt frei – er sitzt im Spalt)
    const spaltBand = (breite, alpha) => {
      const b = breite * s, x = px(G.VB.mx), luecke = a.mo.d * 1.05;
      const quer = g.createLinearGradient(x - b, 0, x + b, 0);
      quer.addColorStop(0, rgba(P.staub, 0)); quer.addColorStop(0.5, rgba(P.staub, alpha)); quer.addColorStop(1, rgba(P.staub, 0));
      g.fillStyle = quer;
      g.fillRect(x - b, py(40), 2 * b, a.mo.y - luecke - py(40));
      g.fillRect(x - b, a.mo.y + luecke, 2 * b, py(1190) - a.mo.y - luecke);
    };
    spaltBand(20, P.spaltAlpha);

    // 4) Sternenstaub – funkelnde Körnchen in der Wolke (ein Teil funkelt später lebendig)
    g.globalCompositeOperation = P.mischen;
    const nKorn = Math.round(flaeche / (hell ? 160 : 105));
    for (let i = 0, versuche = 0; i < nKorn && versuche < nKorn * 10; versuche++) {
      const sd = rnd() < 0.5 ? 'links' : 'rechts';
      const o = ort(sd);
      if (o.d < -16 || rnd() > o.rand * o.spalt) continue;
      i++;
      const farbe = hell ? mische(seitenFarbe(P, sd), [40, 40, 60], 0.35) : mische(gasFarbe(P, sd, o.x, o.y), P.weiss, 0.5);
      const r = 0.45 + rnd() ** 4 * 1.5, al = P.kornAlpha[0] + rnd() * P.kornAlpha[1];
      if (rnd() < 0.16) { funkeln.push({ x: px(o.x), y: py(o.y), r: r + 0.3, al: Math.min(1, al + 0.25), farbe, ph: rnd() * 6.28, tempo: 0.8 + rnd() * 1.6 }); continue; }
      g.fillStyle = rgba(farbe, al); g.beginPath(); g.arc(px(o.x), py(o.y), r, 0, 7); g.fill();
    }

    // 5) Nebelarme: feine Fasern und Sternenstaub vom Kern zu jedem Haufen – alles gehört sichtbar zu einer Wolke
    const arme = new Map();
    for (const kn of a.knoten) {
      const b = q.bereiche.get(kn.id); if (!b) continue;
      const z = streuwert(kn.id);
      const dx = kn.px - a.mo.x, dy = kn.py - a.mo.y, l = Math.hypot(dx, dy) || 1;
      const ctrl = { x: a.mo.x + dx * 0.5 - dy / l * (z - 0.5) * l * 0.35, y: a.mo.y + dy * 0.5 + dx / l * (z - 0.5) * l * 0.35 };
      arme.set(kn.id, ctrl);
      const farbe = hell ? glowFarbe(P, b) : mische(glowFarbe(P, b), P.stufen[2], 0.35);
      g.strokeStyle = rgba(farbe, hell ? 0.13 : 0.1); g.lineWidth = 1;
      g.beginPath(); g.moveTo(a.mo.x, a.mo.y); g.quadraticCurveTo(ctrl.x, ctrl.y, kn.px, kn.py); g.stroke();
      for (let i = 0; i < 12; i++) {
        const t = 0.25 + rnd() * 0.7, u = 1 - t;
        const x = u * u * a.mo.x + 2 * u * t * ctrl.x + t * t * kn.px + (rnd() - 0.5) * 8, y = u * u * a.mo.y + 2 * u * t * ctrl.y + t * t * kn.py + (rnd() - 0.5) * 8;
        g.fillStyle = rgba(hell ? farbe : mische(farbe, P.weiss, 0.4), hell ? 0.3 : 0.35); g.beginPath(); g.arc(x, y, 0.5 + rnd() * 0.7, 0, 7); g.fill();
      }
    }

    // 6) Glanz um jeden Sternhaufen und Halo um MO
    for (const kn of a.knoten) {
      const b = q.bereiche.get(kn.id); if (!b) continue;
      const farbe = glowFarbe(P, b), r = Math.max(18, a.masse.tap * 0.55);
      const grad = g.createRadialGradient(kn.px, kn.py, 0, kn.px, kn.py, r);
      grad.addColorStop(0, rgba(farbe, hell ? 0.22 : 0.32)); grad.addColorStop(1, rgba(farbe, 0));
      g.fillStyle = grad; g.beginPath(); g.arc(kn.px, kn.py, r, 0, 7); g.fill();
    }
    {
      const r = a.mo.d * 1.9, grad = g.createRadialGradient(a.mo.x, a.mo.y, 0, a.mo.x, a.mo.y, r);
      grad.addColorStop(0, rgba(P.halo, hell ? 0.3 : 0.42)); grad.addColorStop(1, rgba(P.halo, 0));
      g.fillStyle = grad; g.beginPath(); g.arc(a.mo.x, a.mo.y, r, 0, 7); g.fill();
    }

    // Spalt noch einmal über Glanz und Arme, damit die zwei Hälften klar getrennt bleiben
    g.globalCompositeOperation = 'source-over';
    spaltBand(13, P.spaltAlpha * 0.85);

    // 7) Dunkler (hell: heller) Schleier hinter jedem Namen – eigene Ebene, die nach jedem Bild obenauf kommt:
    //    kreisende Agenten und Lichter ziehen HINTER den Namen vorbei, die Schrift bleibt auf der Wolke lesbar
    const schilde = document.createElement('canvas');
    schilde.width = c.width; schilde.height = c.height;
    const gs = schilde.getContext('2d');
    gs.setTransform(k, 0, 0, k, 0, 0);
    for (const kn of a.knoten) {
      const n = kn.name, cx = (n.l + n.r) / 2, cy = (n.t + n.b) / 2, rx = (n.r - n.l) / 2 + 3, ry = (n.b - n.t) / 2 + 2;
      gs.save(); gs.translate(cx, cy); gs.scale(rx / ry, 1);
      const grad = gs.createRadialGradient(0, 0, 0, 0, 0, ry * 1.3);
      grad.addColorStop(0, rgba(P.staub, P.schildAlpha)); grad.addColorStop(0.7, rgba(P.staub, P.schildAlpha * 0.9)); grad.addColorStop(1, rgba(P.staub, 0));
      gs.fillStyle = grad; gs.beginPath(); gs.arc(0, 0, ry * 1.3, 0, 7); gs.fill();
      gs.restore();
    }

    // Agenten je Haufen: kleine Lichtpunkte, die langsam um ihren Haufen kreisen (gezeichnet je Bild)
    const haufen = a.knoten.map((kn) => {
      const b = q.bereiche.get(kn.id);
      const agenten = b ? b.agenten.slice(0, 9) : [];
      const zahl = Math.max(3, agenten.length);
      const sterne = [];
      for (let i = 0; i < zahl; i++) {
        const ag = agenten[i];
        sterne.push({ winkel: i / zahl * 6.283 + streuwert(kn.id) * 6.283, radius: 8 + (i % 3) * 3.4 + rnd() * 1.5, tempo: (0.12 + rnd() * 0.1) * (i % 2 ? 1 : -1), leitung: !!(ag && ag.leitung), id: ag ? ag.id : '' });
      }
      return { kn, b, sterne, arm: arme.get(kn.id) };
    });
    return { bild: c, schilde, funkeln, haufen, P, W, H };
  }

  function schluesselVon(q) {
    const a = q.a;
    return JSON.stringify([q.hell, a.breite, a.hoehe, dpr(), a.knoten.map((k) => [k.id, Math.round(k.px), Math.round(k.py), Math.round(k.name.l), Math.round(k.name.t), Math.round(k.name.r)]),
      [...q.bereiche.values()].map((b) => [b.id, b.seite, b.misch, b.agenten.length])]);
  }
  function holeVorrat(q) {
    if (!q.schluessel) q.schluessel = schluesselVon(q);
    let v = vorrat.get(q.schluessel);
    if (!v) {
      if (vorrat.size > 6) vorrat.delete(vorrat.keys().next().value);
      v = vorzeichnen(q);
      vorrat.set(q.schluessel, v);
    }
    return v;
  }

  // ---------- Je Bild: Funkeln, kreisende Agenten, aktive Haufen, Synapsen, MO-Kern ----------
  const punkt = (g, x, y, r, farbe, al) => { g.fillStyle = rgba(farbe, al); g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  function leuchtPunkt(g, x, y, r, farbe, al) {
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, rgba(farbe, al)); grad.addColorStop(0.35, rgba(farbe, al * 0.45)); grad.addColorStop(1, rgba(farbe, 0));
    g.fillStyle = grad; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  }

  function bildZeichnen(canvas, q, t) {
    const v = holeVorrat(q);
    const k = dpr();
    const bw = Math.round(v.W * k), bh = Math.round(v.H * k);
    if (canvas.width !== bw || canvas.height !== bh) { canvas.width = bw; canvas.height = bh; }
    const g = canvas.getContext('2d');
    const { P } = v, a = q.a, hell = q.hell;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, bw, bh);
    g.drawImage(v.bild, 0, 0);
    g.setTransform(k, 0, 0, k, 0, 0);
    g.globalCompositeOperation = P.mischen;

    // Funkelnder Sternenstaub (leise Drift wie in der frei schwebenden Wolke)
    for (const f of v.funkeln) {
      const al = f.al * (0.45 + 0.55 * (0.5 + 0.5 * Math.sin(t * f.tempo + f.ph)));
      punkt(g, f.x + Math.sin(t * 0.21 + f.ph) * 1.1, f.y + Math.cos(t * 0.17 + f.ph) * 1.1, f.r, f.farbe, al);
    }

    const mo = a.mo;
    // Synapsen: leuchtende Bögen vom Kern zu jedem arbeitenden Haufen, auf denen Signale wandern
    for (const h of v.haufen) {
      if (!h.b || !h.b.aktiv || !h.arm) continue;
      const farbe = glowFarbe(P, h.b);
      const flackern = 0.8 + Math.sin(t * 7 + streuwert(h.kn.id) * 10) * 0.2;
      g.strokeStyle = rgba(farbe, (hell ? 0.55 : 0.5) * flackern); g.lineWidth = 1.6;
      g.beginPath(); g.moveTo(mo.x, mo.y); g.quadraticCurveTo(h.arm.x, h.arm.y, h.kn.px, h.kn.py); g.stroke();
      for (let i = 0; i < 3; i++) {
        const u = bewegungAus.matches ? (i + 0.5) / 3 : (t * 0.5 + i / 3 + streuwert(h.kn.id)) % 1, w = 1 - u;
        const x = w * w * mo.x + 2 * w * u * h.arm.x + u * u * h.kn.px, y = w * w * mo.y + 2 * w * u * h.arm.y + u * u * h.kn.py;
        leuchtPunkt(g, x, y, 5, hell ? farbe : P.weiss, Math.sin(u * Math.PI) * 0.95);
      }
    }

    // Sternhaufen: Agenten als Lichtpunkte, die langsam kreisen; aktive Haufen pulsieren heller
    for (const h of v.haufen) {
      if (!h.b) continue;
      const aktiv = h.b.aktiv > 0;
      const farbe = glowFarbe(P, h.b);
      if (aktiv) {
        const puls = 1 + Math.sin(t * 2.6) * 0.18;
        leuchtPunkt(g, h.kn.px, h.kn.py, a.masse.tap * 0.75 * puls, farbe, hell ? 0.4 : 0.55);
      }
      const arbeitet = new Set(h.b.agenten.filter((x) => x.status === 'arbeitet').map((x) => x.id));
      for (const st of h.sterne) {
        const w = st.winkel + t * st.tempo;
        const x = h.kn.px + Math.cos(w) * st.radius, y = h.kn.py + Math.sin(w) * st.radius * 0.8;
        const an = arbeitet.has(st.id);
        const c = hell ? (an ? farbe : mische(farbe, [60, 64, 80], 0.3)) : (an ? P.weiss : mische(farbe, P.weiss, st.leitung ? 0.7 : 0.45));
        leuchtPunkt(g, x, y, an ? 5 : st.leitung ? 4.2 : 3.2, c, an ? 1 : hell ? 0.75 : 0.85);
      }
    }

    // MO-Kern: atmet ruhig; hört er zu, leuchtet der Halo heller, spricht er, laufen Ringe nach außen
    const moEl = canvas.parentElement && canvas.parentElement.querySelector('.gh-mo');
    const spricht = !!(moEl && moEl.classList.contains('spricht')), hoert = !!(moEl && moEl.classList.contains('hoert'));
    const atem = 1 + Math.sin(t * (spricht ? 5 : 1.1)) * (spricht ? 0.08 : 0.05);
    leuchtPunkt(g, mo.x, mo.y, mo.d * (hoert ? 1.5 : 1.25) * atem, P.halo, hell ? 0.32 : 0.5 + (hoert ? 0.15 : 0));
    leuchtPunkt(g, mo.x, mo.y, mo.d * 0.85 * atem, P.kern, hell ? 0.55 : 0.75);
    if (spricht && !bewegungAus.matches) {
      for (let i = 0; i < 3; i++) {
        const u = (t * 0.7 + i / 3) % 1;
        g.strokeStyle = rgba(hex('#c9a8ff'), (1 - u) * (1 - u) * 0.8); g.lineWidth = 2;
        g.beginPath(); g.arc(mo.x, mo.y, mo.d / 2 + 4 + u * mo.d * 1.4, 0, 7); g.stroke();
      }
    }
    // Schleier hinter den Namen zuletzt (siehe vorzeichnen, Schritt 7) – nur für Fotos der nackten Form abschaltbar
    g.globalCompositeOperation = 'source-over';
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (optionen.schilde) g.drawImage(v.schilde, 0, 0);
  }

  // ---------- Bildschleife: nur sichtbare Wolken, höchstens 30 Bilder/s, still bei reduzierter Bewegung ----------
  const start = performance.now();
  let letztes = 0, zaehler = 0;
  const sichtbar = new WeakMap();
  function schleife(jetzt) {
    requestAnimationFrame(schleife);
    if (document.hidden) return;
    const still = bewegungAus.matches;
    if (!still && jetzt - letztes < 32) return;
    letztes = jetzt;
    zaehler++;
    const t = still ? 4 : (jetzt - start) / 1000;
    for (const c of document.querySelectorAll('canvas.gh-wolke')) {
      const q = quellen.get(c.dataset.ort);
      if (!q) continue;
      if (zaehler % 15 === 1 || !sichtbar.has(c)) {
        const r = c.getBoundingClientRect();
        const da = r.width > 0 && r.bottom > 0 && r.top < innerHeight && (!c.checkVisibility || c.checkVisibility({ visibilityProperty: true, opacityProperty: true }));
        sichtbar.set(c, da);
      }
      if (!sichtbar.get(c)) continue;
      const moEl = c.parentElement && c.parentElement.querySelector('.gh-mo');
      const signatur = q.schluessel + '|' + q.aktivSig + '|' + (moEl ? moEl.className : '') + '|' + optionen.schilde;
      if (still && c.dataset.gezeichnet === signatur) continue;   // stehende Wolke: nur bei Änderungen neu
      try { bildZeichnen(c, q, t); c.dataset.gezeichnet = signatur; } catch (err) { if (!c.dataset.fehler) { c.dataset.fehler = '1'; console.error('Agenten-Wolke:', err); } }
    }
  }
  requestAnimationFrame(schleife);

  /** Daten einer Wolke (ort: „team“ oder „buehne“) – aus gehirn.js beim Zeichnen der Fläche */
  function setze(ort, { a, bereiche, teams, hell }) {
    const q = { a, bereiche: new Map(bereiche.map((b) => [b.id, b])), teams: teams || [], hell: !!hell, schluessel: '' };
    q.schluessel = schluesselVon(q);
    q.aktivSig = bereiche.map((b) => b.aktiv + ':' + b.agenten.filter((x) => x.status === 'arbeitet').length).join(',');
    quellen.set(ort, q);
    // Neue Fläche sofort zeichnen (nicht erst im nächsten Bild – kein Aufblitzen beim Neuzeichnen)
    requestAnimationFrame(() => { for (const c of document.querySelectorAll(`canvas.gh-wolke[data-ort="${ort}"]`)) if (!c.dataset.gezeichnet) { try { bildZeichnen(c, q, bewegungAus.matches ? 4 : (performance.now() - start) / 1000); } catch (e) { /* Schleife meldet */ } } });
  }

  /** Für Prüfungen: Helligkeit der Wolke an Stellen der Fläche (px) – zeigt, wo die Wolke dicht ist */
  function messen(ort) {
    const c = document.querySelector(`canvas.gh-wolke[data-ort="${ort}"]`), q = quellen.get(ort);
    if (!c || !q) return null;
    return { canvas: c, a: q.a, hell: q.hell };
  }

  return { setze, messen, optionen, get anzahl() { return quellen.size; }, PALETTE };
})();
window.Wolke = Wolke;
