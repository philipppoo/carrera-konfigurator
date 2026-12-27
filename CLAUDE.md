# Carrera-GO!!!-Streckenkonfigurator

Interaktiver Streckenkonfigurator als statische Webseite.
Sprache der Oberfläche und aller Antworten: **Deutsch**.

## Vorgehen
1. Diese CLAUDE.md mit allen Angaben anlegen.
2. Kurzen Plan zeigen und auf das OK des Nutzers warten.
3. In Etappen bauen: Geometrie und Grafik, Bestand, Vorschläge, Selbstbauen,
   Speichern.

## Technik
- Statische Webseite (HTML, CSS, JavaScript), ohne Server und ohne Konto
- Funktioniert auf Handy und Laptop, auch offline
- Grafik als SVG
- Die Streckensuche läuft im Browser, ohne die Oberfläche zu blockieren
- Tests für Geometrie, Kreisschluss und Überschneidungen

## Aufbau und Befehle
- `js/kern.js`: Teile, Lage, Kreisschluss (exakt in ganzen Zahlen),
  Überschneidungen, Regeln
- `js/suche.js`: Vorprüfung mit Begründung und Streckensuche;
  `js/suche-start.js` startet sie im Worker
- `js/ansicht.js`: SVG, `js/speicher.js`: localStorage, `js/app.js`: Oberfläche
- `sw.js`: Offline-Betrieb. Neue Dateien dort in `DATEIEN` eintragen und
  `CACHE` hochzählen.
- Klassische Skripte statt ES-Module, damit `index.html` per Doppelklick läuft.
  Der Worker entsteht aus dem Quelltext von `kernFabrik` und `sucheFabrik`;
  beide dürfen nichts von außerhalb benutzen.
- Tests: `npm test` (nur Node, keine Abhängigkeiten)

## Teilebestand (Startwerte, alle mit + / - änderbar)

| Anzahl | Teil | Maß |
|---|---|---|
| 17 | lange Gerade | 342 mm |
| 4 | kleine Gerade | 114 mm |
| 4 | Viertelkurve | 90 Grad |
| 4 | Achtelkurve | 45 Grad |
| 8 | Achtelkurve mit Neigung (4x Einfahrt, 4x Ausfahrt) | 45 Grad |
| 1 | Looping (zählt als EIN Teil, egal aus wie vielen Schienen) | siehe Geometrie |
| 1 | Startschiene | 114 mm |
| 1 | Rundenzähler | 114 mm |

## Geometrie
- Schienenbreite 114 mm
- Alle Kurven: Außendurchmesser 456 mm, Innendurchmesser 228 mm,
  also Radius der Schienenmitte 171 mm
- Looping: Die Ausfahrt liegt 114 mm nach LINKS versetzt. Im Grundriss kommt
  keine Länge in Fahrtrichtung dazu. Die Richtung ist umstellbar.

## Regeln
- Geschlossener Rundkurs
- Keine Überschneidungen, auch nicht im Bereich des Loopings
- Neigungskurven nur paarweise: Einfahrt + Ausfahrt ergeben 90 Grad
- Anlauf vor dem Looping: Ist die letzte Kurve davor eine Neigungskurve,
  ca. 1 m Gerade (Wert einstellbar), sonst reicht eine lange Gerade (342 mm)
- Nach einer Neigungskurve nie direkt eine flache Kurve, auch nicht in gleicher
  Richtung: dazwischen mindestens eine lange Gerade (342 mm)
- Passt nichts, erklären, was fehlt. Keine Loopings stillschweigend weglassen.

## Funktionen
- Wünsche: maximale Länge x Breite, Stil (lang, kurvig, schnell),
  alle Teile verbauen oder Reste erlaubt
- "Strecken berechnen": mehrere deutlich verschiedene Vorschläge mit Vorschau,
  Rundenlänge, Platzbedarf und übrigen Teilen
- Anzahl Loopings frei wählbar (0, 1, 2, ...)
- Große Ansicht: farbig je Teileart, nummeriert, Fahrtrichtung, Maße, Legende,
  Aufbauliste, Spiegeln und Drehen
- Selbst bauen: Teile anhängen und entfernen, Vorschlag übernehmen und ändern,
  live Restteile, Länge und Kreisschluss anzeigen
- Entfernen eines gewählten Teils hinterlässt einen Platzhalter, die Strecke
  rückt nicht nach. Das nächste Teil füllt ihn; "Lücke schließen" rückt nach.
- Bestand und Lieblingsstrecken im Browser speichern (localStorage)

## Nicht gewünscht
Brücken, Kreuzungen, Spurwechsel, 3D, Fotoerkennung, Fahrsimulation, Chat

## Vorlage "Meine erste Strecke" (real aufgebaut, funktioniert)
In Fahrtrichtung, L = Linkskurve, R = Rechtskurve:

3x lang, Looping, 2x lang, 2x Achtel L, 2x lang, 2x Neigung L,
2x Neigung L, 1x lang, 1x klein, 2x Achtel R, 3x lang, 1x Viertel R,
1x Viertel R, 1x lang, 1x klein, 1x lang, 1x Viertel L, 1x Viertel L,
1x lang, Start, Rundenzähler, 2x klein, 1x lang, 2x Neigung L, 2x lang,
2x Neigung L

Diese Strecke muss in den Tests exakt schließen.
