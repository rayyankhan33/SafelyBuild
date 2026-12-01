# Gating crack_cnn with the element classifier (labels = annotations_v9)

Rule: ignore crack_cnn when the predicted element is EARTHWORK, EQUIPMENT, MATERIAL or OTHER (not concrete).
Data: 538 labelled photos without concrete cracks + 3 labelled concrete cracks (B-175, B-294, B-298). B-021, a fissure in bare soil, is excluded because crack_cnn is a concrete model. 10 photos had no stored crack_cnn output and are left out.
Element predictions are out-of-fold (date-grouped 5-fold CV), so the numbers are not trained-on.

| | false alarms (of 538) | concrete cracks caught (of 3) |
|---|---|---|
| crack_cnn alone | 55 (10.2%) | 2 |
| + gate, predicted element | 31 (5.8%) | 2 |
| + gate, true element (upper bound) | 22 (4.1%) | 2 |

Earlier label versions: v7 10.6% -> 5.1%, v8 10.2% -> 5.2%. B-294 is missed by crack_cnn itself. With only 3 concrete cracks "no cracks lost" is weak evidence. Reproduce: `python gate_eval.py` (writes gate_eval_table.csv).

## Binary "concrete scene?" gate (used by crack_cnn_gated 1.1.0)
The 14-class element model is far harder than the one decision the gate needs, so a binary extra-trees model (concrete scene vs EARTHWORK/EQUIPMENT/MATERIAL/OTHER) was trained on the same features (`step12_binary_gate_and_pooled_stage.py`).
Date-grouped 5-fold CV, 3 seeds: accuracy 73.7% (majority 50.8%), AUC 0.82 (logreg 72.2%/0.77, random forest 72.3%/0.82).
Alarm suppressed when P(concrete) < threshold; 538 non-crack photos, crack_cnn alone raises 55 false alarms (10.2%):

| threshold | false alarms | flagged real cracks kept |
|---|---|---|
| 0.4 | 32 (5.9%) | 2 of 2 |
| **0.5 (used)** | **29 (5.4%)** | 2 of 2 |
| 0.6 | 16 (3.0%) | 2 of 2 |
| 0.7 | 8 (1.5%) | 1 of 2 |

0.5 was chosen as the conservative setting: 0.6 meets a < 5% target but sits next to the setting where a real crack is lost, and both choices rest on only 2 cracks that crack_cnn flags (B-294 is missed by crack_cnn itself). The success criterion SC-10 (< 5%) is therefore **not yet met** at 0.5; re-test on an unseen set before changing the threshold.
Not adopted: a single pooled stage model across elements (with allowed stages enforced) did not beat the per-element models (RC_WALL 80% vs 85%, BOUNDARY_WALL 47-57% vs 85%, CHANNEL 59-66% vs 80%); merged-class element models (12 classes 51.7%, 10 classes 57.3%) are easier but lose distinctions the app needs. Details in `step12_results.json`.
