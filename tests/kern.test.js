'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const K = require('../js/kern.js');
const nah = (a, b, tol = 1e-6) => assert.ok(Math.abs(a - b) <= tol, `${a} ≠ ${b}`);
const ende = text => {
  const l = K.lagen(K.lies(text)).at(-1);
  return [K.xMm(l.p), K.yMm(l.p), l.r * 45];
};

test('Geometrie: Endpunkte der einzelnen Teile', () => {
  const faelle = {
    'lg': [342, 0, 0], 'kg': [114, 0, 0], 'st': [114, 0, 0], 'rz': [114, 0, 0],
    'vk+': [171, 171, 90], 'vk-': [171, -171, 270],
    'ak+': [171 * Math.SQRT1_2, 171 * (1 - Math.SQRT1_2), 45],
    'ak-': [171 * Math.SQRT1_2, -171 * (1 - Math.SQRT1_2), 315],
    'ne+ na+': [171, 171, 90],
    'lo+': [0, 114, 0], 'lo-': [0, -114, 0]
  };
  for (const [text, soll] of Object.entries(faelle)) ende(text).forEach((v, i) => nah(v, soll[i]));
});

test('Geometrie: Außen- und Innendurchmesser der Kurven', () => {
  const kreis = K.lies('4vk+');
  const r = K.pruefe(kreis).rahmen;
  nah(r.l, 456); nah(r.b, 456);
  // kleinster Abstand zur Kreismitte (0 | 171) = Innenradius
  const innen = Math.min(...K.formen(kreis, 0, 171).flatMap(f => f.f)
    .map(f => Math.hypot(f.p[0], f.p[1] - 171)));
  nah(innen, 114);
});

test('Vorlage "Meine erste Strecke" schließt exakt und ist gültig', () => {
  const p = K.pruefe(K.VORLAGE, { bestand: K.BESTAND });
  assert.equal(p.schluss.zu, true);
  assert.equal(p.schluss.abstand, 0);
  assert.equal(p.schluss.drehung, 0);
  assert.deepEqual(p.ueberschneidungen, []);
  assert.equal(p.gueltig, true);
  nah(p.rahmen.l, 2166); nah(p.rahmen.b, 1254);
  assert.ok(Object.values(K.reste(K.VORLAGE, K.BESTAND)).every(n => n === 0));
});

test('Vorlage schließt in allen Drehungen und gespiegelt', () => {
  for (let dreh = 0; dreh < 8; dreh++) {
    assert.equal(K.pruefe(K.VORLAGE, { dreh }).gueltig, true);
    const sp = K.pruefe(K.spiegele(K.VORLAGE), { dreh, loopingSeite: -1 });
    assert.equal(sp.gueltig, true);
  }
});

test('Vorlage schließt nicht, wenn der Looping zur anderen Seite versetzt', () => {
  const p = K.pruefe(K.VORLAGE.map(t => t.t === 'lo' ? { t: 'lo', d: -1 } : t));
  assert.equal(p.schluss.zu, false);
  nah(p.schluss.abstand, 228);
  assert.equal(p.loopingSeite.length, 1);
});

test('Kreisschluss: Kreis, Oval, Diagonalen, offene und falsch gedrehte Strecke', () => {
  const zu = t => K.schluss(K.lies(t)).zu;
  assert.ok(zu('4vk+')); assert.ok(zu('8ak-'));
  assert.ok(zu('lg 2vk+ lg 2vk+'));
  assert.ok(zu('ak+ lg ak+ kg ak+ lg ak+ kg ak+ lg ak+ kg ak+ lg ak+ kg'));
  assert.ok(!zu('lg 2vk+ kg 2vk+'));
  assert.ok(!zu('3vk+')); assert.ok(!zu(''));
  // gleicher Ort, falsche Richtung zählt nicht als geschlossen
  const s = K.schluss(K.lies('vk+ vk+ vk+'));
  assert.equal(s.drehung, 90);
  nah(s.vor, 171); nah(s.links, 171);
});

test('Überschneidungen: Kreuzung ja, Berührung nein', () => {
  const treffer = t => K.pruefe(K.lies(t)).ueberschneidungen;
  assert.ok(treffer('lg lg vk+ vk+ vk+ lg lg').length > 0);
  assert.deepEqual(treffer('2lg 2vk+ 2lg 2vk+'), []);
  // zwei Gegengeraden mit genau 114 mm Mittenabstand berühren sich nur
  const f = [K.formGerade(0, 0, 0, 342), K.formGerade(342, 114, 4, 342)];
  assert.deepEqual(K.ueberschneidungen(f, false), []);
  f[1] = K.formGerade(342, 110, 4, 342);
  assert.deepEqual(K.ueberschneidungen(f, false), [[0, 1]]);
});

test('Überschneidungen: Bereich neben dem Looping muss frei bleiben', () => {
  const basis = [K.formGerade(-1026, 0, 0, 1026), K.formLooping(0, 0, 0, 1, 171), K.formGerade(0, 114, 0, 342)];
  assert.deepEqual(K.ueberschneidungen(basis, false), []);
  const mit = f => K.ueberschneidungen([...basis, f], false);
  assert.deepEqual(mit(K.formGerade(342, 0, 4, 342)), [[1, 3]]);   // hinter dem Looping, Einfahrtspur
  assert.deepEqual(mit(K.formGerade(-100, 114, 4, 342)), [[1, 3]]); // vor dem Looping, Ausfahrtspur
  assert.deepEqual(mit(K.formGerade(300, 228, 4, 342)), []);
  assert.deepEqual(mit(K.formGerade(-171, 114, 4, 342)), []);
  // Rechtskurve direkt nach dem Linksversatz fährt in den Looping
  assert.ok(K.pruefe(K.lies('3lg lo+ vk-')).ueberschneidungen.length > 0);
  assert.deepEqual(K.pruefe(K.lies('3lg lo+ vk+')).ueberschneidungen, []);
});

test('Regeln: Neigung nur als Paar in gleicher Richtung, auch über den Anfang hinweg', () => {
  const f = (t, ring) => K.neigungsfehler(K.lies(t), ring);
  assert.deepEqual(f('ne+ na+'), []);
  assert.deepEqual(f('ne+ na-'), [0, 1]);
  assert.deepEqual(f('ne+ lg na+'), [0, 2]);
  assert.deepEqual(f('na+ ne+'), [0, 1]);
  assert.deepEqual(f('na+ lg ne+', true), []);
});

test('Regeln: Anlauf vor dem Looping', () => {
  const nach = t => K.pruefe(K.lies(t)).anlauf;
  assert.deepEqual(nach('ne+ na+ 2lg lo+ lg'), [{ i: 4, mm: 684, noetig: 1000 }]);
  assert.deepEqual(K.pruefe(K.lies('ne+ na+ 2lg lo+'), { anlauf: 600 }).anlauf, []);
  assert.deepEqual(nach('ne+ na+ 2lg st rz kg lo+'), []);
  // ohne Neigung davor reicht eine lange Gerade
  assert.deepEqual(nach('ak+ lg lo+'), []);
  assert.deepEqual(nach('ne+ na+ lg ak+ lg lo+'), []);
  assert.deepEqual(nach('ak+ 2kg lo+'), [{ i: 3, mm: 228, noetig: 342 }]);
  // beginnt die Liste mitten im Anlauf, zählt das Ende der Runde mit
  const v = K.VORLAGE, gedreht = [...v.slice(2), ...v.slice(0, 2)];
  assert.equal(K.pruefe(gedreht).gueltig, true);
  // ein zweiter Looping braucht seinen eigenen Anlauf
  assert.equal(K.pruefe(K.lies('3lg lo+ kg lo+')).anlauf.length, 1);
});

test('Regeln: nach einer Neigungskurve keine flache Kurve ohne lange Gerade', () => {
  const f = (t, ring) => K.kurvenfehler(K.lies(t), ring);
  assert.deepEqual(f('ne+ na+ ak+'), [2]);
  assert.deepEqual(f('ne+ na+ 2kg vk-'), [4]);
  assert.deepEqual(f('ne+ na+ lg ak+ ak+'), []);
  assert.deepEqual(f('ne+ na+ st rz kg ak+'), []);
  assert.deepEqual(f('ak+ ne+ na+ ne+ na+'), []);
  assert.deepEqual(f('ak+ ne+ na+', true), [0]);
});

test('Platzhalter: Entfernen lässt die übrige Strecke liegen', () => {
  const v = K.VORLAGE, l = K.alsLuecke(v, 0);
  assert.deepEqual(K.lagen(l), K.lagen(v));
  assert.equal(K.zaehle(l).lg, K.zaehle(v).lg - 1);
  const p = K.pruefe(l);
  assert.deepEqual([p.schluss.zu, p.gueltig, p.luecken], [true, false, [0]]);
  assert.deepEqual(K.lies(K.schreibe(l)), l);
  // Neigung geht immer als Paar
  assert.equal(K.schreibe(K.alsLuecke(K.lies('lg ne+ na+'), 2)), 'lg ne+? na+?');
});

test('Platzhalter füllen: kleiner, gleich groß, mit Nachbarlücke', () => {
  const f = (s, i, t) => K.schreibe(K.fuelle(K.lies(s), i, K.lies(t)).strecke);
  assert.equal(f('lg? vk+', 0, 'kg'), 'kg kg? kg? vk+');
  assert.equal(f('kg kg? kg? vk+', 1, 'st'), 'kg st kg? vk+');
  assert.equal(f('kg? kg? kg? vk+', 1, 'lg'), 'lg vk+');
  assert.equal(f('ne+? na+?', 0, 'vk+'), 'vk+');
  assert.equal(f('vk+? lg', 0, 'ak+'), 'ak+ ak+? lg');
  // passt nicht: ersetzt nur den Platzhalter
  assert.equal(f('kg? vk+', 0, 'lg'), 'lg vk+');
  assert.equal(f('lg? vk+', 0, 'ak-'), 'ak- vk+');
});

test('Bestand: fehlende Teile werden gemeldet', () => {
  const p = K.pruefe(K.VORLAGE, { bestand: { ...K.BESTAND, lg: 15 } });
  assert.deepEqual(p.fehlend, [{ t: 'lg', anzahl: 2 }]);
  assert.equal(p.gueltig, false);
});

test('Kurzschrift: hin und zurück, Unsinn wird abgelehnt', () => {
  assert.deepEqual(K.lies(K.schreibe(K.VORLAGE)), K.VORLAGE);
  for (const t of ['xx', 'lg+', 'vk', 'lo']) assert.throws(() => K.lies(t));
});
