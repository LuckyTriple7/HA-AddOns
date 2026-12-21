#!/usr/bin/env python3
"""Baut nls.messages.js für den Web-Client von `code serve-web`.

Der Web-Client sucht seine Texte über die Position in einer Liste. Die Datei vom CDN
(www.vscode-unpkg.net) gehört zu einem anderen Build und hat andere Positionen, dann stehen
Texte an falschen Stellen. Deshalb wie VS Code bei Sprachpaketen selbst: Reihenfolge aus
out/nls.keys.json des geladenen Servers, Übersetzung je Modul und Schlüssel aus dem Sprachpaket,
fehlt eine, bleibt der englische Text.

Aufruf: nls-build.py <server-ordner> <main.i18n.json> <sprache> <zieldatei>
"""
import json
import os
import sys


def build(server_dir, translations_file, locale):
    out = os.path.join(server_dir, "out")
    with open(os.path.join(out, "nls.keys.json"), encoding="utf-8") as f:
        keys = json.load(f)
    with open(os.path.join(out, "nls.messages.json"), encoding="utf-8") as f:
        english = json.load(f)
    with open(translations_file, encoding="utf-8") as f:
        translations = json.load(f).get("contents", {})

    messages = []
    for module, module_keys in keys:
        module_translations = translations.get(module, {})
        for key in module_keys:
            index = len(messages)
            if index >= len(english):
                raise ValueError("nls.keys.json hat mehr Einträge als nls.messages.json")
            text = module_translations.get(key)
            messages.append(text if isinstance(text, str) and text else english[index])
    if len(messages) != len(english):
        raise ValueError(f"{len(messages)} Schlüssel, aber {len(english)} englische Texte")

    return (
        "globalThis._VSCODE_NLS_MESSAGES="
        + json.dumps(messages, ensure_ascii=False)
        + ";\nglobalThis._VSCODE_NLS_LANGUAGE="
        + json.dumps(locale)
        + ";\n"
    )


def main():
    if len(sys.argv) != 5:
        sys.exit(__doc__)
    server_dir, translations_file, locale, target = sys.argv[1:]
    content = build(server_dir, translations_file, locale)
    tmp = target + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        f.write(content)
    os.replace(tmp, target)


if __name__ == "__main__":
    main()
