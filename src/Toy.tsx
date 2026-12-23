import { Edges, Environment, Lightformer, OrbitControls } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import { CanvasTexture, type Mesh, SRGBColorSpace } from "three";

export interface Layers {
  senior: number;
  junior: number;
  equity: number;
  /** The tallest the stack will ever be in this deal, so growth shows as growth. */
  most: number;
}
interface Props {
  layers: Layers;
  lines: string[];
  still: boolean;
  onReady: () => void;
}

const W = 2.5;
const D = 0.95;
const H = 3.5;
// The layers stop below the engraving, so the words always sit on clear acrylic.
const INNER = 2.1;
const COLORS = { senior: "#f2a51f", junior: "#ee5f45", equity: "#7fd0ea" };

/** The words cast into the face of the block, set the way a deal announcement is. */
function useEngraving(lines: string[]) {
  const key = lines.join("\n");
  const texture = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = 1000;
    c.height = 480;
    const g = c.getContext("2d");
    const t = new CanvasTexture(c);
    t.colorSpace = SRGBColorSpace;
    t.anisotropy = 8;
    if (!g) return t;
    const all = key.split("\n");
    g.textAlign = "center";
    g.fillStyle = "#ffffff";
    all.forEach((line, i) => {
      let size = i === 0 ? 104 : i === 1 ? 128 : 70;
      const face = () => `${i === 1 ? 800 : 700} ${size}px "Bodoni Moda Variable", Didot, serif`;
      g.font = face();
      while (g.measureText(line).width > 930 && size > 20) {
        size -= 2;
        g.font = face();
      }
      g.fillText(line, 500, [120, 290, 400][i] ?? 400);
    });
    t.needsUpdate = true;
    return t;
  }, [key]);
  useEffect(() => () => texture.dispose(), [texture]);
  return texture;
}

function Slabs({ layers, still }: { layers: Layers; still: boolean }) {
  const refs = [useRef<Mesh>(null), useRef<Mesh>(null), useRef<Mesh>(null)];
  const shown = useRef([0, 0, 0]);
  const invalidate = useThree((s) => s.invalidate);
  const k = INNER / Math.max(1, layers.most);
  const goal = [layers.senior * k, layers.junior * k, layers.equity * k];
  // A new goal needs one frame to start moving.
  useEffect(() => invalidate(), [invalidate, ...goal]);
  useFrame((_, dt) => {
    let y = -H / 2 + 0.2;
    let moving = false;
    refs.forEach((ref, i) => {
      const to = goal[i] ?? 0;
      const from = shown.current[i] ?? 0;
      const next = still || Math.abs(to - from) < 0.002 ? to : from + (to - from) * Math.min(1, dt * 7);
      if (next !== to) moving = true;
      shown.current[i] = next;
      const m = ref.current;
      if (!m) return;
      m.visible = next > 0.004;
      m.scale.y = Math.max(0.001, next - 0.02);
      m.position.y = y + next / 2;
      y += next;
    });
    if (moving) invalidate();
  });
  return (["senior", "junior", "equity"] as const).map((key, i) => (
    <mesh key={key} ref={refs[i]}>
      <boxGeometry args={[W - 0.42, 1, D - 0.36]} />
      <meshPhysicalMaterial color={COLORS[key]} emissive={COLORS[key]} emissiveIntensity={0.3} roughness={0.22} clearcoat={0.6} />
    </mesh>
  ));
}

export default function Toy({ layers, lines, still, onReady }: Props) {
  const engraving = useEngraving(lines);
  return (
    <Canvas
      onCreated={() => setTimeout(onReady, 250)}
      frameloop="demand"
      dpr={[1, 2]}
      camera={{ position: [2.9, 1.15, 6.6], fov: 34 }}
      gl={{ antialias: true }}
      aria-hidden="true"
      tabIndex={-1}
    >
      <color attach="background" args={["#651a33"]} />
      <ambientLight intensity={0.7} />
      <directionalLight position={[4, 6, 5]} intensity={1.6} />
      <group position={[0, 0.1, 0]} scale={0.93}>
        <Slabs layers={layers} still={still} />
        <mesh>
          <boxGeometry args={[W, H, D]} />
          {/* Acrylic bends light by a factor of 1.49, which is what makes the edges flash. */}
          <meshPhysicalMaterial transmission={1} ior={1.49} thickness={0.35} roughness={0.015} specularIntensity={1} envMapIntensity={1.1} color="#ffffff" />
          <Edges color="#ffffff" transparent opacity={0.5} />
        </mesh>
        <mesh position={[0, H / 2 - 0.58, D / 2 + 0.004]}>
          <planeGeometry args={[W - 0.3, (W - 0.3) * 0.48]} />
          <meshBasicMaterial map={engraving} transparent depthWrite={false} toneMapped={false} />
        </mesh>
        <mesh position={[0, -H / 2 - 0.09, 0]}>
          <boxGeometry args={[W + 0.36, 0.18, D + 0.42]} />
          <meshPhysicalMaterial color="#1a0509" roughness={0.25} clearcoat={1} />
        </mesh>
      </group>
      <Environment resolution={256} frames={1}>
        <Lightformer intensity={5} position={[-4, 3, 3]} scale={[2, 6, 1]} />
        <Lightformer intensity={3} position={[5, 1, 2]} scale={[1.2, 7, 1]} />
        <Lightformer intensity={2.4} position={[0, 6, 0]} rotation-x={Math.PI / 2} scale={[8, 3, 1]} />
        <Lightformer intensity={0.5} color="#ffb7c6" position={[0, 0, -6]} scale={[9, 5, 1]} />
      </Environment>
      <OrbitControls enableZoom={false} enablePan={false} minPolarAngle={1.1} maxPolarAngle={1.62} />
    </Canvas>
  );
}
