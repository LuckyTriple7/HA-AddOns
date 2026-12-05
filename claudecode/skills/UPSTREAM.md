# Herkunft der gebündelten Skills

Diese Skills und die Agents in `../agents/` sind unverändert aus dem Upstream-Projekt kopiert
(vendored, weil der Docker-Build-Context nur das Add-on-Verzeichnis umfasst).

| | |
|---|---|
| Quelle | https://github.com/JuliusBrussee/caveman |
| Stand | Tag `v5.1.0` (2026-11-30) |
| Lizenz | Apache-2.0 seit Upstream 3.0.0, siehe `LICENSE` und `NOTICE`; ältere MIT-Beiträge: `LICENSE-MIT` |

## Aktualisieren

```bash
curl -fsSL https://github.com/JuliusBrussee/caveman/archive/refs/tags/<TAG>.tar.gz | tar -xz
for d in cavecrew caveman caveman-commit caveman-compress caveman-help caveman-review caveman-stats ultracave megacave; do
  rm -rf claudecode/skills/$d && cp -a caveman-<TAG>/skills/$d claudecode/skills/
done
cp caveman-<TAG>/agents/cavecrew-*.md claudecode/agents/
cp caveman-<TAG>/LICENSE caveman-<TAG>/LICENSE-MIT caveman-<TAG>/NOTICE claudecode/skills/
```

Danach diese Datei auf den neuen Tag setzen und die Add-on-Version bumpen.

## Bewusst nicht übernommen

- Alle übrigen Skills unter `skills/` (Engine-, MCP-, Setup- und Workflow-Skills wie `caveman-setup`,
  `caveman-optimize`, `surgical-patch`). Viele brauchen die Caveman-Engine oder deren MCP-Server.
  `ultracave` und `megacave` sind dabei, weil `/caveman ultra` und `/caveman wenyan` auf sie verweisen.

- `src/hooks/` — die Hooks müssten in `settings.json` verdrahtet werden. Ohne sie liefert
  `/caveman-stats` keine Zahlen (die Ausgabe kommt beim Upstream aus dem Hook, nicht vom Modell).
- `commands/` — die Slash-Befehle richten sich an andere Harnesses (Codex, Gemini). In Claude Code
  sind die Skills ohnehin direkt als `/caveman`, `/caveman-review` usw. aufrufbar.
