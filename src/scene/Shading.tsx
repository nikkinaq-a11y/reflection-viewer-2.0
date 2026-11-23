import { useMemo } from 'react';
import { DoubleSide, Matrix4, Quaternion, Vector3 } from 'three';
import { SURFACES } from './presets';
import { cornerRamp, footShade } from './surfaces';

/**
 * Baked ambient occlusion — the soft darkening real rooms have wherever surfaces meet,
 * which three.js does not compute. Thin black decals with a falloff alpha; cheap enough
 * to draw twice a frame (the acrylic's reflection pass sees them too, as it should).
 */

/** Lifts a decal off the surface it lies on, clear of z-fighting at a distance. */
export const EPS = 0.0015;

type V3 = [number, number, number];

/**
 * A strip of baked occlusion along one inside corner. `corner` is the midpoint of the
 * corner line, `along` runs down it, `out` points across the surface away from the
 * corner; the strip is darkest at the corner and fades out over `reach` metres.
 */
export function CornerShade({ corner, along, out, length, reach, opacity }: {
  corner: V3;
  along: V3;
  out: V3;
  length: number;
  reach: number;
  opacity: number;
}) {
  const { position, quaternion } = useMemo(() => {
    const x = new Vector3(...along);
    const y = new Vector3(...out);
    const z = new Vector3().crossVectors(x, y);
    const q = new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(x, y, z));
    const p = new Vector3(...corner).addScaledVector(y, reach / 2);
    return { position: p, quaternion: q };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [corner.join(), along.join(), out.join(), reach]);

  return (
    <mesh position={position} quaternion={quaternion} renderOrder={1}>
      <planeGeometry args={[length, reach]} />
      <meshBasicMaterial
        color="#000000"
        alphaMap={cornerRamp()}
        transparent
        opacity={opacity}
        depthWrite={false}
        side={DoubleSide}
        toneMapped={false}
      />
    </mesh>
  );
}

/**
 * The soft darkening on the floor right around a box's foot — light the box blocks from
 * reaching the floor beside it. Shadow maps miss it: it comes from the whole sky of
 * indirect light, not from any one lamp.
 */
export function FootShade({ w, d, y = 0, margin = SURFACES.footShade.marginM, opacity = SURFACES.footShade.opacity }: {
  w: number;
  d: number;
  y?: number;
  margin?: number;
  opacity?: number;
}) {
  const W = w + 2 * margin;
  const D = d + 2 * margin;
  return (
    <mesh position={[0, y + 0.0015, 0]} rotation={[-Math.PI / 2, 0, 0]} renderOrder={1}>
      <planeGeometry args={[W, D]} />
      <meshBasicMaterial
        color="#000000"
        alphaMap={footShade(w / W, d / D)}
        transparent
        opacity={opacity}
        depthWrite={false}
        toneMapped={false}
      />
    </mesh>
  );
}

