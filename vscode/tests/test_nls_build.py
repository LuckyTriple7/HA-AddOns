"""Tests für nls-build.py: Reihenfolge aus nls.keys.json, Übersetzung je Schlüssel, Rückfall auf Englisch."""
import importlib.util
import json
import pathlib

import pytest

_spec = importlib.util.spec_from_file_location(
    "nls_build", pathlib.Path(__file__).resolve().parent.parent / "nls-build.py"
)
nls_build = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(nls_build)


def _server(tmp_path, keys, english):
    out = tmp_path / "server" / "out"
    out.mkdir(parents=True)
    (out / "nls.keys.json").write_text(json.dumps(keys), encoding="utf-8")
    (out / "nls.messages.json").write_text(json.dumps(english), encoding="utf-8")
    return tmp_path / "server"


def _pack(tmp_path, contents):
    f = tmp_path / "main.i18n.json"
    f.write_text(json.dumps({"contents": contents}), encoding="utf-8")
    return f


def _messages(js):
    return json.loads(js[js.index("=") + 1 : js.index("];") + 1])


def test_reihenfolge_und_rueckfall(tmp_path):
    server = _server(
        tmp_path,
        [["vs/a", ["file", "edit"]], ["vs/b", ["layout"]]],
        ["File", "Edit", "Layout: {0}"],
    )
    # Sprachpaket in anderer Reihenfolge, ein Schlüssel fehlt, ein fremdes Modul ist dabei
    pack = _pack(tmp_path, {"vs/b": {"layout": "Layout: {0}"}, "vs/a": {"edit": "Bearbeiten"}, "vs/x": {"y": "z"}})
    js = nls_build.build(server, pack, "de")
    assert _messages(js) == ["File", "Bearbeiten", "Layout: {0}"]
    assert js.rstrip().endswith('globalThis._VSCODE_NLS_LANGUAGE="de";')


def test_umlaute_bleiben_lesbar(tmp_path):
    server = _server(tmp_path, [["vs/a", ["k"]]], ["Open"])
    pack = _pack(tmp_path, {"vs/a": {"k": "Öffnen"}})
    assert "Öffnen" in nls_build.build(server, pack, "de")


def test_unpassende_listen_brechen_ab(tmp_path):
    server = _server(tmp_path, [["vs/a", ["k1", "k2"]]], ["nur einer"])
    with pytest.raises(ValueError):
        nls_build.build(server, _pack(tmp_path, {}), "de")


def test_main_schreibt_atomar(tmp_path, monkeypatch):
    server = _server(tmp_path, [["vs/a", ["k"]]], ["Open"])
    pack = _pack(tmp_path, {"vs/a": {"k": "Öffnen"}})
    target = tmp_path / "nls.messages.js"
    monkeypatch.setattr("sys.argv", ["nls-build.py", str(server), str(pack), "de", str(target)])
    nls_build.main()
    assert _messages(target.read_text(encoding="utf-8")) == ["Öffnen"]
    assert not (tmp_path / "nls.messages.js.tmp").exists()
