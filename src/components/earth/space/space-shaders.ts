// Procedural GLSL shaders for the multi-layered 3D starfield and seamless C-infinity galactic dome.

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

  float dither2(vec2 xy) {
    return fract(sin(dot(xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
  }

  // Smooth C-infinity 3D gyroid field: zero integer grid planes, zero Mach-band seams.
  float gyroid(vec3 p) {
    return dot(sin(p), cos(p.yzx));
  }

  float cosmicFbm(vec3 p) {
    float v = 0.0;
    float amp = 0.5;
    vec3 q = p;
    for (int i = 0; i < 5; i++) {
      v += amp * (gyroid(q) * 0.333 + 0.5);
      q = q.yzx * 1.93 + vec3(1.73, -2.41, 1.19);
      amp *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 dir = normalize(vDir);
    float drift = uTime * 0.004 * uMotion;
    vec3 p = dir * 2.1 + vec3(drift, -drift * 0.4, drift * 0.55);

    // Subtle tilted galactic plane.
    vec3 planeNormal = normalize(vec3(0.28, 0.88, -0.38));
    float planeDist = abs(dot(dir, planeNormal));
    float band = exp(-planeDist * planeDist * 4.5);

    float n1 = cosmicFbm(p);
    float n2 = cosmicFbm(p * 1.55 + vec3(2.3, -1.7, 0.9));
    float wisps = smoothstep(0.28, 0.82, n1 * 0.6 + n2 * 0.4);
    float filaments = smoothstep(0.42, 0.86, n2);

    vec3 baseSpace = vec3(0.0018, 0.004, 0.011);
    vec3 deepNavy = vec3(0.014, 0.044, 0.11);
    vec3 cosmicCyan = vec3(0.0, 0.46, 0.74);
    vec3 subtleViolet = vec3(0.17, 0.095, 0.36);

    vec3 col = baseSpace;
    col += deepNavy * (0.35 + 0.65 * band) * wisps;
    col += cosmicCyan * (band * 0.075 * filaments + wisps * 0.02);
    col += subtleViolet * (smoothstep(0.4, 0.85, n1) * (0.09 * band + 0.028));

    col = max(vec3(0.0), col + dither2(gl_FragCoord.xy) * (1.0 / 255.0));

    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;
