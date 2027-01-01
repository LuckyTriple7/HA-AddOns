#!/bin/sh
# Open Grind läuft nur, solange jemand die Seite offen hat. Grindr zeigt ein
# Profil nach jedem Laden der Umgebung rund 10 Minuten als online an; eine
# dauerhaft laufende App frischt das immer wieder auf.
# Dazwischen fragt "unread" nach Zeitplan den Stand für das MessengerPortal ab.

export HOME=/data/app
export XDG_CONFIG_HOME="$HOME/config" XDG_DATA_HOME="$HOME/data" XDG_CACHE_HOME="$HOME/cache" XDG_STATE_HOME="$HOME/state"
export LIBGL_ALWAYS_SOFTWARE=1 WEBKIT_DISABLE_DMABUF_RENDERER=1
# Das Basis-Image setzt TZ fest auf UTC und überschreibt es nicht aus cont-env.d
[ -n "$OPTION_TZ" ] && export TZ="$OPTION_TZ"

GRACE=$(( ${OFFLINE_AFTER_MINUTES:-1} * 60 ))
INTERVAL=$(( ${CHECK_INTERVAL_MINUTES:-15} * 60 ))
LAST_VISIT="$HOME/last-visit"
APP=

# Verbundene Browser: nginx reicht jeden an den VNC-Socket weiter (03 = verbunden)
watched() {
    [ "$GRACE" -eq 0 ] && return 0
    awk '$6 == "03" && $8 == "/tmp/vnc.sock" { f = 1 } END { exit !f }' /proc/net/unix
}

# QUIET_HOURS: "23:00-07:00", mehrere mit Komma; über Mitternacht erlaubt
quiet() {
    now=$(date +%H%M)
    for range in $(printf '%s' "${QUIET_HOURS:-}" | tr -d ':' | tr ',' ' '); do
        from=${range%-*} to=${range#*-}
        if [ "$from" -le "$to" ]; then
            [ "$now" -ge "$from" ] && [ "$now" -lt "$to" ] && return 0
        else
            { [ "$now" -ge "$from" ] || [ "$now" -lt "$to" ]; } && return 0
        fi
    done
    return 1
}

# Im Hintergrund, damit eine langsame Antwort das Öffnen der App nicht aufhält
check() {
    { timeout 90 unread "$XDG_DATA_HOME/org.opengrind/credentials" /tmp/unread.json "$@" \
        || echo "Abfrage der ungelesenen Nachrichten fehlgeschlagen"; } &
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
    date +%s000 > "$LAST_VISIT"
}
trap 'stop_app; exit 0' TERM INT

[ -s "$LAST_VISIT" ] || date +%s000 > "$LAST_VISIT"

idle=0
next=0
while :; do
    if watched; then
        idle=0
        if [ -z "$APP" ] || ! kill -0 "$APP" 2>/dev/null; then
            echo "Open Grind startet"
            (cd /fotos && exec open-grind) &
            APP=$!
        fi
    elif [ -n "$APP" ]; then
        idle=$((idle + 2))
        if [ "$idle" -ge "$GRACE" ]; then
            echo "Seite seit ${OFFLINE_AFTER_MINUTES:-1} min geschlossen: Open Grind beendet"
            stop_app
            # Gelesenes soll gleich verschwinden. Ohne Taps: deren Abfrage
            # würde das Konto wieder als online anzeigen
            if [ "$INTERVAL" -gt 0 ]; then
                check
                next=$(( $(date +%s) + INTERVAL ))
            fi
        fi
    fi
    if [ "$INTERVAL" -gt 0 ] && [ "$(date +%s)" -ge "$next" ] && ! quiet; then
        if [ "${CHECK_TAPS:-false}" = true ]; then check "$(cat "$LAST_VISIT")"; else check; fi
        next=$(( $(date +%s) + INTERVAL ))
    fi
    sleep 2
done
