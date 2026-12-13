"""Link zu einem Kalendertag (dayUrl in static/app.js): der Kalender nennt den
Anreisetag, TUI sucht ab dem Abflug — bei Nachtflügen ist das der Vortag."""
import json
import re
import shutil
import subprocess
from pathlib import Path

import pytest

JS = (Path(__file__).parent.parent / "static" / "app.js").read_text(encoding="utf-8")
BASE = "https://www.tui.com/x/angebote/hotel/1/offer/?duration=14&startDate=2027-01-01&endDate=2027-01-15"


@pytest.mark.skipif(not shutil.which("node"), reason="node fehlt")
@pytest.mark.parametrize("flights, start", [
    ([{"selected": True, "out": "Di 09.11.2027, 15:20 · STR→MRU", "arrival_date": "2027-11-10"}],
     "2027-11-03"),                                                    # Nachtflug
    ([{"selected": True, "out": "Mi 10.11.2027, 06:00 · STR→LPA", "arrival_date": "2027-11-10"}],
     "2027-11-04"),                                                    # Tagflug
    ([], "2027-11-04"),                                                # noch keine Flugdaten
])
def test_day_url(flights, start):
    funcs = "\n".join(re.search(rf"^    function {n}\(.*?(?:\}}|^    \}})$", JS, re.M | re.S).group(0)
                      for n in ("addDays", "overnightOut", "dayUrl"))
    offer = json.dumps({"url": BASE, "flight_options": flights})
    out = subprocess.run(["node", "-"], capture_output=True, encoding="utf-8", check=True, timeout=30,
                         input=f"{funcs}\nprocess.stdout.write(dayUrl({offer},'2027-11-04',14));").stdout
    assert f"startDate={start}" in out and "endDate=2027-11-18" in out
