"""Komprimierung beim direkten Zugriff."""
import gzip

from test_security import gp  # noqa: F401  (Fixture)


def _get(c, url, enc):
    return c.get(url, headers={'X-Ingress-Path': '/x', 'Accept-Encoding': enc},
                 environ_base={'REMOTE_ADDR': '172.30.32.2'})


def test_page_and_data_are_packed_only_on_request(gp):  # noqa: F811
    mod, _ = gp
    mod._gh_cache['releases'] = [{'repo': 'a/b', 'tag': 'x' * 2000}]
    c = mod.app.test_client()
    for url in ('/', '/api/data'):
        plain, packed = _get(c, url, 'identity'), _get(c, url, 'gzip, br')
        assert plain.status_code == 200 and 'Content-Encoding' not in plain.headers
        assert packed.headers['Content-Encoding'] == 'gzip' and 'Accept-Encoding' in packed.headers['Vary']
        assert int(packed.headers['Content-Length']) == len(packed.data) < len(plain.data)
        assert gzip.decompress(packed.data) == plain.data
        assert 'Content-Encoding' not in _get(c, url, 'gzip;q=0').headers


def test_stream_and_small_answers_stay_plain(gp):  # noqa: F811
    mod, _ = gp
    c = mod.app.test_client()
    r = _get(c, '/events', 'gzip')
    assert 'Content-Encoding' not in r.headers and next(r.response).startswith(b'retry')
    r.close()
    assert 'Content-Encoding' not in _get(c, '/api/console?since=99999999999999', 'gzip').headers
    assert 'Content-Encoding' not in _get(c, '/static/icon-192.png', 'gzip').headers
