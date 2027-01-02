"""Reaktionen anderer müssen an der Nachricht ankommen, auch wenn WhatsApp die ID nur als $1 liefert."""
import json
import pathlib
import re
import shutil
import subprocess

import pytest

SERVER = (pathlib.Path(__file__).parent.parent / "server.js").read_text(encoding="utf-8")
CODE = "\n".join(
    re.search(rf"^(?:async )?function {name}\(.*?^\}}", SERVER, re.S | re.M).group(0)
    for name in ("normalizeJid", "serializedId", "findMsg", "recordReaction", "applyReaction", "syncReactions")
)
HANDLER = re.search(r"^client\.on\('message_reaction'.*?^\}\);", SERVER, re.S | re.M).group(0)
SETUP = """
const messagesByChatId = new Map(), reactionsCache = new Map(), myReactions = new Map(), connectedPhone = '4900';
const dbg = () => {}, saveReactions = () => {};
let fire; const client = { on: (_, fn) => { fire = fn; } };
const direct = { id: 'true_111@lid_AAA', hdId: 'true_111@lid_HHH' }, group = { id: 'true_5@g.us_GGG_900@lid' };
messagesByChatId.set('111@lid', [direct]).set('5@g.us', [group]);
const key = ($1) => ({ fromMe: $1.startsWith('true_'), $1 });
const ev = (parent, reaction, senderId, own) => ({ id: key(own ? 'true_x_R' : 'false_x_R'), msgId: key(parent), reaction, senderId });
"""


def run(body):
    js = f"{SETUP}{CODE}\n{HANDLER}\n(async () => {{ const out = await (async () => {{ {body} }})(); console.log(JSON.stringify(out)); }})()"
    done = subprocess.run(["node", "-e", js], capture_output=True, text=True)
    assert done.returncode == 0, done.stderr
    return json.loads(done.stdout)


pytestmark = pytest.mark.skipif(not shutil.which("node"), reason="node fehlt")


@pytest.mark.parametrize("parent", ["true_111@lid_AAA", "true_222@c.us_AAA", "true_111@lid_HHH"])
def test_reaktion_kommt_an_wechselt_und_verschwindet(parent):
    assert run(f"""const seen = []; const p = '{parent}';
        for (const [e, s] of [['👍', '111@lid'], ['❤️', '222@c.us'], ['', '111@lid']]) {{
          fire(ev(p, e, s)); seen.push(structuredClone(direct.reactions)); }}
        return [seen, [...reactionsCache.keys()]]""") == [
        [{"👍": ["111@c.us"]}, {"❤️": ["111@c.us"]}, {}], ["true_111@lid_AAA"]]


def test_eigenes_echo_zaehlt_nicht_doppelt():
    assert run("""recordReaction(direct, '4900@c.us', '👍'); fire(ev(direct.id, '👍', '900@lid', true)); fire(ev(direct.id, '👍', '111@lid'));
        return [direct.reactions, [...myReactions]]""") == [{"👍": ["4900@c.us", "111@c.us"]}, [["true_111@lid_AAA", "👍"]]]


def test_gruppe_unterscheidet_absender_und_unbekanntes_stoert_nicht():
    assert run("""fire(ev(group.id, '👍', '1:7@lid')); fire(ev(group.id, '👍', { $1: '2@lid' })); fire(ev('true_9@lid_ZZZ', '👍', '9@lid')); fire({});
        return [group.reactions, direct.reactions || null]""") == [{"👍": ["1@c.us", "2@c.us"]}, None]


def test_start_holt_verpasste_nach_und_ersetzt_altes():
    assert run("""direct.reactions = { '😮': ['222@c.us'] };
        const list = [{ senders: [ev(direct.id, '👍', '111@lid')] }, { senders: [{ ...ev(direct.id, '❤️', '900@lid'), id: 'true_111@lid_R' }] }];
        const wa = (r) => ({ id: { _serialized: direct.id }, getReactions: async () => r });
        await syncReactions(wa(undefined)); const before = structuredClone(direct.reactions);
        await syncReactions(wa(list)); return [before, direct.reactions]""") == [
        {"😮": ["222@c.us"]}, {"👍": ["111@c.us"], "❤️": ["4900@c.us"]}]
