"""Renderer configuration: environment over defaults, never literals in the pipeline."""

from __future__ import annotations

import os
from dataclasses import dataclass

# Spec §15.3: fixed and style-only - no civic content, no text, no symbols.
# Versioned so a frame's look is traceable to the prompt that made it; chosen
# by side-by-side renders of the same guide against the broadsheet palette
# (ivory paper, black ink, red only where the DOM puts it).
PROMPTS: dict[str, str] = {
    "taruu-v1": (
        "civic information landscape, municipal cartographic interface, "
        "architectural planning diagram, clean black white and warm ivory paper, "
        "thin technical grid, precise red accents, subtle urban topology, "
        "editorial civic design, minimal, stable composition, ink wash territories, "
        "no text, no typography, no numbers, no symbols, no flags, no people, no logos"
    ),
    "taruu-v2": (
        "vintage topographic survey map, black ink contour lines on cream paper, "
        "engraved cartography, subtle paper texture, monochrome, delicate linework"
    ),
}
CURRENT_PROMPT = "taruu-v2"


@dataclass(frozen=True)
class RendererConfig:
    # openrail++ (commercial use permitted under its use restrictions); one-step,
    # 328M-parameter UNet with a tiny autoencoder.
    model_repo: str = "IDKiro/sdxs-512-dreamshaper"
    # Its sketch ControlNet (openrail++): black strokes on white guide the frame.
    controlnet_repo: str = "IDKiro/sdxs-512-dreamshaper-sketch"
    prompt_version: str = CURRENT_PROMPT
    seed: int = 20260927
    # How strongly the frame follows the guide's lines (ControlNet scale).
    default_control: float = 0.9
    host: str = "127.0.0.1"
    port: int = 8790
    jpeg_quality: int = 82
    # Largest guide frame accepted, pixels per side; bigger requests are refused.
    max_side: int = 768
    # The model's native width: a restyle frame is downsized to it for the model
    # only; blending and separation run at the frame's own resolution.
    model_width: int = 512
    # Largest restyle frame accepted, pixels per side - the page at display size.
    max_frame_side: int = 2048
    # A local print's texture frame width (docs/SITE_DIFFUSION.md §3a, phase B):
    # the model's texture only, so the width is chosen by texture rate, not by
    # type fidelity - the page's own lightness prints the type.
    texture_width: int = 256

    @property
    def prompt(self) -> str:
        return PROMPTS[self.prompt_version]

    @classmethod
    def from_env(cls) -> RendererConfig:
        base = cls()
        return cls(
            model_repo=os.environ.get("DIFFUSION_MODEL_REPO", base.model_repo),
            prompt_version=os.environ.get("DIFFUSION_PROMPT", base.prompt_version),
            seed=int(os.environ.get("DIFFUSION_SEED", base.seed)),
            default_control=float(os.environ.get("DIFFUSION_CONTROL", base.default_control)),
            host=os.environ.get("DIFFUSION_HOST", base.host),
            port=int(os.environ.get("DIFFUSION_PORT", base.port)),
            texture_width=int(os.environ.get("DIFFUSION_TEXTURE_WIDTH", base.texture_width)),
            max_side=int(os.environ.get("DIFFUSION_MAX_SIDE", base.max_side)),
        )
