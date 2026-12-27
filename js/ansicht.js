/* SVG-Darstellung einer Strecke. y wird für den Bildschirm gespiegelt. */
(function () {
  'use strict';
  const K = self.Kern;
  const z = n => (Math.round(n * 10) / 10).toString();
  const cm = mm => (Math.round(mm) / 10).toLocaleString('de-DE', { maximumFractionDigits: 1 });

  // Bandstück der Mittellinie mit Abstand innen/außen (seitlich, + = links)
  function band(x, y, r, teil, von, bis) {
    const def = K.TEILE[teil.t], c = K.cosR(r), s = K.sinR(r);
    if (def.art === 'g') {
      const l = def.laenge * K.EINHEIT;
      const p = (v, q) => `${z(x + v * c - q * s)} ${z(-(y + v * s + q * c))}`;
      return `M${p(0, von)}L${p(l, von)}L${p(l, bis)}L${p(0, bis)}Z`;
    }
    const d = teil.d, mx = x - K.RADIUS * d * s, my = y + K.RADIUS * d * c;
    const w0 = (r - 2 * d) * Math.PI / 4, w1 = w0 + d * def.achtel * Math.PI / 4;
    const r1 = K.RADIUS - d * von, r2 = K.RADIUS - d * bis;
    const p = (ra, w) => `${z(mx + ra * Math.cos(w))} ${z(-(my + ra * Math.sin(w)))}`;
    const f = d > 0 ? 0 : 1;
    return `M${p(r1, w0)}A${z(r1)} ${z(r1)} 0 0 ${f} ${p(r1, w1)}L${p(r2, w1)}A${z(r2)} ${z(r2)} 0 0 ${1 - f} ${p(r2, w0)}Z`;
  }
  // Punkt und Richtung auf der Mittellinie beim Anteil t
  function mitte(x, y, r, teil, t) {
    const def = K.TEILE[teil.t], c = K.cosR(r), s = K.sinR(r);
    if (def.art === 'g') { const l = def.laenge * K.EINHEIT * t; return { x: x + l * c, y: y + l * s, w: r * 45 }; }
    if (def.art === 'o') return { x: x - 57 * teil.d * s, y: y + 57 * teil.d * c, w: r * 45 };
    const d = teil.d, w = (r - 2 * d) * Math.PI / 4 + d * def.achtel * t * Math.PI / 4;
    return {
      x: x - K.RADIUS * d * s + K.RADIUS * Math.cos(w), y: y + K.RADIUS * d * c + K.RADIUS * Math.sin(w),
      w: r * 45 + d * def.achtel * 45 * t
    };
  }

  /* opt: dreh, klein (Vorschau), auswahl (Index), fehler (Set), bereich */
  function zeichne(strecke, opt) {
    const o = Object.assign({ dreh: 0, bereich: K.EINSTELLUNGEN.loopingBereich, fehler: new Set() }, opt);
    const lagen = K.lagen(strecke, o.dreh);
    const pkt = lagen.map(l => ({ x: K.xMm(l.p), y: K.yMm(l.p), r: l.r }));
    const rah = K.rahmen(K.formen(strecke, o.dreh, o.bereich));
    const zu = K.schluss(strecke, o.dreh).zu;
    const teile = [], oben = [], text = [];

    strecke.forEach((teil, i) => {
      const { x, y, r } = pkt[i], def = K.TEILE[teil.t];
      const kl = `teil t-${teil.t}${teil.leer ? ' luecke' : ''}${o.fehler.has(i) ? ' fehler' : ''}${o.auswahl === i ? ' gewaehlt' : ''}`;
      const attr = o.klein ? '' : ` data-i="${i}"`;
      const m = mitte(x, y, r, teil, 0.5);
      if (def.art === 'o') {
        const c = K.cosR(r), s = K.sinR(r), d = teil.d, b = o.bereich;
        const p = (v, l) => `${z(x + v * c - l * s)} ${z(-(y + v * s + l * c))}`;
        const h = 57 * d;
        oben.push(`<g class="${kl}"${attr}>` +
          `<path class="bereich" d="M${p(-b, -h)}L${p(b, -h)}L${p(b, 3 * h)}L${p(-b, 3 * h)}Z"/>` +
          `<path class="looping" d="M${p(-105, 0)}L${p(0, 0)}M${p(0, 2 * h)}L${p(105, 2 * h)}"/>` +
          `<circle class="looping" cx="${z(x - h * s)}" cy="${z(-(y + h * c))}" r="57"/></g>`);
      } else {
        let innen = `<path class="flaeche" d="${band(x, y, r, teil, -57, 57)}"/>`;
        if (!o.klein && !teil.leer) {
          innen += `<path class="spur" d="${band(x, y, r, teil, -29, -26)}${band(x, y, r, teil, 26, 29)}"/>`;
          if (def.art === 'g' && def.laenge === 6) for (const t of [0.17, 0.83]) {
            const q = mitte(x, y, r, teil, t);
            innen += `<path class="pfeil" d="M-14 -20L10 0L-14 20" transform="translate(${z(q.x)} ${z(-q.y)}) rotate(${z(-q.w)})"/>`;
          }
        }
        if (teil.t === 'st' && !teil.leer) {
          let karo = '';
          for (let a = 0; a < 6; a++) for (let b = 0; b < 2; b++) if ((a + b) % 2 === 0) karo += `M${92 + b * 10} ${-57 + a * 19}h10v19h-10z`;
          innen += `<path class="karo" d="${karo}" transform="translate(${z(x)} ${z(-y)}) rotate(${-r * 45})"/>`;
        }
        teile.push(`<g class="${kl}"${attr}>${innen}</g>`);
      }
      if (!o.klein) text.push(`<text class="nr${def.art === 'o' ? ' nr-o' : ''}" x="${z(m.x)}" y="${z(-m.y)}" dy=".35em">${i + 1}</text>`);
    });

    // offener Anfang und offenes Ende
    if (!zu && !o.klein) {
      const a = pkt[0], e = pkt[pkt.length - 1];
      const strich = (p, kl) => {
        const nx = -57 * K.sinR(p.r), ny = 57 * K.cosR(p.r);
        return `<path class="${kl}" d="M${z(p.x - nx)} ${z(-(p.y - ny))}L${z(p.x + nx)} ${z(-(p.y + ny))}"/>`;
      };
      if (strecke.length) oben.push(strich(a, 'anfang'));
      oben.push(strich(e, 'ende') + `<path class="endpfeil" d="M12 -34L58 0L12 34Z" transform="translate(${z(e.x)} ${z(-e.y)}) rotate(${-e.r * 45})"/>`);
    }

    let { x0, y0, x1, y1 } = rah;
    let masse = '', rand = o.klein ? 40 : 60, links = rand, unten = rand;
    if (!strecke.length) { x0 = -200; x1 = 600; y0 = -200; y1 = 200; }
    else if (!o.klein) {
      links = 200; unten = 200;
      const ym = -y0 + 90, xm = x0 - 90;
      const spitze = (x, y, w) => `<path class="massspitze" d="M0 0L-28 -11L-28 11Z" transform="translate(${z(x)} ${z(y)}) rotate(${w})"/>`;
      masse = `<path class="mass" d="M${z(x0)} ${z(ym)}H${z(x1)}M${z(x0)} ${z(-y0 + 15)}V${z(ym + 25)}M${z(x1)} ${z(-y0 + 15)}V${z(ym + 25)}` +
        `M${z(xm)} ${z(-y0)}V${z(-y1)}M${z(x0 - 15)} ${z(-y0)}H${z(xm - 25)}M${z(x0 - 15)} ${z(-y1)}H${z(xm - 25)}"/>` +
        spitze(x1, ym, 0) + spitze(x0, ym, 180) + spitze(xm, -y1, -90) + spitze(xm, -y0, 90) +
        `<text class="masstext" x="${z((x0 + x1) / 2)}" y="${z(ym + 66)}">${cm(rah.l)} cm</text>` +
        `<text class="masstext" transform="translate(${z(xm - 24)} ${z(-(y0 + y1) / 2)}) rotate(-90)">${cm(rah.b)} cm</text>`;
    }
    // Luft für den Endpfeil
    if (!zu && !o.klein) { const e = pkt[pkt.length - 1]; x0 = Math.min(x0, e.x - 70); x1 = Math.max(x1, e.x + 70); y0 = Math.min(y0, e.y - 70); y1 = Math.max(y1, e.y + 70); }
    const vb = [x0 - links, -y1 - rand, x1 - x0 + links + rand, y1 - y0 + rand + unten].map(z).join(' ');
    return `<svg viewBox="${vb}" class="strecke${o.klein ? ' klein' : ''}" role="img" aria-label="Strecke aus ${strecke.length} Teilen, ${cm(rah.l)} mal ${cm(rah.b)} Zentimeter">` +
      masse + teile.join('') + oben.join('') + text.join('') + '</svg>';
  }
  self.Ansicht = { zeichne, cm };
})();
