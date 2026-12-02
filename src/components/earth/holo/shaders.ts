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
    float twinkle = 0.75 + 0.25 * sin(uTime * 1.6 + aRand * 60.0);
    vec4 world = modelMatrix * vec4(position, 1.0);
    float scan = exp(-pow((world.y - uScanY) * 9.0, 2.0));
    vBoost = aCoast * (0.6 + 0.4 * uDetail) + scan * (0.6 + 0.6 * uDetail);
    vAlpha = visible * mix(0.12, 1.0, front) * twinkle;
    gl_PointSize = visible * uSize * uScale * (1.0 + 0.35 * aCoast) / -mv.z;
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
    float a = smoothstep(0.5, 0.1, d) * vAlpha * uIntensity;
    vec3 col = mix(uColor, uHot, clamp(vBoost, 0.0, 1.0));
    gl_FragColor = vec4(col * (1.0 + vBoost), a);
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
