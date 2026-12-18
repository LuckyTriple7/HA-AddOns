---
name: addon-test
description: Testet ein Home-Assistant-Add-on aus diesem Repo (Tests, Syntax, Dockerfile, Sprachdateien) in einer eigenen Testumgebung, unter Windows, WSL und im Webtop. Einsetzen nach Änderungen an einem Add-on, vor einem Commit oder wenn der Nutzer Tests verlangt.
argument-hint: <addon> [Testdatei oder pytest-Argumente]
allowed-tools: Bash(bash "${CLAUDE_SKILL_DIR}/run.sh" *)
---

Starte mit dem Bash-Werkzeug, auch unter Windows:

```bash
bash "${CLAUDE_SKILL_DIR}/run.sh" <addon> [Testdatei oder pytest-Argumente]
```

Argumente des Nutzers: `$ARGUMENTS`. Ohne Add-on-Namen: die Add-ons nehmen, die laut `git status` und `git diff --name-only @{u}` geändert sind.

## Umfang klein halten

Der Nutzer will keine langen oder wiederholten Testläufe.

1. Während der Arbeit nur betroffene Tests: `run.sh tuiwatch tests/test_mcp_server.py` oder `run.sh tuiwatch tests -k kalender`, bei MyPage `run.sh mypage test_mcp.py`.
2. Den Gesamtlauf höchstens einmal am Ende. Dauer vorher nennen: TUIWatch 2 bis 2,5 Minuten, MyPage unter 15 Sekunden, die übrigen wenige Sekunden. Beim ersten Mal kommt das Anlegen der Testumgebung dazu.
3. `test_game66.py` (MyPage, ca. 4 Minuten) nur bei Änderungen an `game_66.py`.
4. Läuft der Gesamtlauf länger als eine Minute, im Hintergrund starten und auf die Meldung warten, nicht pollen.

## Ergebnis

- Schlägt etwas fehl, das keine geänderte Datei berührt: benennen und einordnen, nicht ungefragt untersuchen.
- Nicht wiederholen, bis es grün ist. Ein Test, der mal so und mal so ausgeht, ist ein Befund.
- Dem Nutzer sagen, was gelaufen ist und was nicht. „Keine eigenen Tests“ ist nicht „getestet“.

## Wenn die Umgebung nicht startet

- `python3-venv` fehlt: `apt-get install python3-venv` (Webtop mit `sudo`, in WSL als root ohne).
- Andere WSL-Distribution als `Ubuntu`: `HA_TEST_WSL=<Name>` davorsetzen.
- Umgebung kaputt: Ordner `~/.cache/ha-addons-tests/<addon>` löschen, der nächste Lauf legt sie neu an.
