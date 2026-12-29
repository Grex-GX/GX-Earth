import { useEffect, useMemo } from "react";
import type { ReactElement } from "react";
import { AdditiveBlending, BufferAttribute, BufferGeometry } from "three";

import { floatFragment, floatVertex } from "./shaders";
import { colorUniform } from "./uniforms";
import type { SharedUniforms } from "./uniforms";

export function FloatingParticles({
  count,
  shared,
}: {
  count: number;
  shared: SharedUniforms;
}): ReactElement {
  const geometry = useMemo(() => {
    const pos = new Float32Array(count * 3);
    const rnd = new Float32Array(count);
    let seed = 11;
    const rand = (): number => {
      seed = (seed * 16_807) % 2_147_483_647;
      return seed / 2_147_483_647;
    };
    for (let i = 0; i < count; i++) {
      const r = 1.15 + Math.pow(rand(), 1.5) * 1.3;
      const th = rand() * Math.PI * 2;
      const y = (rand() * 2 - 1) * 0.8;
      const c = Math.sqrt(1 - y * y);
      pos.set([Math.cos(th) * c * r, y * r, Math.sin(th) * c * r], i * 3);
      rnd[i] = rand();
    }
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(pos, 3));
    g.setAttribute("aRand", new BufferAttribute(rnd, 1));
    return g;
  }, [count]);
  const uniforms = useMemo(
    () => ({
      uTime: shared.uTime,
      uScale: shared.uScale,
      uDetail: shared.uDetail,
      uColor: colorUniform("#5fd8ff"),
    }),
    [shared],
  );
  useEffect(
    () => () => {
      geometry.dispose();
    },
    [geometry],
  );
  return (
    <points geometry={geometry} renderOrder={5.58} frustumCulled={false}>
      <shaderMaterial
        vertexShader={floatVertex}
        fragmentShader={floatFragment}
        uniforms={uniforms}
        transparent
        depthTest
        depthWrite={false}
        blending={AdditiveBlending}
      />
    </points>
  );
}
