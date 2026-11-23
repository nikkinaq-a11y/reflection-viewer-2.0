import {
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  LinearFilter,
  RepeatWrapping,
  SRGBColorSpace,
  TextureLoader,
  type Texture,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

/**
 * The real-world surfaces that set this app apart from the Reflection Viewer: photo-scanned
 * paint, concrete and plaster in place of flat colours, eased pedestal edges, and baked
 * corner shading for the ambient occlusion three.js does not compute.
 *
 * Every map is CC0 from Poly Haven (polyhaven.com), pre-processed offline — see
 * public/textures/README.md. They ship with the app, so it still works fully offline.
 *
 * UVs are rewritten to **metres** (`worldUv`), so one texture instance serves every wall,
 * pedestal and plinth at a true, consistent scale whatever its size. A 40 cm pedestal and
 * an 8 m wall carry the same paint grain.
 */

const loader = new TextureLoader();
const cache = new Map<string, Texture>();

function tex(name: string, srgb = false): Texture {
  let t = cache.get(name);
  if (t) return t;
  // Relative, like every other asset, so the build works from a subfolder or Tauri.
  t = loader.load(`./textures/${name}.jpg`);
  t.wrapS = t.wrapT = RepeatWrapping;
  // The floor is seen at grazing angles in every preset; without anisotropy it smears.
  t.anisotropy = 16;
  if (srgb) t.colorSpace = SRGBColorSpace;
  cache.set(name, t);
  return t;
}

export type SurfaceSet = { map: Texture; normalMap: Texture; roughnessMap: Texture };

/** Gallery paint over plaster — walls, and (at a finer tile) painted MDF pedestals. */
export const paintMaps = (): SurfaceSet => ({
  map: tex('wall_albedo', true),
  normalMap: tex('wall_normal'),
  roughnessMap: tex('wall_rough'),
});

/** Painted MDF — the wall's grain and finish, its own colour variation (finer mottling). */
export const pedestalMaps = (): SurfaceSet => ({
  map: tex('pedestal_albedo', true),
  normalMap: tex('wall_normal'),
  roughnessMap: tex('wall_rough'),
});

/** Sealed, worn indoor concrete. */
export const concreteMaps = (): SurfaceSet => ({
  map: tex('floor_albedo', true),
  normalMap: tex('floor_normal'),
  roughnessMap: tex('floor_rough'),
});

/**
 * Rescale a box's UVs from 0–1 per face to metres ÷ tile size, with an offset so two
 * pedestals never show the identical patch of paint.
 *
 * BoxGeometry and RoundedBoxGeometry both lay faces out as six equal runs, in the order
 * +x, −x, +y, −y, +z, −z, with U/V running along (depth, height), (width, depth) and
 * (width, height) respectively.
 */
export function worldUv<G extends BufferGeometry>(
  geometry: G,
  w: number,
  h: number,
  d: number,
  tileM: number,
  seed = 0,
): G {
  const uv = geometry.attributes.uv;
  const per = uv.count / 6;
  const dims: [number, number][] = [
    [d, h],
    [d, h],
    [w, d],
    [w, d],
    [w, h],
    [w, h],
  ];
  const ox = fract(seed * 0.6180339);
  const oy = fract(seed * 0.4142135);
  for (let i = 0; i < uv.count; i++) {
    const [su, sv] = dims[Math.min(5, Math.floor(i / per))];
    uv.setXY(i, (uv.getX(i) * su) / tileM + ox, (uv.getY(i) * sv) / tileM + oy);
  }
  uv.needsUpdate = true;
  return geometry;
}

const fract = (x: number) => x - Math.floor(x);

/** A box with world-scaled UVs — walls and floor. */
export function worldBox(w: number, h: number, d: number, tileM: number, seed = 0) {
  return worldUv(new BoxGeometry(w, h, d), w, h, d, tileM, seed);
}

/**
 * A box with eased edges and world-scaled UVs. Real plinths are never knife-edged; the
 * thin highlight a rounded edge catches is one of the strongest cues that a box is a
 * built object and not a render.
 */
export function easedBox(w: number, h: number, d: number, radius: number, tileM: number, seed = 0) {
  return worldUv(new RoundedBoxGeometry(w, h, d, 3, radius), w, h, d, tileM, seed);
}

/**
 * An alpha ramp for baked occlusion: opaque at the inside corner, falling off along v.
 * Used on thin black strips where walls meet the floor, and where walls meet each other.
 */
let ramp: Texture | null = null;
export function cornerRamp(): Texture {
  if (ramp) return ramp;
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 256;
  const g = c.getContext('2d')!;
  const img = g.createImageData(4, 256);
  for (let y = 0; y < 256; y++) {
    // Row 0 is the far end (v = 1 in the texture); the corner sits at the bottom (v = 0).
    const t = 1 - y / 255;
    // Fast near the corner, long soft tail — roughly what a real inside corner does.
    const a = Math.pow(1 - t, 3.2);
    for (let x = 0; x < 4; x++) {
      const k = (y * 4 + x) * 4;
      // three.js reads an alphaMap from the green channel, not alpha.
      img.data[k] = img.data[k + 1] = img.data[k + 2] = Math.round(a * 255);
      img.data[k + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  ramp = new CanvasTexture(c);
  ramp.magFilter = ramp.minFilter = LinearFilter;
  ramp.generateMipmaps = false;
  return ramp;
}

/**
 * The shading a box casts on the floor right around its foot: a rounded-rectangle falloff
 * from the footprint outward. `inner` is the footprint as a fraction of the quad.
 */
const footCache = new Map<string, Texture>();
export function footShade(innerU: number, innerV: number): Texture {
  const key = `${innerU.toFixed(3)}:${innerV.toFixed(3)}`;
  const hit = footCache.get(key);
  if (hit) return hit;
  const N = 128;
  const c = document.createElement('canvas');
  c.width = c.height = N;
  const g = c.getContext('2d')!;
  const img = g.createImageData(N, N);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      // Distance outside the footprint, normalised to the margin on each axis.
      const u = Math.abs((x + 0.5) / N - 0.5) * 2;
      const v = Math.abs((y + 0.5) / N - 0.5) * 2;
      const du = Math.max(0, (u - innerU) / (1 - innerU));
      const dv = Math.max(0, (v - innerV) / (1 - innerV));
      const d = Math.min(1, Math.hypot(du, dv));
      const a = Math.pow(1 - d, 2.6);
      const k = (y * N + x) * 4;
      // three.js reads an alphaMap from the green channel, not alpha.
      img.data[k] = img.data[k + 1] = img.data[k + 2] = Math.round(a * 255);
      img.data[k + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const t = new CanvasTexture(c);
  t.generateMipmaps = false;
  t.minFilter = LinearFilter;
  footCache.set(key, t);
  return t;
}
