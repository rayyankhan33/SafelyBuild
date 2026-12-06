# Baseline training report (SafelyBuild, labels = annotations_v9)

Classical features (HSV histogram, LBP texture, HOG, edges, colour grid) + scikit-learn models.
5-fold cross-validation grouped by capture date (41 groups) so near-duplicate photos from one day never sit in both train and test.
Labels: 631 photos/video frames, all reviewed by hand; 72 excluded as unusable, leaving 559 (552 with element classes of >= 8 examples).
v9 = v7 + review of the remaining 166 rows (annotations_v7_remaining) + formwork check (A-197, B-250 moved to BOUNDARY_WALL).
These are **development** numbers (no unseen test set yet); expect differences of a few points between label versions as noise.

| task | photos | majority baseline | best model | accuracy | macro-F1 |
|---|---|---|---|---|---|
| element (14 classes) | 552 | 32.2% (EARTHWORK) | random forest | 48.0% | 0.34 |
| EARTHWORK stage (excavation/graded/none) | 178 | 48.3% | extra trees | 64.0% | 0.51 |
| CHANNEL stage (rebar/poured) | 35 | 57.1% | logreg | 80.0% | 0.78 |
| RC_WALL stage (formwork/finished) | 34 | 52.9% | random forest | 85.3% | 0.85 |
| ROOF_CLADDING stage (cladding/finished) | 53 | 79.2% | extra trees | 79.2% | 0.44 |
| BOUNDARY_WALL stage (formwork/finished) | 26 | 69.2% | random forest | 84.6% | 0.83 |

Element recall (random forest): ROOF_CLADDING 71%, CHANNEL 67%, EARTHWORK 62%, SLAB 62%, PIPELINE 58%, EQUIPMENT 41%, PLASTER_FINISH 36%, RC_WALL 31%, BOUNDARY_WALL 26%, COLUMN 20%, MATERIAL 11%, OTHER 6%, FOOTING 8%, CHAMBER 0%.
STEEL_FRAME (7) and BEAM (0) were not trained (< 8 photos).

History of the headline element accuracy: v7 54.8% (12 classes, majority 35.6%), v8 50.0%, v9 48.0% (14 classes, majority 32.2%). The drop mostly reflects FOOTING and CHAMBER now reaching 8 photos (the model gets them almost always wrong) and relabelled wall formwork; against the majority baseline the model is about 16-19 points ahead throughout.

Caveats: the ROOF_CLADDING stage model equals the majority baseline (no skill shown). BOUNDARY_WALL stage rests on 26 photos. Small classes and hand-built features cap accuracy; this is a baseline, not a deployable model.
Reproduce: `python train.py` (needs the cached features from `feats.py` and the label file in `labels/`); per-fold checkpoints are reused if present, so delete `ckpt/*fold*.pkl` after changing labels. `train_torch.py` fine-tunes MobileNetV3 with per-epoch checkpoints and resume (GPU machine).
Files: models/final_*.joblib, results.json, element_cv_predictions.csv, gate_eval.py, gate_eval_table.csv, GATE_REPORT.md.
