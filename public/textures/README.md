# Room textures

All CC0 (public domain) from [Poly Haven](https://polyhaven.com) — free to ship, no attribution
required (credited here anyway). 2K JPG downloads, pre-processed offline:

| File | Source | Processing |
|---|---|---|
| `wall_albedo.jpg` | `beige_wall_001` (Dimitrios Savva, Rico Cilliers) + `white_plaster_02`, `plaster_grey_04` (Rob Tuytel) | `scripts/prep-textures.py`: near-white (mean ~238), paint grain + broad plaster patches + mid mottling (tone σ ≈ 4 levels), with a faint warm/cool drift. Tinted in-app by `STUDIO_THEMES.wall`. |
| `pedestal_albedo.jpg` | same three scans | same script, finer mottling for rolled paint on MDF (tone σ ≈ 4). Tinted by `STUDIO_THEMES.pedestal` / `base` / `plinth`. |
| `wall_normal.jpg` | `beige_wall_001` nor_gl | as downloaded |
| `wall_rough.jpg` | `beige_wall_001` rough | levelled to mean 0.88, contrast ×0.5 |
| `floor_albedo.jpg` | `concrete_floor_worn_001` (Dimitrios Savva, Rico Cilliers) | luminance re-centred on the old floor colour `#8a857c`, contrast ×1.15 |
| `floor_normal.jpg` | `concrete_floor_worn_001` nor_gl | as downloaded |
| `floor_rough.jpg` | `concrete_floor_worn_001` rough | levelled to mean 0.50 (sealed concrete), contrast ×1.2 |

All three source scans cover 3 m × 3 m, except `white_plaster_02` (1 m). Tile sizes in the scene
are in `SURFACES` (`src/scene/presets.ts`). Pedestals and the plinth use `pedestal_albedo` with the wall's
normal/roughness at a 1.2 m tile and a weaker normal: rolled paint on MDF.
