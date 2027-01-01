#!/bin/sh
# Open Grind läuft nur, solange jemand die Seite offen hat. Grindr zeigt ein
# Profil nach jedem Laden der Umgebung rund 10 Minuten als online an; eine
# dauerhaft laufende App frischt das immer wieder auf.

export HOME=/data/app
export XDG_CONFIG_HOME="$HOME/config" XDG_DATA_HOME="$HOME/data" XDG_CACHE_HOME="$HOME/cache" XDG_STATE_HOME="$HOME/state"
export LIBGL_ALWAYS_SOFTWARE=1 WEBKIT_DISABLE_DMABUF_RENDERER=1

GRACE=$(( ${OFFLINE_AFTER_MINUTES:-1} * 60 ))
APP=

# Verbundene Browser: nginx reicht jeden an den VNC-Socket weiter (03 = verbunden)
watched() {
    awk '$6 == "03" && $8 == "/tmp/vnc.sock" { f = 1 } END { exit !f }' /proc/net/unix
}

stop_app() {
    [ -n "$APP" ] || return 0
    kill "$APP" 2>/dev/null
    for _ in 1 2 3 4 5; do
        kill -0 "$APP" 2>/dev/null || break
        sleep 1
    done
    kill -9 "$APP" 2>/dev/null
    wait "$APP" 2>/dev/null
    APP=
}
trap 'stop_app; exit 0' TERM INT

[ "$GRACE" -eq 0 ] && exec open-grind

idle=0
while :; do
    if watched; then
        idle=0
        if [ -z "$APP" ] || ! kill -0 "$APP" 2>/dev/null; then
            echo "Seite geöffnet: Open Grind startet"
            open-grind &
            APP=$!
        fi
    elif [ -n "$APP" ]; then
        idle=$((idle + 2))
        if [ "$idle" -ge "$GRACE" ]; then
            echo "Seite seit ${OFFLINE_AFTER_MINUTES:-1} min geschlossen: Open Grind beendet"
            stop_app
        fi
    fi
    sleep 2
done
