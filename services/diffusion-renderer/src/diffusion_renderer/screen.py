"""The riso screen: the halftone's clustered-dot order (docs/SITE_DIFFUSION.md).

One definition, used by the service's separation (`restyle.halftone`) and
published with each separated style (`Style.public`) for a client that prints
locally - which uploads it rather than recomputing it.
"""

from __future__ import annotations

import math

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


def screen_reach(cell: int, top: float) -> int:
    """How many of the screen's ranks a tone of at most `top` can print.

    Rank r prints where the tone exceeds its threshold (r + 1/2) / N
    (`screen_tile`); every rank with r / N <= top is counted. Half a level then
    separates the bound from the first rank left out - far more than the
    float32 rounding of a tone in any implementation - so a rank not counted
    never prints, whatever arithmetic reached the tone.
    """
    count = (2 * cell) ** 2
    return min(count, math.floor(top * count) + 1)


def screen_dots(x: np.ndarray, y: np.ndarray, cell: int) -> tuple[np.ndarray, np.ndarray]:
    """The dot each pixel belongs to: the nearest of the screen's dot centres.

    The spot function peaks at (0, 0) and (cell, cell) of every 2 * cell tile,
    so the centres are the lattice {(i * cell, j * cell) : i + j even} in the
    tile's coordinates - a square lattice turned 45 degrees, whose Voronoi
    cells are the diamonds |dx| + |dy| <= cell. A pixel on a diamond's edge is
    as near two centres, one above the other, and goes to the upper one.
    `x` and `y` are tile coordinates (non-negative integers); the result is
    each pixel's centre (i, j). Every dot the screen grows below half coverage
    lies inside its own diamond.
    """
    i0, fx = np.divmod(x, cell)
    j0, fy = np.divmod(y, cell)
    even = (i0 + j0) % 2 == 0
    # Even corner: centres at (i0, j0) and (i0 + 1, j0 + 1); odd: (i0 + 1, j0) and (i0, j0 + 1).
    first = np.where(even, fx + fy <= cell, fy <= fx)
    i = np.where(even, np.where(first, i0, i0 + 1), np.where(first, i0 + 1, i0))
    j = np.where(first, j0, j0 + 1)
    return i, j
