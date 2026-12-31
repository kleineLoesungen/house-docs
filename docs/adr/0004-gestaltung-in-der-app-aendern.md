# 0004: Gestaltung wird in der App geändert, der Rest in Dateien

**Kontext:** Möbel, Wände und Böden probiert man aus. Das geht mit der Maus besser als mit Zahlen in einer Datei. Grundriss und Elektrik beschreiben dagegen, was gebaut ist; dort wäre eine versehentliche Änderung ein Schaden.

**Entscheidung:** Der Server darf genau zwei Dinge schreiben: `design/*.yaml` und neue Bilder in `assets/textures/`. Die Dateien bleiben die einzige Quelle und von Hand änderbar. Je Raum wird die ganze Gestaltung gespeichert. Der Browser nennt dabei den Stand, auf dem die Änderung beruht (`If-Match`); hat sich die Datei inzwischen geändert, wird nicht gespeichert. Bilder werden nie überschrieben.

**Konsequenzen:** Beim Speichern schreibt die App die Datei des Raums neu. Kommentare am Dateianfang bleiben, Kommentare weiter unten gehen verloren. Wer die App öffnen kann, kann auch die Gestaltung ändern; die Anmeldung übernimmt weiterhin der Reverse-Proxy (ADR 0002). Gegen Anfragen fremder Websites schützen Host-Prüfung, `Sec-Fetch-Site` und die Pflicht zu `PUT` mit eigenem Content-Type. Im Container sind nur die beiden Ordner beschreibbar eingehängt.
