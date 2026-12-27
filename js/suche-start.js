/* Startet die Suche im Hintergrund. Der Worker entsteht aus dem Quelltext der
 * Fabriken (Blob), damit er auch bei Doppelklick auf index.html läuft.
 * Ohne Worker wird in kurzen Häppchen im Seitenfaden gerechnet. */
(function () {
  'use strict';
  const MIN_MS = 4000, MAX_MS = 20000;

  function schleife(wunsch, melde, spaeter, haeppchen) {
    const s = self.Suche.erstelle(wunsch), t0 = Date.now();
    let gemeldet = 0;
    (function weiter() {
      s.schritt(haeppchen);
      const ms = Date.now() - t0;
      const reif = ms - gemeldet > 600 || s.gruende.length || ms >= MIN_MS;
      if (reif) {
        gemeldet = ms;
        const st = s.stand();
        const fertig = s.gruende.length > 0 || ms >= MAX_MS || (ms >= MIN_MS && st.vorschlaege.length >= wunsch.anzahl);
        melde(Object.assign(st, { gruende: s.gruende, ms, anteil: fertig ? 1 : Math.min(0.95, ms / (st.vorschlaege.length ? MIN_MS : MAX_MS)), fertig }));
        if (fertig) return;
      }
      spaeter(weiter);
    })();
  }

  window.starteSuche = function (wunsch, melde) {
    wunsch = Object.assign({ anzahl: 6 }, wunsch);
    try {
      const text = `(${kernFabrik})(self);(${sucheFabrik})(self);` +
        `const MIN_MS=${MIN_MS},MAX_MS=${MAX_MS};${schleife};` +
        'onmessage=e=>schleife(e.data,m=>postMessage(m),f=>setTimeout(f,0),200);';
      const url = URL.createObjectURL(new Blob([text], { type: 'text/javascript' }));
      const worker = new Worker(url);
      worker.onmessage = e => { melde(e.data); if (e.data.fertig) stopp(); };
      const stopp = () => { worker.terminate(); URL.revokeObjectURL(url); };
      let ersatz = null;
      worker.onerror = () => { stopp(); ersatz = ohneWorker(wunsch, melde); };
      worker.postMessage(wunsch);
      return () => { stopp(); if (ersatz) ersatz(); };
    } catch (fehler) {
      return ohneWorker(wunsch, melde);
    }
  };
  function ohneWorker(wunsch, melde) {
    let an = true;
    schleife(wunsch, m => an && melde(m), f => setTimeout(() => an && f(), 10), 25);
    return () => { an = false; };
  }
})();
