"""Glyph weight at the floor (docs/REAL_TIME_DIFFUSION_UI.md §13.9, bench24).

Asks a running service for surface frames of a two-layer guide this script
draws itself: lines of Hebrew in the site's display face at each weight and ink
height, the layout channel blank but for a rule. Writes each frame as a PNG
beside a contact sheet, and prints the glyph contrast (the ink's darkness
against the paper around it) per weight and height, so a weight the model
holds at the floor can be read off.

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
FRAME = (1024, 512)
PAPER = (238, 232, 218)


def face(weight: int, size_px: int) -> ImageFont.FreeTypeFont:
    font = ImageFont.truetype(str(FONT), size_px)
    font.set_variation_by_axes([weight])
    return font


def ink_ratio(weight: int) -> float:
    """Hebrew ink height over the em, as the canvas measures it at boot."""
    probe = 200
    box = face(weight, probe).getbbox("אבגדהוזחטיכלמנסעפצקרשת")
    return (box[3] - box[1]) / probe


def guide(weight: int) -> tuple[bytes, list[tuple[int, int, int, int]]]:
    """One white sheet: glyphs in magenta (G cleared), a rule in cyan-less blue (R, G cleared)."""
    image = Image.new("RGB", FRAME, "white")
    draw = ImageDraw.Draw(image)
    ratio = ink_ratio(weight)
    y = 24
    boxes = []
    for ink in INK_HEIGHTS:
        size = round(ink / ratio)
        font = face(weight, size)
        box = draw.textbbox((0, 0), SAMPLE, font=font)
        x = FRAME[0] - 40 - (box[2] - box[0])
        draw.text((x - box[0], y - box[1]), SAMPLE, font=font, fill=(255, 0, 255))
        boxes.append((x, y, x + (box[2] - box[0]), y + (box[3] - box[1])))
        y += (box[3] - box[1]) + 28
    draw.rectangle((40, FRAME[1] - 20, FRAME[0] - 40, FRAME[1] - 16), fill=(0, 0, 255))
    buffer = io.BytesIO()
    image.save(buffer, format="PNG")
    return buffer.getvalue(), boxes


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
            png, boxes = guide(weight)
            header = {
                "type": "render",
                "revision": index + 1,
                "style": args.style,
                "scene": f"bench24:{weight}",
                "size": list(FRAME),
                "phase": 0.0,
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
                rows.append({"weight": weight, "ink": ink, "contrast": round(contrast(frame, box), 1)})
    sheet.save(out / f"{args.style}-sheet.png")
    print(json.dumps({"style": args.style, "rows": rows}, indent=1))


if __name__ == "__main__":
    asyncio.run(main())
