(function () {
  'use strict';
  const K = self.Kern, A = self.Ansicht, Sp = self.Speicher;
  const $ = id => document.getElementById(id);
  const SEITE = d => d > 0 ? 'links' : 'rechts';

  const el = (name, attr, ...kinder) => {
    const e = document.createElement(name);
    for (const k in attr) {
      if (k.startsWith('on')) e.addEventListener(k.slice(2), attr[k]);
      else if (k in e && typeof attr[k] !== 'string') e[k] = attr[k];
      else e.setAttribute(k, attr[k]);
    }
    e.append(...kinder.filter(x => x !== null && x !== undefined));
    return e;
  };
  const meter = mm => (mm / 1000).toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' m';
  const platz = r => `${A.cm(r.l)} × ${A.cm(r.b)} cm`;

  /* ---------- Zustand ---------- */
  const VORLAGE = { name: 'Meine erste Strecke', strecke: K.VORLAGE, dreh: 0 };
  let bestand = Sp.bestand(Sp.lade('bestand'));
  let einst = Sp.einstellungen(Sp.lade('einstellungen'));
  let wunsch = Sp.wuensche(Sp.lade('wuensche'));
  let favoriten = Sp.favoriten(Sp.lade('favoriten'));
  let akt = Sp.strecke(Sp.lade('aktuell')) || VORLAGE;
  // eine alte, nie gespeicherte Fassung der Vorlage durch die berichtigte ersetzen
  if (akt.name === VORLAGE.name && !favoriten.some(f => f.name === akt.name)) akt = VORLAGE;
  let auswahl = null;               // Index des angetippten Teils
  let verlauf = [];
  let vorschlaege = [], stopp = null;

  let meldeZeit;
  function melde(text) {
    $('meldung').textContent = text;
    $('meldung').classList.add('an');
    clearTimeout(meldeZeit);
    meldeZeit = setTimeout(() => $('meldung').classList.remove('an'), 3500);
  }
  function sichere(name, wert) {
    if (!Sp.sichere(name, wert)) { melde('Der Browser lässt das Speichern nicht zu.'); return false; }
    return true;
  }
  function setze(neu, wahl) {
    verlauf.push({ akt, auswahl });
    if (verlauf.length > 100) verlauf.shift();
    akt = neu;
    auswahl = wahl === undefined ? null : wahl;
    sichere('aktuell', Sp.alsRoh(akt));
    zeige();
  }

  /* ---------- Große Ansicht ---------- */
  const pruefe = s => K.pruefe(s.strecke, Object.assign({}, einst, { dreh: s.dreh, bestand }));
  const nr = i => i + 1;

  function maengelTexte(p) {
    const t = [];
    if (p.ueberschneidungen.length) {
      const paare = p.ueberschneidungen.slice(0, 4).map(([i, j]) => `${nr(i)} und ${nr(j)}`).join(', ');
      t.push(`Überschneidung bei Teil ${paare}${p.ueberschneidungen.length > 4 ? ' und weiteren' : ''}.`);
    }
    for (const a of p.anlauf) t.push(`Anlauf vor Looping ${nr(a.i)}: ${Math.round(a.mm)} mm, nötig sind ${a.noetig} mm.`);
    if (p.kurven.length) t.push(`Zwischen Neigungskurve und flacher Kurve fehlt eine lange Gerade: Teil ${p.kurven.map(nr).join(', ')}.`);
    if (p.luecken.length) t.push(`Noch nicht gefüllt: Platzhalter ${p.luecken.map(nr).join(', ')}.`);
    if (p.neigung.length) t.push(`Neigungskurve ohne passendes Gegenstück: Teil ${p.neigung.map(nr).join(', ')}.`);
    if (p.loopingSeite.length) t.push(`Der Looping (Teil ${p.loopingSeite.map(nr).join(', ')}) versetzt hier nach ${SEITE(-einst.loopingSeite)}, deiner nach ${SEITE(einst.loopingSeite)}. So lässt sich die Strecke nicht aufbauen.`);
    for (const f of p.fehlend) t.push(`Im Bestand fehlt: ${f.anzahl}x ${K.TEILE[f.t].name}.`);
    return t;
  }
  const grad = w => `${Math.abs(w)} Grad nach ${w > 0 ? 'links' : 'rechts'}`;
  function luecke(s) {
    const t = [], v = Math.round(s.vor), l = Math.round(s.links);
    if (v) t.push(`${Math.abs(v)} mm ${v > 0 ? 'vor' : 'hinter'} dem Ende`);
    if (l) t.push(`${Math.abs(l)} mm ${l > 0 ? 'links' : 'rechts'} davon`);
    const ort = t.length ? `Der Anfang liegt ${t.join(', ')}.` : 'Ende und Anfang liegen an derselben Stelle.';
    return ort + (s.drehung ? ` Es fehlt noch eine Drehung um ${grad(s.drehung)}.` : ' Die Richtung stimmt.');
  }

  function zeige() {
    const p = pruefe(akt), s = akt.strecke;
    const fehler = new Set([...p.ueberschneidungen.flat(), ...p.neigung, ...p.kurven, ...p.loopingSeite, ...p.anlauf.map(a => a.i)]);
    $('zeichnung').innerHTML = A.zeichne(s, { dreh: akt.dreh, auswahl, fehler, bereich: einst.loopingBereich });
    $('name').textContent = akt.name;
    const texte = maengelTexte(p), st = $('status');
    const luecken = p.luecken.length > 0;
    st.className = 'status ' + (p.gueltig ? 'gut' : p.schluss.zu && !luecken ? 'schlecht' : 'offen');
    st.textContent = p.gueltig ? 'Geschlossen, alles passt' : !p.schluss.zu ? 'Noch offen' : luecken ? 'Geschlossen, mit Lücken' : 'Geschlossen, mit Fehlern';
    const anzahl = s.length - p.luecken.length;
    $('kurz').textContent = `${st.textContent} · ${meter(p.laenge)} · ${anzahl} Teile`;
    $('kurz').className = 'kurz ' + st.className;
    $('maengel').replaceChildren(...texte.map(t => el('li', {}, t)));
    $('werte').replaceChildren(...[
      ['Rundenlänge', meter(p.laenge)], ['Platzbedarf', platz(p.rahmen)], ['Teile', String(anzahl)]
    ].map(([k, v]) => el('div', {}, el('dt', {}, k), el('dd', {}, v))));
    const z = K.zaehle(s);
    $('legende').replaceChildren(...Object.keys(K.TEILE).filter(k => z[k]).map(k =>
      el('li', {}, el('i', { class: 'farbe f-' + k }), `${K.TEILE[k].name} (${z[k]})`)));
    $('zurueck').disabled = !verlauf.length;
    $('spiegeln').disabled = $('drehen').disabled = $('merken').disabled = !s.length;
    zeigeBauen(p);
    zeigeListe();
  }

  /* ---------- Selbst bauen ---------- */
  const PALETTE = [['lg'], ['kg'], ['vk'], ['ak'], ['paar'], ['lo'], ['st'], ['rz']];
  function zeigeBauen(p) {
    const r = K.reste(akt.strecke, bestand);
    $('palette').replaceChildren(...PALETTE.map(([k]) => {
      const paar = k === 'paar', rest = paar ? Math.min(r.ne, r.na) : r[k];
      const def = paar ? { name: 'Neigung, Einfahrt + Ausfahrt', art: 'k' } : K.TEILE[k];
      const knopf = (text, d, lang) => el('button', {
        type: 'button', disabled: rest <= 0, 'aria-label': `${def.name} ${lang || ''} einfügen`.replace('  ', ' '),
        onclick: () => fuegeEin(paar ? [{ t: 'ne', d }, { t: 'na', d }] : [d ? { t: k, d } : { t: k }])
      }, text);
      return el('div', { class: 'posten' + (rest <= 0 ? ' leer' : '') },
        el('i', { class: 'farbe f-' + (paar ? 'ne' : k) }),
        el('span', { class: 'was' }, def.name, el('small', {}, rest < 0 ? `${-rest} zu viel` : `noch ${rest}${paar ? (rest === 1 ? ' Paar' : ' Paare') : ''}`)),
        ...(def.art === 'k' ? [knopf('↰ Links', 1, 'links'), knopf('↱ Rechts', -1, 'rechts')]
          : [knopf('Einfügen', k === 'lo' ? einst.loopingSeite : 0)]));
    }));
    $('bau-ort').textContent = !akt.strecke.length ? 'Füge das erste Teil ein.'
      : auswahl === null ? 'Neue Teile kommen ans Ende. Tippe in der Ansicht auf ein Teil, um es zu entfernen oder dahinter einzufügen.'
        : akt.strecke[auswahl].leer ? `Platzhalter ${nr(auswahl)} ist gewählt. Das nächste Teil kommt genau dorthin.`
        : `Teil ${nr(auswahl)} (${teilName(akt.strecke[auswahl])}) ist gewählt. Neue Teile kommen dahinter.`;
    $('weg').disabled = !akt.strecke.length;
    $('weg').textContent = auswahl === null ? 'Letztes Teil entfernen'
      : akt.strecke[auswahl].leer ? `Lücke ${nr(auswahl)} schließen` : `Teil ${nr(auswahl)} entfernen`;
    $('ans-ende').disabled = auswahl === null;
    $('leeren').disabled = !akt.strecke.length;
    $('bau-schluss').textContent = !akt.strecke.length ? '' : p.schluss.zu ? (p.luecken.length ? 'Der Kreis ist geschlossen, hat aber noch Lücken.' : 'Der Kreis ist geschlossen.') : 'Der Kreis ist offen. ' + luecke(p.schluss);
    $('bau-schluss').classList.toggle('zu', p.schluss.zu);
  }
  const teilName = t => (t.leer ? 'Platzhalter: ' : '') + K.TEILE[t.t].name + (K.TEILE[t.t].art === 'k' ? ' ' + SEITE(t.d) : '');
  function geaendert(strecke, wahl) {
    setze({ name: akt.name.endsWith('(geändert)') || !akt.strecke.length ? akt.name : akt.name.slice(0, 48) + ' (geändert)', strecke, dreh: akt.dreh }, wahl);
  }
  function fuegeEin(teile) {
    teile = teile.map(t => t.d ? t : { t: t.t });
    if (auswahl !== null && akt.strecke[auswahl].leer) {
      const f = K.fuelle(akt.strecke, auswahl, teile);
      const offen = f.strecke.findIndex((t, i) => i > f.ende && t.leer);
      geaendert(f.strecke, offen >= 0 ? offen : null);
      return;
    }
    let nach = auswahl === null ? akt.strecke.length - 1 : auswahl;
    // ein Neigungspaar nicht auseinanderreißen
    if (akt.strecke[nach] && akt.strecke[nach].t === 'ne' && akt.strecke[nach + 1] && akt.strecke[nach + 1].t === 'na') nach++;
    const s = akt.strecke.slice();
    s.splice(nach + 1, 0, ...teile);
    geaendert(s, auswahl === null ? null : nach + teile.length);
  }
  /* Gewähltes Teil: wird Platzhalter, ein Platzhalter wird geschlossen.
   * Ohne Auswahl verschwindet das letzte Teil. */
  function entferne() {
    const s = akt.strecke, i = auswahl === null ? s.length - 1 : auswahl;
    if (i < 0) return;
    if (auswahl !== null && !s[i].leer) { geaendert(K.alsLuecke(s, i), i); return; }
    // beim echten Entfernen geht ein Neigungspaar gemeinsam
    const paar = K.alsLuecke(s, i);
    geaendert(s.filter((t, k) => k !== i && !(paar[k] !== t && !t.leer === !s[i].leer)), null);
  }

  /* ---------- Aufbauliste ---------- */
  function zeigeListe() {
    const gruppen = [];
    akt.strecke.forEach((t, i) => {
      const g = gruppen[gruppen.length - 1];
      if (g && g.t.t === t.t && g.t.d === t.d && !g.t.leer === !t.leer) g.bis = i; else gruppen.push({ t, von: i, bis: i });
    });
    $('liste').replaceChildren(...gruppen.map(g => {
      const anzahl = g.bis - g.von + 1;
      return el('li', {}, el('span', { class: 'nummer' }, anzahl > 1 ? `${nr(g.von)}–${nr(g.bis)}` : nr(g.von)),
        el('i', { class: 'farbe f-' + (g.t.leer ? 'leer' : g.t.t) }),
        el('span', {}, `${anzahl}x ${teilName(g.t)}${g.t.t === 'lo' && !g.t.leer ? `, Ausfahrt nach ${SEITE(g.t.d)} versetzt` : ''}`));
    }));
    $('uebrig').textContent = resteText(akt.strecke);
  }
  function resteText(strecke) {
    const r = K.reste(strecke, bestand);
    const t = Object.keys(r).filter(k => r[k] > 0).map(k => `${r[k]}x ${K.TEILE[k].name}`);
    return t.length ? t.join(', ') : 'Keine, alles verbaut.';
  }

  /* ---------- Vorschläge ---------- */
  function karte(s, p, kopf, ...knoepfe) {
    return el('article', { class: 'karte' },
      el('button', { type: 'button', class: 'vorschau', 'aria-label': `${kopf} anzeigen`, onclick: () => { setze({ name: kopf, strecke: s.strecke, dreh: s.dreh }); hoch(); } }),
      el('h3', {}, kopf),
      el('p', {}, `${meter(p.laenge)} Runde, ${platz(p.rahmen)}`),
      el('p', { class: 'rest' }, 'Übrig: ' + resteText(s.strecke)),
      el('div', { class: 'werkzeug' }, ...knoepfe));
  }
  function mitBild(k, s) {
    k.querySelector('.vorschau').innerHTML = A.zeichne(s.strecke, { dreh: s.dreh, klein: true, bereich: einst.loopingBereich });
    return k;
  }
  const hoch = () => { if (matchMedia('(max-width: 899px)').matches) $('buehne').scrollIntoView({ behavior: 'smooth' }); };

  function zeigeVorschlaege() {
    $('karten').replaceChildren(...vorschlaege.map((v, i) => {
      const name = `Vorschlag ${i + 1}`;
      return mitBild(karte(v, v, name, el('button', {
        type: 'button', onclick: () => { setze({ name, strecke: v.strecke, dreh: v.dreh }); reiter('bauen'); hoch(); }
      }, 'Übernehmen und ändern')), v);
    }));
  }
  function leseWuensche() {
    const f = $('wuensche');
    wunsch = Sp.wuensche({
      laenge: +$('w-laenge').value * 10, breite: +$('w-breite').value * 10,
      stil: f.elements.stil.value, alle: f.elements.alle.value === 'ja', loopings: wunsch.loopings
    });
    sichere('wuensche', wunsch);
  }
  function zeigeWuensche() {
    const f = $('wuensche');
    $('w-laenge').value = wunsch.laenge / 10; $('w-breite').value = wunsch.breite / 10;
    f.elements.stil.value = wunsch.stil; f.elements.alle.value = wunsch.alle ? 'ja' : 'nein';
    $('w-loopings').replaceChildren(...zaehler('Loopings', wunsch.loopings, 20, n => { leseWuensche(); wunsch.loopings = n; sichere('wuensche', wunsch); zeigeWuensche(); }));
  }
  function berechne() {
    leseWuensche();
    if (stopp) stopp();
    vorschlaege = [];
    zeigeVorschlaege();
    $('ergebnis').replaceChildren();
    $('fortschritt').hidden = false;
    $('fortschritt').firstElementChild.value = 0;
    $('fortschritt-text').textContent = 'Suche läuft …';
    $('berechnen').textContent = 'Suche beenden';
    const gesucht = Object.assign({}, wunsch, { bestand, einstellungen: einst });
    let letzte = '';
    const abbruch = self.starteSuche(gesucht, m => {
      if (stopp !== abbruch && stopp !== null) return;
      $('fortschritt').firstElementChild.value = m.anteil;
      $('fortschritt-text').textContent = `Suche läuft … ${m.gefunden ? `${m.gefunden} passende Strecken geprüft` : 'noch nichts Passendes'}`;
      const neu = m.vorschlaege.map(v => K.schreibe(v.strecke)).join('|');
      if (neu !== letzte) { letzte = neu; vorschlaege = m.vorschlaege; zeigeVorschlaege(); }
      if (m.fertig) { beende(); zeigeErgebnis(m, gesucht); }
    });
    stopp = abbruch;
  }
  function beende() {
    if (stopp) stopp();
    stopp = null;
    $('fortschritt').hidden = true;
    $('berechnen').textContent = 'Strecken berechnen';
  }
  function zeigeErgebnis(m, g) {
    const ziel = $('ergebnis');
    if (m.vorschlaege.length) {
      const n = m.vorschlaege.length;
      ziel.replaceChildren(el('p', { class: 'hinweis' }, n === 1 ? 'Eine passende Strecke gefunden. Mehr Platz oder „Reste erlaubt“ bringt mehr Auswahl.' : `${n} verschiedene Strecken. Tippe auf ein Bild für die große Ansicht.`));
      return;
    }
    const texte = [], tipps = new Set();
    for (const x of m.gruende) { texte.push(x.text); if (x.tipp) tipps.add(x.tipp); }
    if (!m.gruende.length) {
      texte.push(`In ${Math.round(m.ms / 1000)} Sekunden war keine Strecke dabei, die in ${g.laenge / 10} × ${g.breite / 10} cm passt. Das beweist nicht, dass es keine gibt.`);
      if (m.naechste) texte.push(`Am nächsten kam eine Strecke mit ${A.cm(m.naechste.laenge)} × ${A.cm(m.naechste.breite)} cm.`);
      if (g.loopings) texte.push(`Jeder Looping braucht Anlauf (${einst.anlauf} mm nach einer Neigungskurve, sonst eine lange Gerade) und daneben eine freie Spur.`);
      if (g.alle) tipps.add('reste');
    }
    const knoepfe = [];
    if (tipps.has('reste')) knoepfe.push(el('button', { type: 'button', onclick: () => { $('wuensche').elements.alle.value = 'nein'; berechne(); } }, 'Mit „Reste erlaubt“ suchen'));
    if (tipps.has('loopings')) knoepfe.push(el('button', { type: 'button', onclick: () => { wunsch.loopings = bestand.lo; zeigeWuensche(); berechne(); } }, `Mit ${bestand.lo} ${bestand.lo === 1 ? 'Looping' : 'Loopings'} suchen`));
    ziel.replaceChildren(el('div', { class: 'warnung' }, el('h3', {}, 'So geht es nicht auf'),
      el('ul', {}, ...texte.map(t => el('li', {}, t))), knoepfe.length ? el('div', { class: 'werkzeug' }, ...knoepfe) : null));
  }

  /* ---------- Bestand ---------- */
  function zaehler(name, wert, max, setzeWert) {
    const knopf = (zeichen, text, n) => el('button', { type: 'button', 'aria-label': `${name}: ${text}`, 'data-fokus': name + zeichen, disabled: n < 0 || n > max,
      onclick: () => { setzeWert(n); const k = document.querySelector(`[data-fokus="${name + zeichen}"]`); if (k) k.focus(); } }, zeichen);
    return [knopf('−', 'weniger', wert - 1), el('output', {}, String(wert)), knopf('+', 'mehr', wert + 1)];
  }
  const MASS = { lg: '342 mm', kg: '114 mm', vk: '90 Grad', ak: '45 Grad', ne: '45 Grad', na: '45 Grad', lo: 'zählt als ein Teil', st: '114 mm', rz: '114 mm' };
  function zeigeBestand() {
    $('bestand').replaceChildren(...Object.keys(K.TEILE).map(k => el('div', { class: 'zeile' },
      el('i', { class: 'farbe f-' + k }), el('span', { class: 'was' }, K.TEILE[k].name, el('small', {}, MASS[k])),
      el('div', { class: 'zaehler' }, ...zaehler(K.TEILE[k].name, bestand[k], 99, n => { bestand = Object.assign({}, bestand, { [k]: n }); bestandNeu(); })))));
    document.querySelectorAll('[name=seite]').forEach(r => { r.checked = +r.value === einst.loopingSeite; });
    $('e-anlauf').value = einst.anlauf; $('e-bereich').value = einst.loopingBereich;
  }
  function bestandNeu() {
    sichere('bestand', bestand); sichere('einstellungen', einst);
    if (stopp) beende();
    if (vorschlaege.length) {
      vorschlaege = []; zeigeVorschlaege();
      $('ergebnis').replaceChildren(el('p', { class: 'hinweis' }, 'Bestand oder Looping geändert. Bitte neu berechnen.'));
    } else $('ergebnis').replaceChildren();
    zeigeBestand(); zeigeFavoriten(); zeige();
  }

  /* ---------- Gespeicherte Strecken ---------- */
  function zeigeFavoriten() {
    const bau = (f, i) => mitBild(karte(f, pruefe(f), f.name,
      el('button', { type: 'button', onclick: () => { setze(f); reiter('bauen'); hoch(); } }, 'Übernehmen und ändern'),
      i < 0 ? null : el('button', { type: 'button', onclick: () => {
        const weg = favoriten[i];
        if (!confirm(`„${weg.name}“ löschen?`)) return;
        favoriten = favoriten.filter((_, k) => k !== i);
        if (sichere('favoriten', favoriten.map(Sp.alsRoh))) melde(`„${weg.name}“ gelöscht.`);
        zeigeFavoriten();
      } }, 'Löschen')), f);
    $('favoriten').replaceChildren(...favoriten.map(bau), bau(VORLAGE, -1));
  }
  function merke(name) {
    name = name.trim().slice(0, 60) || 'Ohne Namen';
    const neu = { name, strecke: akt.strecke, dreh: akt.dreh };
    const liste = [neu, ...favoriten.filter(f => f.name !== name)];
    if (!sichere('favoriten', liste.map(Sp.alsRoh))) return;
    melde(favoriten.some(f => f.name === name) ? `„${name}“ aktualisiert.` : `„${name}“ gespeichert.`);
    favoriten = liste;
    akt = neu;
    sichere('aktuell', Sp.alsRoh(akt));
    zeigeFavoriten(); zeige();
  }

  /* ---------- Reiter und Ereignisse ---------- */
  const REITER = ['vorschlag', 'bauen', 'liste', 'bestand', 'gespeichert'];
  function reiter(name) {
    for (const r of REITER) {
      const an = r === name;
      $('tab-' + r).setAttribute('aria-selected', an);
      $('tab-' + r).tabIndex = an ? 0 : -1;
      $('feld-' + r).hidden = !an;
    }
    document.body.dataset.reiter = name;
  }
  REITER.forEach((r, i) => {
    $('tab-' + r).addEventListener('click', () => reiter(r));
    $('tab-' + r).addEventListener('keydown', e => {
      const s = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (!s) return;
      const n = REITER[(i + s + REITER.length) % REITER.length];
      reiter(n); $('tab-' + n).focus();
    });
  });

  $('spiegeln').onclick = () => setze({ name: akt.name, strecke: K.spiegele(akt.strecke), dreh: K.richtung(-akt.dreh) }, auswahl === null ? undefined : auswahl);
  $('drehen').onclick = () => setze({ name: akt.name, strecke: akt.strecke, dreh: K.richtung(akt.dreh - 1) }, auswahl === null ? undefined : auswahl);
  $('zurueck').onclick = () => {
    const v = verlauf.pop();
    if (!v) return;
    ({ akt, auswahl } = v);
    sichere('aktuell', Sp.alsRoh(akt));
    zeige();
  };
  function vergroessere(an) {
    document.body.classList.toggle('gross', an);
    $('gross').setAttribute('aria-pressed', an);
    $('gross').textContent = an ? 'Verkleinern' : 'Vergrößern';
    const bild = $('bild');
    if (an) bild.scrollTo((bild.scrollWidth - bild.clientWidth) / 2, 0);
  }
  $('gross').onclick = () => vergroessere(!document.body.classList.contains('gross'));
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('dialog').open) vergroessere(false); });
  $('bild').addEventListener('click', e => {
    const g = e.target.closest('[data-i]'), i = g ? +g.dataset.i : null;
    auswahl = i === auswahl ? null : i;
    zeige();
  });
  $('weg').onclick = entferne;
  $('ans-ende').onclick = () => { auswahl = null; zeige(); };
  $('leeren').onclick = () => { setze({ name: 'Eigene Strecke', strecke: [], dreh: 0 }); melde('Neu begonnen. „Rückgängig“ holt die alte Strecke zurück.'); };
  $('merken').onclick = () => { $('dialog-name').value = akt.name; $('dialog').returnValue = ''; $('dialog').showModal(); $('dialog-name').select(); };
  $('dialog-name').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); $('dialog').close('ja'); } });
  $('dialog').addEventListener('close', () => { if ($('dialog').returnValue === 'ja') merke($('dialog-name').value); });
  $('wuensche').addEventListener('submit', e => {
    e.preventDefault();
    if (stopp) {
      beende();
      $('ergebnis').replaceChildren(el('p', { class: 'hinweis' }, vorschlaege.length ? 'Suche beendet. Das sind die bisherigen Funde.' : 'Suche beendet, bis dahin war nichts Passendes dabei.'));
    } else berechne();
  });
  $('wuensche').addEventListener('change', leseWuensche);
  document.querySelectorAll('[name=seite]').forEach(r => r.addEventListener('change', () => { einst = Object.assign({}, einst, { loopingSeite: +r.value }); bestandNeu(); }));
  for (const [id, feld] of [['e-anlauf', 'anlauf'], ['e-bereich', 'loopingBereich']]) {
    $(id).addEventListener('change', () => {
      const v = $(id).value;
      einst = Sp.einstellungen(Object.assign({}, einst, { [feld]: v === '' ? null : +v }));
      bestandNeu();
    });
  }
  $('startwerte').onclick = () => { bestand = Object.assign({}, K.BESTAND); einst = Object.assign({}, K.EINSTELLUNGEN); bestandNeu(); melde('Startwerte wiederhergestellt.'); };

  zeigeWuensche(); zeigeBestand(); zeigeFavoriten(); zeige(); reiter('vorschlag');

  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
})();
