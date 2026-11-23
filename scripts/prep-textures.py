"""
Build the painted-surface colour maps in public/textures/ from Poly Haven CC0 scans.

    python3 -E scripts/prep-textures.py <folder with the 2K *_diff_2k.jpg downloads> public/textures

Needs, from https://polyhaven.com (2K JPG, "Diffuse"):
  beige_wall_001_diff_2k.jpg     rolled paint — the fine grain        (3 m scan)
  white_plaster_02_diff_2k.jpg   plaster — broad, soft blotches       (1 m scan)
  plaster_grey_04_diff_2k.jpg    plaster — mid-size mottling          (1.5 m scan)

Writes wall_albedo.jpg and pedestal_albedo.jpg. Both are near-white and tinted in the app
by STUDIO_THEMES, so this only sets *variation*: how uneven the paint looks, in tone and in
a faint warm/cool drift, the way real gallery paint over patched plaster does. The normal
and roughness maps are the scans as downloaded / levelled (see public/textures/README.md).
"""
import sys

import numpy as np
from PIL import Image, ImageFilter

src, out = sys.argv[1], sys.argv[2]
N = 2048


def grey(name: str) -> Image.Image:
    return Image.open(f"{src}/{name}_diff_2k.jpg").convert("L")


def tiled(img: Image.Image, reps: int, blur: float) -> np.ndarray:
    """Tile a seamless scan reps × reps into one 2048 map, blur, return zero-mean float."""
    cell = img.resize((N // reps + 1, N // reps + 1), Image.LANCZOS)
    t = Image.new("L", (cell.width * reps, cell.height * reps))
    for i in range(reps):
        for j in range(reps):
            t.paste(cell, (i * cell.width, j * cell.height))
    t = t.crop((0, 0, N, N))
    if blur:
        t = t.filter(ImageFilter.GaussianBlur(blur))
    a = np.asarray(t, dtype=np.float32)
    return (a - a.mean()) / (a.std() + 1e-6)


def zero_mean(img: Image.Image) -> np.ndarray:
    a = np.asarray(img.resize((N, N), Image.LANCZOS), dtype=np.float32)
    return (a - a.mean()) / (a.std() + 1e-6)


def save(name: str, base: float, tone: np.ndarray, warm: np.ndarray) -> None:
    # tone: brightness variation in 8-bit levels; warm: + toward cream, − toward grey-blue.
    r = base + tone + warm * 1.0
    g = base + tone + warm * 0.25
    b = base + tone - warm * 0.9
    rgb = np.clip(np.stack([r, g, b], axis=-1), 0, 255).astype(np.uint8)
    Image.fromarray(rgb).save(f"{out}/{name}.jpg", quality=90)
    print(f"{name}: mean {rgb.mean():.1f}  tone std {tone.std():.2f}  warm std {warm.std():.2f}")


paint = zero_mean(grey("beige_wall_001"))      # the 3 m scan, one repeat
broad = tiled(grey("white_plaster_02"), 3, 10)  # 1 m scan → 3 m, soft
mottle = tiled(grey("plaster_grey_04"), 2, 3)   # 1.5 m scan → 3 m, mid-size

# Walls (3 m tile): patched-plaster unevenness under the paint, plus a drift in warmth that
# follows the broad patches but not exactly, so it reads as paint, not as a dirty overlay.
save(
    "wall_albedo",
    base=238,
    tone=paint * 2.2 + broad * 3.2 + mottle * 1.6,
    warm=broad * 1.3 - mottle * 0.6,
)

# Pedestals (1.2 m tile, so features are 0.4× the wall's): roller-painted MDF — finer
# mottling, a slightly stronger grain, less of the broad patching.
save(
    "pedestal_albedo",
    base=238,
    tone=paint * 2.6 + mottle * 2.4 + broad * 1.4,
    warm=mottle * 0.9 + broad * 0.6,
)
