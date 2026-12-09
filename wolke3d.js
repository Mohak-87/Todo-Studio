/* Todo Studio – die Agenten-Wolke als echte 3D-Wolke in Gehirnform (MO-Startseite und Team-Seite), Three.js lokal
   (web/vendor/three.min.js, globales THREE – kein CDN, damit Service Worker und Offline-Betrieb funktionieren).
   Wie die frühere WebGL-Wolke (bis Commit ef4f642): leuchtende Gasschwaden aus weichen Flocken, dunkle Staubbahnen,
   funkelnder Sternenstaub, Hintergrundsterne, MO als violetter Kern, je Bereich ein Sternhaufen mit jedem Agenten als
   eigenem Lichtpunkt, Synapsen dazwischen. Neu: Gas und Staub entstehen nur im räumlichen Gehirnkörper
   (web/gehirnform3d.js) – zwei Großhirnhälften, Schläfenlappen, Kleinhirn, Hirnstamm, gewellte Oberfläche – und zur
   Mittelebene hin fällt die Dichte ab: das Nebel-Tal, das aus jedem Blickwinkel als Spalt wirkt. Über das Tal laufen nur
   die leuchtenden Fasern der Brücke (wie der Balken). Kein Umriss, keine Trennlinie.
   Synapsen-Strom (12/2026): In Ruhe ist das ganze Netz nur ein Geflecht sehr feiner, dunkler Fäden – es leuchtet
   nichts und es läuft nichts. Nur Bahnen arbeitender Agenten und Bereiche (Live-Daten: aktive Agenten, Teams,
   laufende Bau-/Claude-Sitzungen; Auswahl in GehirnForm3D.strom) leuchten auf; auf ihnen laufen kurze, helle
   Nervenimpulse mit Nachglühen in unregelmäßigem Takt, hin zu den Agenten und zurück zu MO. Ein Team über beide
   Hälften schickt den Strom über die Brücke im Nebel-Tal. Endet die Arbeit, klingt das Leuchten in knapp 2 s aus. Die
   aktiven Bahnen sind ein eigenes, kleines Netz (Objekt „strom“) – nur sie werden animiert, das Ruhe-Netz steht.
   Bedienung: Ziehen dreht frei, Mausrad / zwei Finger zoomen (mit Grenzen), Doppeltipp setzt zurück, langsames
   Eigendrehen (stoppt bei Berührung, läuft nach 6 s Ruhe sanft weiter). Namen stehen am eigenen Haufen, drehen mit,
   sind immer zum Betrachter gewandt, hinten liegende werden ausgeblendet, eine Kollisionsprüfung verhindert
   Überlappungen. Ein Tipp auf Haufen oder Namen klickt den (unsichtbaren, per Tastatur bedienbaren) Knopf des Bereichs
   aus web/gehirn.js – Blatt, Seitenblatt oder Panel wie bisher. „Bewegung reduzieren“: kein Eigendrehen, kein
   Lauflicht – aktive Bahnen leuchten ruhig; aktive Haufen bleiben statisch markiert (Ring, heller, größer).
   Leistung: Pixelverhältnis höchstens 2, Teilchenzahl nach Gerät, pausiert unsichtbar, stuft bei Ruckeln ab.
   Ohne WebGL oder bei einem Fehler: verfuegbar() = false und das Ereignis „wolke3d:fehler“ – gehirn.js zeichnet dann
   die 2D-Wolke (web/wolke.js). Erzwingen (Prüfungen): localStorage 'studio.wolke' = '2d'; volle Qualität ohne Abstufung
   festhalten (Fotos/Messungen): localStorage 'studio.wolkeFest' = '1'. */
'use strict';

const Wolke3D = (() => {
  const F = window.GehirnForm3D;
  const T = window.THREE;
  const bewegungAus = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  const ansichten = new Map();   // ort -> Ansicht
  let fehler = '';
  let webgl = null;              // Ergebnis der einmaligen Prüfung
  const optionen = { nurNebel: false, namen: true, ohneFasern: false };   // nurNebel: Prüf-Fotos der nackten Form ohne Beschriftung; ohneFasern: Messung, was die Fasern selbst beitragen

  // ---------- Verfügbarkeit ----------
  function webglPruefen() {
    if (webgl !== null) return webgl;
    try {
      const c = document.createElement('canvas');
      const g = c.getContext('webgl2') || c.getContext('webgl');
      webgl = !!g;
      const l = g && g.getExtension('WEBGL_lose_context'); if (l) l.loseContext();
    } catch (e) { webgl = false; }
    return webgl;
  }
  // Nur für Prüfungen und Fotos: volle Qualität festhalten (keine Abstufung bei langsamer Software-Darstellung)
  const festeStufe = (() => { try { return localStorage.getItem('studio.wolkeFest') === '1'; } catch (e) { return false; } })();
  function erzwungen2d() { try { return localStorage.getItem('studio.wolke') === '2d'; } catch (e) { return false; } }
  function verfuegbar() { return !!(T && F && !fehler && !erzwungen2d() && webglPruefen()); }
  function scheitern(err) {
    if (fehler) return;
    fehler = String((err && err.message) || err || 'unbekannt');
    console.warn('3D-Agenten-Wolke nicht verfügbar – 2D-Wolke übernimmt:', fehler);
    for (const v of ansichten.values()) { try { v.renderer && v.renderer.dispose(); } catch (e) { /* egal */ } if (v.el) v.el.remove(); }
    ansichten.clear();
    window.dispatchEvent(new CustomEvent('wolke3d:fehler', { detail: fehler }));
  }

  // ---------- Farben ----------
  const C = (h) => new T.Color(h);
  const PALETTE = {
    dunkel: {
      links: '#2fb3b5', rechts: '#e8784a', violett: ['#f5d0fe', '#d46ef0', '#a855f7', '#7c3aed'], glowLinks: '#6fd3d5', glowRechts: '#ffa070', glowMitte: '#e6e9f0',
      staub: '#04050a', sterne: '#cfd9ee', halo: '#7c4dff', kern: '#fff4ff', faser: '#d6ceff', faserAktiv: '#ffffff', agent: '#eef2fb', aktiv: '#ffffff',
      gasAlpha: 0.28, kornAlpha: 0.65, staubAlpha: 0.5, faserAlpha: 0.5, mischen: 'add',
      // Synapsen-Strom: Ruhe = dunkle, kaum sichtbare Fäden; aktiv = helle Bahn je Hälfte, Puls weiß
      faserRuhe: '#05050b', ruheAlpha: [0.34, 0.26, 0.2], stromLinks: '#a2f5f7', stromRechts: '#ffc9a8', stromMitte: '#ece4ff', puls: '#ffffff'
    },
    // Helles Thema: eigene, gesättigtere und dunklere Töne; das Gas dunkelt (Multiplizieren) statt zu leuchten
    hell: {
      links: '#04686a', rechts: '#a83510', violett: ['#6a1fb0', '#5a22c0', '#4b1fa0', '#3c1a86'], glowLinks: '#0a6a6c', glowRechts: '#a63d14', glowMitte: '#3a4152',
      staub: '#eef0f4', sterne: '#5b6476', halo: '#6a3fd0', kern: '#3b1d86', faser: '#3b2a7a', faserAktiv: '#1b1030', agent: '#0f121b', aktiv: '#000000',
      gasAlpha: 0.24, kornAlpha: 0.75, staubAlpha: 0.55, faserAlpha: 0.55, mischen: 'mal',
      // hell: Ruhe-Fäden zartgrau (multipliziert), aktive Bahnen kräftig dunkel, Puls tief violett-schwarz
      faserRuhe: '#77738a', ruheAlpha: [0.16, 0.12, 0.09], stromLinks: '#03595b', stromRechts: '#952d0b', stromMitte: '#3a1c84', puls: '#120028'
    }
  };

  // ---------- Texturen ----------
  function textur(zeichnen, n = 128) {
    const c = document.createElement('canvas'); c.width = c.height = n;
    zeichnen(c.getContext('2d'), n);
    const t = new T.CanvasTexture(c); t.needsUpdate = true; return t;
  }
  let TEX = null;
  function texturen() {
    if (TEX) return TEX;
    const leucht = textur((g, n) => {
      const r = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
      r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.18, 'rgba(255,255,255,.85)'); r.addColorStop(0.45, 'rgba(255,255,255,.22)'); r.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = r; g.fillRect(0, 0, n, n);
    });
    const punkt = textur((g, n) => {
      const r = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
      r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.6, 'rgba(255,255,255,1)'); r.addColorStop(0.8, 'rgba(255,255,255,.4)'); r.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = r; g.fillRect(0, 0, n, n);
    }, 64);
    const gas = textur((g, n) => {   // weiche, unregelmäßige Flocke
      const bild = g.createImageData(n, n);
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const dx = (x - n / 2) / (n / 2), dy = (y - n / 2) / (n / 2), d = Math.sqrt(dx * dx + dy * dy);
        const f = (Math.sin(x * 0.19) * Math.cos(y * 0.23) + Math.sin((x + y) * 0.11)) * 0.12 + 0.88;
        const a = Math.max(0, 1 - d) ** 1.7 * f;
        const i = (y * n + x) * 4;
        bild.data[i] = bild.data[i + 1] = bild.data[i + 2] = 255; bild.data[i + 3] = Math.min(255, a * 255);
      }
      g.putImageData(bild, 0, 0);
    });
    TEX = { leucht, punkt, gas };
    return TEX;
  }

  // ---------- Shader ----------
  // Ein Punkt-Shader für alles: Größe in Welt-Einheiten (Gas, Glanz) oder Pixeln (Staub, Agenten, Sterne),
  // Funkeln, Abdunkeln hinten liegender Teile (uTiefe), helles Thema = Multiplizieren statt Addieren.
  const PUNKT_VS = `
    attribute vec3 aFarbe; attribute float aGroesse; attribute float aAlpha; attribute float aPhase;
    uniform float uZeit; uniform float uProj; uniform float uPixel; uniform float uWelt; uniform float uFunkeln; uniform float uTiefe;
    uniform vec3 uZiel; uniform float uSkala; uniform float uMinPx; uniform float uMaxPx;
    varying vec3 vFarbe; varying float vAlpha; varying float vDreh;
    void main() {
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      gl_Position = projectionMatrix * mv;
      float px = uWelt > 0.5 ? aGroesse * uProj / max(0.05, -mv.z) : aGroesse * uPixel * uSkala;
      gl_PointSize = clamp(px, uMinPx * uPixel, uMaxPx * uPixel);
      float tiefe = 1.0;
      if (uTiefe > 0.5) {
        vec3 zuKamera = normalize(cameraPosition - uZiel);
        vec3 r = position - uZiel; float l = length(r);
        float f = l > 0.001 ? dot(r / l, zuKamera) : 1.0;
        tiefe = uTiefe > 2.5 ? mix(0.22, 1.0, smoothstep(-0.6, 0.5, f)) : uTiefe > 1.5 ? mix(0.2, 1.0, smoothstep(-0.6, 0.5, f)) : mix(0.38, 1.0, smoothstep(-0.55, 0.35, f));
      }
      vFarbe = aFarbe;
      vAlpha = aAlpha * tiefe * (1.0 - uFunkeln * 0.45 * (0.5 + 0.5 * sin(uZeit * (0.9 + fract(aPhase * 7.3) * 1.6) + aPhase * 6.283)));
      vDreh = aPhase * 6.283;
    }`;
  const PUNKT_FS = `
    uniform sampler2D uTex; uniform float uMal; uniform float uDrehen;
    varying vec3 vFarbe; varying float vAlpha; varying float vDreh;
    void main() {
      vec2 c = gl_PointCoord - 0.5;
      if (uDrehen > 0.5) c = mat2(cos(vDreh), -sin(vDreh), sin(vDreh), cos(vDreh)) * c;
      float a = texture2D(uTex, c + 0.5).a * vAlpha;
      if (a < 0.003) discard;
      if (uMal > 0.5) gl_FragColor = vec4(mix(vec3(1.0), vFarbe, clamp(a, 0.0, 1.0)), 1.0);
      else gl_FragColor = vec4(vFarbe, a);
    }`;
  // Fasern als schmale Bänder (WebGL-Linien sind nur 1 Gerätepixel breit): je Abschnitt ein Viereck, im Bildraum auf
  // die Breite der Stufe aufgezogen. Ruhe-Netz: feine, dunkle Fäden (1,0 / 0,85 / 0,7 px), steht still – keine Zeit,
  // kein Leuchten. Stufe je nach Zoom (feine Fasern erst beim Hineinzoomen).
  const BAND_VS = `
    vec4 bandLage(vec3 aStart, vec3 aZiel, float aEnde, float aSeite, vec2 uAufl, float breite) {
      vec4 a = projectionMatrix * modelViewMatrix * vec4(aStart, 1.0);
      vec4 b = projectionMatrix * modelViewMatrix * vec4(aZiel, 1.0);
      vec4 c = aEnde > 0.5 ? b : a;
      vec2 d = (b.xy / max(0.0001, b.w) - a.xy / max(0.0001, a.w)) * uAufl;
      vec2 n = length(d) > 0.0001 ? normalize(vec2(-d.y, d.x)) : vec2(0.0, 1.0);
      c.xy += n * aSeite * breite / uAufl * c.w;
      return c;
    }
    float tiefeVon(vec3 p, vec3 uZiel, float unten) {
      vec3 zuKamera = normalize(cameraPosition - uZiel);
      vec3 r = p - uZiel; float l = length(r);
      float f = l > 0.001 ? dot(r / l, zuKamera) : 1.0;
      return mix(unten, 1.0, smoothstep(-0.55, 0.35, f));
    }`;
  const LINIE_VS = `
    attribute vec3 aStart; attribute vec3 aZiel; attribute float aEnde; attribute float aSeite;
    attribute vec3 aFarbe; attribute float aAlpha; attribute float aStufe;
    uniform float uZoom; uniform vec3 uZiel; uniform vec2 uAufl; uniform float uPixel;
    varying vec3 vFarbe; varying float vAlpha; varying float vQuer;
    ${BAND_VS}
    void main() {
      float breite = (aStufe < 0.5 ? 1.0 : aStufe < 1.5 ? 0.85 : 0.7) * uPixel + 1.0;   // +1 px weicher Rand
      gl_Position = bandLage(aStart, aZiel, aEnde, aSeite, uAufl, breite);
      float s1 = 1.0 - smoothstep(1.2, 1.7, uZoom);
      float s2 = 1.0 - smoothstep(0.62, 0.98, uZoom);
      float sicht = aStufe < 0.5 ? 1.0 : aStufe < 1.5 ? s1 : s2;
      vFarbe = aFarbe;
      vAlpha = aAlpha * sicht * tiefeVon(mix(aStart, aZiel, aEnde), uZiel, 0.45);
      vQuer = aSeite * breite / max(1.0, breite - 1.0);
    }`;
  const LINIE_FS = `
    uniform float uMal; varying vec3 vFarbe; varying float vAlpha; varying float vQuer;
    void main() {
      float a = vAlpha * (1.0 - smoothstep(0.75, 1.15, abs(vQuer)));
      if (a < 0.004) discard;
      if (uMal > 0.5) gl_FragColor = vec4(mix(vec3(1.0), vFarbe, clamp(a, 0.0, 1.0)), 1.0);
      else gl_FragColor = vec4(vFarbe, a);
    }`;
  // Nervenimpulse – dieselbe Rechnung wie GehirnForm3D.puls (zwei Pulszüge hin und zurück, unregelmäßige Pausen,
  // steile Front, Nachglühen). Kopf und Schwanz im Band und die Lichtpunkte (Signale) laufen dadurch genau gleich.
  const PULS_GLSL = `
    float pulsZufall(float x) { return fract(sin(x * 12.9898 + 4.1414) * 43758.5453); }
    float pulsKopf(float t, float saat, float zug) {          // −1 = Pause in dieser Runde
      float tempo = 0.42 + fract(saat * 7.31 + zug * 0.37) * 0.5;
      float ph = t * tempo + fract(saat * 13.7 + zug * 0.53);
      float runde = floor(ph);
      if (pulsZufall(runde + saat * 101.0 + zug * 13.0) < 0.3) return -9.0;
      return fract(ph) * 1.5 - 0.25;
    }
    float puls(float x, float t, float saat) {
      float s = 0.0;
      for (int i = 0; i < 2; i++) {
        float zug = float(i);
        float kopf = pulsKopf(t, saat, zug);
        if (kopf < -5.0) continue;
        float dd = kopf - (i == 0 ? x : 1.0 - x);
        s += dd >= 0.0 ? exp(-dd * 11.0) : exp(-(dd * dd) / 0.0004);
      }
      return min(1.6, s);
    }
    float stromStaerke(float seit, float bis, float t, float bewegt) {
      if (bewegt < 0.5) return 1.0;
      return smoothstep(seit, seit + 0.6, t) * (1.0 - smoothstep(bis, bis + 1.8, t));
    }`;
  // Aktive Bahnen (Strom): breiteres Band mit hellem Kern (≥ 3:1) und Lichthof, solange ein Puls vorbeiläuft.
  const STROM_VS = `
    attribute vec3 aStart; attribute vec3 aZiel; attribute float aEnde; attribute float aSeite;
    attribute vec3 aFarbe; attribute float aT; attribute float aSaat; attribute float aSeit; attribute float aBis;
    uniform vec3 uZiel; uniform vec2 uAufl; uniform float uPixel; uniform float uStrom; uniform float uBewegt;
    varying vec3 vFarbe; varying float vAlpha; varying float vQuer; varying float vT; varying float vSaat;
    ${BAND_VS}
    ${PULS_GLSL}
    void main() {
      float breite = 6.0 * uPixel + 1.0;
      gl_Position = bandLage(aStart, aZiel, aEnde, aSeite, uAufl, breite);
      vFarbe = aFarbe; vT = aT; vSaat = aSaat;
      vAlpha = stromStaerke(aSeit, aBis, uStrom, uBewegt) * tiefeVon(mix(aStart, aZiel, aEnde), uZiel, 0.6);
      vQuer = aSeite;
    }`;
  const STROM_FS = `
    uniform float uStrom; uniform float uBewegt; uniform vec3 uPuls; uniform float uHell;
    varying vec3 vFarbe; varying float vAlpha; varying float vQuer; varying float vT; varying float vSaat;
    ${PULS_GLSL}
    void main() {
      if (vAlpha < 0.004) discard;
      float q = abs(vQuer);
      float p = uBewegt > 0.5 ? puls(vT, uStrom, vSaat) : 0.0;
      float kern = 1.0 - smoothstep(0.24 + 0.1 * min(1.0, p), 0.4 + 0.12 * min(1.0, p), q);   // ≈ 2 px, im Puls breiter
      float hof = exp(-q * q * 5.0) * p * (uHell > 0.5 ? 0.55 : 0.75);
      float a = vAlpha * clamp(kern * (0.92 + 0.5 * p) + hof, 0.0, 1.0);
      if (a < 0.004) discard;
      gl_FragColor = vec4(mix(vFarbe, uPuls, clamp(p * 0.85, 0.0, 1.0)), a);
    }`;
  /**
   * Band-Geometrie aus Abschnitten [{ a, b, farbe: Color, alpha, stufe }] – je Abschnitt 4 Ecken, 2 Dreiecke.
   * strom: zusätzlich je Abschnitt t0/t1 (Stelle auf der Bahn), saat, seit, bis.
   */
  function baenderGeo(abschnitte, strom = false) {
    const n = abschnitte.length * 4;
    const st = new Float32Array(n * 3), zi = new Float32Array(n * 3), en = new Float32Array(n), se = new Float32Array(n), pos = new Float32Array(n * 3);
    const far = new Float32Array(n * 3), al = new Float32Array(n), stu = new Float32Array(n);
    const tt = strom ? new Float32Array(n) : null, sa = strom ? new Float32Array(n) : null, si = strom ? new Float32Array(n) : null, bi = strom ? new Float32Array(n) : null;
    const idx = new (n > 65000 ? Uint32Array : Uint16Array)(abschnitte.length * 6);
    abschnitte.forEach((x, i) => {
      for (let k = 0; k < 4; k++) {
        const j = i * 4 + k;
        st.set(x.a, j * 3); zi.set(x.b, j * 3); pos.set(k < 2 ? x.a : x.b, j * 3);
        en[j] = k < 2 ? 0 : 1; se[j] = k % 2 ? 1 : -1;
        far[j * 3] = x.farbe.r; far[j * 3 + 1] = x.farbe.g; far[j * 3 + 2] = x.farbe.b; al[j] = x.alpha || 0; stu[j] = x.stufe || 0;
        if (strom) { tt[j] = k < 2 ? x.t0 : x.t1; sa[j] = x.saat; si[j] = x.seit; bi[j] = x.bis; }
      }
      idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3], i * 6);
    });
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(pos, 3));
    const attr = [['aStart', st, 3], ['aZiel', zi, 3], ['aEnde', en, 1], ['aSeite', se, 1], ['aFarbe', far, 3]];
    if (strom) attr.push(['aT', tt, 1], ['aSaat', sa, 1], ['aSeit', si, 1], ['aBis', bi, 1]);
    else attr.push(['aAlpha', al, 1], ['aStufe', stu, 1]);
    for (const [nm, arr, k] of attr) g.setAttribute(nm, new T.BufferAttribute(arr, k));
    g.setIndex(new T.BufferAttribute(idx, 1));
    g.boundingSphere = new T.Sphere(new T.Vector3(...F.ZIEL), 12);
    return g;
  }
  function baenderMaterial(hell) {
    const m = new T.ShaderMaterial({ uniforms: { uZoom: { value: 1 }, uZiel: { value: new T.Vector3(...F.ZIEL) }, uMal: { value: 0 }, uAufl: { value: new T.Vector2(1, 1) }, uPixel: { value: 1 } },
      vertexShader: LINIE_VS, fragmentShader: LINIE_FS, transparent: true, depthWrite: false, depthTest: false, side: 2 });   // 2 = beide Seiten (THREE.DoubleSide)
    mischung(m, false, false, true);   // normal überdecken: dunkel = dunkle Fäden vor dem Gas, hell = zart grau
    return m;
  }
  function stromMaterial(P, hell) {
    const m = new T.ShaderMaterial({ uniforms: { uZiel: { value: new T.Vector3(...F.ZIEL) }, uAufl: { value: new T.Vector2(1, 1) }, uPixel: { value: 1 }, uStrom: { value: 0 }, uBewegt: { value: 1 }, uPuls: { value: C(P.puls) }, uHell: { value: hell ? 1 : 0 } },
      vertexShader: STROM_VS, fragmentShader: STROM_FS, transparent: true, depthWrite: false, depthTest: false, side: 2 });
    mischung(m, false, !hell, hell);   // dunkel: leuchten (addieren) · hell: deckend dunkel
    return m;
  }
  // Signale: der helle Kopf jedes Pulses als Lichtpunkt auf dem Bogen (A → Kontrollpunkt → B). Bei „Bewegung
  // reduzieren“ gibt es keine (die Bahn leuchtet dann ruhig, ohne Lauflicht).
  const SIGNAL_VS = `
    attribute vec3 aA; attribute vec3 aK; attribute vec3 aB; attribute float aSaat; attribute float aZug; attribute vec3 aFarbe; attribute float aSeit; attribute float aBis;
    uniform float uStrom; uniform float uPixel; uniform float uBewegt;
    varying vec3 vFarbe; varying float vAlpha; varying float vDreh;
    ${PULS_GLSL}
    void main() {
      vDreh = 0.0;
      float kopf = uBewegt > 0.5 ? pulsKopf(uStrom, aSaat, aZug) : -9.0;
      float t = clamp(aZug > 0.5 ? 1.0 - kopf : kopf, 0.0, 1.0);
      float u = 1.0 - t;
      vec3 p = u * u * aA + 2.0 * u * t * aK + t * t * aB;
      vec4 mv = modelViewMatrix * vec4(p, 1.0);
      gl_Position = projectionMatrix * mv;
      gl_PointSize = 10.0 * uPixel;
      vFarbe = aFarbe;
      vAlpha = (kopf < -5.0 || kopf < 0.0 || kopf > 1.0) ? 0.0 : stromStaerke(aSeit, aBis, uStrom, uBewegt) * smoothstep(0.0, 0.08, kopf) * (1.0 - smoothstep(0.92, 1.0, kopf));
    }`;

  function punktMaterial(tex, { welt = false, mal = false, additiv = true, tiefe = false, funkeln = 0, minPx = 0.5, maxPx = 512, drehen = false, normal = false } = {}) {
    const m = new T.ShaderMaterial({
      uniforms: {
        uZeit: { value: 0 }, uProj: { value: 500 }, uPixel: { value: 1 }, uWelt: { value: welt ? 1 : 0 }, uFunkeln: { value: funkeln }, uTiefe: { value: tiefe === 3 ? 3 : tiefe === 2 ? 2 : tiefe ? 1 : 0 },
        uZiel: { value: new T.Vector3(...F.ZIEL) }, uSkala: { value: 1 }, uMinPx: { value: minPx }, uMaxPx: { value: maxPx },
        uTex: { value: tex }, uMal: { value: mal ? 1 : 0 }, uDrehen: { value: drehen ? 1 : 0 }
      },
      vertexShader: PUNKT_VS, fragmentShader: PUNKT_FS, transparent: true, depthWrite: false, depthTest: false
    });
    mischung(m, mal, additiv, normal);
    return m;
  }
  /** additiv (dunkel) · multiplizieren (hell) · normal (Staubbahnen, Punkte im hellen Thema) */
  function mischung(m, mal, additiv, normal) {
    if (normal) { m.blending = T.NormalBlending; m.uniforms.uMal && (m.uniforms.uMal.value = 0); return; }
    if (mal) {
      m.blending = T.CustomBlending; m.blendEquation = T.AddEquation; m.blendSrc = T.ZeroFactor; m.blendDst = T.SrcColorFactor;
      m.blendSrcAlpha = T.ZeroFactor; m.blendDstAlpha = T.OneFactor;
    } else m.blending = additiv ? T.AdditiveBlending : T.NormalBlending;
  }

  function punkteGeo(n) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('aFarbe', new T.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('aGroesse', new T.BufferAttribute(new Float32Array(n), 1));
    g.setAttribute('aAlpha', new T.BufferAttribute(new Float32Array(n), 1));
    g.setAttribute('aPhase', new T.BufferAttribute(new Float32Array(n), 1));
    g.boundingSphere = new T.Sphere(new T.Vector3(...F.ZIEL), 12);
    return g;
  }

  // ---------- Geräteklasse und Teilchen (einmal je Stufe berechnet) ----------
  const handy = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) || Math.min(screen.width || 9999, innerWidth) < 700;
  const schwach = handy || (navigator.hardwareConcurrency || 4) <= 4;
  const MENGEN = schwach ? { gas: 1700, korn: 5000, staub: 2200, sterne: 700 } : { gas: 3000, korn: 8500, staub: 3600, sterne: 1400 };
  let TEILCHEN = null;
  function teilchen() { if (!TEILCHEN) TEILCHEN = F.teilchen({ ...MENGEN, saat: 7 }); return TEILCHEN; }

  /** Farbe des Gases: zur linken Außenseite Petrol, zur rechten Terrakotta, um MO violett – weicher Übergang */
  function gasFarbe(P, x, y, z, ziel) {
    const seite = x < 0 ? C(P.links) : C(P.rechts);
    const quer = Math.min(1, Math.abs(x) / 0.42);
    const mo = Math.exp(-((x - F.MO[0]) ** 2 + ((y - F.MO[1]) * 1.2) ** 2 + ((z - F.MO[2]) * 0.8) ** 2) / 0.12);
    const st = P.violett, r = Math.min(0.999, Math.hypot(x, y - F.MO[1], z) / 0.9) * (st.length - 1), i = Math.floor(r);
    const violett = C(st[i]).lerp(C(st[i + 1]), r - i);
    ziel.copy(violett).lerp(seite, Math.min(1, 0.25 + quer * 0.9) * (1 - mo * 0.85));
    return ziel;
  }

  // ---------- Ansicht (je Ort eine, bleibt über Neuzeichnen hinweg bestehen) ----------
  function ansichtAnlegen(ort) {
    const el = document.createElement('div');
    el.className = 'gh3';
    el.dataset.ort = ort;
    el.innerHTML = `<canvas class="gh3-canvas" aria-hidden="true"></canvas><div class="gh3-ebene" aria-hidden="true"></div>
      <div class="gh-mo gh3-mo"${ort === 'buehne' ? ' id="moKern"' : ''} role="img" aria-label="MO, der violette Kern der Wolke – verteilt die Aufträge"><span>MO</span></div>
      <div class="gh3-fokus" aria-hidden="true" hidden></div>`;
    const canvas = el.querySelector('canvas');
    const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance', premultipliedAlpha: true });
    if (!renderer.getContext()) throw new Error('kein WebGL-Kontext');
    renderer.outputColorSpace = T.LinearSRGBColorSpace;   // Farben wie angegeben, kein Umrechnen
    renderer.toneMapping = T.NoToneMapping;
    canvas.addEventListener('webglcontextlost', (ev) => { ev.preventDefault(); scheitern('WebGL-Kontext verloren'); });
    const scene = new T.Scene();
    const camera = new T.PerspectiveCamera(38, 1, 0.05, 60);
    const v = {
      ort, el, canvas, renderer, scene, camera, ebene: el.querySelector('.gh3-ebene'), moEl: el.querySelector('.gh3-mo'), fokusEl: el.querySelector('.gh3-fokus'),
      blick: { theta: 0, phi: 0.62, zoom: 1 }, soll: null, ziel: new T.Vector3(...F.ZIEL), dreh: { an: !bewegungAus.matches, ruhe: 0, tempo: 0 },
      w: 0, h: 0, pixel: Math.min(2, window.devicePixelRatio || 1), stufe: 0, daten: null, thema: '', strukturSchl: '', statusSchl: '',
      haufen: [], punkte: [], namen: new Map(), lagen: new Map(), fokus: '', hervor: '', schwebt: '', sperren: [], neu: true, sichtbar: true,
      mess: { bilder: 0, start: performance.now(), fps: 0, ms: 0, msSumme: 0, langsam: 0, verlauf: [] }, objekte: {}
    };
    bedienungAnhaengen(v);
    ansichten.set(ort, v);
    return v;
  }

  function nebelBauen(v, P, hell) {
    const o = v.objekte;
    for (const k of ['sterne', 'gas', 'staub', 'korn']) if (o[k]) { v.scene.remove(o[k]); o[k].geometry.dispose(); o[k].material.dispose(); o[k] = null; }
    const tx = texturen(), TT = teilchen(), c = new T.Color(), rnd = F.zufall(99);
    // Hintergrundsterne (nur dunkel)
    if (!hell) {
      const n = MENGEN.sterne, g = punkteGeo(n), a = g.attributes;
      for (let i = 0; i < n; i++) {
        const r = 7 + rnd() * 6, t = rnd() * 6.283, f = Math.acos(2 * rnd() - 1);
        a.position.setXYZ(i, F.ZIEL[0] + r * Math.sin(f) * Math.cos(t), F.ZIEL[1] + r * Math.cos(f), F.ZIEL[2] + r * Math.sin(f) * Math.sin(t));
        c.set(P.sterne); a.aFarbe.setXYZ(i, c.r, c.g, c.b); a.aGroesse.setX(i, 0.9 + rnd() ** 3 * 1.8); a.aAlpha.setX(i, 0.25 + rnd() * 0.5); a.aPhase.setX(i, rnd());
      }
      o.sterne = new T.Points(g, punktMaterial(tx.punkt, { funkeln: 1, maxPx: 4 }));
      o.sterne.renderOrder = 0; v.scene.add(o.sterne);
    }
    // Gasschwaden – große, weiche Flocken
    {
      const L = TT.gas, n = L.length / 4, g = punkteGeo(n), a = g.attributes;
      for (let i = 0; i < n; i++) {
        const x = L[i * 4], y = L[i * 4 + 1], z = L[i * 4 + 2], d = L[i * 4 + 3];
        a.position.setXYZ(i, x, y, z);
        gasFarbe(P, x, y, z, c);
        const teil = F.koerper(x, y, z).teil;
        if (teil === 'stamm') c.lerp(C(P.violett[1]), 0.5);
        a.aFarbe.setXYZ(i, c.r, c.g, c.b);
        a.aGroesse.setX(i, 0.07 + rnd() * 0.09); a.aAlpha.setX(i, P.gasAlpha * (0.4 + 0.8 * d) * (teil === 'stamm' ? 1.8 : teil === 'klein' ? 1.3 : 1)); a.aPhase.setX(i, rnd());
      }
      o.gas = new T.Points(g, punktMaterial(tx.gas, { welt: true, mal: hell, drehen: true, maxPx: 360, tiefe: hell ? 3 : 2 }));   // hell: hintere Hälfte weniger abgeschwächt (sonst blass)
      o.gas.renderOrder = 1; v.scene.add(o.gas);
    }
    // Dunkle (hell: helle) Staubbahnen in den Furchen – folgen den Windungen
    {
      const L = TT.staub, n = L.length / 4, g = punkteGeo(n), a = g.attributes;
      c.set(P.staub);
      for (let i = 0; i < n; i++) {
        a.position.setXYZ(i, L[i * 4], L[i * 4 + 1], L[i * 4 + 2]); a.aFarbe.setXYZ(i, c.r, c.g, c.b);
        a.aGroesse.setX(i, 0.028 + rnd() * 0.022); a.aAlpha.setX(i, P.staubAlpha * (0.6 + 0.4 * L[i * 4 + 3])); a.aPhase.setX(i, rnd());
      }
      o.staub = new T.Points(g, punktMaterial(tx.gas, { welt: true, normal: true, maxPx: 120, tiefe: 2 }));
      o.staub.renderOrder = 2; v.scene.add(o.staub);
    }
    // Sternenstaub – funkelnde Körnchen
    {
      const L = TT.korn, n = L.length / 4, g = punkteGeo(n), a = g.attributes, w = new T.Color('#ffffff'), s = new T.Color('#10131c');
      for (let i = 0; i < n; i++) {
        const x = L[i * 4], y = L[i * 4 + 1], z = L[i * 4 + 2];
        a.position.setXYZ(i, x, y, z);
        gasFarbe(P, x, y, z, c); if (hell) c.lerp(s, 0.35); else c.lerp(w, 0.45);
        a.aFarbe.setXYZ(i, c.r, c.g, c.b);
        a.aGroesse.setX(i, 0.8 + rnd() ** 4 * 2.2); a.aAlpha.setX(i, P.kornAlpha * (0.35 + 0.65 * rnd())); a.aPhase.setX(i, rnd());
      }
      o.korn = new T.Points(g, punktMaterial(tx.punkt, { funkeln: bewegungAus.matches ? 0 : 1, normal: hell, maxPx: 6, tiefe: 2 }));
      o.korn.renderOrder = 3; v.scene.add(o.korn);
    }
    stufeAnwenden(v);
  }

  /** Haufen, Agenten, Fasern – nur neu, wenn sich Bereiche oder Agenten ändern; Status ändert nur Farben/Helligkeit */
  function strukturBauen(v, P, hell) {
    const o = v.objekte;
    for (const k of ['linien', 'glanz', 'agenten', 'moPunkt', 'strom', 'signale']) if (o[k]) { v.scene.remove(o[k]); o[k].geometry.dispose(); o[k].material.dispose(); o[k] = null; }
    const d = v.daten;
    const h = F.haufen(d.bereiche, window.GehirnKonfig);
    const netz = F.netz(h);
    v.haufen = h.haufen; v.punkte = h.punkte; v.netz = netz;
    v.haufenNach = new Map(h.haufen.map((x) => [x.id, x]));
    const tx = texturen();
    // Fasern (je Kante ein Bogen aus Abschnitten, als Bänder) – in Ruhe nur feine, dunkle Fäden
    const TEILE = 8, kanten = netz.kanten, abschnitte = [];
    const c = new T.Color(), mo = F.MO, ruhe = new T.Color(P.faserRuhe);
    kanten.forEach((k) => {
      const A = k.a < 0 ? mo : h.punkte[k.a].p, B = h.punkte[k.b].p;
      const K = F.bogen(A, B, k.art);
      const seite = h.punkte[k.b].seite;
      // dunkel: fast schwarze Fäden, die sich nur vor dem leuchtenden Gas abzeichnen (sie fügen kein Licht hinzu);
      // hell: zartgrau mit einem Hauch der Hälftenfarbe
      c.copy(ruhe); if (hell) c.lerp(C(k.art === 'bruecke' || k.art === 'mo' ? P.faser : seite === 'links' ? P.glowLinks : P.glowRechts), 0.18);
      const alpha = P.ruheAlpha[k.stufe] ?? P.ruheAlpha[2];
      // MO-Fasern treten aus dem violetten Schein hervor (nahe MO blasser) – kein Knäuel um den Kern
      for (let s = 0; s < TEILE; s++) {
        const t = (s + 0.5) / TEILE, aus = k.art === 'mo' ? 0.2 + 0.8 * Math.min(1, Math.max(0, (t - 0.1) / 0.4)) : 1;
        abschnitte.push({ a: F.kurve(A, K, B, s / TEILE), b: F.kurve(A, K, B, (s + 1) / TEILE), farbe: c.clone(), alpha: alpha * aus, stufe: k.stufe });
      }
    });
    v.strom = new Map();   // neue Anordnung: Kanten-Nummern gelten nicht mehr
    o.linien = new T.Mesh(baenderGeo(abschnitte), baenderMaterial(hell));
    o.linien.renderOrder = 4; v.scene.add(o.linien);
    // Glanz je Haufen (Weltgröße)
    {
      const gg = punkteGeo(h.haufen.length);
      o.glanz = new T.Points(gg, punktMaterial(tx.leucht, { welt: true, mal: hell, tiefe: true, maxPx: 220 }));
      o.glanz.renderOrder = 5; v.scene.add(o.glanz);
    }
    // Agenten: jeder ein Lichtpunkt
    {
      const ag = punkteGeo(h.punkte.length);
      h.punkte.forEach((p, i) => { ag.attributes.position.setXYZ(i, p.p[0], p.p[1], p.p[2]); ag.attributes.aPhase.setX(i, F.streuwert(p.id)); });
      o.agenten = new T.Points(ag, punktMaterial(tx.punkt, { tiefe: true, normal: hell, maxPx: 14, minPx: 1 }));
      o.agenten.renderOrder = 6; v.scene.add(o.agenten);
    }
    // MO: Halo und Kern
    {
      const mg = punkteGeo(2), a = mg.attributes;
      a.position.setXYZ(0, ...F.MO); a.position.setXYZ(1, ...F.MO);
      c.set(P.halo); a.aFarbe.setXYZ(0, c.r, c.g, c.b); a.aGroesse.setX(0, 0.48); a.aAlpha.setX(0, hell ? 0.55 : 0.55);
      c.set(P.kern); a.aFarbe.setXYZ(1, c.r, c.g, c.b); a.aGroesse.setX(1, 0.2); a.aAlpha.setX(1, hell ? 0.7 : 0.95);
      o.moPunkt = new T.Points(mg, punktMaterial(tx.leucht, { welt: true, mal: hell, maxPx: 600 }));
      o.moPunkt.renderOrder = 8; v.scene.add(o.moPunkt);
    }
    namenBauen(v);
  }

  /** Status: Helligkeit/Größe der Haufen und Agenten, aktive Fasern, Signale, Brücke */
  function statusAnwenden(v, P, hell) {
    const o = v.objekte, d = v.daten;
    const bereich = new Map(d.bereiche.map((b) => [b.id, b]));
    const irgendwerAktiv = d.bereiche.some((b) => b.aktiv > 0);
    const c = new T.Color(), w = new T.Color(P.aktiv);
    // Glanz
    const ga = o.glanz.geometry.attributes;
    v.haufen.forEach((x, i) => {
      const b = bereich.get(x.id); const aktiv = b && b.aktiv > 0;
      ga.position.setXYZ(i, ...x.p);
      c.set(b && (b.misch || b.offen) ? P.glowMitte : x.seite === 'links' ? P.glowLinks : P.glowRechts);
      ga.aFarbe.setXYZ(i, c.r, c.g, c.b);
      ga.aGroesse.setX(i, x.r * (aktiv ? (hell ? 5 : 4.4) : 2.8));
      // ruhige Haufen bei laufender Arbeit 50 % gedimmt, aktive heller und größer (Glanz bewusst mäßig: die Lichtpunkte darin brauchen 3:1)
      ga.aAlpha.setX(i, 0.3 * (aktiv ? (hell ? 2.8 : 2) : irgendwerAktiv ? (hell ? 0.3 : 0.5) : 1));
      ga.aPhase.setX(i, F.streuwert(x.id));
    });
    for (const k of ['position', 'aFarbe', 'aGroesse', 'aAlpha', 'aPhase']) ga[k].needsUpdate = true;
    // Agenten
    const aa = o.agenten.geometry.attributes;
    v.punkte.forEach((p, i) => {
      const b = bereich.get(p.bereich);
      const ag = b && (b.agenten.find((x) => x.id === p.id) || b.agenten.flatMap((x) => x.unterListe || []).find((x) => x.id === p.id));
      const status = ag ? ag.status : 'bereit';
      p.status = status;
      const arbeitet = status === 'arbeitet', aktiv = b && b.aktiv > 0;
      c.set(p.seite === 'links' ? P.glowLinks : P.glowRechts).lerp(new T.Color(P.agent), hell ? 0.55 : 0.6);
      if (arbeitet) c.copy(w);
      aa.aFarbe.setXYZ(i, c.r, c.g, c.b);
      const basis = p.art === 'leitung' ? 5.6 : p.art === 'spezialist' ? 4.6 : 3.4;
      aa.aGroesse.setX(i, basis * (arbeitet ? 1.6 : aktiv ? 1.15 : 1));
      aa.aAlpha.setX(i, aktiv || !irgendwerAktiv ? 1 : 0.6);
    });
    for (const k of ['aFarbe', 'aGroesse', 'aAlpha']) aa[k].needsUpdate = true;
    // Synapsen-Strom: nur Bahnen arbeitender Agenten und Bereiche (GehirnForm3D.strom), mit sanftem Ein- und Ausklingen
    stromSetzen(v, F.strom({ punkte: v.punkte, haufen: v.haufen }, v.netz, d));
    stromBauen(v, P, hell);
    v.statusText = d.bereiche.filter((b) => b.aktiv > 0).map((b) => b.id).join(',');
    namenStatus(v);
  }

  const stromZeit = () => (performance.now() - startZeit) / 1000;
  /**
   * Strom-Zustand fortschreiben: neue Bahnen bekommen „seit“ (Einblenden 0,6 s), nicht mehr aktive „bis“ (Ausklingen
   * 1,8 s) und verschwinden danach. Bei „Bewegung reduzieren“ sofort an bzw. aus.
   */
  function stromSetzen(v, s) {
    const jetzt = stromZeit(), still = bewegungAus.matches;
    const soll = new Map();
    for (const e of s.kanten) soll.set('k' + e, { art: 'kante', e, grund: s.grund.get(e) });
    for (const [a, b] of s.boegen) soll.set('b' + a + '|' + b, { art: 'bogen', a, b, grund: 'team' });
    const alt = v.strom || new Map();
    const neu = new Map();
    for (const [k, x] of soll) {
      const vorher = alt.get(k);
      const laeuft = vorher && vorher.bis > 1e8;
      neu.set(k, { ...x, seit: still ? -100 : laeuft ? vorher.seit : jetzt - (vorher ? 0.3 : 0), bis: 1e9 });
    }
    if (!still) for (const [k, x] of alt) if (!neu.has(k) && (x.bis > 1e8 || jetzt - x.bis < 1.9)) neu.set(k, { ...x, bis: x.bis > 1e8 ? jetzt : x.bis });
    v.strom = neu;
    v.stromBereiche = s.bereiche;
    clearTimeout(v.stromAufraeumen);
    if ([...neu.values()].some((x) => x.bis < 1e8)) v.stromAufraeumen = setTimeout(() => { if (!v.daten || !v.thema) return; stromSetzen(v, { kanten: [...v.strom.values()].filter((x) => x.art === 'kante' && x.bis > 1e8).map((x) => x.e), grund: new Map([...v.strom.values()].filter((x) => x.art === 'kante').map((x) => [x.e, x.grund])), boegen: [...v.strom.values()].filter((x) => x.art === 'bogen' && x.bis > 1e8).map((x) => [x.a, x.b]), bereiche: v.stromBereiche }); stromBauen(v, PALETTE[v.thema], v.thema === 'hell'); v.bedarf = true; }, 2000);
  }

  /** Netz der aktiven Bahnen (Bänder) und ihrer Pulsköpfe (Signale) – klein, nur das wird animiert */
  function stromBauen(v, P, hell) {
    const o = v.objekte;
    for (const k of ['strom', 'signale']) if (o[k]) { v.scene.remove(o[k]); o[k].geometry.dispose(); o[k].material.dispose(); o[k] = null; }
    v.teamBogen = [];
    if (!v.strom || !v.strom.size) return;
    const abschnitte = [], signale = [];
    const farbe = (seite, art) => C(art === 'bruecke' || art === 'mo' || art === 'team' || art === 'sitzung' ? P.stromMitte : seite === 'links' ? P.stromLinks : P.stromRechts);
    const bahn = (A, K, B, teile, f, saat, x) => {
      for (let s = 0; s < teile; s++) abschnitte.push({ a: F.kurve(A, K, B, s / teile), b: F.kurve(A, K, B, (s + 1) / teile), t0: s / teile, t1: (s + 1) / teile, farbe: f, saat, seit: x.seit, bis: x.bis });
      if (signale.length < 1600) for (let zug = 0; zug < 2; zug++) signale.push([A, K, B, saat, zug, f, x.seit, x.bis]);
    };
    for (const [schl, x] of v.strom) {
      const saat = F.streuwert(schl);
      if (x.art === 'kante') {
        const k = v.netz.kanten[x.e]; if (!k) continue;
        const A = k.a < 0 ? F.MO : v.punkte[k.a].p, B = v.punkte[k.b].p;
        bahn(A, F.bogen(A, B, k.art), B, k.art === 'fein' ? 6 : 12, farbe(v.punkte[k.b].seite, k.art === 'mo' ? 'mo' : k.art), saat, x);
      } else {
        const ha = v.haufenNach.get(x.a), hb = v.haufenNach.get(x.b);
        if (!ha || !hb) continue;
        const K = F.bogen(ha.p, hb.p, 'team');
        if (x.bis > 1e8) v.teamBogen.push([ha.p, K, hb.p]);
        bahn(ha.p, K, hb.p, 20, farbe('', 'team'), saat, x);
      }
    }
    o.strom = new T.Mesh(baenderGeo(abschnitte, true), stromMaterial(P, hell));
    o.strom.renderOrder = 7; v.scene.add(o.strom);
    // Pulsköpfe
    const n = signale.length, g = new T.BufferGeometry();
    const A = new Float32Array(n * 3), K = new Float32Array(n * 3), B = new Float32Array(n * 3), sa = new Float32Array(n), zu = new Float32Array(n), fa = new Float32Array(n * 3), se = new Float32Array(n), bi = new Float32Array(n), pos = new Float32Array(n * 3);
    const w = C(P.puls);
    signale.forEach(([a, k, b, saat, zug, f, seit, bis], i) => {
      A.set(a, i * 3); K.set(k, i * 3); B.set(b, i * 3); pos.set(a, i * 3); sa[i] = saat; zu[i] = zug; se[i] = seit; bi[i] = bis;
      const c = hell ? f.clone().lerp(w, 0.5) : f.clone().lerp(w, 0.7); fa.set([c.r, c.g, c.b], i * 3);
    });
    g.setAttribute('position', new T.BufferAttribute(pos, 3));
    for (const [nm, arr, k] of [['aA', A, 3], ['aK', K, 3], ['aB', B, 3], ['aSaat', sa, 1], ['aZug', zu, 1], ['aFarbe', fa, 3], ['aSeit', se, 1], ['aBis', bi, 1]]) g.setAttribute(nm, new T.BufferAttribute(arr, k));
    g.boundingSphere = new T.Sphere(new T.Vector3(...F.ZIEL), 12);
    const m = new T.ShaderMaterial({ uniforms: { uStrom: { value: 0 }, uPixel: { value: v.pixel }, uBewegt: { value: bewegungAus.matches ? 0 : 1 }, uTex: { value: texturen().leucht }, uMal: { value: 0 }, uDrehen: { value: 0 } },
      vertexShader: SIGNAL_VS, fragmentShader: PUNKT_FS, transparent: true, depthWrite: false, depthTest: false });
    mischung(m, false, !hell, hell);
    o.signale = new T.Points(g, m);
    o.signale.renderOrder = 9; v.scene.add(o.signale);
  }

  // ---------- Namen (HTML, immer zum Betrachter gewandt) ----------
  const ohneTrenn = (s) => String(s || '').replace(/­/g, '');
  function namensText(b) { const k = window.GehirnKonfig && GehirnKonfig.kurz && GehirnKonfig.kurz[b.id]; return ohneTrenn(k || b.name || b.id); }
  function namenBauen(v) {
    v.ebene.innerHTML = '';
    v.namen = new Map();
    const bereich = new Map(v.daten.bereiche.map((b) => [b.id, b]));
    for (const x of v.haufen) {
      const b = bereich.get(x.id);
      const n = document.createElement('span');
      n.className = 'gh3-name';
      n.dataset.id = x.id;
      n.dataset.seite = b.misch || b.offen ? 'mitte' : b.seite;
      n.innerHTML = `<span class="gh3-text"></span>`;
      n.firstChild.textContent = namensText(b);
      const ring = document.createElement('span');
      ring.className = 'gh3-ring'; ring.dataset.id = x.id; ring.hidden = true;
      v.ebene.appendChild(ring);
      v.ebene.appendChild(n);
      v.namen.set(x.id, { el: n, ring, w: 0, h: 0, x: 0, y: 0, l: null, sichtbar: false, aktiv: false, zahl: 0 });
    }
    v.namenMessen = true;
  }
  function namenStatus(v) {
    const bereich = new Map(v.daten.bereiche.map((b) => [b.id, b]));
    for (const [id, n] of v.namen) {
      const b = bereich.get(id); if (!b) continue;
      const aktiv = b.aktiv > 0;
      if (n.aktiv !== aktiv || n.zahl !== b.aktiv) {
        n.aktiv = aktiv; n.zahl = b.aktiv;
        n.el.classList.toggle('aktiv', aktiv);
        let z = n.el.querySelector('.gh3-zahl');
        if (aktiv) { if (!z) { z = document.createElement('b'); z.className = 'gh3-zahl'; n.el.appendChild(z); } z.textContent = b.aktiv; z.setAttribute('aria-hidden', 'true'); }
        else if (z) z.remove();
        n.ring.hidden = !aktiv;
        v.namenMessen = true;
      }
    }
  }

  // ---------- Kamera ----------
  function kameraSetzen(v) {
    const b = v.blick;
    const W = Math.max(1, v.w), H = Math.max(1, v.h);
    // Platz unten frei halten (z. B. Chat-Knopf): Ausschnitt nach oben verschieben und kleiner einpassen
    const unten = v.freiUnten || 0;
    const Hn = Math.max(120, H - unten);
    v.camera.aspect = W / H;
    v.camera.clearViewOffset();
    if (unten) v.camera.setViewOffset(W, H, 0, unten / 2, W, H);
    const vfov = v.camera.fov * Math.PI / 180;
    const hfov = 2 * Math.atan(Math.tan(vfov / 2) * W / H);
    const abst = einpassen(v, W, Hn, vfov) * b.zoom;
    v.abstand = abst;
    const st = Math.sin(b.phi);
    v.camera.position.set(v.ziel.x + abst * st * Math.sin(b.theta), v.ziel.y + abst * Math.cos(b.phi), v.ziel.z + abst * st * Math.cos(b.theta));
    v.camera.up.set(0, 1, 0);
    v.camera.lookAt(v.ziel);
    v.camera.updateProjectionMatrix();
    v.camera.updateMatrixWorld();
    v.proj = H * v.pixel / (2 * Math.tan(vfov / 2));
  }
  /**
   * Abstand der Kamera bei Zoom 1: so, dass das Gehirn die Fläche füllt (92 %) – geprüft für die Startneigung bei
   * mehreren Drehwinkeln, damit beim Eigendrehen nichts abgeschnitten wird. Je Größe einmal gerechnet.
   */
  let RAND_PUNKTE = null;
  function einpassen(v, W, H, vfov) {
    const schl = W + 'x' + H + ':' + v.camera.fov;
    if (v.passt && v.passt.schl === schl) return v.passt.d;
    if (!RAND_PUNKTE) {
      const g = teilchen().gas, n = g.length / 4, l = [];
      for (let i = 0; i < n; i += 3) if (g[i * 4 + 3] > 0.25) l.push([g[i * 4], g[i * 4 + 1], g[i * 4 + 2]]);
      RAND_PUNKTE = l;
    }
    const tanV = Math.tan(vfov / 2), tanH = tanV * W / H;
    let need = 0;
    for (const th of [0, 0.4, 0.8, 1.2, 1.57, 2.0, 2.4, 2.8, 3.14]) {
      const ph = START.phi;
      // Kamera-Achsen für Blick (th, ph) auf das Ziel
      const fw = [-Math.sin(ph) * Math.sin(th), -Math.cos(ph), -Math.sin(ph) * Math.cos(th)];
      let re = [fw[1] * 0 - fw[2] * 1, fw[2] * 0 - fw[0] * 0, fw[0] * 1 - fw[1] * 0]; const rl = Math.hypot(...re) || 1; re = re.map((x) => x / rl);
      const up = [re[1] * fw[2] - re[2] * fw[1], re[2] * fw[0] - re[0] * fw[2], re[0] * fw[1] - re[1] * fw[0]];
      for (const p of RAND_PUNKTE) {
        const q = [p[0] - F.ZIEL[0], p[1] - F.ZIEL[1], p[2] - F.ZIEL[2]];
        const x = q[0] * re[0] + q[1] * re[1] + q[2] * re[2], y = q[0] * up[0] + q[1] * up[1] + q[2] * up[2], z = q[0] * fw[0] + q[1] * fw[1] + q[2] * fw[2];
        // nötiger Abstand d, damit |x| ≤ 0,92·(d+z)·tanH und |y| ≤ 0,92·(d+z)·tanV
        need = Math.max(need, Math.abs(x) / (0.92 * tanH) - z, Math.abs(y) / (0.92 * tanV) - z);
      }
    }
    v.passt = { schl, d: need };
    return need;
  }
  const START = { theta: 0, phi: 0.62, zoom: 1 };
  const ANSICHTEN = { start: START, oben: { theta: 0, phi: 0.02, zoom: 1 }, schraeg: { theta: 0.55, phi: 0.95, zoom: 1 }, seite: { theta: -Math.PI / 2, phi: Math.PI / 2, zoom: 1 }, vorn: { theta: Math.PI, phi: Math.PI / 2 - 0.05, zoom: 1 } };

  // ---------- Bedienung: Ziehen, Zoomen, Tippen, Doppeltipp ----------
  function bedienungAnhaengen(v) {
    const el = v.el;
    const zeiger = new Map();
    let start = null, pinch = null, letzterTipp = { t: 0, x: 0, y: 0 };
    const beruehrt = () => { v.dreh.ruhe = performance.now(); v.dreh.tempo = 0; v.soll = null; v.bedarf = true; };
    el.addEventListener('pointerdown', (ev) => {
      if (ev.button > 0) return;
      zeiger.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      try { el.setPointerCapture(ev.pointerId); } catch (e) { /* egal */ }
      beruehrt();
      if (zeiger.size === 1) start = { x: ev.clientX, y: ev.clientY, t: performance.now(), bewegt: false };
      if (zeiger.size === 2) { const [a, b] = [...zeiger.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), zoom: v.blick.zoom }; if (start) start.bewegt = true; }
    });
    el.addEventListener('pointermove', (ev) => {
      if (!zeiger.has(ev.pointerId)) { if (ev.pointerType === 'mouse') schweben(v, ev); return; }
      const alt = zeiger.get(ev.pointerId);
      zeiger.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      beruehrt();
      if (zeiger.size >= 2 && pinch) {
        const [a, b] = [...zeiger.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (d > 10) v.blick.zoom = grenzeZoom(pinch.zoom * pinch.d / d);
        return;
      }
      if (!start) return;
      if (!start.bewegt && Math.hypot(ev.clientX - start.x, ev.clientY - start.y) > 6) start.bewegt = true;
      if (start.bewegt) {
        v.blick.theta -= (ev.clientX - alt.x) * 0.0085;
        v.blick.phi = Math.max(0.02, Math.min(Math.PI - 0.02, v.blick.phi - (ev.clientY - alt.y) * 0.0085));
      }
    });
    const ende = (ev) => {
      if (!zeiger.has(ev.pointerId)) return;
      zeiger.delete(ev.pointerId);
      beruehrt();
      if (zeiger.size < 2) pinch = null;
      if (zeiger.size || !start) return;
      const s = start; start = null;
      if (s.bewegt || ev.type === 'pointercancel') return;
      // Doppeltipp auf freie Fläche: Ansicht zurücksetzen
      const jetzt = ev.timeStamp || performance.now();   // Zeit des Ereignisses selbst (nicht der Verarbeitung)
      const id = treffer(v, ev.clientX, ev.clientY);
      if (!id && jetzt - letzterTipp.t < 400 && Math.hypot(ev.clientX - letzterTipp.x, ev.clientY - letzterTipp.y) < 30) { zuruecksetzen(v); letzterTipp.t = 0; return; }
      letzterTipp = { t: jetzt, x: ev.clientX, y: ev.clientY };
      if (id) waehlen(v, id);
    };
    el.addEventListener('pointerup', ende);
    el.addEventListener('pointercancel', ende);
    el.addEventListener('pointerleave', (ev) => { if (ev.pointerType === 'mouse' && !zeiger.size) schweben(v, null); });
    el.addEventListener('wheel', (ev) => {
      ev.preventDefault();
      beruehrt();
      v.blick.zoom = grenzeZoom(v.blick.zoom * Math.exp(ev.deltaY * (ev.deltaMode === 1 ? 0.05 : 0.0016)));
    }, { passive: false });
    el.addEventListener('dblclick', (ev) => { if (!treffer(v, ev.clientX, ev.clientY)) zuruecksetzen(v); });
    el.addEventListener('contextmenu', (ev) => ev.preventDefault());
  }
  const grenzeZoom = (z) => Math.max(0.42, Math.min(2.2, z));
  function zuruecksetzen(v) { v.soll = { ...START }; v.dreh.ruhe = performance.now(); v.bedarf = true; }

  /** Haufen oder Name unter einem Punkt (Bildschirm) – Tippflächen mindestens 44 px */
  function treffer(v, cx, cy) {
    const r = v.el.getBoundingClientRect();
    const x = cx - r.left, y = cy - r.top;
    let best = '', bd = Infinity;
    for (const [id, n] of v.namen) {
      if (!n.sichtbar || !n.l) continue;
      const l = n.l, w = l.r - l.l, h = l.b - l.t;
      const ex = Math.max(0, (44 - w) / 2), ey = Math.max(0, (44 - h) / 2);
      if (x >= l.l - ex && x <= l.r + ex && y >= l.t - ey && y <= l.b + ey) { const d = Math.hypot(x - (l.l + l.r) / 2, y - (l.t + l.b) / 2) * 0.5; if (d < bd) { bd = d; best = id; } }
    }
    for (const [id, n] of v.namen) {
      if (!n.vorn) continue;
      const d = Math.hypot(x - n.x, y - n.y);
      if (d <= Math.max(22, n.rPx + 6) && d < bd) { bd = d; best = id; }
    }
    return best;
  }
  function waehlen(v, id) {
    const k = document.querySelector(`.gh-flaeche[data-ort="${v.ort}"] .gh-ziel[data-id="${CSS.escape(id)}"]`);
    if (k) k.click();
  }
  function schweben(v, ev) {
    const id = ev ? treffer(v, ev.clientX, ev.clientY) : '';
    if (id === v.schwebt) return;
    v.schwebt = id;
    v.el.style.cursor = id ? 'pointer' : 'grab';
    for (const [k, n] of v.namen) n.el.classList.toggle('schwebt', k === id);
  }

  // ---------- Je Bild ----------
  const vek = () => new T.Vector3();
  const tmp = vek(), tmp2 = vek();
  function projiziere(v, p) {
    tmp.set(p[0], p[1], p[2]).project(v.camera);
    return { x: (tmp.x + 1) / 2 * v.w, y: (1 - tmp.y) / 2 * v.h, z: tmp.z };
  }
  function namenAktualisieren(v) {
    if (v.namenMessen) {
      for (const n of v.namen.values()) { n.w = n.el.offsetWidth; n.h = n.el.offsetHeight; }
      v.namenMessen = false;
    }
    const zuKamera = tmp2.copy(v.camera.position).sub(v.ziel).normalize();
    const kand = [];
    const pxJeEinheit = v.proj / v.pixel / v.abstand;
    for (const x of v.haufen) {
      const n = v.namen.get(x.id);
      const q = projiziere(v, x.p);
      const r = [x.p[0] - v.ziel.x, x.p[1] - v.ziel.y, x.p[2] - v.ziel.z], rl = Math.hypot(...r) || 1;
      const vorn = (r[0] * zuKamera.x + r[1] * zuKamera.y + r[2] * zuKamera.z) / rl;
      n.x = q.x; n.y = q.y; n.vorn = vorn > -0.18 && q.z < 1; n.rPx = Math.max(5, x.r * pxJeEinheit * 1.2); n.blick = vorn;
      if (!optionen.namen || optionen.nurNebel) continue;
      if (vorn < -0.05 && v.fokus !== x.id && v.hervor !== x.id) continue;   // hinten: ausgeblendet
      kand.push({ id: x.id, x: q.x, y: q.y, w: n.w, h: n.h, r: n.rPx, prio: vorn + (n.aktiv ? 2 : 0) + (v.fokus === x.id ? 9 : 0) + (v.hervor === x.id ? 6 : 0) + (v.schwebt === x.id ? 4 : 0) });
    }
    const mo = projiziere(v, F.MO);
    const moR = v.moEl.offsetWidth / 2 || 18;
    const sperren = [{ l: mo.x - moR - 2, t: mo.y - moR - 2, r: mo.x + moR + 2, b: mo.y + moR + 2 }].concat(v.sperren || []);
    const gesetzt = F.namenSetzen(kand, sperren, { b: v.w, h: v.h }, v.lagen);
    v.lagen = new Map([...gesetzt].map(([id, l]) => [id, l.lage]));
    let sichtbar = 0;
    for (const [id, n] of v.namen) {
      const l = gesetzt.get(id);
      n.l = l || null;
      const an = !!l;
      if (an) { sichtbar++; const tr = `translate(${Math.round(l.l)}px,${Math.round(l.t)}px)`; if (n.tr !== tr) { n.el.style.transform = tr; n.tr = tr; } }
      if (an !== n.sichtbar) { n.el.classList.toggle('an', an); n.sichtbar = an; }
      // Ring um aktive Haufen (Form, nicht nur Farbe) – auch bei „Bewegung reduzieren“ statisch
      if (n.aktiv && !optionen.nurNebel) {
        const d = Math.round(Math.max(26, n.rPx * 2.6));
        const tr = `translate(${Math.round(n.x - d / 2)}px,${Math.round(n.y - d / 2)}px)`;
        if (n.ringTr !== tr + d) { n.ring.style.transform = tr; n.ring.style.width = n.ring.style.height = d + 'px'; n.ringTr = tr + d; }
        const zeigen = n.blick > -0.35;
        if (n.ring.hidden === zeigen) n.ring.hidden = !zeigen;
      } else if (!n.ring.hidden) n.ring.hidden = true;
    }
    v.namenSichtbar = sichtbar;
    // MO-Kern als Knopf-Bild über dem violetten Kern
    const moTr = `translate(${Math.round(mo.x - moR)}px,${Math.round(mo.y - moR)}px)`;
    if (v.moTr !== moTr) { v.moEl.style.transform = moTr; v.moTr = moTr; }
    v.moEl.hidden = optionen.nurNebel;
    // Fokusring des per Tastatur gewählten Bereichs
    const f = v.fokus && v.namen.get(v.fokus);
    if (f) {
      const d = Math.round(Math.max(44, f.rPx * 2.8));
      v.fokusEl.style.transform = `translate(${Math.round(f.x - d / 2)}px,${Math.round(f.y - d / 2)}px)`;
      v.fokusEl.style.width = v.fokusEl.style.height = d + 'px';
    }
    v.fokusEl.hidden = !f;
  }

  function sperrenMessen(v) {
    const r = v.el.getBoundingClientRect();
    v.sperren = [];
    let unten = 0;
    for (const s of document.querySelectorAll(v.sperrSel || '')) {
      if (!s.offsetParent && getComputedStyle(s).position !== 'fixed') continue;
      const st = getComputedStyle(s);
      if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) < 0.1) continue;
      const q = s.getBoundingClientRect();
      if (!q.width) continue;
      const rand = 12;   // Sicherheitsabstand um den Knopf
      const l = q.left - r.left - rand, t = q.top - r.top - rand, rr = q.right - r.left + rand, b = q.bottom - r.top + rand;
      if (rr < 0 || l > r.width || b < 0 || t > r.height) continue;
      v.sperren.push({ l, t, r: rr, b });
      if (b >= r.height - 4 && t > r.height * 0.5) unten = Math.max(unten, r.height - t);
    }
    if (Math.abs(unten - (v.freiUnten || 0)) > 2) { v.freiUnten = unten; v.bedarf = true; }
  }

  function groesse(v) {
    const halter = v.el.parentElement;
    if (!halter) return false;
    const w = Math.round(halter.clientWidth), h = Math.round(halter.clientHeight);
    if (!w || !h) return false;
    const px = Math.min(2, window.devicePixelRatio || 1) * (v.stufe >= 3 ? 0.5 : v.stufe >= 1 ? 0.75 : 1);
    const pixel = Math.max(1, Math.min(2, px));
    if (w !== v.w || h !== v.h || pixel !== v.pixel) {
      v.w = w; v.h = h; v.pixel = pixel;
      v.renderer.setPixelRatio(pixel);
      v.renderer.setSize(w, h, false);
      v.canvas.style.width = w + 'px'; v.canvas.style.height = h + 'px';
      v.bedarf = true;
    }
    return true;
  }

  function stufeAnwenden(v) {
    const o = v.objekte;
    const anteil = v.stufe >= 4 ? 0.35 : v.stufe >= 2 ? 0.6 : 1;
    for (const k of ['gas', 'korn', 'staub']) if (o[k]) o[k].geometry.setDrawRange(0, Math.floor(o[k].geometry.attributes.position.count * anteil));
    v.bedarf = true;
  }

  function uniforms(v, t) {
    const bewegt = !bewegungAus.matches;
    for (const o of Object.values(v.objekte)) {
      if (!o || !o.material || !o.material.uniforms) continue;
      const u = o.material.uniforms;
      if (u.uZeit) u.uZeit.value = bewegt ? t : 3;
      if (u.uStrom) u.uStrom.value = stromZeit();   // echte Zeit (auch in Prüfbildern), damit Ein-/Ausklingen stimmt
      if (u.uProj) u.uProj.value = v.proj;
      if (u.uPixel) u.uPixel.value = v.pixel;
      if (u.uZoom) u.uZoom.value = v.blick.zoom;
      if (u.uAufl) u.uAufl.value.set(v.w * v.pixel, v.h * v.pixel);   // Bildpunkte; Versatz = halbe Breite
      if (u.uBewegt) u.uBewegt.value = bewegt ? 1 : 0;
      if (u.uSkala) u.uSkala.value = Math.max(0.85, Math.min(1.7, 1 / Math.sqrt(v.blick.zoom)));
      if (u.uFunkeln && o !== v.objekte.gas && o !== v.objekte.agenten && o !== v.objekte.glanz && o !== v.objekte.moPunkt) u.uFunkeln.value = bewegt ? 1 : 0;
    }
    // MO atmet; hört er zu, wird der Halo heller und größer
    const mo = v.objekte.moPunkt;
    if (mo) {
      const k = v.moEl.classList;
      const hoert = k.contains('hoert'), spricht = k.contains('spricht');
      const atem = bewegt ? 1 + Math.sin(t * (spricht ? 5 : 1.1)) * (spricht ? 0.08 : 0.05) : 1;
      const a = mo.geometry.attributes;
      a.aGroesse.setX(0, 0.48 * atem * (hoert ? 1.3 : 1)); a.aAlpha.setX(0, (v.thema === 'hell' ? 0.55 : 0.55) + (hoert ? 0.25 : 0));
      a.aGroesse.setX(1, 0.2 * atem);
      a.aGroesse.needsUpdate = true; a.aAlpha.needsUpdate = true;
    }
    // Prüf-Fotos der nackten Form: nur Gas, Staub, Sterne
    for (const k of ['linien', 'glanz', 'agenten', 'signale', 'moPunkt', 'strom']) if (v.objekte[k]) v.objekte[k].visible = !optionen.nurNebel && !(optionen.ohneFasern && (k === 'linien' || k === 'strom' || k === 'signale'));
  }

  function bildZeichnen(v, t) {
    kameraSetzen(v);
    uniforms(v, t);
    const t0 = performance.now();
    v.renderer.render(v.scene, v.camera);
    v.mess.msSumme += performance.now() - t0;
    namenAktualisieren(v);
  }

  /** Ansicht in den passenden Halter hängen (nach jedem Neuzeichnen von gehirn.js) */
  function einhaengen(v) {
    const halter = document.querySelector(`.gh3-halter[data-ort="${v.ort}"]`);
    if (halter && v.el.parentElement !== halter) { halter.appendChild(v.el); v.bedarf = true; v.namenMessen = true; }
    return halter;
  }

  // Sofort nach jedem Neuzeichnen von gehirn.js wieder einhängen (vor dem nächsten Bild – kein leeres Aufblitzen)
  if (window.MutationObserver) new MutationObserver(() => { for (const v of ansichten.values()) if (!v.el.isConnected || !v.el.parentElement.isConnected || !v.el.parentElement.matches('.gh3-halter')) einhaengen(v); else if (v.el.parentElement !== document.querySelector(`.gh3-halter[data-ort="${v.ort}"]`)) einhaengen(v); })
    .observe(document.body, { childList: true, subtree: true });

  const startZeit = performance.now();
  let zaehler = 0;
  function schleife(jetzt) {
    requestAnimationFrame(schleife);
    if (fehler || !ansichten.size) return;
    zaehler++;
    for (const v of ansichten.values()) {
      try {
        const halter = einhaengen(v);
        if (!halter || document.hidden) { v.mess.bilder = 0; v.mess.start = jetzt; continue; }
        if (zaehler % 20 === 1 || v.neu) {
          v.sichtbar = !!v.el.offsetParent && (!v.el.checkVisibility || v.el.checkVisibility({ visibilityProperty: true }));
          if (v.sichtbar) { const r = v.el.getBoundingClientRect(); v.sichtbar = r.bottom > 0 && r.top < innerHeight && r.width > 0; }
          sperrenMessen(v);
          v.neu = false;
        }
        if (!v.sichtbar) { v.mess.bilder = 0; v.mess.start = jetzt; continue; }
        if (!groesse(v)) continue;
        const still = bewegungAus.matches;
        // Eigendrehen: stoppt bei Berührung, läuft nach 6 s Ruhe sanft wieder an
        if (!still && v.dreh.an && !v.soll) {
          const ruhe = (jetzt - v.dreh.ruhe) / 1000;
          v.dreh.tempo = ruhe < 6 ? 0 : Math.min(1, (ruhe - 6) / 3);
          v.blick.theta += 0.1 * v.dreh.tempo * Math.min(100, jetzt - (v.mess.letztes || jetzt)) / 1000;   // 0,1 rad/s ≈ 1 Umdrehung/Minute
        }
        if (v.soll) {   // sanft zur Zielansicht (Doppeltipp, Fokus)
          const s = v.soll, b = v.blick;
          let dt = ((s.theta - b.theta + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
          // zeitbasiert (≈ 0,6 s), unabhängig von der Bildrate
          const k = 1 - Math.exp(-Math.min(200, jetzt - (v.sollZeit || jetzt - 16)) / 140); v.sollZeit = jetzt;
          b.theta += dt * k; b.phi += (s.phi - b.phi) * k; b.zoom += (s.zoom - b.zoom) * k;
          if (Math.abs(dt) < 0.002 && Math.abs(s.phi - b.phi) < 0.002 && Math.abs(s.zoom - b.zoom) < 0.002) { b.theta = s.theta; b.phi = s.phi; b.zoom = s.zoom; v.soll = null; v.sollZeit = 0; }
          v.bedarf = true;
        }
        // Bei „Bewegung reduzieren“ nur zeichnen, wenn sich etwas ändert
        const sig = v.blick.theta.toFixed(4) + v.blick.phi.toFixed(4) + v.blick.zoom.toFixed(4) + v.w + 'x' + v.h + v.moEl.className + v.fokus + v.hervor + v.schwebt + optionen.nurNebel + optionen.namen;
        if (still && !v.bedarf && v.sig === sig) continue;
        v.sig = sig; v.bedarf = false;
        v.mess.dt = v.mess.letztes ? jetzt - v.mess.letztes : 16.7;
        v.mess.letztes = jetzt;
        bildZeichnen(v, (jetzt - startZeit) / 1000);
        messen(v, jetzt, still);
      } catch (err) { scheitern(err); return; }
    }
  }
  requestAnimationFrame(schleife);

  /** Bildrate messen; bei anhaltendem Ruckeln Pixelverhältnis und Teilchenzahl stufenweise senken */
  function messen(v, jetzt, still) {
    const m = v.mess;
    m.bilder++;
    if (jetzt - m.start < 2000) return;
    const fps = m.bilder * 1000 / (jetzt - m.start);
    m.fps = Math.round(fps * 10) / 10; m.ms = Math.round(m.msSumme / m.bilder * 100) / 100;
    m.verlauf.push(m.fps); if (m.verlauf.length > 30) m.verlauf.shift();
    m.bilder = 0; m.start = jetzt; m.msSumme = 0;
    if (still || jetzt - startZeit < 5000 || v.feste || festeStufe) return;
    if (fps < 45) { if (++m.langsam >= 2 && v.stufe < 4) { v.stufe++; m.langsam = 0; stufeAnwenden(v); } }
    else m.langsam = 0;
  }

  // ---------- Daten ----------
  /**
   * Daten einer Ansicht (aus gehirn.js): ort „team“ | „buehne“; bereiche/teams aus GehirnLogik.aufbereiten; hell;
   * sperrSel: Selektor für Elemente, die nichts verdecken darf (Chat-Knopf). Liefert false, wenn 3D nicht geht.
   */
  function setze(ort, { bereiche, teams, sitzungen, hell, sperrSel = '' }) {
    if (!verfuegbar()) return false;
    try {
      let v = ansichten.get(ort);
      if (!v) v = ansichtAnlegen(ort);
      const thema = hell ? 'hell' : 'dunkel', P = PALETTE[thema];
      v.daten = { bereiche, teams: teams || [], sitzungen: sitzungen || [] };
      v.sperrSel = sperrSel;
      const struktur = JSON.stringify(bereiche.map((b) => [b.id, b.seite, b.misch, b.offen, b.agenten.map((a) => [a.id, (a.unterListe || []).length])]));
      const status = JSON.stringify([bereiche.map((b) => [b.aktiv, b.agenten.map((a) => a.status + (a.unterListe || []).map((u) => u.status[0]).join(''))]), (teams || []).map((t) => [t.id, t.ueberBeide, t.bereiche]), (sitzungen || []).map((x) => x.bereich)]);
      if (v.thema !== thema) {
        v.thema = thema;
        v.el.dataset.thema = thema;
        v.renderer.setClearColor(0x000000, 0);
        if (hell) v.renderer.setClearColor(grundHell(), 1);
        nebelBauen(v, P, hell);
        v.strukturSchl = '';
      }
      if (v.strukturSchl !== struktur) { v.strukturSchl = struktur; strukturBauen(v, P, hell); v.statusSchl = ''; }
      if (v.statusSchl !== status) { v.statusSchl = status; statusAnwenden(v, P, hell); }
      v.bedarf = true; v.neu = true;
      requestAnimationFrame(() => einhaengen(v));
      return true;
    } catch (err) { scheitern(err); return false; }
  }
  /** Hintergrund des hellen Themas = Farbe der Schublade (deckend gerechnet), damit das Multiplizieren stimmt */
  function grundHell() {
    const s = document.getElementById('schublade');
    const m = s ? (getComputedStyle(s).backgroundColor.match(/[\d.]+/g) || []).map(Number) : [];
    if (m.length >= 3) { const a = m.length > 3 ? m[3] : 1; return new T.Color(((m[0] * a + 5 * (1 - a)) / 255), ((m[1] * a + 6 * (1 - a)) / 255), ((m[2] * a + 10 * (1 - a)) / 255)); }
    return new T.Color(0.94, 0.94, 0.95);
  }

  /** HTML für den Platz der Wolke (gehirn.js) – die Ansicht selbst hängt sich hinein */
  function halterHtml(ort, w, h) { return `<div class="gh3-halter" data-ort="${ort}" style="width:${Math.round(w)}px;height:${Math.round(h)}px"></div>`; }

  // ---------- Barrierefreiheit: Fokus aus der unsichtbaren Liste ----------
  document.addEventListener('focusin', (ev) => {
    const k = ev.target.closest && ev.target.closest('.gh3-liste .gh-ziel');
    if (!k) return;
    const f = k.closest('.gh-flaeche'), v = f && ansichten.get(f.dataset.ort);
    if (!v) return;
    v.fokus = k.dataset.id; v.bedarf = true;
    // liegt der Bereich hinten, dreht die Wolke ihn sanft nach vorn
    const x = v.haufenNach && v.haufenNach.get(v.fokus);
    const n = v.namen.get(v.fokus);
    if (x && n && n.blick < 0.15) {
      const r = [x.p[0] - v.ziel.x, x.p[2] - v.ziel.z];
      v.soll = { theta: Math.atan2(r[0], r[1]), phi: Math.min(1.1, Math.max(0.5, v.blick.phi)), zoom: v.blick.zoom };
    }
    v.dreh.ruhe = performance.now();
  });
  document.addEventListener('focusout', (ev) => {
    const k = ev.target.closest && ev.target.closest('.gh3-liste .gh-ziel');
    if (!k) return;
    const f = k.closest('.gh-flaeche'), v = f && ansichten.get(f.dataset.ort);
    if (v && v.fokus === k.dataset.id) { v.fokus = ''; v.bedarf = true; }
  });

  function ansichtVon(ort) { return ansichten.get(ort) || null; }

  return {
    verfuegbar, setze, halterHtml, optionen, PALETTE,
    get fehler() { return fehler; },
    /** Bereich hervorheben (z. B. aus der Liste „Aktiv jetzt“) */
    hervorheben(ort, id) { const v = ansichten.get(ort); if (v) { v.hervor = id || ''; v.bedarf = true; } },
    /** Für Prüfungen und Fotos: feste Blickwinkel (start, oben, schraeg, seite, vorn), sofort */
    ansicht(ort, name, zoom) {
      const v = ansichten.get(ort); if (!v) return false;
      Object.assign(v.blick, ANSICHTEN[name] || START); if (zoom) v.blick.zoom = zoom;
      v.soll = null; v.dreh.ruhe = performance.now() + 3600e3; v.bedarf = true; return true;
    },
    eigendrehen(ort, an) { const v = ansichten.get(ort); if (v) { v.dreh.ruhe = an ? performance.now() - 9000 : performance.now() + 3600e3; } },
    /** Für Prüfungen: Zustand einer Ansicht (Kamera, Namen, Bildrate) */
    zustand(ort) {
      const v = ansichten.get(ort); if (!v) return null;
      const namen = [...v.namen].map(([id, n]) => ({ id, sichtbar: n.sichtbar, l: n.l && { l: Math.round(n.l.l), t: Math.round(n.l.t), r: Math.round(n.l.r), b: Math.round(n.l.b) }, x: Math.round(n.x), y: Math.round(n.y), vorn: n.vorn, aktiv: n.aktiv, ring: !n.ring.hidden, text: n.el.textContent }));
      return { blick: { ...v.blick }, w: v.w, h: v.h, pixel: v.pixel, stufe: v.stufe, fps: v.mess.fps, ms: v.mess.ms, verlauf: v.mess.verlauf.slice(), namen, haufen: v.haufen.map((x) => ({ id: x.id, seite: x.seite, lappen: x.lappen, zone: x.zone, richtung: x.richtung, p: x.p })),
        punkte: v.punkte.length, kanten: v.netz ? v.netz.kanten.length : 0, grad: v.netz ? [...v.netz.grad] : [], bruecke: v.netz ? v.netz.brueckenPaare : [], teamBogen: (v.teamBogen || []).length,
        signale: v.objekte.signale ? v.objekte.signale.geometry.attributes.position.count : 0,
        // Synapsen-Strom: leuchtende Bahnen (Kanten-Nummern), ausklingende, Team-Bögen über die Brücke, Bereiche mit Strom
        strom: (() => { const l = [...(v.strom || new Map()).values()]; return { kanten: l.filter((x) => x.art === 'kante' && x.bis > 1e8).map((x) => x.e).sort((a, b) => a - b), grund: l.filter((x) => x.art === 'kante' && x.bis > 1e8).map((x) => x.grund), boegen: l.filter((x) => x.art === 'bogen' && x.bis > 1e8).length, ausklingend: l.filter((x) => x.bis < 1e8).length, bereiche: v.stromBereiche || [], abschnitte: v.objekte.strom ? v.objekte.strom.geometry.index.count / 6 : 0 }; })(),
        kantenListe: v.netz ? v.netz.kanten.map((k) => ({ a: k.a < 0 ? 'MO' : v.punkte[k.a].id, b: v.punkte[k.b].id, art: k.art, stufe: k.stufe })) : [],
        // wie im Faser-Shader: Stufe 0 immer, Stufe 1 bis Zoom 1,2–1,7, Stufe 2 erst beim Hineinzoomen (0,98–0,62)
        fasernSichtbar: v.netz ? v.netz.kanten.filter((k) => { const z = v.blick.zoom, g = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
          return (k.stufe === 0 ? 1 : k.stufe === 1 ? 1 - g(1.2, 1.7, z) : 1 - g(0.62, 0.98, z)) > 0.5; }).length : 0, freiUnten: v.freiUnten || 0, sperren: v.sperren, mengen: MENGEN, teilchenMs: TEILCHEN && TEILCHEN.ms, thema: v.thema, eigendrehen: v.dreh.tempo, fokus: v.fokus };
    },
    /** Für Prüfungen: Bildschirmpunkt (px in der Ansicht) eines Welt-Punkts bzw. eines Haufens */
    projiziere(ort, p) { const v = ansichten.get(ort); if (!v) return null; kameraSetzen(v); const q = projiziere(v, typeof p === 'string' ? (v.haufenNach.get(p) || {}).p || F.MO : p); return { x: Math.round(q.x * 10) / 10, y: Math.round(q.y * 10) / 10, z: q.z }; },
    /**
     * Für Prüfungen: ein Bild zeichnen und sofort die echten Bildpunkte lesen (gleiche Aufgabe, daher ohne
     * preserveDrawingBuffer). Liefert Leuchtkraft (Abstand der relativen Helligkeit zum Hintergrund) in einem Raster.
     */
    pixel(ort) {
      const v = ansichten.get(ort); if (!v) return null;
      bildZeichnen(v, 3);
      const gl = v.renderer.getContext();
      const W = gl.drawingBufferWidth, H = gl.drawingBufferHeight;
      const daten = new Uint8Array(W * H * 4);
      gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, daten);
      // Farbe an einem Punkt der Ansicht (CSS-px, oben links = 0,0), deckend über dem Grund gerechnet
      const grund = v.thema === 'hell' ? null : [10, 11, 16];
      const farbe = (x, y) => {
        const px = Math.max(0, Math.min(W - 1, Math.round(x * v.pixel))), py = Math.max(0, Math.min(H - 1, H - 1 - Math.round(y * v.pixel)));
        const i = (py * W + px) * 4, a = daten[i + 3] / 255;
        return grund ? [Math.min(255, daten[i] + grund[0] * (1 - a)), Math.min(255, daten[i + 1] + grund[1] * (1 - a)), Math.min(255, daten[i + 2] + grund[2] * (1 - a))] : [daten[i], daten[i + 1], daten[i + 2]];
      };
      return { W, H, w: v.w, h: v.h, pixel: v.pixel, hell: v.thema === 'hell', farbe, grund: grund || (() => { const c = v.renderer.getClearColor(new T.Color()); return [c.r * 255, c.g * 255, c.b * 255]; })() };
    },
    /** Für Prüfungen: Bildschirmlage der Agenten (Lichtpunkte) und der kräftigen Fasern (Mitte, Richtung) */
    pruefpunkte(ort) {
      const v = ansichten.get(ort); if (!v || !v.netz) return null;
      kameraSetzen(v);
      const zuKamera = new T.Vector3().copy(v.camera.position).sub(v.ziel).normalize();
      const vorn = (p) => { const r = [p[0] - v.ziel.x, p[1] - v.ziel.y, p[2] - v.ziel.z], l = Math.hypot(...r) || 1; return (r[0] * zuKamera.x + r[1] * zuKamera.y + r[2] * zuKamera.z) / l; };
      const agenten = v.punkte.map((p) => ({ ...projiziere(v, p.p), art: p.art, bereich: p.bereich, vorn: vorn(p.p), status: p.status }));
      // kräftige Fasern (Stufe 0) und alle Bahnen mit Strom; aktiv = leuchtet gerade, laenge = Länge auf dem Bildschirm (px)
      const anStrom = new Set([...(v.strom || new Map()).values()].filter((x) => x.art === 'kante' && x.bis > 1e8).map((x) => x.e));
      const fasern = [];
      v.netz.kanten.forEach((k, e) => {
        if (k.stufe !== 0 && !anStrom.has(e)) return;
        const A = k.a < 0 ? F.MO : v.punkte[k.a].p, B = v.punkte[k.b].p, K = F.bogen(A, B, k.art);
        const m = projiziere(v, F.kurve(A, K, B, 0.62)), a = projiziere(v, F.kurve(A, K, B, 0.6)), b = projiziere(v, F.kurve(A, K, B, 0.64));
        const tl = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        const p0 = projiziere(v, A), p1 = projiziere(v, B);
        fasern.push({ x: m.x, y: m.y, nx: -(b.y - a.y) / tl, ny: (b.x - a.x) / tl, art: k.art, vorn: vorn(F.kurve(A, K, B, 0.62)), aktiv: anStrom.has(e), e, laenge: Math.hypot(p1.x - p0.x, p1.y - p0.y) });
      });
      return { agenten, fasern, mo: projiziere(v, F.MO) };
    },
    /** Für Prüfungen: Bildrate über ms Millisekunden bei laufender Animation (Mittel, kleinste, Zeichenzeit) */
    async bildrate(ort, ms = 4000) {
      const v = ansichten.get(ort); if (!v) return null;
      const zeiten = []; let letztes = performance.now(), ende = letztes + ms;
      v.feste = true;
      await new Promise((ok) => { const f = (t) => { zeiten.push(t - letztes); letztes = t; if (t < ende) requestAnimationFrame(f); else ok(); }; requestAnimationFrame(f); });
      v.feste = false;
      zeiten.shift();
      const sortiert = zeiten.slice().sort((a, b) => a - b);
      // geschätzte Überzeichnung: Summe der Flächen aller Gas-Flocken ÷ Bildfläche (Füllrate, der Hauptaufwand der GPU)
      let flaeche = 0; const g = v.objekte.gas;
      if (g) { const pos = g.geometry.attributes.position, gr = g.geometry.attributes.aGroesse, n = g.geometry.drawRange.count === Infinity ? pos.count : Math.min(pos.count, g.geometry.drawRange.count), e = new T.Vector3();
        for (let i = 0; i < n; i++) { e.set(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(v.camera.matrixWorldInverse); const px = Math.min(360 * v.pixel, gr.getX(i) * v.proj / Math.max(0.05, -e.z)); flaeche += px * px; } }
      const ueberzeichnung = Math.round(flaeche / (v.w * v.h * v.pixel * v.pixel) * 10) / 10;
      return { ueberzeichnung, bilder: zeiten.length, fps: Math.round(zeiten.length / (ms / 1000) * 10) / 10, median: Math.round(sortiert[Math.floor(sortiert.length / 2)] * 10) / 10, p95: Math.round(sortiert[Math.floor(sortiert.length * 0.95)] * 10) / 10, zeichnenMs: v.mess.ms, stufe: v.stufe, pixel: v.pixel, teilchen: MENGEN };
    },
    /** Für Prüfungen: Bildschirmlage von Punkten im Gehirn (Gas), um innen und außen aus jedem Blickwinkel zu trennen */
    gehirnFlaeche(ort) { const v = ansichten.get(ort); if (!v) return null; kameraSetzen(v); const g = teilchen().gas, l = []; for (let i = 0; i < g.length / 4; i += 2) { const q = projiziere(v, [g[i * 4], g[i * 4 + 1], g[i * 4 + 2]]); l.push([Math.round(q.x), Math.round(q.y)]); } return l; },
    get anzahl() { return ansichten.size; },
    ansichtVon
  };
})();
window.Wolke3D = Wolke3D;
