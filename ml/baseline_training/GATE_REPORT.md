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
