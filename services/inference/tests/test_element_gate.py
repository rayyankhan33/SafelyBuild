"""Tests for element_model and the crack_cnn_gated backend (scene gate for crack alarms)."""
import io
import pathlib
import sys

import cv2
import numpy as np
import pytest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))

import element_model  # noqa: E402
import pipeline  # noqa: E402
import registry  # noqa: E402

needs_gate = pytest.mark.skipif(not element_model.is_available(), reason="models/element_rf.joblib or scikit-image missing")


def png(img):
    ok, buf = cv2.imencode(".png", img)
    assert ok
    return buf.tobytes()


def frame():
    rng = np.random.default_rng(0)
    return (rng.random((240, 320, 3)) * 255).astype(np.uint8)


@needs_gate
def test_feature_vector_matches_trained_model():
    f = element_model.features(frame())
    assert f.shape == (element_model._get().n_features_in_,)
    assert np.isfinite(f).all()


@needs_gate
def test_predict_returns_known_class_and_probability():
    element, prob = element_model.predict(frame())
    assert element in element_model.metadata()["classes"]
    assert 0.0 < prob <= 1.0


@needs_gate
def test_non_concrete_set_is_the_documented_one():
    assert element_model.NON_CONCRETE == {"EARTHWORK", "EQUIPMENT", "MATERIAL", "OTHER"}


def _gated(monkeypatch, non_concrete, n_findings):
    from plugins import crack_cnn, crack_cnn_gated

    def fake_findings(img, min_violation):
        return [pipeline.DefectFinding("concrete_crack", 0.9, "High", True, [0, 0, 10, 10], 0.9, "crack_cnn")
                for _ in range(n_findings)]

    monkeypatch.setattr(crack_cnn, "findings_for", fake_findings)
    monkeypatch.setattr(element_model, "assess", lambda img: {
        "predicted_element": "EARTHWORK" if non_concrete else "RC_WALL", "element_confidence": 0.8,
        "p_concrete": 0.2 if non_concrete else 0.8, "rule": "binary", "non_concrete": non_concrete})
    return crack_cnn_gated.defects(png(frame()), "Medium", 0.15)


def test_gate_suppresses_findings_on_non_concrete_scene(monkeypatch):
    out = _gated(monkeypatch, True, 2)
    assert out["findings"] == []
    assert out["gate"]["suppressed_findings"] == 2 and out["gate"]["non_concrete"] is True
    assert out["backend"] == "crack_cnn_gated"


def test_gate_keeps_findings_on_concrete_scene(monkeypatch):
    out = _gated(monkeypatch, False, 2)
    assert len(out["findings"]) == 2
    assert out["gate"]["suppressed_findings"] == 0


def test_gate_with_no_findings_reports_zero_suppressed(monkeypatch):
    out = _gated(monkeypatch, True, 0)
    assert out["findings"] == [] and out["gate"]["suppressed_findings"] == 0


def test_backend_registered_as_defects_plugin():
    registry.reload()
    names = {b["name"]: b for b in registry.describe()["backends"]}
    assert "crack_cnn_gated" in names
    assert names["crack_cnn_gated"]["tasks"] == ["defects"]
    assert names["crack_cnn_gated"]["source"] == "plugin"
    assert names["crack_cnn_gated"]["reliability"] == "unvalidated"


def test_gated_backend_is_not_active_by_default():
    assert registry.configured("defects") != "crack_cnn_gated"


@needs_gate
def test_binary_gate_weights_load_and_score_in_unit_interval():
    if not element_model.GATE_WEIGHTS.is_file():
        pytest.skip("models/concrete_gate.joblib missing")
    p = element_model.p_concrete(frame())
    assert 0.0 <= p <= 1.0
    a = element_model.assess(frame())
    assert a["rule"] == "binary" and a["non_concrete"] == (a["p_concrete"] < element_model.GATE_THRESHOLD)


@needs_gate
def test_assess_falls_back_to_element_rule_without_binary_weights(monkeypatch, tmp_path):
    monkeypatch.setattr(element_model, "GATE_WEIGHTS", tmp_path / "missing.joblib")
    a = element_model.assess(frame())
    assert a["rule"] == "element" and a["p_concrete"] is None
    assert a["non_concrete"] == (a["predicted_element"] in element_model.NON_CONCRETE)


def test_gate_block_reports_rule_and_threshold(monkeypatch):
    out = _gated(monkeypatch, True, 1)
    assert out["gate"]["rule"] == "binary" and out["gate"]["threshold"] == element_model.GATE_THRESHOLD
    assert out["gate"]["p_concrete"] == 0.2
