# house-docs

Dokumentiert ein Haus aus einfachen Textdateien: Stromkette vom Hausanschluss bis zur Steckdose, Räume in 3D, Möbel und Wandgestaltung. Möbel, Wände und Böden richtest du in der App ein; Grundriss und Elektrik änderst du nur in den Dateien.

**Mit Bildern vorgestellt:** <https://kleineloesungen.github.io/house-docs/>

> **Dieses Repo ist öffentlich. Echte Hausdaten gehören nicht hinein.** Sie liegen im Ordner `house/`, den Git ignoriert.

## Schnellstart

Voraussetzung: Node.js ab 22.18.

```bash
npm install
npm run build
npm start        # http://localhost:8080 mit dem Musterhaus, anderer Port über PORT in .env
npm test
```

Eigenes Haus anlegen:

```bash
cp -r examples/demo-house house
cp .env.example .env      # darin HOUSE_DIR=./house setzen
npm run check             # prüft die Dateien
npm start                 # nach Änderungen genügt es, die Seite neu zu laden
```

Wie die Dateien aufgebaut sind, steht in [docs/dateiformat.md](docs/dateiformat.md).

Damit Änderungen am eigenen Haus nachvollziehbar bleiben, kann `house/` ein eigenes Git-Repo sein (`git init house`), das du nur privat sicherst.

## Wandskizzen als PDF

Unter der Raumauswahl steht „Wandskizzen als PDF“, für den gewählten Raum oder das ganze Haus. Jeder Raum beginnt auf einer neuen Seite:

- kleiner Grundriss mit den Buchstaben der Wände und allem an Decke und Boden
- jede Wand maßstäblich mit Türen, Fenstern, Geräten und Leitungen, darunter eine Tabelle mit Abstand, Höhe, Ausführung und Sicherung
- „Weg zum Hausanschluss“: über welche Leitung, Klemme, Sicherung und welchen FI alles angeschlossen ist
- Leitungen, deren Verlauf niemand kennt. Sie fehlen in den Skizzen, liegen aber trotzdem irgendwo

Der Maßstab stimmt nur, wenn du ohne Anpassung an die Seite druckst („Tatsächliche Größe“).

## Etwas finden

- **Suche** in der Kopfzeile: ID, Name, Art oder Raum eintippen, zum Beispiel `S-EG-04` oder `Steckdose Bad`. Die Eingabetaste nimmt den ersten Treffer. Die App zeigt das Gerät im Modell, ohne die Ansicht zu wechseln: von oben markiert, im Raum stehst du davor. Geräte im Verteiler zeigt sie unter „Elektrik“.
- **Elemente:** Unter der Raumauswahl steht, was im gewählten Raum eingebaut ist, mit Höhe und dem Hinweis, was nur geschätzt ist oder noch fehlt.

„Elektrik“ zeigt die **Stromkreise** als Baum: Hausanschluss, FI, Sicherung, Raum, Geräte. Klick auf Sicherung oder FI hebt hervor, was beim Abschalten ohne Strom ist, Klick auf ein Gerät den Weg zurück. „Zuordnung vermutet“ steht an allem, was in den Dateien mit `power_certainty: assumed` eingetragen ist. Unter **Verteiler** siehst du die Schränke Reihe für Reihe.

Das 3D-Bild folgt der Auswahl, egal ob du etwas suchst oder in Details, „Elektrik“ oder „Prüfung“ anklickst. Wechselst du selbst in einen anderen Raum, wird die Auswahl aufgehoben.

Die Adresse merkt sich Ansicht und Auswahl: Neuladen zeigt dieselbe Stelle, und die Zurück-Taste des Browsers führt zum vorigen Schritt. Die Esc-Taste schließt die Details.

Auswählen wechselt nie von der Übersicht in den Raum. Hinein kommst du mit „Im Raum“, „Im Raum zeigen“ oder einem Doppelklick auf den Boden.

**Farben und Zeichen:** Strom ist blau, Netzwerk grün, SmartHome violett. Ein ausgefülltes Zeichen ist von außen sichtbar, ein offenes Quadrat mit Kreuz liegt unter dem Putz.

**Was hängt zusammen?** Ausgewähltes ist rot, woher der Strom kommt orange, was versorgt wird grün und was schaltet oder geschaltet wird violett; alles andere tritt zurück. Die Bögen in der Übersicht zeigen nur, _dass_ etwas zusammengehört, nicht den Verlauf der Leitung. Geht die Kette in einem anderen Geschoss weiter, führt „Weiter im …“ dorthin.

## Maße ablesen

Steckdose, Leuchte, Verteiler, Wand oder Möbel anklicken. Maßlinien in 3D und ein Kasten zeigen den Abstand zu Ecken, Boden, Decke, Türen und Fenstern, gemessen ab der Mitte des Geräts oder ab der Kante des Möbels. „ca.“ steht vor Maßen, deren Lage nur geschätzt ist. Fehlt die Höhe in den Daten, gibt es keine Maße nach oben und unten.

## Einrichten

Unter „Räume“ auf **Einrichten** klicken:

- **Möbel:** hinzufügen, mit Maus oder Finger ziehen, drehen und auf die Maße deiner Möbel bringen. Nahe an der Wand rasten sie bündig ein. „Fixiert“ schützt feste Teile wie Treppen.
- **An der Wand:** Wandbrett und Hängeschrank drehen sich beim Ziehen von selbst zur nächsten Wand. Jedes andere Möbel hebst du mit „Über Boden“ an.
- **Trockenbauwand:** steht frei im Raum oder an einer Wand und reicht zunächst bis zur Decke. Länge, Dicke und Höhe stellst du wie bei Möbeln ein. Vorder- und Rückseite bekommen je Farbe, Streifen oder Tapete und geplante Steckdosen; diese sind nur ein Entwurf und gehören zu keinem Stromkreis.
- **Eigene Objekte:** aus Quadern und Zylindern zusammensetzen, oder ein vorhandenes Möbel in Bauteile zerlegen und anpassen. Danach stehen sie in allen Räumen unter „Möbel hinzufügen“; jede Kopie ist unabhängig.
- **Wand und Boden:** Fläche anklicken, dann Farbe, Streifen oder Bild wählen. Eigene Fotos werden verkleinert und ohne Aufnahmeort gespeichert.
- **Varianten:** „Als neue Variante“ hält eine Idee fest, ohne das Original zu ändern. Ein Klick auf den Namen wechselt zwischen den Ideen, auch ohne „Einrichten“ und mit gleicher Blickrichtung. „Aktiv setzen“ bestimmt, was beim Öffnen erscheint; „Variante verwerfen“ löscht eine Idee.
- **Speichern** schreibt in `design/` und `assets/textures/`. Kommentare am Dateianfang bleiben, weiter unten stehende gehen verloren.

## Konfiguration

Umgebungsvariablen oder `.env`, Vorlage in `.env.example`:

| Variable        | Bedeutung                                            | Standard                |
| --------------- | ---------------------------------------------------- | ----------------------- |
| `HOUSE_DIR`     | Ordner mit den Hausdateien                           | `./examples/demo-house` |
| `HOST`          | Netzwerkadresse, auf der die App lauscht             | `127.0.0.1`             |
| `PORT`          | Port; gilt auch für `npm run dev` und Docker Compose | `8080`                  |
| `ALLOWED_HOSTS` | Namen, unter denen die App geöffnet werden darf      | `localhost,127.0.0.1`   |

## Aufbau

| Ordner                 | Inhalt                                                              |
| ---------------------- | ------------------------------------------------------------------- |
| `src/house/`           | Fachlogik: Dateiformat, Geometrie, Stromkette, Prüfregeln           |
| `src/server/`          | liest die Dateien und liefert sie aus ; schreibt nur die Gestaltung |
| `src/web/`             | Oberfläche und 3D-Ansicht                                           |
| `src/texts/`           | alle deutschen Texte                                                |
| `examples/demo-house/` | erfundenes Musterhaus                                               |
| `docs/`                | Dateiformat und Architektur-Entscheidungen                          |
| `site/`                | Produktseite                                                        |

Zum Entwickeln `npm start` und in einem zweiten Terminal `npm run dev` starten.

## Betrieb

Die Produktseite aus `site/` veröffentlicht GitHub Actions bei jeder Änderung auf `main`. Sie zeigt nur das Musterhaus.

```bash
HOUSE_DIR=/pfad/zu/house ALLOWED_HOSTS=haus.example.internal docker compose up -d --build
```

Der Container läuft als Nutzer 1000 und braucht Schreibrecht auf `design/` und `assets/textures/` im Hausordner; beide Ordner müssen vorhanden sein. Alles andere ist nur lesbar eingehängt.

Der Container ist nur auf dem Server selbst erreichbar und **hat keine eigene Anmeldung**. Für den Zugriff aus dem Heimnetz oder per VPN gehört ein Reverse-Proxy davor, der TLS und Anmeldung übernimmt. Beispiel für Caddy auf demselben Server:

```caddyfile
haus.example.internal {
	@outside not remote_ip private_ranges
	abort @outside
	basic_auth {
		# Hash erzeugen: caddy hash-password
		benutzername <hash>
	}
	# derselbe Port wie in PORT
	reverse_proxy 127.0.0.1:8080
}
```

Keine Portfreigabe im Router einrichten: Grundriss und Technik eines bewohnten Hauses gehören nicht ins Internet.

## Lizenz

[GPL-3.0](LICENSE). Die Schrift Grandstander steht unter der [SIL Open Font License](site/fonts/OFL.txt).

**Auf einer NAS** mit Docker Compose und Caddy: fertiges Image und Schritte in [docs/nas.md](docs/nas.md).
