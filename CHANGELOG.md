# Changelog

Format nach [Keep a Changelog 2.0.0](https://keepachangelog.com/en/2.0.0/), Versionen nach [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- Räume in 3D aus Grundrissmaßen, mit Türen, Fenstern, Möbeln, Farben, Streifen und Bildtapeten.
- Stromkette von jeder Steckdose, Leuchte und jedem Rollladen bis zum Hausanschluss.
- Ansicht der Verteiler mit Stromkreisen.
- Stromkreise als Baum vom Hausanschluss über FI und Sicherung bis zu Raum und Gerät; eine Auswahl zeigt, was ohne Strom ist.
- Wandskizzen als PDF, je Raum oder für das ganze Haus, mit Tabellen und dem Weg zum Hausanschluss.
- Strom, Netzwerk und SmartHome in eigenen Farben; Enden und Verteiler unter dem Putz haben ein eigenes Zeichen (`mounting`, `system`, `data_socket`).
- Abhängigkeiten im Modell: Stromzufuhr, Versorgtes und Steuerung in eigenen Farben mit Bögen und Legende, auch über Raumverteiler und Geschosse hinweg.
- Auswählen lässt die Übersicht stehen; in den Raum führen „Im Raum“ und ein Doppelklick auf den Boden.
- Zurück-Taste führt zum vorigen Raum oder Gerät; nach dem Neuladen steht dieselbe Ansicht da.
- `power_certainty: assumed` kennzeichnet vermutete Zuordnungen, auch bei allem dahinter.
- Raum oder Verteiler steht bei jedem Gerät, auch in Details, Leitungen und „Prüfung“.
- Leitungsverlauf in der Wand, getrennt nach bekannt und vermutet, mit Fotos.
- Prüfung der Dateien auf Fehler und Lücken, in der App und mit `npm run check`.
- Begehung: im Raum stehen, sich umsehen und durch die Türen in andere Räume laufen.
- Raumverteiler mit Klemmen, Leitungen von Verteiler zu Verteiler; in 3D heller als Schaltschränke.
- Lagen als „geschätzt“ kennzeichnen und Höhen offen lassen.
- Einrichten in der App: Möbel ziehen, drehen und bemaßen, Wände und Böden mit Farbe, Streifen oder eigenen Bildern gestalten, mit Rückgängig und Speichern in die Dateien.
- Varianten je Raum: Ideen festhalten, vergleichen, aktiv setzen und verwerfen.
- Maße beim Anklicken: Abstände von Steckdosen, Leuchten, Verteilern und Möbeln, dazu Größe und Öffnungen jeder Wand.
- Trockenbauwand als Raumteiler oder Vorsatzwand, die von selbst bis zur Decke reicht, mit Tapete oder Farbe je Seite und geplanten Steckdosen.
- Eigene Objekte aus Bauteilen, dazu Wandbrett, Hängeschrank und Küchenzeile.
- Suche in der Kopfzeile: findet Geräte, Verteiler und Räume aus jeder Ansicht und stellt dich im Raum davor.
- Das 3D-Bild folgt jeder Auswahl in Geschoss und Raum, auch aus Details, „Elektrik“ und „Prüfung“.
- Liste der Elemente im gewählten Raum mit Höhe und Hinweis auf Geschätztes und Fehlendes.
- Die Hälften einer Doppeldose sind einzeln zu sehen und sicher anzuklicken.
- Musterhaus als Vorlage.
- Fehlende Schreibrechte werden beim Start protokolliert und in der App als Ursache genannt.
- Fertiges Container-Image und Compose-Datei für den Betrieb auf einer NAS.
- Treppe, die nur aus Stufen besteht, damit der Raum darunter zu sehen ist.
- Wände, die nicht bis zur Decke reichen, z. B. Brüstungen und Duschtrennwände.
