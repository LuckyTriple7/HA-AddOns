# Open Grind

[Open Grind](https://opengrind.org), ein inoffizieller Grindr-Client, auf dem Home-Assistant-Server. Eine Installation und eine Anmeldung, nutzbar im Browser von jedem Gerät.

## Einrichten

1. Add-on installieren. Home Assistant baut es selbst und lädt Open Grind dabei von der offiziellen Quelle, das dauert ein paar Minuten.
2. Starten, **Open Grind** in der Seitenleiste öffnen und anmelden.

Verlangt Grindr bei der Anmeldung ein Captcha, klappt sie hier nicht: Das geht laut Open Grind nur auf einem Android-Gerät.

### Im MessengerPortal

Diesen Eintrag unter `messengers` ergänzen und das Portal neu starten (ab MessengerPortal 2.0.2 mit Zahl der ungelesenen Nachrichten):

```yaml
- name: Open Grind
  icon: opengrind
  port: 17779
  enabled: true
```

Ab MessengerPortal 2.0.3 steht dort, ob du bei Grindr gerade als online angezeigt wirst:

- **Bei Grindr online:** Open Grind ist gerade geöffnet.
- **Bei Grindr online bis ca. 20:45:** Open Grind ist beendet, oder es wurden Taps abgefragt. Grindr zeigt dich danach noch rund 10 Minuten an.
- **Bei Grindr offline:** Von diesem Add-on aus bist du nicht mehr online.

Das rechnet das Add-on selbst aus, denn Grindr verrät den eigenen Online-Status nicht. Nutzt du zusätzlich eine App auf dem Handy, weiß das Portal davon nichts. Steht dort nur „Online“, bist du in Open Grind noch nicht angemeldet.

## Wann du bei Grindr als online giltst

Open Grind startet erst, wenn du die Seite öffnest, und wird beendet, nachdem du sie geschlossen hast. Grindr zeigt dich nach dem letzten Laden der Umgebung noch rund 10 Minuten als online an. Ganz unsichtbar sein (Inkognito) ist bei Grindr eine Bezahlfunktion, das Add-on kann sie nicht ersetzen.

- Ein offener Tab im Hintergrund zählt als geöffnet. Also Tab schließen oder, wenn du über das MessengerPortal gekommen bist, die Leiste am Rand öffnen und auf **Portal** tippen.
- In Open Grind unter App Settings → Privacy **Stay online while the app is open** ausschalten. Dann wird die Anzeige auch bei geöffneter Seite nicht laufend erneuert.

Die App von Open Grind auf dem Handy kannst du zusätzlich nutzen. Was du dort liest, verschwindet bei der nächsten Abfrage auch aus der Zahl im Portal. Online bist du, solange eine von beiden offen ist.

## Ungelesene Nachrichten und Taps

Ist Open Grind beendet, fragt das Add-on trotzdem regelmäßig nach, wie viele Nachrichten ungelesen sind, und das MessengerPortal zeigt die Zahl an. Zusätzlich wird einmal direkt nach dem Schließen der Seite abgefragt. Stummgeschaltete Chats zählen nicht mit. Benachrichtigungen von Open Grind selbst gibt es nur, solange es läuft.

- `check_interval_minutes` bestimmt den Abstand, `0` schaltet die Abfrage ganz aus.
- In den `quiet_hours` wird nicht nach Zeitplan abgefragt, die letzte Zahl bleibt stehen. Mehrere Zeiträume mit Komma trennen: `23:00-07:00, 12:00-13:00`. Leer = keine Ruhezeit.
- `tap_times` fragt zu festen Uhrzeiten auch neue Taps seit deinem letzten Besuch ab, zum Beispiel `12:00, 20:00`. **Jede dieser Abfragen zeigt dich bei Grindr rund 10 Minuten als online an.** Sie läuft auch, wenn die Uhrzeit in der Ruhezeit liegt. Leer = aus.

Die Abfrage der Nachrichten nutzt denselben Weg wie der Hintergrunddienst der Android-App von Open Grind. Nach allem, was bekannt ist, zeigt sie dich nicht als online an; zugesichert ist das von Grindr nicht.

### Meldung aufs Handy

Mit der Home-Assistant-App bekommst du eine Meldung, wenn eine neue Nachricht da ist:

1. In Home Assistant **Einstellungen → Entwicklerwerkzeuge → Aktionen** öffnen und nach `notify.mobile_app` suchen. Dort steht dein Handy.
2. Diesen Namen bei `notify_service` eintragen und das Add-on neu starten.

Die Meldung kommt mit der nächsten Abfrage, also bis zu `check_interval_minutes` später; in der Ruhezeit erst danach. Zu jeder Nachricht kommt nur eine Meldung. Solange Open Grind läuft, kommt keine, mit `offline_after_minutes: 0` also nie. Für neue Taps gibt es keine Meldung.

## Standort

Auf dem Server hat Open Grind kein GPS, deshalb wählst du den Ort dort auf der Karte oder über die Suche. Er bleibt, bis du ihn änderst.

Meldet dein Handy seinen Standort an Home Assistant, kann das Add-on ihn übernehmen: bei `location_entity` deine Person oder dein Handy eintragen, zum Beispiel `person.max` oder `device_tracker.pixel`, und das Add-on neu starten.

- Übernommen wird bei jedem Start von Open Grind, also wenn du die Seite öffnest. Solange es läuft, bleibt der Ort stehen.
- Ein von Hand gewählter Ort wird beim nächsten Start ersetzt.
- An Grindr geht der Standort erst durch Open Grind selbst, auf etwa 100 Meter gerundet.
- Beim allerersten Mal wählst du den Ort noch selbst. Kennt Home Assistant gerade keinen Standort, bleibt der bisherige.

**Nur auf Wunsch:** In Home Assistant unter **Einstellungen → Geräte & Dienste → Helfer** einen Schalter anlegen und bei `location_switch` eintragen, zum Beispiel `input_boolean.grindr_standort`. Der Standort wird dann nur übernommen, wenn der Schalter an ist. Umschalten wirkt beim nächsten Start von Open Grind, das Add-on muss dafür nicht neu starten. „Aus“ versteckt dich nicht: Bei Grindr bleibt der letzte Ort stehen. Ist der Schalter nicht erreichbar, gilt er als aus.

## Optionen

| Option | Standard | Beschreibung |
|---|---|---|
| `offline_after_minutes` | `1` | Minuten nach dem Schließen der Seite, bis Open Grind beendet wird. `0` = läuft immer |
| `check_interval_minutes` | `15` | Abstand der Abfrage ungelesener Nachrichten in Minuten. `0` = aus |
| `quiet_hours` | `23:00-07:00` | In dieser Zeit wird nicht nach Zeitplan abgefragt |
| `tap_times` | leer | Uhrzeiten für die Abfrage neuer Taps. Zeigt dich jedes Mal rund 10 Minuten als online an |
| `notify_service` | leer | Aktion für die Meldung bei neuer Nachricht, zum Beispiel `notify.mobile_app_pixel` |
| `notify_privacy` | `true` | Meldung zeigt nur „Neue Nachricht“, ohne Absender und App |
| `location_entity` | leer | Person oder Handy, dessen Standort bei jedem Start übernommen wird |
| `location_switch` | leer | Schalter: Standort nur übernehmen, wenn er an ist. Leer = immer |
| `TZ` | `Europe/Berlin` | Zeitzone, gilt auch für die Ruhezeiten |

## Bedienung am Handy

Ein Finger scrollt, zwei Finger ziehen (zum Beispiel einen Regler).

## Fotos senden

Open Grind läuft auf dem Server und sieht deshalb nur Fotos und Videos, die dort im Foto-Ordner liegen. Es gibt drei Wege dorthin:

- **Vom Handy oder PC im Browser:** Leiste am linken Rand öffnen, auf das Ordner-Symbol tippen, dann auf den blauen Knopf zum Hochladen.
- **Vom Handy über „Teilen“** (ab MessengerPortal 2.1.0, als App installiert): in der Galerie Fotos auswählen, **Teilen → MessengerPortal → Open Grind**.
- **Über das Netzwerk:** Dateien in den Ordner `app_configs/<…>_opengrind` der Home-Assistant-Freigabe legen. Auch Unterordner gehen.

Danach in Open Grind wie gewohnt ein Foto hinzufügen. Die Auswahl öffnet direkt diesen Ordner, das Neueste steht oben: Foto antippen, dann **Open**. Angezeigt werden JPG, PNG und WebP, bei Videos MP4 und MOV, aber kein HEIC.

Der Ordner ist für jeden sichtbar, der Zugriff auf die Freigabe hat. Was du nicht mehr brauchst, kannst du dort löschen. Über die Leiste öffnest du am Handy auch die Tastatur.

## Sicherheit

- Die Oberfläche hat keine eigene Anmeldung. Port 17779 ist deshalb zu, der Zugang läuft über Home Assistant oder das MessengerPortal. Nur freigeben, wenn du weißt warum.
- Anmeldung und Einstellungen liegen in `/data` und damit auch in den Backups von Home Assistant.
- Inoffizielle Clients verstoßen gegen die Nutzungsbedingungen von Grindr. Eine Sperre des Kontos ist nicht ausgeschlossen.

---

# Open Grind (English)

[Open Grind](https://opengrind.org), an unofficial Grindr client, on your Home Assistant server. One installation and one sign-in, usable from the browser on any device.

## Setup

Install the add-on (Home Assistant builds it locally and downloads Open Grind from its official source), start it, open **Open Grind** in the sidebar and sign in. If Grindr asks for a captcha, signing in does not work here; according to Open Grind that is only possible on Android.

For MessengerPortal (2.0.2 or later shows the unread count), add a `messengers` entry with `icon: opengrind` and `port: 17779`.

From MessengerPortal 2.0.3 the entry shows whether Grindr currently shows you as online: while Open Grind is open, and for about 10 minutes after it was closed or taps were checked. The add-on works this out itself, because Grindr does not reveal your own online status. It does not know about a Grindr app you use on your phone. A plain "Online" means that you are not signed in to Open Grind yet.

## When Grindr shows you as online

Open Grind starts when you open the page and is closed after you leave it. Grindr keeps showing you as online for about 10 minutes after the grid was last loaded. Incognito is a paid Grindr feature that this add-on cannot replace. A tab in the background counts as open. Also turn off **Stay online while the app is open** under App Settings → Privacy.

You can use the Open Grind app on your phone as well. What you read there disappears from the count with the next check. You are online while either of them is open.

## Unread messages and taps

While Open Grind is closed, the add-on still checks the number of unread messages for MessengerPortal, every `check_interval_minutes` (`0` = off) and once right after you close the page. Muted chats are not counted. Open Grind itself only sends notifications while it is running. No scheduled checks run during `quiet_hours`; separate several ranges with commas, leave it empty for none.

`tap_times` also checks for new taps since your last visit at fixed times, for example `12:00, 20:00`, even during quiet hours. **Each of these checks makes Grindr show you as online for about 10 minutes.** The message check uses the same request as the background service of Open Grind for Android. As far as is known it does not show you as online, but Grindr does not guarantee that.

### Notification on your phone

With the Home Assistant app you can get a notification for new messages. Open the actions page in the developer tools, search for `notify.mobile_app`, enter that name as `notify_service` and restart the add-on. Notifications arrive with the next check; during quiet hours they wait until afterwards. There are none while Open Grind is running (so never with `offline_after_minutes: 0`) and none for taps.

## Location

Open Grind has no GPS on the server, so you pick the location on the map or by search. If your phone reports its location to Home Assistant, enter your person or phone as `location_entity`, for example `person.max`, and restart the add-on. The location is then applied each time Open Grind starts and replaces the one you picked. Open Grind rounds it to about 100 meters before sending it to Grindr. The very first time you still pick it yourself. If Home Assistant has no location, the previous one stays.

To decide each time, create a toggle helper in Home Assistant and enter it as `location_switch`, for example `input_boolean.grindr_location`. The location is then only applied while the toggle is on. Switching takes effect the next time Open Grind starts, without restarting the add-on. Off does not hide you: Grindr keeps the last location. If the toggle cannot be reached, it counts as off.

## Options

| Option | Default | Description |
|---|---|---|
| `offline_after_minutes` | `1` | Minutes after closing the page until Open Grind is closed. `0` = always running |
| `check_interval_minutes` | `15` | Minutes between checks for unread messages. `0` = off |
| `quiet_hours` | `23:00-07:00` | No scheduled checks during this time |
| `tap_times` | empty | Times to check for new taps. Shows you as online for about 10 minutes each time |
| `notify_service` | empty | Action for new message notifications, for example `notify.mobile_app_pixel` |
| `notify_privacy` | `true` | The notification only says "Neue Nachricht" (new message), without sender and app |
| `location_entity` | empty | Person or phone whose location is applied at each start |
| `location_switch` | empty | Toggle: only apply the location while it is on. Empty = always |
| `TZ` | `Europe/Berlin` | Time zone, also used for the quiet hours |

## On the phone

One finger scrolls, two fingers drag (a slider, for example).

## Sending photos

Open Grind runs on the server, so it only sees photos and videos in the photo folder there. Share them from your phone to MessengerPortal (2.1.0 or later, installed as an app) and pick **Open Grind**, open the bar on the left edge, tap the folder icon and then the blue upload button, or put files into `app_configs/<…>_opengrind` on the Home Assistant network share. Then add a photo in Open Grind as usual: the file picker opens that folder with the newest files first. Tap the photo, then **Open**. It lists JPG, PNG, WebP, MP4 and MOV, but not HEIC.

Anyone with access to the share can see this folder. The bar also opens the keyboard on phones.

## Security

The interface has no sign-in of its own, so port 17779 is closed by default. Sign-in data is stored in `/data` and is part of Home Assistant backups. Unofficial clients violate Grindr's terms of service; an account ban cannot be ruled out.
