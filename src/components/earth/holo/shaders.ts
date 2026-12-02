// GLSL for the holographic layers. Everything animates on the GPU from uTime.

export const pointsVertex = `
  uniform float uTime;
  uniform float uDetail;
  uniform float uSize;
  uniform float uScale;
  uniform float uShare;
  uniform float uScanY;
  attribute float aRand;
  attribute float aCoast;
  varying float vAlpha;
  varying float vBoost;
  void main() {
    float visible = step(aRand, mix(uShare, 1.0, uDetail));
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vec3 n = normalize(normalMatrix * position);
    float facing = dot(n, normalize(-mv.xyz));
    float front = smoothstep(-0.15, 0.35, facing);
    float r2 = fract(aRand * 7.31);
    float r3 = fract(aRand * 13.17);
    // Slow twinkle for all dots plus rare bright sparks.
    float twinkle = 0.7 + 0.3 * sin(uTime * (1.0 + r2 * 1.6) + aRand * 60.0);
    float spark = pow(max(0.0, sin(uTime * 0.7 + r3 * 40.0)), 24.0) * step(0.8, r2);
    vec4 world = modelMatrix * vec4(position, 1.0);
    float scan = exp(-pow((world.y - uScanY) * 9.0, 2.0));
    // Rim brightening gives the planet a lit holographic edge.
    float rim = pow(1.0 - clamp(facing, 0.0, 1.0), 2.0) * front;
    vBoost = aCoast * (0.9 + 0.5 * uDetail) + scan * (0.6 + 0.6 * uDetail) + spark * 1.2 + rim * 0.5;
    float bright = mix(0.55, 1.0, r3);
    vAlpha = visible * mix(0.1, 1.0, front) * twinkle * bright;
    float sizeVar = mix(0.7, 1.35, r2) * (1.0 + 0.6 * aCoast) * (1.0 + spark * 0.8);
    gl_PointSize = visible * uSize * uScale * sizeVar / -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;

export const pointsFragment = `
  uniform vec3 uColor;
  uniform vec3 uHot;
  uniform float uIntensity;
  varying float vAlpha;
  varying float vBoost;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float d = length(c);
    if (d > 0.5) discard;
    // Bright core plus a soft halo so neighbouring dots blend into continuous land.
    float core = smoothstep(0.22, 0.0, d);
    float halo = pow(smoothstep(0.5, 0.0, d), 2.0) * 0.45;
    float a = (core + halo) * vAlpha * uIntensity;
    vec3 col = mix(uColor, uHot, clamp(vBoost * 0.8, 0.0, 1.0));
    gl_FragColor = vec4(col * (1.0 + vBoost * 0.8), a);
  }
`;

export const pulseLineVertex = `
  attribute float aT;
  varying float vT;
  varying float vFront;
  void main() {
    vT = aT;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vFront = smoothstep(-0.2, 0.3, dot(normalize(normalMatrix * position), normalize(-mv.xyz)));
    gl_Position = projectionMatrix * mv;
  }
`;

export const pulseLineFragment = `
  uniform vec3 uColor;
  uniform float uTime;
  uniform float uDetail;
  uniform float uSpeed;
  varying float vT;
  varying float vFront;
  void main() {
    float p = fract(vT - uTime * uSpeed);
    float pulse = pow(1.0 - p, 8.0);
    float a = (0.22 + pulse * 1.4) * uDetail * mix(0.3, 1.0, vFront);
    gl_FragColor = vec4(uColor * (1.0 + pulse), a);
  }
`;

export const gridFragment = `
  uniform vec3 uColor;
  uniform float uDetail;
  uniform float uBase;
  uniform float uGain;
  varying float vFront;
  void main() {
    float a = (uBase + uGain * uDetail) * mix(0.15, 1.0, vFront);
    gl_FragColor = vec4(uColor, a);
  }
`;

export const floatVertex = `
  uniform float uTime;
  uniform float uScale;
  attribute float aRand;
  varying float vAlpha;
  varying float vSquare;
  void main() {
    float ang = uTime * (0.02 + aRand * 0.04);
    float s = sin(ang);
    float c = cos(ang);
    vec3 p = vec3(position.x * c - position.z * s, position.y + sin(uTime * 0.3 + aRand * 20.0) * 0.03, position.x * s + position.z * c);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vSquare = step(0.82, aRand);
    vAlpha = 0.35 + 0.5 * fract(aRand * 13.7);
    gl_PointSize = (0.006 + 0.012 * vSquare) * uScale / -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;

export const floatFragment = `
  uniform vec3 uColor;
  uniform float uDetail;
  varying float vAlpha;
  varying float vSquare;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float round = smoothstep(0.5, 0.15, length(c));
    float a = mix(round, 0.8, vSquare) * vAlpha * uDetail;
    gl_FragColor = vec4(uColor, a);
  }
`;

export const shellVertex = `
  varying vec3 vNormal;
  varying vec3 vView;
  varying vec3 vPos;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vView = normalize(-mv.xyz);
    vPos = position;
    gl_Position = projectionMatrix * mv;
  }
`;

// Inner shell: fresnel glow, fine latitude scan bands and a moving sweep.
export const shellFragment = `
  uniform vec3 uColor;
  uniform float uTime;
  uniform float uDetail;
  uniform float uScanY;
  varying vec3 vNormal;
  varying vec3 vView;
  varying vec3 vPos;
  void main() {
    float f = 1.0 - clamp(dot(vNormal, vView), 0.0, 1.0);
    float fres = pow(f, 2.5);
    float bands = pow(abs(sin(vPos.y * 90.0 + uTime * 0.6)), 24.0);
    float sweep = exp(-pow((vPos.y - uScanY) * 5.0, 2.0));
    float a = fres * 0.35 + bands * (0.02 + 0.05 * uDetail) * (0.3 + fres) + sweep * 0.05 * (0.5 + uDetail);
    gl_FragColor = vec4(uColor, a);
  }
`;

export const lineVertex = `
  varying float vFront;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vFront = smoothstep(-0.2, 0.3, dot(normalize(normalMatrix * position), normalize(-mv.xyz)));
    gl_Position = projectionMatrix * mv;
  }
`;

// Ellipse lines with a travelling comet highlight; aT runs 0..1 around the loop.
export const orbitVertex = `
  attribute float aT;
  varying float vT;
  void main() {
    vT = aT;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const orbitFragment = `
  uniform vec3 uColor;
  uniform float uTime;
  uniform float uDetail;
  uniform float uSpeed;
  uniform float uBase;
  varying float vT;
  void main() {
    float p = fract(vT - uTime * uSpeed);
    float trail = pow(1.0 - p, 14.0);
    float a = (uBase + trail * 0.9) * uDetail;
    gl_FragColor = vec4(uColor * (1.0 + trail), a);
  }
`;

// Satellites ride their ellipse entirely on the GPU.
export const satelliteVertex = `
  uniform float uTime;
  uniform float uScale;
  uniform float uSpeed;
  uniform vec2 uAxes;
  attribute float aPhase;
  varying float vBlink;
  void main() {
    float t = (aPhase - uTime * uSpeed) * 6.2831853;
    vec3 p = vec3(cos(t) * uAxes.x, 0.0, sin(t) * uAxes.y);
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vBlink = 0.7 + 0.3 * sin(uTime * 4.0 + aPhase * 30.0);
    gl_PointSize = 0.03 * uScale / -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;

export const satelliteFragment = `
  uniform vec3 uColor;
  uniform float uDetail;
  varying float vBlink;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5) discard;
    float a = (smoothstep(0.15, 0.0, d) + pow(smoothstep(0.5, 0.0, d), 3.0) * 0.6) * vBlink * uDetail;
    gl_FragColor = vec4(uColor * 1.4, a);
  }
`;

// Flat HUD ticks around the planet; alpha fades in with detail and slowly breathes.
export const tickFragment = `
  uniform vec3 uColor;
  uniform float uDetail;
  uniform float uTime;
  varying float vT;
  void main() {
    float sweep = pow(fract(vT - uTime * 0.04), 6.0);
    gl_FragColor = vec4(uColor, (0.18 + sweep * 0.6) * uDetail);
  }
`;
