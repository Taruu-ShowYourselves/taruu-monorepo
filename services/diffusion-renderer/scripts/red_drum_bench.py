"""The red drum's gains (docs/REAL_TIME_DIFFUSION_UI.md §13.3, bench26).

Loads the model once and paints one three-layer guide - a red kicker at the
floor (a stroke), a red block (a fill), a knockout (the kicker punched out of
a block), bare paper - under a matrix of red gains, and prints what each
decoded to against the palette: the stroke's red, the fill's, the knockout's
fill and its paper, so the stroke and fill gains of a row can be read off.

    uv run python scripts/red_drum_bench.py --out /tmp/bench26 [--style letterpress]
"""

from __future__ import annotations

import argparse
import json
import pathlib

from PIL import Image, ImageDraw, ImageFont

from diffusion_renderer.config import RendererConfig
from diffusion_renderer.inks import Gain, Inks, planes_of, settle
from diffusion_renderer.pipeline import GuideRenderer
from diffusion_renderer.surfaces import SURFACE_BY_ID

FONT = pathlib.Path(__file__).resolve().parents[3] / "packages/design-tokens/fonts/Heebo[wght].ttf"
WEIGHT = 800
INK = 32
KICKER = "הקול שלך"
FRAME = (768, 384)
# The site's press palette (packages/design-tokens/src/press.ts): paper, ink, red.
INKS = Inks(paper=(253, 253, 252), ink=(25, 24, 22), red=(224, 48, 30))
# The wire values (apps/real-time-diffusion-ui-poc/src/paint/contract.ts).
RED_INK, WHITE = (255, 255, 0), (255, 255, 255)
STROKE_GAINS = (1.3, 1.0)
FILL_GAINS = (1.3, 1.0, 0.8, 0.6, 0.4)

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
    box = draw.textbbox((0, 0), KICKER, font=font)
    width, height = box[2] - box[0], box[3] - box[1]
    pad = 16
    kicker = (40, 32, 40 + width, 32 + height)
    draw.text((40 - box[0], 32 - box[1]), KICKER, font=font, fill=RED_INK)
    fill = (40, kicker[3] + 32, 40 + width + 2 * pad, kicker[3] + 32 + height + 2 * pad)
    draw.rectangle(fill, fill=RED_INK)
    knockout = (40, fill[3] + 32, 40 + width + 2 * pad, fill[3] + 32 + height + 2 * pad)
    draw.rectangle(knockout, fill=RED_INK)
    draw.text(
        (knockout[0] + pad - box[0], knockout[1] + pad - box[1]), KICKER, font=font, fill=WHITE
    )
    bare = (FRAME[0] - 40 - width, 32, FRAME[0] - 40, 32 + height)
    return image, {"kicker": kicker, "fill": fill, "knockout": knockout, "bare": bare}


def tenth(frame: Image.Image, box: Box, key, reverse: bool) -> tuple[int, int, int]:
    pixels = sorted(frame.crop(box).getdata(), key=key, reverse=reverse)
    picked = pixels[: max(1, len(pixels) // 10)]
    return tuple(round(sum(p[i] for p in picked) / len(picked)) for i in range(3))


def mean(frame: Image.Image, box: Box) -> tuple[int, int, int]:
    pixels = list(frame.crop(box).getdata())
    return tuple(round(sum(p[i] for p in pixels) / len(pixels)) for i in range(3))


def inner(box: Box, pad: int = 12) -> Box:
    return (box[0] + pad, box[1] + pad, box[2] - pad, box[3] - pad)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--style", default="letterpress")
    parser.add_argument("--out", required=True)
    parser.add_argument("--stroke", type=float, nargs="+", default=STROKE_GAINS)
    parser.add_argument("--fill", type=float, nargs="+", default=FILL_GAINS)
    args = parser.parse_args()
    out = pathlib.Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    surface = SURFACE_BY_ID[args.style]
    renderer = GuideRenderer(RendererConfig.from_env())
    sheet, boxes = guide()
    planes = planes_of(sheet)
    rows = []
    redness = lambda p: p[0] - (p[1] + p[2]) / 2  # noqa: E731
    for stroke in args.stroke:
        for fill in args.fill:
            frame = renderer.render_glyphs(
                planes,
                surface.control,
                0.0,
                surface.prompt,
                surface.glyph_gain,
                Gain(stroke=stroke, fill=fill),
                INKS,
            )
            shown = settle(frame.image, planes.bare, INKS.paper)
            shown.save(out / f"{args.style}-s{stroke}-f{fill}.png")
            rows.append(
                {
                    "stroke": stroke,
                    "fill": fill,
                    "kicker": tenth(shown, boxes["kicker"], redness, True),
                    "block": mean(shown, inner(boxes["fill"])),
                    "knockoutFill": tenth(shown, inner(boxes["knockout"]), redness, True),
                    "knockoutPaper": tenth(shown, inner(boxes["knockout"]), sum, True),
                    "paper": mean(shown, boxes["bare"]),
                    "ms": round(frame.latency_ms),
                }
            )
    print(json.dumps({"style": args.style, "inks": INKS.__dict__, "rows": rows}, indent=1))


if __name__ == "__main__":
    main()
