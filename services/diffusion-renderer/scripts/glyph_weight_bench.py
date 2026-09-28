"""Glyph weight at the floor, and the red drum (docs/REAL_TIME_DIFFUSION_UI.md
§13.3, §13.9; bench24).

Asks a running service for surface frames of a three-layer guide this script
draws itself: lines of Hebrew in the site's display face at each weight and ink
height, a line and a knockout in the red drum, the layout channel blank but for
a rule. Writes each frame as a PNG beside a contact sheet, and prints per weight
the glyph contrast (the ink's darkness against the paper around it) at each
height, the red the drum decoded to against the palette's red, the paper the
bare frame settled to against the palette's paper, and the knockout's paper.

    uv run python scripts/glyph_weight_bench.py --out /tmp/bench24 [--style letterpress]
"""

from __future__ import annotations

import argparse
import asyncio
import io
import json
import pathlib

from PIL import Image, ImageDraw, ImageFont, ImageOps
from websockets.asyncio.client import connect

from diffusion_renderer.protocol import pack, unpack

URL = "ws://127.0.0.1:8790/ws"
ORIGIN = "http://localhost:3100"
FONT = pathlib.Path(__file__).resolve().parents[3] / "packages/design-tokens/fonts/Heebo[wght].ttf"
WEIGHTS = (400, 700, 800, 900)
# Ink heights, model px: the floor and the steps a headline sits at.
INK_HEIGHTS = (32, 40, 56, 80)
SAMPLE = "אנחנו כאן כדי להזכיר לרשויות"
KICKER = "הקול שלך"
FRAME = (1024, 512)
# The site's press palette (packages/design-tokens/src/press.ts): paper, ink, red.
PALETTE = {"paper": "#fdfdfc", "ink": "#191816", "spots": ["#e0301e"]}
PAPER = (253, 253, 252)
RED = (224, 48, 30)
# The wire values (apps/real-time-diffusion-ui-poc/src/paint/contract.ts).
GLYPH_INK, RED_INK, MARK_INK, WHITE = (255, 0, 255), (255, 255, 0), (0, 0, 255), (255, 255, 255)


def face(weight: int, size_px: int) -> ImageFont.FreeTypeFont:
    font = ImageFont.truetype(str(FONT), size_px)
    font.set_variation_by_axes([weight])
    return font


def ink_ratio(weight: int) -> float:
    """Hebrew ink height over the em, as the canvas measures it at boot."""
    probe = 200
    box = face(weight, probe).getbbox("אבגדהוזחטיכלמנסעפצקרשת")
    return (box[3] - box[1]) / probe


Boxes = dict[str, tuple[int, int, int, int]]


def guide(weight: int) -> tuple[bytes, list[tuple[int, int, int, int]], Boxes]:
    """One white sheet: glyph lines (G cleared), a red kicker and a knockout (B
    cleared, the knockout's glyphs punched to paper), a rule (R, G cleared)."""
    image = Image.new("RGB", FRAME, WHITE)
    draw = ImageDraw.Draw(image)
    ratio = ink_ratio(weight)
    y = 24
    boxes = []
    for ink in INK_HEIGHTS:
        size = round(ink / ratio)
        font = face(weight, size)
        box = draw.textbbox((0, 0), SAMPLE, font=font)
        x = FRAME[0] - 40 - (box[2] - box[0])
        draw.text((x - box[0], y - box[1]), SAMPLE, font=font, fill=GLYPH_INK)
        boxes.append((x, y, x + (box[2] - box[0]), y + (box[3] - box[1])))
        y += (box[3] - box[1]) + 28
    # The red drum: a kicker at the floor, and a knockout - the kicker on a red
    # fill, its glyphs punched to paper - the site's locate button.
    font = face(weight, round(INK_HEIGHTS[0] / ratio))
    box = draw.textbbox((0, 0), KICKER, font=font)
    width, height = box[2] - box[0], box[3] - box[1]
    kicker = (40, 24, 40 + width, 24 + height)
    draw.text((40 - box[0], 24 - box[1]), KICKER, font=font, fill=RED_INK)
    pad = 16
    knockout = (40, kicker[3] + 24, 40 + width + 2 * pad, kicker[3] + 24 + height + 2 * pad)
    draw.rectangle(knockout, fill=RED_INK)
    draw.text(
        (knockout[0] + pad - box[0], knockout[1] + pad - box[1]), KICKER, font=font, fill=WHITE
    )
    bare = (40, knockout[3] + 24, 40 + width, knockout[3] + 24 + height)
    draw.rectangle((40, FRAME[1] - 20, FRAME[0] - 40, FRAME[1] - 16), fill=MARK_INK)
    buffer = io.BytesIO()
    image.save(buffer, format="PNG")
    return buffer.getvalue(), boxes, {"kicker": kicker, "knockout": knockout, "bare": bare}


def mean_rgb(frame: Image.Image, box: tuple[int, int, int, int]) -> tuple[int, int, int]:
    pixels = list(frame.crop(box).getdata())
    return tuple(round(sum(p[i] for p in pixels) / len(pixels)) for i in range(3))


def drum_rgb(frame: Image.Image, box: tuple[int, int, int, int]) -> tuple[int, int, int]:
    """The reddest tenth of a box: the drum's own colour, clear of the paper."""
    pixels = sorted(frame.crop(box).getdata(), key=lambda p: p[0] - (p[1] + p[2]) / 2, reverse=True)
    reddest = pixels[: max(1, len(pixels) // 10)]
    return tuple(round(sum(p[i] for p in reddest) / len(reddest)) for i in range(3))


def knockout_paper(frame: Image.Image, box: tuple[int, int, int, int]) -> tuple[int, int, int]:
    """The lightest tenth of the knockout: the paper its glyphs left."""
    pixels = sorted(frame.crop(box).getdata(), key=sum, reverse=True)
    lightest = pixels[: max(1, len(pixels) // 10)]
    return tuple(round(sum(p[i] for p in lightest) / len(lightest)) for i in range(3))


def contrast(frame: Image.Image, box: tuple[int, int, int, int]) -> float:
    """Paper lightness around the line minus the darkest tenth of the line's pixels."""
    grey = ImageOps.grayscale(frame)
    x0, y0, x1, y1 = box
    line = sorted(grey.crop((x0, y0, x1, y1)).getdata())
    around = grey.crop((x0, max(0, y0 - 12), x1, y0)).getdata()
    darkest = line[: max(1, len(line) // 10)]
    return sum(around) / max(1, len(around)) - sum(darkest) / len(darkest)


async def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--url", default=URL)
    parser.add_argument("--origin", default=ORIGIN)
    parser.add_argument("--style", default="letterpress")
    parser.add_argument("--out", required=True)
    args = parser.parse_args()
    out = pathlib.Path(args.out)
    out.mkdir(parents=True, exist_ok=True)
    rows: list[dict[str, object]] = []
    sheet = Image.new("RGB", (FRAME[0], FRAME[1] * len(WEIGHTS)), PAPER)
    async with connect(args.url, origin=args.origin, max_size=None) as socket:
        for index, weight in enumerate(WEIGHTS):
            png, boxes, drum = guide(weight)
            header = {
                "type": "render",
                "revision": index + 1,
                "style": args.style,
                "scene": f"bench24:{weight}",
                "size": list(FRAME),
                "phase": 0.0,
                "palette": PALETTE,
            }
            await socket.send(pack(header, png))
            reply = await socket.recv()
            answer, payload = unpack(reply)
            if answer.get("type") != "frame":
                raise SystemExit(f"no frame: {answer}")
            frame = Image.open(io.BytesIO(payload)).convert("RGB")
            frame.save(out / f"{args.style}-{weight}.png")
            sheet.paste(frame, (0, index * FRAME[1]))
            for ink, box in zip(INK_HEIGHTS, boxes, strict=True):
                rows.append(
                    {"weight": weight, "ink": ink, "contrast": round(contrast(frame, box), 1)}
                )
            rows.append(
                {
                    "weight": weight,
                    "red": drum_rgb(frame, drum["kicker"]),
                    "fill": mean_rgb(frame, drum["knockout"]),
                    "knockout": knockout_paper(frame, drum["knockout"]),
                    "paper": mean_rgb(frame, drum["bare"]),
                }
            )
    sheet.save(out / f"{args.style}-sheet.png")
    print(json.dumps({"style": args.style, "palette": PALETTE, "rows": rows}, indent=1))


if __name__ == "__main__":
    asyncio.run(main())
