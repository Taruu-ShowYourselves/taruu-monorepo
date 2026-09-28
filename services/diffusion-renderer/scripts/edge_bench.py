"""The frame's edge (docs/REAL_TIME_DIFFUSION_UI.md §12, bench28).

Every material paints a sheet's edge along a frame's border. Loads the model
once, paints a bare three-layer guide under the row's prompt and under prompt
variants, settles each, and prints how much darker the border band is than the
interior (mean luminance, 0-255), per variant and control, so a term or a
control that flattens the edge can be read off.

    uv run python scripts/edge_bench.py --out /tmp/bench28 [--style letterpress]
"""

from __future__ import annotations

import argparse
import json
import pathlib

import numpy as np
from PIL import Image

from diffusion_renderer.config import RendererConfig
from diffusion_renderer.inks import Inks, planes_of, settle
from diffusion_renderer.pipeline import GuideRenderer
from diffusion_renderer.surfaces import SURFACE_BY_ID

FRAME = (1024, 512)
INKS = Inks(paper=(253, 253, 252), ink=(25, 24, 22), red=(224, 48, 30))
# The border band read, and the interior it is read against, in latent cells of 8 px.
BAND_CELLS = 2
INTERIOR_CELLS = 8
VARIANTS = {
    "row": None,
    "seamless": ", seamless tileable texture, even lighting, no vignette, no border",
    "continues": ", the paper continues beyond the frame in every direction, cropped from a larger sheet",
    "flat": ", perfectly flat, evenly lit, uniform, no shading at the edges",
}
CONTROLS = (2.0, 1.0, 0.0)


def luminance(image: Image.Image) -> np.ndarray:
    return np.asarray(image.convert("L"), np.float32)


def edge_drop(image: Image.Image) -> dict[str, float]:
    lum = luminance(image)
    band = BAND_CELLS * 8
    inner = INTERIOR_CELLS * 8
    interior = lum[inner:-inner, inner:-inner].mean()
    edges = {
        "top": lum[:band, :].mean(),
        "bottom": lum[-band:, :].mean(),
        "left": lum[:, :band].mean(),
        "right": lum[:, -band:].mean(),
    }
    return {
        "interior": round(float(interior), 1),
        **{side: round(float(interior - value), 1) for side, value in edges.items()},
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--style", default="letterpress")
    parser.add_argument("--out", required=True)
    args = parser.parse_args()
    out = pathlib.Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    surface = SURFACE_BY_ID[args.style]
    renderer = GuideRenderer(RendererConfig.from_env())
    planes = planes_of(Image.new("RGB", FRAME, (255, 255, 255)))
    rows = []
    for name, suffix in VARIANTS.items():
        prompt = surface.prompt + (suffix or "")
        for control in CONTROLS:
            frame = renderer.render_glyphs(
                planes, control, 0.0, prompt, surface.glyph_gain, surface.red_gain, INKS
            )
            shown = settle(frame.image, planes.bare, INKS.paper)
            shown.save(out / f"{args.style}-{name}-c{control}.png")
            rows.append({"variant": name, "control": control, **edge_drop(shown)})
    print(json.dumps({"style": args.style, "rows": rows}, indent=1))


if __name__ == "__main__":
    main()
