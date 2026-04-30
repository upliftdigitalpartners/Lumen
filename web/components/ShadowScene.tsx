"use client";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import {
  OrbitControls,
  Environment,
  Grid,
  Html,
  Line,
} from "@react-three/drei";
import { useMemo, useRef, useEffect } from "react";
import * as THREE from "three";
import SunCalc from "suncalc";
import type { AnalyzeResult, BuildingFootprint, LatLng, WindowFacing } from "@/lib/types";
import { toLocalMeters } from "@/lib/geo";
import { sunCalcAzToBearing } from "@/lib/sun";

const FACING_BEARING: Record<WindowFacing, number> = {
  N: 0, NE: Math.PI / 4, E: Math.PI / 2, SE: (3 * Math.PI) / 4,
  S: Math.PI, SW: (5 * Math.PI) / 4, W: (3 * Math.PI) / 2, NW: (7 * Math.PI) / 4,
};

function buildingsToShapes(
  origin: LatLng,
  buildings: BuildingFootprint[]
): Array<{ shape: THREE.Shape; height: number }> {
  return buildings
    .map((b) => {
      const pts = b.ring.map(([lng, lat]) => toLocalMeters(origin, { lat, lng }));
      // Drop trailing closure dup
      const cleaned = pts.length > 1 && pts[0].x === pts[pts.length - 1].x && pts[0].y === pts[pts.length - 1].y
        ? pts.slice(0, -1)
        : pts;
      if (cleaned.length < 3) return null;
      const shape = new THREE.Shape(
        // three.js Shape uses x,y in local plane; we map our (east, north) → (x, z=-y) in scene.
        cleaned.map((p) => new THREE.Vector2(p.x, p.y))
      );
      return { shape, height: b.heightMeters };
    })
    .filter((x): x is { shape: THREE.Shape; height: number } => !!x);
}

function ShadowGround() {
  return (
    <mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]}>
      <planeGeometry args={[1200, 1200]} />
      <meshStandardMaterial color="#0d1020" roughness={1} metalness={0} />
    </mesh>
  );
}

function BuildingMesh({
  shape,
  height,
  isHero,
}: {
  shape: THREE.Shape;
  height: number;
  isHero?: boolean;
}) {
  const geom = useMemo(() => {
    const g = new THREE.ExtrudeGeometry(shape, {
      depth: height,
      bevelEnabled: false,
      curveSegments: 1,
    });
    g.rotateX(-Math.PI / 2);
    // Our "y" in shape is the north-meters; in scene coords we want north → -Z
    // After the rotateX, Shape's Y becomes scene Z. We want north (positive y)
    // to be -Z (away from camera by default). So flip Z:
    g.scale(1, 1, -1);
    g.computeVertexNormals();
    return g;
  }, [shape, height]);
  return (
    <mesh geometry={geom} castShadow receiveShadow>
      <meshStandardMaterial
        color={isHero ? "#FFD659" : "#2b2f4d"}
        roughness={0.85}
        metalness={isHero ? 0.2 : 0.05}
        emissive={isHero ? "#FF8A0A" : "#000"}
        emissiveIntensity={isHero ? 0.15 : 0}
      />
    </mesh>
  );
}

function SunBody({
  position,
  altitude,
  visible,
}: {
  position: THREE.Vector3;
  altitude: number;
  visible: boolean;
}) {
  // Color shifts with altitude (warmer near horizon).
  const color = useMemo(() => {
    const horizon = new THREE.Color("#FF6A00");
    const noon = new THREE.Color("#FFE48A");
    const t = THREE.MathUtils.clamp(altitude / (Math.PI / 2), 0, 1);
    return horizon.clone().lerp(noon, t);
  }, [altitude]);
  return (
    <group position={position} visible={visible}>
      <mesh>
        <sphereGeometry args={[10, 24, 24]} />
        <meshBasicMaterial color={color} toneMapped={false} />
      </mesh>
      <pointLight color={color} intensity={3} distance={1000} decay={1.2} />
      {/* Halo */}
      <mesh>
        <sphereGeometry args={[18, 24, 24]} />
        <meshBasicMaterial color={color} transparent opacity={0.18} toneMapped={false} />
      </mesh>
    </group>
  );
}

function MovingSun({
  origin,
  date,
  hour,
  onUpdate,
}: {
  origin: LatLng;
  date: Date;
  hour: number;
  onUpdate?: (info: { altitude: number; bearing: number }) => void;
}) {
  const dirLight = useRef<THREE.DirectionalLight>(null);
  const sunRef = useRef<THREE.Group>(null);

  // Sun position in local scene meters at radius R.
  const { pos, altitude, bearing, visible } = useMemo(() => {
    const t = new Date(date);
    t.setHours(0, 0, 0, 0);
    t.setMinutes(Math.round(hour * 60));
    const sp = SunCalc.getPosition(t, origin.lat, origin.lng);
    const bearing = sunCalcAzToBearing(sp.azimuth);
    const R = 400; // distance to render sun at
    // bearing: 0 = north (+y in our local plane). Scene: north = -Z, east = +X.
    const dx = R * Math.sin(bearing); // east
    const dy = R * Math.cos(bearing); // north (will become -Z)
    const dz = -dy;
    const altClamp = Math.max(sp.altitude, -0.3);
    const horiz = R * Math.cos(altClamp);
    const vert = R * Math.sin(altClamp);
    const px = (dx / R) * horiz;
    const pz = (dz / R) * horiz;
    const py = vert;
    return {
      pos: new THREE.Vector3(px, py, pz),
      altitude: sp.altitude,
      bearing,
      visible: sp.altitude > -0.05,
    };
  }, [origin.lat, origin.lng, date, hour]);

  useEffect(() => {
    onUpdate?.({ altitude, bearing });
  }, [altitude, bearing, onUpdate]);

  useEffect(() => {
    if (!dirLight.current) return;
    dirLight.current.position.copy(pos);
    dirLight.current.target.position.set(0, 0, 0);
    dirLight.current.target.updateMatrixWorld();
  }, [pos]);

  return (
    <group ref={sunRef}>
      <SunBody position={pos} altitude={altitude} visible={visible} />
      {visible && (
        <directionalLight
          ref={dirLight}
          intensity={Math.max(0, Math.sin(altitude)) * 2.4 + 0.2}
          color={altitude < 0.15 ? "#FFB85C" : "#FFF1C9"}
          castShadow
          shadow-mapSize={[2048, 2048]}
          shadow-camera-near={1}
          shadow-camera-far={1500}
          shadow-camera-left={-300}
          shadow-camera-right={300}
          shadow-camera-top={300}
          shadow-camera-bottom={-300}
          shadow-bias={-0.0002}
        />
      )}
    </group>
  );
}

function ApartmentMarker({
  height,
  facing,
}: {
  height: number;
  facing: WindowFacing;
}) {
  // The building the apartment is in: a small pillar with a glowing window
  // facing outward in the chosen direction.
  const bearing = FACING_BEARING[facing];
  const fx = Math.sin(bearing);
  const fz = -Math.cos(bearing);
  return (
    <group position={[0, 0, 0]}>
      {/* The building itself */}
      <mesh castShadow receiveShadow position={[0, height / 2, 0]}>
        <boxGeometry args={[10, height, 10]} />
        <meshStandardMaterial color="#1c2042" roughness={0.7} />
      </mesh>
      {/* The window */}
      <mesh position={[fx * 5.05, height - 2, fz * 5.05]}>
        <planeGeometry args={[3.5, 2.4]} />
        <meshStandardMaterial
          color="#FFE48A"
          emissive="#FFB72E"
          emissiveIntensity={0.6}
          side={THREE.DoubleSide}
          metalness={0.1}
          roughness={0.2}
        />
      </mesh>
      {/* Outward arrow */}
      <Line
        points={[
          [0, height - 0.5, 0],
          [fx * 25, height - 0.5, fz * 25],
        ]}
        color="#FFD659"
        lineWidth={2}
        dashed
        dashSize={2}
        gapSize={2}
      />
      <Html position={[fx * 28, height + 1, fz * 28]} center>
        <div className="px-2 py-1 rounded-full bg-sun-500/20 border border-sun-400/40 text-[10px] uppercase tracking-widest text-sun-200 font-mono whitespace-nowrap">
          {facing} window
        </div>
      </Html>
    </group>
  );
}

function CompassRose() {
  return (
    <group rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.05, 0]}>
      <mesh>
        <ringGeometry args={[140, 142, 64]} />
        <meshBasicMaterial color="#FFD659" transparent opacity={0.25} />
      </mesh>
      {(["N", "E", "S", "W"] as const).map((dir, i) => {
        const angle = (i * Math.PI) / 2; // 0=N, π/2=E, π=S, 3π/2=W (in plane y-up rotated)
        // After rotateX(-π/2), our XY (shape) maps to scene XZ. North = +y_scene? we
        // already maintain local y axis = +Y (up); compass labels live on ground.
        const x = 150 * Math.sin(angle);
        const y = 150 * -Math.cos(angle); // north up = negative scene Z = positive plane y
        return (
          <Html key={dir} position={[x, y, 0]} center>
            <div className="text-[10px] font-mono uppercase tracking-[0.3em] text-white/40 select-none">
              {dir}
            </div>
          </Html>
        );
      })}
    </group>
  );
}

function CameraInit() {
  const { camera } = useThree();
  useEffect(() => {
    camera.position.set(120, 90, 140);
    camera.lookAt(0, 20, 0);
  }, [camera]);
  return null;
}

export default function ShadowScene({
  result,
  hour,
  season,
  onSunInfo,
}: {
  result: AnalyzeResult;
  hour: number; // 0..24
  season: "winter" | "summer" | "today";
  onSunInfo?: (info: { altitude: number; bearing: number }) => void;
}) {
  const origin = result.listing.location!;
  const date = useMemo(() => new Date(result.days[season].date + "T12:00:00"), [result, season]);
  const shapes = useMemo(
    () => buildingsToShapes(origin, result.buildings),
    [origin, result.buildings]
  );

  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      gl={{ antialias: true, alpha: false }}
      camera={{ fov: 45, near: 0.5, far: 4000 }}
      style={{ background: "linear-gradient(180deg, #06070d 0%, #11142a 100%)" }}
    >
      <CameraInit />
      <fog attach="fog" args={["#06070d", 200, 900]} />
      <ambientLight intensity={0.18} color="#7C5CFF" />
      <hemisphereLight args={["#FFD659", "#0b0d18", 0.25]} />

      <Grid
        args={[600, 600]}
        cellSize={10}
        cellThickness={0.5}
        cellColor="#1f2342"
        sectionSize={50}
        sectionThickness={1}
        sectionColor="#3b3f70"
        position={[0, 0.01, 0]}
        fadeDistance={500}
        fadeStrength={1.2}
        infiniteGrid
      />
      <ShadowGround />
      <CompassRose />

      {shapes.map((b, i) => (
        <BuildingMesh key={i} shape={b.shape} height={b.height} />
      ))}

      <ApartmentMarker height={result.floorMeters || 9} facing={result.facing} />

      <MovingSun origin={origin} date={date} hour={hour} onUpdate={onSunInfo} />

      <Environment preset="night" />

      <OrbitControls
        enablePan={false}
        minDistance={60}
        maxDistance={400}
        maxPolarAngle={Math.PI / 2.05}
        target={[0, 15, 0]}
      />
    </Canvas>
  );
}
