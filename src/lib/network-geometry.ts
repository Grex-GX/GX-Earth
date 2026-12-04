import { Vector3 } from "three";
import { CITY_ROUTES, NETWORK_CITIES } from "./city-connections";
import { latLngToVector } from "./land-sampling";

export function networkPosition(lat: number, lng: number): Vector3 {
  const [x, y, z] = latLngToVector((lat * Math.PI) / 180, (lng * Math.PI) / 180);
  return new Vector3(x, y, z);
}

// Spherical interpolation gives uniform angular speed, unlike normalized linear interpolation.
export function greatCirclePoint(a: Vector3, b: Vector3, t: number, lift: number): Vector3 {
  const angle = Math.acos(Math.max(-1, Math.min(1, a.dot(b))));
  const sine = Math.sin(angle);
  const p =
    Math.abs(sine) < 0.000001
      ? a.clone().lerp(b, t).normalize()
      : a
          .clone()
          .multiplyScalar(Math.sin((1 - t) * angle) / sine)
          .addScaledVector(b, Math.sin(t * angle) / sine);
  return p.multiplyScalar(1.012 + Math.sin(t * Math.PI) * lift);
}

export type NetworkGeometry = {
  positions: Float32Array;
  progress: Float32Array;
  phases: Float32Array;
  nodes: Float32Array;
  hubs: Float32Array;
  nodePhases: Float32Array;
  from: Float32Array;
  to: Float32Array;
  lifts: Float32Array;
  routePhases: Float32Array;
};

export function buildNetworkData(compact: boolean): NetworkGeometry {
  const positions: Array<number> = [];
  const progress: Array<number> = [];
  const phases: Array<number> = [];
  const from: Array<number> = [];
  const to: Array<number> = [];
  const lifts: Array<number> = [];
  const routePhases: Array<number> = [];
  CITY_ROUTES.forEach((route, index) => {
    const a = networkPosition(route.fromLat, route.fromLng);
    const b = networkPosition(route.toLat, route.toLng);
    const angle = Math.acos(Math.max(-1, Math.min(1, a.dot(b))));
    const lift = 0.015 + angle * (route.intercontinental ? 0.07 : 0.025);
    const phase = (index * 0.61803398875) % 1;
    const steps = Math.max(12, Math.ceil(angle * (compact ? 30 : 60)));
    for (let i = 0; i < steps; i++) {
      for (const t of [i / steps, (i + 1) / steps]) {
        const p = greatCirclePoint(a, b, t, lift);
        positions.push(p.x, p.y, p.z);
        progress.push(t);
        phases.push(phase);
      }
    }
    from.push(a.x, a.y, a.z);
    to.push(b.x, b.y, b.z);
    lifts.push(lift);
    routePhases.push(phase);
  });
  const nodes: Array<number> = [];
  NETWORK_CITIES.forEach((city) => {
    const p = networkPosition(city.lat, city.lng).multiplyScalar(1.014);
    nodes.push(p.x, p.y, p.z);
  });
  return {
    positions: new Float32Array(positions),
    progress: new Float32Array(progress),
    phases: new Float32Array(phases),
    nodes: new Float32Array(nodes),
    hubs: new Float32Array(NETWORK_CITIES.map((city) => city.hub)),
    nodePhases: new Float32Array(NETWORK_CITIES.map((_city, index) => index * 0.618)),
    from: new Float32Array(from),
    to: new Float32Array(to),
    lifts: new Float32Array(lifts),
    routePhases: new Float32Array(routePhases),
  };
}
