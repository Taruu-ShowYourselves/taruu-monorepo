"""Surface styles (docs/ZERO_DOM.md §2, §8): one row per way to draw a surface.

A surface style is how the model draws a whole surface from a guide - every
glyph, rule and panel of a zero-DOM screen. It is a row of its own: Site
Diffusion's styles (styles.py) restyle a captured page, fill its catalogue and
print through its blend or separation; a surface style does none of that.

A style is data, never code. `prompt` is style-only - never civic content - and
versioned (`PROMPTS`), so a frame's look is traceable to the prompt that made it
and the answer names that version; a prompt is never edited in place, a new
version is added and the row moved to it. `control` is how hard the frame
follows the guide (ControlNet scale) when the request does not say.
"""

from __future__ import annotations

from dataclasses import dataclass

PROMPTS: dict[str, str] = {
    "letterpress-v1": (
        "bold black hebrew letters printed on cream paper, letterpress poster typography, "
        "sharp clean letterforms, thick strokes, high contrast, flat print"
    ),
    # Paper only: the letters are the guide's glyphs (GuideRenderer.render_glyphs),
    # and a prompt asking for letters makes the model invent its own in empty space.
    "paper-v1": (
        "letterpress print on warm cream paper, subtle paper grain, black ink shapes, "
        "flat print, clean empty poster, high contrast, minimal"
    ),
    # Without "shapes": on a page with no marks, v1 invents dark ones.
    "paper-v2": (
        "letterpress print on warm cream paper, subtle paper grain, flat print, "
        "clean empty poster, soft even light, minimal"
    ),
    # Plain paper: v2 fills empty space with small printed clippings.
    "paper-v3": (
        "plain sheet of warm cream paper, letterpress, subtle grain, flat, "
        "blank, nothing printed, soft even light"
    ),
}


@dataclass(frozen=True)
class SurfaceStyle:
    id: str
    prompt_version: str
    control: float
    # How strongly the guide's glyphs enter the model's latent (0: none, the
    # guide is one sketch). Above 0 the guide is two layers: its red channel the
    # layout the ControlNet follows, its green channel the glyphs.
    glyph_gain: float = 0.0
    # The paper the glyphs are encoded on; only their difference from it is added.
    paper: tuple[int, int, int] = (238, 232, 218)

    @property
    def prompt(self) -> str:
        return PROMPTS[self.prompt_version]


SURFACE_STYLES: tuple[SurfaceStyle, ...] = (
    # The model draws no legible Hebrew from a sketch (docs/ZERO_DOM.md §2,
    # bench8); its glyph difference at gain 1.3 keeps the letters readable at an
    # ink height of 32 model px on a paper-only prompt (bench11).
    SurfaceStyle(id="letterpress", prompt_version="paper-v3", control=1.0, glyph_gain=1.3),
)

SURFACE_BY_ID: dict[str, SurfaceStyle] = {style.id: style for style in SURFACE_STYLES}
