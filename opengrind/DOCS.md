# Open Grind

[Open Grind](https://opengrind.org), ein inoffizieller Grindr-Client, auf dem Home-Assistant-Server. Eine Installation und eine Anmeldung, nutzbar im Browser von jedem Gerät.

## Einrichten

1. Add-on installieren. Home Assistant baut es selbst und lädt Open Grind dabei von der offiziellen Quelle, das dauert ein paar Minuten.
2. Starten, **Open Grind** in der Seitenleiste öffnen und anmelden.

Verlangt Grindr bei der Anmeldung ein Captcha, klappt sie hier nicht: Das geht laut Open Grind nur auf einem Android-Gerät.

### Im MessengerPortal

Ab MessengerPortal 2.0.1 diesen Eintrag unter `messengers` ergänzen und das Portal neu starten:

```yaml
- name: Open Grind
  icon: opengrind
  port: 17779
  enabled: true
```

„Online“ bedeutet im Portal nur, dass das Add-on läuft. Mit deiner Anzeige bei Grindr hat das nichts zu tun.

## Wann du bei Grindr als online giltst

Open Grind startet erst, wenn du die Seite öffnest, und wird beendet, nachdem du sie geschlossen hast. Grindr zeigt dich nach dem letzten Laden der Umgebung noch rund 10 Minuten als online an. Ganz unsichtbar sein (Inkognito) ist bei Grindr eine Bezahlfunktion, das Add-on kann sie nicht ersetzen.

- Ein offener Tab im Hintergrund zählt als geöffnet. Also Tab schließen oder im Portal auf **Portal** gehen.
- In Open Grind unter App Settings → Privacy **Stay online while the app is open** ausschalten. Dann wird die Anzeige auch bei geöffneter Seite nicht laufend erneuert.

Solange die App beendet ist, kommen keine Benachrichtigungen.

## Optionen

| Option | Standard | Beschreibung |
|---|---|---|
| `offline_after_minutes` | `1` | Minuten nach dem Schließen der Seite, bis Open Grind beendet wird. `0` = läuft immer |
| `TZ` | `Europe/Berlin` | Zeitzone |

## Fotos senden

Leiste am linken Rand öffnen, im Dateimanager das Foto nach `/data/app/Fotos` hochladen und danach in Open Grind aus dem Ordner **Fotos** wählen. Über die Leiste öffnest du am Handy auch die Tastatur.

## Sicherheit

- Die Oberfläche hat keine eigene Anmeldung. Port 17779 ist deshalb zu, der Zugang läuft über Home Assistant oder das MessengerPortal. Nur freigeben, wenn du weißt warum.
- Anmeldung und Einstellungen liegen in `/data` und damit auch in den Backups von Home Assistant.
- Inoffizielle Clients verstoßen gegen die Nutzungsbedingungen von Grindr. Eine Sperre des Kontos ist nicht ausgeschlossen.

---

# Open Grind (English)

[Open Grind](https://opengrind.org), an unofficial Grindr client, on your Home Assistant server. One installation and one sign-in, usable from the browser on any device.

## Setup

Install the add-on (Home Assistant builds it locally and downloads Open Grind from its official source), start it, open **Open Grind** in the sidebar and sign in. If Grindr asks for a captcha, signing in does not work here; according to Open Grind that is only possible on Android.

For MessengerPortal 2.0.1 or later, add a `messengers` entry with `icon: opengrind` and `port: 17779`. "Online" in the portal only means that the add-on is running.

## When Grindr shows you as online

Open Grind starts when you open the page and is closed after you leave it. Grindr keeps showing you as online for about 10 minutes after the grid was last loaded. Incognito is a paid Grindr feature that this add-on cannot replace. A tab in the background counts as open. Also turn off **Stay online while the app is open** under App Settings → Privacy. There are no notifications while the app is closed.

## Options

| Option | Default | Description |
|---|---|---|
| `offline_after_minutes` | `1` | Minutes after closing the page until Open Grind is closed. `0` = always running |
| `TZ` | `Europe/Berlin` | Time zone |

## Sending photos

Open the bar on the left edge, upload the photo to `/data/app/Fotos` in the file manager, then pick it from the **Fotos** folder in Open Grind. The bar also opens the keyboard on phones.

## Security

The interface has no sign-in of its own, so port 17779 is closed by default. Sign-in data is stored in `/data` and is part of Home Assistant backups. Unofficial clients violate Grindr's terms of service; an account ban cannot be ruled out.
