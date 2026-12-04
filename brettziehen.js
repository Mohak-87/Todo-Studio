/* Todo Studio – gemeinsamer Baustein für Kanban-Bretter (Ideen-Wand, Aufgaben-Board).
   Verschieben per Ziehen – Maus: ganze Karte; Touch/Stift: am Griff ⠿ (Wischen scrollt weiter) oder, wenn das Brett es
   einschaltet, per Langdruck auf die Karte –, Ablage auf einer Spalte oder (Handy) auf einem Spalten-Reiter, Rand-Rollen,
   Abbruch mit Escape; dazu Alt + ← / → auf einer Karte.
   Klassen beim Ziehen: .iw-geist (Abbild unter dem Finger), .iw-zieht (Original), .iw-ziel (Ablageziel). */
'use strict';

const BrettZiehen = (() => {
  const SCHWELLE = 6;
  const ZIELE = '.iw-spalte, .iw-reiter';
  let aktiv = null;    // gerade laufendes Ziehen (es kann immer nur eins geben)

  /**
   * o.wurzel        Element, in dem die Karten liegen (#inhalt)
   * o.an()          true, solange dieses Brett sichtbar und im Ziehmodus ist
   * o.karte         Selektor einer Karte (mit data-id und data-spalte)
   * o.titel         Selektor des Titel-Knopfs (Maus darf dort ziehen, Klick öffnet weiterhin)
   * o.scroller()    das waagerecht scrollende Brett (für Rand-Rollen)
   * o.spalten()     Spalten-IDs in Reihenfolge (für die Tastatur)
   * o.verschieben(id, ziel, { von, fokus })
   * optional:
   * o.ziele         Selektor der Ablageziele mit data-spalte (Standard: '.iw-spalte, .iw-reiter')
   * o.langdruck     ms – Touch/Stift: Langdruck irgendwo auf der Karte startet das Ziehen (ohne Griff)
   * o.ohneZiel(id)  nach einem Langdruck ohne Ablage auf einer anderen Spalte (z. B. Auswahl „Verschieben nach …“ zeigen)
   * o.an_geist(geist, li)  Abbild anpassen, bevor es erscheint (z. B. Farben der Seite übernehmen)
   */
  function einrichten(o) {
    const z = { ziehen: null, sperreBis: 0 };
    o.ziele = o.ziele || ZIELE;

    // Tastatur: Alt + ← / → verschiebt die fokussierte Karte in die Nachbarspalte
    o.wurzel.addEventListener('keydown', (ev) => {
      if (!o.an() || !ev.altKey || !['ArrowLeft', 'ArrowRight'].includes(ev.key)) return;
      const li = ev.target.closest && ev.target.closest(o.karte);
      if (!li) return;
      const ids = o.spalten();
      const i = ids.indexOf(li.dataset.spalte) + (ev.key === 'ArrowRight' ? 1 : -1);
      if (i < 0 || i >= ids.length) return;
      ev.preventDefault();
      o.verschieben(li.dataset.id, ids[i], { von: li.dataset.spalte, fokus: true });
    });

    o.wurzel.addEventListener('pointerdown', (ev) => {
      if (!o.an() || ev.button > 0 || aktiv) return;
      const li = ev.target.closest(o.karte);
      if (!li) return;
      const amGriff = !!ev.target.closest('[data-griff]');
      const lang = ev.pointerType !== 'mouse' && !amGriff && o.langdruck > 0;
      if (ev.pointerType !== 'mouse' && !amGriff && !lang) return;   // Touch: Wischen scrollt, Ziehen nur am Griff
      if (!amGriff && ev.target.closest('button, a, input, select, textarea')) {
        // Titel-Knopf: Ziehen erlaubt, aber erst nach Bewegung bzw. Langdruck – ein Klick öffnet weiterhin die Details
        if (!ev.target.closest(o.titel)) return;
      }
      z.ziehen = { id: li.dataset.id, von: li.dataset.spalte, x: ev.clientX, y: ev.clientY, li, aktiv: false, pointerId: ev.pointerId, ziel: null, lang };
      aktiv = { z, o };
      if (lang) {
        const zz = z.ziehen;
        zz.timer = setTimeout(() => {
          if (!aktiv || aktiv.z.ziehen !== zz || zz.aktiv) return;
          starten({ clientX: zz.x, clientY: zz.y });
          bewegen(zz, zz.x, zz.y);
          try { if (navigator.vibrate) navigator.vibrate(12); } catch (e) { /* egal */ }
        }, o.langdruck);
      }
      if (amGriff) { ev.preventDefault(); try { li.setPointerCapture(ev.pointerId); } catch (e) { /* egal */ } }
    });
    // Touch beim Ziehen: Seite darf nicht scrollen
    o.wurzel.addEventListener('touchmove', (ev) => { if (z.ziehen && z.ziehen.aktiv) ev.preventDefault(); }, { passive: false });
    // Langdruck: kein Kontextmenü und keine Textauswahl des Browsers
    if (o.langdruck) o.wurzel.addEventListener('contextmenu', (ev) => { if (o.an() && ev.target.closest && ev.target.closest(o.karte)) ev.preventDefault(); });

    return {
      /** Klick direkt nach dem Loslassen nicht als „öffnen“ werten. */
      gesperrt() { return Date.now() < z.sperreBis; },
      get zieht() { return !!z.ziehen; }
    };
  }

  function starten(ev) {
    const zz = aktiv.z.ziehen;
    const r = zz.li.getBoundingClientRect();
    const geist = zz.li.cloneNode(true);
    geist.classList.add('iw-geist');
    geist.setAttribute('aria-hidden', 'true');
    geist.style.width = r.width + 'px';
    if (aktiv.o.an_geist) aktiv.o.an_geist(geist, zz.li);
    document.body.appendChild(geist);
    zz.geist = geist; zz.dx = ev.clientX - r.left; zz.dy = ev.clientY - r.top; zz.aktiv = true;
    zz.li.classList.add('iw-zieht');
    document.body.classList.add('iw-ziehen-aktiv');
    try { zz.li.setPointerCapture(zz.pointerId); } catch (e) { /* egal */ }
  }

  // Ziel: eine Spalte oder (Handy) ein Spalten-Reiter oben – beide tragen data-spalte
  function zielSpalte(x, y) {
    const unter = document.elementsFromPoint(x, y).find((e) => e.matches && e.matches(aktiv.o.ziele));
    return unter ? unter.dataset.spalte : null;
  }

  let rollen = 0;
  function randRollen(x) {
    const brett = aktiv && aktiv.o.scroller();
    cancelAnimationFrame(rollen);
    if (!brett) return;
    const r = brett.getBoundingClientRect();
    const tempo = x < r.left + 50 ? -14 : x > r.right - 50 ? 14 : 0;
    if (!tempo) return;
    const schritt = () => { brett.scrollLeft += tempo; if (aktiv && aktiv.z.ziehen && aktiv.z.ziehen.aktiv) rollen = requestAnimationFrame(schritt); };
    rollen = requestAnimationFrame(schritt);
  }

  function bewegen(zz, x, y) {
    zz.geist.style.transform = `translate(${x - zz.dx}px, ${y - zz.dy}px) rotate(1.5deg)`;
    const ziel = zielSpalte(x, y);
    if (ziel !== zz.ziel) {
      document.querySelectorAll('.iw-ziel').forEach((s) => s.classList.remove('iw-ziel'));
      if (ziel) document.querySelectorAll(aktiv.o.ziele.split(',').map((s) => `${s.trim()}[data-spalte="${ziel}"]`).join(', ')).forEach((s) => s.classList.add('iw-ziel'));
      zz.ziel = ziel;
    }
  }

  document.addEventListener('pointermove', (ev) => {
    const zz = aktiv && aktiv.z.ziehen;
    if (!zz || ev.pointerId !== zz.pointerId) return;
    if (!zz.aktiv) {
      if (Math.hypot(ev.clientX - zz.x, ev.clientY - zz.y) < SCHWELLE) return;
      // Langdruck: Bewegung vor Ablauf der Zeit ist Wischen bzw. Scrollen – kein Ziehen
      if (zz.lang) { clearTimeout(zz.timer); aktiv.z.ziehen = null; aktiv = null; return; }
      starten(ev);
    }
    ev.preventDefault();
    bewegen(zz, ev.clientX, ev.clientY);
    randRollen(ev.clientX);
  }, { passive: false });

  function beenden(ev, abbrechen) {
    if (!aktiv) return;
    const { z, o } = aktiv;
    const zz = z.ziehen;
    if (!zz || (ev && ev.pointerId !== zz.pointerId)) return;
    clearTimeout(zz.timer);
    z.ziehen = null; aktiv = null;
    cancelAnimationFrame(rollen);
    // Während des Ziehens zurückgehaltenes Neuzeichnen jetzt nachholen
    setTimeout(() => document.dispatchEvent(new CustomEvent('brett:ende')), 0);
    if (!zz.aktiv) return;
    zz.geist.remove();
    zz.li.classList.remove('iw-zieht');
    document.body.classList.remove('iw-ziehen-aktiv');
    document.querySelectorAll('.iw-ziel').forEach((s) => s.classList.remove('iw-ziel'));
    z.sperreBis = Date.now() + 400; // der Klick nach dem Loslassen öffnet nicht die Details
    if (!abbrechen && zz.ziel && zz.ziel !== zz.von) o.verschieben(zz.id, zz.ziel, { von: zz.von, fokus: false });
    else if (!abbrechen && zz.lang && o.ohneZiel) o.ohneZiel(zz.id);
  }
  document.addEventListener('pointerup', (ev) => beenden(ev, false));
  document.addEventListener('pointercancel', (ev) => beenden(ev, true));
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && aktiv && aktiv.z.ziehen && aktiv.z.ziehen.aktiv) { ev.stopPropagation(); beenden(null, true); } }, true);

  /** Läuft gerade ein Ziehen (auch vor dem ersten Bewegen)? Dann darf die Seite nicht neu gezeichnet werden –
   *  sonst verschwindet die gegriffene Karte und der Browser bricht die Touch-Geste ab. */
  return { einrichten, get laeuft() { return !!aktiv; } };
})();
window.BrettZiehen = BrettZiehen;
