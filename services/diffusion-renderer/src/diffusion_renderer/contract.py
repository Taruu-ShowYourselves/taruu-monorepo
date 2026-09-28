"""The print contract (docs/SITE_DIFFUSION.md §3a): what a client that prints
locally must compute exactly as the service does.

Version 2 adds the model texture: the service returns the model's RGB at the
model's own size, and both implementations enlarge it to the frame with this
one resampling - bilinear on pixel centres, clamped at the edges, in float32,
rounded once to 8 bits (half to even) - before lightness is taken.

Version 3 adds the blend print (phase C): the styles that are not separated
print on the client too, as the page with the model's material laid over it
everywhere but the page's own marks. What a mark is, how far its protection
reaches, and how a colour becomes 8 bits again are defined here, in integers
and tables, so every implementation draws the same boundary. The DOM's own
marks (phase D) are boxes the client measures and sends; with none, the blend
is version 3's.

Published with each locally printed style (`Style.public`), so an older client
never asks for a texture it would print differently.
"""

from __future__ import annotations

import math
from collections.abc import Sequence

import numpy as np
from PIL import Image

PRINT_CONTRACT = 3

# The least contrast a meaningful mark keeps against what is next to it: WCAG
# 2.x success criterion 1.4.11 (non-text contrast) - the floor below which a
# control's outline or an icon is not expected to be seen at all.
MARK_CONTRAST = 3.0
# WCAG's contrast ratio adds this to both relative luminances (flare).
_FLARE = 0.05


def _axis(source: int, target: int) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Per output pixel along one axis: the two source pixels and the weight of the second.

    The source position of output pixel p is (p + 1/2) · (source / target) - 1/2,
    in float32, clamped to the source - pixel centres aligned, edges held.
    """
    scale = np.float32(source / target)
    position = (np.arange(target, dtype=np.float32) + np.float32(0.5)) * scale - np.float32(0.5)
    position = np.clip(position, np.float32(0), np.float32(source - 1))
    first = np.floor(position).astype(np.int64)
    second = np.minimum(first + 1, source - 1)
    weight = position - first.astype(np.float32)
    return first, second, weight


def upscale_bilinear(image: Image.Image, size: tuple[int, int]) -> np.ndarray:
    """`image` at `size` (width, height), RGB bytes: the contract's resampling."""
    source = np.asarray(image.convert("RGB"), dtype=np.float32)
    height, width = source.shape[:2]
    x0, x1, fx = _axis(width, size[0])
    y0, y1, fy = _axis(height, size[1])
    fx = fx[None, :, None]
    fy = fy[:, None, None]
    one = np.float32(1)
    top = source[y0][:, x0] * (one - fx) + source[y0][:, x1] * fx
    bottom = source[y1][:, x0] * (one - fx) + source[y1][:, x1] * fx
    out = top * (one - fy) + bottom * fy
    return np.clip(np.rint(out), 0, 255).astype(np.uint8)


def _decode(srgb: np.ndarray) -> np.ndarray:
    return np.where(srgb <= 0.04045, srgb / 12.92, ((srgb + 0.055) / 1.055) ** 2.4)


# 8-bit sRGB -> linear light, once: every pixel is a table lookup. Computed in
# float64 and rounded once, so any implementation with a correct pow agrees
# with it entry for entry (the client's local print builds the same table).
LINEAR = _decode(np.arange(256, dtype=np.float64) / 255).astype(np.float32)

# Linear light -> 8-bit sRGB: byte b's upper edge is the linear value of
# sRGB (b + 1/2) / 255, computed in float64 and rounded once to float32. A
# value encodes to the number of edges strictly below it - a table and a
# count, never a pow, so every implementation lands on the same byte.
ENCODE_EDGES = _decode((np.arange(255, dtype=np.float64) + 0.5) / 255).astype(np.float32)


def encode(linear: np.ndarray) -> np.ndarray:
    """Linear light (float32, any shape) -> sRGB bytes, by `ENCODE_EDGES`."""
    return np.searchsorted(ENCODE_EDGES, linear, side="left").astype(np.uint8)


# Roots by +, - and x alone. A GPU's pow, sqrt and division are approximate
# and differ between devices (GLSL ES 3.00 §4.5.1 bounds their error, it does
# not fix their result); a sum or product of two float32 rounds the same way
# everywhere. So a root is a Newton iteration for x ** (-1/n), seeded from the
# float's bits and stepped in float32 in a fixed order - the same bits on every
# implementation.
_ONE_BITS = 127 << 23  # 1.0f: the exponent bias in place, an empty mantissa
# Reading a float's bits as its log2 is exact at powers of two and low by at
# most this in between: max over m in [0, 1) of log2(1 + m) - m.
_LOG_LINEAR_ERROR = math.log2(1 / math.log(2)) - (1 / math.log(2) - 1)


def _newton_steps(degree: int) -> int:
    """Steps from the bit seed's worst error to below float32's half ulp (float64)."""
    error = 2 ** ((1 + 1 / degree) * _LOG_LINEAR_ERROR) - 1
    steps = 0
    while abs(error) >= 2**-24:
        error = (1 + error) * (degree + 1 - (1 + error) ** degree) / degree - 1
        steps += 1
    return steps


ROOT_STEPS = {degree: _newton_steps(degree) for degree in (2, 3)}


def inverse_root(x: np.ndarray, degree: int) -> np.ndarray:
    """x ** (-1/degree) for positive normal float32 x, by the contract's steps.

    The seed is the float whose bits are ((degree + 1) * ONE) // degree - bits // degree
    (integers); each step is y * ((degree + 1 - x * y**degree) * (1/degree)),
    with y**degree as ((y * y) * y ...).
    """
    x = np.asarray(x, dtype=np.float32)
    bits = x.view(np.int32)
    seed = ((degree + 1) * _ONE_BITS) // degree - bits // degree
    y = seed.astype(np.int32).view(np.float32)
    grow, share = np.float32(degree + 1), np.float32(1 / degree)
    with np.errstate(over="ignore", invalid="ignore"):
        for _ in range(ROOT_STEPS[degree]):
            power = y
            for _ in range(degree - 1):
                power = power * y
            y = y * ((grow - x * power) * share)
    return y


def cube_root(x: np.ndarray) -> np.ndarray:
    """x ** (1/3) for positive normal float32 x: (x * y) * y, y = x ** (-1/3)."""
    x = np.asarray(x, dtype=np.float32)
    y = inverse_root(x, 3)
    return (x * y) * y


def length(square: np.ndarray) -> np.ndarray:
    """The square root of a sum of squares: square * square ** (-1/2); 0 below a normal float."""
    square = np.asarray(square, dtype=np.float32)
    normal = square >= np.finfo(np.float32).tiny
    safe = np.where(normal, square, np.float32(1))
    return np.where(normal, safe * inverse_root(safe, 2), np.float32(0))


def luma(rgb: np.ndarray) -> np.ndarray:
    """ITU-R 601 luma of 8-bit RGB, in integers exactly as Pillow's L conversion."""
    rgb = rgb.astype(np.int32)
    return (rgb[..., 0] * 19595 + rgb[..., 1] * 38470 + rgb[..., 2] * 7471 + 0x8000) >> 16


def _contrast_partners() -> np.ndarray:
    """For each luma, the least luma at least `MARK_CONTRAST` lighter (256: none).

    A luma is read as the grey it prints at (its `LINEAR` entry, the relative
    luminance of that grey); float64 on the float32 table, so every
    implementation builds the same 256 integers.
    """
    light = LINEAR.astype(np.float64) + _FLARE
    partners = np.full(256, 256, dtype=np.int32)
    for dark in range(256):
        lighter = np.flatnonzero(light[dark:] >= MARK_CONTRAST * light[dark])
        if lighter.size:
            partners[dark] = dark + int(lighter[0])
    return partners


# lo and hi (lo <= hi) contrast as a mark does exactly when hi >= PARTNERS[lo].
CONTRAST_PARTNERS = _contrast_partners()


def marks(rgb: np.ndarray, paper: tuple[int, int, int] | None) -> np.ndarray:
    """The page's own marks: pixels a reader is meant to see as drawn.

    A pixel is a mark when its 3x3 neighbourhood (edges held) spans a mark's
    contrast - both sides of every edge, whatever the colours - or when the
    pixel itself contrasts with the paper that way: the whole of a glyph, a
    rule or a filled control, however thick. Integers throughout.
    """
    values = luma(rgb)
    padded = np.pad(values, 1, mode="edge")
    height, width = values.shape
    windows = [padded[dy : dy + height, dx : dx + width] for dy in range(3) for dx in range(3)]
    low, high = np.minimum.reduce(windows), np.maximum.reduce(windows)
    found = high >= CONTRAST_PARTNERS[low]
    if paper is not None:
        ground = int(luma(np.asarray(paper, dtype=np.uint8)[None, None])[0, 0])
        dark, bright = np.minimum(values, ground), np.maximum(values, ground)
        found |= bright >= CONTRAST_PARTNERS[dark]
    return found


def dom_marks(
    shape: tuple[int, int], boxes: Sequence[tuple[int, tuple[int, int, int, int]]]
) -> np.ndarray:
    """The DOM's own marks (phase D) as pixels: its text lines and controls.

    `boxes` are (on, (x, y, width, height)) in paint order: a mark (1) sets its
    box, an occluder (0) - an opaque surface over the flow - clears it, so what
    a dialog or a sticky masthead covers is not marked and what it holds is
    marked again. Clipped to the frame; OR'd into `marks` by the blend.
    """
    height, width = shape
    plane = np.zeros(shape, dtype=bool)
    for on, (x, y, w, h) in boxes:
        rows = slice(max(0, y), max(0, min(height, y + h)))
        cols = slice(max(0, x), max(0, min(width, x + w)))
        plane[rows, cols] = bool(on)
    return plane


def reach(frame: tuple[int, int], model: tuple[int, int]) -> tuple[int, int, int, int]:
    """How far the page keeps its marks, and how far material fades in: (rx, ry, fx, fy) px.

    One model pixel covers `frame / model` frame px per axis. The enlarged
    model draws its version of an edge across that pixel, so the page keeps
    half of it on each side of a mark (the core, `r`); material then fades in
    across one whole model pixel (the feather, `f`). Float64, then ceil.
    """
    sx, sy = frame[0] / model[0], frame[1] / model[1]
    return math.ceil(sx / 2), math.ceil(sy / 2), math.ceil(sx), math.ceil(sy)


def _box_max(mask: np.ndarray, rx: int, ry: int) -> np.ndarray:
    """Any `mask` pixel within rx, ry (a rectangle; nothing outside the frame)."""
    height, width = mask.shape
    padded = np.pad(mask, ((ry, ry), (rx, rx)))
    rows = np.zeros((height + 2 * ry, width), dtype=bool)
    for dx in range(2 * rx + 1):
        rows |= padded[:, dx : dx + width]
    out = np.zeros((height, width), dtype=bool)
    for dy in range(2 * ry + 1):
        out |= rows[dy : dy + height]
    return out


def _box_count(mask: np.ndarray, fx: int, fy: int) -> np.ndarray:
    """How many `mask` pixels within fx, fy (integers; nothing outside the frame)."""
    height, width = mask.shape
    padded = np.pad(mask.astype(np.int32), ((fy, fy), (fx, fx)))
    rows = np.zeros((height + 2 * fy, width), dtype=np.int32)
    for dx in range(2 * fx + 1):
        rows += padded[:, dx : dx + width]
    out = np.zeros((height, width), dtype=np.int32)
    for dy in range(2 * fy + 1):
        out += rows[dy : dy + height]
    return out


def protection(
    found: np.ndarray, reaches: tuple[int, int, int, int]
) -> tuple[np.ndarray, np.ndarray]:
    """The core (bool: the page prints as it is) and the page's weight outside it.

    The core is every pixel within the core reach of a mark. Outside it the
    page's weight is the share of core pixels within the feather reach, as
    float32 of an integer count times the float32 reciprocal of the window.
    """
    rx, ry, fx, fy = reaches
    core = _box_max(found, rx, ry)
    count = _box_count(core, fx, fy)
    area = np.float32(1 / ((2 * fx + 1) * (2 * fy + 1)))
    weight = np.where(core, np.float32(1), count.astype(np.float32) * area)
    return core, weight.astype(np.float32)
