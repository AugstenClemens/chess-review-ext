# Zug-Bewertung für die chess.com-Analyse

Zeigt oben rechts auf der zuletzt gezogenen Figur die Kategorie: Brilliant, Great, Best, Excellent, Good, Book, Forced, Inaccuracy, Mistake, Miss, Blunder. Stockfish läuft lokal auf deinem PC.

Über und unter dem Brett steht die Genauigkeit beider Spieler (Accuracy). Sie erscheint, sobald die ganze Partie durchgerechnet ist, bei 60 Zügen nach etwa einer halben Minute. Die Formel ist die von Lichess, der Wert weicht daher von chess.com ab.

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
