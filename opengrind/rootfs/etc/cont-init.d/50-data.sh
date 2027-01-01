#!/bin/sh
# Die App läuft als normaler Benutzer, /data gehört unter HA aber root
mkdir -p /data/app/Fotos
chown -R "$USER_ID:$GROUP_ID" /data/app
chmod 700 /data/app
