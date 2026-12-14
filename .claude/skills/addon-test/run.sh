#!/usr/bin/env bash
# Testet ein Add-on: run.sh <addon> [Testdatei oder pytest-Argumente]
# Läuft unter Linux, im Webtop und unter Windows (Git Bash reicht an WSL weiter).
# Die Testumgebung entsteht beim ersten Lauf unter ~/.cache/ha-addons-tests/<addon>
# und wird neu gebaut, sobald sich die Pakete des Add-ons ändern.
set -uo pipefail

case "$(uname -s)" in
  MINGW*|MSYS*|CYGWIN*)
    self=$(cygpath -u "$0")
    root=$(cygpath -w "$(cd "$(dirname "$self")/../../.." && pwd)")
    export MSYS_NO_PATHCONV=1 WSL_UTF8=1
    exec wsl.exe -d "${HA_TEST_WSL:-Ubuntu}" --cd "$root" --exec bash .claude/skills/addon-test/run.sh "$@" ;;
esac

cd "$(dirname "${BASH_SOURCE[0]}")/../../.." || exit 2
root=$PWD
addon=${1:-}; addon=${addon%/}
if [ -z "$addon" ] || [ ! -f "$addon/config.yaml" ]; then
  echo "Aufruf: run.sh <addon> [Testdatei oder pytest-Argumente]" >&2; exit 2
fi
shift
base=/usr/bin/python3

# Quelldateien des Add-ons; safe.directory, weil das Repo in WSL einem anderen Benutzer gehört
files() { git -c safe.directory='*' ls-files -co --exclude-standard -- "$@"; }

# Im Webtop gesetzt: Tests würden sonst das echte Home Assistant ansprechen.
unset SUPERVISOR_TOKEN HASSIO_TOKEN
export PYTHONDONTWRITEBYTECODE=1 PYTHONUTF8=1
command -v node >/dev/null || for d in "$HOME"/venvs/node*/bin; do
  [ -x "$d/node" ] && PATH=$d:$PATH
done

# ── Testumgebung ──────────────────────────────────────────────────────────────
venv=${XDG_CACHE_HOME:-$HOME/.cache}/ha-addons-tests/$addon
py=$venv/bin/python
reqs=$(cat "$addon/requirements.txt" 2>/dev/null)
# Wie auf GitHub: MyPage wird ohne PDF-Systempakete und KI-Bibliothek getestet.
[ "$addon" = mypage ] && reqs=$(grep -v -e '^weasyprint' -e '^google-genai' <<<"$reqs")
reqs+=$'\npytest>=9.2.0\npyyaml>=6'
stamp=$($base -c 'import hashlib,sys; print(hashlib.sha256((sys.version+sys.stdin.read()).encode()).hexdigest())' <<<"$reqs") || exit 2
if [ "$(cat "$venv/.stamp" 2>/dev/null)" != "$stamp" ]; then
  echo "Testumgebung für $addon wird angelegt …"
  rm -rf "$venv"; mkdir -p "$(dirname "$venv")"
  $base -m venv "$venv" || { echo "Es fehlt: apt-get install python3-venv" >&2; exit 2; }
  "$py" -m pip install -q --disable-pip-version-check -r /dev/stdin <<<"$reqs" || exit 2
  echo "$stamp" > "$venv/.stamp"
fi

# ── Prüfungen ─────────────────────────────────────────────────────────────────
failed=()
run() {  # run <Name> <Befehl …>: Ausgabe nur bei Fehlern ganz zeigen
  local name=$1 log start=$SECONDS; shift
  log=$(mktemp)
  if "$@" >"$log" 2>&1; then
    echo "ok    $name ($((SECONDS - start)) s) $(tail -n 1 "$log")"
  else
    failed+=("$name")
    echo "FEHLER $name ($((SECONDS - start)) s), ganzes Log: $log"
    grep -nE '^(FAILED|ERROR)|FEHL|FAIL:|Error:' "$log" | head -n 40
    echo '  …'; tail -n 25 "$log"
    return
  fi
  rm -f "$log"
}

run "Dockerfile und Sprachdateien" "$py" .claude/hooks/check_addon.py "$addon"
mapfile -t sources < <(files "$addon/*.py")
[ ${#sources[@]} -gt 0 ] && run "Python-Syntax" "$py" -c \
  'import sys; [compile(open(f, encoding="utf-8").read(), f, "exec") for f in sys.argv[1:]]' "${sources[@]}"
if command -v node >/dev/null; then
  while read -r f; do run "Syntax $f" node --check "$f"; done \
    < <(files "$addon/*.js" | grep -vE '\.min\.js$|/(tests|templates)/')
else
  echo "Hinweis: node fehlt, JavaScript bleibt ungeprüft"
fi

cd "$root/$addon" || exit 2
if [ -d tests ]; then
  run "pytest" "$py" -m pytest -q -rfE --tb=short -p no:cacheprovider "${@:-tests}"
  if [ $# -eq 0 ] && command -v node >/dev/null; then
    for f in tests/test_*.js; do [ -f "$f" ] && run "$f" node "$f"; done
  fi
elif compgen -G 'test_*.py' >/dev/null; then
  # Eigenständige Skripte ohne pytest. test_game66.py dauert Minuten: nur auf Zuruf.
  if [ $# -eq 0 ]; then
    for f in test_*.py; do [ "$f" = test_game66.py ] || set -- "$@" "$f"; done
    [ -f test_game66.py ] && echo "Hinweis: test_game66.py (ca. 4 Minuten) nur mit 'run.sh $addon test_game66.py'"
  fi
  for f in "$@"; do run "$f" "$py" "$f"; done
else
  echo "Hinweis: $addon hat keine eigenen Tests, nur die Prüfungen oben"
fi

[ ${#failed[@]} -eq 0 ] && { echo "ERGEBNIS: alles in Ordnung"; exit 0; }
echo "ERGEBNIS: ${#failed[@]} fehlgeschlagen: ${failed[*]}"; exit 1
