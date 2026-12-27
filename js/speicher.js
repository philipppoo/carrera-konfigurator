/* localStorage mit Prüfung: Kaputte oder fremde Daten dürfen die Seite nicht stoppen. */
function speicherFabrik(global) {
  'use strict';
  const K = global.Kern, VOR = 'carrera-konfigurator.';

  function lade(name) {
    try { return JSON.parse(global.localStorage.getItem(VOR + name)); } catch (e) { return null; }
  }
  function sichere(name, wert) {
    try { global.localStorage.setItem(VOR + name, JSON.stringify(wert)); return true; } catch (e) { return false; }
  }

  const obj = v => v && typeof v === 'object' ? v : {};
  const zahl = (v, min, max, ersatz) => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? Math.round(v) : ersatz;

  function bestand(roh) {
    const b = {};
    for (const k in K.BESTAND) b[k] = zahl(obj(roh)[k], 0, 99, K.BESTAND[k]);
    return b;
  }
  function einstellungen(roh) {
    const r = obj(roh), s = K.EINSTELLUNGEN;
    return {
      loopingSeite: r.loopingSeite === -1 ? -1 : 1,
      anlauf: zahl(r.anlauf, 0, 5000, s.anlauf),
      loopingBereich: zahl(r.loopingBereich, 0, 600, s.loopingBereich)
    };
  }
  function wuensche(roh) {
    const r = obj(roh);
    return {
      laenge: zahl(r.laenge, 400, 20000, 2500), breite: zahl(r.breite, 400, 20000, 1500),
      stil: ['lang', 'kurvig', 'schnell'].includes(r.stil) ? r.stil : 'lang',
      alle: r.alle !== false, loopings: zahl(r.loopings, 0, 20, 1)
    };
  }
  // Strecken werden in Kurzschrift gespeichert; null, wenn unlesbar
  function strecke(roh) {
    const r = obj(roh);
    if (typeof r.teile !== 'string') return null;
    try {
      const s = K.lies(r.teile);
      if (s.length > 500) return null;
      return { name: String(r.name || 'Ohne Namen').slice(0, 60), strecke: s, dreh: zahl(r.dreh, 0, 7, 0) };
    } catch (e) { return null; }
  }
  const alsRoh = s => ({ name: s.name, teile: K.schreibe(s.strecke), dreh: s.dreh });
  const favoriten = roh => Array.isArray(roh) ? roh.map(strecke).filter(Boolean) : [];

  global.Speicher = { lade, sichere, bestand, einstellungen, wuensche, strecke, alsRoh, favoriten };
}
speicherFabrik(typeof self !== 'undefined' ? self : globalThis);
if (typeof module !== 'undefined') module.exports = globalThis.Speicher;
