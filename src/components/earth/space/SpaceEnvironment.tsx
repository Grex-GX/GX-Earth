import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import type { ReactElement } from "react";
import {
  AdditiveBlending,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  ShaderMaterial,
} from "three";
import type { Group } from "three";

import { DEFAULT_SPACE_THEME } from "@/lib/earth-config";
import type { SpaceTheme } from "@/lib/earth-config";
import type { QualityTier } from "../useQualityTier";
import {
  classicNebulaDomeFragment,
  galacticNebulaDomeFragment,
  galacticNebulaDomeFragmentMobile,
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
  clustered: boolean;
};

type StarPaletteEntry = {
  color: [number, number, number];
  weight: number;
};

const STAR_PALETTE: ReadonlyArray<StarPaletteEntry> = [
  { color: [0.86, 0.95, 1.0], weight: 0.42 },
  { color: [0.54, 0.92, 0.98], weight: 0.24 },
  { color: [0.98, 0.97, 0.93], weight: 0.22 },
  { color: [0.76, 0.68, 0.98], weight: 0.12 },
];

// Asymmetric galactic cluster directions aligned with the deep-space nebula pockets.
const CLUSTER_CENTERS: ReadonlyArray<readonly [number, number, number]> = [
  [-0.74, 0.26, -0.62],
  [0.68, -0.34, -0.65],
  [-0.2, -0.56, 0.8],
  [0.42, 0.52, 0.74],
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
  return [0.86, 0.95, 1.0];
}

function sampleDirection(rng: () => number, clustered: boolean): [number, number, number] {
  if (clustered && rng() < 0.72) {
    const center = CLUSTER_CENTERS[Math.floor(rng() * CLUSTER_CENTERS.length)] ?? [
      -0.74, 0.26, -0.62,
    ];
    const spread = 0.28 + Math.pow(rng(), 1.6) * 0.48;
    const dx = center[0] + (rng() * 2 - 1) * spread;
    const dy = center[1] + (rng() * 2 - 1) * spread;
    const dz = center[2] + (rng() * 2 - 1) * spread;
    const len = Math.hypot(dx, dy, dz);
    if (len > 1e-4) {
      return [dx / len, dy / len, dz / len];
    }
  }
  const u = rng() * 2 - 1;
  const theta = rng() * Math.PI * 2;
  const radial = Math.sqrt(Math.max(0, 1 - u * u));
  return [radial * Math.cos(theta), u, radial * Math.sin(theta)];
}

function buildMergedStarGeometry(specs: ReadonlyArray<StarLayerSpec>): BufferGeometry {
  let total = 0;
  for (const spec of specs) {
    total += spec.count;
  }
  const positions = new Float32Array(total * 3);
  const sizes = new Float32Array(total);
  const colors = new Float32Array(total * 3);
  const phases = new Float32Array(total);
  const brightness = new Float32Array(total);
  const hero = new Float32Array(total);

  let offset = 0;
  for (const spec of specs) {
    const rng = createPrng(spec.seed);
    for (let i = 0; i < spec.count; i += 1) {
      const idx = offset + i;
      const [nx, ny, nz] = sampleDirection(rng, spec.clustered);
      const radius = spec.minRadius + rng() * (spec.maxRadius - spec.minRadius);

      positions[idx * 3] = nx * radius;
      positions[idx * 3 + 1] = ny * radius;
      positions[idx * 3 + 2] = nz * radius;

      const isHero = rng() < spec.heroChance;
      hero[idx] = isHero ? 1 : 0;
      const sizeCurve = Math.pow(rng(), 2.0);
      sizes[idx] =
        spec.minSize + sizeCurve * (spec.maxSize - spec.minSize) + (isHero ? 1.05 : 0);

      const [r, g, b] = pickStarColor(rng());
      colors[idx * 3] = r;
      colors[idx * 3 + 1] = g;
      colors[idx * 3 + 2] = b;

      phases[idx] = rng();
      brightness[idx] = spec.brightness * (0.45 + rng() * 0.55) * (isHero ? 1.15 : 1);
    }
    offset += spec.count;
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

function getStarSpecs(compact: boolean, theme: SpaceTheme): Array<StarLayerSpec> {
  const clustered = theme === "galactic";
  if (compact) {
    return [
      {
        count: 340,
        minRadius: 145,
        maxRadius: 200,
        minSize: 0.95,
        maxSize: 1.55,
        brightness: 0.62,
        heroChance: 0.012,
        seed: 101,
        clustered: false,
      },
      {
        count: 220,
        minRadius: 95,
        maxRadius: 145,
        minSize: 1.25,
        maxSize: 2.15,
        brightness: 0.82,
        heroChance: 0.04,
        seed: 202,
        clustered,
      },
      {
        count: 90,
        minRadius: 55,
        maxRadius: 95,
        minSize: 1.65,
        maxSize: 2.75,
        brightness: 0.95,
        heroChance: 0.11,
        seed: 303,
        clustered: false,
      },
    ];
  }
  return [
    {
      count: 1650,
      minRadius: 145,
      maxRadius: 200,
      minSize: 0.95,
      maxSize: 1.55,
      brightness: 0.62,
      heroChance: 0.012,
      seed: 101,
      clustered: false,
    },
    {
      count: 1250,
      minRadius: 95,
      maxRadius: 145,
      minSize: 1.25,
      maxSize: 2.2,
      brightness: 0.82,
      heroChance: 0.042,
      seed: 202,
      clustered,
    },
    {
      count: 420,
      minRadius: 55,
      maxRadius: 95,
      minSize: 1.7,
      maxSize: 2.85,
      brightness: 0.96,
      heroChance: 0.11,
      seed: 303,
      clustered: false,
    },
  ];
}

type SpaceUniforms = {
  uTime: { value: number };
  uPixelRatio: { value: number };
  uMotion: { value: number };
};

const SPACE_UNIFORM_KEYS: ReadonlyArray<keyof SpaceUniforms> = [
  "uTime",
  "uPixelRatio",
  "uMotion",
];

function applySpaceUniforms(material: ShaderMaterial, uniforms: SpaceUniforms): void {
  const targetUniforms = material.uniforms;
  for (let i = 0; i < SPACE_UNIFORM_KEYS.length; i += 1) {
    const key = SPACE_UNIFORM_KEYS[i];
    if (key === undefined) {
      continue;
    }
    const target = targetUniforms[key];
    if (target !== undefined) {
      target.value = uniforms[key].value;
    }
  }
}

// R3F shallow-clones ShaderMaterial uniform entries; sync live values directly.
function syncSpaceUniforms(root: Group, uniforms: SpaceUniforms): void {
  root.traverse((obj) => {
    const mat = (obj as { material?: unknown }).material;
    if (mat instanceof ShaderMaterial) {
      applySpaceUniforms(mat, uniforms);
      return;
    }
    if (Array.isArray(mat)) {
      for (let i = 0; i < mat.length; i += 1) {
        const item = mat[i];
        if (item instanceof ShaderMaterial) {
          applySpaceUniforms(item, uniforms);
        }
      }
    }
  });
}

// Layered 3D starfield + switchable procedural sky dome ("galactic" default, "classic" preserved).
export function SpaceEnvironment({
  tier,
  extras,
  theme = DEFAULT_SPACE_THEME,
}: {
  tier: QualityTier;
  extras: boolean;
  theme?: SpaceTheme;
}): ReactElement {
  const root = useRef<Group>(null);
  const viewportDpr = useThree((s) => s.viewport.dpr);
  const compact = tier.segments < 90 || !extras;

  const uniforms = useMemo<SpaceUniforms>(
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
    if (root.current !== null) {
      syncSpaceUniforms(root.current, uniforms);
    }
  }, [uniforms, viewportDpr, tier.reducedMotion]);

  const starGeometry = useMemo(() => {
    return buildMergedStarGeometry(getStarSpecs(compact, theme));
  }, [compact, theme]);

  useEffect(() => {
    return () => {
      starGeometry.dispose();
    };
  }, [starGeometry]);

  useFrame((_, delta) => {
    if (!tier.reducedMotion) {
      uniforms.uTime.value += Math.min(delta, 0.05);
    }
    if (root.current !== null) {
      syncSpaceUniforms(root.current, uniforms);
    }
  });

  const domeFragment =
    theme === "classic"
      ? classicNebulaDomeFragment
      : compact
        ? galacticNebulaDomeFragmentMobile
        : galacticNebulaDomeFragment;

  return (
    <group ref={root}>
      <mesh renderOrder={-20} frustumCulled={false}>
        <sphereGeometry args={compact ? [240, 24, 16] : [240, 64, 48]} />
        <shaderMaterial
          key={`dome-${theme}-${String(compact)}`}
          vertexShader={nebulaDomeVertex}
          fragmentShader={domeFragment}
          uniforms={uniforms}
          side={BackSide}
          depthWrite={false}
        />
      </mesh>

      <points key={`stars-${theme}-${String(compact)}`} geometry={starGeometry} renderOrder={-10} frustumCulled={false}>
        <shaderMaterial
          vertexShader={starfieldVertex}
          fragmentShader={starfieldFragment}
          uniforms={uniforms}
          transparent
          depthWrite={false}
          blending={AdditiveBlending}
        />
      </points>
    </group>
  );
}
