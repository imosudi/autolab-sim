"""Automated pytest suite for AutoLab Phase 2 Flask API Proxy."""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
from typing import Any
from unittest.mock import MagicMock

import pytest

from server.app import (
    AppConfig,
    ConfigError,
    DEFAULT_GEMINI_MODEL,
    SlidingWindowRateLimiter,
    create_app,
    load_config,
)


def _valid_scenario_dict() -> dict[str, Any]:
    return {
        "name": "Test IoT Network",
        "description": "Two sensors and a broker.",
        "durationSec": 30,
        "seed": 42,
        "nodes": [
            {
                "id": "sensor-1",
                "label": "Sensor 1",
                "type": "iot_sensor",
                "publishIntervalMs": 500,
                "payloadBytes": 128,
                "qos": 0,
                "queueCapacity": 50,
                "edgeFilterRatio": 0.0,
                "position": {"x": 0, "y": 0},
            },
            {
                "id": "gw-1",
                "label": "Gateway 1",
                "type": "edge_gateway",
                "publishIntervalMs": None,
                "payloadBytes": 128,
                "qos": 0,
                "queueCapacity": 50,
                "edgeFilterRatio": 0.2,
                "position": {"x": 100, "y": 0},
            },
            {
                "id": "broker-1",
                "label": "Broker 1",
                "type": "mqtt_broker",
                "publishIntervalMs": None,
                "payloadBytes": 128,
                "qos": 0,
                "queueCapacity": 50,
                "edgeFilterRatio": 0.0,
                "position": {"x": 200, "y": 0},
            },
        ],
        "links": [
            {
                "id": "link-s-gw",
                "source": "sensor-1",
                "target": "gw-1",
                "medium": "wifi",
                "latencyMs": 15,
                "jitterMs": 5,
                "packetLoss": 0.02,
                "bandwidthKbps": 1000,
                "up": True,
            },
            {
                "id": "link-gw-b",
                "source": "gw-1",
                "target": "broker-1",
                "medium": "wan",
                "latencyMs": 30,
                "jitterMs": 5,
                "packetLoss": 0.05,
                "bandwidthKbps": 500,
                "up": True,
            },
        ],
        "faults": [],
    }


def _valid_metrics_dict() -> dict[str, Any]:
    return {
        "pdrPercent": 78.5,
        "averageLatencyMs": 52.3,
        "p95LatencyMs": 95.0,
        "throughputKbps": 12.4,
        "totalGeneratedPackets": 60,
        "totalDeliveredUniquePackets": 47,
        "totalTransmissionAttempts": 60,
        "totalPacketDrops": 13,
        "dropsByReason": {
            "packet_loss": 3,
            "queue_overflow": 0,
            "edge_filtered": 10,
        },
        "retransmissionCount": 0,
        "duplicateArrivals": 0,
        "filteredPackets": 10,
        "queueUtilisation": {"maxPercent": 24.0, "averagePercent": 4.5},
    }


def _make_config(tmp_path: Path, **overrides: Any) -> AppConfig:
    defaults: dict[str, Any] = {
        "gemini_api_key": "test-api-key",
        "gemini_model": DEFAULT_GEMINI_MODEL,
        "port": 8080,
        "rate_limit_rpm": 20,
        "max_request_bytes": 1_048_576,
        "gemini_timeout": 30,
        "trust_proxy": False,
        "dist_dir": (tmp_path / "dist").resolve(),
        "cors_allow_origin": None,
    }
    defaults.update(overrides)
    return AppConfig(**defaults)


def _mock_client_factory(response_text: str | Exception) -> Any:
    def factory(_api_key: str, _timeout_ms: int) -> Any:
        client = MagicMock()
        if isinstance(response_text, Exception):
            client.models.generate_content.side_effect = response_text
        else:
            resp = MagicMock()
            resp.text = response_text
            client.models.generate_content.return_value = resp
        return client

    return factory


# ------------------------------------------------------------------------------
# Configuration tests
# ------------------------------------------------------------------------------


class TestConfiguration:
    def test_missing_api_key_reports_unconfigured_health(
        self, monkeypatch: pytest.MonkeyPatch, tmp_path: Path
    ) -> None:
        monkeypatch.delenv("GEMINI_API_KEY", raising=False)
        monkeypatch.delenv("GEMINI_MODEL", raising=False)
        cfg = load_config(
            dist_dir_override=tmp_path / "dist",
            env_file=tmp_path / "nonexistent.env",
        )
        assert cfg.gemini_api_key is None
        assert cfg.gemini_model == DEFAULT_GEMINI_MODEL

        app = create_app(cfg)
        client = app.test_client()
        resp = client.get("/api/health")
        assert resp.status_code == 200
        assert resp.get_json() == {
            "status": "ok",
            "aiConfigured": False,
            "model": DEFAULT_GEMINI_MODEL,
        }

    def test_configured_api_key_reports_healthy(
        self, monkeypatch: pytest.MonkeyPatch, tmp_path: Path
    ) -> None:
        monkeypatch.setenv("GEMINI_API_KEY", "secret-key-value")
        monkeypatch.setenv("GEMINI_MODEL", "gemini-2.5-flash")
        cfg = load_config(dist_dir_override=tmp_path / "dist")
        app = create_app(cfg)
        resp = app.test_client().get("/api/health")
        assert resp.status_code == 200
        body = resp.get_json()
        assert body == {
            "status": "ok",
            "aiConfigured": True,
            "model": "gemini-2.5-flash",
        }
        assert "secret-key-value" not in resp.get_data(as_text=True)

    @pytest.mark.parametrize(
        ("env_name", "env_val"),
        [
            ("PORT", "not-an-int"),
            ("PORT", "70000"),
            ("RATE_LIMIT_RPM", "0"),
            ("MAX_REQUEST_BYTES", "10"),
            ("GEMINI_TIMEOUT", "-5"),
        ],
    )
    def test_invalid_configuration_raises(
        self,
        monkeypatch: pytest.MonkeyPatch,
        tmp_path: Path,
        env_name: str,
        env_val: str,
    ) -> None:
        monkeypatch.setenv(env_name, env_val)
        with pytest.raises(ConfigError):
            load_config(
                dist_dir_override=tmp_path / "dist",
                env_file=tmp_path / "nonexistent.env",
            )

    def test_loads_dotenv_and_prefers_process_env(
        self, monkeypatch: pytest.MonkeyPatch, tmp_path: Path
    ) -> None:
        monkeypatch.delenv("GEMINI_API_KEY", raising=False)
        monkeypatch.delenv("GEMINI_MODEL", raising=False)
        dotenv_path = tmp_path / ".env"
        dotenv_path.write_text(
            'GEMINI_API_KEY="dotenv-key"\nGEMINI_MODEL=gemini-2.5-flash\n',
            encoding="utf-8",
        )

        cfg = load_config(dist_dir_override=tmp_path / "dist", env_file=dotenv_path)
        assert cfg.gemini_api_key == "dotenv-key"
        assert cfg.gemini_model == "gemini-2.5-flash"

        # Explicit process env must override .env
        monkeypatch.setenv("GEMINI_API_KEY", "override-key")
        cfg_override = load_config(dist_dir_override=tmp_path / "dist", env_file=dotenv_path)
        assert cfg_override.gemini_api_key == "override-key"


# ------------------------------------------------------------------------------
# Static serving & SPA fallback tests
# ------------------------------------------------------------------------------


class TestStaticServing:
    def test_serves_root_assets_and_spa_fallback(self, tmp_path: Path) -> None:
        dist = tmp_path / "dist"
        (dist / "assets").mkdir(parents=True)
        (dist / "index.html").write_text("<html><body>AutoLab SPA</body></html>", encoding="utf-8")
        (dist / "assets" / "main.js").write_text("console.log('ok');", encoding="utf-8")

        app = create_app(_make_config(tmp_path, dist_dir=dist.resolve()))
        client = app.test_client()

        root_resp = client.get("/")
        assert root_resp.status_code == 200
        assert "AutoLab SPA" in root_resp.get_data(as_text=True)

        asset_resp = client.get("/assets/main.js")
        assert asset_resp.status_code == 200
        assert "console.log('ok');" in asset_resp.get_data(as_text=True)

        spa_resp = client.get("/experiments/run-42")
        assert spa_resp.status_code == 200
        assert "AutoLab SPA" in spa_resp.get_data(as_text=True)

    def test_missing_dist_returns_404(self, tmp_path: Path) -> None:
        app = create_app(_make_config(tmp_path, dist_dir=(tmp_path / "missing-dist").resolve()))
        client = app.test_client()
        assert client.get("/").status_code == 404
        assert client.get("/some-route").status_code == 404

    def test_blocks_path_traversal_and_isolates_api_routes(self, tmp_path: Path) -> None:
        dist = tmp_path / "dist"
        dist.mkdir(parents=True)
        (dist / "index.html").write_text("<html>SPA</html>", encoding="utf-8")
        (tmp_path / "secret.txt").write_text("TOP_SECRET", encoding="utf-8")

        app = create_app(_make_config(tmp_path, dist_dir=dist.resolve()))
        client = app.test_client()

        traversal = client.get("/../secret.txt")
        assert traversal.status_code == 404
        assert "TOP_SECRET" not in traversal.get_data(as_text=True)

        api_missing = client.get("/api/unknown-endpoint")
        assert api_missing.status_code == 404
        assert api_missing.get_json()["error"]["code"] == "NOT_FOUND"


# ------------------------------------------------------------------------------
# Rate limiting tests
# ------------------------------------------------------------------------------


class TestRateLimiting:
    def test_enforces_limit_and_expires_sliding_window(self, tmp_path: Path) -> None:
        now = [1000.0]
        limiter = SlidingWindowRateLimiter(limit_rpm=3, clock=lambda: now[0])

        assert limiter.check("10.0.0.1") == (True, 0)
        assert limiter.check("10.0.0.1") == (True, 0)
        assert limiter.check("10.0.0.1") == (True, 0)

        allowed, retry_after = limiter.check("10.0.0.1")
        assert allowed is False
        assert retry_after == 60

        # Advance past 60 s window; entries expire.
        now[0] += 61.0
        assert limiter.check("10.0.0.1") == (True, 0)

    def test_http_429_includes_retry_after_and_ignores_untrusted_xff(
        self, tmp_path: Path
    ) -> None:
        app = create_app(_make_config(tmp_path, rate_limit_rpm=2, trust_proxy=False))
        client = app.test_client()

        assert client.get("/api/health", headers={"X-Forwarded-For": "1.1.1.1"}).status_code == 200
        assert client.get("/api/health", headers={"X-Forwarded-For": "2.2.2.2"}).status_code == 200

        blocked = client.get("/api/health", headers={"X-Forwarded-For": "3.3.3.3"})
        assert blocked.status_code == 429
        assert "Retry-After" in blocked.headers
        assert blocked.get_json()["error"]["code"] == "RATE_LIMIT_EXCEEDED"

    def test_concurrent_rate_limiting_is_thread_safe(self) -> None:
        limiter = SlidingWindowRateLimiter(limit_rpm=10)
        with ThreadPoolExecutor(max_workers=8) as pool:
            results = list(pool.map(lambda _: limiter.check("192.168.1.10")[0], range(25)))

        assert sum(1 for allowed in results if allowed) == 10
        assert sum(1 for allowed in results if not allowed) == 15


# ------------------------------------------------------------------------------
# POST /api/compile tests
# ------------------------------------------------------------------------------


class TestCompileEndpoint:
    def test_valid_structured_gemini_response(self, tmp_path: Path) -> None:
        scenario = _valid_scenario_dict()
        app = create_app(
            _make_config(tmp_path),
            client_factory=_mock_client_factory(json.dumps(scenario)),
        )
        resp = app.test_client().post(
            "/api/compile",
            json={"prompt": "Create a sensor-gateway-broker IoT network."},
        )
        assert resp.status_code == 200
        body = resp.get_json()
        assert body["success"] is True
        assert body["scenario"]["name"] == "Test IoT Network"

    def test_rejects_empty_or_oversized_prompt(self, tmp_path: Path) -> None:
        app = create_app(_make_config(tmp_path))
        client = app.test_client()

        assert client.post("/api/compile", json={"prompt": "   "}).status_code == 422
        assert client.post("/api/compile", json={"prompt": "x" * 4001}).status_code == 422

    def test_missing_credentials_returns_503(self, tmp_path: Path) -> None:
        app = create_app(_make_config(tmp_path, gemini_api_key=None))
        resp = app.test_client().post("/api/compile", json={"prompt": "Valid prompt"})
        assert resp.status_code == 503
        assert resp.get_json()["error"]["code"] == "AI_NOT_CONFIGURED"

    def test_invalid_gemini_json_returns_502(self, tmp_path: Path) -> None:
        app = create_app(
            _make_config(tmp_path),
            client_factory=_mock_client_factory("{not valid json"),
        )
        resp = app.test_client().post("/api/compile", json={"prompt": "Valid prompt"})
        assert resp.status_code == 502
        assert resp.get_json()["error"]["code"] == "INVALID_AI_RESPONSE"

    def test_invalid_schema_or_topology_from_gemini_returns_502(self, tmp_path: Path) -> None:
        bad_topology = _valid_scenario_dict()
        # Self-loop violates topology validation.
        bad_topology["links"].append(
            {
                "id": "self-loop",
                "source": "sensor-1",
                "target": "sensor-1",
                "medium": "wifi",
                "latencyMs": 10,
                "jitterMs": 0,
                "packetLoss": 0,
                "bandwidthKbps": 1000,
                "up": True,
            }
        )
        app = create_app(
            _make_config(tmp_path),
            client_factory=_mock_client_factory(json.dumps(bad_topology)),
        )
        resp = app.test_client().post("/api/compile", json={"prompt": "Valid prompt"})
        assert resp.status_code == 502
        assert resp.get_json()["error"]["code"] == "INVALID_AI_RESPONSE"

    def test_gemini_timeout_returns_504(self, tmp_path: Path) -> None:
        app = create_app(
            _make_config(tmp_path),
            client_factory=_mock_client_factory(TimeoutError("Request timed out")),
        )
        resp = app.test_client().post("/api/compile", json={"prompt": "Valid prompt"})
        assert resp.status_code == 504
        assert resp.get_json()["error"]["code"] == "AI_TIMEOUT"

    def test_gemini_service_failure_returns_503(self, tmp_path: Path) -> None:
        app = create_app(
            _make_config(tmp_path),
            client_factory=_mock_client_factory(RuntimeError("Upstream 500")),
        )
        resp = app.test_client().post("/api/compile", json={"prompt": "Valid prompt"})
        assert resp.status_code == 503
        assert resp.get_json()["error"]["code"] == "AI_UNAVAILABLE"


# ------------------------------------------------------------------------------
# POST /api/diagnose tests
# ------------------------------------------------------------------------------


class TestDiagnoseEndpoint:
    def _valid_diagnosis_dict(self) -> dict[str, Any]:
        return {
            "rootCauses": [
                {
                    "id": "RC-001",
                    "title": "Backhaul packet loss",
                    "description": "Observed 3 packet_loss drops on link-gw-b.",
                    "severity": "medium",
                    "evidence": ["dropsByReason.packet_loss = 3", "pdrPercent = 78.5"],
                    "affectedNodes": ["gw-1"],
                    "affectedLinks": ["link-gw-b"],
                }
            ],
            "remediationSummary": "Reduce backhaul packet loss or increase bandwidth.",
            "counterfactualPatch": {
                "nodes": [],
                "links": [
                    {
                        "id": "link-gw-b",
                        "source": "gw-1",
                        "target": "broker-1",
                        "medium": "ethernet",
                        "latencyMs": 15,
                        "jitterMs": 2,
                        "packetLoss": 0.0,
                        "bandwidthKbps": 2000,
                        "up": True,
                    }
                ],
                "faults": [],
                "removeNodeIds": [],
                "removeLinkIds": [],
                "removeFaultIds": [],
            },
        }

    def test_valid_diagnostic_response_and_empty_event_log(self, tmp_path: Path) -> None:
        diag = self._valid_diagnosis_dict()
        app = create_app(
            _make_config(tmp_path),
            client_factory=_mock_client_factory(json.dumps(diag)),
        )
        resp = app.test_client().post(
            "/api/diagnose",
            json={
                "scenario": _valid_scenario_dict(),
                "metrics": _valid_metrics_dict(),
                "eventLog": [],
            },
        )
        assert resp.status_code == 200
        body = resp.get_json()
        assert body["success"] is True
        assert body["diagnosis"]["rootCauses"][0]["id"] == "RC-001"

    def test_rejects_invalid_metrics_and_invalid_scenario(self, tmp_path: Path) -> None:
        app = create_app(_make_config(tmp_path))
        client = app.test_client()

        bad_metrics = _valid_metrics_dict()
        bad_metrics["pdrPercent"] = 150.0  # Invalid > 100
        resp_metrics = client.post(
            "/api/diagnose",
            json={
                "scenario": _valid_scenario_dict(),
                "metrics": bad_metrics,
                "eventLog": [],
            },
        )
        assert resp_metrics.status_code == 422

        bad_scenario = _valid_scenario_dict()
        bad_scenario["nodes"] = []
        resp_scen = client.post(
            "/api/diagnose",
            json={
                "scenario": bad_scenario,
                "metrics": _valid_metrics_dict(),
                "eventLog": [],
            },
        )
        assert resp_scen.status_code == 422

    def test_rejects_invalid_patch_references_and_broken_topology(
        self, tmp_path: Path
    ) -> None:
        # Case 1: Patch removes non-existent node.
        bad_ref_diag = self._valid_diagnosis_dict()
        bad_ref_diag["counterfactualPatch"]["removeNodeIds"] = ["does-not-exist"]
        app1 = create_app(
            _make_config(tmp_path),
            client_factory=_mock_client_factory(json.dumps(bad_ref_diag)),
        )
        resp1 = app1.test_client().post(
            "/api/diagnose",
            json={
                "scenario": _valid_scenario_dict(),
                "metrics": _valid_metrics_dict(),
                "eventLog": [],
            },
        )
        assert resp1.status_code == 502

        # Case 2: Patch removes bridge link, leaving sensor disconnected from broker.
        broken_topo_diag = self._valid_diagnosis_dict()
        broken_topo_diag["counterfactualPatch"]["links"] = []
        broken_topo_diag["counterfactualPatch"]["removeLinkIds"] = ["link-gw-b"]
        app2 = create_app(
            _make_config(tmp_path),
            client_factory=_mock_client_factory(json.dumps(broken_topo_diag)),
        )
        resp2 = app2.test_client().post(
            "/api/diagnose",
            json={
                "scenario": _valid_scenario_dict(),
                "metrics": _valid_metrics_dict(),
                "eventLog": [],
            },
        )
        assert resp2.status_code == 502

    def test_rejects_diagnosis_without_evidence(self, tmp_path: Path) -> None:
        no_evidence = self._valid_diagnosis_dict()
        no_evidence["rootCauses"][0]["evidence"] = []
        app = create_app(
            _make_config(tmp_path),
            client_factory=_mock_client_factory(json.dumps(no_evidence)),
        )
        resp = app.test_client().post(
            "/api/diagnose",
            json={
                "scenario": _valid_scenario_dict(),
                "metrics": _valid_metrics_dict(),
                "eventLog": [],
            },
        )
        assert resp.status_code == 502

    def test_statelessness_creates_no_persistent_files(
        self, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
    ) -> None:
        monkeypatch.chdir(tmp_path)
        diag = self._valid_diagnosis_dict()
        app = create_app(
            _make_config(tmp_path),
            client_factory=_mock_client_factory(json.dumps(diag)),
        )
        before = set(tmp_path.rglob("*"))
        resp = app.test_client().post(
            "/api/diagnose",
            json={
                "scenario": _valid_scenario_dict(),
                "metrics": _valid_metrics_dict(),
                "eventLog": [],
            },
        )
        assert resp.status_code == 200
        after = set(tmp_path.rglob("*"))
        assert before == after

