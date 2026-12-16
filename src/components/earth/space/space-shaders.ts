// Procedural GLSL shaders for the multi-layered 3D starfield, galactic dome,
// and volumetric-feel distant nebula clouds.

export const starfieldVertex = `
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uMotion;
  attribute float aSize;
  attribute vec3 aColor;
  attribute float aPhase;
  attribute float aBrightness;
  attribute float aHero;
  varying vec3 vColor;
  varying float vAlpha;
  varying float vHero;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    float dist = max(-mv.z, 25.0);
    float perspective = 140.0 / dist;
    float minPx = (1.25 + aHero * 0.9) * uPixelRatio;
    float maxPx = (4.5 + aHero * 5.0) * uPixelRatio;
    gl_PointSize = clamp(aSize * uPixelRatio * perspective, minPx, maxPx);
    float speed = 0.45 + fract(aPhase * 3.17) * 0.9;
    float twinkle = mix(1.0, 0.78 + 0.22 * sin(uTime * speed + aPhase * 6.2831853), uMotion);
    vColor = aColor;
    vAlpha = aBrightness * twinkle;
    vHero = aHero;
    gl_Position = projectionMatrix * mv;
  }
`;

export const starfieldFragment = `
  varying vec3 vColor;
  varying float vAlpha;
  varying float vHero;
  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    if (d > 0.5) discard;
    float core = smoothstep(0.24, 0.0, d);
    float halo = exp(-d * d * 16.0) * 0.42;
    float crossX = exp(-abs(uv.y) * 28.0) * exp(-abs(uv.x) * 6.5);
    float crossY = exp(-abs(uv.x) * 28.0) * exp(-abs(uv.y) * 6.5);
    float glint = (crossX + crossY) * 0.32 * vHero;
    float alpha = clamp((core + halo + glint) * vAlpha, 0.0, 1.0);
    vec3 color = mix(vColor, vec3(0.92, 0.98, 1.0), core * 0.45);
    gl_FragColor = vec4(color, alpha);
    #include <colorspace_fragment>
  }
`;

export const nebulaDomeVertex = `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const nebulaDomeFragment = `
  uniform float uTime;
  uniform float uMotion;
  varying vec3 vDir;

  float hash3(vec3 p) {
    p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }

  float noise3(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    float n000 = hash3(i + vec3(0.0, 0.0, 0.0));
    float n100 = hash3(i + vec3(1.0, 0.0, 0.0));
    float n010 = hash3(i + vec3(0.0, 1.0, 0.0));
    float n110 = hash3(i + vec3(1.0, 1.0, 0.0));
    float n001 = hash3(i + vec3(0.0, 0.0, 1.0));
    float n101 = hash3(i + vec3(1.0, 0.0, 1.0));
    float n011 = hash3(i + vec3(0.0, 1.0, 1.0));
    float n111 = hash3(i + vec3(1.0, 1.0, 1.0));
    float nx00 = mix(n000, n100, f.x);
    float nx10 = mix(n010, n110, f.x);
    float nx01 = mix(n001, n101, f.x);
    float nx11 = mix(n011, n111, f.x);
    float nxy0 = mix(nx00, nx10, f.y);
    float nxy1 = mix(nx01, nx11, f.y);
    return mix(nxy0, nxy1, f.z);
  }

  float fbm(vec3 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise3(p);
      p = p * 2.07 + vec3(13.1, 7.7, 5.3);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 dir = normalize(vDir);
    float drift = uTime * 0.004 * uMotion;
    vec3 p = dir * 2.6 + vec3(drift, -drift * 0.4, drift * 0.6);

    // Tilted galactic plane.
    vec3 planeNormal = normalize(vec3(0.32, 0.86, -0.39));
    float planeDist = abs(dot(dir, planeNormal));
    float band = exp(-planeDist * planeDist * 6.5);

    float n1 = fbm(p);
    float n2 = fbm(p * 1.85 + vec3(4.2, -2.8, 1.7));
    float wisps = smoothstep(0.38, 0.82, n1 * 0.65 + n2 * 0.35);
    float filaments = smoothstep(0.46, 0.88, n2);

    vec3 deepNavy = vec3(0.016, 0.051, 0.122);
    vec3 cosmicCyan = vec3(0.0, 0.533, 0.8);
    vec3 subtleViolet = vec3(0.18, 0.102, 0.369);

    vec3 col = deepNavy * (0.35 + 0.65 * band) * wisps;
    col += cosmicCyan * (band * 0.095 * filaments + wisps * 0.025);
    col += subtleViolet * (smoothstep(0.45, 0.85, n1) * (0.11 * band + 0.04));

    // Subtle dark dust lane along the center of the galactic band for contrast.
    float dust = smoothstep(0.48, 0.78, fbm(p * 2.7 + vec3(9.1, 2.3, 6.4))) * exp(-planeDist * planeDist * 18.0);
    col *= 1.0 - dust * 0.45;

    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;

export const nebulaCloudVertex = `
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uMotion;
  attribute float aSize;
  attribute vec3 aColor;
  attribute float aOpacity;
  attribute float aPhase;
  varying vec3 vColor;
  varying float vOpacity;
  void main() {
    float drift = uTime * 0.008 * uMotion;
    float s = sin(drift + aPhase);
    float c = cos(drift + aPhase);
    vec3 p = vec3(
      position.x * c - position.z * s * 0.15,
      position.y + sin(uTime * 0.05 * uMotion + aPhase * 6.2831853) * 0.8,
      position.z
    );
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    float dist = max(-mv.z, 20.0);
    gl_PointSize = clamp(aSize * uPixelRatio * (100.0 / dist), 32.0 * uPixelRatio, 360.0 * uPixelRatio);
    vColor = aColor;
    vOpacity = aOpacity;
    gl_Position = projectionMatrix * mv;
  }
`;

export const nebulaCloudFragment = `
  varying vec3 vColor;
  varying float vOpacity;
  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    if (d > 0.5) discard;
    float soft = pow(smoothstep(0.5, 0.0, d), 2.4);
    gl_FragColor = vec4(vColor, soft * vOpacity);
    #include <colorspace_fragment>
  }
`;
