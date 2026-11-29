"""
crack_cnn_gated - crack_cnn with a scene gate: crack alarms are dropped when the frame looks like
soil, machinery, a material pile or an unrelated scene (models/element_rf, element_model.py).

Why: crack_cnn (trained on SDNET concrete) raised false alarms on about 10.6% of real site photos without
cracks, mostly bare ground and equipment. On 549 such photos the gate cut that to 5.1% (out-of-fold) while
still catching 2 of the 3 labelled concrete cracks (training/GATE_REPORT.md). Only 3 concrete cracks exist in
that data, so the "no real crack lost" part is weak evidence. A fissure in bare soil is deliberately NOT
reported: this is a concrete-crack model.

Try it without activating it:   POST /v1/defects?backend=crack_cnn_gated
Activate it (cracks only):      BACKEND_DEFECTS=crack_cnn_gated   or   models/active.json {"defects": "crack_cnn_gated"}
Each response carries a "gate" block (predicted element, confidence, whether findings were suppressed) so a
suppressed alarm is never silent.
"""

import json
from typing import Optional

import crack_model
import element_model
import pipeline
import registry
from plugins import crack_cnn


def defects(data: bytes, min_violation: str, conf: float) -> dict:
    img = pipeline.decode_image(data)
    findings = sorted(crack_cnn.findings_for(img, min_violation), key=lambda f: f.score, reverse=True)
    non_concrete, element, prob = element_model.is_non_concrete(img)
    suppressed = bool(non_concrete and findings)
    kept = [] if non_concrete else findings
    h, w = img.shape[:2]
    return {"backend": "crack_cnn_gated", "image_size": [w, h], "findings": [f.to_dict() for f in kept],
            "coverage": pipeline._coverage(kept, w, h),
            "gate": {"predicted_element": element, "confidence": round(prob, 3), "non_concrete": non_concrete,
                     "suppressed_findings": len(findings) if suppressed else 0}}


def _available() -> bool:
    return crack_model.is_available() and element_model.is_available()


def _info() -> dict:
    meta = element_model.metadata()
    base = crack_cnn._info()
    return {**base, "gate_weights_sha256": registry.file_sha256(element_model.WEIGHTS),
            "gate_validation": meta.get("validation"), "gate_result": meta.get("gate_result"),
            "gate_limits": meta.get("limits")}


BACKEND = registry.Backend(
    name="crack_cnn_gated",
    version="1.0.0",
    tasks={"defects": defects},
    available=_available,
    info=_info,
    reliability="unvalidated",  # gate measured on one site's photos with only 3 labelled concrete cracks
)
