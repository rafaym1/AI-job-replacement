"use client";

import { useMemo, useRef } from "react";

import { Canvas, useFrame } from "@react-three/fiber";
import { MeshDistortMaterial, OrbitControls } from "@react-three/drei";
import * as THREE from "three";

type FloatingNodeProps = {
  position: [number, number, number];
  color: string;
  speed: number;
};

const FloatingNode = ({ position, color, speed }: FloatingNodeProps) => {
  const ref = useRef<THREE.Mesh>(null);

  useFrame(({ clock, pointer }) => {
    if (!ref.current) return;

    ref.current.position.y = position[1] + Math.sin(clock.elapsedTime * speed) * 0.25;
    ref.current.rotation.x += 0.002 * speed;
    ref.current.rotation.y += 0.003 * speed;

    ref.current.position.x = position[0] + pointer.x * 0.35;
    ref.current.position.z = position[2] + pointer.y * 0.25;
  });

  return (
    <mesh ref={ref} position={position} castShadow>
      <icosahedronGeometry args={[0.35, 1]} />
      <MeshDistortMaterial color={color} speed={1.2} distort={0.25} roughness={0.2} metalness={0.4} />
    </mesh>
  );
};

const Scene = () => {
  const nodes = useMemo(
    () => [
      { position: [-1.6, 1.1, -0.8] as [number, number, number], color: "#08d9d6", speed: 0.8 },
      { position: [-0.3, -0.2, 0.3] as [number, number, number], color: "#ff8a00", speed: 1.1 },
      { position: [1.3, 0.8, -0.6] as [number, number, number], color: "#7cff6b", speed: 0.9 },
      { position: [0.6, -0.8, 0.6] as [number, number, number], color: "#00a3ff", speed: 1.3 },
    ],
    [],
  );

  return (
    <>
      <ambientLight intensity={0.7} />
      <directionalLight position={[3, 4, 2]} intensity={1.1} />
      <pointLight position={[-2, -1, 2]} intensity={1.2} color="#07b4ff" />

      {nodes.map((node) => (
        <FloatingNode
          key={`${node.position.join("-")}-${node.color}`}
          position={node.position}
          color={node.color}
          speed={node.speed}
        />
      ))}

      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -1.45, 0]} receiveShadow>
        <circleGeometry args={[5, 64]} />
        <meshStandardMaterial color="#0e1c30" metalness={0.3} roughness={0.85} />
      </mesh>

      <OrbitControls enableZoom={false} enablePan={false} maxPolarAngle={Math.PI / 2.1} minPolarAngle={Math.PI / 3} />
    </>
  );
};

export const HeroScene = () => {
  return (
    <div className="hero-canvas-shell" aria-hidden>
      <Canvas camera={{ position: [0, 0.5, 4], fov: 55 }} shadows>
        <Scene />
      </Canvas>
    </div>
  );
};
