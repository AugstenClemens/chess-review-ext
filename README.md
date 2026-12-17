# Zug-Bewertung für chess.com

Die Extension bewertet Züge mit einem lokalen Stockfish und zeigt die Kategorie (Brilliant, Great, Best, Excellent, Good, Book, Forced, Inaccuracy, Mistake, Miss, Blunder) oben rechts auf der zuletzt gezogenen Figur. Es gibt zwei Orte dafür: die Analyse-Seite von chess.com und eine eigene Review-Seite.

## Review-Seite

Nach einer beendeten Partie steht unter dem grünen "Game Review"-Knopf von chess.com der Knopf **Start review**. Er öffnet in einem neuen Tab:

- Brett mit Bewertungsleiste und Pfeil für den besseren Zug
- Zusammenfassung mit Genauigkeit (Accuracy) und der Zahl der Züge je Kategorie, für beide Spieler
- Bewertungsverlauf zum Anklicken und Zugliste mit Symbolen
- Coach: Urteil, Spott, Begründung und der bessere Zug zu jedem Zug

**Deep analysis** rechnet die ganze Partie noch einmal mit Suchtiefe 22 statt 14 und zeigt eine zweite, genauere Accuracy. Bei 65 Halbzügen dauert das gut eine Minute.

Mehrere Stockfish-Worker laufen parallel; eine Partie mit 30 Zügen ist nach etwa 10 Sekunden durchgerechnet. Die Züge kommen aus der Zugliste von chess.com, alles Weitere läuft lokal im Tab. Die Formel für die Accuracy ist die von Lichess, die Werte weichen deshalb von chess.com ab.

## Analyse-Seite

Auf `chess.com/analysis` erscheinen die Symbole direkt auf dem Brett. Über dem Brett steht dieselbe Übersicht aus Accuracy und Kategorien, sobald die Partie durchgerechnet ist (bei 60 Zügen nach etwa einer halben Minute). Unten rechts sitzt der Coach, im Review-Kopf neben dem Herz der Knopf **Play coach**.

**Play coach**: Du spielst ab der aktuellen Stellung auf dem chess.com-Brett weiter, Stockfish antwortet in der gewählten Stärke und der Coach kommentiert jeden deiner Züge. Die Antworten werden per simuliertem Mausklick gezogen. Die Bauernumwandlung des Coaches ist ungetestet.

Der Coach arbeitet regelbasiert mit den Engine-Daten, ohne Internet und ohne KI-Dienst. Er erkennt eingestellte Figuren, verpasstes Matt und Materialverlust.

## Installieren (Chrome, Edge, Brave)

1. Auf der GitHub-Seite "Code" > "Download ZIP" und entpacken (oder `git clone`).
2. `chrome://extensions` öffnen (Edge: `edge://extensions`).
3. Oben rechts "Entwicklermodus" einschalten.
4. "Entpackte Erweiterung laden" und den Ordner mit der `manifest.json` wählen.

### Firefox

Die signierte `.xpi`-Datei aus den GitHub-Releases öffnen, oder in `about:addons` über das Zahnrad "Add-on aus Datei installieren" wählen. Falls Firefox fragt, den Zugriff auf chess.com erlauben.

Nach einem Update (`git pull`) auf der Erweiterungsseite den runden Pfeil klicken und den chess.com-Tab neu laden.

## Grenzen

- Auf Live- und Daily-Partien bleibt die Analyse-Seiten-Funktion absichtlich aus. Engine-Hilfe während einer Partie ist Betrug und führt zur Sperre. Die Review-Seite startet nur nach Spielende.
- In Nebenvarianten und eigenen Startstellungen musst du die Analyse-Seite Zug für Zug durchgehen.
- Die Kategorien sind nachgebaut. chess.com rechnet tiefer, einzelne Züge weichen ab.
- Brilliant erkennt nur Opfer der gerade gezogenen Figur.
- Book kennt nur die gängigen Hauptvarianten.
- Liest die Review-Seite die Zugliste nicht, hat chess.com sein Layout geändert.

## Test

`node test.js`

Kein offizielles chess.com-Produkt und nicht mit chess.com verbunden.

## Lizenz

`engine/` enthält Stockfish.js 19 (GPL-3.0, siehe `engine/Copying.txt`). Quellcode: https://github.com/nmrugg/stockfish.js
