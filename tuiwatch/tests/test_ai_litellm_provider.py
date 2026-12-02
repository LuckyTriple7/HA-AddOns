"""Tests für LiteLLM als vierten KI-Anbieter, „Modell je Funktion“ und
Perplexity über den Pass-Through von LiteLLM.

Kein echter LiteLLM nötig: `requests.get`/`requests.post` werden ersetzt, das
gepatchte Modul ist dasselbe Objekt wie in litellm_client/ai_client.
"""
import importlib
import json

import pytest
import requests

pytest.importorskip("flask")

ING = {"X-Ingress-Path": "/test"}
URL = "http://litellm:4000"


@pytest.fixture
def app_mod(tmp_path, monkeypatch):
    monkeypatch.setenv("TUIWATCH_DATA", str(tmp_path))
    monkeypatch.setenv("TUIWATCH_BASE", str(tmp_path))
    try:
        m = importlib.import_module("app")
    except Exception as exc:
        pytest.skip(f"app nicht importierbar: {exc}")
    importlib.reload(m)
    m.DB_PATH = str(tmp_path / "tuiwatch.db")
    m.init_db()
    importlib.import_module("litellm_client").reset_cache()
    return m


def _write_options(app_mod, **opts):
    with open(app_mod.CONFIG_PATH, "w", encoding="utf-8") as f:
        json.dump(opts, f)


def _routes():
    return importlib.import_module("ai_routes")


class _Resp:
    def __init__(self, status_code=200, payload=None, headers=None, text=""):
        self.status_code = status_code
        self._payload = payload if payload is not None else {}
        self.headers = headers or {}
        self.text = text or json.dumps(self._payload)

    def json(self):
        return self._payload

    def raise_for_status(self):
        if self.status_code >= 400:
            raise requests.HTTPError(f"HTTP {self.status_code}")


MODEL_INFO = {"data": [
    {"model_name": "qwen-flash", "litellm_params": {"model": "openrouter/qwen"},
     "model_info": {"mode": "chat", "supports_web_search": False,
                    "supports_response_schema": True}},
    {"model_name": "claude-opus", "litellm_params": {"model": "anthropic/claude-opus-5-5"},
     "model_info": {"mode": "chat", "supports_web_search": True}},
    # zweites Deployment desselben Namens → nur einmal in der Liste
    {"model_name": "claude-opus", "model_info": {"mode": "chat"}},
    {"model_name": "flux-image", "model_info": {"mode": "image_generation"}},
    {"model_name": "eigenbau", "model_info": {}},
]}


def _chat_payload(text="Antwort", finish="stop", prompt_tokens=120, completion_tokens=40):
    return {"choices": [{"index": 0, "finish_reason": finish,
                         "message": {"role": "assistant", "content": text}}],
            "usage": {"prompt_tokens": prompt_tokens, "completion_tokens": completion_tokens,
                      "prompt_tokens_details": {"cached_tokens": 20}}}


@pytest.fixture
def fake_http(monkeypatch):
    """Zeichnet Aufrufe auf; GET liefert die Modellliste, POST eine Chat-Antwort."""
    calls = {"get": [], "post": []}
    state = {"post": [_Resp(200, _chat_payload(), {"x-litellm-response-cost": "0.0123"})]}

    def fake_get(url, headers=None, timeout=None, **kw):
        calls["get"].append({"url": url, "headers": headers})
        if url.endswith("/v1/model/info"):
            return _Resp(200, MODEL_INFO)
        return _Resp(404)

    def fake_post(url, headers=None, json=None, timeout=None, **kw):
        calls["post"].append({"url": url, "headers": headers, "json": json})
        queue = state["post"]
        return queue.pop(0) if len(queue) > 1 else queue[0]

    monkeypatch.setattr(requests, "get", fake_get)
    monkeypatch.setattr(requests, "post", fake_post)
    calls["state"] = state
    return calls


# ── Anbieter-Erkennung ──────────────────────────────────────────────────────

def test_litellm_configured_needs_url_and_key(app_mod):
    _write_options(app_mod, litellm_url=URL)
    assert "litellm" not in _routes()._configured_ai_providers(app_mod.load_config())
    _write_options(app_mod, litellm_url=URL, litellm_api_key="sk-l")
    assert _routes()._configured_ai_providers(app_mod.load_config()) == ["litellm"]
    assert app_mod._ai_active_provider() == "litellm"


def test_litellm_url_rejects_non_http_and_strips_v1(app_mod):
    lc = importlib.import_module("litellm_client")
    assert lc.base_url({"litellm_url": "file:///etc/passwd"}) == ""
    assert lc.base_url({"litellm_url": "http://litellm:4000/v1/"}) == "http://litellm:4000"


def test_config_for_litellm_uses_default_model_with_prefix(app_mod, fake_http):
    _write_options(app_mod, litellm_url=URL, litellm_api_key="sk-l", litellm_model="qwen-flash")
    assert _routes()._ai_config_for("litellm") == ("sk-l", "litellm/qwen-flash")


def test_config_for_litellm_without_model_takes_first_listed(app_mod, fake_http):
    _write_options(app_mod, litellm_url=URL, litellm_api_key="sk-l")
    assert _routes()._ai_config_for("litellm") == ("sk-l", "litellm/claude-opus")


def test_config_for_litellm_without_any_model_is_unconfigured(app_mod, monkeypatch):
    monkeypatch.setattr(requests, "get", lambda *a, **k: _Resp(200, {"data": []}))
    _write_options(app_mod, litellm_url=URL, litellm_api_key="sk-l")
    assert _routes()._ai_config_for("litellm") == ("", "")


# ── Modellliste ─────────────────────────────────────────────────────────────

def test_model_list_filters_non_chat_and_dedupes(app_mod, fake_http):
    lc = importlib.import_module("litellm_client")
    models, err = lc.list_models({"litellm_url": URL, "litellm_api_key": "sk-l"})
    assert err is None
    assert [m["id"] for m in models] == ["litellm/claude-opus", "litellm/eigenbau",
                                         "litellm/qwen-flash"]
    qwen = next(m for m in models if m["name"] == "qwen-flash")
    assert qwen["web_search"] is False and qwen["schema"] is True
    assert next(m for m in models if m["name"] == "eigenbau")["web_search"] is None
    assert fake_http["get"][0]["headers"]["Authorization"] == "Bearer sk-l"


def test_model_list_is_cached(app_mod, fake_http):
    lc = importlib.import_module("litellm_client")
    cfg = {"litellm_url": URL, "litellm_api_key": "sk-l"}
    lc.list_models(cfg)
    lc.list_models(cfg)
    assert len(fake_http["get"]) == 1
    lc.list_models(cfg, force=True)
    assert len(fake_http["get"]) == 2


def test_model_list_falls_back_to_v1_models(app_mod, monkeypatch):
    def fake_get(url, **kw):
        if url.endswith("/v1/model/info"):
            return _Resp(403)
        return _Resp(200, {"data": [{"id": "b-model"}, {"id": "a-model"}]})
    monkeypatch.setattr(requests, "get", fake_get)
    lc = importlib.import_module("litellm_client")
    models, err = lc.list_models({"litellm_url": URL, "litellm_api_key": "sk-l"})
    assert err is None
    assert [m["name"] for m in models] == ["a-model", "b-model"]


def test_model_list_unreachable_reports_error(app_mod, monkeypatch):
    def boom(*a, **k):
        raise requests.ConnectionError("weg")
    monkeypatch.setattr(requests, "get", boom)
    lc = importlib.import_module("litellm_client")
    models, err = lc.list_models({"litellm_url": URL, "litellm_api_key": "sk-l"})
    assert models == [] and err == "unreachable"


def test_models_route_lists_all_configured_providers(app_mod, fake_http):
    _write_options(app_mod, perplexity_api_key="p-key", litellm_url=URL, litellm_api_key="sk-l")
    r = app_mod.app.test_client().get("/api/ai/models", headers=ING)
    assert r.status_code == 200
    data = r.get_json()
    ids = [m["id"] for m in data["models"]]
    assert "pplx-high" in ids and "litellm/qwen-flash" in ids
    assert "claude-opus-5-5" not in ids          # Anthropic nicht eingerichtet
    assert next(m for m in data["models"] if m["id"] == "pplx-low")["label"] == "Perplexity · pplx-low"
    assert data["litellm_error"] is None


# ── Chat-Aufruf ─────────────────────────────────────────────────────────────

def test_request_goes_to_chat_completions_with_control_headers(app_mod, fake_http):
    _write_options(app_mod, litellm_url=URL, litellm_api_key="sk-l")
    text, usage, err = app_mod._ai_request("sk-l", "litellm/claude-opus", "Prompt",
                                           max_tokens=500, log_ctx="Test")
    assert err is None and text == "Antwort"
    call = fake_http["post"][0]
    assert call["url"] == URL + "/v1/chat/completions"
    assert call["headers"]["Authorization"] == "Bearer sk-l"
    assert call["headers"]["x-caveman-style"] == "off"
    assert call["headers"]["x-headroom-bypass"] == "true"
    body = call["json"]
    assert body["model"] == "claude-opus"
    assert body["cache"] == {"no-cache": True, "no-store": True}
    # 12 Websuchen (Standard) → nächstliegende Stufe nach oben
    assert body["web_search_options"] == {"search_context_size": "high"}
    assert usage["cost_usd"] == pytest.approx(0.0123)
    assert usage["input_tokens"] == 100 and usage["cache_read_input_tokens"] == 20
    assert usage["output_tokens"] == 40


def test_headroom_header_can_be_switched_off(app_mod, fake_http):
    _write_options(app_mod, litellm_url=URL, litellm_api_key="sk-l",
                   litellm_bypass_headroom=False)
    app_mod._ai_request("sk-l", "litellm/claude-opus", "Prompt", max_tokens=50, log_ctx="Test")
    headers = fake_http["post"][0]["headers"]
    assert "x-headroom-bypass" not in headers
    assert headers["x-caveman-style"] == "off"


def test_model_without_web_search_gets_no_search_option(app_mod, fake_http):
    _write_options(app_mod, litellm_url=URL, litellm_api_key="sk-l")
    app_mod._ai_request("sk-l", "litellm/qwen-flash", "Prompt", max_tokens=50, log_ctx="Test")
    assert "web_search_options" not in fake_http["post"][0]["json"]


def test_web_search_rejected_is_retried_without(app_mod, fake_http):
    _write_options(app_mod, litellm_url=URL, litellm_api_key="sk-l")
    fake_http["state"]["post"] = [
        _Resp(400, {"error": "UnsupportedParamsError: web_search_options"}),
        _Resp(200, _chat_payload("Ohne Suche")),
    ]
    text, _usage, err = app_mod._ai_request("sk-l", "litellm/eigenbau", "Prompt",
                                            max_tokens=50, log_ctx="Test")
    assert err is None and text == "Ohne Suche"
    assert "web_search_options" in fake_http["post"][0]["json"]
    assert "web_search_options" not in fake_http["post"][1]["json"]


def test_structured_output_sends_json_schema(app_mod, fake_http):
    _write_options(app_mod, litellm_url=URL, litellm_api_key="sk-l")
    schema = {"type": "object", "properties": {"tags": {"type": "array"}}}
    app_mod._ai_request("sk-l", "litellm/qwen-flash", "Prompt", max_tokens=50,
                        log_ctx="Test", use_web_search=False, output_schema=schema)
    rf = fake_http["post"][0]["json"]["response_format"]
    assert rf["type"] == "json_schema" and rf["json_schema"]["schema"] == schema


def test_http_error_and_refusal_codes(app_mod, fake_http):
    _write_options(app_mod, litellm_url=URL, litellm_api_key="sk-l")
    fake_http["state"]["post"] = [_Resp(500, {"error": "kaputt"})]
    assert app_mod._ai_request("sk-l", "litellm/qwen-flash", "P", max_tokens=5,
                               log_ctx="T")[2] == "failed"
    fake_http["state"]["post"] = [_Resp(200, _chat_payload("x", finish="content_filter"))]
    assert app_mod._ai_request("sk-l", "litellm/qwen-flash", "P", max_tokens=5,
                               log_ctx="T")[2] == "refused"
    fake_http["state"]["post"] = [_Resp(200, _chat_payload(""))]
    assert app_mod._ai_request("sk-l", "litellm/qwen-flash", "P", max_tokens=5,
                               log_ctx="T")[2] == "empty"


def test_followup_messages_are_passed_through(app_mod, fake_http):
    _write_options(app_mod, litellm_url=URL, litellm_api_key="sk-l")
    msgs = [{"role": "user", "content": "A"}, {"role": "assistant", "content": "B"},
            {"role": "user", "content": "C"}]
    app_mod._ai_request_messages("sk-l", "litellm/qwen-flash", msgs, max_tokens=50,
                                 log_ctx="Test")
    assert fake_http["post"][0]["json"]["messages"] == msgs


def test_cost_without_header_is_zero_not_opus_estimate(app_mod):
    r = _routes()
    assert r._ai_call_cost("litellm/qwen-flash", {"input_tokens": 10**6,
                                                  "output_tokens": 10**6}) == 0.0


def test_provider_for_model_recognises_litellm(app_mod):
    assert _routes()._provider_for_model("litellm/qwen-flash") == "litellm"


# ── Modell je Funktion ──────────────────────────────────────────────────────

def test_feature_override_picks_model_across_providers(app_mod, fake_http):
    _write_options(app_mod, anthropic_api_key="a-key", perplexity_api_key="p-key",
                   litellm_url=URL, litellm_api_key="sk-l", ai_provider="anthropic",
                   ai_model_advisor="pplx-high", ai_model_auto_tags="litellm/qwen-flash")
    r = _routes()
    assert r._ai_config("advisor") == ("p-key", "pplx-high")
    assert r._ai_config("auto_tags") == ("sk-l", "litellm/qwen-flash")
    # ohne eigene Einstellung: aktiver Anbieter
    assert r._ai_config("summary") == ("a-key", "claude-opus-5-5")
    assert r._ai_config() == ("a-key", "claude-opus-5-5")


def test_feature_override_for_unconfigured_provider_falls_back(app_mod):
    _write_options(app_mod, anthropic_api_key="a-key", ai_model_compare="pplx-high")
    assert _routes()._ai_config("compare") == ("a-key", "claude-opus-5-5")


def test_feature_override_unknown_model_falls_back(app_mod):
    _write_options(app_mod, anthropic_api_key="a-key", ai_model_compare="gibt-es-nicht")
    assert _routes()._ai_config("compare") == ("a-key", "claude-opus-5-5")


def test_feature_override_follows_model_successor(app_mod):
    _write_options(app_mod, anthropic_api_key="a-key", ai_model_ask="claude-opus-5")
    assert _routes()._ai_config("ask") == ("a-key", "claude-opus-5-5")


def test_feature_override_reaches_route(app_mod, monkeypatch):
    """Die Route übergibt ihre Funktion — das Override kommt beim Aufruf an."""
    _write_options(app_mod, anthropic_api_key="a-key", perplexity_api_key="p-key",
                   ai_model_auto_tags="pplx-fast")
    seen = []

    def fake_request(api_key, model, prompt, **kw):
        seen.append((api_key, model))
        return json.dumps({"tags": ["Strand"]}), {"input_tokens": 1, "output_tokens": 1}, None
    monkeypatch.setattr(app_mod, "_ai_request", fake_request)
    monkeypatch.setattr(app_mod, "_collect_offers",
                        lambda *a, **k: [{"id": 1, "hotel": "Hotel", "tags": []}])
    r = app_mod.app.test_client().post("/api/ai/auto-tags", headers=ING, json={"ids": [1]})
    assert r.status_code == 200
    assert seen == [("p-key", "pplx-fast")]


# ── Perplexity über LiteLLM ─────────────────────────────────────────────────

def test_perplexity_via_litellm_counts_as_configured_without_own_key(app_mod):
    _write_options(app_mod, litellm_url=URL, litellm_api_key="sk-l", perplexity_via_litellm=True)
    r = _routes()
    assert "perplexity" in r._configured_ai_providers(app_mod.load_config())
    assert r._ai_config_for("perplexity") == ("sk-l", "pplx-low")


def test_perplexity_via_litellm_uses_pass_through_route(app_mod, monkeypatch):
    _write_options(app_mod, litellm_url=URL, litellm_api_key="sk-l", perplexity_via_litellm=True,
                   perplexity_api_key="echter-key")
    posts, gets = [], []
    running = {"id": "run1", "status": "in_progress"}
    done = {"id": "run1", "status": "completed",
            "output": [{"type": "message", "content": [{"type": "output_text", "text": "Fertig"}]}],
            "usage": {"input_tokens": 5, "output_tokens": 5,
                      "cost": {"currency": "USD", "total_cost": 0.02}}}

    def fake_post(url, headers=None, json=None, timeout=None, **kw):
        posts.append((url, headers))
        return _Resp(200, running)

    def fake_get(url, headers=None, timeout=None, **kw):
        gets.append((url, headers))
        return _Resp(200, done)
    monkeypatch.setattr(requests, "post", fake_post)
    monkeypatch.setattr(requests, "get", fake_get)
    ac = importlib.import_module("ai_client")
    monkeypatch.setattr(ac, "_PERPLEXITY_POLL_INTERVAL", 0)
    text, usage, err = app_mod._ai_request("sk-l", "pplx-low", "Prompt", max_tokens=50,
                                           log_ctx="Test")
    assert err is None and text == "Fertig"
    url, headers = posts[0]
    assert url == URL + "/perplexity/v1/agent"
    assert headers["x-litellm-api-key"] == "sk-l"
    assert "Authorization" not in headers          # setzt LiteLLM selbst
    assert headers["x-caveman-style"] == "off"
    assert gets[0][0] == URL + "/perplexity/v1/agent/run1"
    assert usage["cost_usd"] == pytest.approx(0.02)


def test_perplexity_direct_unchanged_when_switch_off(app_mod, monkeypatch):
    _write_options(app_mod, litellm_url=URL, litellm_api_key="sk-l", perplexity_api_key="p-key")
    posts = []

    def fake_post(url, headers=None, json=None, timeout=None, **kw):
        posts.append((url, headers))
        return _Resp(200, {"id": "r", "status": "completed", "output": [
            {"type": "message", "content": [{"type": "output_text", "text": "ok"}]}],
            "usage": {"input_tokens": 1, "output_tokens": 1}})
    monkeypatch.setattr(requests, "post", fake_post)
    app_mod._ai_request("p-key", "pplx-low", "Prompt", max_tokens=50, log_ctx="Test")
    assert posts[0][0] == "https://api.perplexity.ai/v1/agent"
    assert posts[0][1]["Authorization"] == "Bearer p-key"


# ── Einstellungen ───────────────────────────────────────────────────────────

def test_settings_model_kind_and_bound_secret(app_mod):
    s = importlib.import_module("settings")
    assert s.coerce("ai_model_advisor", " litellm/qwen ") == "litellm/qwen"
    assert s.coerce("ai_model_advisor", 'x"><script>') == ""
    assert "litellm_api_key" in s.SECRET_KEYS
    assert ("litellm_url", "litellm_api_key") in s.BOUND_SECRETS
    view = s.public_view(app_mod.load_config())
    items = {i["key"]: i for g in view["groups"] for i in g["items"]}
    assert items["litellm_model"]["kind"] == "model"
    assert items["litellm_model"]["filter"] == "litellm"
    assert items["ai_model_trips"]["filter"] == "all"
    assert items["litellm_api_key"]["secret"] is True


def test_provider_route_reports_litellm(app_mod):
    _write_options(app_mod, anthropic_api_key="a-key", litellm_url=URL, litellm_api_key="sk-l")
    data = app_mod.app.test_client().get("/api/ai/provider", headers=ING).get_json()
    assert data["litellm_configured"] is True
    assert data["configured_providers"] == ["anthropic", "litellm"]
    r = app_mod.app.test_client().post("/api/ai/provider", headers=ING,
                                       json={"provider": "litellm"})
    assert r.status_code == 200 and r.get_json()["active"] == "litellm"


def test_openrouter_sonar_citations_become_links(app_mod, fake_http):
    """Sonar über OpenRouter: Quellen als `annotations` ohne Textpositionen, in der
    Reihenfolge der Nummern — `[2]` wird zum Link auf die zweite URL."""
    _write_options(app_mod, litellm_url=URL, litellm_api_key="sk-l")
    payload = _chat_payload("Juni bis September.[2][1] Nebensaison[7]")
    payload["choices"][0]["message"]["annotations"] = [
        {"type": "url_citation", "url_citation": {"start_index": 0, "end_index": 0,
                                                  "title": "A", "url": "https://a.example/"}},
        {"type": "url_citation", "url_citation": {"start_index": 0, "end_index": 0,
                                                  "title": "B", "url": "https://b.example/"}},
    ]
    fake_http["state"]["post"] = [_Resp(200, payload)]
    text, _u, err = app_mod._ai_request("sk-l", "litellm/sonar-pro", "P", max_tokens=50,
                                        log_ctx="Test")
    assert err is None
    assert "[2](https://b.example/)" in text and "[1](https://a.example/)" in text
    assert "[7]" in text and "[7](" not in text     # ohne passende Quelle unverändert


def test_citations_not_linked_in_structured_output(app_mod, fake_http):
    _write_options(app_mod, litellm_url=URL, litellm_api_key="sk-l")
    payload = _chat_payload('{"tags": ["Strand [1]"]}')
    payload["choices"][0]["message"]["annotations"] = [
        {"type": "url_citation", "url_citation": {"url": "https://a.example/"}}]
    fake_http["state"]["post"] = [_Resp(200, payload)]
    text, _u, _e = app_mod._ai_request("sk-l", "litellm/sonar-pro", "P", max_tokens=50,
                                       log_ctx="Test", output_schema={"type": "object"})
    assert text == '{"tags": ["Strand [1]"]}'


def test_saving_ai_provider_overrides_footer_choice(app_mod):
    """Footer stand auf Perplexity; wer in den Einstellungen LiteLLM wählt, muss
    LiteLLM bekommen (vorher gewann still die alte Footer-Wahl)."""
    _write_options(app_mod, perplexity_api_key="p-key", litellm_url=URL, litellm_api_key="sk-l",
                   litellm_model="sonar-pro")
    app_mod._meta_set("ai_provider_active", "perplexity")
    assert app_mod._ai_active_provider() == "perplexity"
    c = app_mod.app.test_client()
    r = c.post("/api/settings", headers=ING, json={"values": {"ai_provider": "litellm"}})
    assert r.status_code == 200
    assert app_mod._ai_active_provider() == "litellm"
    # Andere Einstellungen speichern lässt die Footer-Wahl in Ruhe
    c.post("/api/ai/provider", headers=ING, json={"provider": "perplexity"})
    c.post("/api/settings", headers=ING, json={"values": {"litellm_bypass_headroom": False}})
    assert app_mod._ai_active_provider() == "perplexity"
