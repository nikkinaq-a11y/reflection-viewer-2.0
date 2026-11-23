import { useMemo } from 'react';
import { useViewer } from '../store';
import { PANEL_Z, STUDIO_THEMES, SURFACES } from './presets';
import { Plinth } from './Pedestal';
import { concreteMaps, paintMaps, worldBox } from './surfaces';
import { CornerShade, EPS } from './Shading';

/**
 * The room from BP_RoomRig / the Cube..Cube5 wall actors.
 *
 * Two things differ from the baseline viewer. The back wall sits immediately behind the
 * acrylic rather than metres away, because the sheet is mounted on it and any gap shows
 * as a dark band around the edges. And the room only extends *forward* of the sheet: the
 * mirrored camera renders from behind the plane looking out, so anything modelled behind
 * it is geometry nobody will ever see, paid for twice a frame.
 *
 * Marketing Viewer: the walls are photo-scanned paint over plaster and the floor is sealed
 * concrete (surfaces.ts), and every inside corner carries baked occlusion — the soft
 * darkening a real room always has where two surfaces meet, and the first thing missing
 * from a render that reads as a render.
 */
const ROOM = {
  width: 8,
  height: 4.5,
  /** How far the room runs out in front of the sheet. */
  depth: 7,
  thickness: 0.1,
  /** Clearance between the back wall's face and the sheet's face. */
  standoff: 0.08,
};

export function Studio() {
  const theme = useViewer((s) => s.studioTheme);
  const { wall: wallColor } = STUDIO_THEMES[theme];

  const { width, height, depth, thickness, standoff } = ROOM;

  // Back wall face sits behind the sheet; everything else is measured off that.
  const backFaceZ = PANEL_Z - standoff;
  const floorCentreZ = backFaceZ + depth / 2;
  // Inner faces of the side walls.
  const sideX = width / 2 - thickness / 2;

  const paint = paintMaps();
  const concrete = concreteMaps();
  const g = useMemo(
    () => ({
      floor: worldBox(width, thickness, depth, SURFACES.floorTileM, 1),
      back: worldBox(width, height, thickness, SURFACES.wallTileM, 2),
      side: worldBox(thickness, height, depth, SURFACES.wallTileM, 3),
    }),
    [width, height, depth, thickness],
  );

  const wallMat = (
    <meshStandardMaterial
      color={wallColor}
      {...paint}
      normalScale={[SURFACES.wallNormal, SURFACES.wallNormal]}
      roughness={1}
      metalness={0}
    />
  );

  const { floorWall, wallFloor, wallWall } = SURFACES.cornerShade;

  return (
    <group>
      {/* Floor */}
      <mesh receiveShadow position={[0, -thickness / 2, floorCentreZ]} geometry={g.floor}>
        {/* White: the concrete map already carries the floor's tone (STUDIO_THEMES.floor). */}
        <meshStandardMaterial
          color="#ffffff"
          {...concrete}
          normalScale={[SURFACES.floorNormal, SURFACES.floorNormal]}
          roughness={1}
          metalness={0}
        />
      </mesh>

      {/* Back wall — what the acrylic is mounted on, and the surround the print sits in */}
      <mesh receiveShadow position={[0, height / 2, backFaceZ - thickness / 2]} geometry={g.back}>
        {wallMat}
      </mesh>

      {/* Side walls */}
      <mesh receiveShadow position={[-width / 2, height / 2, floorCentreZ]} geometry={g.side}>
        {wallMat}
      </mesh>
      <mesh receiveShadow position={[width / 2, height / 2, floorCentreZ]} geometry={g.side}>
        {wallMat}
      </mesh>

      {/* Baked occlusion in every inside corner: wall-to-floor both ways, wall-to-wall. */}
      <CornerShade corner={[0, EPS, backFaceZ]} along={[1, 0, 0]} out={[0, 0, 1]} length={width} {...floorWall} />
      <CornerShade corner={[0, 0, backFaceZ + EPS]} along={[1, 0, 0]} out={[0, 1, 0]} length={width} {...wallFloor} />
      {[-1, 1].map((s) => (
        <group key={s}>
          <CornerShade
            corner={[s * sideX, EPS, floorCentreZ]}
            along={[0, 0, 1]}
            out={[-s, 0, 0]}
            length={depth}
            {...floorWall}
          />
          <CornerShade
            corner={[s * (sideX - EPS), 0, floorCentreZ]}
            along={[0, 0, 1]}
            out={[0, 1, 0]}
            length={depth}
            {...wallFloor}
          />
          <CornerShade
            corner={[s * sideX, height / 2, backFaceZ + EPS]}
            along={[0, 1, 0]}
            out={[-s, 0, 0]}
            length={height}
            {...wallWall}
          />
          <CornerShade
            corner={[s * (sideX - EPS), height / 2, backFaceZ]}
            along={[0, 1, 0]}
            out={[0, 0, 1]}
            length={height}
            {...wallWall}
          />
        </group>
      ))}

      <Plinth roomWidth={width - thickness} backFaceZ={backFaceZ} />
    </group>
  );
}
