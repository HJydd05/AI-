"""Adapters package — model provider abstraction layer."""

from app.adapters.base import ModelAdapter, ModelResponse
from app.adapters.deepseek import DeepSeekAdapter

__all__ = ["ModelAdapter", "ModelResponse", "DeepSeekAdapter"]
