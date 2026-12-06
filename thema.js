/* Todo Studio – Darstellung hell/dunkel für das ganze Studio (Dunkel / Hell / Automatisch).
   Gewählt wird seit 05.12.2026 nur noch in den Einstellungen (Zahnrad, Abschnitt „Darstellung“) – siehe auswahlHtml().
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

  const WAHLEN = ['dunkel', 'hell', 'auto'];
  const BESCHRIFTUNG = { dunkel: 'Dunkel', hell: 'Hell', auto: 'Automatisch' };

  /** Wahl speichern und sofort anwenden; unbekannte Werte fallen auf den Standard zurück. Liefert den Namen. */
  function setzen(w) {
    const neu = WAHLEN.includes(w) ? w : STANDARD;
    try { localStorage.setItem(SCHLUESSEL, neu); } catch (e) { /* privater Modus */ }
    anwenden();
    return NAMEN[neu];
  }

  /** Auswahl „Darstellung: Dunkel / Hell / Automatisch“ für den Einstellungs-Dialog (name="thema"). */
  function auswahlHtml() {
    const w = WAHLEN.includes(wahl()) ? wahl() : STANDARD;
    return `<fieldset class="thema-wahl" id="themaWahl">
        <legend>Darstellung</legend>
        <div class="thema-wahl-reihe">${WAHLEN.map((x) => `<label class="thema-wahl-option"><input type="radio" name="thema" value="${x}" ${x === w ? 'checked' : ''}><span>${BESCHRIFTUNG[x]}</span></label>`).join('')}</div>
      </fieldset>`;
  }

  if (hellMedium && hellMedium.addEventListener) hellMedium.addEventListener('change', anwenden);
  document.addEventListener('studio:ansicht', anwenden);
  anwenden();
  return { wahl, istHell, anwenden, setzen, auswahlHtml, NAMEN, STANDARD, WAHLEN };
})();
window.Thema = Thema;
