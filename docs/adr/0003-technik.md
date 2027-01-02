# 0003: TypeScript, three.js, kein UI-Framework

**Kontext:** Die App ist klein, soll lange ohne Pflegeaufwand laufen und für Menschen prüfbar sein.

**Entscheidung:** TypeScript für Server und Oberfläche mit gemeinsamer Fachlogik. Node führt TypeScript direkt aus, der Server braucht keinen Build. three.js zeichnet 3D, die Oberfläche nutzt das DOM direkt. Zur Laufzeit gibt es nur zwei Pakete: `yaml` und `zod` (seit [0005](0005-pdf-auf-dem-server.md) auch `pdfkit`).

**Konsequenzen:** Wenige Abhängigkeiten. Node ab 22.18 ist Pflicht. Wächst die Oberfläche deutlich, sollte ein Framework neu geprüft werden.
