import { useEffect, useMemo, useRef } from 'react';
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js';
import { Object3D, RectAreaLight, SpotLight } from 'three';
import { useViewer } from '../store';
import {
  KEY_POSITION,
  KEY_SPOT,
  LIGHT_LEVELS,
  LIGHT_PRESETS,
  PANEL_Z,
  REFLECTION_LIGHT_LEVEL,
  RIG_ORIGIN,
  STUDIO_THEMES,
  WALL_LIGHT,
  WALL_WASH,
} from './presets';
import { useRigOffset } from './rig';
import { usePanelGeometry } from './panelGeometry';

/**
 * Mirrors the UE RectLight rig. RectAreaLight is three.js's analogue of Unreal's
 * RectLight, but it renders black unless the LTC lookup textures are initialised once
 * before any rect light is created.
 */
RectAreaLightUniformsLib.init();

/** The shadow-casting spot sits exactly at the key and aims where it does. */
const SHADOW_SPOT = { position: KEY_POSITION, aimAt: RIG_ORIGIN };

export function Lighting() {
  const lights = useViewer((s) => s.lights);
  // The brightness slider: one multiplier on every lamp, as in the baseline viewer.
  const k = LIGHT_LEVELS[useViewer((s) => s.lightLevel)] ?? 1;
  const spot = useRef<SpotLight>(null);
  const spotTarget = useRef<Object3D>(null);

  // A spotLight aims at its `target` object, which must itself be in the scene graph.
  useEffect(() => {
    if (spot.current && spotTarget.current) spot.current.target = spotTarget.current;
  }, []);

  // Rect lights are not JSX-declarative-friendly for target aiming, so build them once
  // and mutate intensity/visibility on state change.
  const objects = useMemo(
    () =>
      LIGHT_PRESETS.map((p) => {
        const l = new RectAreaLight(p.color, p.intensity, p.width, p.height);
        l.position.set(...p.position);

        // RectAreaLight emits along its local -Z, which is exactly where Object3D.lookAt
        // points, so aiming and orienting are the same operation. A preset can still
        // carry an explicit Euler, which is how a captured Unreal transform drops in.
        if (p.rotation) l.rotation.set(...p.rotation);
        else l.lookAt(...p.aimAt);

        return { preset: p, light: l };
      }),
    [],
  );

  useEffect(() => {
    for (const { preset, light } of objects) {
      const s = lights[preset.id];
      light.visible = s.on;
      // The reflection key lights the sheet-facing side and keeps its own level.
      light.intensity = s.intensity * (preset.followsRoom === false ? REFLECTION_LIGHT_LEVEL : k);
    }
  }, [lights, objects, k]);

  const keyOn = lights.key?.on ?? true;

  // The rig is authored around one object at the default spot. It travels with the
  // objects as a rigid whole, so moving them — or a station putting them on a low
  // pedestal — keeps every light's aim instead of leaving the subject in the dark.
  const offset = useRigOffset();
  const wallWash = STUDIO_THEMES[useViewer((s) => s.studioTheme)].wallWash;

  return (
    <>
      {wallWash > 0 && <WallWash intensity={wallWash * k} />}
      <WallLight k={REFLECTION_LIGHT_LEVEL} subject={offset} />
      <group position={offset}>
        {objects.map(({ preset, light }) => (
          <primitive key={preset.id} object={light} />
        ))}

        {/* three.js RectAreaLight cannot cast shadows, so the soft studio shaping and the
            shadowing are split across two lights: the rect rig above does the look, and
            this spot — roughly co-located with the key — does the cast shadow. In Unreal a
            single RectLight does both via Virtual Shadow Maps.

            It hangs high on the camera side, so each object's shadow falls back onto its
            own pedestal top and the pedestal's shadow stays low on the wall, under the
            sheet. Nothing shadows the acrylic itself: that surface runs a custom shader
            that does not sample the shadow map, and what it shows is the reflection,
            which is lit. */}
        <object3D ref={spotTarget} position={[...SHADOW_SPOT.aimAt]} />
        <spotLight
          ref={spot}
          position={[...SHADOW_SPOT.position]}
          angle={KEY_SPOT.angle}
          penumbra={KEY_SPOT.penumbra}
          decay={2}
          distance={12}
          intensity={keyOn ? KEY_SPOT.intensity * k : 0}
          color={KEY_SPOT.color}
          castShadow
          shadow-mapSize-width={KEY_SPOT.mapSize}
          shadow-mapSize-height={KEY_SPOT.mapSize}
          shadow-bias={KEY_SPOT.bias}
          shadow-normalBias={KEY_SPOT.normalBias}
          shadow-radius={KEY_SPOT.radius}
          shadow-camera-near={0.8}
          shadow-camera-far={6}
        />

        {/* Very low ambient stands in for the floor/wall inter-reflection Lumen provides.
            Kept near-black: the sheet reflects the room, so ambient that lifts the walls
            also lifts the reflection and washes the print out from behind. */}
        <ambientLight intensity={0.03} color="#8090a8" />
      </group>
    </>
  );
}

/** Track lights washing the wall around the sheet — the white room's gallery lighting. */
function WallWash({ intensity }: { intensity: number }) {
  const lights = useMemo(
    () =>
      WALL_WASH.lights.map((w) => {
        const l = new RectAreaLight(WALL_WASH.color, intensity, WALL_WASH.width, WALL_WASH.height);
        l.position.set(...w.position);
        l.lookAt(...w.aimAt);
        return l;
      }),
    [intensity],
  );
  return (
    <>
      {lights.map((l, i) => (
        <primitive key={i} object={l} />
      ))}
    </>
  );
}

/**
 * F — the wall light: just above the sheet's top edge, a short reach out from the wall,
 * aimed at the objects so it lights the faces turned toward the sheet — the faces the
 * reflection is made of. Positioned from the live scene every render (sheet top, where the
 * objects are), so it stays out of frame above the sheet and on target wherever they move.
 */
function WallLight({ k, subject }: { k: number; subject: [number, number, number] }) {
  const state = useViewer((s) => s.lights[WALL_LIGHT.id]);
  const { top } = usePanelGeometry();
  const light = useMemo(
    () => new RectAreaLight(WALL_LIGHT.color, WALL_LIGHT.intensity, WALL_LIGHT.width, WALL_LIGHT.height),
    [],
  );

  const x = RIG_ORIGIN[0] + subject[0];
  const y = RIG_ORIGIN[1] + subject[1];
  const z = RIG_ORIGIN[2] + subject[2];
  useEffect(() => {
    light.position.set(x, top + WALL_LIGHT.aboveSheetM, PANEL_Z + WALL_LIGHT.offWallM);
    // RectAreaLight emits along its local -Z, which is where lookAt points it.
    light.lookAt(x, y, z);
  }, [light, x, y, z, top]);

  useEffect(() => {
    light.visible = Boolean(state?.on);
    light.intensity = (state?.intensity ?? WALL_LIGHT.intensity) * WALL_LIGHT.gain * k;
  }, [light, state, k]);

  return <primitive object={light} />;
}
