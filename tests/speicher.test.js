'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const K = require('../js/kern.js');
const S = require('../js/speicher.js');

test('Speicher: Strecke hin und zurück', () => {
  const s = { name: 'Test', strecke: K.VORLAGE, dreh: 3 };
  assert.deepEqual(S.strecke(JSON.parse(JSON.stringify(S.alsRoh(s)))), s);
});
test('Speicher: kaputte Daten werden zu Startwerten oder verworfen', () => {
  assert.deepEqual(S.bestand(null), K.BESTAND);
  assert.deepEqual(S.bestand({ lg: -3, kg: 'x', vk: 7 }), { ...K.BESTAND, vk: 7 });
  assert.deepEqual(S.einstellungen('quatsch'), K.EINSTELLUNGEN);
  assert.equal(S.wuensche({ stil: 'fliegend' }).stil, 'lang');
  assert.equal(S.strecke({ teile: 'lg zz' }), null);
  assert.deepEqual(S.favoriten({}), []);
  assert.equal(S.favoriten([null, { teile: 'lg' }, 5]).length, 1);
});
