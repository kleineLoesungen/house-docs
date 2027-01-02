# Dateiformat

Alle Angaben in **Zentimetern**. Unbekannte Felder meldet die App als Fehler, damit Tippfehler auffallen. Nach jeder Änderung `npm run check` ausführen.

```
house.yaml            Name des Hauses
floors/*.yaml         je Geschoss: Umriss, Räume, Türen, Fenster
electrical/*.yaml     Verteiler, Geräte, Leitungen (beliebig aufteilbar)
design/*.yaml         je Raum: Wände, Boden, Möbel
assets/               Bilder (png, jpg, webp), z. B. textures/ und photos/
```

IDs bestehen aus Buchstaben, Ziffern, `-` und `_` und sind im ganzen Haus eindeutig. Bewährt hat sich, was auch auf dem Etikett im Schaltschrank steht.

## Reihenfolge beim Erfassen

1. Umriss und Räume eines Geschosses, dann `npm run check` und in 3D ansehen.
2. Türen und Fenster.
3. Verteiler mit Sicherungen und Aktoren.
4. Steckdosen, Licht, Rollläden, Schalter mit Lage und `power_from`.
5. Leitungen, Verlauf nur wo bekannt. Wandfotos dazulegen.
6. Gestaltung und Möbel.

## Geschosse: `floors/*.yaml`

Nullpunkt ist die linke obere Außenecke des Grundrisses, `x` zeigt nach rechts, `y` nach unten. Für Räume zählt das **lichte Maß**. Die Wandstärke ergibt sich aus dem Abstand zwischen den Räumen.

```yaml
id: ground
name: Erdgeschoss
elevation: 0 # Höhe des Fußbodens, Obergeschoss z. B. 280
height: 250 # Raumhöhe
outline: [[0, 0], [1000, 0], [1000, 800], [0, 800]]
rooms:
  - id: living-room
    name: Wohnzimmer
    corners: [[36, 36], [560, 36], [560, 764], [36, 764]]
openings:
  - {
      id: O-EG-05,
      type: window,
      room: living-room,
      wall: A,
      offset: 140,
      width: 240,
      height: 130,
      sill: 90,
    }
```

**Ecken im Uhrzeigersinn** angeben, auch bei L-förmigen Räumen. Daraus ergeben sich die Wandbuchstaben:

```
Ecke 1 ──── A ──── Ecke 2
  │                  │
  D                  B
  │                  │
Ecke 4 ──── C ──── Ecke 3
```

**`offset` ist der Abstand von der linken Ecke, wenn du im Raum stehst und auf die Wand schaust.** Das gilt für Türen, Fenster und Geräte.

`type` ist `door`, `window` oder `passage` (Durchgang). `offset` meint den linken Rand, `sill` die Brüstungshöhe. Eine Tür zwischen zwei Räumen wird nur einmal eingetragen.

### Niedrige Wände

Brüstungen und Trennwände, die nicht bis zur Decke reichen, gehören zum Umriss des Raums. `low_walls` nennt ihre Seiten im Uhrzeigersinn und die Höhe:

```yaml
- id: bathroom
  name: Bad
  corners:
    [[572, 36], [964, 36], [964, 336], [572, 336], [572, 232], [692, 232], [692, 220], [572, 220]]
  low_walls:
    - { walls: [E, F, G], height: 200 }
```

```
┌──────── A ────────┐
H                   │
├── G ──┐           │
│       F           B
├── E ──┘           │
D                   │
└──────── C ────────┘
```

Alle sichtbaren Seiten müssen genannt sein. Geräte lassen sich darauf platzieren wie auf jeder anderen Wand. Endet eine Seite mitten in einer geraden Wand, dort eine zusätzliche Ecke setzen.

## Elektrik: `electrical/*.yaml`

Jede Datei darf `panels`, `devices` und `cables` enthalten.

### Geräte

```yaml
devices:
  - id: L-EG-01
    type: light
    name: Deckenlicht Sofa
    power_from: ACT-01/1 # einen Schritt Richtung Hausanschluss, hier Aktor Kanal 1
    controlled_by: [T-EG-01] # wer schaltet, ist eine eigene Angabe
    location: { room: living-room, ceiling: [262, 540] }
```

| Feld                      | Bedeutung                                                                                          |
| ------------------------- | -------------------------------------------------------------------------------------------------- |
| `type`                    | siehe unten                                                                                        |
| `power_from`              | wovon das Gerät direkt gespeist wird. Durchgeschleifte Steckdosen zeigen auf die vorige Steckdose. |
| `power_certainty`         | `assumed`, wenn nur vermutet ist, woran das Gerät hängt. Gilt auch für alles dahinter.             |
| `mounting`                | `in_box`: endet in einer Dose, von außen sichtbar. `under_plaster`: Ende liegt unter dem Putz.     |
| `system`                  | `power`, `network` oder `smart_home`. Nur nötig, wenn es nicht aus dem Typ folgt.                  |
| `controlled_by`           | Schalter, Taster oder Sensoren                                                                     |
| `channels`                | Anzahl Kanäle eines Aktors. Verweise brauchen dann den Kanal: `ACT-01/2`                           |
| `rating`, `model`, `note` | freier Text, z. B. `B16`                                                                           |
| `photos`                  | Bilder unterhalb von `assets/`, z. B. `[photos/wand.jpg]`                                          |

Lage, eine von drei Formen (`ceiling` und `floor` ab der ersten Raumecke):

```yaml
location: { room: kitchen, wall: A, offset: 70, height: 115 }
location: { room: kitchen, ceiling: [196, 150] }
location: { room: kitchen, floor: [100, 80] }
```

`height` darf fehlen, solange niemand gemessen hat. Die App zeichnet das Gerät dann in üblicher Höhe und meldet eine Lücke. Mit `certainty: assumed` erscheint eine Lage als „geschätzt“, etwa wenn sie nur aus einem Plan abgelesen ist.

Typen: `supply` Hausanschluss · `meter` Zähler · `main_switch` Hauptschalter · `surge_protection` Überspannungsschutz · `rcd` FI · `breaker` Sicherung · `rcbo` FI/LS · `fuse` Schmelzsicherung · `power_supply` Netzteil · `controller` Steuerung · `gateway` Gateway · `actuator` Aktor · `junction_box` Abzweigdose · `terminal` Klemme · `socket` Steckdose · `data_socket` Netzwerkdose · `switch` Schalter/Taster · `light` Licht · `shutter` Rollladen · `sensor` Sensor · `appliance` Gerät · `other` Sonstiges

### Verteiler

Was im Schrank sitzt, steht direkt beim Verteiler und braucht keine eigene `location`.

```yaml
panels:
  - id: HV
    name: Hauptverteilung
    location: { room: utility-room, wall: C, offset: 60, height: 150 }
    devices:
      - { id: F-01, type: breaker, rating: B16, power_from: FI-01, rail: 2, slot: 1, modules: 1 }
```

`mounting: under_plaster` kennzeichnet auch Verteiler, deren Deckel überputzt ist.

`rail` ist die Reihe, `slot` der Platz in der Reihe, `modules` die Breite in Teilungseinheiten.

### Raumverteiler

Eine Unterverteilung mit Klemmen ist ebenfalls ein Verteiler. Jede angeschlossene Ader bekommt eine Klemme, deren `power_from` auf Sicherung, Aktorkanal oder eine Klemme in einem anderen Verteiler zeigt. Geräte im Raum zeigen auf ihre Klemme.

```yaml
panels:
  - id: UV-BAD
    name: Raumverteiler Bad
    location: { room: bathroom, wall: C, offset: 60 }
    devices:
      - { id: KL-BAD-1, type: terminal, name: Ader 1, power_from: ACT-01/3 }
      - { id: KL-BAD-2, type: terminal, name: Ader 2, note: nicht angeschlossen } # ohne power_from = ohne Strom
```

Die beiden Richtungen eines Rollladens teilen sich einen Aktorkanal und eine Klemme.

### Leitungen

```yaml
cables:
  - id: K-EG-01
    from: F-01
    to: S-EG-01
    type: NYM-J 3x1,5
    photos: [photos/wand.jpg]
    route: # weglassen, wenn unbekannt
      floor: ground
      certainty: known # known = belegt, assumed = vermutet (gestrichelt)
      points: [[904, 768, 150], [904, 768, 230], [566, 768, 230]] # x, y, Höhe über Boden
```

In der einzeiligen Schreibweise mit `{ … }` muss Text mit Komma in Anführungszeichen stehen: `type: "NYM-J 3x1,5"`.

`from` und `to` dürfen auch Verteiler sein. Eine Zuleitung mit zehn Adern ist so ein einziger Eintrag: `from: HV`, `to: UV-BAD`. Zu den Geräten führt je Abgang eine Leitung, `from: UV-BAD`. Führt sie weiter, beginnt die nächste beim vorigen Gerät. Steckdosen im selben Rahmen (gleiche Höhe, höchstens 8 cm Abstand) brauchen keine eigene Leitung.

`from` und `to` müssen zu `power_from` passen. Ausgenommen sind Signalleitungen, die bei Schalter, Sensor, Steuerung oder Gateway beginnen, sowie Netzwerk und SmartHome.

**Strom, Netzwerk oder SmartHome** folgt aus den Geräten an beiden Enden: Netzwerkdosen gehören zum Netzwerk, Sensoren, Steuerungen und Gateways ohne `power_from` zu SmartHome. Im Zweifel gilt eine Leitung als Strom, zum Beispiel zwischen Schalter und Leuchte, denn sie kann Netzspannung führen. `system: smart_home` an der Leitung legt es fest.

## Gestaltung: `design/*.yaml`

```yaml
room: child-room
floor: { type: image, file: textures/oak.png, width: 120, height: 120 }
walls:
  default: { type: paint, color: "#f4f1e8" } # alle übrigen Wände
  D:
    type: stripes
    direction: vertical # oder horizontal
    stripes: [{ color: "#e9c46a", width: 22 }, { color: "#f7f0dc", width: 22 }]
furniture:
  - { type: bed, position: [60, 150], size: [100, 205, 55], rotation: 0, color: "#7f9fb5" }
```

- **Tapete:** `width` und `height` geben an, wie groß das Bild auf der Wand ist; danach wiederholt es sich.
- **Streifen** wiederholen sich ab der linken Ecke bzw. ab dem Boden. Ein gestrichener Sockel entsteht, wenn die Breiten zusammen die Raumhöhe ergeben (110 + 140 bei 250).
- **Treppen:** `stairs` ist bis zum Boden geschlossen, `open_stairs` besteht nur aus den Stufen und lässt den Raum darunter frei.
- **Farben** immer in Anführungszeichen, sonst liest YAML das `#` als Kommentar.
- **Möbel:** `position` ist die Mitte ab der ersten Raumecke, `size` ist Breite, Tiefe, Höhe. Bei `rotation: 0` zeigt die Vorderseite auf dem Plan nach unten, positive Werte drehen im Uhrzeigersinn. `lift` hebt das Möbel an, z. B. für Hängeschränke. `locked: true` schützt feste Teile wie Treppen davor, in der App versehentlich verschoben zu werden.
- Möbeltypen: `box`, `sofa`, `bed`, `table`, `chair`, `cabinet`, `shelf`, `rug`, `tv`, `lamp`, `plant`, `stairs`, `wall_board` (Wandbrett), `wall_cabinet` (Hängeschrank), `kitchen_unit` (Küchenzeile), `drywall` (Trockenbauwand, zum Beispiel als Raumteiler oder Vorsatzwand), `custom` (eigenes Objekt)
- **Trockenbauwand:** `front` und `back` beschreiben je Seite `finish` (wie bei Wänden) und geplante `sockets`, gemessen von der linken Kante der Seite und vom Boden bis zur Mitte: `front: { finish: { type: paint, color: "#a9b5ac" }, sockets: [{ offset: 40, height: 30 }] }`. Eingebaute Steckdosen gehören in die Elektrik-Dateien.
- **Eigene Objekte** bestehen aus 1 bis 60 Teilen, `shape` ist `box` oder `cylinder`. `position` ist der Abstand des Teils von der linken, hinteren und unteren Kante des Objekts, `size` ist Breite, Tiefe, Höhe. Die `size` des Objekts selbst muss alle Teile umfassen; in der App wird sie berechnet.

```yaml
- type: custom
  name: Garderobe
  position: [200, 10]
  size: [90, 20, 30]
  lift: 150
  parts:
    - { position: [0, 0, 0], size: [90, 2, 30], color: "#b08a5e" }
    - { shape: cylinder, position: [20, 2, 10], size: [3, 8, 3], color: "#2f3436" }
```

### Varianten

Mehrere Ideen für einen Raum stehen in derselben Datei. Die aktive Variante sind die Felder ganz oben, `name` ist ihr Name (ohne Angabe „Standard“). Alle weiteren stehen unter `variants` und haben je einen eigenen `name` sowie `floor`, `walls` und `furniture`:

```yaml
room: child-room
name: Bett am Fenster
furniture:
  - { type: bed, position: [60, 150], size: [100, 205, 55] }
variants:
  - name: Bett an der Tür
    furniture:
      - { type: bed, position: [60, 300], size: [100, 205, 55] }
```

Eine Variante beschreibt den ganzen Raum; was in ihr fehlt, wird nicht aus der aktiven ergänzt.

## Prüfung

**Fehler** sind Widersprüche: doppelte IDs, Verweise ins Leere, Verbraucher ohne Sicherung, Geräte außerhalb der Wand. **Lücken** sind fehlende Angaben, etwa eine Leitung ohne Eintrag. `npm run check` endet nur bei Fehlern mit einem Fehlercode.

Die Prüfung vergleicht nur Angaben miteinander. Sie sagt nichts darüber, ob die Anlage den Normen entspricht, und ersetzt vor Bohren oder Arbeiten keine Messung.
