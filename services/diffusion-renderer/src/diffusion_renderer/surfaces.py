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
    # The materials of the zero-DOM versions (bench12): each blank, so the
    # glyphs are the only words on it.
    "poster-v1": (
        "blank risograph poster paper, off-white, faint red ink halftone texture at the "
        "edges, flat print, nothing printed"
    ),
    "newsprint-v1": (
        "plain grey newsprint paper, fine grain, flat, blank, nothing printed, soft even light"
    ),
    "receipt-v1": (
        "plain white thermal receipt paper, long strip, slight curl, flat, blank, "
        "nothing printed, soft light"
    ),
    "wall-v1": (
        "plain paper poster glued on a rough concrete wall, blank, nothing printed, soft daylight"
    ),
    # The v1 materials paint a sheet as an object in a scene (curls, crumples, a
    # tabletop) wherever the guide is empty; the v2 materials ask for the texture
    # edge to edge (bench13, bench14). "Receipt" or "sheet" in a prompt still
    # brings the object back, so neither word is used.
    "paper-v4": (
        "warm cream cotton paper texture, subtle grain, blank, full frame, top-down flat lay, "
        "edge to edge texture, no objects, no edges, no shadows"
    ),
    "poster-v2": (
        "pale off-white risograph paper texture, faint pink halftone grain, blank, full frame, "
        "top-down flat lay, edge to edge texture, no objects, no edges, no shadows"
    ),
    "newsprint-v2": (
        "grey newsprint paper texture, fine fibres, blank, full frame, top-down flat lay, "
        "edge to edge texture, no objects, no edges, no shadows"
    ),
    "receipt-v2": (
        "smooth cool white paper texture, macro, faint grain, blank, full frame, top-down flat "
        "lay, edge to edge texture, no objects, no edges, no shadows"
    ),
    "wall-v2": (
        "rough grey concrete wall texture, weathered, blank, full frame, top-down flat lay, "
        "edge to edge texture, no objects, no edges, no shadows"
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


# How hard a surface frame follows its guide. The guide's layout layer is blank
# wherever there is no mark, and a blank sketch held hard is an instruction to
# keep the frame one flat material: at control 1.0 a 768 x 480 frame paints a
# sheet, fold or envelope into the empty space, at 2.0 none, and the ten marks
# still read as themselves (bench20, bench21, bench22).
SURFACE_CONTROL = 2.0

SURFACE_STYLES: tuple[SurfaceStyle, ...] = (
    # The model draws no legible Hebrew from a sketch (docs/ZERO_DOM.md §2,
    # bench8); its glyph difference at gain 1.3 keeps the letters readable at an
    # ink height of 32 model px on a paper-only prompt (bench11).
    SurfaceStyle("letterpress", "paper-v4", control=SURFACE_CONTROL, glyph_gain=1.3),
    SurfaceStyle("poster", "poster-v2", control=SURFACE_CONTROL, glyph_gain=1.3),
    SurfaceStyle("newsprint", "newsprint-v2", control=SURFACE_CONTROL, glyph_gain=1.3),
    SurfaceStyle("receipt", "receipt-v2", control=SURFACE_CONTROL, glyph_gain=1.3),
    SurfaceStyle("wall", "wall-v2", control=SURFACE_CONTROL, glyph_gain=1.3),
)

SURFACE_BY_ID: dict[str, SurfaceStyle] = {style.id: style for style in SURFACE_STYLES}
