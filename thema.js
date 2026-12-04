/* Todo Studio – Darstellung hell/dunkel für das ganze Studio (Automatisch → Hell → Dunkel).
   body[data-thema] gilt überall (Kopf, Gespräch, Dock, Weltkugel); body[data-iw-thema] zusätzlich, solange eine
   Seite in der Schublade offen ist (Ideen-Wand, Aufgaben, Team …) – auf der MO-Seite bleibt es weg.
   Die Wahl steht unter „studio.ideenThema“ (Name aus der Anfangszeit) und gilt für alle Seiten. Ohne Wahl ist das Studio
   dunkel – auch auf Geräten im hellen Modus; „Automatisch“ folgt dem Gerät. Seiten haben keine eigene Theme-Logik. */
'use strict';

const Thema = (() => {
  const SCHLUESSEL = 'studio.ideenThema';
  const NAMEN = { auto: 'automatisch (wie das Gerät)', hell: 'hell', dunkel: 'dunkel' };
  const hellMedium = window.matchMedia ? matchMedia('(prefers-color-scheme: light)') : null;

  const STANDARD = 'dunkel';
  function wahl() { try { return localStorage.getItem(SCHLUESSEL) || STANDARD; } catch (e) { return STANDARD; } }
  function istHell() { const w = wahl(); return w === 'hell' || (w === 'auto' && !!(hellMedium && hellMedium.matches)); }

  function anwenden() {
    const hell = istHell();
    const b = document.body;
    b.dataset.thema = hell ? 'hell' : 'dunkel';
    const schublade = window.Studio && Studio.z && Studio.z.ansicht && Studio.z.ansicht !== 'jarvis';
    if (schublade) b.dataset.iwThema = hell ? 'hell' : 'dunkel';
    else delete b.dataset.iwThema;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = hell ? '#eef0f4' : '#06050d';
    document.dispatchEvent(new CustomEvent('studio:thema', { detail: hell ? 'hell' : 'dunkel' }));
  }

  /** Nächste Stufe Automatisch → Hell → Dunkel; liefert den Namen für eine Meldung. */
  function weiter() {
    const naechstes = { auto: 'hell', hell: 'dunkel', dunkel: 'auto' }[wahl()] || 'auto';
    try { localStorage.setItem(SCHLUESSEL, naechstes); } catch (e) { /* privater Modus */ }
    anwenden();
    return NAMEN[naechstes];
  }

  /** Umschalt-Knopf in der Kartensprache der Ideen-Wand (aktion = data-aktion des Knopfs). */
  function knopfHtml(aktion) {
    const w = wahl();
    return `<button type="button" class="knopf klein iw-thema" data-aktion="${aktion}" title="Darstellung: Automatisch → Hell → Dunkel" aria-label="Darstellung umschalten, jetzt ${w === 'auto' ? 'automatisch' : w}">${w === 'hell' ? '☀ Hell' : w === 'dunkel' ? '☾ Dunkel' : '◐ Auto'}</button>`;
  }

  if (hellMedium && hellMedium.addEventListener) hellMedium.addEventListener('change', anwenden);
  document.addEventListener('studio:ansicht', anwenden);
  anwenden();
  return { wahl, istHell, anwenden, weiter, knopfHtml, NAMEN, STANDARD };
})();
window.Thema = Thema;
