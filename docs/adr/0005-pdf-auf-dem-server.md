# 0005: Das PDF entsteht auf dem Server mit pdfkit

**Kontext:** Die Wände sollen sich als PDF ausgeben lassen, maßstäblich und mit scharfen Linien, auch vom Handy aus. Das geht über die Druckfunktion des Browsers, mit einer Bibliothek im Browser oder auf dem Server.

**Entscheidung:** Der Server zeichnet das PDF mit `pdfkit` und liefert es unter `/api/v1/wall-sheets.pdf`. Was auf einer Wand zu sehen ist, berechnet die Fachlogik (`src/house/wallSheet.ts`) ohne Wissen über PDF.

**Verworfen:** Die Druckfunktion sieht je nach Browser anders aus und skaliert oft ungefragt. Eine Bibliothek im Browser müsste jeder laden und ließe sich schlechter testen.

**Konsequenzen:** Drittes Paket zur Laufzeit. Die eingebauten Schriften kennen nur westeuropäische Zeichen, andere erscheinen als „?“.
