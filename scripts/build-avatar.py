"""Regenerate the resolution-matched mobile drawer portraits (requires Pillow)."""
from pathlib import Path
from PIL import Image

assets = Path(__file__).resolve().parents[1] / "site" / "assets"
with Image.open(assets / "portrait.webp") as original:
    for size in (68, 136):
        image = original.convert("RGB").resize((size, size), Image.Resampling.LANCZOS)
        target = assets / f"portrait-avatar-{size}.webp"
        image.save(target, format="WEBP", lossless=True, method=6)
        with Image.open(target) as encoded:
            assert encoded.size == image.size and encoded.tobytes() == image.tobytes()
        print(target.name, target.stat().st_size)
