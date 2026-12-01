"""
element_model.py - coarse "what is in this photo" classifier used to GATE other detectors.

A RandomForest (models/element_rf.joblib) over colour/texture features predicts one of the site element
classes (EARTHWORK, EQUIPMENT, MATERIAL, OTHER, PIPELINE, CHANNEL, RC_WALL, BOUNDARY_WALL, SLAB, COLUMN,
ROOF_CLADDING, PLASTER_FINISH). It is a weak baseline (about 48% accuracy over 14 classes, see
models/element_rf.json) and is only trusted for one decision: "is this a non-concrete scene?" - used by the
crack_cnn_gated backend to suppress crack alarms on soil, machinery and material piles.

The feature vector is IDENTICAL to training/feats (HSV histogram, LBP, HOG, edges, colour grid). Changing it
requires retraining the model.
"""

from __future__ import annotations

import json
import threading
from pathlib import Path
from typing import Tuple

import cv2
import numpy as np

HERE = Path(__file__).parent
WEIGHTS = HERE / "models" / "element_rf.joblib"
META = HERE / "models" / "element_rf.json"
NON_CONCRETE = frozenset({"EARTHWORK", "EQUIPMENT", "MATERIAL", "OTHER"})
GATE_WEIGHTS = HERE / "models" / "concrete_gate.joblib"
GATE_THRESHOLD = 0.5  # suppress when P(concrete scene) < this; 0.5 chosen on out-of-fold data, see GATE_REPORT.md

_lock = threading.Lock()
_model = None
_gate = None


def is_available() -> bool:
    if not WEIGHTS.is_file():
        return False
    try:
        import joblib  # noqa: F401
        import skimage  # noqa: F401
        import sklearn  # noqa: F401
    except ImportError:
        return False
    return True


def features(img: np.ndarray) -> np.ndarray:
    """Feature vector of one BGR frame (same recipe as the training script)."""
    from skimage.feature import hog, local_binary_pattern

    im = cv2.resize(img, (224, 224))
    hsv = cv2.cvtColor(im, cv2.COLOR_BGR2HSV)
    g = cv2.cvtColor(im, cv2.COLOR_BGR2GRAY)
    f = []
    f += list(cv2.calcHist([hsv], [0, 1, 2], None, [8, 4, 4], [0, 180, 0, 256, 0, 256]).flatten() / (224 * 224))
    lbp = local_binary_pattern(g, 8, 1, "uniform")
    f += list(np.histogram(lbp, bins=10, range=(0, 10))[0] / g.size)
    f += list(hog(cv2.resize(g, (64, 64)), orientations=8, pixels_per_cell=(16, 16), cells_per_block=(1, 1)))
    e = cv2.Canny(g, 80, 160)
    f += [e.mean() / 255, cv2.Laplacian(g, cv2.CV_64F).var() / 1000]
    for ch in cv2.split(hsv) + cv2.split(im):
        f += [ch.mean() / 255, ch.std() / 255]
    f += list(cv2.resize(im, (4, 4)).astype(float).flatten() / 255)
    return np.array(f, dtype=np.float32)


def _get():
    global _model
    with _lock:
        if _model is None:
            import joblib
            _model = joblib.load(WEIGHTS)["model"]
        return _model


def predict(img: np.ndarray) -> Tuple[str, float]:
    """(element class, probability of that class) for one BGR frame."""
    m = _get()
    p = m.predict_proba([features(img)])[0]
    i = int(np.argmax(p))
    return str(m.classes_[i]), float(p[i])


def _get_gate():
    global _gate
    with _lock:
        if _gate is None:
            import joblib
            _gate = joblib.load(GATE_WEIGHTS)["model"]
        return _gate


def p_concrete(img: np.ndarray) -> float:
    """Probability that the frame shows a concrete/structure scene (binary model, models/concrete_gate.joblib)."""
    g = _get_gate()
    p = g.predict_proba([features(img)])[0]
    return float(p[list(g.classes_).index(1)])


def is_non_concrete(img: np.ndarray) -> Tuple[bool, str, float]:
    element, prob = predict(img)
    return element in NON_CONCRETE, element, prob


def assess(img: np.ndarray) -> dict:
    """Scene assessment used by the crack gate. Uses the binary concrete model when its weights exist
    (rule "binary"), otherwise falls back to the 14-class element rule (rule "element")."""
    element, prob = predict(img)
    out = {"predicted_element": element, "element_confidence": prob, "p_concrete": None, "rule": "element",
           "non_concrete": element in NON_CONCRETE}
    if GATE_WEIGHTS.is_file():
        pc = p_concrete(img)
        out.update(p_concrete=pc, rule="binary", non_concrete=pc < GATE_THRESHOLD)
    return out


def metadata() -> dict:
    return json.loads(META.read_text(encoding="utf-8")) if META.is_file() else {}
