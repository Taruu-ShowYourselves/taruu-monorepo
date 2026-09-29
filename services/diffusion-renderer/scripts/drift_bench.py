"""The drift's phase step (docs/REAL_TIME_DIFFUSION_UI.md §13.4, bench31).

A look drifts by repainting the visible frames at a newer noise phase, each
crossfaded over its predecessor. How far may the phase step before two
successive prints of one sheet differ by more than the paper's own grain -
before the drift reads as a cut? One sheet, a headline at the floor on bare
paper, printed at phase 0 and again one step on for each step of a ladder,
settled; prints the mean |Δ| luminance of each step against the phase-0
print over the bare paper and over the headline, beside the phase-0 paper's
own grain (mean |L - L blurred over a latent cell|).

    uv run python scripts/drift_bench.py --out /tmp/bench31 [--style riso-look]
"""

from __future__ import annotations

import argparse
import json
import pathlib

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

from diffusion_renderer.config import RendererConfig
from diffusion_renderer.inks import Inks, planes_of, settle
from diffusion_renderer.pipeline import GuideRenderer
from diffusion_renderer.surfaces import SURFACE_BY_ID

FONT = pathlib.Path(__file__).resolve().parents[3] / "packages/design-tokens/fonts/Heebo[wght].ttf"
WEIGHT = 800
INK = 32
HEADLINE = "הקול שלך נספר"
FRAME = (1024, 512)
# The site's press palette (packages/design-tokens/src/press.ts): paper, ink, red.
INKS = Inks(paper=(253, 253, 252), ink=(25, 24, 22), red=(224, 48, 30))
# The wire values (apps/real-time-diffusion-ui-poc/src/paint/contract.ts).
GLYPH_INK, WHITE = (0, 255, 255), (255, 255, 255)
# Steps of the loop, turns: from a hundredth to a quarter.
STEPS = (1 / 128, 1 / 96, 1 / 64, 1 / 48, 1 / 32, 1 / 24, 1 / 16, 1 / 12, 1 / 8, 1 / 4)
# The latent grid: a cell's side in model px, the grain's own scale.
CELL = 8

Box = tuple[int, int, int, int]


def face(size_px: int) -> ImageFont.FreeTypeFont:
    font = ImageFont.truetype(str(FONT), size_px)
    font.set_variation_by_axes([WEIGHT])
    return font


def ink_ratio() -> float:
    probe = 200
    box = face(probe).getbbox("אבגדהוזחטיכלמנסעפצקרשת")
    return (box[3] - box[1]) / probe


def guide() -> tuple[Image.Image, dict[str, Box]]:
    image = Image.new("RGB", FRAME, WHITE)
    draw = ImageDraw.Draw(image)
    font = face(round(INK / ink_ratio()))
    box = draw.textbbox((0, 0), HEADLINE, font=font)
    width, height = box[2] - box[0], box[3] - box[1]
    headline = (48, 48, 48 + width, 48 + height)
    draw.text((48 - box[0], 48 - box[1]), HEADLINE, font=font, fill=GLYPH_INK)
    bare = (48, headline[3] + 64, FRAME[0] - 48, FRAME[1] - 48)
    return image, {"headline": headline, "bare": bare}


def luminance(frame: Image.Image) -> np.ndarray:
    return np.asarray(frame.convert("L"), np.float32)


def within(field: np.ndarray, box: Box) -> np.ndarray:
    return field[box[1] : box[3], box[0] : box[2]]


def grain(frame: Image.Image, box: Box) -> float:
    """The paper's own texture: mean |L - L blurred over a cell| on the bare paper."""
    sharp = luminance(frame)
    soft = luminance(frame.filter(ImageFilter.BoxBlur(CELL / 2)))
    return float(np.abs(within(sharp, box) - within(soft, box)).mean())


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--style", default="letterpress")
    parser.add_argument("--out", required=True)
    parser.add_argument("--steps", type=float, nargs="+", default=STEPS)
    args = parser.parse_args()
    out = pathlib.Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    surface = SURFACE_BY_ID[args.style]
    renderer = GuideRenderer(RendererConfig.from_env())
    sheet, boxes = guide()
    planes = planes_of(sheet)

    def print_at(phase: float) -> tuple[Image.Image, float]:
        frame = renderer.render_glyphs(
            planes,
            surface.control,
            phase,
            surface.prompt,
            surface.glyph_gain,
            surface.red_gain,
            INKS,
        )
        return settle(frame.image, planes.bare, INKS.paper), frame.latency_ms

    rest, _ = print_at(0.0)
    rest.save(out / f"{args.style}-p0.png")
    rest_l = luminance(rest)
    texture = grain(rest, boxes["bare"])
    rows = []
    for step in args.steps:
        shown, ms = print_at(step)
        shown.save(out / f"{args.style}-step{step:.5f}.png")
        delta = np.abs(luminance(shown) - rest_l)
        rows.append(
            {
                "step": step,
                "turnsPerStep": round(1 / step),
                "paperDelta": round(float(within(delta, boxes["bare"]).mean()), 2),
                "headlineDelta": round(float(within(delta, boxes["headline"]).mean()), 2),
                "sheetDelta": round(float(delta.mean()), 2),
                "ms": round(ms),
            }
        )
    print(
        json.dumps(
            {"style": args.style, "frame": FRAME, "paperGrain": round(texture, 2), "rows": rows},
            indent=1,
        )
    )


if __name__ == "__main__":
    main()
