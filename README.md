# glucose-alarm

Selbstgehosteter Sprach-Alarm für kritische Blutzuckerwerte: zieht Werte vom Dexcom Share API, ruft dich (und optional eine zweite Person) übers Festnetz an, und sagt dir Wert + Trend + Handlungsempfehlung per HD-TTS an. Du kannst auch selbst die Nummer anwählen, um den aktuellen Stand abzufragen.

> ⚠️ **Kein Medizinprodukt.** Dieses Projekt ist ein privates Werkzeug für meinen eigenen Gebrauch. Die Software ist nicht zertifiziert, kein Ersatz für CGM-Hersteller-Apps, Pumpen oder ärztliche Beratung. Alarme können ausfallen (Internet weg, Dexcom-API down, Stromausfall, FritzBox tot, etc.). Wer das nachbaut, nutzt es auf eigenes Risiko — siehe LICENSE.

## Was es macht

| Trigger | Ablauf |
|---|---|
| **Auto-Alarm** | Scheduler pollt Dexcom alle 5 min. Bei `<70`, `<90 + fallend`, `>250`: bis zu 3 Anrufversuche (2× primäre Nummer, 1× Fallback). Cooldown 30 min nur nach tatsächlicher Abnahme. |
| **Manueller Alarm** | `POST /alarm` mit Bearer-Token. Selber Anrufpfad. |
| **Inbound** | Du rufst die FritzBox-Nummer an. Caller-ID-Whitelist akzeptiert nur deine + Fallback-Nummer. Antwort mit Live-Werten. |

Im Menü (DTMF):
- `1` aktuellen Wert + Trend + Empfehlung
- `2` Trend der letzten Stunde
- `3` 24h-Übersicht inkl. Time-in-Range (70–180 mg/dL)
- `0` Menü wiederholen
- `#` oder 15 s Stille: auflegen

## Architektur

```
                          ┌──────────────────────┐
                          │      Dexcom Share    │
                          └──────────┬───────────┘
                                     │ HTTPS (poll alle 5 min)
                                     ▼
┌────────────────────┐  ARI HTTP   ┌──────────────────────┐  PJSIP/SIP   ┌─────────────┐
│      api           │ ──────────▶ │      asterisk        │ ───────────▶ │  FritzBox   │
│ Fastify + Scheduler│             │  PJSIP, Piper-TTS,   │              │  + o2 Trunk │
│  Dexcom-Client,    │  Channel    │  AGI-Runtime (Node)  │              └──────┬──────┘
│  Web-UI auf :8091  │   Vars      └──────────┬───────────┘                     │
└────────────────────┘                        │                                 ▼
        ▲                                     │ Spool-Volume                  📱 Handy
        │ HTTP                                ▼ (RO mount)                    (Anruf)
        │   /announcement                ┌──────────────┐
        └────────────────────────────────│  AGI-Script  │ (während Call)
                                         │ (Node/TS)    │
                                         └──────────────┘
```

Zwei Container, gemeinsames `.env`, gemeinsames `asterisk-spool` Volume (RO im API für Call-Log).

## Komponenten

### `asterisk/` (Container `glucose-asterisk`)

- Basis: `andrius/asterisk:20-cert` (Debian)
- PJSIP-Endpoint registriert sich als IP-Telefon an der FritzBox (User/Passwort konfigurierbar)
- HD Voice (G.722) bevorzugt, Fallback alaw/ulaw
- Piper TTS (Thorsten-high, DE) lokal — kein API-Key, offline
- AGI-Script (Node 20 + TypeScript, build-time kompiliert) wird per Call gespawned
- ARI HTTP-Server auf `127.0.0.1:8088` (für den API-Container erreichbar via Host-Netzwerk)

Configs in [`asterisk/`](./asterisk/). Werden zur Container-Startzeit per `envsubst` mit `.env`-Variablen ergänzt.

### `api/` (Container `glucose-api`)

Node 20 + Fastify + Zod. Macht zwei Dinge:

1. **Scheduler** (intern, kein Endpoint): pollt Dexcom, entscheidet pro Tick ob Alarm fällig, fährt Retry-Kette via ARI.
2. **HTTP-Endpoints**:

| Endpoint | Auth | Beschreibung |
|---|---|---|
| `GET /` | — | Web-UI (HTML, Token im localStorage) |
| `GET /health` | — | Liveness |
| `GET /state` | Bearer | Aktueller Wert, Empfehlung, Cooldown-Status, letzter Alarm |
| `GET /current` | Bearer | Letzte ~12 Readings (Debug) |
| `GET /announcement` | Bearer | Volle 24h-History, vom AGI während Call genutzt |
| `GET /calls` | Bearer | Tail des Asterisk-Call-Logs |
| `POST /alarm` | Bearer | Manueller Testanruf, durchläuft die volle Retry-Kette |

Auth: simpler Bearer-Token (`API_TOKEN`). Web-UI fragt einmal beim Öffnen und speichert in `localStorage`.

### `agi/` (im Asterisk-Image gebündelt)

Wird pro Call von Asterisk via `AGI(glucose.js)` gestartet:

- Liest AGI-Env (Channel, Caller-ID)
- Spielt statische Begrüßung parallel zum Daten-Fetch von `api:/announcement`
- Spricht Wert/Trend/Empfehlung über Piper → sox → `.wav16`-Cache in `/var/lib/asterisk/sounds/custom/`
- Bietet DTMF-Menü mit 15 s Idle-Timeout
- Schreibt Call-Log nach `/var/spool/asterisk/glucose-calls.log` (geshared mit API für Web-UI)

## Konfiguration

Alles über `.env` (Beispiel in [`.env.example`](./.env.example)). Kurzfassung:

```
# FritzBox als SIP-Registrar
FRITZ_HOST=192.168.x.1
FRITZ_USER=asteriskuser
FRITZ_PASSWORD=...
EXTERNAL_IP=<IP des Hosts>
LOCAL_NET=192.168.x.0/24

# Anrufziele
MY_MOBILE=015...           # primäre Nummer
FALLBACK_MOBILE=015...     # 3. Versuch + zusätzlich Inbound-Whitelist

# Dexcom Share (Clarity/Follow Login)
DEXCOM_USERNAME=...
DEXCOM_PASSWORD=...
DEXCOM_OUS=true            # true = EU, false = US
                           # ⚠ $-Zeichen im Passwort als $$ escapen (docker-compose env_file)

# ARI (frei wählbar, wird in ari.conf eingesetzt)
ARI_USER=glucose
ARI_PASSWORD=<openssl rand -hex 24>

# API
API_TOKEN=<openssl rand -hex 32>
API_PORT=8091

# Alarm-Schwellen (Defaults sinnvoll)
GLUCOSE_LOW=70
GLUCOSE_HIGH=250
ALARM_COOLDOWN_MIN=30
POLL_INTERVAL_MIN=5
```

## Setup

### Voraussetzungen

- Linux-Host mit Docker (macOS-Docker funktioniert **nicht** — Audio/RTP-Probleme durch Bridge-NAT)
- FritzBox mit konfiguriertem o2/Festnetz-Trunk
- In der FritzBox: ein **IP-Telefon** mit Username/Passwort (entspricht `FRITZ_USER`/`FRITZ_PASSWORD`)
- In der FritzBox: dieses IP-Telefon einer Rufnummer zugewiesen (für ausgehende Caller-ID **und** als Ziel für eingehende Anrufe)
- Dexcom Clarity oder Follow-Account mit aktivem Sensor

### Deploy

```bash
git clone <repo> glucose-alarm
cd glucose-alarm
cp .env.example .env
# .env editieren — vor allem Dexcom-Creds und Secrets generieren

docker compose build
docker compose up -d
```

Container-Status prüfen:

```bash
docker compose ps
docker compose logs -f api      # zeigt Scheduler-Ticks + Dexcom-Werte
docker compose logs -f asterisk # zeigt SIP/Call-Events
```

Web-UI öffnen: `http://<host>:8091/` — beim ersten Öffnen wird `API_TOKEN` abgefragt.

### Lokale Entwicklung (ohne Asterisk)

Das AGI-Script hat einen Demo-Modus, der das komplette Menü im Terminal durchläuft — keine Telefonie nötig:

```bash
cd agi
pnpm install
pnpm run dev
```

Tasten via stdin eingeben (`1` + Enter, `2` + Enter, etc.).

## API-Aufrufe

```bash
# Manueller Alarm
curl -X POST -H "Authorization: Bearer $API_TOKEN" http://host:8091/alarm

# Aktueller Wert
curl -H "Authorization: Bearer $API_TOKEN" http://host:8091/state | jq

# Volle 24h-History
curl -H "Authorization: Bearer $API_TOKEN" http://host:8091/announcement | jq
```

## Anpassen

| Wunsch | Wo |
|---|---|
| Andere TTS-Stimme | `Dockerfile` → `PIPER_VOICE_BASE` & Dateinamen; ggf. `PIPER_MODEL`-env |
| Andere Alarm-Schwellen | `.env`: `GLUCOSE_LOW`/`GLUCOSE_HIGH` |
| Andere Schwellenlogik | `api/src/alarm.ts` → `decideAlarm()` |
| Empfehlungstext anders | `agi/src/glucose/recommendation.ts` + `api/src/recommendation.ts` |
| Menüführung | `agi/src/menu.ts` |
| Inbound-Whitelist erweitern | `asterisk/extensions.conf` → `[from-fritzbox]` |
| Retry-Strategie | `api/src/scheduler.ts` → `fireAlarm()` |

## Troubleshooting

| Symptom | Ursache / Fix |
|---|---|
| `Internettelefonie war nicht erfolgreich. Forbidden (403)` in FritzBox-Log | Outgoing Caller-ID am IP-Telefon falsch zugewiesen |
| Kein Audio beim Anruf | Auf macOS-Docker normal — RTP/NAT-Problem. Linux-Host nutzen. |
| `format_wav: Unexpected frequency mismatch 16000` | TTS schreibt `.wav` bei 16 kHz — muss `.wav16` heißen |
| `sox FAIL: no handler for file extension wav16` | sox kennt die Endung nicht — `-t wav` explizit setzen |
| `Channel variable too long` / `SyntaxError ... JSON at position 1023` | Asterisk-Channel-Vars sind ~1024 Zeichen begrenzt |
| Anrufer kommt nicht durch | `pjsip show registrations` — muss "Registered" sein |
| `accountName cannot be null or empty` von Dexcom | `$` im Passwort wird von docker-compose interpoliert → `$$` escapen |

## Sicherheit

- `.env` gehört **nicht** ins git (siehe `.gitignore`)
- ARI bindet nur an `127.0.0.1` — nur lokal auf dem Host erreichbar
- Web-UI/API auf `0.0.0.0:8091` — Bearer-Token Pflicht; ggf. per Firewall einschränken
- Inbound-Whitelist auf Asterisk-Ebene: andere Nummern werden vor Erreichen des AGI weggetrennt

## Stack

- **Asterisk 20** (PJSIP)
- **Piper TTS** (Thorsten-high, lokal)
- **Node 20** + **TypeScript** (strict + `noUncheckedIndexedAccess`)
- **Fastify 5** + **Zod 4** + **pnpm 10**
- **Docker Compose**
