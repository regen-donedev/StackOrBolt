# StackOrBolt · Safety Race

Eigenständige Testversion auf Grundlage von dac9e4b. Sie enthält eine neue
Bewertungsfunktion, aber keine geänderten Spielregeln und keinen neuen
Suchalgorithmus. Die früheren Patches sind keine Voraussetzung.

## Die neue Bewertung einschalten

Im Einstellungsmenü:
- Towers that reached the safety zone: **1**
- Opponent pieces conquered: **0**
- Max stack size: **1**

Nur für diese Kombination wählt die KI die neue Heuristik. Für alle anderen
Regelkombinationen und ihre Schieberegler bleibt die alte Heuristik erhalten.
Suchtiefe und Zeitlimit gelten in beiden Modi.

## Was bewertet wird

- Schnellster plausibler Läufer und ein schwächer gewichteter Plan B, auf
  Hin- und Rückweg. Der Abstand wird in ungefähr nötigen Zügen statt nur
  Reihen geschätzt.
- Blockierte Landefelder sowie gegnerische Felder, die in einem Zug erreicht
  werden können. Beim Seitenwechsel gelten Wraparound und die Sperre gegen
  zwei horizontale Züge hintereinander. Die Gefahrenkarte zeigt die aktuelle
  Stellung; sie behauptet nicht, mehrere Züge vorherzusagen.
- Material als kleiner, abnehmender Zuschlag. Ein echter Sieg durch Ankunft
  oder Schlagen des letzten gegnerischen Turms bleibt vorrangig und wird
  vom bestehenden Minimax geprüft.

In der konkreten Replay-Stellung vor Zug 44 wählen beide bei Suchtiefe 4
B4→D4. Bei Tiefe 5 wählt das Original D6→D4, die neue Variante D6→D5.
Beide D6-Verteidigungen verzögern in dieser Stellung den erzwungenen Verlust,
retten sie aber nicht.

Die erste stärker auf den Läufer konzentrierte Variante schnitt bei Tiefe 3
schlechter ab (3:9 und mit einem Zwischengewicht 4:8). Für diese Version
wiegt Material daher etwas stärker. Im A/B-Test gewann diese Version bei
Tiefe 2 mit 21:3 (Seed 20261218; 12 Paare) und bei Tiefe 3 mit 11:1
(Seed 6187; 6 Paare). Auf neuen Startstellungen bei Tiefe 3: 10:2
(Seed 881207; 6 Paare). Das sind kleine Vergleichsläufe, kein Nachweis
allgemeiner Spielstärke oder für einen Vorteil bei Tiefe 4.

## Lokal ausprobieren

ZIP entpacken und im Ordner mit `index.html` ausführen:

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

Danach http://127.0.0.1:8000 im Browser aufrufen und die drei Regeln wie
oben einstellen. Die ZIP-Datei enthält auch einen Git-Patch für dac9e4b.
`node tests/race.mjs` prüft die Bewertung und einen direkten Sieg.
Für den A/B-Test aus dem ursprünglichen Checkout eine Vergleichsdatei erzeugen:

```sh
git show dac9e4b:modules/MinimaxAB.js > modules/Legacy.tmp.js
DEPTH=2 PAIRS=12 SEED=20261218 node tests/race-ab.mjs
rm modules/Legacy.tmp.js
```

Jede erzeugte frühe Stellung wird zweimal getestet, mit vertauschten Seiten
für Original und neue Bewertung. Beide erhalten dieselbe Suchtiefe.
