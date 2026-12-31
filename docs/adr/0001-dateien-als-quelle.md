# 0001: YAML-Dateien sind die einzige Quelle

> Für die Gestaltung teilweise abgelöst durch [0004](0004-gestaltung-in-der-app-aendern.md).

**Kontext:** Die Hausdaten sollen strukturiert in Dateien liegen und über Jahre lesbar bleiben. Änderungen passieren nur in den Dateien, auch mit Hilfe von Claude. Geprüft wurde, den Pascal Editor (3D-Editor) zu erweitern; er speichert in SQLite und seine Stärke, das Zeichnen per Maus, wird hier nicht gebraucht.

**Entscheidung:** Ein eigener Viewer liest YAML und schreibt nie. YAML erlaubt Kommentare und ist gut von Hand zu pflegen. Räume werden mit lichten Maßen eingegeben, Lagen als „Wand, Abstand von links, Höhe“, so wie man im Raum misst. Wandstärken werden berechnet statt eingegeben, damit sich Angaben nicht widersprechen können.

**Konsequenzen:** Kein Speichern, keine Datenbank, keine Schreibkonflikte. Möbel lassen sich nicht mit der Maus verschieben. Ist eine Datei fehlerhaft, zeigt die App die Fehler statt eines halben Hauses.
