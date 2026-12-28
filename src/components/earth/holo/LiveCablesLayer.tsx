import { useThree } from "@react-three/fiber";
import { useEffect, useMemo } from "react";
import type { ReactElement, RefObject } from "react";
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Matrix4,
  Vector3,
} from "three";
import type { Camera, Group, PerspectiveCamera } from "three";

import type { BuiltCablePolylines } from "@/lib/cables/geometry";
import { EARTH_OCCLUSION_RADIUS } from "@/lib/geo/coordinates";
import { colorUniform } from "./uniforms";
import type { SharedUniforms } from "./uniforms";

const TAP_MAX_MOVE_PX = 6;
const TAP_MAX_DURATION_MS = 450;

function isPerspectiveCamera(cam: Camera): cam is PerspectiveCamera {
  return "isPerspectiveCamera" in cam && cam.isPerspectiveCamera === true;
}

const cableVertex = `
  attribute float aSelected;
  varying float vSelected;
  void main() {
    vSelected = aSelected;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const cableFragment = `
  uniform vec3 uCableColor;
  uniform float uDetail;
  uniform float uTone;
  uniform float uTime;
  uniform float uTrajectoryOpacity;
  varying float vSelected;
  void main() {
    float reveal = smoothstep(0.45, 1.0, uDetail);
    if (reveal <= 0.01) discard;
    float pulse = 0.85 + 0.15 * sin(uTime * 3.5);
    vec3 highlight = mix(uCableColor, vec3(0.95, 1.0, 1.0), 0.45);
    vec3 col = mix(uCableColor, highlight * pulse, vSelected);
    float opacityScale = 0.25 + 0.75 * clamp(uTrajectoryOpacity, 0.0, 2.0);
    float alpha = mix(0.46, 0.96, vSelected) * reveal * (0.45 + 0.55 * uTone) * opacityScale;
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
    #include <colorspace_fragment>
  }
`;

const scratchInvSpin = new Matrix4();
const scratchRayOrigin = new Vector3();
const scratchRayDir = new Vector3();

export function LiveCablesLayer({
  enabled,
  shared,
  built,
  spinRef,
  selectedId,
  onSelectCable,
}: {
  enabled: boolean;
  shared: SharedUniforms;
  built: ReadonlyArray<BuiltCablePolylines>;
  spinRef: RefObject<Group | null>;
  selectedId: string | null;
  onSelectCable: (cableId: string | null) => void;
}): ReactElement | null {
  const { camera, gl } = useThree();

  const geometry = useMemo(() => {
    let segmentCount = 0;
    for (let i = 0; i < built.length; i += 1) {
      const entry = built[i];
      if (entry === undefined) {
        continue;
      }
      for (let p = 0; p < entry.polylines.length; p += 1) {
        const line = entry.polylines[p];
        if (line !== undefined && line.length >= 2) {
          segmentCount += line.length - 1;
        }
      }
    }

    const pos = new Float32Array(Math.max(6, segmentCount * 6));
    const sel = new Float32Array(Math.max(2, segmentCount * 2));
    let cursor = 0;

    for (let i = 0; i < built.length; i += 1) {
      const entry = built[i];
      if (entry === undefined) {
        continue;
      }
      const isSel = entry.cable.id === selectedId ? 1 : 0;
      for (let p = 0; p < entry.polylines.length; p += 1) {
        const line = entry.polylines[p];
        if (line === undefined) {
          continue;
        }
        for (let k = 0; k < line.length - 1; k += 1) {
          const a = line[k];
          const b = line[k + 1];
          if (a === undefined || b === undefined) {
            continue;
          }
          pos[cursor * 3] = a[0];
          pos[cursor * 3 + 1] = a[1];
          pos[cursor * 3 + 2] = a[2];
          sel[cursor] = isSel;
          cursor += 1;

          pos[cursor * 3] = b[0];
          pos[cursor * 3 + 1] = b[1];
          pos[cursor * 3 + 2] = b[2];
          sel[cursor] = isSel;
          cursor += 1;
        }
      }
    }

    const geo = new BufferGeometry();
    geo.setAttribute("position", new BufferAttribute(pos, 3));
    geo.setAttribute("aSelected", new BufferAttribute(sel, 1));
    geo.setDrawRange(0, cursor);
    return geo;
  }, [built, selectedId]);

  useEffect(() => {
    return () => {
      geometry.dispose();
    };
  }, [geometry]);

  const uniforms = useMemo(
    () => ({
      uCableColor: colorUniform("#14b8a6"),
      uDetail: shared.uDetail,
      uTone: shared.uTone,
      uTime: shared.uTime,
      uTrajectoryOpacity: shared.uTrajectoryOpacity,
    }),
    [shared],
  );

  // Analytical ray-to-vertex cable picking with front-hemisphere horizon occlusion.
  useEffect(() => {
    if (!enabled) {
      return () => {};
    }
    const dom = gl.domElement;
    let downX = 0;
    let downY = 0;
    let downAt = 0;
    let downPointerType = "mouse";

    const handleDown = (event: PointerEvent): void => {
      if (event.button !== 0) {
        return;
      }
      downX = event.clientX;
      downY = event.clientY;
      downAt = performance.now();
      downPointerType = event.pointerType;
    };

    const handleUp = (event: PointerEvent): void => {
      if (event.button !== 0) {
        return;
      }
      if (
        Math.hypot(event.clientX - downX, event.clientY - downY) > TAP_MAX_MOVE_PX ||
        performance.now() - downAt > TAP_MAX_DURATION_MS
      ) {
        return;
      }
      const spin = spinRef.current;
      if (spin === null || !isPerspectiveCamera(camera)) {
        return;
      }
      const rect = dom.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) {
        return;
      }
      const ndcX = ((event.clientX - rect.left) / rect.width) * 2 - 1;
      const ndcY = -(((event.clientY - rect.top) / rect.height) * 2 - 1);

      scratchRayOrigin.setFromMatrixPosition(camera.matrixWorld);
      scratchRayDir.set(ndcX, ndcY, 0.5).unproject(camera).sub(scratchRayOrigin).normalize();
      scratchInvSpin.copy(spin.matrixWorld).invert();
      scratchRayOrigin.applyMatrix4(scratchInvSpin);
      scratchRayDir.transformDirection(scratchInvSpin).normalize();

      const ox = scratchRayOrigin.x;
      const oy = scratchRayOrigin.y;
      const oz = scratchRayOrigin.z;
      const dx = scratchRayDir.x;
      const dy = scratchRayDir.y;
      const dz = scratchRayDir.z;
      const b = ox * dx + oy * dy + oz * dz;
      const cEarth = ox * ox + oy * oy + oz * oz - EARTH_OCCLUSION_RADIUS * EARTH_OCCLUSION_RADIUS;
      const disc = b * b - cEarth;
      const tEarth = disc >= 0 ? -b - Math.sqrt(disc) : null;
      const pxPerRad = rect.height / (2 * Math.tan(((camera.fov * 0.5) * Math.PI) / 180));

      let bestPx = downPointerType === "touch" ? 20 : 12;
      let bestId: string | null = null;

      for (let i = 0; i < built.length; i += 1) {
        const entry = built[i];
        if (entry === undefined) {
          continue;
        }
        for (let p = 0; p < entry.polylines.length; p += 1) {
          const line = entry.polylines[p];
          if (line === undefined) {
            continue;
          }
          for (let k = 0; k < line.length; k += 1) {
            const pt = line[k];
            if (pt === undefined) {
              continue;
            }
            const vx = pt[0] - ox;
            const vy = pt[1] - oy;
            const vz = pt[2] - oz;
            const tProj = vx * dx + vy * dy + vz * dz;
            if (tProj <= 0 || (tEarth !== null && tProj > tEarth + 0.025)) {
              continue;
            }
            const perp = Math.hypot(vy * dz - vz * dy, vz * dx - vx * dz, vx * dy - vy * dx);
            const distPx = (perp / tProj) * pxPerRad;
            if (distPx < bestPx) {
              bestPx = distPx;
              bestId = entry.cable.id;
            }
          }
        }
      }

      if (bestId !== null) {
        onSelectCable(bestId);
      }
    };

    dom.addEventListener("pointerdown", handleDown);
    dom.addEventListener("pointerup", handleUp);
    return () => {
      dom.removeEventListener("pointerdown", handleDown);
      dom.removeEventListener("pointerup", handleUp);
    };
  }, [enabled, gl, camera, spinRef, built, onSelectCable]);

  if (!enabled) {
    return null;
  }

  return (
    <lineSegments geometry={geometry} renderOrder={5.1} frustumCulled={false}>
      <shaderMaterial
        vertexShader={cableVertex}
        fragmentShader={cableFragment}
        uniforms={uniforms}
        transparent
        depthWrite={false}
        blending={AdditiveBlending}
      />
    </lineSegments>
  );
}
