"""The riso screen: the halftone's clustered-dot order (docs/SITE_DIFFUSION.md).

One definition, used by the service's separation (`restyle.halftone`) and
published with each separated style (`Style.public`) for a client that prints
locally - which uploads it rather than recomputing it.
"""

from __future__ import annotations

import numpy as np


def screen_ranks(cell: int) -> np.ndarray:
    """The screen's order: each pixel of the tile's rank, 0 = first to print.

    The spot function cos(2pi(x+y)/T) + cos(2pi(x-y)/T), T = 2*cell, peaks at
    two dot centres per tile on a 45-degree lattice; ranking it (highest
    first, ties by position) orders every pixel, so dots grow outward with
    the tone. This order is the screen's definition: it is published with the
    style (`Style.public`) rather than recomputed elsewhere, where another
    maths library could break ties differently.
    """
    period = 2 * cell
    y, x = np.mgrid[0:period, 0:period].astype(np.float64)
    spot = np.cos(2 * np.pi * (x + y) / period) + np.cos(2 * np.pi * (x - y) / period)
    order = np.argsort(-spot.ravel(), kind="stable")
    rank = np.empty(order.size, dtype=np.int64)
    rank[order] = np.arange(order.size)
    return rank.reshape(period, period)


def screen_tile(cell: int) -> np.ndarray:
    """A clustered-dot threshold tile: 45-degree dots, `cell` px apart.

    Thresholds are (rank + 1/2) / T^2: coverage 0 prints nothing, coverage 1
    prints everything, and between them the printed share tracks the tone to
    within one pixel of the tile.
    """
    rank = screen_ranks(cell)
    return ((rank + 0.5) / rank.size).astype(np.float32)
