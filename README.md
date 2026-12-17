# Zug-Bewertung für die chess.com-Analyse

Zeigt oben rechts auf der zuletzt gezogenen Figur die Kategorie: Brilliant, Great, Best, Excellent, Good, Book, Forced, Inaccuracy, Mistake, Miss, Blunder. Stockfish läuft lokal auf deinem PC.

Über dem Brett steht eine Übersicht: Genauigkeit (Accuracy) und die Zahl der Züge je Kategorie, für beide Spieler. Sie erscheint, sobald die ganze Partie durchgerechnet ist, bei 60 Zügen nach etwa einer halben Minute. Die Formel ist die von Lichess, der Wert weicht daher von chess.com ab.

Unten rechts sitzt der Coach:

- **Urteil mit Spott**: zu jedem Zug eine Erklärung, warum er schlecht war (Figur eingestellt, Matt verpasst, Material verloren) und was besser gewesen wäre. Regelbasiert aus den Engine-Daten, ohne Internet und ohne KI-Dienst.
- **Deep analysis**: dieselbe Erklärung mit Suchtiefe 22 statt 14. Dauert ein paar Sekunden.
- **Play coach**: du spielst ab der aktuellen Stellung auf dem chess.com-Brett weiter, Stockfish antwortet mit der gewählten Stärke und kommentiert jeden deiner Züge. Die Züge des Coaches werden per simuliertem Mausklick gespielt. Bauernumwandlung ist ungetestet.

## Review-Seite

Nach einer beendeten Partie erscheint unter dem grünen "Game Review"-Knopf von chess.com ein Knopf **Start review**. Er öffnet in einem neuen Tab eine eigene Review-Seite: Brett mit Bewertungsleiste, Zusammenfassung (Genauigkeit und Zahl der Züge je Kategorie), Bewertungsverlauf, Zugliste mit Symbolen und der Coach mit Spott, Begründung und Deep analysis. Mehrere Stockfish-Worker rechnen parallel, eine Partie mit 30 Zügen ist in etwa 10 Sekunden durch. Die Züge werden aus der Zugliste von chess.com gelesen, alles Weitere läuft lokal im Tab.

## Installieren (Chrome, Edge, Brave)

1. Auf der GitHub-Seite "Code" > "Download ZIP" und entpacken (oder `git clone`).
2. `chrome://extensions` öffnen (Edge: `edge://extensions`).
3. Oben rechts "Entwicklermodus" einschalten.
4. "Entpackte Erweiterung laden" und den Ordner mit der `manifest.json` wählen.

### Firefox

Die signierte Version installieren: die `.xpi`-Datei aus den GitHub-Releases öffnen oder in `about:addons` über das Zahnrad "Add-on aus Datei installieren" wählen. Falls Firefox fragt, den Zugriff auf chess.com erlauben.

Nach einem Update (`git pull`): auf der Erweiterungsseite den runden Pfeil klicken und den chess.com-Tab neu laden.

## Benutzen

1. Eine beendete Partie in der Analyse öffnen (Adresse beginnt mit `chess.com/analysis`).
2. Einen Zug in der Liste anklicken oder mit den Pfeiltasten durchgehen.
3. Kurz erscheint "…", dann das Symbol.

Auf Live- und Daily-Partien bleibt die Extension absichtlich aus. Engine-Hilfe während einer Partie ist Betrug und führt zur Sperre.

## Grenzen

- In Nebenvarianten und eigenen Startstellungen musst du Zug für Zug durchgehen.
- Die Kategorien sind nachgebaut. chess.com rechnet anders, einzelne Züge können abweichen.
- Brilliant erkennt nur Opfer der gerade gezogenen Figur.
- Book kennt nur die gängigen Hauptvarianten.

## Test

`node test.js`

Kein offizielles chess.com-Produkt und nicht mit chess.com verbunden.

## Lizenz

`engine/` enthält Stockfish.js 19 (GPL-3.0, siehe `engine/Copying.txt`). Quellcode: https://github.com/nmrugg/stockfish.js
