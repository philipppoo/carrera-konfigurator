/* Geometriekern: Teile, Lage, Kreisschluss, Überschneidungen, Regeln.
 *
 * Bewusst ein klassisches Skript (kein ES-Modul): so läuft die Seite auch per
 * Doppelklick auf index.html, und der Quelltext lässt sich in den Such-Worker
 * übernehmen (siehe js/suche-start.js).
 *
 * Koordinaten: Alle Teile liegen auf Richtungen in 45-Grad-Schritten. Jede
 * Koordinate ist damit exakt (a + b·√2)/2 · 57 mm mit ganzen Zahlen a, b.
 * Der Kreisschluss wird in ganzen Zahlen geprüft, also ohne Rundungsfehler.
 * y zeigt nach oben (mathematisch), links = +90 Grad.
 */
function kernFabrik(global) {
  'use strict';

  const EINHEIT = 57;          // mm, halbe Schienenbreite
  const BREITE = 114;
  const RADIUS = 171;
  const LANG = 342;            // eine lange Gerade
  const TOLERANZ = 2;          // mm, Berührung zählt nicht als Überschneidung
  const W2 = Math.SQRT2;

  // art: g = Gerade, k = Kurve, o = Looping. laenge in EINHEIT, achtel in 45 Grad
  const TEILE = {
    lg: { name: 'Lange Gerade', art: 'g', laenge: 6 },
    kg: { name: 'Kleine Gerade', art: 'g', laenge: 2 },
    vk: { name: 'Viertelkurve', art: 'k', achtel: 2 },
    ak: { name: 'Achtelkurve', art: 'k', achtel: 1 },
    ne: { name: 'Neigung Einfahrt', art: 'k', achtel: 1 },
    na: { name: 'Neigung Ausfahrt', art: 'k', achtel: 1 },
    lo: { name: 'Looping', art: 'o' },
    st: { name: 'Startschiene', art: 'g', laenge: 2 },
    rz: { name: 'Rundenzähler', art: 'g', laenge: 2 }
  };
  const BESTAND = { lg: 17, kg: 4, vk: 4, ak: 4, ne: 4, na: 4, lo: 1, st: 1, rz: 1 };
  const EINSTELLUNGEN = { loopingSeite: 1, anlauf: 1000, loopingBereich: 171 };

  const mm = teil => TEILE[teil.t].art === 'g' ? TEILE[teil.t].laenge * EINHEIT
    : TEILE[teil.t].art === 'k' ? TEILE[teil.t].achtel * Math.PI / 4 * RADIUS : 0;

  /* ---------- exakte Lage ---------- */
  const COS = [[2, 0], [0, 1], [0, 0], [0, -1], [-2, 0], [0, -1], [0, 0], [0, 1]];
  const richtung = r => ((r % 8) + 8) % 8;
  const cosE = r => COS[richtung(r)];
  const sinE = r => COS[richtung(r + 6)];

  // Punkt p = [xa, xb, ya, yb], um n Einheiten in Richtung r verschoben
  function schiebe(p, r, n) {
    const c = cosE(r), s = sinE(r);
    return [p[0] + n * c[0], p[1] + n * c[1], p[2] + n * s[0], p[3] + n * s[1]];
  }
  const xMm = p => (p[0] + p[1] * W2) / 2 * EINHEIT;
  const yMm = p => (p[2] + p[3] * W2) / 2 * EINHEIT;

  function weiter(lage, teil) {
    const def = TEILE[teil.t];
    if (def.art === 'g') return { p: schiebe(lage.p, lage.r, def.laenge), r: lage.r };
    if (def.art === 'o') return { p: schiebe(lage.p, lage.r + 2, 2 * teil.d), r: lage.r };
    const r2 = lage.r + def.achtel * teil.d;
    const mitte = schiebe(lage.p, lage.r + 2, 3 * teil.d);
    return { p: schiebe(mitte, r2 + 2, -3 * teil.d), r: richtung(r2) };
  }

  // Lagen aller Teile: Länge n + 1, der letzte Eintrag ist das offene Ende
  function lagen(strecke, dreh) {
    let l = { p: [0, 0, 0, 0], r: richtung(dreh || 0) };
    const alle = [l];
    for (const teil of strecke) alle.push(l = weiter(l, teil));
    return alle;
  }

  function schluss(strecke, dreh) {
    const alle = lagen(strecke, dreh), a = alle[0], e = alle[alle.length - 1];
    const dx = xMm(a.p) - xMm(e.p), dy = yMm(a.p) - yMm(e.p);
    const w = e.r * Math.PI / 4;
    const ortGleich = a.p.every((v, i) => v === e.p[i]);
    let drehung = richtung(a.r - e.r) * 45;
    if (drehung > 180) drehung -= 360;
    return {
      zu: strecke.length > 0 && ortGleich && a.r === e.r,
      // Lücke vom offenen Ende zum Anfang, aus Sicht des Fahrers
      vor: dx * Math.cos(w) + dy * Math.sin(w),
      links: -dx * Math.sin(w) + dy * Math.cos(w),
      abstand: Math.hypot(dx, dy), drehung
    };
  }

  /* ---------- Flächen ---------- */
  const CF = [1, W2 / 2, 0, -W2 / 2, -1, -W2 / 2, 0, W2 / 2];
  const cosR = r => CF[richtung(r)], sinR = r => CF[richtung(r + 6)];

  // konvexes Vieleck; achsen = Normalen der Kanten
  function vieleck(punkte, achsen) {
    let cx = 0, cy = 0, rad = 0;
    const n = punkte.length;
    for (let i = 0; i < n; i += 2) { cx += punkte[i]; cy += punkte[i + 1]; }
    cx /= n / 2; cy /= n / 2;
    for (let i = 0; i < n; i += 2) rad = Math.max(rad, Math.hypot(punkte[i] - cx, punkte[i + 1] - cy));
    return { p: punkte, a: achsen, cx, cy, rad };
  }
  // Rechteck in Fahrerkoordinaten: vor v0..v1, links l0..l1
  function rechteck(x, y, r, v0, v1, l0, l1) {
    const c = cosR(r), s = sinR(r), pt = (v, l) => [x + v * c - l * s, y + v * s + l * c];
    return vieleck([...pt(v0, l0), ...pt(v1, l0), ...pt(v1, l1), ...pt(v0, l1)], [c, s, -s, c]);
  }
  const SCHRITTE = 4;          // Teilflächen je Achtelkurve (Bogenfehler ca. 1 mm)
  function bogen(x, y, r, d, achtel) {
    const mx = x - RADIUS * d * sinR(r), my = y + RADIUS * d * cosR(r);
    const flaechen = [], n = SCHRITTE * achtel, schritt = d * Math.PI / 4 / SCHRITTE;
    const w0 = (r - 2 * d) * Math.PI / 4;
    const ri = RADIUS - BREITE / 2, ra = RADIUS + BREITE / 2;
    for (let i = 0; i < n; i++) {
      const a = w0 + i * schritt, b = a + schritt, m = a + schritt / 2;
      const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
      flaechen.push(vieleck(
        [mx + ri * ca, my + ri * sa, mx + ra * ca, my + ra * sa,
          mx + ra * cb, my + ra * sb, mx + ri * cb, my + ri * sb],
        [Math.cos(m), Math.sin(m), -sa, ca, -sb, cb]));
    }
    return flaechen;
  }

  // Form = Fläche eines Teils: f = Teilflächen, dazu Umkreis für schnelles Aussortieren
  function form(f, extra) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const v of f) for (let i = 0; i < v.p.length; i += 2) {
      const x = v.p[i], y = v.p[i + 1];
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    return Object.assign({ f, x0, y0, x1, y1, mm: 0, looping: false }, extra);
  }
  const formGerade = (x, y, r, laenge) =>
    form([rechteck(x, y, r, 0, laenge, -BREITE / 2, BREITE / 2)], { mm: laenge });
  const formKurve = (x, y, r, d, achtel) =>
    form(bogen(x, y, r, d, achtel), { mm: achtel * Math.PI / 4 * RADIUS });
  /* Der Looping ragt über beide Spuren. Vier Felder: davor/dahinter × Einfahrt-/
   * Ausfahrtspur. Feld 0 und 1 liegen auf der eigenen Zu- und Abfahrt, 2 und 3
   * daneben und müssen von allen Teilen frei bleiben. */
  function formLooping(x, y, r, d, bereich) {
    const h = BREITE / 2, neben = d > 0 ? [h, h + BREITE] : [-h - BREITE, -h];
    return form([
      rechteck(x, y, r, -bereich, 0, -h, h),
      rechteck(x, y, r, 0, bereich, neben[0], neben[1]),
      rechteck(x, y, r, -bereich, 0, neben[0], neben[1]),
      rechteck(x, y, r, 0, bereich, -h, h)
    ], { looping: true, bereich });
  }

  function trennt(a, b, achsen) {
    const p = a.p, q = b.p;
    for (let k = 0; k < achsen.length; k += 2) {
      const ax = achsen[k], ay = achsen[k + 1];
      let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
      for (let i = 0; i < p.length; i += 2) {
        const v = p[i] * ax + p[i + 1] * ay;
        if (v < a0) a0 = v; if (v > a1) a1 = v;
      }
      for (let i = 0; i < q.length; i += 2) {
        const v = q[i] * ax + q[i + 1] * ay;
        if (v < b0) b0 = v; if (v > b1) b1 = v;
      }
      if (Math.min(a1, b1) - Math.max(a0, b0) <= TOLERANZ) return true;
    }
    return false;
  }
  function schneiden(a, b) {
    const dx = a.cx - b.cx, dy = a.cy - b.cy, s = a.rad + b.rad;
    if (dx * dx + dy * dy >= s * s) return false;
    return !trennt(a, b, a.a) && !trennt(a, b, b.a);
  }

  /* Überschneidungen als Liste [i, j]. formen in Fahrtreihenfolge; ring = true,
   * wenn das letzte Teil an das erste anschließt. */
  function ueberschneidungen(formen, ring) {
    const n = formen.length, treffer = [];
    let frei = null; // je Looping: Teile, die in Feld 0 bzw. 1 liegen dürfen
    for (let i = 0; i < n; i++) {
      if (!formen[i].looping) continue;
      frei = frei || {};
      frei[i] = [new Set(), new Set()];
      for (const seite of [0, 1]) {
        let weg = 0;
        for (let s = 1; s < n && weg < formen[i].bereich; s++) {
          let j = seite ? i + s : i - s;
          if (j < 0 || j >= n) { if (!ring) break; j = (j + n) % n; }
          if (formen[j].looping) break;
          frei[i][seite].add(j);
          weg += formen[j].mm;
        }
      }
    }
    for (let i = 0; i < n; i++) {
      const a = formen[i];
      for (let j = i + 1; j < n; j++) {
        const b = formen[j];
        if (a.x1 - b.x0 <= TOLERANZ || b.x1 - a.x0 <= TOLERANZ ||
            a.y1 - b.y0 <= TOLERANZ || b.y1 - a.y0 <= TOLERANZ) continue;
        if (paar(a, b, frei && frei[i], frei && frei[j], i, j)) treffer.push([i, j]);
      }
    }
    return treffer;
  }
  function paar(a, b, freiA, freiB, i, j) {
    for (let k = 0; k < a.f.length; k++) {
      if (freiA && k < 2 && freiA[k].has(j)) continue;
      for (let m = 0; m < b.f.length; m++) {
        if (freiB && m < 2 && freiB[m].has(i)) continue;
        if (schneiden(a.f[k], b.f[m])) return true;
      }
    }
    return false;
  }

  function formen(strecke, dreh, bereich) {
    const alle = lagen(strecke, dreh);
    return strecke.map((teil, i) => {
      const x = xMm(alle[i].p), y = yMm(alle[i].p), r = alle[i].r, def = TEILE[teil.t];
      if (def.art === 'g') return formGerade(x, y, r, def.laenge * EINHEIT);
      if (def.art === 'k') return formKurve(x, y, r, teil.d, def.achtel);
      return formLooping(x, y, r, teil.d, bereich);
    });
  }

  function rahmen(fs) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const f of fs) {
      if (f.x0 < x0) x0 = f.x0; if (f.x1 > x1) x1 = f.x1;
      if (f.y0 < y0) y0 = f.y0; if (f.y1 > y1) y1 = f.y1;
    }
    return fs.length ? { x0, y0, x1, y1, l: x1 - x0, b: y1 - y0 } : { x0: 0, y0: 0, x1: 0, y1: 0, l: 0, b: 0 };
  }

  /* ---------- Zählen und Regeln ---------- */
  function zaehle(strecke) {
    const z = {};
    for (const k in TEILE) z[k] = 0;
    for (const teil of strecke) if (!teil.leer) z[teil.t]++;
    return z;
  }
  function reste(strecke, bestand) {
    const z = zaehle(strecke), r = {};
    for (const k in TEILE) r[k] = (bestand[k] || 0) - z[k];
    return r;
  }

  // Neigungskurven, die nicht als Einfahrt + Ausfahrt in gleicher Richtung liegen
  function neigungsfehler(strecke, ring) {
    const n = strecke.length, fehler = [];
    const hol = i => i >= 0 && i < n ? strecke[i] : ring && n > 1 ? strecke[(i + n) % n] : null;
    strecke.forEach((teil, i) => {
      if (teil.leer || !geneigt(teil)) return;
      const p = hol(teil.t === 'ne' ? i + 1 : i - 1);
      if (!p || p.leer || p.t !== (teil.t === 'ne' ? 'na' : 'ne') || p.d !== teil.d) fehler.push(i);
    });
    return fehler;
  }

  /* Gerade Strecke vor bzw. hinter Teil i bis zum nächsten Nicht-Geraden-Teil.
   * Platzhalter in Geraden zählen nicht mit. */
  function gerade(strecke, i, schritt, ring) {
    const n = strecke.length;
    let weg = 0;
    for (let s = 1; s < n; s++) {
      let j = i + s * schritt;
      if (j < 0 || j >= n) { if (!ring) break; j = (j + n) % n; }
      const teil = strecke[j];
      if (TEILE[teil.t].art !== 'g') return { mm: weg, teil, i: j };
      if (!teil.leer) weg += mm(teil);
    }
    return { mm: weg, teil: null };
  }
  const geneigt = teil => teil.t === 'ne' || teil.t === 'na';
  const flach = teil => teil.t === 'vk' || teil.t === 'ak';

  /* Anlauf je Looping: Liegt davor zuletzt eine Neigungskurve, gilt der
   * eingestellte Anlauf, sonst reicht eine lange Gerade. */
  function anlaeufe(strecke, ring, anlauf = EINSTELLUNGEN.anlauf) {
    const liste = [];
    strecke.forEach((teil, i) => {
      if (teil.t !== 'lo' || teil.leer) return;
      const v = gerade(strecke, i, -1, ring);
      const nachNeigung = !!v.teil && !v.teil.leer && geneigt(v.teil);
      liste.push({ i, mm: v.mm, noetig: nachNeigung ? anlauf : Math.min(anlauf, LANG) });
    });
    return liste;
  }

  // Flache Kurven, denen nach einer Neigungskurve die lange Gerade fehlt
  function kurvenfehler(strecke, ring) {
    const fehler = [];
    strecke.forEach((teil, i) => {
      if (teil.leer || !flach(teil)) return;
      let weg = 0, j = i;
      for (let s = 1; s < strecke.length; s++) {
        const v = gerade(strecke, j, -1, ring);
        weg += v.mm;
        if (!v.teil || v.teil.leer || weg >= LANG) return;
        if (v.teil.t !== 'lo') { if (geneigt(v.teil)) fehler.push(i); return; }
        j = v.i;
      }
    });
    return fehler;
  }

  function pruefe(strecke, opt) {
    const o = Object.assign({}, EINSTELLUNGEN, opt);
    const s = schluss(strecke, o.dreh);
    const fs = formen(strecke, o.dreh, o.loopingBereich);
    const erg = {
      schluss: s,
      laenge: strecke.reduce((sum, t) => sum + (t.leer ? 0 : mm(t)), 0),
      luecken: strecke.map((t, i) => i).filter(i => strecke[i].leer),
      rahmen: rahmen(fs),
      ueberschneidungen: ueberschneidungen(fs, s.zu),
      neigung: neigungsfehler(strecke, s.zu),
      kurven: kurvenfehler(strecke, s.zu),
      anlauf: anlaeufe(strecke, s.zu, o.anlauf).filter(a => a.mm < a.noetig),
      loopingSeite: strecke.map((t, i) => i).filter(i => strecke[i].t === 'lo' && !strecke[i].leer && strecke[i].d !== o.loopingSeite),
      fehlend: []
    };
    if (o.bestand) {
      const r = reste(strecke, o.bestand);
      for (const k in r) if (r[k] < 0) erg.fehlend.push({ t: k, anzahl: -r[k] });
    }
    erg.gueltig = s.zu && !erg.ueberschneidungen.length && !erg.neigung.length &&
      !erg.kurven.length && !erg.luecken.length && !erg.anlauf.length && !erg.loopingSeite.length && !erg.fehlend.length;
    return erg;
  }

  /* ---------- Umformen ---------- */
  const spiegele = strecke => strecke.map(t => Object.assign({}, t, t.d ? { d: -t.d } : null));

  // Kurzschrift: "3lg lo+ 2ne..." – Zahl, Kürzel, + links, - rechts, ? Platzhalter
  function lies(text) {
    const strecke = [];
    for (const wort of text.trim().split(/\s+/).filter(Boolean)) {
      const m = /^(\d*)([a-z]{2})([+-]?)(\??)$/.exec(wort);
      if (!m || !Object.prototype.hasOwnProperty.call(TEILE, m[2]) ||
          (TEILE[m[2]].art === 'g') !== (m[3] === '')) throw new Error('Unbekanntes Teil: ' + wort);
      for (let i = 0; i < (m[1] ? +m[1] : 1); i++) {
        const teil = m[3] ? { t: m[2], d: m[3] === '+' ? 1 : -1 } : { t: m[2] };
        if (m[4]) teil.leer = true;
        strecke.push(teil);
      }
    }
    return strecke;
  }
  const schreibe = strecke => strecke.map(t => t.t + (t.d ? (t.d > 0 ? '+' : '-') : '') + (t.leer ? '?' : '')).join(' ');

  const VORLAGE = lies('3lg lo+ 2lg 2ak+ 2lg ne+ na+ ne+ na+ lg kg 2ak- 3lg vk- vk- lg kg lg ' +
    'vk+ vk+ lg st rz 2kg lg ne+ na+ 2lg ne+ na+');

  /* ---------- Platzhalter ---------- */
  // Größe zum Verrechnen: Geraden in 114-mm-Feldern, Kurven in 45 Grad je Richtung
  function mass(teil) {
    const def = TEILE[teil.t];
    if (def.art === 'g') return { art: 'g', n: def.laenge / 2 };
    if (def.art === 'k') return { art: 'k' + teil.d, n: def.achtel };
    return { art: 'o' + teil.d, n: 1 };
  }
  // Teil i (bei Neigung das ganze Paar) wird zum Platzhalter
  function alsLuecke(strecke, i) {
    const n = strecke.length, teil = strecke[i], weg = [i];
    if (geneigt(teil)) {
      const j = teil.t === 'ne' ? (i + 1) % n : (i - 1 + n) % n;
      if (j !== i && geneigt(strecke[j]) && strecke[j].t !== teil.t && strecke[j].d === teil.d) weg.push(j);
    }
    return strecke.map((t, k) => weg.includes(k) ? Object.assign({}, t, { leer: true }) : t);
  }
  /* Setzt teile an die Stelle des Platzhalters i. Passende Nachbarlücken werden
   * mitbenutzt, was übrig bleibt, bleibt Platzhalter. Ist das Neue größer,
   * verschieben sich die folgenden Teile. */
  function fuelle(strecke, i, teile) {
    const art = mass(strecke[i]).art, neu = mass(teile[0]);
    let von = i, bis = i, platz = mass(strecke[i]).n;
    const bedarf = teile.reduce((s, t) => s + mass(t).n, 0);
    const passt = k => strecke[k] && strecke[k].leer && mass(strecke[k]).art === art;
    if (neu.art === art) {
      while (platz < bedarf && passt(bis + 1)) platz += mass(strecke[++bis]).n;
      while (platz < bedarf && passt(von - 1)) platz += mass(strecke[--von]).n;
    }
    const rest = [];
    if (neu.art === art && art[0] !== 'o') {
      for (let k = bedarf; k < platz; k++) {
        rest.push(art === 'g' ? { t: 'kg', leer: true } : { t: 'ak', d: strecke[i].d, leer: true });
      }
    }
    return {
      strecke: [...strecke.slice(0, von), ...teile, ...rest, ...strecke.slice(bis + 1)],
      erste: von, ende: von + teile.length - 1
    };
  }

  global.Kern = {
    EINHEIT, BREITE, RADIUS, TEILE, BESTAND, EINSTELLUNGEN, VORLAGE,
    mm, richtung, cosR, sinR, xMm, yMm, lagen, weiter, schluss, formen, formGerade, formKurve, formLooping,
    ueberschneidungen, rahmen, zaehle, reste, neigungsfehler, kurvenfehler, anlaeufe, alsLuecke, fuelle, LANG, pruefe, spiegele, lies, schreibe
  };
}
kernFabrik(typeof self !== 'undefined' ? self : globalThis);
if (typeof module !== 'undefined') module.exports = globalThis.Kern;
