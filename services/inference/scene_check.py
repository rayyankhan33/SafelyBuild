"""
scene_check.py - run the element classifier and the concrete gate on a folder of photos (demo tool).

    cd services/inference
    python scene_check.py "E:/Downloads/SafelyBuild_demo_photos"            # a folder (searched recursively)
    python scene_check.py photo1.jpg photo2.jpg                              # or single files
    python scene_check.py "E:/Downloads/SafelyBuild_demo_photos" --csv out.csv

For every photo it prints:
  element       what the 14-class site-element model thinks the photo shows (about 48% accurate overall)
  conf          how sure it is of that one class (0-1)
  P(concrete)   the binary "is this a concrete scene?" score used by the crack gate
  crack gate    "pass" = crack alarms allowed (P(concrete) >= 0.5), "suppress" = crack alarms dropped
  app type      which of the app's five element types (footing/column/beam/slab/masonry_wall) the class
                corresponds to, or "-" when the Gilgit class has no counterpart (most of them)

Read-only. Nothing is written to the database and nothing becomes evidence.
"""
from __future__ import annotations

import argparse
import csv
import sys
from pathlib import Path

import cv2
import numpy as np

import element_model

EXTS = {".jpg", ".jpeg", ".png", ".webp", ".bmp"}

# The app has five element types; the Gilgit labels have fourteen. Only these labels correspond directly.
# Everything else (earthwork, channel, RC wall, boundary wall, roof cladding, pipeline ...) has no slot in the
# app's fixed vocabulary - see docs/ for the planned fix. Shown honestly as "-".
APP_TYPE = {"COLUMN": "column", "SLAB": "slab"}


def collect(paths):
    files = []
    for p in map(Path, paths):
        if p.is_dir():
            files += sorted(f for f in p.rglob("*") if f.suffix.lower() in EXTS)
        elif p.suffix.lower() in EXTS:
            files.append(p)
    return files


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("paths", nargs="+", help="image files or folders")
    ap.add_argument("--csv", help="also write the table to this CSV file")
    args = ap.parse_args(argv)

    if not element_model.is_available():
        sys.exit("element model weights not found (models/element_rf.joblib)")
    meta = element_model.metadata()
    files = collect(args.paths)
    if not files:
        sys.exit("no images found")

    rows = []
    for f in files:
        data = np.fromfile(str(f), dtype=np.uint8)          # works with Windows paths that contain spaces
        img = cv2.imdecode(data, cv2.IMREAD_COLOR)
        if img is None:
            print(f"skip (unreadable): {f.name}")
            continue
        r = element_model.assess(img)
        pc = r["p_concrete"]
        rows.append({
            "photo": f.name,
            "element": r["predicted_element"],
            "conf": round(float(r["element_confidence"]), 2),
            "p_concrete": "-" if pc is None else round(float(pc), 2),
            "crack_gate": "suppress" if r["non_concrete"] else "pass",
            "app_type": APP_TYPE.get(r["predicted_element"], "-"),
        })

    w = max(len(r["photo"]) for r in rows)
    print(f"\n{'photo'.ljust(w)}  {'element':<14} {'conf':>5}  {'P(concrete)':>11}  {'crack gate':<9}  app type")
    print("-" * (w + 60))
    for r in rows:
        print(f"{r['photo'].ljust(w)}  {r['element']:<14} {r['conf']:>5}  {str(r['p_concrete']):>11}  {r['crack_gate']:<9}  {r['app_type']}")
    n_sup = sum(r["crack_gate"] == "suppress" for r in rows)
    print(f"\n{len(rows)} photos; crack alarms would be suppressed on {n_sup} (not a concrete scene).")
    acc = meta.get("accuracy") or meta.get("cv_accuracy")
    print("Model: 14-class RandomForest on colour/texture features"
          + (f", cross-validated accuracy {acc}" if acc else ", about 48% cross-validated accuracy")
          + ". Weak baseline: used only to decide 'is this a concrete scene?'.")

    if args.csv:
        with open(args.csv, "w", newline="", encoding="utf-8") as fh:
            wr = csv.DictWriter(fh, fieldnames=list(rows[0]))
            wr.writeheader()
            wr.writerows(rows)
        print(f"wrote {args.csv}")


if __name__ == "__main__":
    main()
