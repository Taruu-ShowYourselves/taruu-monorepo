"""The print contract (docs/SITE_DIFFUSION.md §3a): what a client that prints
locally must compute exactly as the service does.

Version 2 adds the model texture: the service returns the model's RGB at the
model's own size, and both implementations enlarge it to the frame with this
one resampling - bilinear on pixel centres, clamped at the edges, in float32,
rounded once to 8 bits (half to even) - before lightness is taken. Published
with each separated style (`Style.public`), so an older client never asks for
a texture it would print differently.
"""

from __future__ import annotations

import numpy as np
from PIL import Image

PRINT_CONTRACT = 2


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
