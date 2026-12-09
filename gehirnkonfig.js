/* Todo Studio – Agenten-Gehirn: welche Bereiche (IDs aus dem Agenten-Katalog) in welcher Hälfte stehen.
   Hier einfach ändern – kein Code nötig. Bereiche, die in keiner Liste stehen (oder neu hinzukommen), erscheinen
   automatisch grau nahe MO („noch nicht zugeordnet“) – in der Hälfte ihrer Katalog-Gruppe, sonst in der kleineren
   Hälfte (web/gehirnlogik.js, offeneZuordnen). Reihenfolge = Reihenfolge der Platzvergabe (zuerst genannte stehen näher an der Mitte
   ihrer Hälfte). `kurz`: Beschriftung im Gehirn (der volle Name steht im Detail und im Bildschirmleser-Text); \u00ad = weiches
   Trennzeichen, falls die Blase am Handy zu schmal ist. */
'use strict';
(function () {
  const GehirnKonfig = {
    links: ['finanzen', 'preise', 'buchhaltung', 'daten', 'recht', 'foerderung', 'haushalt', 'entwicklung', 'software', 'seo', 'ads', 'organisation', 'einkauf', 'vertrieb'],
    rechts: ['kreativ', 'branding', 'design', 'content', 'instagram', 'tiktok', 'youtube', 'linkedin', 'newsletter', 'video-foto', 'musik', 'events', 'workshops', 'fashion', 'pr'],
    // Mischbereiche: schiefergrau, am nächsten an MO, auf der Seite ihrer Liste
    mischLinks: ['mentoring', 'hr', 'service', 'persoenlich', 'ecommerce'],
    mischRechts: ['marketing', 'community', 'sponsoring', 'kuenstler', 'tanzschule', 'gastro'],
    haelften: {
      links: 'Linke Hälfte – Rechnen, Logik und Struktur',
      rechts: 'Rechte Hälfte – Kreatives und Gestalten',
      mitte: 'Mitte – noch nicht zugeordnet'
    },
    kurz: {
      finanzen: 'Finanzen', preise: 'Preise', buchhaltung: 'Buch\u00adhaltung', daten: 'Daten', recht: 'Recht', foerderung: 'Förderung',
      haushalt: 'Haushalt', entwicklung: 'Ent\u00adwicklung', software: 'Software', seo: 'SEO', ads: 'Anzeigen', organisation: 'Organi\u00adsation',
      einkauf: 'Einkauf', vertrieb: 'Vertrieb',
      kreativ: 'Kreativ', branding: 'Branding', design: 'Design', content: 'Content', instagram: 'Instagram', tiktok: 'TikTok',
      youtube: 'YouTube', linkedin: 'LinkedIn', newsletter: 'Newsletter', 'video-foto': 'Video & Foto', musik: 'Musik & DJ',
      events: 'Events', workshops: 'Workshops', fashion: 'Fashion', pr: 'PR & Presse',
      mentoring: 'Mentoring', hr: 'HR & Team', service: 'Service', persoenlich: 'Persönlich', ecommerce: 'E-Commerce',
      marketing: 'Marketing', community: 'Community', sponsoring: 'Sponsoring', kuenstler: 'Künstler', tanzschule: 'Tanzschule', gastro: 'Gastro'
    },
    // `lappen`: wo der Sternhaufen in der 3D-Wolke (web/wolke3d.js) innerhalb seiner Hälfte liegt – nach dem, was der
    // Hirnlappen tut: stirn = Planen und Entscheiden, scheitel = Rechnen und Zahlen, schlaefe = Sprache und
    // Kommunikation (auch Hören/Musik), hinterhaupt = Sehen und Gestalten, kleinhirn = Abläufe. Mischbereiche liegen
    // trotzdem nahe MO; ihr Lappen gibt nur die Richtung an. Die Hälfte bestimmen immer die Listen oben.
    lappen: {
      organisation: 'stirn', recht: 'stirn', foerderung: 'stirn', finanzen: 'scheitel', preise: 'scheitel', daten: 'scheitel',
      haushalt: 'scheitel', vertrieb: 'schlaefe', seo: 'schlaefe', ads: 'schlaefe', entwicklung: 'hinterhaupt', software: 'hinterhaupt',
      buchhaltung: 'kleinhirn', einkauf: 'kleinhirn',
      kreativ: 'stirn', events: 'stirn', workshops: 'stirn', content: 'schlaefe', instagram: 'schlaefe', tiktok: 'schlaefe',
      linkedin: 'schlaefe', newsletter: 'schlaefe', pr: 'schlaefe', musik: 'schlaefe', branding: 'hinterhaupt', design: 'hinterhaupt',
      'video-foto': 'hinterhaupt', youtube: 'hinterhaupt', fashion: 'hinterhaupt',
      mentoring: 'stirn', hr: 'stirn', service: 'schlaefe', persoenlich: 'stirn', ecommerce: 'scheitel',
      marketing: 'schlaefe', community: 'schlaefe', sponsoring: 'stirn', kuenstler: 'hinterhaupt', tanzschule: 'kleinhirn', gastro: 'kleinhirn'
    },
    // `sitzungBereich`: Läuft eine Bau- oder Claude-Sitzung, fließt in der Agenten-Wolke Strom von MO in diesen Bereich
    // (Synapsen-Strom, web/gehirnform3d.js strom()). Gibt es ihn nicht, nimmt die Wolke „entwicklung“, sonst nichts.
    sitzungBereich: 'software',
    // `handy`: ganz kurze Beschriftung am Handy (dort ist das Gehirn nur so breit wie der Bildschirm; höchstens etwa
    // 6–7 Zeichen). Fehlt ein Eintrag, wird `kurz` passend gekürzt.
    handy: {
      finanzen: 'Finanz', preise: 'Preise', buchhaltung: 'Buchh.', daten: 'Daten', recht: 'Recht', foerderung: 'Förder.',
      haushalt: 'Haush.', entwicklung: 'Entw.', software: 'Softw.', seo: 'SEO', ads: 'Ads', organisation: 'Orga',
      einkauf: 'Einkauf', vertrieb: 'Vertrieb',
      kreativ: 'Kreativ', branding: 'Brand', design: 'Design', content: 'Content', instagram: 'Insta', tiktok: 'TikTok',
      youtube: 'YouTube', linkedin: 'LinkedIn', newsletter: 'News', 'video-foto': 'Video', musik: 'Musik',
      events: 'Events', workshops: 'Kurse', fashion: 'Mode', pr: 'PR',
      mentoring: 'Mentor', hr: 'HR', service: 'Service', persoenlich: 'Privat', ecommerce: 'Shop',
      marketing: 'Mktg.', community: 'Commu.', sponsoring: 'Sponsor', kuenstler: 'Kunst', tanzschule: 'Tanz', gastro: 'Gastro'
    }
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = GehirnKonfig;
  if (typeof window !== 'undefined') window.GehirnKonfig = GehirnKonfig;
})();
