#!/bin/sh
# Die App läuft als normaler Benutzer, /data gehört unter HA aber root
mkdir -p /data/app /fotos
# Bis 1.1.0 lagen die Fotos unter /data
if [ -d /data/app/Fotos ]; then
    cp -a --backup=numbered /data/app/Fotos/. /fotos/ && rm -r /data/app/Fotos
fi
chown "$USER_ID:$GROUP_ID" /fotos
mkdir -p /data/app/config/gtk-3.0
cp /opt/opengrind/gtk.css /data/app/config/gtk-3.0/gtk.css
chown -R "$USER_ID:$GROUP_ID" /data/app
chmod 700 /data/app
