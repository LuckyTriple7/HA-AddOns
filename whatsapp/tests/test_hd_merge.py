"""HD-Fotos und -Videos kommen als zwei verknüpfte Nachrichten und dürfen nur einmal erscheinen."""
import json
import pathlib
import re
import shutil
import subprocess

import pytest

SERVER = (pathlib.Path(__file__).parent.parent / "server.js").read_text(encoding="utf-8")
CODE = "\n".join(
    re.search(rf"^(?:async )?function {name}\(.*?^\}}", SERVER, re.S | re.M).group(0)
    for name in ("hdParentId", "mergeHd", "getMediaMessage", "idsToDelete", "addMsg")
)
SETUP = """
const VIDEO_MAX_MB = 50, chatMap = new Map(), seenIds = new Set(), messagesByChatId = new Map();
const dbg = () => {}, saveMsgs = () => {}, applyReactionsToMsg = () => {};
const getChatMsgs = (c) => messagesByChatId.get(c) || messagesByChatId.set(c, []).get(c);
const C = '111@lid', list = () => getChatMsgs(C), MB = 1024 * 1024;
const sd = (x) => ({ id: 'false_111@lid_AAA', type: 'video', timestamp: 1000, videoSize: 1 * MB, mediaFile: null, ...x });
const hd = (x) => ({ id: 'false_111@lid_BBB', type: 'video', timestamp: 3000, videoSize: 2 * MB, mediaFile: null, hdOf: 'AAA', ...x });
"""


def run(body):
    js = SETUP + CODE + f"\n(async () => {{ const out = await (async () => {{ {body} }})(); console.log(JSON.stringify(out)); }})()"
    done = subprocess.run(["node", "-e", js], capture_output=True, text=True)
    assert done.returncode == 0, done.stderr
    return json.loads(done.stdout)


pytestmark = pytest.mark.skipif(not shutil.which("node"), reason="node fehlt")


def test_erkennt_nur_hd_verknuepfungen():
    assert run("""const k = { parentMsgKey: { id: 'AAA' } };
        return ['HD_VIDEO_DUAL_UPLOAD', 'HD_IMAGE_DUAL_UPLOAD', 'MEDIA_ALBUM', undefined]
          .map(associationType => hdParentId({ _data: { ...k, associationType } }) || null)""") == ["AAA", "AAA", None, None]


@pytest.mark.parametrize("order", ["[sd(), hd()]", "[hd(), sd()]"])
def test_ein_eintrag_egal_was_zuerst_kommt(order):
    added, msgs = run(f"return [{order}.map(m => addMsg(C, m)), list()]")
    assert added == [True, False]  # zählt und meldet nur einmal
    assert [(m["id"], m["hdId"], m["videoSize"]) for m in msgs] == [("false_111@lid_AAA", "false_111@lid_BBB", 2 * 1024 * 1024)]


def test_neustart_legt_nichts_doppelt_an_und_raeumt_altes_auf():
    msgs = run("""messagesByChatId.set(C, [sd(), hd({ hdOf: undefined, mediaFile: 'hd.mp4' })]);
        list().forEach(m => seenIds.add(m.id));
        for (let i = 0; i < 2; i++) { addMsg(C, sd()); addMsg(C, hd()); }
        return list()""")
    assert [(m["id"], m["mediaFile"]) for m in msgs] == [("false_111@lid_AAA", "hd.mp4")]


def test_original_unbekannt_bleibt_sichtbar_und_andere_bleiben_getrennt():
    assert run("return [addMsg(C, hd()), list().length]") == [True, 1]
    assert run("""addMsg(C, sd()); addMsg(C, hd()); addMsg(C, sd({ id: 'false_111@lid_CCC', timestamp: 3000 }));
        addMsg(C, hd({ id: 'false_111@lid_DDD', hdOf: 'CCC' })); return list().map(m => m.id.slice(-3))""") == ["AAA", "CCC"]


def test_geloeschtes_original_laesst_die_hd_fassung_stehen():
    assert run("""messagesByChatId.set(C, [sd({ deleted: true }), hd({ hdOf: undefined })]);
        list().forEach(m => seenIds.add(m.id)); addMsg(C, hd()); return list().length""") == 2


def test_foto_ohne_bild_bekommt_das_hd_bild():
    m = run("""addMsg(C, sd({ type: 'photo' })); addMsg(C, hd({ type: 'photo', mediaFile: 'hd.jpg' })); return list()[0]""")
    assert m["mediaFile"] == "hd.jpg" and m["mediaUpdatedAt"]


def test_zu_grosses_oder_fehlendes_hd_video_faellt_auf_das_original_zurueck():
    js = """globalThis.client = { getMessageById: async (id) => id.endsWith('BBB') ? HD : { id, hasMedia: true } };
        addMsg(C, sd()); addMsg(C, hd({ videoSize: 60 * MB })); const m = list()[0];
        return [(await getMediaMessage(m)).id?.slice(-3), m.videoSize / MB]"""
    assert run("const HD = { hasMedia: true, _data: { size: 60 * MB } };" + js) == ["AAA", 1]
    assert run("const HD = null;" + js) == ["AAA", 1]
    assert run("const HD = { id: 'BBB', hasMedia: true, _data: { size: 2 * MB } };" + js)[0] == "BBB"


def test_loeschen_nimmt_beide_fassungen():
    assert run("""addMsg(C, sd()); addMsg(C, hd()); addMsg(C, { id: 'false_111@lid_EEE', type: 'text', timestamp: 9 });
        return [idsToDelete(C, 'false_111@lid_AAA'), idsToDelete(C, 'false_111@lid_EEE')].map(a => a.map(i => i.slice(-3)))""") == [["BBB", "AAA"], ["EEE"]]
