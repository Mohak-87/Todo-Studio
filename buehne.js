/* Todo Studio – Bühne der MO-Startseite: die Agenten-Wolke in Gehirnform (web/gehirn.js; 3D web/wolke3d.js, ohne WebGL web/wolke.js)
   im freien Platz zwischen Kopf, Seitenanzeigen, Chat und Eingabe – am Handy in voller Bildschirmbreite. MO ist der
   helle Kern im Mittelspalt und zeigt, ob er spricht (Ringe) oder zuhört (hellerer Halo).
   Daten: Jarvis.katalog (ohne Zentrale der mitgelieferte Katalog) und Jarvis.zustand. Gezeichnet wird nur, wenn sich
   das Ergebnis ändert (Fokus und Hover bleiben erhalten); die Anordnung merkt sich gehirn.js.
   Schlägt das Zeichnen fehl, steht dort ein Hinweis mit MO – und der Fehler in der Konsole. */
'use strict';

const Buehne = (() => {
  const el = document.getElementById('buehne');
  let zuletzt = '', spricht = false, hoert = false, impulsUhr = 0, fehler = '';

  const sichtbar = (e) => {
    if (!e || e.hidden) return null;
    const st = getComputedStyle(e);
    if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0) return null;
    const r = e.getBoundingClientRect();
    return r.width > 0 && r.height > 0 ? r : null;
  };

  /** Freier Platz (px): unter Kopf bzw. Kurzleiste, über der Eingabe, zwischen den Seitenanzeigen und dem Chat (Laptop) */
  function platz() {
    // sichtbare Bildschirmhöhe (wie 100dvh): am Handy ändert sie sich mit der Adressleiste
    const W = innerWidth, H = Math.round(window.visualViewport ? Math.min(innerHeight, visualViewport.height) : innerHeight);
    const kopf = sichtbar(document.querySelector('.kopf'));
    const leiste = sichtbar(document.getElementById('hudLeiste'));
    const banner = sichtbar(document.getElementById('banner'));
    const eingabe = sichtbar(document.getElementById('eingabeDock'));
    let oben = Math.max(kopf ? kopf.bottom : 0, leiste ? leiste.bottom : 0, banner ? banner.bottom : 0) + 10;
    let unten = (eingabe ? eingabe.top : H - 120) - 10;
    let links = W > 860 ? 8 : 0, rechts = W > 860 ? W - 8 : W;
    if (W > 860) {
      const hl = sichtbar(document.getElementById('hudLinks')), hr = sichtbar(document.getElementById('hudRechts'));
      const chat = document.body.classList.contains('chat-offen') ? sichtbar(document.getElementById('chat')) : null;
      if (hl) links = Math.max(links, hl.right + 16);
      if (hr) rechts = Math.min(rechts, hr.left - 16);
      if (chat) rechts = Math.min(rechts, chat.left - 16);
      // Seitenanzeigen nehmen nur einen Teil der Höhe ein: ist neben ihnen zu wenig Platz, die Wolke mittig darüber
      if (rechts - links < 420) { links = 8; rechts = (chat ? chat.left - 16 : W - 8); }
    }
    return { links: Math.round(links), oben: Math.round(oben), breite: Math.max(200, Math.round(rechts - links)), hoehe: Math.max(220, Math.round(unten - oben)) };
  }

  function zeichnen() {
    if (!el) return;
    const p = platz();
    el.style.left = p.links + 'px'; el.style.top = p.oben + 'px'; el.style.width = p.breite + 'px'; el.style.height = p.hoehe + 'px';
    let html;
    try {
      const katalog = window.Jarvis && Jarvis.katalog;
      if (!window.Gehirn) throw new Error('gehirn.js fehlt');
      html = katalog && katalog.bereiche ? Gehirn.buehnenHtml(Jarvis.zustand || {}, katalog, p)
        : '<div class="buehne-hinweis"><div class="gh-mo buehne-mo" id="moKern" role="img" aria-label="MO"><span>MO</span></div><p>Lade Agenten-Katalog …</p></div>';
      fehler = '';
    } catch (err) {
      // Kein Rückfall auf die alte Wolke: MO bleibt sichtbar, der Fehler steht in der Konsole
      if (String(err) !== fehler) console.error('Agenten-Wolke konnte nicht gezeichnet werden:', err);
      fehler = String(err);
      html = `<div class="buehne-hinweis"><div class="gh-mo buehne-mo" id="moKern" role="img" aria-label="MO"><span>MO</span></div><p>Agenten-Wolke konnte nicht gezeichnet werden – bitte neu laden.</p></div>`;
    }
    if (html === zuletzt) return;
    zuletzt = html;
    const fokus = document.activeElement && el.contains(document.activeElement) ? document.activeElement.dataset.id : '';
    el.innerHTML = html;
    stimmeZeigen();
    if (fokus) { const f = el.querySelector(`.gh-ziel[data-id="${CSS.escape(fokus)}"]`); if (f) f.focus({ preventScroll: true }); }
  }

  function stimmeZeigen() {
    const k = document.getElementById('moKern');
    if (!k) return;
    k.classList.toggle('spricht', spricht);
    k.classList.toggle('hoert', hoert && !spricht);
  }

  // Antippen eines Bereichs (der Knopf bekommt den Klick von gehirn.js, auch per Tab + Enter) → Blatt mit Agentenliste
  if (el) el.addEventListener('click', (ev) => {
    const k = ev.target.closest && ev.target.closest('.gh-ziel');
    if (k && window.Gehirn) Gehirn.klick('gh-wahl', k.dataset.id, k);
  });

  let wartet = 0;
  const spaeter = () => { cancelAnimationFrame(wartet); wartet = requestAnimationFrame(zeichnen); };
  addEventListener('resize', spaeter);
  if (window.visualViewport) visualViewport.addEventListener('resize', spaeter);
  addEventListener('studio-layout', () => { spaeter(); setTimeout(spaeter, 320); });   // nach der Chat-Animation nachmessen
  document.addEventListener('studio:daten', spaeter);
  // Seitenanzeigen, Kurzleiste, Eingabe und Chat ändern ihre Größe auch ohne Fenster-Ereignis (Inhalte, Tastatur)
  if (window.ResizeObserver) {
    const ro = new ResizeObserver(spaeter);
    for (const id of ['hudLinks', 'hudRechts', 'hudLeiste', 'eingabeDock', 'chat', 'banner']) { const e = document.getElementById(id); if (e) ro.observe(e); }
  }
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { zuletzt = ''; spaeter(); });

  return {
    zeichnen: spaeter,
    setzeSpricht(b) { spricht = !!b; stimmeZeigen(); },
    setzeHoert(b) { hoert = !!b; stimmeZeigen(); },
    /** Wortgrenze bzw. Lautstärke-Spitze der Stimme → kurzer Impuls am MO-Kern */
    sprichtImpuls() {
      const k = document.getElementById('moKern');
      if (!k) return;
      k.classList.remove('impuls'); void k.offsetWidth; k.classList.add('impuls');
      clearTimeout(impulsUhr); impulsUhr = setTimeout(() => k.classList.remove('impuls'), 260);
    },
    get zustand() { return { spricht, hoert, fehler }; }
  };
})();
window.Buehne = Buehne;
Buehne.zeichnen();
