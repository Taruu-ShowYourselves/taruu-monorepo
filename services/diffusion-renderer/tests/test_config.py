import pytest

from diffusion_renderer.config import CURRENT_PROMPT, PROMPTS, RendererConfig


def test_current_prompt_exists_and_is_the_default():
    assert CURRENT_PROMPT in PROMPTS
    assert RendererConfig().prompt == PROMPTS[CURRENT_PROMPT]


def test_prompt_version_comes_from_the_environment(monkeypatch):
    monkeypatch.setenv("DIFFUSION_PROMPT", "taruu-v1")
    assert RendererConfig.from_env().prompt == PROMPTS["taruu-v1"]


def test_an_unknown_prompt_version_fails_loudly(monkeypatch):
    monkeypatch.setenv("DIFFUSION_PROMPT", "nope")
    with pytest.raises(KeyError):
        _ = RendererConfig.from_env().prompt


def test_the_largest_guide_side_comes_from_the_environment(monkeypatch):
    assert RendererConfig.from_env().max_side == RendererConfig().max_side
    monkeypatch.setenv("DIFFUSION_MAX_SIDE", "1536")
    assert RendererConfig.from_env().max_side == 1536
