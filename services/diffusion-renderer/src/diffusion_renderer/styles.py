"""Site Diffusion styles (docs/SITE_DIFFUSION.md §3): one row per material.

A style is data, never code. `prompt` is style-only - never civic content.
`control` is how hard the frame follows the page's edges (ControlNet scale);
`keep_luma` / `keep_chroma` are how much of the captured page's own lightness
and colour survive into the shown frame (0 = all generated, 1 = the page as
it is); `chroma_headroom` is how much more colourful (Lab chroma) than the page
a pixel may become, so a material tints the page and never floods it;
`separation` prints the result through the reader's palette (restyle.separate)
- the house print, every pixel paper or one of the site's inks; every other
style is a blend (restyle.blend): the page's own marks as they are, material
between them.
The faithful newspaper style keeps the site's own UI recognisable;
the heavier materials reinvent more of it.
"""

from __future__ import annotations

from dataclasses import dataclass

from .contract import PRINT_CONTRACT
from .screen import screen_ranks


@dataclass(frozen=True)
class Style:
    id: str
    label_he: str
    label_en: str
    prompt: str
    control: float
    keep_luma: float
    keep_chroma: float
    chroma_headroom: float
    separation: bool = False
    # Separated styles: distance between halftone dots, px of the frame (the
    # page at display size, so screen px).
    halftone_cell: int = 0

    def public(self, texture_width: int) -> dict[str, object]:
        """The catalogue row, with how the style prints, so a client that can
        print locally (docs/SITE_DIFFUSION.md §3a) prints it from this one
        definition - under which contract, at which width it may ask for the
        model's texture. A separated style prints through the palette's drums
        (`kind: separate`); every other style is the page with the model's
        material laid over it (`kind: blend`)."""
        label = {"he": self.label_he, "en": self.label_en}
        terms = {"contract": PRINT_CONTRACT, "textureWidth": texture_width}
        if self.separation:
            ranks = screen_ranks(self.halftone_cell).ravel().tolist() if self.halftone_cell else []
            print_row: dict[str, object] = {
                "kind": "separate",
                "cell": self.halftone_cell,
                "keepLuma": self.keep_luma,
                "ranks": ranks,
                **terms,
            }
        else:
            print_row = {
                "kind": "blend",
                "keepLuma": self.keep_luma,
                "keepChroma": self.keep_chroma,
                "chromaHeadroom": self.chroma_headroom,
                **terms,
            }
        return {"id": self.id, "label": label, "print": print_row}


STYLES: tuple[Style, ...] = (
    Style(
        id="riso",
        label_he="דפוס ריסו",
        label_en="Riso print",
        # The house print (agents/knesset-ranker/src/art.ts STYLE_PREFIX): every
        # generated plate on the site is made with this recipe.
        prompt=(
            "two-color risograph screenprint, black ink and pillarbox red on newsprint "
            "cream paper, coarse halftone dots, brutalist civic linocut engraving style, "
            "bold flat shapes, high contrast, grainy paper texture"
        ),
        control=1.0,
        keep_luma=0.9,
        keep_chroma=1.0,
        chroma_headroom=0.0,
        separation=True,
        halftone_cell=6,
    ),
    Style(
        id="press",
        label_he="עיתון",
        label_en="Press",
        prompt=(
            "letterpress newspaper page, black ink printed on warm off-white newsprint, "
            "halftone dots, fine paper grain, crisp printed rules and boxes, "
            "red spot colour ink, editorial print texture, flat, high detail"
        ),
        control=1.1,
        keep_luma=0.55,
        # All of the site's own colour: the press adds ink texture, never hue.
        keep_chroma=1.0,
        chroma_headroom=0.0,
    ),
    Style(
        id="clay",
        label_he="פלסטלינה",
        label_en="Clay",
        prompt=(
            "plasticine claymation diorama, soft sculpted clay shapes, pastel colours, "
            "handmade texture, fingerprints, studio lighting, tactile, 3d"
        ),
        control=0.9,
        keep_luma=0.15,
        keep_chroma=0.5,
        chroma_headroom=18.0,
    ),
    Style(
        id="woodcut",
        label_he="חיתוך עץ",
        label_en="Woodcut",
        prompt=(
            "woodcut print, bold carved black lines on cream paper, relief printmaking, "
            "hand-carved texture, high contrast ink, red second colour"
        ),
        control=1.0,
        keep_luma=0.35,
        keep_chroma=0.9,
        chroma_headroom=6.0,
    ),
)

DEFAULT_STYLE = "riso"
BY_ID: dict[str, Style] = {style.id: style for style in STYLES}
