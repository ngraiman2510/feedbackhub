"""QR codes for form links. Owned by the Forms module."""

import io
import re
import unicodedata
from dataclasses import dataclass
from typing import Literal, TypeAlias

import segno

QRFormat: TypeAlias = Literal["png", "svg"]

# Level Q survives about 25% damage, which suits printed codes. The minimum allowed is M.
ERROR_CORRECTION = "q"
# The QR standard's quiet zone, in modules. Scanners may fail without it.
QUIET_ZONE = 4
# A typical form link gives about 1,000 pixels: 8.5 cm (3.4 in) at 300 DPI.
PNG_SCALE = 25
PNG_DPI = 300
SVG_SCALE = 10

MEDIA_TYPES: dict[QRFormat, str] = {"png": "image/png", "svg": "image/svg+xml"}


@dataclass(frozen=True)
class QRImage:
    """A generated image, ready to send as a download."""

    content: bytes
    media_type: str
    filename: str


def _filename(title: str, image_format: QRFormat) -> str:
    """Build a file name from the form title, using only a-z, 0-9, and hyphens."""
    ascii_title = unicodedata.normalize("NFKD", title).encode("ascii", "ignore").decode()
    stem = re.sub(r"[^a-z0-9]+", "-", ascii_title.lower())[:50].strip("-")
    return f"{stem or 'form'}-qr.{image_format}"


def generate_qr(url: str, title: str, image_format: QRFormat) -> QRImage:
    """Encode `url` as a black and white QR code."""
    code = segno.make(url, error=ERROR_CORRECTION, micro=False)
    buffer = io.BytesIO()
    if image_format == "png":
        code.save(buffer, kind="png", scale=PNG_SCALE, border=QUIET_ZONE, dpi=PNG_DPI)
    else:
        # SVG backgrounds are transparent by default, which breaks scanning on dark surfaces.
        code.save(buffer, kind="svg", scale=SVG_SCALE, border=QUIET_ZONE, light="white")
    return QRImage(buffer.getvalue(), MEDIA_TYPES[image_format], _filename(title, image_format))
