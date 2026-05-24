#!/bin/sh
set -e

# Runtime-Dirs sicherstellen
mkdir -p /var/run/asterisk /var/log/asterisk \
         /var/spool/asterisk/outgoing \
         /var/lib/asterisk/sounds/custom

# Configs in Arbeitsverzeichnis kopieren und Env substituieren
WORK=/tmp/asterisk-config
mkdir -p "$WORK"

for f in pjsip.conf extensions.conf modules.conf logger.conf asterisk.conf rtp.conf http.conf ari.conf; do
  if [ -f "/etc/asterisk/$f" ]; then
    envsubst < "/etc/asterisk/$f" > "$WORK/$f"
  fi
done

exec asterisk -C "$WORK/asterisk.conf" -f -vvv
