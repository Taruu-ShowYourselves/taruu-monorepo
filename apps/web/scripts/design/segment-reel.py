"""Split a screen-recording reel into stable holds and save one representative frame per hold.

usage: segment-reel.py <frames_dir> <out_dir>

Frames first: ffmpeg -i reel.mp4 <frames_dir>/f%03d.png. See docs/HOME_BENTO_STUDY.md §2.0.
"""
import json
import sys
from pathlib import Path

import cv2
import numpy as np

frames_dir, out_dir = Path(sys.argv[1]), Path(sys.argv[2])
out_dir.mkdir(parents=True, exist_ok=True)

paths = sorted(frames_dir.glob("f*.png"))
small = [cv2.resize(cv2.imread(str(p), cv2.IMREAD_GRAYSCALE), (135, 240)).astype(np.float32) for p in paths]
diffs = [0.0] + [float(np.mean(np.abs(a - b))) for a, b in zip(small[1:], small[:-1])]

# a cut is a frame whose difference to its predecessor stands out from the running noise
CUT = float(np.percentile(diffs, 90))
segments, start = [], 0
for i, d in enumerate(diffs[1:], start=1):
    if d > CUT:
        segments.append((start, i - 1))
        start = i
segments.append((start, len(paths) - 1))

holds = []
for a, b in segments:
    if b - a < 2:
        continue
    mid = (a + b) // 2
    name = f"hold_{a:03d}-{b:03d}.png"
    cv2.imwrite(str(out_dir / name), cv2.imread(str(paths[mid])))
    holds.append({"from": a, "to": b, "frame": paths[mid].name, "file": name})

(out_dir / "holds.json").write_text(json.dumps({"cut": CUT, "diffs": diffs, "holds": holds}, indent=1))
print(f"cut={CUT:.2f} holds={len(holds)}")
for h in holds:
    print(h["from"], h["to"], h["frame"])
