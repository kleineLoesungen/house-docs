# Betrieb auf der NAS

Für eine NAS mit Docker Compose, auf der Caddy als Container läuft. GitHub baut bei jeder Änderung auf `main` ein fertiges Image; auf der NAS sind weder Git noch Node.js nötig.

## Einrichten

1. **Ordner anlegen**, z. B. `/volume1/docker/house-docs`. Hinein kommen `compose.yml` und `.env.example` aus [`deploy/nas/`](../deploy/nas/) sowie dein Hausordner als `house/`. `house/design/` und `house/assets/textures/` müssen vorhanden sein.
2. **`.env.example` in `.env` umbenennen und ausfüllen.** `id` zeigt `PUID` und `PGID`, `docker network ls` das Netz von Caddy.
3. **Name auflösen:** Im lokalen DNS (z. B. Pi-hole) den Namen aus `HOUSE_HOST` auf die IP der NAS zeigen lassen.
4. **Caddy ergänzen** und neu laden. Hash erzeugen: `docker exec -it <caddy-container> caddy hash-password`

   ```caddyfile
   haus.example.internal {
   	@outside not remote_ip private_ranges
   	abort @outside
   	basic_auth {
   		benutzername <hash>
   	}
   	reverse_proxy house-docs:8080
   }
   ```

5. **Starten:** `docker compose up -d`, danach `docker compose ps`. Dort muss `healthy` stehen.

**Ohne Schritt 4 nicht in Betrieb nehmen:** Die App hat keine eigene Anmeldung. Deshalb veröffentlicht die Compose-Datei auch keinen Port.

Läuft Caddy mit `network_mode: host`, erreicht es keine Containernamen. Dann in `compose.yml` beide `networks`-Abschnitte durch `ports: ["127.0.0.1:8090:8080"]` ersetzen und in Caddy `reverse_proxy 127.0.0.1:8090` eintragen.

## Aktualisieren

```bash
docker compose pull && docker compose up -d
```

Jedes Image gibt es auch unter seinem Commit, z. B. `IMAGE=ghcr.io/kleineloesungen/house-docs:sha-1a2b3c4` in `.env`. So kommst du auf eine frühere Version zurück.

## Nur ein Hausordner

Auf der NAS gespeicherte Möbel und Farben landen im Hausordner der NAS. Arbeite deshalb nicht mit einer zweiten Kopie auf dem Rechner weiter, sonst laufen beide auseinander. Binde den Ordner der NAS als Netzlaufwerk ein und ändere Grundriss und Elektrik dort. Nach einer Änderung genügt es, die Seite neu zu laden.

In die Sicherung der NAS gehört nur dieser Ordner; die App selbst speichert sonst nichts.

## Wenn es klemmt

| Anzeige                                            | Ursache                                                                                                 |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `Host not allowed`                                 | `HOUSE_HOST` stimmt nicht mit der Adresse im Browser überein                                            |
| `502` von Caddy                                    | `PROXY_NETWORK` ist nicht das Netz, in dem Caddy läuft                                                  |
| „Der Server darf … nicht schreiben“                | Der Ordner gehört nicht `PUID`/`PGID`. Im Ordner mit `compose.yml`: `sudo chown -R <PUID>:<PGID> house` |
| `Datei fehlt: house.yaml`                          | `HOUSE_DIR` zeigt auf einen falschen Ordner. Docker legt einen falschen Pfad leer an                    |
| `unauthorized` oder `denied` beim Holen des Images | Das Paket ist auf GitHub noch privat, siehe Paket-Einstellungen im Repo                                 |
