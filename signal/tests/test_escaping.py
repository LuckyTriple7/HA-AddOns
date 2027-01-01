"""Fremde Texte (Namen, Nachrichten) dürfen in der Oberfläche kein HTML werden."""
import pathlib
import re
import shutil
import subprocess

import pytest

SERVER = (pathlib.Path(__file__).parent.parent / "server.js").read_text(encoding="utf-8")


@pytest.mark.skipif(not shutil.which("node"), reason="node fehlt")
def test_eschtml_entschaerft_tags_und_attribute():
    fn = re.search(r"^function escHtml\(s\) \{.*?^\}", SERVER, re.S | re.M).group(0)
    js = fn + """\nprocess.stdout.write(escHtml(`<b onclick="x">&'`))"""
    out = subprocess.run(["node", "-e", js], capture_output=True, text=True, check=True).stdout
    assert out == "&#60;b onclick=&#34;x&#34;&#62;&#38;&#39;"
