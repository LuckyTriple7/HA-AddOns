"""Vorlese-Text (aiSpeechParts in static/aimd.js): was gesprochen wird und was nicht."""
import json
import shutil
import subprocess
from pathlib import Path

import pytest

AIMD = Path(__file__).parent.parent / "static" / "aimd.js"


@pytest.mark.skipif(not shutil.which("node"), reason="node fehlt")
def test_speech_parts():
    md = ("# Fazit\n\n- **Calypso** ist ruhig [1](https://a.b/c) [2], siehe [TUI](https://t.de).\n"
          "| a | b |\n| --- | --- |\n| 1 | 2 |\n---\n_erstellt am 1.1._\n" + "Ein Satz, der zählt. " * 30)
    js = (AIMD.read_text(encoding="utf-8")
          + f"\nprocess.stdout.write(JSON.stringify(window.aiSpeechParts({json.dumps(md)})));")
    out = subprocess.run(["node", "-"], input="global.window={};\n" + js, capture_output=True,
                         encoding="utf-8", check=True, timeout=30).stdout
    parts = json.loads(out)
    assert parts[:2] == ["Fazit", "Calypso ist ruhig, siehe TUI."]
    assert all(len(p) <= 200 and p.endswith("zählt.") for p in parts[2:])
    assert " ".join(parts[2:]) == ("Ein Satz, der zählt. " * 30).strip()
