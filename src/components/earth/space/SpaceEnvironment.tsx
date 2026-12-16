import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import type { ReactElement } from "react";
import { AdditiveBlending, BackSide, BufferAttribute, BufferGeometry } from "three";

import type { QualityTier } from "../useQualityTier";
import {
  nebulaDomeFragment,
  nebulaDomeVertex,
  starfieldFragment,
  starfieldVertex,
} from "./space-shaders";

type StarLayerSpec = {
  count: number;
  minRadius: number;
  maxRadius: number;
  minSize: number;
  maxSize: number;
  brightness: number;
  heroChance: number;
  seed: number;
};

type StarPaletteEntry = {
  color: [number, number, number];
  weight: number;
};

const STAR_PALETTE: ReadonlyArray<StarPaletteEntry> = [
  { color: [0.85, 0.94, 1.0], weight: 0.44 },
  { color: [0.62, 0.89, 1.0], weight: 0.24 },
  { color: [0.98, 0.97, 0.94], weight: 0.22 },
  { color: [0.76, 0.72, 0.98], weight: 0.1 },
];

function createPrng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d_2b_79_f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

function pickStarColor(rand: number): [number, number, number] {
  let acc = 0;
  for (const entry of STAR_PALETTE) {
    acc += entry.weight;
    if (rand <= acc) {
      return entry.color;
    }
  }
  return [0.85, 0.94, 1.0];
}

function buildStarLayerGeometry(spec: StarLayerSpec): BufferGeometry {
  const rng = createPrng(spec.seed);
  const positions = new Float32Array(spec.count * 3);
  const sizes = new Float32Array(spec.count);
  const colors = new Float32Array(spec.count * 3);
  const phases = new Float32Array(spec.count);
  const brightness = new Float32Array(spec.count);
  const hero = new Float32Array(spec.count);

  for (let i = 0; i < spec.count; i += 1) {
    const u = rng() * 2 - 1;
    const theta = rng() * Math.PI * 2;
    const radial = Math.sqrt(Math.max(0, 1 - u * u));
    const radius = spec.minRadius + rng() * (spec.maxRadius - spec.minRadius);

    positions[i * 3] = radial * Math.cos(theta) * radius;
    positions[i * 3 + 1] = u * radius;
    positions[i * 3 + 2] = radial * Math.sin(theta) * radius;

    const isHero = rng() < spec.heroChance;
    hero[i] = isHero ? 1 : 0;
    const sizeCurve = Math.pow(rng(), 1.8);
    sizes[i] =
      spec.minSize + sizeCurve * (spec.maxSize - spec.minSize) + (isHero ? 1.1 : 0);

    const [r, g, b] = pickStarColor(rng());
    colors[i * 3] = r;
    colors[i * 3 + 1] = g;
    colors[i * 3 + 2] = b;

    phases[i] = rng();
    brightness[i] = spec.brightness * (0.55 + rng() * 0.45) * (isHero ? 1.15 : 1);
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new BufferAttribute(positions, 3));
  geometry.setAttribute("aSize", new BufferAttribute(sizes, 1));
  geometry.setAttribute("aColor", new BufferAttribute(colors, 3));
  geometry.setAttribute("aPhase", new BufferAttribute(phases, 1));
  geometry.setAttribute("aBrightness", new BufferAttribute(brightness, 1));
  geometry.setAttribute("aHero", new BufferAttribute(hero, 1));
  return geometry;
}

// Layered 3D starfield + seamless procedural galactic nebula sky dome.
export function SpaceEnvironment({
  tier,
  extras,
}: {
  tier: QualityTier;
  extras: boolean;
}): ReactElement {
  const viewportDpr = useThree((s) => s.viewport.dpr);
  const compact = tier.segments < 90 || !extras;

  const uniforms = useMemo(
    () => ({
      uTime: { value: 0 },
      uPixelRatio: { value: 1 },
      uMotion: { value: 1 },
    }),
    [],
  );

  useEffect(() => {
    uniforms.uPixelRatio.value = viewportDpr;
    uniforms.uMotion.value = tier.reducedMotion ? 0 : 1;
  }, [uniforms, viewportDpr, tier.reducedMotion]);

  const starLayers = useMemo(() => {
    const specs: Array<StarLayerSpec> = compact
      ? [
          {
            count: 700,
            minRadius: 135,
            maxRadius: 195,
            minSize: 1.0,
            maxSize: 1.65,
            brightness: 0.68,
            heroChance: 0.015,
            seed: 101,
          },
          {
            count: 420,
            minRadius: 90,
            maxRadius: 135,
            minSize: 1.35,
            maxSize: 2.2,
            brightness: 0.84,
            heroChance: 0.04,
            seed: 202,
          },
          {
            count: 180,
            minRadius: 58,
            maxRadius: 90,
            minSize: 1.75,
            maxSize: 2.8,
            brightness: 0.96,
            heroChance: 0.1,
            seed: 303,
          },
        ]
      : [
          {
            count: 1750,
            minRadius: 135,
            maxRadius: 195,
            minSize: 1.0,
            maxSize: 1.65,
            brightness: 0.68,
            heroChance: 0.015,
            seed: 101,
          },
          {
            count: 1050,
            minRadius: 90,
            maxRadius: 135,
            minSize: 1.35,
            maxSize: 2.25,
            brightness: 0.84,
            heroChance: 0.04,
            seed: 202,
          },
          {
            count: 400,
            minRadius: 58,
            maxRadius: 90,
            minSize: 1.8,
            maxSize: 2.9,
            brightness: 0.98,
            heroChance: 0.11,
            seed: 303,
          },
        ];
    return specs.map((spec) => buildStarLayerGeometry(spec));
  }, [compact]);

  useEffect(() => {
    return () => {
      starLayers.forEach((geometry) => {
        geometry.dispose();
      });
    };
  }, [starLayers]);

  useFrame((_, delta) => {
    if (!tier.reducedMotion) {
      uniforms.uTime.value += Math.min(delta, 0.05);
    }
  });

  return (
    <group>
      <mesh renderOrder={-20} frustumCulled={false}>
        <sphereGeometry args={[240, 64, 48]} />
        <shaderMaterial
          vertexShader={nebulaDomeVertex}
          fragmentShader={nebulaDomeFragment}
          uniforms={uniforms}
          side={BackSide}
          depthWrite={false}
        />
      </mesh>

      {starLayers.map((geometry, index) => (
        <points
          key={`stars-${String(index)}`}
          geometry={geometry}
          renderOrder={-10}
          frustumCulled={false}
        >
          <shaderMaterial
            vertexShader={starfieldVertex}
            fragmentShader={starfieldFragment}
            uniforms={uniforms}
            transparent
            depthWrite={false}
            blending={AdditiveBlending}
          />
        </points>
      ))}
    </group>
  );
}
