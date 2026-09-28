"""One-step sketch-conditioned generation over a semantic guide frame (spec §15).

The civic field's deterministic layout is drawn as a line sketch - region
outlines, spokes, the hub - and a one-step distilled model (SDXS-512) with its
sketch ControlNet paints a frame that follows those lines. The model never
sees civic data, only shapes, and the DOM above the frame stays authoritative.

SDXS is distilled for its final timestep only, so partial-noise img2img smears;
structure comes from the ControlNet instead, generating from noise in one step.
Two things keep a stream coherent frame to frame: the prompt embedding is
computed once, and the starting noise is not random per frame but a point on a
closed loop between two fixed noise fields - cos(θ)·n₀ + sin(θ)·n₁ stays a unit
Gaussian - so a slowly advancing phase makes the texture drift continuously
while the sketch holds the structure still.
"""

from __future__ import annotations

import time
from dataclasses import dataclass

import torch
from diffusers import ControlNetModel, StableDiffusionControlNetPipeline
from PIL import Image, ImageOps

from . import noise
from .config import RendererConfig
from .inks import Gain, Inks, Planes, gain_of, look_of


@dataclass(frozen=True)
class Frame:
    image: Image.Image
    latency_ms: float


def pick_device() -> torch.device:
    if torch.backends.mps.is_available():
        return torch.device("mps")
    if torch.cuda.is_available():
        return torch.device("cuda")
    return torch.device("cpu")


SNAP_GRID = 8
SNAP_MIN = 64


def snap(value: int) -> int:
    """Latent space works in multiples of 8 pixels; round down, never below 64."""
    return max(SNAP_MIN, value - value % SNAP_GRID)


def to_control(guide: Image.Image) -> Image.Image:
    """The ControlNet reads black strokes on white, three channels."""
    gray = ImageOps.grayscale(guide)
    return Image.merge("RGB", (gray, gray, gray))


class GuideRenderer:
    """Loads the model once; renders guide sketches into styled frames."""

    def __init__(self, config: RendererConfig) -> None:
        self.config = config
        self.device = pick_device()
        self.dtype = torch.float16 if self.device.type != "cpu" else torch.float32
        controlnet = ControlNetModel.from_pretrained(config.controlnet_repo, torch_dtype=self.dtype)
        self.pipe = StableDiffusionControlNetPipeline.from_pretrained(
            config.model_repo,
            controlnet=controlnet,
            torch_dtype=self.dtype,
            safety_checker=None,
            requires_safety_checker=False,
        ).to(self.device)
        self.pipe.set_progress_bar_config(disable=True)
        self._embeds: dict[str, torch.Tensor] = {}
        self.prompt_embeds = self.embeds_for(config.prompt)
        self._noise: dict[tuple[int, int, tuple[int, int]], tuple[torch.Tensor, ...]] = {}
        self._paper: dict[tuple[int, int, tuple[int, int, int]], torch.Tensor] = {}

    def embeds_for(self, prompt: str) -> torch.Tensor:
        """A prompt's embedding, computed once: every style is a cached row."""
        if prompt not in self._embeds:
            self._embeds[prompt], _ = self.pipe.encode_prompt(
                prompt, self.device, 1, do_classifier_free_guidance=False
            )
        return self._embeds[prompt]

    def _noise_at(
        self, width: int, height: int, phase: float, origin: tuple[int, int] = (0, 0)
    ) -> torch.Tensor:
        """The noise at `phase` on the loop, cropped from the document's field at `origin`."""
        key = (width, height, origin)
        if key not in self._noise:
            channels = self.pipe.unet.config.in_channels
            self._noise[key] = tuple(
                noise.crop(self.config.seed, field, channels, width, height, origin).to(
                    self.device, self.dtype
                )
                for field in (0, 1)
            )
        first, second = self._noise[key]
        return noise.at_phase(first, second, phase)

    @torch.inference_mode()
    def render(
        self,
        guide: Image.Image,
        control_scale: float,
        phase: float = 0.0,
        prompt: str | None = None,
        origin: tuple[int, int] = (0, 0),
    ) -> Frame:
        started = time.perf_counter()
        width, height = snap(guide.width), snap(guide.height)
        control = to_control(guide).resize((width, height), Image.Resampling.BILINEAR)
        image = self.pipe(
            prompt_embeds=self.embeds_for(prompt) if prompt else self.prompt_embeds,
            image=control,
            width=width,
            height=height,
            num_inference_steps=1,
            guidance_scale=0.0,
            controlnet_conditioning_scale=control_scale,
            latents=self._noise_at(width, height, phase, origin),
            output_type="pil",
        ).images[0]
        if self.device.type == "mps":
            torch.mps.synchronize()
        return Frame(image=image, latency_ms=(time.perf_counter() - started) * 1000)

    def _encode(self, image: Image.Image) -> torch.Tensor:
        """An image in the model's latent space, as its denoised latents are."""
        pixels = self.pipe.image_processor.preprocess(image).to(self.device, self.dtype)
        return self.pipe.vae.encode(pixels).latents * self.pipe.vae.config.scaling_factor

    def _paper_latent(self, width: int, height: int, paper: tuple[int, int, int]) -> torch.Tensor:
        key = (width, height, paper)
        if key not in self._paper:
            self._paper[key] = self._encode(Image.new("RGB", (width, height), paper))
        return self._paper[key]

    @torch.inference_mode()
    def render_glyphs(
        self,
        planes: Planes,
        control_scale: float,
        phase: float,
        prompt: str,
        glyph_gain: Gain,
        red_gain: Gain,
        inks: Inks,
        origin: tuple[int, int] = (0, 0),
    ) -> Frame:
        """A surface whose letters and red the model keeps (docs/ZERO_DOM.md §2,
        docs/REAL_TIME_DIFFUSION_UI.md §13.3).

        The one-step model does not draw legible Hebrew from a sketch at any
        size: its ControlNet reads rows of glyphs as slabs. So the ControlNet
        follows the layout layer alone - marks, rules, no text - and the inks
        enter as their own latent difference, E(look) - E(paper), the look
        being the paper with the glyph ink and the red drum where the guide
        lays them, added to the model's denoised latent before its decoder,
        each ink at its own gain by latent cell. One encoder pass. The letters
        keep their strokes and the red its hue; the paper, the marks and the
        print around them are the model's, and every pixel is the model's
        decoder output.
        """
        started = time.perf_counter()
        width, height = snap(planes.size[0]), snap(planes.size[1])
        control = to_control(planes.layout).resize((width, height), Image.Resampling.BILINEAR)
        latents = self.pipe(
            prompt_embeds=self.embeds_for(prompt),
            image=control,
            width=width,
            height=height,
            num_inference_steps=1,
            guidance_scale=0.0,
            controlnet_conditioning_scale=control_scale,
            latents=self._noise_at(width, height, phase, origin),
            output_type="latent",
        ).images
        delta = self._encode(look_of(planes, inks, (width, height))) - self._paper_latent(
            width, height, inks.paper
        )
        cell = self.pipe.vae_scale_factor
        gain = torch.from_numpy(
            gain_of(planes, glyph_gain, red_gain, (width // cell, height // cell))
        ).to(self.device, self.dtype)[None, None]
        pixels = self.pipe.vae.decode(
            (latents + gain * delta) / self.pipe.vae.config.scaling_factor, return_dict=False
        )[0]
        image = self.pipe.image_processor.postprocess(pixels, output_type="pil")[0]
        if self.device.type == "mps":
            torch.mps.synchronize()
        return Frame(image=image, latency_ms=(time.perf_counter() - started) * 1000)
