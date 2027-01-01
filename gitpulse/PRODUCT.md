# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Betreiber eigener GitHub-Repos, die Home Assistant nutzen: der Autor selbst mit mehreren Repos und andere HA-Nutzer, teils mit nur einem Repo und ohne Vorwissen zu Tokens, Webhooks oder GitHub Actions.

Sie öffnen GitPulse zwischendurch am Android-Handy oder am PC und wollen zuerst wissen: Was braucht mich jetzt?

## Product Purpose

GitPulse sammelt Pull Requests, Issues, CI-Läufe, Security-Alerts, Releases und eigene Aktivität aus mehreren Repos in einer Oberfläche und lässt die nötigen Schritte direkt dort erledigen.

Erfolg heißt: Nach wenigen Sekunden ist klar, ob etwas zu tun ist, was davon zuerst, und der passende Knopf steht daneben.

## Positioning

Läuft als Add-on in Home Assistant auf dem eigenen Gerät, mit eigenem Token. Kennt auch den Ablauf von HA-Add-ons und Custom Integrations: Versionen prüfen, Changelog schreiben, dev nach main, Release anlegen.

## Operating Context

- Aufruf über die HA-Seitenleiste (Ingress), direkt über Port 17792 oder als installierte PWA.
- Aktualisierung durch Polling oder Webhooks, Benachrichtigung per Telegram, E-Mail und Browser.
- Android-Handy und PC sind gleich wichtig. Apple-Geräte nutzt der Autor nicht.

## Capabilities and Constraints

- Bereiche: Übersicht, Repos, Pull Requests, Issues, Security, CI / Actions, Releases, Add-on-Versionen (optional), Branch-Manager, Meine Aktivität, Console.
- Aktionen: mergen, schließen, kommentieren, Workflows starten, stoppen und löschen, Branches löschen, Cherry-Pick, Autofix, Release anlegen.
- Zustände: kein Token, ungültiger Token, Token läuft ab, keine Repos, Laden, Abruf fehlgeschlagen, offline, GitHub gestört, Rate-Limit knapp.
- Technik: Flask, eine Jinja-Vorlage mit CSS und JavaScript ohne Build-Schritt. Keine Abhängigkeiten von fremden Servern in der Oberfläche.
- Texte kommen aus `locales/de.json` und `locales/en.json`, beide vollständig.
- Hell und dunkel, umschaltbar.
- Löschen, Schließen, Stoppen und Mergen nur nach Rückfrage, die Ziel und Folge nennt.

## Brand Commitments

- Name: GitPulse. Add-on-Symbol `icon.png`.
- Sachliche, kurze Texte ohne Fachkürzel. Fehlermeldungen sagen, was los ist und was hilft.

## Evidence on Hand

- Funktionsliste in `README.md`, Konfiguration in `DOCS.md`.
- Audit vom 01.01.2027 in `.impeccable/audit/` (nur lokal).
- Keine Nutzerzahlen, Zitate oder Erfahrungsberichte vorhanden, keine erfinden.

## Product Principles

1. Zuerst, was Handeln braucht, dann der Überblick.
2. Jede Meldung nennt das Repo, den Grund und den nächsten Schritt.
3. „Nichts zu tun“ ist ein klares Ergebnis, ein fehlgeschlagener Abruf nie dasselbe wie „nichts zu tun“.
4. Funktioniert mit einem Repo so gut wie mit zehn.
5. Handy und PC können dasselbe.

## Accessibility & Inclusion

- Textkontrast mindestens 4,5:1 in beiden Designs.
- Zustände nie nur über Farbe.
- Alles per Tastatur erreichbar, sichtbarer Fokus, Dialoge schließen mit Escape.
- `prefers-reduced-motion` wird beachtet.
