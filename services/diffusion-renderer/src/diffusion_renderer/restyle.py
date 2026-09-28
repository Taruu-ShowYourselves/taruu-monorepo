"""Page frame → sketch, and generated frame + page → shown frame (pure).

The sketch ControlNet generates from noise at the model's one step, so it
keeps structure without img2img smear - but it keeps edges only. The page's
own lightness and colour come back afterwards, per style, in CIE Lab: a
generated texture over the page's reading, never a new reading.
"""

from __future__ import annotations

import math
from collections.abc import Sequence
from dataclasses import dataclass

import numpy as np
from PIL import Image, ImageFilter, ImageOps

from .contract import (
    GROUND_NONE,
    LINEAR,
    Tone,
    cube_root,
    dom_marks,
    encode,
    footprint_plane,
    ground_plane,
    inverse_root,
    keep_table,
    length,
    marks,
    measure_tones,
    move_map,
    protection,
    reach,
    recompose,
    tones_of,
    upscale_bilinear,
)
from .protocol import Box, InkMap, Palette
from .screen import screen_dots, screen_ranks, screen_reach, screen_tile
from .styles import Style

# Edge strength (0-255 after FIND_EDGES) at which a pixel becomes a stroke.
EDGE_THRESHOLD = 28


def to_sketch(frame: Image.Image) -> Image.Image:
    """Black strokes on white, from the page's luminance edges."""
    gray = ImageOps.grayscale(frame)
    edges = gray.filter(ImageFilter.FIND_EDGES)
    strokes = edges.point(lambda v: 0 if v >= EDGE_THRESHOLD else 255)
    return Image.merge("RGB", (strokes, strokes, strokes))


# Material (docs/SITE_DIFFUSION.md §3a, phase E): the model's frame as the print
# may lay it over the page. The model reads the page through a sketch a few
# pixels per line of type wide, so it follows the page's structure loosely and
# invents strokes, rules and objects on blank paper; R2 locks the print's
# structure to the page. So the model's structure prints where it agrees with
# the page's, and elsewhere the page itself, in the model's tone.
#
# Agreement is structural similarity (Wang, Bovik, Sheikh & Simoncelli 2004,
# "Image quality assessment: from error visibility to structural similarity",
# eq. 13) with the paper's own stabilisers for 8-bit images.
_SSIM_RANGE = 255
SSIM_C1 = (0.01 * _SSIM_RANGE) ** 2
SSIM_C2 = (0.03 * _SSIM_RANGE) ** 2
# The paper's window is a Gaussian of sigma 1.5 px. Its box is the one of the
# same variance, (n^2 - 1) / 12 = sigma^2, so n = sqrt(12 sigma^2 + 1), about
# 5.3 px: the odd box within it. Structure is compared where it stands, so a
# stroke the model draws a pixel off the page's is a second stroke, not this one.
SSIM_SIGMA = 1.5
AGREEMENT_RADIUS = int((math.sqrt(12 * SSIM_SIGMA**2 + 1) - 1) // 2)


def dominant_tone(rgb: np.ndarray) -> np.ndarray:
    """A frame's dominant tone: each channel's lower median, an integer colour.

    The paper wherever paper is most of the frame, whatever is drawn over the
    rest; it cannot tell a dark ground from an object covering more than half
    of the frame. Counted, not sorted: 8-bit channels."""
    flat = rgb.reshape(-1, rgb.shape[-1])
    rank = (flat.shape[0] - 1) // 2
    return np.array(
        [
            int(np.searchsorted(np.cumsum(np.bincount(channel, minlength=256)), rank, "right"))
            for channel in flat.T
        ],
        dtype=np.int32,
    )


def _window_sums(values: np.ndarray, radius: int) -> np.ndarray:
    """Each pixel's sum over its (2r+1)^2 window, edges held, in int32.

    Rows then columns; any trailing axes (channels) ride along."""
    height, width = values.shape[:2]
    rest = ((0, 0),) * (values.ndim - 2)
    padded = np.pad(values, ((radius, radius), (radius, radius), *rest), mode="edge")
    span = range(2 * radius + 1)
    rows = np.zeros((height + 2 * radius, width, *values.shape[2:]), dtype=np.int32)
    for dx in span:
        rows += padded[:, dx : dx + width]
    out = np.zeros(values.shape, dtype=np.int32)
    for dy in span:
        out += rows[dy : dy + height]
    return out


def agreement(
    page: np.ndarray,
    model: np.ndarray,
    tones: tuple[np.ndarray, np.ndarray] | None = None,
) -> np.ndarray:
    """How far the model's structure is the page's, per pixel, 0..1 (float64).

    Structural similarity of the two frames, each channel read as its
    departure from the frame's dominant tone (`dominant_tone`, unless `tones`
    gives both), over `AGREEMENT_RADIUS`, and the least of the three channels:
    a flat model over flat page agrees, the model following the page's rules
    and surfaces agrees, and a stroke, rule or object the page does not have -
    in lightness or in colour alone - does not. Integer window sums (a window
    of 8-bit squares fits int32), float64 statistics."""
    page_tone, model_tone = tones if tones else (dominant_tone(page), dominant_tone(model))
    p = page.astype(np.int32) - page_tone
    m = model.astype(np.int32) - model_tone
    count = (2 * AGREEMENT_RADIUS + 1) ** 2
    sp, sm, spp, smm, spm = (
        _window_sums(values, AGREEMENT_RADIUS) for values in (p, m, p * p, m * m, p * m)
    )
    mean_p, mean_m = sp / count, sm / count
    var_p = spp / count - mean_p * mean_p
    var_m = smm / count - mean_m * mean_m
    covariance = spm / count - mean_p * mean_m
    # Departures are signed, so each factor is clamped on its own: a tone on
    # the other side of the ground, or a structure running the other way, is
    # none - two contraries never multiply into agreement.
    tone = (2 * mean_p * mean_m + SSIM_C1) / (mean_p * mean_p + mean_m * mean_m + SSIM_C1)
    structure = (2 * covariance + SSIM_C2) / (var_p + var_m + SSIM_C2)
    return (np.maximum(tone, 0.0) * np.maximum(structure, 0.0)).min(axis=-1)


def material(generated: Image.Image, page: Image.Image) -> Image.Image:
    """The model's frame as material: its own where it agrees with the page,
    the page in the model's tone where it does not (docs §3a, phase E).

    `page` is the frame the model was given, read on the model's grid (the
    print enlarges the model over the whole page). The fallback is the page
    shifted by the two dominant tones' difference, so blank paper takes the
    model's tone wherever the model invented something on it; the result is
    rounded half up to 8 bits once. Same size as `generated`."""
    model = np.asarray(generated.convert("RGB"))
    if page.size != generated.size:
        page = page.resize(generated.size, Image.Resampling.LANCZOS)
    frame = np.asarray(page.convert("RGB"))
    tones = (dominant_tone(frame), dominant_tone(model))
    weight = agreement(frame, model, tones)[..., None]
    fallback = np.clip(frame.astype(np.int32) + (tones[1] - tones[0]), 0, 255)
    mixed = fallback + weight * (model.astype(np.int32) - fallback)
    return Image.fromarray(np.floor(mixed + 0.5).astype(np.uint8), "RGB")


# sRGB (D65) <-> CIELAB. L is scaled to 0-255 and a/b are signed around 0
# (grey) - the scale the blend and separation work in. Every step is an
# elementwise float32 sum or product in a fixed order (no matrix products,
# whose summation order is the library's): divisions by constants are products
# with float32 reciprocals, and roots are the contract's (`cube_root`,
# `length`). The client's print (print-lab.ts, print-gl.ts) repeats them.
_RGB_TO_XYZ = np.array(
    [
        [0.4124564, 0.3575761, 0.1804375],
        [0.2126729, 0.7151522, 0.0721750],
        [0.0193339, 0.1191920, 0.9503041],
    ],
    dtype=np.float32,
)
_XYZ_TO_RGB = np.linalg.inv(_RGB_TO_XYZ.astype(np.float64)).astype(np.float32)
_WHITE = _RGB_TO_XYZ.astype(np.float64).sum(axis=1).astype(np.float32)
_TO_WHITE = (1 / _WHITE.astype(np.float64)).astype(np.float32)
_EPSILON = (6 / 29) ** 3
_L_SCALE = 255 / 100
_F_BREAK = 6 / 29
_F_SLOPE = 3 * (6 / 29) ** 2
_F_OFFSET = 4 / 29
_TO_F_SLOPE = np.float32(1 / _F_SLOPE)

_LINEAR = LINEAR


def _f(t: np.ndarray) -> np.ndarray:
    above = t > _EPSILON
    root = cube_root(np.where(above, t, np.float32(1)))
    return np.where(above, root, t * _TO_F_SLOPE + np.float32(_F_OFFSET))


def _f_inverse(f: np.ndarray) -> np.ndarray:
    return np.where(f > _F_BREAK, (f * f) * f, (f - _F_OFFSET) * np.float32(_F_SLOPE))


def lightness(image: Image.Image) -> np.ndarray:
    """CIELAB L alone, 0..255 - all separation needs, at a fraction of the cost."""
    linear = _LINEAR[np.asarray(image.convert("RGB"))]
    luminance = _row(linear[..., 0], linear[..., 1], linear[..., 2], _RGB_TO_XYZ[1])
    return (116 * _f(luminance) - 16) * np.float32(_L_SCALE)


def _row(r: np.ndarray, g: np.ndarray, b: np.ndarray, row: np.ndarray) -> np.ndarray:
    return (r * row[0] + g * row[1]) + b * row[2]


def lab_of(rgb: np.ndarray) -> np.ndarray:
    """8-bit sRGB (..., 3) -> L in 0..255, a/b signed around 0 (grey), float32."""
    linear = _LINEAR[rgb]
    r, g, b = linear[..., 0], linear[..., 1], linear[..., 2]
    fx = _f(_row(r, g, b, _RGB_TO_XYZ[0]) * _TO_WHITE[0])
    fy = _f(_row(r, g, b, _RGB_TO_XYZ[1]) * _TO_WHITE[1])
    fz = _f(_row(r, g, b, _RGB_TO_XYZ[2]) * _TO_WHITE[2])
    lab = np.empty(linear.shape, dtype=np.float32)
    lab[..., 0] = (116 * fy - 16) * np.float32(_L_SCALE)
    lab[..., 1] = 500 * (fx - fy)
    lab[..., 2] = 200 * (fy - fz)
    return lab


def rgb_of(lab: np.ndarray) -> np.ndarray:
    """`lab_of`'s inverse, to 8-bit sRGB by the contract's encode table."""
    fy = (lab[..., 0] * np.float32(1 / _L_SCALE) + 16) * np.float32(1 / 116)
    fx = fy + lab[..., 1] * np.float32(1 / 500)
    fz = fy - lab[..., 2] * np.float32(1 / 200)
    x = _f_inverse(fx) * _WHITE[0]
    y = _f_inverse(fy) * _WHITE[1]
    z = _f_inverse(fz) * _WHITE[2]
    rgb = np.stack([_row(x, y, z, _XYZ_TO_RGB[channel]) for channel in range(3)], axis=-1)
    return encode(np.clip(rgb, np.float32(0), np.float32(1)))


def _square(ab: np.ndarray) -> np.ndarray:
    return ab[..., 0] * ab[..., 0] + ab[..., 1] * ab[..., 1]


def _bound_chroma(mixed: np.ndarray, page: np.ndarray, headroom: float) -> np.ndarray:
    """Cap each pixel's colourfulness at the page's own plus `headroom` (Lab units).

    The generated frame may tint the page but never flood it: grey newsprint
    stays near grey, the site's red stays red.
    """
    square = _square(mixed)
    limit = length(_square(page)) + np.float32(headroom)
    over = length(square) > limit
    scale = np.where(
        over, limit * inverse_root(np.where(over, square, np.float32(1)), 2), np.float32(1)
    )
    return mixed * scale[..., None]


def mixed_lab(model: np.ndarray, page: np.ndarray, style: Style) -> np.ndarray:
    """The style's reading of one pixel: the page's lightness and colour kept at
    the style's shares over the model's, colour bounded by the page's own."""
    keep_luma, rest_luma = np.float32(style.keep_luma), np.float32(1 - style.keep_luma)
    keep_chroma, rest_chroma = np.float32(style.keep_chroma), np.float32(1 - style.keep_chroma)
    out = np.empty_like(page)
    out[..., 0] = rest_luma * model[..., 0] + keep_luma * page[..., 0]
    out[..., 1:] = rest_chroma * model[..., 1:] + keep_chroma * page[..., 1:]
    out[..., 1:] = _bound_chroma(out[..., 1:], page[..., 1:], style.chroma_headroom)
    return out


def paper_print(
    tone: np.ndarray | tuple[int, int, int], paper: tuple[int, int, int], style: Style
) -> np.ndarray:
    """The paper's print: what blank paper prints where the material is its tone, 8 bits.

    The far field's own expression - the page moved to the style's reading
    by the whole amount - for a page of paper under a model of the tone, so
    the paper the page keeps around its marks prints as blank paper does
    (phase F), each ground in its own (phase G).
    """
    colours = np.asarray([tone, paper], dtype=np.uint8)[None]
    lab = lab_of(colours)
    model, page = lab[:, :1], lab[:, 1:]
    styled = mixed_lab(model, page, style)
    return rgb_of(page + np.float32(1) * (styled - page))[0, 0]


@dataclass(frozen=True)
class BlendPlanes:
    """Every stage of one blend print, frame-sized - what the client's local
    print (docs/SITE_DIFFUSION.md §3a, phases C, F and G) is checked against."""

    marks: np.ndarray  # bool: the page's own marks
    core: np.ndarray  # bool: printed as the page kept, byte for byte
    weight: np.ndarray  # float32 0-1: the page's share (1 in the core)
    generated: np.ndarray  # uint8 (h, w, 3): the model, enlarged by the contract
    ground: np.ndarray  # uint8 (h, w): each pixel's ground (phase G; all root without a paper)
    tones: dict[int, tuple[Tone, Tone]]  # each ground's (page, material) tones
    kept: np.ndarray  # uint8 (h, w, 3): the page with each ground in its print
    rgb: np.ndarray  # uint8 (h, w, 3): the print


Grounds = Sequence[tuple[int, Box]]


def measured_grounds(
    generated: Image.Image, page: Image.Image, grounds: Grounds, plane: np.ndarray
) -> dict[int, tuple[Tone, Tone]]:
    """Each ground's tones on the service path (phase G): the page averaged to
    the model's size - each grid pixel the mean of the frame pixels it covers,
    which rings at no edge - its grounds' footprints on that grid, the
    material as it is; for every ground the frame's `plane` shows."""
    size = generated.size
    small = page if page.size == size else page.resize(size, Image.Resampling.BOX)
    measured = measure_tones(
        np.asarray(small.convert("RGB")),
        np.asarray(generated.convert("RGB")),
        footprint_plane(page.size, size, grounds),
    )
    return tones_of(measured, [int(g) for g in np.unique(plane) if g != GROUND_NONE])


def kept_on_grounds(
    frame: np.ndarray, plane: np.ndarray, tones: dict[int, tuple[Tone, Tone]], style: Style
) -> np.ndarray:
    """The page with each ground moved to its own print (phases F and G): a
    ground's pixels read as ink over its page tone, which lands on the paper
    print of its material tone - the far field's own expression of that
    ground. A pixel of no ground keeps its bytes."""
    kept = frame.copy()
    for ground, (tone, material_tone) in tones.items():
        mask = plane == ground
        if not mask.any():
            continue
        printed = tuple(int(c) for c in paper_print(material_tone, tone, style))
        kept[mask] = recompose(frame[mask], keep_table(tone, printed), move_map(tone, printed))
    return kept


def blend_planes(
    generated: Image.Image,
    page: Image.Image,
    style: Style,
    paper: tuple[int, int, int] | None = None,
    dom: Sequence[tuple[int, Box]] = (),
    grounds: Grounds = (),
    tones: dict[int, tuple[Tone, Tone]] | None = None,
) -> BlendPlanes:
    """`blend`, stage by stage. See `blend` for what each stage means."""
    frame = np.asarray(page.convert("RGB"))
    height, width = frame.shape[:2]
    enlarged = upscale_bilinear(generated, (width, height))
    found = marks(frame, paper)
    if dom:
        found |= dom_marks((height, width), dom)
    core, weight = protection(found, reach((width, height), generated.size))
    plane = ground_plane((height, width), grounds)
    kept = frame
    if paper is None:
        tones = {}
    else:
        if tones is None:
            tones = measured_grounds(generated, page, grounds, plane)
        kept = kept_on_grounds(frame, plane, tones, style)
    page_lab = lab_of(frame)
    kept_lab = page_lab if kept is frame else lab_of(kept)
    styled = mixed_lab(lab_of(enlarged), page_lab, style)
    amount = (np.float32(1) - weight)[..., None]
    shown = rgb_of(kept_lab + amount * (styled - kept_lab))
    rgb = np.where(core[..., None], kept, shown)
    return BlendPlanes(found, core, weight, enlarged, plane, tones, kept, rgb)


def blend(
    generated: Image.Image,
    page: Image.Image,
    style: Style,
    paper: tuple[int, int, int] | None = None,
    dom: Sequence[tuple[int, Box]] = (),
    grounds: Grounds = (),
) -> Image.Image:
    """The page with the model's material over it, everywhere but its own marks.

    `generated` is the model's frame at the model's size; it is enlarged to the
    page by the print contract's resampling. Where the page draws - type,
    rules, icons, filled controls, anything that contrasts as a mark does
    (`contract.marks`, against `paper` when given), and the DOM's own text and
    controls (`dom`, `contract.dom_marks`) - and within half a model pixel of
    it, the page prints as kept: with a known paper, each pixel is read as ink
    over its ground (`grounds`, the DOM's painting boxes; phase G), its ink
    kept byte for byte and its ground in the ground's print - `paper_print` of
    the material's tone over that ground, both tones measured on the model's
    grid (`contract.recompose`). Material fades in from the kept page across
    the next model pixel; beyond, each pixel is the style's reading
    (`mixed_lab`) of the page itself.
    """
    planes = blend_planes(generated, page, style, paper, dom, grounds)
    return Image.fromarray(planes.rgb, mode="RGB")


def _light_of(colour: tuple[int, int, int]) -> float:
    return float(lightness(Image.new("RGB", (1, 1), colour))[0, 0])


def _rgb(colour: tuple[int, int, int]) -> np.ndarray:
    return np.asarray(colour, dtype=np.float32)


def halftone(amount: np.ndarray, cell: int, origin: tuple[int, int] = (0, 0)) -> np.ndarray:
    """Screen a coverage map (0-1) into ink dots, anchored at `origin` of the page."""
    if cell < 1:
        return amount
    tile = screen_tile(cell)
    period = tile.shape[0]
    height, width = amount.shape
    rows = (np.arange(height) + origin[1]) % period
    cols = (np.arange(width) + origin[0]) % period
    return (amount > tile[rows[:, None], cols[None, :]]).astype(np.float32)


def off_ink_tone(keep_luma: float, paper_light: float, ink_light: float, cell: int) -> float:
    """The most tone a separation puts on black ink where the page has no ink.

    Off ink the page is at most the screen's first level darker than the paper,
    and the model is at worst black (L 0): the shown frame's tone is then
    `keep * first + (1 - keep) * paperL / span`. Texture prints on the black
    drum alone, so the span is black ink's. Partial coverage and crossfades
    are mixtures of such frames, so they stay below it. `keep_luma` is the
    style's, so the bound does not move with the model.
    """
    first = 0.5 / (2 * cell) ** 2
    return keep_luma * first + (1 - keep_luma) * paper_light / max(paper_light - ink_light, 1.0)


def grown(mask: np.ndarray, radius: int, axes: tuple[int, ...] = (0, 1)) -> np.ndarray:
    """Every pixel within `radius` of `mask` along `axes` (both: a square;
    nothing outside the frame)."""
    for axis in axes:
        size = mask.shape[axis]
        count = np.cumsum(mask, axis=axis, dtype=np.int32)
        count = np.concatenate([np.zeros_like(count.take([0], axis=axis)), count], axis=axis)
        at = np.arange(size)
        upper = count.take(np.minimum(at + radius + 1, size), axis=axis)
        mask = upper - count.take(np.maximum(at - radius, 0), axis=axis) > 0
    return mask


def clear_of(
    ink: np.ndarray,
    dom: np.ndarray,
    cell: int,
    origin: tuple[int, int] = (0, 0),
    reach: int = 0,
    guard: int = 1,
) -> tuple[np.ndarray, np.ndarray]:
    """Where texture may print, whole dots only: (the knockout's core, clear).

    The core is the DOM's marks (phase D: each line of text as its line box,
    whose ascent and descent hold its diacritics, and each control) grown
    along the row by a cell, and every pixel within `guard` of the page's own
    ink - one pixel where the marks vouch for the text, a cell where they are
    absent or clipped. A dot past a line's end then sits as near the screen's
    next dot as the word, and is not read as the word's punctuation. A dot of
    the screen (`screen_dots`) is cut whole when any pixel it can print (a
    rank below `reach`, `screen_reach`) lies in the core: texture runs up to
    the type and never cuts a dot in half against a glyph. It follows the
    page, never the model's tone. The tile is anchored at `origin` of the
    page, as the screen is, so scrolling moves the knockout with the page.
    """
    if cell < 1:
        return dom | grown(ink, guard), np.ones(ink.shape, dtype=bool)
    core = grown(dom, cell, axes=(1,)) | grown(ink, guard)
    height, width = ink.shape
    period = 2 * cell
    x = (np.arange(width) + origin[0]) % period
    y = (np.arange(height) + origin[1]) % period
    reachable = screen_ranks(cell)[y[:, None], x[None, :]] < reach
    # Tile coordinates that grow with the frame: the anchor's remainder plus the pixel.
    tx = np.broadcast_to(np.arange(width) + origin[0] % period, ink.shape)
    ty = np.broadcast_to((np.arange(height) + origin[1] % period)[:, None], ink.shape)
    di, dj = screen_dots(tx, ty, cell)
    cut = np.zeros((int(di.max()) + 1, int(dj.max()) + 1), dtype=bool)
    hit = reachable & core
    cut[di[hit], dj[hit]] = True
    return core, ~core & ~cut[di, dj]


def _rasterise(shape: tuple[int, int], ink_map: InkMap) -> tuple[np.ndarray, np.ndarray]:
    """The drum index of every pixel (0 = black), and the photographic mask."""
    height, width = shape
    drum = np.zeros(shape, dtype=np.int16)
    photo = np.zeros(shape, dtype=bool)

    def clip(box: tuple[int, int, int, int]) -> tuple[slice, slice]:
        x, y, w, h = box
        return (
            slice(max(0, y), max(0, min(height, y + h))),
            slice(max(0, x), max(0, min(width, x + w))),
        )

    for index, box in ink_map.regions:
        drum[clip(box)] = index
    for box in ink_map.images:
        photo[clip(box)] = True
    return drum, photo


@dataclass(frozen=True)
class Planes:
    """Every stage of one separation, frame-sized - what a second implementation
    (the client's local print, docs/SITE_DIFFUSION.md §3a) is checked against."""

    drum: np.ndarray  # int16: the drum each pixel prints on, after the midpoint rule
    photo: np.ndarray  # bool: inside a photograph's box
    line: np.ndarray  # float32 0-1: the page's own coverage toward the drum
    tone: np.ndarray  # float32 0-1: the shown frame's coverage toward the drum
    core: np.ndarray  # bool: the knockout's core - the DOM's marks, and ink grown by a pixel
    clear: np.ndarray  # bool: texture may print here (off the core, in a dot it does not touch)
    screened: np.ndarray  # float32: the screen's output after knockout
    amount: np.ndarray  # float32 0-1: final coverage
    rgb: np.ndarray  # uint8 (h, w, 3): paper + amount of the drum


def separate_planes(
    generated: Image.Image,
    page: Image.Image,
    palette: Palette,
    ink_map: InkMap,
    cell: int = 0,
    keep_luma: float = 0.0,
) -> Planes:
    """`separate`, stage by stage. See `separate` for what each stage means."""
    page = page.convert("RGB").resize(generated.size, Image.Resampling.BILINEAR)
    page_light = lightness(page)
    # The shown frame's lightness: the page's share kept, the model's the rest.
    shown_light = keep_luma * page_light + (1 - keep_luma) * lightness(generated)
    drum, photo = _rasterise(page_light.shape, ink_map)

    inks = [palette.ink, *palette.spots]
    paper_light = _light_of(palette.paper)
    ink_light = np.asarray([_light_of(ink) for ink in inks], dtype=np.float32)
    # Inside a spot region, what is closer in lightness to black ink than to
    # the spot is black line work on it - dark type on a red button stays type.
    on_spot = drum > 0
    darker = page_light < (ink_light[drum] + ink_light[0]) / 2
    drum = np.where(on_spot & darker, 0, drum)
    drum_light = ink_light[drum]
    drum_rgb = np.stack([_rgb(ink) for ink in inks])[drum]
    span = np.maximum(paper_light - drum_light, 1.0)

    tone = np.clip((paper_light - shown_light) / span, 0.0, 1.0)
    line = np.clip((paper_light - page_light) / span, 0.0, 1.0)
    screened = halftone(np.where(photo, np.maximum(tone, line), tone), cell, ink_map.origin)
    # Type stays clean: texture is knocked out, whole dots at a time, from the
    # DOM's marks and around the page's own ink - any coverage the screen's
    # first level would print.
    first_level = 0.5 / (2 * cell) ** 2 if cell >= 1 else 0.0
    top = off_ink_tone(keep_luma, paper_light, float(ink_light[0]), cell) if cell >= 1 else 0.0
    reach = screen_reach(cell, top) if cell >= 1 else 0
    whole = bool(ink_map.marks) and not ink_map.marks_clipped
    dom = dom_marks(page_light.shape, ink_map.marks)
    core, clear = clear_of(
        line > first_level, dom, cell, ink_map.origin, reach, 1 if whole else max(cell, 1)
    )
    screened = np.where(photo | clear, screened, 0.0)
    # Spot ink goes only where the design put it: a spot drum prints the page's
    # own line work, never the model's texture - that is black ink's.
    amount = np.where(photo, screened, np.where(drum > 0, line, np.maximum(line, screened)))

    paper = _rgb(palette.paper)
    out = paper + amount[..., None] * (drum_rgb - paper)
    rgb = np.clip(np.rint(out), 0, 255).astype(np.uint8)
    return Planes(drum, photo, line, tone, core, clear, screened, amount, rgb)


def separate(
    generated: Image.Image,
    page: Image.Image,
    palette: Palette,
    ink_map: InkMap,
    cell: int = 0,
    keep_luma: float = 0.0,
) -> Image.Image:
    """Print `shown` through the palette: paper plus coverage of one drum.

    Which drum a pixel prints on comes from the page's DOM (the ink map), never
    from the model and never from guessing at colours - so a red button prints
    red, a green bar green, and nothing else gains a colour. Coverage is the
    darkness toward that drum. Line work keeps the page's own continuous
    coverage (type and rules stay type and rules, anti-aliasing included); the
    model's texture is screened over it in black ink only, and runs up to the
    type: whole dots are knocked out of the DOM's line boxes and controls and
    of the page's own ink (`clear_of`). Photographs are screened whole.
    """
    planes = separate_planes(generated, page, palette, ink_map, cell, keep_luma)
    return Image.fromarray(planes.rgb, mode="RGB")
