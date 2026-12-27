'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const K = require('../js/kern.js');
const S = require('../js/suche.js');

const suche = (wunsch, genug = 6, maxMs = 15000) => {
  const s = S.erstelle({ bestand: K.BESTAND, seed: 7, ...wunsch });
  const ende = Date.now() + maxMs;
  do s.schritt(200); while (!s.gruende.length && s.stand().vorschlaege.length < genug && Date.now() < ende);
  return { ...s.stand(), gruende: s.gruende };
};
// unabhängige Prüfung jedes Vorschlags mit dem Geometriekern
const pruefeAlle = (erg, w) => {
  for (const v of erg.vorschlaege) {
    const p = K.pruefe(v.strecke, { ...w.einstellungen, bestand: w.bestand || K.BESTAND, dreh: v.dreh });
    assert.equal(p.gueltig, true, K.schreibe(v.strecke));
    assert.deepEqual(K.kurvenfehler(v.strecke, true), []);
    assert.ok(p.rahmen.l <= w.laenge + 1 && p.rahmen.b <= w.breite + 1, `${p.rahmen.l} x ${p.rahmen.b}`);
    assert.equal(K.zaehle(v.strecke).lo, w.loopings);
    assert.equal(v.strecke[0].t, 'st');
    if (w.alle) assert.ok(Object.values(K.reste(v.strecke, w.bestand || K.BESTAND)).every(n => n === 0));
  }
};

for (const stil of ['lang', 'kurvig', 'schnell']) {
  for (const alle of [true, false]) {
    test(`Vorschläge: ${stil}, ${alle ? 'alle Teile' : 'Reste erlaubt'}, 1 Looping`, () => {
      const w = { stil, alle, loopings: 1, laenge: 2500, breite: 1500 };
      const e = suche(w);
      assert.equal(e.vorschlaege.length, 6);
      pruefeAlle(e, w);
      assert.equal(new Set(e.vorschlaege.map(v => K.schreibe(v.strecke))).size, 6);
    });
  }
}

test('Vorschläge ohne Looping und mit zwei Loopings', () => {
  const ohne = { alle: false, loopings: 0, laenge: 2000, breite: 1000 };
  const a = suche(ohne, 3);
  assert.ok(a.vorschlaege.length >= 3);
  pruefeAlle(a, ohne);
  const zwei = { alle: false, loopings: 2, laenge: 3000, breite: 1500, bestand: { ...K.BESTAND, lo: 2 } };
  const b = suche(zwei, 3);
  assert.ok(b.vorschlaege.length >= 3);
  pruefeAlle(b, zwei);
});

test('Looping nach rechts versetzt', () => {
  const w = { alle: true, loopings: 1, laenge: 2500, breite: 1500, einstellungen: { loopingSeite: -1 } };
  const e = suche(w, 2);
  assert.ok(e.vorschlaege.length >= 2);
  pruefeAlle(e, w);
});

test('Erklärungen statt stiller Abstriche', () => {
  const g = w => {
    const e = suche({ laenge: 2500, breite: 1500, loopings: 1, alle: true, ...w });
    assert.deepEqual(e.vorschlaege, []);
    return e.gruende.map(x => x.text).join(' ');
  };
  assert.match(g({ loopings: 3 }), /3 Loopings, im Bestand: 1\. Es fehlen 2/);
  assert.match(g({ bestand: { ...K.BESTAND, vk: 0, ak: 0, ne: 1, na: 1 } }), /Es fehlen 270 Grad/);
  assert.match(g({ bestand: { ...K.BESTAND, lg: 1, kg: 0, vk: 0, ak: 0 } }), /Anlauf/);
  assert.match(g({ laenge: 700, breite: 500, bestand: { ...K.BESTAND, vk: 0, ak: 0 } }), /Anlauf von 1026 mm/);
  assert.match(g({ breite: 400 }), /zu schmal/);
  assert.match(g({ loopings: 0 }), /Ohne Looping .* geraden Anzahl/);
  assert.match(g({ bestand: { ...K.BESTAND, na: 3 } }), /nur paarweise/);
  assert.match(g({ bestand: { ...K.BESTAND, ak: 3 } }), /Links- und Rechtskurven/);
  assert.match(g({ laenge: 1200, breite: 800 }), /m²/);
});

test('Knapp zu wenig Platz: nächstliegende Größe wird genannt', () => {
  const e = suche({ alle: false, loopings: 1, laenge: 1500, breite: 570, bestand: { ...K.BESTAND, vk: 0, ak: 0 } }, 1, 1500);
  assert.equal(e.vorschlaege.length, 0);
  assert.ok(e.naechste && e.naechste.laenge > 1500);
});
