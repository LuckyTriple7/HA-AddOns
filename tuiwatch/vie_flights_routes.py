"""VIE-Flugplan-Routen — eigenständiges Blueprint neben str_/fra_/muc_/fkb_flights_routes.py.

Fünfter Flughafen (Wien), Quelle ist die gesammelte Abflug-/Ankunftstafel der
Website (siehe SCRAPING_VIE.md), eigener Schalter `enable_vie_flights`.
"""
from flask import Blueprint, jsonify, request

import app as A
import vie_flights_client

bp = Blueprint('vie_flights_routes', __name__)


def _guard():
    if (err := A._require_api()):
        return err
    if not bool(A.load_config().get('enable_vie_flights', False)):
        return jsonify({'error': 'disabled'}), 404
    return None


@bp.route('/api/vieflights', methods=['GET'])
def api_vie_flights():
    """Verbindungen ab/nach VIE aus der gesammelten Tafel."""
    if (err := _guard()):
        return err
    direction = (request.args.get('type') or '').strip()
    if direction not in ('', 'departure', 'arrival'):
        return jsonify({'error': 'bad_type'}), 400
    res = vie_flights_client.search(
        (request.args.get('q') or '').strip(), direction=direction,
        date_from=(request.args.get('from') or '').strip(),
        date_till=(request.args.get('till') or '').strip(),
        verbose=A._verbose())
    if res is None:
        return jsonify({'error': 'fetch_failed'}), 502
    return jsonify(res)


@bp.route('/api/vieflights/refresh', methods=['POST'])
def api_vie_refresh():
    """Tafel sofort neu abrufen (sonst alle REFRESH_INTERVAL automatisch)."""
    if (err := _guard()):
        return err
    if not vie_flights_client.refresh(verbose=A._verbose()):
        return jsonify({'error': 'fetch_failed'}), 502
    return jsonify({'ok': True, 'fetched_ts': vie_flights_client.last_fetch_ts()})
