import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import type { ReactElement } from "react";
import type { Group } from "three";

import { SATELLITE_SPEED } from "@/lib/earth-config";

const RING_RADIUS = 1.75;

export function OrbitRing({ visible }: { visible: boolean }): ReactElement {
  const satellite = useRef<Group>(null);

  useFrame((_, delta) => {
    if (satellite.current !== null) {
      satellite.current.rotation.z += SATELLITE_SPEED * Math.min(delta, 0.05);
    }
  });

  return (
    <group visible={visible} rotation={[1.25, 0.32, 0.12]}>
      <mesh>
        <torusGeometry args={[RING_RADIUS, 0.0035, 8, 200]} />
        <meshBasicMaterial color="#5fc4e8" transparent opacity={0.45} />
      </mesh>
      <group ref={satellite}>
        <mesh position={[RING_RADIUS, 0, 0]}>
          <sphereGeometry args={[0.028, 16, 16]} />
          <meshBasicMaterial color="#9fe7ff" />
        </mesh>
      </group>
    </group>
  );
}
