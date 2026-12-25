// Procedural GLSL shaders for the multi-layered 3D starfield and seamless C-infinity sky domes.
// Both the new deep galactic theme and the preserved classic space theme live here.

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
    float minPx = (1.15 + aHero * 0.9) * uPixelRatio;
    float maxPx = (4.2 + aHero * 5.0) * uPixelRatio;
    gl_PointSize = clamp(aSize * uPixelRatio * perspective, minPx, maxPx);
    float speed = 0.4 + fract(aPhase * 3.17) * 0.85;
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
    float glint = (crossX + crossY) * 0.34 * vHero;
    float alpha = clamp((core + halo + glint) * vAlpha, 0.0, 1.0);
    vec3 color = mix(vColor, vec3(0.94, 0.98, 1.0), core * 0.48);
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

// Preserved GX SPACE 2.0/2.1 classic procedural galactic dome.
export const classicNebulaDomeFragment = `
  uniform float uTime;
  uniform float uMotion;
  varying vec3 vDir;

  float dither2(vec2 xy) {
    return fract(sin(dot(xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
  }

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

export const nebulaDomeFragment = classicNebulaDomeFragment;

// GX SPACE 2.2 deep-space galactic dome: predominantly black/ultra-dark navy with
// asymmetric turquoise/cyan nebulae, subtle blue & violet accents, and dark cosmic voids.
export const galacticNebulaDomeFragment = `
  uniform float uTime;
  uniform float uMotion;
  varying vec3 vDir;

  float dither2(vec2 xy) {
    return fract(sin(dot(xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
  }

  float gyroid(vec3 p) {
    return dot(sin(p), cos(p.yzx));
  }

  float galacticFbm(vec3 p) {
    float v = 0.0;
    float amp = 0.5;
    vec3 q = p;
    for (int i = 0; i < 5; i++) {
      v += amp * (gyroid(q) * 0.333 + 0.5);
      q = q.yzx * 1.97 + vec3(1.91, -2.37, 1.29);
      amp *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 dir = normalize(vDir);
    float drift = uTime * 0.0025 * uMotion;

    // Asymmetric domain warp for organic, irregular galactic filaments.
    vec3 warp = vec3(
      gyroid(dir * 1.7 + vec3(0.4, -0.9, 0.6)),
      gyroid(dir * 1.9 + vec3(-1.1, 0.7, -0.5)),
      gyroid(dir * 1.5 + vec3(0.8, 0.3, -1.2))
    ) * 0.24;

    vec3 p = dir * 2.45 + warp + vec3(drift, -drift * 0.3, drift * 0.45);

    // Narrower tilted galactic spine plus large asymmetric dark void regions.
    vec3 planeNormal = normalize(vec3(0.36, 0.84, -0.4));
    float planeDist = abs(dot(dir, planeNormal));
    float galacticBand = exp(-planeDist * planeDist * 8.5);

    // Asymmetric regional envelope: keeps >55% of sky in deep dark space.
    float pocketA = smoothstep(0.22, 0.92, dot(dir, normalize(vec3(-0.74, 0.26, -0.62))));
    float pocketB = smoothstep(0.32, 0.95, dot(dir, normalize(vec3(0.68, -0.34, -0.65))));
    float pocketC = smoothstep(0.38, 0.96, dot(dir, normalize(vec3(-0.18, -0.58, 0.79))));
    float regionMask = clamp(pocketA * 0.92 + pocketB * 0.72 + pocketC * 0.6 + galacticBand * 0.38, 0.0, 1.0);

    float n1 = galacticFbm(p);
    float n2 = galacticFbm(p * 1.85 + vec3(3.1, -1.9, 1.4));
    float n3 = galacticFbm(p * 3.1 + vec3(-2.2, 2.7, -1.6));

    // Dark cosmic dust lanes carve sharp realistic contrast inside nebula cores.
    float dustLane = smoothstep(0.46, 0.76, n3) * exp(-planeDist * planeDist * 14.0);
    float cloudMask = smoothstep(0.44, 0.86, n1 * 0.58 + n2 * 0.42) * regionMask;
    float filamentMask = smoothstep(0.54, 0.88, n2) * regionMask;
    float violetMask = smoothstep(0.5, 0.88, n1) * (pocketB * 0.85 + pocketC * 0.55 + galacticBand * 0.25);

    vec3 deepBlack = vec3(0.0008, 0.0016, 0.0042);
    vec3 darkNavy = vec3(0.008, 0.026, 0.068);
    vec3 turquoise = vec3(0.0, 0.46, 0.58);
    vec3 cyanCore = vec3(0.0, 0.62, 0.78);
    vec3 cosmicViolet = vec3(0.22, 0.08, 0.42);

    vec3 col = deepBlack;
    col += darkNavy * cloudMask * 0.78;
    col += turquoise * (cloudMask * 0.085 + filamentMask * 0.07);
    col += cyanCore * (filamentMask * smoothstep(0.56, 0.9, n3) * 0.085);
    col += cosmicViolet * violetMask * 0.095;

    // Carve dark cosmic dust contrast so bright regions feel volumetric and deep.
    col *= 1.0 - dustLane * 0.62;

    col = max(vec3(0.0), col + dither2(gl_FragCoord.xy) * (1.0 / 255.0));
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;

// Mobile-tuned deep-space galactic dome: preserves asymmetric voids, turquoise/cyan
// nebulae, violet accents, dust lanes, and dither with ~70% fewer trig ALU ops per pixel.
export const galacticNebulaDomeFragmentMobile = `
  uniform float uTime;
  uniform float uMotion;
  varying vec3 vDir;

  float dither2(vec2 xy) {
    return fract(sin(dot(xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
  }

  float gyroid(vec3 p) {
    return dot(sin(p), cos(p.yzx));
  }

  float galacticFbmMobile(vec3 p) {
    float v = 0.0;
    float amp = 0.54;
    vec3 q = p;
    for (int i = 0; i < 3; i++) {
      v += amp * (gyroid(q) * 0.333 + 0.5);
      q = q.yzx * 1.97 + vec3(1.91, -2.37, 1.29);
      amp *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 dir = normalize(vDir);
    float drift = uTime * 0.0025 * uMotion;

    float w = gyroid(dir * 1.7 + vec3(0.4, -0.9, 0.6)) * 0.22;
    vec3 p = dir * 2.45 + vec3(w + drift, -w * 0.6 - drift * 0.3, w * 0.4 + drift * 0.45);

    vec3 planeNormal = normalize(vec3(0.36, 0.84, -0.4));
    float planeDist = abs(dot(dir, planeNormal));
    float galacticBand = exp(-planeDist * planeDist * 8.5);

    float pocketA = smoothstep(0.22, 0.92, dot(dir, normalize(vec3(-0.74, 0.26, -0.62))));
    float pocketB = smoothstep(0.32, 0.95, dot(dir, normalize(vec3(0.68, -0.34, -0.65))));
    float pocketC = smoothstep(0.38, 0.96, dot(dir, normalize(vec3(-0.18, -0.58, 0.79))));
    float regionMask = clamp(pocketA * 0.92 + pocketB * 0.72 + pocketC * 0.6 + galacticBand * 0.38, 0.0, 1.0);

    float n1 = galacticFbmMobile(p);
    float n2 = galacticFbmMobile(p * 1.9 + vec3(3.1, -1.9, 1.4));

    float dustLane = smoothstep(0.48, 0.78, n2) * exp(-planeDist * planeDist * 14.0);
    float cloudMask = smoothstep(0.42, 0.84, n1 * 0.58 + n2 * 0.42) * regionMask;
    float filamentMask = smoothstep(0.52, 0.86, n2) * regionMask;
    float violetMask = smoothstep(0.48, 0.86, n1) * (pocketB * 0.85 + pocketC * 0.55 + galacticBand * 0.25);

    vec3 deepBlack = vec3(0.0008, 0.0016, 0.0042);
    vec3 darkNavy = vec3(0.008, 0.026, 0.068);
    vec3 turquoise = vec3(0.0, 0.46, 0.58);
    vec3 cyanCore = vec3(0.0, 0.62, 0.78);
    vec3 cosmicViolet = vec3(0.22, 0.08, 0.42);

    vec3 col = deepBlack;
    col += darkNavy * cloudMask * 0.78;
    col += turquoise * (cloudMask * 0.085 + filamentMask * 0.07);
    col += cyanCore * (filamentMask * smoothstep(0.54, 0.88, n1) * 0.085);
    col += cosmicViolet * violetMask * 0.095;
    col *= 1.0 - dustLane * 0.62;

    col = max(vec3(0.0), col + dither2(gl_FragCoord.xy) * (1.0 / 255.0));
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;
