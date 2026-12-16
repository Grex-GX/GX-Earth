import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import type { ReactElement } from "react";
import type { Group } from "three";

import { SATELLITE_SPEED } from "@/lib/earth-config";

const RING_RADIUS = 1.75;

export function OrbitRing({
  visible,
  reducedMotion,
}: {
  visible: boolean;
  reducedMotion: boolean;
}): ReactElement {
  const satellite = useRef<Group>(null);

  useFrame((_, delta) => {
    if (satellite.current !== null && !reducedMotion) {
      satellite.current.rotation.z += SATELLITE_SPEED * Math.min(delta, 0.05);
    }
  });

  return (
    <group visible={visible} rotation={[1.25, 0.32, 0.12]}>
      <mesh>
        <torusGeometry args={[RING_RADIUS, 0.003, 8, 200]} />
        <meshBasicMaterial color="#00c8ff" transparent opacity={0.5} />
      </mesh>
      <group ref={satellite}>
        <mesh position={[RING_RADIUS, 0, 0]}>
          <sphereGeometry args={[0.024, 16, 16]} />
          <meshBasicMaterial color="#d2f7ff" />
        </mesh>
        <mesh position={[RING_RADIUS, 0, 0]}>
          <sphereGeometry args={[0.048, 16, 16]} />
          <meshBasicMaterial color="#00c8ff" transparent opacity={0.28} />
        </mesh>
      </group>
    </group>
  );
}
