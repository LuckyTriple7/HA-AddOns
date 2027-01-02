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
ONLINE="$HOME/online"   # "true" = App offen, sonst Zeitpunkt (ms), bis zu dem Grindr das Konto noch online zeigt
TAPS="$HOME/taps"       # neue Taps seit dem letzten Besuch, bleibt zwischen den Tap-Abfragen stehen
NOTIFIED="$HOME/notified"   # Zeitpunkt (ms) der letzten gemeldeten Nachricht
CREDENTIALS="$XDG_DATA_HOME/org.opengrind/credentials"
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

# Grindr zeigt ein Konto 600 s lang online, zuletzt angestoßen von App oder Tap-Abfrage.
# Es selbst danach zu fragen geht nicht: Beim eigenen Profil liefert es nichts.
online_for_10min() { echo "$(( $(date +%s) + 600 ))000" > "$ONLINE"; }

# Stand für das MessengerPortal: Ungelesenes plus Online-Anzeige
publish() {
    [ -f "$CREDENTIALS/session" ] || { rm -f /tmp/last-received.json; return 0; }
    draft=$(mktemp /tmp/last-received.XXXXXX)
    { cat /tmp/unread.json 2>/dev/null || echo '{}'; } \
        | jq -c --argjson online "$(cat "$ONLINE" 2>/dev/null || echo 0)" \
              --argjson taps "$(cat "$TAPS" 2>/dev/null || echo 0)" '. + {online: $online, taps: $taps}' > "$draft" \
        && chmod 644 "$draft" && mv "$draft" /tmp/last-received.json || rm -f "$draft"
}

# TAP_TIMES: "12:00, 20:00", je Uhrzeit einmal am Tag
tap_time() {
    minute=$(date +%Y%m%d%H%M)
    [ "$minute" = "$last_tap" ] && return 1
    for at in $(printf '%s' "${TAP_TIMES:-}" | tr -d ':' | tr ',' ' '); do
        [ "${minute#????????}" = "$at" ] && { last_tap=$minute; return 0; }
    done
    return 1
}

# Meldet eine Nachricht, die nach dem letzten Besuch kam, einmal über Home Assistant.
# In der Ruhezeit nicht; die nächste Abfrage danach holt es nach
notify_new() {
    [ -n "${NOTIFY_SERVICE:-}" ] && [ -z "$APP" ] && [ -f /tmp/unread.json ] && ! quiet || return 0
    at=$(jq -r 'select(.unread > 0) | .timestamp // empty' /tmp/unread.json)
    [ -n "$at" ] && [ "$at" -gt "$(cat "$LAST_VISIT")" ] \
        && [ "$at" -gt "$(cat "$NOTIFIED" 2>/dev/null || echo 0)" ] || return 0
    if [ "${NOTIFY_PRIVACY:-true}" = true ]; then
        text='{message: "Neue Nachricht"}'
    else
        text='{title: "Open Grind", message: ("Neue Nachricht" + (if (.contact // "") != "" then " von " + .contact else "" end)
            + (if .unread > 1 then " (\(.unread) ungelesen)" else "" end))}'
    fi
    # tag: eine neue Meldung ersetzt die alte. Der Token kommt über stdin, damit er nicht in der Prozessliste steht
    printf 'Authorization: Bearer %s' "$SUPERVISOR_TOKEN" | curl -fsS -m 20 -o /dev/null -H @- \
        -H 'Content-Type: application/json' -d "$(jq -c "$text + {data: {tag: \"opengrind\"}}" /tmp/unread.json)" \
        "http://supervisor/core/api/services/notify/${NOTIFY_SERVICE#notify.}" \
        && echo "$at" > "$NOTIFIED" || echo "Meldung über ${NOTIFY_SERVICE} fehlgeschlagen"
}

# Zustand einer Entität aus Home Assistant als JSON
ha_state() {
    printf 'Authorization: Bearer %s' "$SUPERVISOR_TOKEN" \
        | curl -fsS -m 5 -H @- "http://supervisor/core/api/states/$1"
}

# Standort aus Home Assistant übernehmen, bevor die App ihre Einstellungen liest
set_location() {
    [ -n "${LOCATION_ENTITY:-}" ] || return 0
    # Ohne klares "on" geht kein Standort raus, auch wenn der Schalter nicht erreichbar ist
    if [ -n "${LOCATION_SWITCH:-}" ] && [ "$(ha_state "$LOCATION_SWITCH" | jq -r .state)" != on ]; then
        echo "$LOCATION_SWITCH ist nicht an: Standort nicht übernommen, der bisherige bleibt"
        return 0
    fi
    ha_state "$LOCATION_ENTITY" \
        | location "$XDG_DATA_HOME/org.opengrind/preferences.data" \
        || echo "Standort von $LOCATION_ENTITY nicht übernommen, der bisherige bleibt"
}

# Im Hintergrund, damit eine langsame Antwort das Öffnen der App nicht aufhält
check() {
    { if timeout 90 unread "$CREDENTIALS" /tmp/unread.json "$@"; then
          [ $# -gt 0 ] && [ -f /tmp/unread.json ] && jq '.taps // 0' /tmp/unread.json > "$TAPS"
          notify_new
      else
          echo "Abfrage der ungelesenen Nachrichten fehlgeschlagen"
      fi
      publish; } &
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
    # Ab dem Schließen der Seite: Was in der Wartezeit ankam, hat niemand gesehen
    echo "$(( $(date +%s) - idle ))000" > "$LAST_VISIT"
    rm -f "$TAPS"
    online_for_10min
    publish
}
trap 'stop_app; exit 0' TERM INT

[ -s "$LAST_VISIT" ] || date +%s000 > "$LAST_VISIT"
# Nach einem Absturz steht dort noch "true"
[ "$(cat "$ONLINE" 2>/dev/null)" = true ] && online_for_10min
publish

idle=0
next=0
last_tap=
while :; do
    if watched; then
        idle=0
        if [ -z "$APP" ] || ! kill -0 "$APP" 2>/dev/null; then
            echo "Open Grind startet"
            set_location
            (cd /fotos && exec env -u SUPERVISOR_TOKEN open-grind) &
            APP=$!
            echo true > "$ONLINE"
            publish
        fi
    elif [ -n "$APP" ]; then
        idle=$((idle + 2))
        if [ "$idle" -ge "$GRACE" ]; then
            echo "Seite seit ${OFFLINE_AFTER_MINUTES:-1} min geschlossen: Open Grind beendet"
            stop_app
            # Gelesenes soll gleich verschwinden. Ohne Taps: deren Abfrage
            # würde das Konto wieder als online anzeigen
            if [ "$INTERVAL" -gt 0 ] || [ -n "${TAP_TIMES:-}" ]; then
                check
                next=$(( $(date +%s) + INTERVAL ))
            fi
        fi
    fi
    if tap_time; then   # auch in der Ruhezeit: die Uhrzeit ist ausdrücklich gewählt
        [ -n "$APP" ] || online_for_10min
        check "$(cat "$LAST_VISIT")"
        next=$(( $(date +%s) + INTERVAL ))
    elif [ "$INTERVAL" -gt 0 ] && [ "$(date +%s)" -ge "$next" ] && ! quiet; then
        check
        next=$(( $(date +%s) + INTERVAL ))
    fi
    sleep 2
done
