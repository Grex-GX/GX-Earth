// GLSL for the holographic layers. Everything animates on the GPU from uTime.

export const geographicVertex = `
  varying vec3 vPosition;
  varying vec3 vNormal;
  varying vec3 vView;
  void main() {
    vPosition = position;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vView = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }
`;

export const geographicFragment = `
  uniform sampler2D uAtlas;
  uniform vec3 uBorderColor;
  uniform vec3 uBlue;
  uniform float uTime;
  uniform float uDetail;
  uniform float uSceneBrightness;
  uniform float uEarthOceanOpacity;
  uniform float uEarthContinentOpacity;
  uniform float uDepthMode;
  varying vec3 vPosition;
  varying vec3 vNormal;
  varying vec3 vView;
  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }
  void main() {
    vec3 p = normalize(vPosition);
    vec2 uv = vec2((atan(p.x, p.z) + 3.14159265) / 6.2831853,
                   (asin(clamp(p.y, -1.0, 1.0)) + 1.57079633) / 3.14159265);
    vec4 data = texture2D(uAtlas, uv);
    float land = data.r;
    float coast = data.g;
    float border = data.b;
    float front = gl_FrontFacing ? 1.0 : 0.0;
    float facing = abs(dot(normalize(vNormal), normalize(vView)));
    float rim = pow(1.0 - facing, 3.5);
    // Stable fine digital grain, not large isolated point sprites.
    float grain = hash(floor(uv * vec2(2300.0, 1150.0)));
    float textile = smoothstep(0.85, 1.0, grain) * land * 0.4;
    float scan = pow(0.5 + 0.5 * sin(p.y * 340.0 + uTime * 0.2), 18.0);
    float detail = 0.65 + 0.35 * uDetail;
    float depthMode = clamp(uDepthMode, 0.0, 1.0);
    float rear = mix(mix(0.46, 0.2, depthMode), 1.0, front);
    float sceneGain = clamp(uSceneBrightness, 0.0, 2.0) * 1.45 / (1.0 + 0.22 * max(0.0, uSceneBrightness - 1.0));
    float oceanOp = clamp(uEarthOceanOpacity, 0.0, 1.5);
    float contOp = clamp(uEarthContinentOpacity, 0.0, 1.5);
    vec3 ocean = (vec3(0.004, 0.008, 0.014) + uBorderColor * rim * 0.06) * mix(0.35, 1.0, oceanOp);
    vec3 surface = mix(vec3(0.045, 0.1, 0.17), uBorderColor, 0.1) * land *
                   (0.75 + textile * 0.3 * detail + scan * 0.01) * mix(0.45, 1.0, contOp);
    // The atlas supplies soft edge light; high-resolution vector lines supply the sharp core.
    vec3 lines = uBorderColor * (coast * 0.16 + border * 0.018) * mix(0.45, 1.0, contOp);
    float oceanAlpha = 0.88 * oceanOp;
    float landAlpha = 0.84 * contOp;
    float frontAlpha = mix(oceanAlpha, landAlpha, land) + coast * 0.08 * contOp;
    float rearSurfaceScale = mix(0.55, 0.18, clamp(oceanOp, 0.0, 1.0)) * (0.25 + 0.75 * clamp(contOp, 0.0, 1.0));
    float backAlpha = (land * 0.52 + coast * 0.18 + 0.06 * oceanOp) * rearSurfaceScale;
    float holoAlpha = mix(backAlpha, frontAlpha, front);
    float depthAlpha = (mix(0.34 * oceanOp, 0.44 * contOp, land) + coast * 0.06 * contOp) * mix(0.42, 1.0, front);
    float alpha = mix(holoAlpha, depthAlpha, depthMode);
    // City emission lives in CityLights, keeping populated places sharp at close zoom.
    gl_FragColor = vec4((ocean + surface + lines) * rear * sceneGain, clamp(alpha, 0.0, mix(0.96, 1.0, depthMode)));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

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

export const cityLightVertex = `
  uniform float uTime;
  uniform float uDetail;
  uniform float uScale;
  attribute float aWeight;
  attribute float aPhase;
  varying float vAlpha;
  varying float vWeight;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vec3 n = normalize(normalMatrix * position);
    float facing = dot(n, normalize(-mv.xyz));
    float front = smoothstep(-0.08, 0.22, facing);
    float twinkle = 0.96 + 0.04 * sin(uTime * (0.35 + aPhase * 0.25) + aPhase * 6.2831853);
    float worldSize = 0.002 + 0.0085 * pow(aWeight, 1.4);
    gl_PointSize = clamp(worldSize * uScale / -mv.z, 1.4, 14.0);
    vAlpha = mix(0.04, 1.0, front) * (0.6 + 0.9 * aWeight) *
             (0.72 + 0.28 * uDetail) * twinkle;
    vWeight = aWeight;
    gl_Position = projectionMatrix * mv;
  }
`;

export const cityLightFragment = `
  uniform vec3 uCityColor;
  uniform float uTone;
  uniform float uCityIntensity;
  uniform float uCityOpacity;
  uniform float uSceneBrightness;
  varying float vAlpha;
  varying float vWeight;
  void main() {
    vec2 c = gl_PointCoord - 0.5;
    float d = length(c);
    if (d > 0.5) discard;
    float core = 1.0 - smoothstep(0.08, 0.22, d);
    float halo = exp(-d * d * 18.0) * (1.0 - smoothstep(0.28, 0.5, d));
    float op = clamp(uCityOpacity, 0.0, 2.0);
    float intensity = clamp(uCityIntensity, 0.0, 2.0) / (1.0 + 0.18 * max(0.0, uCityIntensity - 1.0));
    float sceneGain = clamp(uSceneBrightness, 0.0, 2.0) * 1.45 / (1.0 + 0.22 * max(0.0, uSceneBrightness - 1.0));
    float alpha = (core * 0.95 + halo * 0.45) * vAlpha * 0.65 * (0.25 + 0.75 * uTone) * op;
    vec3 outerTint = mix(uCityColor, vec3(0.56, 0.92, 1.0), 0.35);
    vec3 glow = mix(outerTint, uCityColor, smoothstep(0.5, 0.15, d));
    vec3 white = mix(uCityColor, vec3(0.9, 0.99, 1.0), 0.2);
    vec3 color = mix(glow, white, core * (0.25 + 0.45 * vWeight));
    gl_FragColor = vec4(color * (0.9 + 0.6 * vWeight) * intensity * sceneGain, clamp(alpha, 0.0, 1.0));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export const pulseLineVertex = `
  attribute float aT;
  attribute float aOffset;
  attribute float aArcWeight;
  varying float vT;
  varying float vFront;
  varying float vOffset;
  varying float vWeight;
  void main() {
    vT = aT;
    vOffset = aOffset;
    vWeight = aArcWeight;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vFront = smoothstep(-0.18, 0.28, dot(normalize(normalMatrix * position), normalize(-mv.xyz)));
    gl_Position = projectionMatrix * mv;
  }
`;

export const pulseLineFragment = `
  uniform vec3 uColor;
  uniform vec3 uHighlight;
  uniform float uTime;
  uniform float uDetail;
  uniform float uSpeed;
  uniform float uGlow;
  uniform float uTone;
  varying float vT;
  varying float vFront;
  varying float vOffset;
  varying float vWeight;
  void main() {
    float p = fract(vT - uTime * uSpeed + vOffset);
    float head = pow(1.0 - p, 14.0);
    float trail = pow(1.0 - p, 4.5) * 0.45;
    float wave = head + trail;
    float base = 0.24 + 0.16 * vWeight;
    float modeBoost = 0.48 + 0.52 * uDetail;
    float a = (base + wave * (0.62 + 0.3 * vWeight)) * modeBoost * mix(0.1, 1.0, vFront) * uGlow * (0.35 + 0.65 * uTone);
    vec3 col = mix(uColor, uHighlight, clamp(head * 1.15, 0.0, 1.0));
    gl_FragColor = vec4(col * (1.0 + head * 0.85), clamp(a, 0.0, 1.0));
  }
`;

export const geographicLineVertex = `
  varying float vFront;
  varying float vDistance;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vFront = smoothstep(-0.12, 0.18, dot(normalize(normalMatrix * position), normalize(-mv.xyz)));
    vDistance = -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;

export const geographicLineFragment = `
  uniform vec3 uBorderColor;
  uniform float uDetail;
  uniform float uBorder;
  uniform float uGlow;
  uniform float uTone;
  uniform float uBorderOpacity;
  uniform float uSceneBrightness;
  uniform float uEarthOceanOpacity;
  uniform float uEarthContinentOpacity;
  varying float vFront;
  varying float vDistance;
  void main() {
    float close = 1.0 - smoothstep(1.1, 3.5, vDistance);
    float coast = 0.72 + 0.1 * uDetail;
    float border = 0.3 + 0.04 * uDetail + 0.03 * close;
    float op = clamp(uBorderOpacity, 0.0, 2.0);
    float coastScale = 0.35 + 0.65 * op;
    float lineOpacity = mix(coastScale, op, uBorder);
    float sceneGain = clamp(uSceneBrightness, 0.0, 2.0) * 1.45 / (1.0 + 0.22 * max(0.0, uSceneBrightness - 1.0));
    float rearGeo = mix(0.42, 0.06, clamp(uEarthOceanOpacity, 0.0, 1.0)) * (0.35 + 0.65 * clamp(uEarthContinentOpacity, 0.0, 1.0));
    float hemiVis = mix(rearGeo, 1.0, vFront);
    float alpha = mix(coast, border, uBorder) * hemiVis * uGlow * (0.65 + 0.35 * uTone) * lineOpacity;
    vec3 col = mix(uBorderColor * 1.08, uBorderColor * 0.94, uBorder);
    gl_FragColor = vec4(col * sceneGain, clamp(alpha, 0.0, 1.0));
    #include <colorspace_fragment>
  }
`;

export const endpointVertex = `
  uniform float uScale;
  varying float vAlpha;
  void main() {
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    float facing = dot(normalize(normalMatrix * position), normalize(-mv.xyz));
    vAlpha = mix(0.1, 1.0, smoothstep(-0.12, 0.22, facing));
    gl_PointSize = clamp(0.008 * uScale / -mv.z, 2.5, 11.0);
    gl_Position = projectionMatrix * mv;
  }
`;

export const endpointFragment = `
  uniform vec3 uColor;
  uniform float uDetail;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5) discard;
    float core = 1.0 - smoothstep(0.04, 0.18, d);
    float ring = exp(-pow((d - 0.3) * 14.0, 2.0)) * 0.42;
    float halo = exp(-d * d * 18.0) * (1.0 - smoothstep(0.32, 0.5, d));
    float alpha = (core * 0.82 + halo * 0.38 + ring) * vAlpha * (0.5 + 0.5 * uDetail);
    gl_FragColor = vec4(mix(uColor, vec3(0.88, 0.98, 1.0), core * 0.5), alpha);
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
    float a = fres * 0.035 + bands * (0.003 + 0.006 * uDetail) * (0.3 + fres) + sweep * 0.008 * uDetail;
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
  uniform float uPhase;
  uniform float uTone;
  varying float vT;
  void main() {
    float p = fract(vT - (uPhase - uTime * uSpeed));
    float trail = pow(1.0 - p, 12.0);
    float modeBoost = 0.36 + 0.64 * uDetail;
    float a = (uBase + trail * 0.42) * modeBoost * (0.65 + 0.35 * uTone);
    gl_FragColor = vec4(uColor * (1.0 + trail * 0.85), clamp(a, 0.0, 1.0));
  }
`;

// Rear-of-Earth pass for decorative orbital rings: softly visible through the translucent globe.
export const orbitRearVertex = `
  attribute float aT;
  varying float vT;
  varying vec3 vWorldPos;
  void main() {
    vT = aT;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

export const orbitRearFragment = `
  uniform vec3 uColor;
  uniform float uTime;
  uniform float uDetail;
  uniform float uSpeed;
  uniform float uBase;
  uniform float uPhase;
  uniform float uTone;
  uniform float uRearOrbitOpacity;
  varying float vT;
  varying vec3 vWorldPos;
  void main() {
    if (uRearOrbitOpacity <= 0.01) discard;
    vec3 segD = vWorldPos - cameraPosition;
    float segLenSq = max(dot(segD, segD), 1e-8);
    float tClose = clamp(-dot(cameraPosition, segD) / segLenSq, 0.0, 1.0);
    float closestR = length(cameraPosition + segD * tClose);
    float behindEarth = 1.0 - smoothstep(0.984, 0.997, closestR);
    if (behindEarth <= 0.01) discard;
    float p = fract(vT - (uPhase - uTime * uSpeed));
    float trail = pow(1.0 - p, 12.0);
    float modeBoost = 0.36 + 0.64 * uDetail;
    vec3 col = mix(uColor, vec3(0.16, 0.72, 0.96), 0.35) * (0.95 + trail * 0.55);
    float a = (max(uBase, 0.26) + trail * 0.52) * modeBoost * (0.65 + 0.35 * uTone) * behindEarth * clamp(uRearOrbitOpacity, 0.0, 1.0);
    gl_FragColor = vec4(col, clamp(a, 0.0, 0.92));
  }
`;

// Satellites ride their ellipse entirely on the GPU and align along the orbital tangent.
export const satelliteVertex = `
  uniform float uTime;
  uniform float uScale;
  uniform float uSpeed;
  uniform float uSatScale;
  uniform vec2 uAxes;
  attribute float aPhase;
  attribute float aPart;
  varying float vBlink;
  varying float vPart;
  void main() {
    float t = (aPhase - uTime * uSpeed) * 6.2831853;
    vec3 center = vec3(cos(t) * uAxes.x, 0.0, sin(t) * uAxes.y);
    vec3 forward = normalize(vec3(sin(t) * uAxes.x, 0.0, -cos(t) * uAxes.y));
    vec3 outward = normalize(center);
    vec3 side = normalize(cross(outward, forward));
    vec3 up = cross(forward, side);
    vec3 oriented = side * position.x + up * position.y + forward * position.z;
    vec4 mv = modelViewMatrix * vec4(center + oriented * uSatScale, 1.0);
    vBlink = 0.78 + 0.22 * sin(uTime * 3.8 + aPhase * 30.0);
    vPart = aPart;
    gl_Position = projectionMatrix * mv;
  }
`;

export const satelliteFragment = `
  uniform vec3 uColor;
  uniform vec3 uCoreColor;
  uniform float uDetail;
  uniform float uTone;
  varying float vBlink;
  varying float vPart;
  void main() {
    vec3 col = mix(uColor, uCoreColor, vPart) * (0.95 + 0.25 * vBlink);
    float alpha = (0.42 + 0.52 * uDetail) * (0.72 + 0.24 * vPart) * (0.65 + 0.35 * uTone);
    gl_FragColor = vec4(col, clamp(alpha, 0.0, 1.0));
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
