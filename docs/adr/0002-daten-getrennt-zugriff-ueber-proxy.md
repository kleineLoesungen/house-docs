# 0002: Hausdaten getrennt vom Code, Anmeldung am Reverse-Proxy

**Kontext:** Das Repo ist öffentlich, die Daten beschreiben Grundriss und Technik eines bewohnten Hauses. Nur zwei Personen sollen sie sehen.

**Entscheidung:** Die Daten liegen außerhalb von Git (`house/` ist ignoriert) und werden per `HOUSE_DIR` eingebunden. Die App lauscht standardmäßig nur auf `127.0.0.1` und weist fremde Hostnamen ab (Schutz vor DNS-Rebinding). Sie hat keine eigene Anmeldung; TLS und Anmeldung übernimmt der Reverse-Proxy.

**Konsequenzen:** Wenig sicherheitskritischer Code in der App. Wer `HOST=0.0.0.0` ohne Proxy setzt, gibt die Daten im ganzen Netz frei; darauf weist die README hin.
