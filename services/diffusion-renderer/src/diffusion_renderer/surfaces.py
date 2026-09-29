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

from .inks import RGB, Gain, Inks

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
    # The looks (docs/REAL_TIME_DIFFUSION_UI.md §13.2): the site's live-style
    # prompts (styles.py) restated as blank materials edge to edge, as the v2
    # materials are - the words and the red are the guide's, never the prompt's.
    "riso-v1": (
        "risograph screenprint newsprint cream paper texture, coarse halftone dot grain, "
        "grainy, blank, full frame, top-down flat lay, edge to edge texture, no objects, "
        "no edges, no shadows"
    ),
    "press-v1": (
        "warm off-white newsprint paper texture, fine paper grain, letterpress impression, "
        "editorial print, blank, full frame, top-down flat lay, edge to edge texture, "
        "no objects, no edges, no shadows"
    ),
    "clay-v1": (
        "pale plasticine clay surface texture, soft handmade, fingerprints, pastel, studio "
        "light, blank, full frame, top-down flat lay, edge to edge texture, no objects, "
        "no edges, no shadows"
    ),
    "woodcut-v1": (
        "cream paper texture with faint woodcut relief print grain, hand-carved texture, "
        "blank, full frame, top-down flat lay, edge to edge texture, no objects, no edges, "
        "no shadows"
    ),
    # The ink paper (docs/REAL_TIME_DIFFUSION_UI.md §13.3): the paper row's
    # prompt restated for black card, so the model paints a dark latent and
    # the settle keeps its grain (bench32: 3.7 against 0.5 when the paper
    # row's cream is settled to the ink).
    "paper-dark-v1": (
        "matte black card stock paper texture, subtle grain, blank, full frame, top-down "
        "flat lay, edge to edge texture, no objects, no edges, no shadows"
    ),
}


NO_GAIN = Gain(stroke=0.0, fill=0.0)
# The cream the glyph difference was benched on (bench11), black ink, and the
# site's press red (packages/design-tokens/src/press.ts `red`).
DEFAULT_INKS = Inks(paper=(238, 232, 218), ink=(0, 0, 0), red=(224, 48, 30))


@dataclass(frozen=True)
class SurfaceStyle:
    id: str
    prompt_version: str
    control: float
    # How strongly the guide's glyphs enter the model's latent (stroke 0: none,
    # the guide is one sketch). Above 0 the guide is three layers: its red
    # channel the layout the ControlNet follows, its green channel the glyphs,
    # its blue channel the red drum (inks.py), each ink at its own gain.
    glyph_gain: Gain = NO_GAIN
    red_gain: Gain = NO_GAIN
    # What the row prints with when the request sends no palette: the paper
    # its glyphs are encoded on and its bare pixels settle to, its glyph ink,
    # its red. The site's tokens ride the request's palette (paper, ink,
    # spots[0]) and take precedence, so the canvas prints the client's colours.
    inks: Inks = DEFAULT_INKS
    # What the look lays for the red drum where that is not the palette's red:
    # on the ink paper the decoder desaturates the red over a dark latent
    # (bench32), so the look lays a deep red that decodes to the palette's.
    # None: the look lays the palette's red itself.
    drum: RGB | None = None

    @property
    def prompt(self) -> str:
        return PROMPTS[self.prompt_version]


# How hard a surface frame follows its guide. The guide's layout layer is blank
# wherever there is no mark, and a blank sketch held hard is an instruction to
# keep the frame one flat material: at control 1.0 a 768 x 480 frame paints a
# sheet, fold or envelope into the empty space, at 2.0 none, and the ten marks
# still read as themselves (bench20, bench21, bench22).
SURFACE_CONTROL = 2.0
# The model draws no legible Hebrew from a sketch (docs/ZERO_DOM.md §2, bench8);
# its glyph difference at gain 1.3 keeps the letters readable at an ink height
# of 32 model px on a paper-only prompt (bench11), at every weight (bench24).
# The glyph ink is strokes and rules; a fill of it is not drawn.
GLYPH_GAIN = Gain(stroke=1.3, fill=1.3)
# The red drum (bench26, the site's palette): a stroke decodes to the
# palette's red at 1.0 as at 1.3; a fill at 1.3 decodes to (100, 2, 0), at 0.8
# to (174, 37, 5), at 0.65 to (200, 73, 20) against the red (224, 48, 30) - the
# nearest hue at 0.7, (192, 60, 14).
RED_GAIN = Gain(stroke=1.0, fill=0.7)
# The paper row's drum (bench33, A7's colour arm): read as the median of every
# pixel within the red's reach - what a reader sees of a red line or fill -
# the palette's red at the gains above decodes to (181, 59, 23) on a stroke
# and (190, 64, 21) on a fill, 45 and 39 levels under the token, its reddest
# tenth on the token; a warm light red laid at a full fill gain decodes
# nearest, (187, 63, 26) and (199, 61, 25), 40 and 29 under, its reddest
# tenth (225, 52, 14) and (227, 43, 13). The interior of a red decodes darker
# than its edge whatever is laid (bench25); the row lays this and the arm's
# allowance holds the rest.


# The ink paper (§13.3, bench32): the site's ink as the paper, its paper as
# the glyph ink, its red. Light glyphs hold at the floor on the dark latent
# (contrast 231 against 250 for the ink on paper, no halo) and the paper
# settles to the token. The red does not: the palette's red at the paper
# row's gains decodes to a salmon (221, 120, 95), and no gain of it reaches
# the red; a deep red laid for the drum at a higher gain does - (60, 0, 0)
# at stroke 2.4 and fill 2.0 decodes a stroke to (230, 45, 50), a fill to
# (244, 26, 55) punched and (220, 35, 49) with its glyphs printed over it,
# against (224, 48, 30).
DARK_INKS = Inks(paper=(25, 24, 22), ink=(253, 253, 252), red=(224, 48, 30))
DARK_DRUM: RGB = (60, 0, 0)
DARK_RED_GAIN = Gain(stroke=2.4, fill=2.0)


def _row(style_id: str, prompt_version: str) -> SurfaceStyle:
    return SurfaceStyle(
        style_id, prompt_version, SURFACE_CONTROL, glyph_gain=GLYPH_GAIN, red_gain=RED_GAIN
    )


def _dark_row(style_id: str, prompt_version: str) -> SurfaceStyle:
    """A row's dark twin: the ink paper, its drum laid deep at its own gains."""
    return SurfaceStyle(
        style_id,
        prompt_version,
        SURFACE_CONTROL,
        glyph_gain=GLYPH_GAIN,
        red_gain=DARK_RED_GAIN,
        inks=DARK_INKS,
        drum=DARK_DRUM,
    )


SURFACE_STYLES: tuple[SurfaceStyle, ...] = (
    _row("letterpress", "paper-v4"),
    # The ink paper: the colophon's, under every look (§13.3).
    _dark_row("letterpress-dark", "paper-dark-v1"),
    _row("poster", "poster-v2"),
    _row("newsprint", "newsprint-v2"),
    _row("receipt", "receipt-v2"),
    _row("wall", "wall-v2"),
    # The looks. Their ids end in "-look" because a surface id and a site style
    # id each mean one thing on the wire, and the site's are riso, press, clay,
    # woodcut.
    _row("riso-look", "riso-v1"),
    _row("press-look", "press-v1"),
    _row("clay-look", "clay-v1"),
    _row("woodcut-look", "woodcut-v1"),
)

SURFACE_BY_ID: dict[str, SurfaceStyle] = {style.id: style for style in SURFACE_STYLES}
