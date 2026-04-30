"use client";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import {
  OrbitControls,
  Sky,
  Grid,
  Html,
  Line,
  Stars,
} from "@react-three/drei";
// 3d-tiles-renderer: types map to a different copy of @types/react in the
// tree, which makes its forwardRef components fail TS's JSX validity check
// even though they render fine. Cast each component to a generic FC.
import {
  TilesRenderer as RawTilesRenderer,
  TilesPlugin as RawTilesPlugin,
} from "3d-tiles-renderer/r3f";
import {
  GoogleCloudAuthPlugin,
  ReorientationPlugin,
} from "3d-tiles-renderer/plugins";
import { useMemo, useRef, useEffect, useState } from "react";
import * as THREE from "three";
import SunCalc from "suncalc";
import type { AnalyzeResult, BuildingFootprint, LatLng, WindowFacing } from "@/lib/types";
import { toLocalMeters } from "@/lib/geo";
import { sunCalcAzToBearing } from "@/lib/sun";

const TilesRenderer = RawTilesRenderer as unknown as React.FC<{
  url: string;
  children?: React.ReactNode;
  group?: Record<string, unknown>;
}>;
const TilesPlugin = RawTilesPlugin as unknown as React.FC<{
  plugin: unknown;
  args?: unknown;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  [key: string]: any;
}>;

const GOOGLE_TILES_ROOT =
  "https://tile.googleapis.com/v1/3dtiles/root.json";
const GOOGLE_API_KEY =
  process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY ?? "";
const HAS_GOOGLE_TILES = GOOGLE_API_KEY.length > 0;

const FACING_BEARING: Record<WindowFacing, number> = {
  N: 0, NE: Math.PI / 4, E: Math.PI / 2, SE: (3 * Math.PI) / 4,
  S: Math.PI, SW: (5 * Math.PI) / 4, W: (3 * Math.PI) / 2, NW: (7 * Math.PI) / 4,
};

// ──────────────────────────────────────────────────────────────────────────
// Scene-coord conventions
//   +X = east meters, +Z = south meters (so −Z = north), +Y = up
//   bearing 0 = north (−Z), π/2 = east (+X), π = south (+Z)
// We map (east, north) lat/lng-locals to (x = east, z = -north).
// ──────────────────────────────────────────────────────────────────────────

function buildingsToShapes(
  origin: LatLng,
  buildings: BuildingFootprint[]
): Array<{ shape: THREE.Shape; height: number; centerDist: number }> {
  return buildings
    .map((b) => {
      const pts = b.ring.map(([lng, lat]) => toLocalMeters(origin, { lat, lng }));
      const cleaned =
        pts.length > 1 &&
        pts[0].x === pts[pts.length - 1].x &&
        pts[0].y === pts[pts.length - 1].y
          ? pts.slice(0, -1)
          : pts;
      if (cleaned.length < 3) return null;
      // Drop the apartment building itself: any building whose centroid
      // is within ~6m of the origin would render on top of our marker.
      let cx = 0, cy = 0;
      for (const p of cleaned) { cx += p.x; cy += p.y; }
      cx /= cleaned.length; cy /= cleaned.length;
      const centerDist = Math.hypot(cx, cy);
      if (centerDist < 7) return null;
      const shape = new THREE.Shape(
        cleaned.map((p) => new THREE.Vector2(p.x, p.y))
      );
      return { shape, height: b.heightMeters, centerDist };
    })
    .filter((x): x is { shape: THREE.Shape; height: number; centerDist: number } => !!x);
}

// ── Sky background that swaps between Stars and atmospheric Sky based on
//    the current sun altitude. We feed the actual sun position to drei's
//    <Sky> which uses Preetham scattering — gives us a beautiful gradient
//    that morphs through dawn / day / dusk for free.
function DynamicSky({ sunVec, altitude }: { sunVec: THREE.Vector3; altitude: number }) {
  const showStars = altitude < -0.05;
  // Reduce sky turbidity at noon (cleaner blue), bump it near horizon
  // for warm dust + Rayleigh effect.
  const turbidity = altitude > 0 ? 4 + 4 * (1 - Math.min(1, altitude / 1.2)) : 9;
  const rayleigh = altitude > 0 ? 1 + 2 * (1 - Math.min(1, altitude / 1.2)) : 3;
  return (
    <>
      <Sky
        sunPosition={[sunVec.x, Math.max(0.01, sunVec.y), sunVec.z]}
        turbidity={turbidity}
        rayleigh={rayleigh}
        mieCoefficient={0.005}
        mieDirectionalG={0.85}
      />
      {showStars && (
        <Stars radius={800} depth={50} count={3500} factor={4} fade speed={0.6} />
      )}
    </>
  );
}

// ── Building. Custom material: vertical gradient from cool indigo at base
//    to warm peach at the rooftop. Roof face also receives bright
//    direct-light intensity proportional to sun visibility, so sunlit roofs
//    glow gold against the rest of the city.
function BuildingMesh({
  shape,
  height,
}: {
  shape: THREE.Shape;
  height: number;
}) {
  const geom = useMemo(() => {
    const g = new THREE.ExtrudeGeometry(shape, {
      depth: height,
      bevelEnabled: true,
      bevelThickness: 0.4,
      bevelSize: 0.3,
      bevelSegments: 1,
      curveSegments: 1,
    });
    g.rotateX(-Math.PI / 2);
    g.scale(1, 1, -1);
    g.computeBoundingBox();
    g.computeVertexNormals();

    // Inject vertex colors based on Y (height fraction) for a gradient body.
    const pos = g.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const baseColor = new THREE.Color("#1c1f3d");
    const midColor = new THREE.Color("#3a2d6a");
    const topColor = new THREE.Color("#ff8a4c");
    const tmp = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const t = Math.min(1, Math.max(0, y / Math.max(2, height)));
      // 0..0.6 = base→mid, 0.6..1 = mid→top
      if (t < 0.6) tmp.copy(baseColor).lerp(midColor, t / 0.6);
      else tmp.copy(midColor).lerp(topColor, (t - 0.6) / 0.4);
      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }
    g.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    return g;
  }, [shape, height]);

  return (
    <mesh geometry={geom} castShadow receiveShadow>
      <meshStandardMaterial
        vertexColors
        roughness={0.65}
        metalness={0.18}
        envMapIntensity={0.6}
      />
    </mesh>
  );
}

// ── Apartment marker. Distinct, glowing — clearly the protagonist.
function ApartmentMarker({
  height,
  facing,
  visibility,
}: {
  height: number;
  facing: WindowFacing;
  visibility: number;
}) {
  const bearing = FACING_BEARING[facing];
  const fx = Math.sin(bearing);
  const fz = -Math.cos(bearing);
  const litColor = useMemo(() => new THREE.Color("#FFE48A"), []);
  const dimColor = useMemo(() => new THREE.Color("#5b3df5"), []);
  const windowColor = useMemo(() => new THREE.Color(), []);
  windowColor.copy(dimColor).lerp(litColor, Math.max(0.15, visibility));

  // Photoreal mode: the actual building is rendered by Google's tiles, so we
  // skip our cube and instead show a slim glowing pin + a floating window
  // plate hovering at the apartment floor height in the chosen direction.
  if (HAS_GOOGLE_TILES) {
    return (
      <group position={[0, 0, 0]}>
        {/* slim vertical pin */}
        <mesh position={[0, height / 2, 0]} renderOrder={5}>
          <cylinderGeometry args={[0.5, 0.5, height + 14, 12]} />
          <meshBasicMaterial color={windowColor} transparent opacity={0.85} toneMapped={false} depthWrite={false} />
        </mesh>
        {/* floating beacon at the top of the pin */}
        <mesh position={[0, height + 14, 0]}>
          <sphereGeometry args={[1.6, 16, 16]} />
          <meshBasicMaterial color={litColor} toneMapped={false} />
        </mesh>
        <mesh position={[0, height + 14, 0]}>
          <sphereGeometry args={[3.2, 16, 16]} />
          <meshBasicMaterial color={litColor} transparent opacity={0.35} toneMapped={false} blending={THREE.AdditiveBlending} depthWrite={false} />
        </mesh>
        {/* the window plate floats just outside the building in the facing
            direction. We pull it 12m out from origin which sits roughly
            at the building facade for typical NYC parcels. */}
        <mesh position={[fx * 12, Math.max(2, height - 1.8), fz * 12]} rotation={[0, bearing + Math.PI, 0]} renderOrder={6}>
          <planeGeometry args={[6.8, 3.6]} />
          <meshBasicMaterial
            color={windowColor}
            transparent
            opacity={0.85}
            side={THREE.DoubleSide}
            toneMapped={false}
            depthWrite={false}
          />
        </mesh>
        {/* halo at street level */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.06, 0]}>
          <ringGeometry args={[3, 8, 48]} />
          <meshBasicMaterial color={windowColor} transparent opacity={0.4} toneMapped={false} blending={THREE.AdditiveBlending} depthWrite={false} />
        </mesh>
        {/* outward arrow */}
        <Line
          points={[
            [0, height + 1, 0],
            [fx * 50, height + 1, fz * 50],
          ]}
          color="#FFD659"
          lineWidth={2}
          dashed
          dashSize={2}
          gapSize={2.5}
          transparent
          opacity={0.65}
        />
        <Html position={[0, height + 22, 0]} center distanceFactor={140} occlude={false}>
          <div className="px-2 py-1 rounded-full bg-sun-500/30 border border-sun-300/60 text-[10px] uppercase tracking-widest text-sun-100 font-mono whitespace-nowrap backdrop-blur shadow-glow">
            {facing} window · fl {Math.round(height / 3.1)}
          </div>
        </Html>
      </group>
    );
  }

  // Extrusion fallback mode: full apartment block + window face.
  return (
    <group position={[0, 0, 0]}>
      <mesh castShadow receiveShadow position={[0, height / 2, 0]}>
        <boxGeometry args={[12, height, 12]} />
        <meshStandardMaterial
          color="#10122a"
          roughness={0.4}
          metalness={0.5}
          emissive="#1a1d3a"
          emissiveIntensity={0.4}
        />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.06, 0]}>
        <ringGeometry args={[8.5, 14, 48]} />
        <meshBasicMaterial color={windowColor} transparent opacity={0.25} toneMapped={false} />
      </mesh>
      <mesh position={[fx * 6.06, height - 2.4, fz * 6.06]}>
        <planeGeometry args={[5.4, 3]} />
        <meshStandardMaterial
          color={windowColor}
          emissive={windowColor}
          emissiveIntensity={1.6 + visibility * 2}
          side={THREE.DoubleSide}
          metalness={0.2}
          roughness={0.18}
          toneMapped={false}
        />
      </mesh>
      <Line
        points={[
          [0, height + 1, 0],
          [fx * 50, height + 1, fz * 50],
        ]}
        color="#FFD659"
        lineWidth={2}
        dashed
        dashSize={2}
        gapSize={2.5}
        transparent
        opacity={0.55}
      />
      <Html position={[fx * 56, height + 4, fz * 56]} center distanceFactor={120} occlude={false}>
        <div className="px-2 py-1 rounded-full bg-sun-500/20 border border-sun-400/50 text-[10px] uppercase tracking-widest text-sun-200 font-mono whitespace-nowrap backdrop-blur">
          {facing} window · fl {Math.round(height / 3.1)}
        </div>
      </Html>
    </group>
  );
}

// ── Sun: a glowing orb + halo + direct light. A separate Bloom pass below
//    will turn this into a believable celestial body.
function SunBody({ position, visible, color }: { position: THREE.Vector3; visible: boolean; color: THREE.Color }) {
  return (
    <group position={position} visible={visible}>
      <mesh>
        <sphereGeometry args={[14, 32, 32]} />
        <meshBasicMaterial color={color} toneMapped={false} />
      </mesh>
      {/* layered halos: substitute for a real bloom pass */}
      <mesh>
        <sphereGeometry args={[24, 24, 24]} />
        <meshBasicMaterial color={color} transparent opacity={0.5} toneMapped={false} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      <mesh>
        <sphereGeometry args={[40, 24, 24]} />
        <meshBasicMaterial color={color} transparent opacity={0.22} toneMapped={false} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      <mesh>
        <sphereGeometry args={[68, 16, 16]} />
        <meshBasicMaterial color={color} transparent opacity={0.09} toneMapped={false} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
      <mesh>
        <sphereGeometry args={[110, 12, 12]} />
        <meshBasicMaterial color={color} transparent opacity={0.04} toneMapped={false} blending={THREE.AdditiveBlending} depthWrite={false} />
      </mesh>
    </group>
  );
}

function colorForAltitude(alt: number): THREE.Color {
  // Sub-horizon: cobalt. Horizon: deep orange. Mid: amber. High: pale yellow.
  const palette: Array<[number, string]> = [
    [-0.5, "#1a1f5c"],
    [-0.05, "#ff5e2b"],
    [0.0, "#ff7a2e"],
    [0.15, "#FFB72E"],
    [0.5, "#FFE48A"],
    [1.2, "#FFFAF0"],
  ];
  for (let i = 1; i < palette.length; i++) {
    if (alt <= palette[i][0]) {
      const [a0, c0] = palette[i - 1];
      const [a1, c1] = palette[i];
      const t = (alt - a0) / (a1 - a0);
      return new THREE.Color(c0).lerp(new THREE.Color(c1), Math.max(0, Math.min(1, t)));
    }
  }
  return new THREE.Color(palette[palette.length - 1][1]);
}

function ambientForAltitude(alt: number): { ambient: THREE.Color; fog: THREE.Color; intensity: number } {
  if (alt < -0.1) {
    return { ambient: new THREE.Color("#0d1230"), fog: new THREE.Color("#06070d"), intensity: 0.05 };
  }
  if (alt < 0.05) {
    return { ambient: new THREE.Color("#3b2a5e"), fog: new THREE.Color("#1a0f2b"), intensity: 0.18 };
  }
  if (alt < 0.25) {
    return { ambient: new THREE.Color("#7c5cff"), fog: new THREE.Color("#2a1c4f"), intensity: 0.32 };
  }
  return { ambient: new THREE.Color("#a8b9ff"), fog: new THREE.Color("#39427a"), intensity: 0.45 };
}

// ── Sun-arc trail: sample sun positions every 30 minutes for the day and
//    draw a faint dotted line. Big "I see what's happening" win.
function SunArc({
  origin,
  date,
  R,
  hour,
}: {
  origin: LatLng;
  date: Date;
  R: number;
  hour: number;
}) {
  const points = useMemo(() => {
    const out: Array<[number, number, number]> = [];
    const start = new Date(date);
    start.setHours(0, 0, 0, 0);
    for (let m = 0; m <= 24 * 60; m += 30) {
      const t = new Date(start.getTime() + m * 60 * 1000);
      const sp = SunCalc.getPosition(t, origin.lat, origin.lng);
      if (sp.altitude < -0.05) continue;
      const bearing = sunCalcAzToBearing(sp.azimuth);
      const dx = R * Math.sin(bearing);
      const dy = R * Math.cos(bearing);
      const dz = -dy;
      const horiz = R * Math.cos(Math.max(sp.altitude, -0.3));
      const vert = R * Math.sin(Math.max(sp.altitude, -0.3));
      const px = (dx / R) * horiz;
      const pz = (dz / R) * horiz;
      out.push([px, vert, pz]);
    }
    return out;
  }, [origin.lat, origin.lng, date, R]);

  if (points.length < 2) return null;

  // Find which segment the current hour lives in (for past/future styling).
  return (
    <Line
      points={points}
      color="#FFD659"
      lineWidth={1.2}
      dashed
      dashSize={4}
      gapSize={5}
      transparent
      opacity={0.32}
    />
  );
}

// ── Light beam from sun → window when there's direct exposure.
function SunBeam({
  sunPos,
  windowPos,
  intensity,
}: {
  sunPos: THREE.Vector3;
  windowPos: THREE.Vector3;
  intensity: number;
}) {
  const ref = useRef<THREE.Mesh>(null);
  const geom = useMemo(() => new THREE.CylinderGeometry(8, 1.4, 1, 24, 1, true), []);
  useFrame(() => {
    if (!ref.current || intensity < 0.05) return;
    const dir = new THREE.Vector3().subVectors(sunPos, windowPos);
    const len = dir.length();
    const mid = new THREE.Vector3().addVectors(sunPos, windowPos).multiplyScalar(0.5);
    ref.current.position.copy(mid);
    // Orient cylinder along dir (default +Y axis)
    ref.current.scale.set(1, len, 1);
    const up = new THREE.Vector3(0, 1, 0);
    const q = new THREE.Quaternion().setFromUnitVectors(up, dir.clone().normalize());
    ref.current.quaternion.copy(q);
  });
  if (intensity < 0.05) return null;
  return (
    <mesh ref={ref} geometry={geom} renderOrder={2}>
      <meshBasicMaterial
        color={new THREE.Color("#FFE48A")}
        transparent
        opacity={0.05 + intensity * 0.18}
        depthWrite={false}
        side={THREE.DoubleSide}
        blending={THREE.AdditiveBlending}
        toneMapped={false}
      />
    </mesh>
  );
}

// ── Particle motes — instanced points drifting in a volume.
function Motes({ count = 220, lit = 0.5 }: { count?: number; lit?: number }) {
  const ref = useRef<THREE.Points>(null);
  const positions = useMemo(() => {
    const arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      arr[i * 3] = (Math.random() - 0.5) * 320;
      arr[i * 3 + 1] = Math.random() * 70 + 5;
      arr[i * 3 + 2] = (Math.random() - 0.5) * 320;
    }
    return arr;
  }, [count]);
  useFrame((_state, dt) => {
    if (!ref.current) return;
    const arr = ref.current.geometry.attributes.position.array as Float32Array;
    for (let i = 0; i < count; i++) {
      arr[i * 3 + 1] += dt * (1.2 + Math.sin(i) * 0.6);
      if (arr[i * 3 + 1] > 80) arr[i * 3 + 1] = 0;
    }
    ref.current.geometry.attributes.position.needsUpdate = true;
  });
  return (
    <points ref={ref}>
      <bufferGeometry>
        <bufferAttribute
          attach="attributes-position"
          args={[positions, 3]}
        />
      </bufferGeometry>
      <pointsMaterial
        size={0.6}
        color="#FFE48A"
        transparent
        opacity={0.35 + lit * 0.5}
        depthWrite={false}
        sizeAttenuation
        blending={THREE.AdditiveBlending}
        toneMapped={false}
      />
    </points>
  );
}

// ── Compass + faint ground glow.
function CompassRose() {
  return (
    <group rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.04, 0]}>
      <mesh>
        <ringGeometry args={[180, 182, 96]} />
        <meshBasicMaterial color="#FFD659" transparent opacity={0.3} />
      </mesh>
      {(["N", "E", "S", "W"] as const).map((dir, i) => {
        const angle = (i * Math.PI) / 2;
        const x = 195 * Math.sin(angle);
        const y = 195 * -Math.cos(angle);
        return (
          <Html key={dir} position={[x, y, 0]} center distanceFactor={140} occlude={false}>
            <div className="text-[10px] font-mono uppercase tracking-[0.3em] text-white/45 select-none">
              {dir}
            </div>
          </Html>
        );
      })}
    </group>
  );
}

// ── Auto-orbit intro: rotate the camera around for the first ~3.5s, then
//    hand control to OrbitControls smoothly.
function CameraIntro({ active, onDone }: { active: boolean; onDone: () => void }) {
  const { camera } = useThree();
  const t0 = useRef<number | null>(null);
  const initial = useRef({ pos: new THREE.Vector3(140, 110, 170), look: new THREE.Vector3(0, 18, 0) });

  useEffect(() => {
    camera.position.copy(initial.current.pos);
    camera.lookAt(initial.current.look);
  }, [camera]);

  useFrame((state) => {
    if (!active) return;
    if (t0.current == null) t0.current = state.clock.elapsedTime;
    const elapsed = state.clock.elapsedTime - t0.current;
    const DUR = 3.4;
    if (elapsed >= DUR) {
      onDone();
      return;
    }
    const k = elapsed / DUR; // 0..1
    // Ease-out: faster at start, slow end.
    const eased = 1 - Math.pow(1 - k, 3);
    const angle = -Math.PI / 8 + eased * (Math.PI / 4); // ~45° sweep
    const radius = 230 - eased * 60;
    const yLift = 110 - eased * 30;
    camera.position.set(Math.cos(angle) * radius, yLift, Math.sin(angle) * radius);
    camera.lookAt(0, 18, 0);
  });
  return null;
}

// ── Inner scene that needs hooks tied to scene state.
function SceneInner({
  result,
  hour,
  season,
  onSunInfo,
  introActive,
  onIntroDone,
}: {
  result: AnalyzeResult;
  hour: number;
  season: "winter" | "summer" | "today";
  onSunInfo?: (i: { altitude: number; bearing: number; visibility: number }) => void;
  introActive: boolean;
  onIntroDone: () => void;
}) {
  const origin = result.listing.location!;
  const date = useMemo(
    () => new Date(result.days[season].date + "T12:00:00"),
    [result, season]
  );
  const shapes = useMemo(() => buildingsToShapes(origin, result.buildings), [origin, result.buildings]);

  // Find the closest current sun sample → get visibility too.
  const day = result.days[season];
  const sample = useMemo(() => {
    let best = day.samples[0];
    let bestD = Infinity;
    for (const s of day.samples) {
      const d = Math.abs(s.hour - hour);
      if (d < bestD) {
        bestD = d;
        best = s;
      }
    }
    return best;
  }, [day, hour]);

  // Sun position in scene space.
  const R = 380;
  const sunPos = useMemo(() => {
    const t = new Date(date);
    t.setHours(0, 0, 0, 0);
    t.setMinutes(Math.round(hour * 60));
    const sp = SunCalc.getPosition(t, origin.lat, origin.lng);
    const bearing = sunCalcAzToBearing(sp.azimuth);
    const altClamp = Math.max(sp.altitude, -0.3);
    const horiz = R * Math.cos(altClamp);
    const vert = R * Math.sin(altClamp);
    const dx = Math.sin(bearing);
    const dz = -Math.cos(bearing);
    return {
      vec: new THREE.Vector3(dx * horiz, vert, dz * horiz),
      altitude: sp.altitude,
      bearing,
      visible: sp.altitude > -0.05,
    };
  }, [origin.lat, origin.lng, date, hour]);

  useEffect(() => {
    onSunInfo?.({ altitude: sunPos.altitude, bearing: sunPos.bearing, visibility: sample.visibility });
  }, [sunPos.altitude, sunPos.bearing, sample.visibility, onSunInfo]);

  const sunColor = useMemo(() => colorForAltitude(sunPos.altitude), [sunPos.altitude]);
  const ambient = useMemo(() => ambientForAltitude(sunPos.altitude), [sunPos.altitude]);

  // Window position in scene (where the beam should terminate).
  const windowPos = useMemo(() => {
    const bearing = FACING_BEARING[result.facing];
    const h = result.floorMeters || 9;
    return new THREE.Vector3(Math.sin(bearing) * 6.1, h - 2.4, -Math.cos(bearing) * 6.1);
  }, [result.facing, result.floorMeters]);

  const dirLightRef = useRef<THREE.DirectionalLight>(null);
  useEffect(() => {
    if (!dirLightRef.current) return;
    dirLightRef.current.position.copy(sunPos.vec);
    dirLightRef.current.target.position.set(0, 0, 0);
    dirLightRef.current.target.updateMatrixWorld();
  }, [sunPos.vec]);

  // Faint hemisphere/ambient that follows altitude.
  return (
    <>
      <CameraIntro active={introActive} onDone={onIntroDone} />
      <fog attach="fog" args={[ambient.fog.getHex(), 240, 1200]} />
      <ambientLight intensity={ambient.intensity} color={ambient.ambient} />
      <hemisphereLight args={[sunColor.getHex(), 0x06070d, 0.45]} />

      <DynamicSky sunVec={sunPos.vec} altitude={sunPos.altitude} />

      {/* Photoreal mode: stream Google's 3D Tiles, recentered at the
          apartment's lat/lng with Y-up so our existing scene math composes
          cleanly. The tileset itself is a single Object3D added to the
          canvas at world origin. Reorientation handles the heavy lifting. */}
      {HAS_GOOGLE_TILES && (
        <TilesRenderer url={GOOGLE_TILES_ROOT}>
          <TilesPlugin
            plugin={GoogleCloudAuthPlugin}
            args={[{ apiToken: GOOGLE_API_KEY, autoRefreshToken: true }]}
          />
          <TilesPlugin
            plugin={ReorientationPlugin}
            args={[
              {
                up: "+y",
                lat: (origin.lat * Math.PI) / 180,
                lon: (origin.lng * Math.PI) / 180,
                recenter: true,
              },
            ]}
          />
        </TilesRenderer>
      )}

      {/* Fallback (no key) — our ground plane + grid + extruded buildings */}
      {!HAS_GOOGLE_TILES && (
        <>
          <mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]}>
            <planeGeometry args={[2400, 2400]} />
            <meshStandardMaterial color="#0d1124" roughness={0.95} metalness={0.05} />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
            <ringGeometry args={[20, 200, 96]} />
            <meshBasicMaterial color={sunColor} transparent opacity={0.05 + sunPos.altitude * 0.05} />
          </mesh>
          <Grid
            args={[600, 600]}
            cellSize={10}
            cellThickness={0.5}
            cellColor="#222850"
            sectionSize={50}
            sectionThickness={1}
            sectionColor="#3b3f70"
            position={[0, 0.03, 0]}
            fadeDistance={500}
            fadeStrength={1.4}
            infiniteGrid
          />
          {shapes.map((b, i) => (
            <BuildingMesh key={i} shape={b.shape} height={b.height} />
          ))}
        </>
      )}

      <CompassRose />

      <SunArc origin={origin} date={date} R={R} hour={hour} />

      <ApartmentMarker
        height={result.floorMeters || 9}
        facing={result.facing}
        visibility={sample.visibility}
      />

      <SunBody position={sunPos.vec} visible={sunPos.visible} color={sunColor} />

      {sunPos.visible && (
        <directionalLight
          ref={dirLightRef}
          intensity={Math.max(0, Math.sin(sunPos.altitude)) * 2.6 + 0.25}
          color={sunColor}
          castShadow
          shadow-mapSize={[2048, 2048]}
          shadow-camera-near={1}
          shadow-camera-far={1500}
          shadow-camera-left={-280}
          shadow-camera-right={280}
          shadow-camera-top={280}
          shadow-camera-bottom={-280}
          shadow-bias={-0.00018}
        />
      )}

      {sunPos.visible && (
        <SunBeam sunPos={sunPos.vec} windowPos={windowPos} intensity={sample.visibility} />
      )}

      <Motes lit={Math.max(0, sunPos.altitude)} />
    </>
  );
}

export default function ShadowScene({
  result,
  hour,
  season,
  onSunInfo,
}: {
  result: AnalyzeResult;
  hour: number;
  season: "winter" | "summer" | "today";
  onSunInfo?: (info: { altitude: number; bearing: number; visibility: number }) => void;
}) {
  const [introActive, setIntroActive] = useState(true);
  return (
    <div className="relative w-full h-full">
      <Canvas
        shadows
        dpr={[1, 2]}
        gl={{ antialias: true, alpha: false, toneMapping: THREE.ACESFilmicToneMapping }}
        camera={{ fov: 45, near: 0.5, far: 4500, position: [140, 110, 170] }}
      >
        <SceneInner
          result={result}
          hour={hour}
          season={season}
          onSunInfo={onSunInfo}
          introActive={introActive}
          onIntroDone={() => setIntroActive(false)}
        />

        <OrbitControls
          enablePan={false}
          minDistance={70}
          maxDistance={500}
          maxPolarAngle={Math.PI / 2.05}
          target={[0, 18, 0]}
          enabled={!introActive}
          autoRotate={false}
          dampingFactor={0.08}
        />
      </Canvas>
      {HAS_GOOGLE_TILES && (
        <div className="absolute bottom-2 left-2 z-10 px-2 py-1 rounded-md bg-black/55 border border-white/10 text-[10px] font-mono text-white/70 backdrop-blur pointer-events-none select-none">
          © Google · Map Tiles API
        </div>
      )}
      {HAS_GOOGLE_TILES && (
        <div className="absolute top-3 right-1/2 translate-x-1/2 z-10 px-2.5 py-1 rounded-full bg-sun-500/15 border border-sun-300/40 text-[10px] uppercase tracking-[0.25em] text-sun-200 font-mono pointer-events-none">
          photoreal mode
        </div>
      )}
    </div>
  );
}
