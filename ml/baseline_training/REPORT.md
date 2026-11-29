# Baseline training report (SafelyBuild, labels = annotations_v7)
Classical features (HSV histogram, LBP texture, HOG, edges, colour grid) + scikit-learn models.
5-fold cross-validation grouped by capture date (41 groups) so near-duplicate photos from one day never sit in both train and test.
Only non-excluded photos (570; 553 with element classes of >=8 examples). "reviewed" = rows you checked by hand.

| task | photos | majority-class baseline | best model | accuracy | macro-F1 | acc on reviewed rows |
|---|---|---|---|---|---|---|
| element (12 classes) | 553 | 36% (EARTHWORK) | random forest | 54.8% | 0.43 | 52.8% |
| EARTHWORK stage (excavation/graded/none) | 197 | 51% | extra trees | 66.0% | 0.52 | 61.5% |
| CHANNEL stage (rebar/poured) | 35 | 57% | logreg | 80.0% | 0.78 | 78.8% |
| RC_WALL stage (formwork/finished) | 40 | 55% | random forest | 87.5% | 0.87 | 87.5% |
| ROOF_CLADDING stage (cladding/finished) | 52 | 81% | extra trees | 80.8% | 0.45 | 80.8% |
| BOUNDARY_WALL stage | 18 | - | skipped (all `finished`, one class) | | | |

Element recall (random forest): ROOF_CLADDING 76%, CHANNEL 71%, EARTHWORK 70%, PIPELINE 54%, SLAB 50%, EQUIPMENT 43%, RC_WALL 43%, PLASTER_FINISH 36%, BOUNDARY_WALL 22%, COLUMN 20%, MATERIAL 18%, OTHER 12%.
Classes with <8 photos (STEEL_FRAME 7, CHAMBER 6, FOOTING 4) were not trained.

Caveats: ROOF_CLADDING stage is no better than always predicting `cladding` (81%). Small classes and hand-built features cap accuracy; this is a baseline, not a deployable model.
Files: ckpt/final_*.joblib (models), ckpt/features.pkl (cached features), ckpt/*_fold*.pkl (per-fold checkpoints), results.json, element_cv_predictions.csv, train_torch.py (per-epoch checkpoints, for your machine).
