"""Language registry and dependency-free language detection.

Supports the full multilingual matrix (not just EN<->ZH):
  - Script-based detection for non-Latin languages (CJK, Kana, Hangul,
    Cyrillic, Devanagari, Arabic, Thai, Hebrew, Greek).
  - Stopword-based scoring to disambiguate Latin-script languages
    (en / es / fr / pt / de / it / vi / id).

The registry is the single source of truth consumed by:
  - GET /api/languages (frontend dropdown)
  - Prompt construction in adapters
  - Request validation
"""

from __future__ import annotations

from dataclasses import dataclass


# ── Registry ───────────────────────────────────────────────────────


@dataclass(frozen=True)
class Language:
    """A supported translation language."""

    code: str          # BCP-47-ish short code used across the API
    name_en: str       # Name used inside model prompts (must be unambiguous)
    name_native: str   # Native display name for the UI
    name_zh: str       # Chinese display name for the UI


#: Ordered so the most-used languages surface first in the UI dropdown.
LANGUAGES: tuple[Language, ...] = (
    Language("zh", "Simplified Chinese", "简体中文", "简体中文"),
    Language("zh-Hant", "Traditional Chinese", "繁體中文", "繁体中文"),
    Language("en", "English", "English", "英语"),
    Language("ja", "Japanese", "日本語", "日语"),
    Language("ko", "Korean", "한국어", "韩语"),
    Language("ru", "Russian", "Русский", "俄语"),
    Language("hi", "Hindi", "हिन्दी", "印地语"),
    Language("es", "Spanish", "Español", "西班牙语"),
    Language("es-MX", "Mexican Spanish", "Español (México)", "西班牙语（墨西哥）"),
    Language("pt", "Portuguese", "Português", "葡萄牙语"),
    Language("pt-BR", "Brazilian Portuguese", "Português (Brasil)", "葡萄牙语（巴西）"),
    Language("fr", "French", "Français", "法语"),
    Language("de", "German", "Deutsch", "德语"),
    Language("it", "Italian", "Italiano", "意大利语"),
    Language("ar", "Arabic", "العربية", "阿拉伯语"),
    Language("th", "Thai", "ไทย", "泰语"),
    Language("vi", "Vietnamese", "Tiếng Việt", "越南语"),
    Language("id", "Indonesian", "Bahasa Indonesia", "印尼语"),
)

LANGUAGE_BY_CODE: dict[str, Language] = {lang.code: lang for lang in LANGUAGES}

#: Default target used when a flip is required but no better option exists.
DEFAULT_TARGET = "zh"
DEFAULT_SOURCE_FALLBACK = "en"


def is_supported(code: str) -> bool:
    """Is ``code`` a language we can translate to/from?"""
    return code in LANGUAGE_BY_CODE


def language_name(code: str) -> str:
    """Prompt-facing English name for ``code``.

    Falls back to the raw code so an unknown-but-valid ISO code still
    produces a usable prompt rather than an error.
    """
    lang = LANGUAGE_BY_CODE.get(code)
    return lang.name_en if lang else code


def base_code(code: str) -> str:
    """Strip a region subtag: ``es-MX`` -> ``es``, ``zh-Hant`` -> ``zh``."""
    return code.split("-", 1)[0]


# ── Script detection ───────────────────────────────────────────────

#: (language code, inclusive codepoint ranges) — checked in order.
_SCRIPT_RANGES: tuple[tuple[str, tuple[tuple[int, int], ...]], ...] = (
    # Kana is checked before Han: Japanese text mixes Kanji with Kana,
    # so the presence of any Kana is a strong Japanese signal.
    ("ja", ((0x3040, 0x309F), (0x30A0, 0x30FF), (0x31F0, 0x31FF))),
    ("ko", ((0xAC00, 0xD7AF), (0x1100, 0x11FF), (0x3130, 0x318F))),
    ("zh", ((0x4E00, 0x9FFF), (0x3400, 0x4DBF), (0xF900, 0xFAFF))),
    ("ru", ((0x0400, 0x04FF), (0x0500, 0x052F))),
    ("hi", ((0x0900, 0x097F),)),
    ("ar", ((0x0600, 0x06FF), (0x0750, 0x077F))),
    ("th", ((0x0E00, 0x0E7F),)),
    ("he", ((0x0590, 0x05FF),)),
    ("el", ((0x0370, 0x03FF),)),
)

#: Shared CJK/fullwidth punctuation — never a language signal on its own.
_NEUTRAL_PUNCT = ((0x3000, 0x303F), (0xFF00, 0xFF6F))


def _in_ranges(code: int, ranges: tuple[tuple[int, int], ...]) -> bool:
    return any(lo <= code <= hi for lo, hi in ranges)


# ── Latin-script disambiguation ────────────────────────────────────

#: High-frequency function words. Deliberately small and high-signal —
#: words shared across languages (e.g. "no", "la") are weighted by being
#: present in several sets, which cancels out in the argmax.
_STOPWORDS: dict[str, frozenset[str]] = {
    "en": frozenset(
        "the a an and or but is are was were be been to of in on for with "
        "that this it as at by from have has not you we they".split()
    ),
    "es": frozenset(
        "el la los las un una y o pero es son era ser de en con que por para "
        "no se lo su como más este esta muy".split()
    ),
    "fr": frozenset(
        "le la les un une et ou mais est sont être de dans avec que pour ne "
        "pas ce cette son ses au aux du des plus".split()
    ),
    "pt": frozenset(
        "o a os as um uma e ou mas é são ser de em com que para não se seu "
        "sua como mais este esta muito do da".split()
    ),
    "de": frozenset(
        "der die das ein eine und oder aber ist sind sein von in mit dass "
        "für nicht sich auch auf zu den dem als".split()
    ),
    "it": frozenset(
        "il lo la i gli le un una e o ma è sono essere di in con che per non "
        "si suo come più questo questa molto".split()
    ),
    "vi": frozenset(
        "và của là các một những trong cho được không với người này đó khi "
        "có thì để nhưng cũng đã".split()
    ),
    "id": frozenset(
        "dan atau yang di ke dari untuk dengan tidak ini itu adalah pada "
        "akan sudah bisa juga dalam oleh".split()
    ),
}

#: Diacritics that strongly indicate a specific Latin-script language.
_DIACRITIC_HINTS: dict[str, str] = {
    "ñ": "es", "¿": "es", "¡": "es",
    "ç": "fr", "œ": "fr",
    "ã": "pt", "õ": "pt",
    "ß": "de", "ü": "de", "ö": "de", "ä": "de",
}


def _score_latin(text: str) -> str:
    """Pick the most likely Latin-script language via stopwords + diacritics."""
    lowered = text.lower()
    tokens = [t.strip(".,;:!?\"'()[]{}«»—–") for t in lowered.split()]
    tokens = [t for t in tokens if t]

    scores: dict[str, float] = {code: 0.0 for code in _STOPWORDS}

    for token in tokens:
        for code, words in _STOPWORDS.items():
            if token in words:
                scores[code] += 1.0

    # Diacritics are weighted lower than stopwords but break near-ties.
    for ch, code in _DIACRITIC_HINTS.items():
        if ch in lowered:
            scores[code] = scores.get(code, 0.0) + 0.5

    best = max(scores, key=lambda c: scores[c])
    # No signal at all (e.g. a single unknown word) — default to English.
    return best if scores[best] > 0 else DEFAULT_SOURCE_FALLBACK


# ── Public detection API ───────────────────────────────────────────


def detect_lang(text: str) -> str:
    """Detect the dominant language of ``text``.

    Non-Latin scripts win by character-share (threshold 10%, which keeps
    mixed text like "请把 hello world 翻译一下" correctly Chinese). Pure
    Latin-script text falls through to stopword scoring.
    """
    if not text:
        return DEFAULT_SOURCE_FALLBACK

    meaningful = [ch for ch in text if not ch.isspace()]
    if not meaningful:
        return DEFAULT_SOURCE_FALLBACK

    # Punctuation shared across scripts must not sway the ratio.
    scoreable = [
        ch for ch in meaningful if not _in_ranges(ord(ch), _NEUTRAL_PUNCT)
    ]
    if not scoreable:
        return DEFAULT_SOURCE_FALLBACK

    total = len(scoreable)
    for code, ranges in _SCRIPT_RANGES:
        hits = sum(1 for ch in scoreable if _in_ranges(ord(ch), ranges))
        if hits / total >= 0.10:
            return code

    return _score_latin(text)


def resolve_direction(
    source_lang: str,
    target_lang: str,
    text: str,
) -> tuple[str, str]:
    """Resolve the effective (source, target) translation pair.

    - ``source_lang="auto"`` triggers detection from ``text``.
    - If source and target collapse to the same language (e.g. Chinese
      input with ``target_lang="zh"``), the target is flipped so the user
      always gets a real translation instead of an echo of the input.
      Chinese flips to English and anything else flips to Chinese, which
      matches this product's primary EN<->ZH use case.
    """
    src = detect_lang(text) if source_lang == "auto" else source_lang

    tgt = target_lang
    if base_code(src) == base_code(tgt):
        tgt = DEFAULT_SOURCE_FALLBACK if base_code(src) == "zh" else DEFAULT_TARGET

    return src, tgt
