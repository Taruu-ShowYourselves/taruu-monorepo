"""Turn a colour-coded wireframe frame (blue=media, yellow=card, red=text,
grey=control, near-black=primary control) into a clean greyscale SVG
wireframe in the annotated-wireframe idiom: media as hatched dashed slabs
with an X, cards as hairline boxes, text as grey bars, controls as pills.

usage: wireframe-from-frame.py <out_dir> <frame.png>...

See docs/HOME_BENTO_STUDY.md §2.0. Run with OpenCV and numpy, e.g.
  uv run --no-project --with numpy --with opencv-python-headless python -I \
    apps/web/scripts/design/wireframe-from-frame.py docs/home-bento/wires crops/*.png
"""
import json
import sys
from pathlib import Path

import cv2
import numpy as np

SCALE = 2  # output resolution multiplier

# OpenCV HSV: H in [0,180). Bands are wide on purpose - the frames are
# phone-camera captures with chroma noise, not screen grabs.
ROLES = {
    "media": lambda h, s, v: (h >= 95) & (h <= 125) & (s >= 70) & (v >= 70),
    "card": lambda h, s, v: (h >= 15) & (h <= 35) & (s >= 110) & (v >= 120),
    "text": lambda h, s, v: ((h <= 8) | (h >= 165)) & (s >= 90) & (v >= 70),
    "control": lambda h, s, v: (s <= 40) & (v >= 95) & (v <= 185),
    "primary": lambda h, s, v: (s <= 50) & (v <= 90),
}


def masks_of(bgr: np.ndarray) -> dict[str, np.ndarray]:
    hsv = cv2.cvtColor(cv2.medianBlur(bgr, 3), cv2.COLOR_BGR2HSV)
    h, s, v = (hsv[..., i].astype(np.int16) for i in range(3))
    out = {}
    for role, test in ROLES.items():
        m = test(h, s, v).astype(np.uint8) * 255
        k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5))
        m = cv2.morphologyEx(m, cv2.MORPH_OPEN, k)
        m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, k)
        out[role] = m
    # media and cards are slabs: the lines, labels and text drawn on top of
    # them belong to the slab, so fill their holes.
    for role in ("media", "card"):
        out[role] = filled(out[role])
    return out


def filled(mask: np.ndarray) -> np.ndarray:
    contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    out = np.zeros_like(mask)
    cv2.drawContours(out, contours, -1, 255, thickness=cv2.FILLED)
    return out


def smooth_paths(mask: np.ndarray, min_area: float, eps: float) -> list[str]:
    big = cv2.resize(mask, None, fx=SCALE, fy=SCALE, interpolation=cv2.INTER_LINEAR)
    big = cv2.GaussianBlur(big, (0, 0), 1.6 * SCALE)
    _, big = cv2.threshold(big, 127, 255, cv2.THRESH_BINARY)
    contours, _ = cv2.findContours(big, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    paths = []
    for c in contours:
        if cv2.contourArea(c) < min_area * SCALE * SCALE:
            continue
        poly = cv2.approxPolyDP(c, eps * SCALE, True).reshape(-1, 2)
        paths.append("M" + " L".join(f"{x},{y}" for x, y in poly) + " Z")
    return paths


def boxes(mask: np.ndarray, min_area: int) -> list[tuple[int, int, int, int]]:
    n, _, stats, _ = cv2.connectedComponentsWithStats(mask)
    return [
        tuple(int(v) * SCALE for v in stats[i, :4])
        for i in range(1, n)
        if stats[i, cv2.CC_STAT_AREA] >= min_area
    ]


def svg_of(bgr: np.ndarray, name: str) -> tuple[str, dict]:
    m = masks_of(bgr)
    H, W = (d * SCALE for d in bgr.shape[:2])
    media = smooth_paths(m["media"], 900, 2.0)
    cards = smooth_paths(m["card"], 900, 2.0)
    # text/control/primary sitting inside nothing still print; tiny specks are noise
    text = boxes(m["text"], 60)
    controls = boxes(m["control"], 220)
    primary = boxes(m["primary"], 220)

    defs, body = [], []
    for i, d in enumerate(media):
        defs.append(f'<clipPath id="m{i}"><path d="{d}"/></clipPath>')
        x, y, w, h = cv2.boundingRect(
            np.array([[float(t) for t in p.split(",")] for p in d[1:-2].split(" L")], dtype=np.float32)
        )
        body.append(
            f'<g clip-path="url(#m{i})"><path d="{d}" class="media"/>'
            f'<path d="M{x},{y} L{x + w},{y + h} M{x + w},{y} L{x},{y + h}" class="x"/></g>'
            f'<path d="{d}" class="media-edge"/>'
        )
    body += [f'<path d="{d}" class="card"/>' for d in cards]
    body += [
        f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{h / 2:.1f}" class="control"/>'
        for x, y, w, h in controls
    ]
    body += [
        f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{min(h / 2, 8 * SCALE):.1f}" class="text"/>'
        for x, y, w, h in text
    ]
    body += [
        f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{h / 2:.1f}" class="primary"/>'
        for x, y, w, h in primary
    ]
    style = f"""
    .page {{ fill: #fff; stroke: #1a1a1a; stroke-width: {1.5 * SCALE}; }}
    .media {{ fill: #f0f0f0; }}
    .x {{ stroke: #c8c8c8; stroke-width: {1 * SCALE}; fill: none; }}
    .media-edge {{ fill: none; stroke: #8f8f8f; stroke-width: {1.2 * SCALE}; stroke-dasharray: {4 * SCALE} {3 * SCALE}; }}
    .card {{ fill: #fff; stroke: #1a1a1a; stroke-width: {1.5 * SCALE}; }}
    .control {{ fill: #fff; stroke: #1a1a1a; stroke-width: {1.3 * SCALE}; }}
    .text {{ fill: #d4d4d4; }}
    .primary {{ fill: #1a1a1a; }}
    """
    svg = (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}">'
        f"<title>{name}</title><style>{style}</style><defs>{''.join(defs)}</defs>"
        f'<rect x="0" y="0" width="{W}" height="{H}" rx="{14 * SCALE}" class="page"/>'
        f"{''.join(body)}</svg>"
    )
    census = {
        "size": [W // SCALE, H // SCALE],
        "media": len(media),
        "cards": len(cards),
        "text": len(text),
        "controls": len(controls),
        "primary": len(primary),
        "share": {r: round(float((v > 0).mean()), 3) for r, v in m.items()},
    }
    return svg, census


def main() -> None:
    out = Path(sys.argv[1])
    out.mkdir(parents=True, exist_ok=True)
    report = {}
    for p in map(Path, sys.argv[2:]):
        name = p.name.split(".")[0]
        svg, census = svg_of(cv2.imread(str(p)), name)
        (out / f"{name}.svg").write_text(svg)
        report[name] = census
        print(name, census)
    (out / "census.json").write_text(json.dumps(report, indent=1))


if __name__ == "__main__":
    main()
