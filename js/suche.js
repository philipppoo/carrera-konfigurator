/* Streckensuche (läuft im Worker, siehe suche-start.js).
 *
 * Idee: Eine Strecke ist ein Ring aus Blöcken (Kurven, Neigungspaare, Loopings)
 * mit Lücken dazwischen, in denen Geraden liegen. Der Beitrag der Kurven zum
 * Kreisschluss ist immer ein Vielfaches von 114 mm je Achse. Damit wird zu einer
 * zufälligen Blockfolge die Verteilung der Geraden so gewählt, dass der Ring
 * exakt schließt. Danach verschiebt eine lokale Suche Geraden (und tauscht
 * Blöcke), bis nichts mehr überschneidet und der Platz reicht. Der Kreisschluss
 * bleibt dabei in jedem Schritt erhalten.
 */
function sucheFabrik(global) {
  'use strict';
  const K = global.Kern;
  const FELD = 114;

  const zufall = seed => () => {            // mulberry32, für wiederholbare Tests
    seed = (seed + 0x6D2B79F5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  const ACHTEL = { V: 2, A: 1, N: 2, O: 0 };

  /* ---------- Vorprüfung mit Begründung ---------- */
  function vorpruefung(w) {
    const b = w.bestand, e = w.einstellungen, gruende = [];
    const paare = Math.min(b.ne, b.na), achtel = 2 * b.vk + b.ak + 2 * paare;
    const einser = b.kg + b.st + b.rz, felder = 3 * b.lg + einser;
    const n = (z, eins, viele) => `${z} ${z === 1 ? eins : viele}`;
    const sag = (text, tipp) => gruende.push({ text, tipp });

    if (w.loopings > b.lo) {
      sag(`Gewünscht: ${n(w.loopings, 'Looping', 'Loopings')}, im Bestand: ${b.lo}. ${w.loopings - b.lo === 1 ? 'Es fehlt 1' : 'Es fehlen ' + (w.loopings - b.lo)}.`, 'loopings');
    }
    if (achtel < 8) {
      sag(`Für einen Rundkurs sind Kurven mit zusammen mindestens 360 Grad nötig. Dein Bestand ergibt ${achtel * 45} Grad. Es fehlen ${360 - achtel * 45} Grad, z. B. ${n(Math.ceil((8 - achtel) / 2), 'Viertelkurve', 'Viertelkurven')}.`);
    }
    // ohne flache Kurven liegt vor jedem Looping eine Neigung
    const anlauf = Math.ceil((b.vk + b.ak > 0 ? Math.min(e.anlauf, K.LANG) : e.anlauf) / FELD - 1e-9);
    if (w.loopings > 0 && felder < anlauf * w.loopings) {
      sag(`${n(w.loopings, 'Looping braucht', 'Loopings brauchen')} zusammen mindestens ${anlauf * w.loopings * FELD} mm Gerade als Anlauf. Vorhanden sind ${felder * FELD} mm.`);
    }
    const lang = Math.max(w.laenge, w.breite), kurz = Math.min(w.laenge, w.breite);
    if (kurz < 456) {
      sag(`Der Platz ist zu schmal: Schon ein Kreis braucht 45,6 × 45,6 cm.`);
    } else if (w.loopings > 0 && Math.hypot(lang, kurz) < anlauf * FELD + FELD) {
      sag(`Der Anlauf von ${anlauf * FELD} mm vor dem Looping passt nicht in ${lang / 10} × ${kurz / 10} cm.`);
    }
    if (w.alle && !gruende.length) {
      if (b.ne !== b.na) {
        sag(`Neigungskurven gehen nur paarweise. Du hast ${b.ne}x Einfahrt und ${b.na}x Ausfahrt, also ${Math.abs(b.ne - b.na) === 1 ? 'bleibt 1' : 'bleiben ' + Math.abs(b.ne - b.na)} übrig.`, 'reste');
      }
      const r = (achtel - 8) / 2;
      const rechtsGeht = r === Math.floor(r) && (r % 2 === 0 || b.ak > 0) && (2 * b.vk + 2 * paare >= r - b.ak);
      if (!rechtsGeht) {
        sag(`Alle Kurven zusammen ergeben ${achtel * 45} Grad. Daraus lassen sich keine Links- und Rechtskurven bilden, die am Ende genau 360 Grad ergeben.`, 'reste');
      }
      // Je Achse müssen Hin- und Rückweg gleich sein; nur Loopings verschieben um
      // ein einzelnes 114er-Feld. Also: Felder und Loopings beide gerade oder beide ungerade.
      if ((felder - w.loopings) % 2 !== 0) {
        sag(`Alle Geraden zusammen sind ${felder} × 114 mm lang. ${w.loopings ? 'Mit ' + n(w.loopings, 'Looping', 'Loopings') : 'Ohne Looping'} schließt der Kreis aber nur bei einer ${w.loopings % 2 ? 'ungeraden' : 'geraden'} Anzahl von 114-mm-Stücken. Mindestens eine Gerade muss übrig bleiben.`, 'reste');
      }
      const flaeche = (felder * FELD + achtel * Math.PI / 4 * K.RADIUS) * FELD;
      if (flaeche > w.laenge * w.breite) {
        sag(`Alle Teile zusammen bedecken ${(flaeche / 1e6).toFixed(2).replace('.', ',')} m². Dein Platz hat nur ${(w.laenge * w.breite / 1e6).toFixed(2).replace('.', ',')} m².`, 'reste');
      }
    }
    return gruende;
  }

  /* ---------- Suche ---------- */
  function erstelle(wunsch) {
    const w = Object.assign({ loopings: 0, alle: true, stil: 'lang', laenge: 2500, breite: 1500, anzahl: 6 }, wunsch);
    w.einstellungen = Object.assign({}, K.EINSTELLUNGEN, wunsch.einstellungen);
    w.bestand = Object.assign({ lg: 0, kg: 0, vk: 0, ak: 0, ne: 0, na: 0, lo: 0, st: 0, rz: 0 }, wunsch.bestand);
    const rnd = zufall(w.seed === undefined ? (Math.random() * 2 ** 31) | 0 : w.seed);
    const ganz = n => Math.floor(rnd() * n);
    const mische = a => { for (let i = a.length - 1; i > 0; i--) { const j = ganz(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const b = w.bestand, e = w.einstellungen;
    const paare = Math.min(b.ne, b.na), pflicht = w.alle ? b.st + b.rz : Math.min(1, b.st) + Math.min(1, b.rz);
    const einserMax = b.kg + (w.alle ? b.st + b.rz : pflicht);
    const anlauf = Math.ceil(e.anlauf / FELD - 1e-9);
    const langFelder = K.LANG / FELD;
    // Mindestzahl 114er-Felder in der Lücke vor Block i
    const mindest = (bl, i) => {
      const nachNeigung = bl[(i + bl.length - 1) % bl.length].k === 'N';
      if (bl[i].k === 'O') return nachNeigung ? anlauf : Math.min(anlauf, langFelder);
      return nachNeigung && bl[i].k !== 'N' ? langFelder : 0;
    };
    const grossL = Math.max(w.laenge, w.breite), kleinB = Math.min(w.laenge, w.breite);
    const gruende = vorpruefung(w);

    const pool = [];                        // gültige Strecken
    const bekannt = new Set();
    let naechste = null;                    // gültig bis auf den Platz
    let versuche = 0, elite = [];

    // Teilmenge mit Summe ziel (in Achteln) als Gegenkurven
    function waehleGegen(bl, ziel) {
      const idx = mische(bl.map((_, i) => i).filter(i => ACHTEL[bl[i].k]));
      const aus = new Set();
      for (const i of idx) if (ACHTEL[bl[i].k] <= ziel && ACHTEL[bl[i].k] === 2) { if (rnd() < 0.8) { aus.add(i); ziel -= 2; } }
      for (const i of idx) if (!aus.has(i) && ACHTEL[bl[i].k] <= ziel) { aus.add(i); ziel -= ACHTEL[bl[i].k]; }
      return ziel === 0 ? aus : null;
    }

    function neueBloecke() {
      let v = b.vk, a = b.ak, n = paare;
      if (!w.alle) {
        const sparen = w.stil === 'kurvig' ? 0.35 : w.stil === 'schnell' ? 0.8 : 0.6;
        if (rnd() < sparen) { v = ganz(b.vk + 1); a = ganz(b.ak + 1); n = w.stil === 'schnell' ? paare - ganz(Math.min(2, paare + 1)) : ganz(paare + 1); }
        if ((a & 1)) a--;
        if (2 * v + a + 2 * n < 8) return null;
      }
      const bl = [];
      for (let i = 0; i < v; i++) bl.push({ k: 'V' });
      for (let i = 0; i < a; i++) bl.push({ k: 'A' });
      for (let i = 0; i < n; i++) bl.push({ k: 'N' });
      const summe = 2 * v + a + 2 * n;
      if (summe < 8 || summe % 2) return null;
      const gegen = waehleGegen(bl, (summe - 8) / 2);
      if (!gegen) return null;
      const haupt = rnd() < 0.5 ? 1 : -1;
      bl.forEach((x, i) => { x.d = gegen.has(i) ? -haupt : haupt; });
      mische(bl);
      if (w.stil === 'schnell' && rnd() < 0.7) {   // Gegenkurven bündeln = weniger Richtungswechsel
        const g = bl.filter(x => x.d !== haupt), h = bl.filter(x => x.d === haupt);
        const s = ganz(h.length + 1);
        bl.splice(0, bl.length, ...h.slice(0, s), ...g, ...h.slice(s));
      }
      for (let i = 0; i < w.loopings; i++) bl.splice(ganz(bl.length + 1), 0, { k: 'O', d: e.loopingSeite });
      return bl;
    }

    // Richtung je Lücke (Lücke g liegt vor Block g) und Bedarf je Achse
    function geruest(bl) {
      const n = bl.length, r = new Array(n);
      let lage = { p: [0, 0, 0, 0], r: 0 };
      for (let i = 0; i < n; i++) {
        r[i] = lage.r;
        const x = bl[i];
        if (x.k === 'O') lage = K.weiter(lage, { t: 'lo', d: x.d });
        else for (let j = 0; j < ACHTEL[x.k]; j++) lage = K.weiter(lage, { t: 'ak', d: x.d });
      }
      const [xa, xb, ya, yb] = lage.p;
      // fehlende 114er-Felder in Richtung 0, 45, 90, 135 Grad
      return { r, bedarf: [-xa / 4, -(xb + yb) / 4, -ya / 4, -(yb - xb) / 4] };
    }

    // Verteilt lange (a) und kurze (b) Geraden so, dass der Ring schließt
    function verteile(bl, ger, langZahl, kurzZahl) {
      const n = bl.length, je = [[], [], [], [], [], [], [], []];
      for (let g = 0; g < n; g++) je[ger.r[g]].push(g);
      const lg = new Array(n).fill(0), kg = new Array(n).fill(0);
      const offen = ger.bedarf.slice();
      let restL = langZahl, restK = kurzZahl;
      const setze = (g, istLang, zahl) => {
        (istLang ? lg : kg)[g] += zahl;
        if (istLang) restL -= zahl; else restK -= zahl;
        const r = ger.r[g];
        offen[r % 4] -= (istLang ? 3 : 1) * zahl * (r < 4 ? 1 : -1);
      };
      for (let g = 0; g < n; g++) {
        const m = mindest(bl, g);
        if (!m) continue;
        let l = Math.min(Math.floor(m / 3), restL), k = m - 3 * l;
        if (k > restK) { l++; k = 0; }
        if (l > restL) return null;
        setze(g, true, l); if (k) setze(g, false, k);
      }
      const geht = r => je[r].length > 0;
      const wahl = r => je[r][ganz(je[r].length)];
      // Reste modulo 3 mit kurzen Geraden ausgleichen
      for (const ax of mische([0, 1, 2, 3])) {
        let m = ((offen[ax] % 3) + 3) % 3;
        if (!m) continue;
        const plus = { r: ax, z: m }, minus = { r: ax + 4, z: 3 - m };
        let opt = [plus, minus].filter(o => geht(o.r) && o.z <= restK);
        if (!opt.length) return null;
        const o = opt[ganz(opt.length)];
        for (let i = 0; i < o.z; i++) setze(wahl(o.r), false, 1);
      }
      for (let ax = 0; ax < 4; ax++) {
        const z = offen[ax] / 3, r = z > 0 ? ax : ax + 4;
        if (!z) continue;
        if (!geht(r) || Math.abs(z) > restL) return null;
        for (let i = 0; i < Math.abs(z); i++) setze(wahl(r), true, 1);
      }
      const achsen = [0, 1, 2, 3].filter(ax => geht(ax) && geht(ax + 4));
      if (!achsen.length) return (w.alle && (restL || restK)) ? null : { lg, kg };
      const paar = istLang => { const ax = achsen[ganz(achsen.length)]; setze(wahl(ax), istLang, 1); setze(wahl(ax + 4), istLang, 1); };
      // drei kurze gegen eine lange, falls beide Reste ungerade sind
      if (restL % 2 && restK % 2) {
        if (restK < 3) return w.alle ? null : { lg, kg };
        const ax = achsen[ganz(achsen.length)], s = rnd() < 0.5 ? 0 : 4;
        setze(wahl(ax + s), true, 1);
        for (let i = 0; i < 3; i++) setze(wahl(ax + 4 - s), false, 1);
      }
      while (restL >= 2) paar(true);
      while (restK >= 2) paar(false);
      if (w.alle && (restL || restK)) return null;
      return { lg, kg };
    }

    function formen(z) {
      const fs = [];
      let x = 0, y = 0, r = 0;
      for (let i = 0; i < z.bl.length; i++) {
        const l = (3 * z.lg[i] + z.kg[i]) * FELD;
        if (l) { fs.push(K.formGerade(x, y, r, l)); x += l * K.cosR(r); y += l * K.sinR(r); }
        const q = z.bl[i];
        if (q.k === 'O') {
          fs.push(K.formLooping(x, y, r, q.d, e.loopingBereich));
          x -= FELD * q.d * K.sinR(r); y += FELD * q.d * K.cosR(r);
        } else {
          const a = ACHTEL[q.k];
          fs.push(K.formKurve(x, y, r, q.d, a));
          const R = K.RADIUS * q.d, mx = x - R * K.sinR(r), my = y + R * K.cosR(r);
          r = K.richtung(r + a * q.d);
          x = mx + R * K.sinR(r); y = my - R * K.cosR(r);
        }
      }
      return fs;
    }
    function masse(fs) {               // Platzbedarf gerade und um 45 Grad gedreht
      const r = K.rahmen(fs);
      let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
      for (const f of fs) for (const p of f.f) for (let i = 0; i < p.p.length; i += 2) {
        const u = (p.p[i] - p.p[i + 1]) * Math.SQRT1_2, v = (p.p[i] + p.p[i + 1]) * Math.SQRT1_2;
        if (u < u0) u0 = u; if (u > u1) u1 = u; if (v < v0) v0 = v; if (v > v1) v1 = v;
      }
      const mass = (l, b, dreh) => {
        const lang = Math.max(l, b), kurz = Math.min(l, b);
        return { lang, kurz, dreh: l >= b ? dreh : dreh + 2, zuviel: Math.max(0, lang - grossL - 0.5) + Math.max(0, kurz - kleinB - 0.5) };
      };
      const m0 = mass(r.l, r.b, 0), m1 = mass(u1 - u0, v1 - v0, 1);
      return m1.zuviel < m0.zuviel ? m1 : m0;
    }
    function stilwert(z) {             // höher = passt besser zum Stil
      const n = z.bl.length;
      let felder = 0, quadrat = 0, laengste = 0, luecken = 0, wechsel = 0, vorher = 0, flach = 0, erste = 0, achtel = 0;
      for (let i = 0; i < n; i++) {
        const l = 3 * z.lg[i] + z.kg[i], q = z.bl[i];
        felder += l; quadrat += l * l; if (l > laengste) laengste = l; if (l) luecken++;
        if (q.k === 'O') continue;
        achtel += ACHTEL[q.k];
        if (q.k !== 'N') flach += ACHTEL[q.k];
        if (!erste) erste = q.d;
        if (vorher && vorher !== q.d) wechsel++;
        vorher = q.d;
      }
      if (vorher !== erste) wechsel++;
      const mmLaenge = felder * FELD + achtel * Math.PI / 4 * K.RADIUS;
      if (w.stil === 'kurvig') return achtel * 1.2 + wechsel * 1.5 + luecken * 0.6 - laengste * 0.25;
      if (w.stil === 'schnell') return quadrat / (felder + 1) * 0.9 + mmLaenge / 1500 - wechsel * 1.2 - flach * 0.25;
      return mmLaenge / 400 + laengste * 0.25 - wechsel * 0.2;
    }
    function bewerte(z) {
      const fs = formen(z);
      const u = K.ueberschneidungen(fs, true).length;
      const m = masse(fs);
      z.u = u; z.m = m;
      z.kosten = u + m.zuviel / 150;
      return z;
    }

    const kopie = z => ({ bl: z.bl, r: z.r, lg: z.lg.slice(), kg: z.kg.slice() });
    const lueckenOk = z => z.bl.every((q, i) => 3 * z.lg[i] + z.kg[i] >= mindest(z.bl, i));

    // Ein Schritt der lokalen Suche; der Kreisschluss bleibt erhalten
    function nachbar(z) {
      const n = z.bl.length, y = kopie(z), art = rnd();
      const feld = (rnd() * (z.kurz + z.lang) < z.kurz) ? y.kg : y.lg;
      const g = ganz(n);
      if (!feld[g]) return null;
      if (art < 0.45) {                // eine Gerade in eine gleich gerichtete Lücke
        const ziel = [];
        for (let i = 0; i < n; i++) if (i !== g && z.r[i] === z.r[g]) ziel.push(i);
        if (!ziel.length) return null;
        const t = ziel[ganz(ziel.length)], m = rnd() < 0.3 ? feld[g] : 1;
        feld[g] -= m; feld[t] += m;
      } else {                         // ein Gegenpaar auf andere Richtungen
        const gegen = [];
        for (let i = 0; i < n; i++) if (z.r[i] === (z.r[g] + 4) % 8 && feld[i]) gegen.push(i);
        if (!gegen.length) return null;
        const h = gegen[ganz(gegen.length)], s = ganz(n), partner = [];
        for (let i = 0; i < n; i++) if (z.r[i] === (z.r[s] + 4) % 8) partner.push(i);
        if (!partner.length) return null;
        feld[g]--; feld[h]--; feld[s]++; feld[partner[ganz(partner.length)]]++;
      }
      return lueckenOk(y) ? y : null;
    }

    function start(bl) {
      const ger = geruest(bl);
      let l = b.lg, k = einserMax;
      if (!w.alle) {
        if (rnd() < 0.75) { l = ganz(b.lg + 1); }
        k = pflicht + ganz(einserMax - pflicht + 1);
      }
      for (let i = 0; i < 6; i++) {
        const v = verteile(bl, ger, l, k);
        if (!v) continue;
        const z = { bl, r: ger.r, lg: v.lg, kg: v.kg };
        if (summe(z.kg) < pflicht) continue;
        z.lang = summe(z.lg); z.kurz = summe(z.kg);
        return z;
      }
      return null;
    }
    const summe = a => a.reduce((s, v) => s + v, 0);

    function lokaleSuche(z, schritte) {
      let akt = bewerte(z), best = akt;
      let temp = 0.8;
      for (let i = 0; i < schritte && akt.kosten > 0; i++) {
        temp *= 0.985;
        const roh = nachbar(akt);
        if (!roh) continue;
        roh.lang = z.lang; roh.kurz = z.kurz;
        const y = bewerte(roh);
        if (y.kosten <= akt.kosten || rnd() < Math.exp((akt.kosten - y.kosten) / temp)) akt = y;
        if (akt.kosten < best.kosten) best = akt;
        if (!akt.u) merkeNaechste(akt);
        if (i === 60 && best.kosten > 6) break;
      }
      return akt.kosten === 0 ? akt : best;
    }
    // gültige Strecke weiter in Richtung Stil verbessern
    function verfeinere(z, schritte) {
      let akt = z, wert = stilwert(z);
      for (let i = 0; i < schritte; i++) {
        let roh = null;
        if (!w.alle && rnd() < 0.5) roh = wachse(akt);
        else { roh = nachbar(akt); if (roh) { roh.lang = akt.lang; roh.kurz = akt.kurz; } }
        if (!roh) continue;
        const v = stilwert(roh);
        if (v < wert) continue;
        const y = bewerte(roh);
        if (y.kosten === 0) { akt = y; wert = v; }
      }
      return akt;
    }
    function wachse(z) {               // ein Gegenpaar Geraden dazulegen
      const y = kopie(z), lang = rnd() < 0.7, n = z.bl.length;
      if (lang ? z.lang + 2 > b.lg : z.kurz + 2 > einserMax) return null;
      const g = ganz(n), partner = [];
      for (let i = 0; i < n; i++) if (z.r[i] === (z.r[g] + 4) % 8) partner.push(i);
      if (!partner.length) return null;
      const f = lang ? y.lg : y.kg;
      f[g]++; f[partner[ganz(partner.length)]]++;
      y.lang = z.lang + (lang ? 2 : 0); y.kurz = z.kurz + (lang ? 0 : 2);
      return y;
    }
    function tausche(z) {              // zwei Blöcke einer guten Strecke tauschen
      const bl = z.bl.map(q => ({ k: q.k, d: q.d }));
      const i = ganz(bl.length), j = rnd() < 0.5 ? (i + 1) % bl.length : ganz(bl.length);
      [bl[i], bl[j]] = [bl[j], bl[i]];
      return bl;
    }

    function merkeNaechste(z) {
      const m = z.m;
      if (m.zuviel > 0 && (!naechste || m.zuviel < naechste.zuviel)) naechste = { zuviel: m.zuviel, laenge: m.lang, breite: m.kurz };
    }

    /* ---------- Ergebnis ---------- */
    function alsStrecke(z) {
      const n = z.bl.length, start = [];
      const st = w.alle ? b.st : Math.min(1, b.st), rz = w.alle ? b.rz : Math.min(1, b.rz);
      const sonder = [];
      for (let i = 0; i < Math.max(st, rz); i++) { if (i < st) sonder.push('st'); if (i < rz) sonder.push('rz'); }
      // Start und Rundenzähler möglichst zusammen in die Lücke mit den meisten kurzen Geraden
      const plaetze = z.kg.map((k, i) => ({ k, i })).sort((p, q) => q.k - p.k);
      const kurz = z.kg.map(() => []);
      for (const p of plaetze) for (let i = 0; i < p.k; i++) kurz[p.i].push(sonder.length ? sonder.shift() : 'kg');
      for (let i = 0; i < n; i++) {
        for (const t of kurz[i]) start.push({ t });
        for (let j = 0; j < z.lg[i]; j++) start.push({ t: 'lg' });
        const { k, d } = z.bl[i];
        if (k === 'V') start.push({ t: 'vk', d });
        else if (k === 'A') start.push({ t: 'ak', d });
        else if (k === 'N') start.push({ t: 'ne', d }, { t: 'na', d });
        else start.push({ t: 'lo', d });
      }
      let ab = start.findIndex(t => t.t === 'st');
      if (ab < 0) ab = 0;
      const strecke = [...start.slice(ab), ...start.slice(0, ab)];
      const vorDreh = K.lagen(start)[ab].r;
      return { strecke, dreh: K.richtung(vorDreh + z.m.dreh) };
    }

    // Belegte Felder, mittig ausgerichtet, für den Ähnlichkeitsvergleich
    function raster(strecke, dreh) {
      const alle = K.lagen(strecke, dreh), pkt = [];
      strecke.forEach((t, i) => {
        const x = K.xMm(alle[i].p), y = K.yMm(alle[i].p), x2 = K.xMm(alle[i + 1].p), y2 = K.yMm(alle[i + 1].p);
        const s = Math.max(1, Math.round(Math.hypot(x2 - x, y2 - y) / 57));
        for (let k = 0; k < s; k++) pkt.push([x + (x2 - x) * k / s, y + (y2 - y) * k / s]);
      });
      const xs = pkt.map(p => p[0]), ys = pkt.map(p => p[1]);
      const mx = (Math.min(...xs) + Math.max(...xs)) / 2, my = (Math.min(...ys) + Math.max(...ys)) / 2;
      const lagen8 = [];
      for (let t = 0; t < 8; t++) {
        const menge = new Set();
        for (const [px, py] of pkt) {
          let x = px - mx, y = py - my;
          if (t & 1) x = -x;
          if (t & 2) y = -y;
          if (t & 4) [x, y] = [y, x];
          menge.add(Math.round(x / 150) * 1000 + Math.round(y / 150));
        }
        lagen8.push(menge);
      }
      return lagen8;
    }
    function aehnlich(p, q) {
      let best = 0;
      for (const m of q) {
        let gleich = 0;
        for (const v of p[0]) if (m.has(v)) gleich++;
        best = Math.max(best, gleich / (p[0].size + m.size - gleich));
      }
      return best;
    }
    // Drehung, Spiegelung und Fahrtrichtung ergeben dieselbe Kennung
    function kennung(z) {
      const w1 = [];
      z.bl.forEach((q, i) => { w1.push(3 * z.lg[i] + z.kg[i], q.k === 'O' ? 'O' : q.k + q.d); });
      const n = z.bl.length, formen = [];
      for (const sp of [1, -1]) for (const rueck of [false, true]) for (let s = 0; s < n; s++) {
        let t = '';
        for (let i = 0; i < n; i++) {
          const j = rueck ? (s - i + 2 * n) % n : (s + i) % n;
          const q = z.bl[j], l = rueck ? (j + 1) % n : j;
          const d = q.k === 'O' ? '' : q.d * sp * (rueck ? -1 : 1);
          t += (3 * z.lg[l] + z.kg[l]) + q.k + d + ' ';
        }
        formen.push(t);
      }
      return formen.sort()[0];
    }

    function nimmAuf(z) {
      const id = kennung(z);
      if (bekannt.has(id)) return;
      bekannt.add(id);
      const s = alsStrecke(z);
      const p = K.pruefe(s.strecke, Object.assign({}, e, { dreh: s.dreh, bestand: b }));
      if (!p.gueltig) return;          // Sicherheitsnetz: nur voll geprüfte Strecken
      pool.push({ strecke: s.strecke, dreh: s.dreh, laenge: p.laenge, rahmen: { l: p.rahmen.l, b: p.rahmen.b },
        wert: stilwert(z), raster: raster(s.strecke, s.dreh), z });
      pool.sort((x, y) => y.wert - x.wert);
      if (pool.length > 400) pool.length = 400;
      elite = pool.slice(0, 40);
    }

    function runde() {
      versuche++;
      const bl = elite.length && rnd() < 0.4 ? tausche(elite[ganz(elite.length)].z) : neueBloecke();
      if (!bl) return;
      const z = start(bl);
      if (!z) return;
      const y = lokaleSuche(z, 220);
      if (y.kosten === 0) nimmAuf(verfeinere(y, 60));
    }

    function auswahl() {
      const wahl = [];
      for (const grenze of [0.4, 0.55, 0.7]) {
        for (const p of pool) {
          if (wahl.length >= w.anzahl) break;
          if (!wahl.includes(p) && wahl.every(q => aehnlich(p.raster, q.raster) < grenze)) wahl.push(p);
        }
      }
      return wahl.sort((x, y) => y.wert - x.wert)
        .map(p => ({ strecke: p.strecke, dreh: p.dreh, laenge: p.laenge, rahmen: p.rahmen }));
    }

    return {
      gruende,
      schritt(ms) {
        if (gruende.length) return;
        const ende = Date.now() + ms;
        do runde(); while (Date.now() < ende);
      },
      stand: () => ({ gefunden: pool.length, versuche, naechste, vorschlaege: auswahl() })
    };
  }

  global.Suche = { erstelle, vorpruefung };
}
sucheFabrik(typeof self !== 'undefined' ? self : globalThis);
if (typeof module !== 'undefined') module.exports = globalThis.Suche;
