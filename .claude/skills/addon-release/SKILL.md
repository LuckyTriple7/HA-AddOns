---
name: addon-release
description: Veröffentlicht eine neue Version eines Add-ons auf dem Branch dev (Version, CHANGELOG, DOCS, Tests, Commit, Push, Builds, Obsidian, Tagebuch).
argument-hint: <addon> [Version]
disable-model-invocation: true
---

Veröffentliche das Add-on aus `$ARGUMENTS` auf `dev`. Der Aufruf ist die Freigabe für Commit und Push auf `dev`. `main` bleibt unberührt, das macht der Nutzer getrennt.

## 1. Stand klären

- `git fetch`, dann `git status -sb`. Branch muss `dev` sein. Liegt `origin/dev` vorn: `git pull --ff-only`. Geht das nicht, anhalten und fragen.
- Ohne Add-on-Namen: das Add-on mit offenen Änderungen nehmen. Bei mehreren fragen.
- Änderungen mit `git diff -- <addon>` lesen. Gibt es nichts zu veröffentlichen, sagen und aufhören.
- Änderungen außerhalb des Add-ons können zu einer anderen Sitzung gehören: nicht anfassen, am Ende erwähnen.

## 2. Version

- Genannte Version übernehmen. Sonst: neue Funktion = mittlere Stelle hoch (0.57.1 → 0.58.0), Korrektur = letzte Stelle (0.57.1 → 0.57.2). Eine vierte Stelle stammt vom Abhängigkeits-Bot und fällt weg (0.10.6.1 → 0.10.7).
- `version:` in `<addon>/config.yaml` ändern.
- `grep -nE '^(APP_)?VERSION *=' <addon>/*.py` : steht dort eine feste Nummer (z. B. `tuiwatch/app.py`), mitziehen.
- `crowdpanel` und `crowdpanel_lite` teilen sich ein Image: beide bekommen dieselbe Version und je einen CHANGELOG-Eintrag.

## 3. Texte

- `CHANGELOG.md`: neuer Abschnitt `## [x.y.z] - JJJJ-MM-TT` ganz oben, im Stil der letzten Einträge: deutsch, aus Sicht des Nutzers, mit Menüpfad. Keine internen Namen, keine persönlichen Daten.
- `DOCS.md` nur, wenn sich Bedienung, Optionen oder Schnittstellen ändern. Gibt es `DOCS.en.md`, dort dasselbe auf Englisch.
- Neue Option: `options:` und `schema:` in `config.yaml`, dazu `translations/de.yaml` und `en.yaml`. Neue Oberflächentexte in beide `locales/`.

## 4. Testen

Skill `addon-test` für das Add-on, Gesamtlauf genau einmal. Hat er in dieser Sitzung schon nach der letzten Codeänderung bestanden, nicht wiederholen. Schlägt er fehl: anhalten und berichten, nicht veröffentlichen.

## 5. Commit und Push

- Nur die eigenen Dateien einzeln mit `git add <Pfad>` vormerken, nie `git add -A`. Mit `git diff --cached --stat` prüfen.
- Betreff: `feat(<addon>): <was sich für den Nutzer ändert> (x.y.z)`, sonst `fix`, `docs`, `style`, `refactor`, `chore`. Issues mit `Refs #N`, nie `Closes #N`.
- Der Hook `check_addon.py` kann den Commit stoppen: Ursache beheben, nicht umgehen.
- `git push origin dev`. Wird er abgelehnt: `git pull --rebase`, erneut pushen, nie mit `--force`.

## 6. Builds abwarten

- `gh run list --commit <ganzer SHA>` zeigt die Läufe, sie erscheinen nach einigen Sekunden. Erwartet wird der Image-Build, bei MyPage und TUIWatch auch der Testlauf.
- Jeden mit `gh run watch <id> --exit-status` im Hintergrund abwarten, nicht in einer Schleife pollen.
- Schlägt einer fehl: `gh run view <id> --log-failed`, Ursache nennen und beheben. Wurde das Image schon gebaut, braucht die Korrektur eine neue Version.

## 7. Nachpflege

- Geänderte eigene Doku nach Obsidian spiegeln: `Projekte/HA AddOns/<Pfad im Repo>`, ohne CHANGELOG und ohne englische Fassung. Steht in den globalen Anweisungen kein anderer Weg, `save_note` mit `mode: overwrite`.
- Tagebuch-Eintrag `Tagebuch/JJJJ-MM-TT.md` nach den globalen Anweisungen, mit Version, Commit und To-do.
- Nur bei neuen Stolpersteinen oder Entscheidungen: Eintrag im MCP `memory`.
- Fehlt einer dieser Dienste auf dem Gerät, das im Bericht sagen.

## 8. Bericht

Kurz: Version, was sich ändert, Commit, Ergebnis von Tests und Builds. Dazu, was der Nutzer tun muss: Add-on aktualisieren, bei geänderter Oberfläche mit Strg+Shift+R neu laden, neue MCP-Werkzeuge in LiteLLM freischalten. MyPage läuft zusätzlich zweimal auf vserv01 (`mypage001`, `mypage002`).
