import { useEffect, useMemo } from 'react';
import { BoxGeometry } from 'three';
import { Edges, Html } from '@react-three/drei';
import { floorCm, useViewer, type SlotId } from '../store';
import { cm } from '../lib/units';
import { STUDIO_THEMES, SURFACES } from './presets';
import { easedBox, pedestalMaps } from './surfaces';
import { CornerShade, EPS, FootShade } from './Shading';
import { usePlinthDepth, usePlinthSpan } from './panelGeometry';
import { grabRef } from './grab';

/**
 * Dielectric specular does not scale with albedo, so a matte plinth still throws a broad
 * bright lobe off its top face — and every camera preset here sits at an angle that
 * catches it. Roughness alone does not fix it; specularIntensity does, and it is the
 * honest knob: a museum plinth is finished in a deep matte that absorbs rather than
 * returns, which is exactly a dielectric with its F0 pulled below the 0.04 default.
 *
 * Marketing Viewer: the same matte, now carrying rolled-paint grain (surfaces.ts) so a
 * pedestal reads as painted MDF rather than a flat-shaded box.
 */
function PaintedMaterial({ color }: { color: string }) {
  const paint = pedestalMaps();
  const n = SURFACES.pedestalNormal;
  return (
    <meshPhysicalMaterial
      color={color}
      {...paint}
      normalScale={[n, n]}
      roughness={1}
      metalness={0}
      specularIntensity={0.25}
    />
  );
}

/** Eased-edge box geometry with paint at its true grain, rebuilt only when it resizes. */
function useEasedBox(w: number, h: number, d: number, seed: number) {
  const geometry = useMemo(
    () => easedBox(Math.max(w, 0.01), Math.max(h, 0.01), Math.max(d, 0.01), SURFACES.edgeRadiusM, SURFACES.pedestalTileM, seed),
    [w, h, d, seed],
  );
  useEffect(() => () => geometry.dispose(), [geometry]);
  return geometry;
}

/**
 * The selection outline: white, as asked, over a soft dark line so it still reads against
 * a white pedestal in the white room.
 */
function Outline({ w, h, d }: { w: number; h: number; d: number }) {
  // Drawn from a plain box: the eased edges' own facets would otherwise outline as
  // a ladder of lines along every corner.
  const box = useMemo(() => new BoxGeometry(w, h, d), [w, h, d]);
  useEffect(() => () => box.dispose(), [box]);
  return (
    <>
      <Edges geometry={box} lineWidth={5} color="#000000" transparent opacity={0.35} />
      <Edges geometry={box} lineWidth={2} color="#ffffff" />
    </>
  );
}

/** "Move pedestal?" — and once confirmed, a way to put it down again. */
function MovePrompt({ id, y, z }: { id: SlotId; y: number; z: number }) {
  const unlocked = useViewer((s) => s.moveUnlocked === id);
  const confirmMove = useViewer((s) => s.confirmMove);
  const lockMove = useViewer((s) => s.lockMove);
  const twoUp = useViewer((s) => s.twoUp);

  return (
    <Html position={[0, y, z]} center zIndexRange={[20, 10]}>
      <div className="move-prompt" onPointerDown={(e) => e.stopPropagation()}>
        {unlocked ? (
          <>
            <span>Drag to move{twoUp ? ` ${id}` : ''}</span>
            <button type="button" onClick={lockMove}>
              Done
            </button>
          </>
        ) : (
          <>
            <span>Move pedestal{twoUp ? ` ${id}` : ''}?</span>
            <button type="button" className="is-primary" onClick={confirmMove}>
              Move
            </button>
            <button type="button" onClick={lockMove}>
              Cancel
            </button>
          </>
        )}
      </div>
    </Html>
  );
}

/**
 * BP_AdjustablePedestal, one per slot, with the install plan's riser on top of it.
 * WidthCm / LengthCm / HeightCm are driven by H / K / L (+Shift) on the active slot.
 * Dimensions live in centimetres in the store to stay directly comparable with the
 * Blueprint's exposed values.
 *
 * The stand only ever translates. It has no rotation at all, so it is always square to
 * the sheet however the object on it is turned or wherever it is dragged.
 */
export function Stand({ id }: { id: SlotId }) {
  const slot = useViewer((s) => s.slots[id]);
  const floor = cm(useViewer(floorCm));
  const theme = STUDIO_THEMES[useViewer((s) => s.studioTheme)];
  const selected = useViewer((s) => s.moveAsk === id || s.moveUnlocked === id);
  const pedestalRef = useMemo(() => grabRef(id), [id]);
  const baseRef = useMemo(() => grabRef(id), [id]);

  const { pedestal: p, base: b, pedestalVisible, baseOn, onFloor } = slot;
  const x = cm(slot.xCm);
  const z = cm(slot.gapCm);
  const h = cm(p.heightCm);
  const [pw, pd] = [cm(p.widthCm), cm(p.lengthCm)];
  const [bw, bh, bd] = [cm(b.widthCm), cm(b.heightCm), cm(b.lengthCm)];
  const seed = id === 'A' ? 11 : 17;
  const pedestalGeo = useEasedBox(pw, h, pd, seed);
  const baseGeo = useEasedBox(bw, bh, bd, seed + 3);

  // Standing on the floor: no stand at all. The object's own grab box still moves it.
  if (onFloor) return null;

  // Hidden rather than unmounted: the object stays seated at the pedestal's height, so
  // toggling leaves it floating in place instead of dropping it to the floor.
  return (
    <group position={[x, floor, z]}>
      <mesh
        ref={pedestalRef}
        visible={pedestalVisible}
        castShadow={pedestalVisible}
        receiveShadow={pedestalVisible}
        position={[0, h / 2, 0]}
        geometry={pedestalGeo}
      >
        <PaintedMaterial color={theme.pedestal} />
        {selected && <Outline w={pw} h={h} d={pd} />}
      </mesh>
      {pedestalVisible && <FootShade w={pw} d={pd} />}
      {baseOn && (
        <mesh ref={baseRef} castShadow receiveShadow position={[0, h + bh / 2, 0]} geometry={baseGeo}>
          <PaintedMaterial color={theme.base} />
          {selected && <Outline w={bw} h={bh} d={bd} />}
        </mesh>
      )}
      {baseOn && pedestalVisible && (
        <FootShade w={bw} d={bd} y={h} margin={0.035} opacity={0.3} />
      )}
      {/* Sits just in front of the pedestal's top front edge, below the object. */}
      {selected && <MovePrompt id={id} y={h - 0.06} z={cm(p.lengthCm) / 2 + 0.02} />}
    </group>
  );
}

/**
 * The floor platform along the wall — the grey band under every station in the install
 * plan. It runs the room's width, from the back wall out to just past the frontmost
 * pedestal, and lifts the stands and the sheet's mount height with it.
 */
export function Plinth({ roomWidth, backFaceZ }: { roomWidth: number; backFaceZ: number }) {
  const plinth = useViewer((s) => s.plinth);
  const color = STUDIO_THEMES[useViewer((s) => s.studioTheme)].plinth;
  const depth = usePlinthDepth() - backFaceZ;
  const span = usePlinthSpan();

  const h = cm(plinth.heightCm);
  // Never wider than the room it stands in.
  const left = Math.max(span.left, -roomWidth / 2);
  const right = Math.min(span.right, roomWidth / 2);
  const geometry = useEasedBox(right - left, h, depth, 5);

  if (!plinth.on) return null;

  return (
    <group position={[(left + right) / 2, 0, backFaceZ + depth / 2]}>
      <mesh receiveShadow castShadow position={[0, h / 2, 0]} geometry={geometry}>
        <PaintedMaterial color={color} />
      </mesh>
      <FootShade w={right - left} d={depth} margin={0.1} opacity={0.32} />
      {/* Where the plinth's top meets the wall, both ways. */}
      <CornerShade
        corner={[0, h, -depth / 2 + EPS]}
        along={[1, 0, 0]}
        out={[0, 1, 0]}
        length={right - left}
        {...SURFACES.cornerShade.wallFloor}
      />
      <CornerShade
        corner={[0, h + EPS, -depth / 2]}
        along={[1, 0, 0]}
        out={[0, 0, 1]}
        length={right - left}
        reach={Math.min(SURFACES.cornerShade.floorWall.reach, depth)}
        opacity={SURFACES.cornerShade.floorWall.opacity}
      />
    </group>
  );
}
