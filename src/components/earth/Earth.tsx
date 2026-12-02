import { useTexture } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import type { ReactElement } from "react";
import { SRGBColorSpace, Vector2 } from "three";
import type { Mesh } from "three";

import { CLOUD_SPIN, EARTH_SPIN } from "@/lib/earth-config";
import { Atmosphere } from "./Atmosphere";

const TEXTURES = [
  "/textures/earth_atmos_2048.jpg",
  "/textures/earth_normal_2048.jpg",
  "/textures/earth_clouds_1024.png",
];

const NORMAL_SCALE = new Vector2(0.8, 0.8);

export function Earth({
  segments,
  onReady,
}: {
  segments: number;
  onReady: () => void;
}): ReactElement {
  const [day, normal, clouds] = useTexture(TEXTURES);
  const planet = useRef<Mesh>(null);
  const cloudLayer = useRef<Mesh>(null);

  useEffect(() => {
    if (day !== undefined) {
      day.colorSpace = SRGBColorSpace;
      day.needsUpdate = true;
    }
    if (clouds !== undefined) {
      clouds.colorSpace = SRGBColorSpace;
    }
    onReady();
  }, [day, clouds, onReady]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    if (planet.current !== null) {
      planet.current.rotation.y += EARTH_SPIN * dt;
    }
    if (cloudLayer.current !== null) {
      cloudLayer.current.rotation.y += CLOUD_SPIN * dt;
    }
  });

  return (
    <group rotation={[0.18, -1.2, 0.08]}>
      <mesh ref={planet}>
        <sphereGeometry args={[1, segments, segments]} />
        <meshStandardMaterial
          map={day ?? null}
          normalMap={normal ?? null}
          normalScale={NORMAL_SCALE}
          roughness={0.72}
          metalness={0.05}
        />
      </mesh>
      <mesh ref={cloudLayer} scale={1.008}>
        <sphereGeometry args={[1, segments, segments]} />
        <meshStandardMaterial map={clouds ?? null} transparent opacity={0.75} depthWrite={false} />
      </mesh>
      <Atmosphere segments={segments} />
    </group>
  );
}
