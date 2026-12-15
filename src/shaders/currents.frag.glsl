precision highp float;

uniform sampler2D uAtlas;
uniform vec2 uResolution;
uniform vec4 uGrid; // x: cellW, y: cellH, z: offsetX, w: offsetY
uniform float uCoverScale;
uniform float uPhase;
uniform vec2 uBeat; // x: punch envelope (0..1), y: beat phase (0..1)
uniform vec3 uPointer; // x: u, y: v, z: active (0 or 1)
uniform vec3 uPulses[8]; // x: u, y: v, z: age (< 0 if inactive)

const float SPHERE_X = 0.54;
const float SPHERE_Y = 0.645;
const float BASE_SPHERE_R = 0.145;

const float FLOW_ANGLE = 0.858;
const float COS_A = 0.65394452;
const float SIN_A = 0.75654251;
const float SC = SPHERE_X * COS_A + SPHERE_Y * SIN_A;
const float PC = SPHERE_Y * COS_A - SPHERE_X * SIN_A;
const float VORTEX_TURBULENCE = 0.65;

const vec3 BG_COLOR = vec3(7.0, 6.0, 11.0) / 255.0;

// Matches JS smoothstep behavior even when edge0 > edge1
float hermiteStep(float edge0, float edge1, float x) {
  float t = clamp((x - edge0) / (edge1 - edge0), 0.0, 1.0);
  return t * t * (3.0 - 2.0 * t);
}

void main() {
  vec2 pixelPos = vec2(gl_FragCoord.x, uResolution.y - gl_FragCoord.y);
  vec2 cellCoord = pixelPos / uGrid.xy;
  vec2 cellIndex = floor(cellCoord);
  vec2 cellLocalUV = fract(cellCoord);

  vec2 cellCenterPx = (cellIndex + 0.5) * uGrid.xy;
  vec2 uv = (cellCenterPx - uGrid.zw) / uCoverScale;
  float u = uv.x;
  float v = uv.y;

  float dx = u - SPHERE_X;
  float dy = v - SPHERE_Y;
  float dist = length(vec2(dx, dy));

  // Beat-driven sphere punch radius
  float sphereR = BASE_SPHERE_R * (1.0 + 0.18 * uBeat.x);
  float effectiveR2 = sphereR * sphereR * 1.03;

  float charIndex = 0.0;
  vec3 rgb = BG_COLOR;

  // 1. Chrome Sphere Geometry & 3D Metallic Shading
  if (dist < sphereR) {
    float nx = dx / sphereR;
    float ny = dy / sphereR;
    float nz = sqrt(max(0.0, 1.0 - nx * nx - ny * ny));

    float ndotl = max(0.0, nx * -0.46 + ny * -0.54 + nz * 0.704);
    float rz = 2.0 * ndotl * nz - 0.704;
    float specular = pow(max(0.0, rz), 26.0 - 4.0 * uBeat.x);
    float bounceLight =
      pow(max(0.0, 1.0 - nz), 2.4) * max(0.0, nx * 0.55 + ny * 0.65);
    float envRipple =
      0.03 * sin(nx * 6.0 + ny * 6.0 - uPhase * 1.4) * (1.0 - specular);

    float luminance = clamp(
      0.11 +
        0.62 * ndotl +
        (0.92 + 0.16 * uBeat.x) * specular +
        (0.24 + 0.08 * uBeat.x) * bounceLight +
        envRipple,
      0.06,
      1.0
    );

    vec3 silver = mix(
      vec3(22.0, 22.0, 26.0),
      vec3(248.0, 248.0, 252.0),
      luminance
    );
    float pinkTint = bounceLight * (42.0 + 18.0 * uBeat.x);

    charIndex = clamp(floor(luminance * 9.0), 1.0, 9.0);
    rgb = clamp(
      vec3(silver.r + pinkTint, silver.g, silver.b + pinkTint * 0.85),
      0.0,
      255.0
    ) / 255.0;
  } else {
    // 2. Fluid Streamlines & Downstream Vortex Wake
    float dxBox = max(0.0, max(-u, u - 1.0));
    float dyBox = max(0.0, max(-v, v - 1.0));
    float boxDist = length(vec2(dxBox, dyBox));

    float s = u * COS_A + v * SIN_A;
    float p = v * COS_A - u * SIN_A;
    float ds = s - SC;
    float dp = p - PC;
    float r2 = ds * ds + dp * dp;

    float psi = PC + dp * (1.0 - effectiveR2 / max(r2, effectiveR2 * 0.96));

    // Pointer / touch obstacle deflection
    if (uPointer.z > 0.5) {
      vec2 pd = vec2(u, v) - uPointer.xy;
      float pr2 = dot(pd, pd);
      if (pr2 < 0.18) {
        float pCross = pd.y * COS_A - pd.x * SIN_A;
        float swirl =
          (pCross * 0.0085) / max(pr2, 0.0018) +
          0.018 * sin(sqrt(pr2) * 45.0 - uPhase * 4.0);
        psi -= swirl * exp(-pr2 * 16.0);
      }
    }

    // Expanding click / tap ripple pulses
    for (int i = 0; i < 8; i++) {
      float age = uPulses[i].z;
      if (age >= 0.0 && age < 2.2) {
        float qdist = length(vec2(u, v) - uPulses[i].xy);
        float ringDiff = qdist - age * 0.48;
        float ringEnv =
          exp(-(ringDiff * ringDiff) / 0.0022) * (1.0 - age / 2.2);
        psi += 0.028 * sin(ringDiff * 65.0) * ringEnv;
      }
    }

    // Downstream vortex wake & clinging shoulder eddies
    float downstreamEnvelope = hermiteStep(-0.06, 0.24, ds);
    float lateralSpread = 0.25 + 0.42 * max(0.0, ds);
    float latRatio = dp / lateralSpread;
    float wakeMask = downstreamEnvelope * exp(-(latRatio * latRatio));

    float shoulderRatio = (dist - sphereR * 1.18) / 0.075;
    float shoulderBand =
      exp(-(shoulderRatio * shoulderRatio)) * hermiteStep(-0.08, 0.06, ds);

    float outerTurbDamp = 1.0 - 0.72 * hermiteStep(0.02, 0.45, boxDist);
    float turbStrength =
      (wakeMask + shoulderBand * 0.48) *
      VORTEX_TURBULENCE *
      outerTurbDamp;

    if (turbStrength > 0.001) {
      float advS = ds - uPhase * 0.14;
      float w1 =
        sin(advS * 16.5 - dp * 6.5) * cos(dp * 15.0 + advS * 4.0);
      float w2 =
        sin(advS * 29.0 + w1 * 2.6) * sin(dp * 27.0 - uPhase * 0.9);
      float w3 = cos((advS - dp) * 44.0 + w2 * 2.1);
      psi += (w1 * 0.058 + w2 * 0.026 + w3 * 0.011) * turbStrength;
    }

    psi += 0.0025 * sin(s * 9.0 - uPhase * 1.1) * VORTEX_TURBULENCE;

    // 3. Central Crimson -> Hot Pink -> Orange -> Gold Stream Ribbon
    float distFromStream = abs(psi - 0.0035);
    float pocketRatio = (dist - sphereR * 1.06) / 0.048;
    float pocketBoost =
      0.022 * exp(-(pocketRatio * pocketRatio)) * hermiteStep(0.02, -0.08, dp);
    float tailBoost = 0.014 * hermiteStep(0.95, 1.38, s);
    float streamHalfWidth = 0.0085 + pocketBoost + tailBoost;

    float rightExtend = max(0.0, u - 1.0);
    float rightExtendRecover = hermiteStep(0.95, 1.35, u) * 0.34;
    float topRightShadow = min(
      1.0,
      1.0 - 0.88 * hermiteStep(-0.22, -0.56, p) + rightExtendRecover
    );
    float shadowRatio = (dist - sphereR * 1.05) / 0.055;
    float sphereShadow =
      1.0 -
      0.45 * exp(-(shadowRatio * shadowRatio)) * hermiteStep(-0.02, 0.08, ds);
    float rightSideFade = 1.0 - 0.62 * hermiteStep(0.02, 0.65, rightExtend);
    float shadowFactor = max(
      0.04,
      topRightShadow * sphereShadow * rightSideFade
    );

    float ribbonMask = 1.0 - hermiteStep(0.0, 0.12, boxDist);

    if (ribbonMask > 0.01 && distFromStream < streamHalfWidth) {
      float coreFactor =
        1.0 - pow(max(0.0, distFromStream / streamHalfWidth), 2.2);
      float streamProgress = hermiteStep(0.92, 1.34, s);

      vec3 streamColor;
      if (s < 0.72) {
        streamColor = mix(
          vec3(190.0, 24.0, 48.0),
          vec3(244.0, 42.0, 68.0),
          coreFactor
        );
      } else if (s < 0.98) {
        streamColor = mix(
          vec3(225.0, 35.0, 85.0),
          vec3(255.0, 72.0, 136.0),
          coreFactor
        );
      } else {
        vec3 midColor = mix(
          vec3(244.0, 63.0, 94.0),
          vec3(249.0, 115.0, 22.0),
          streamProgress
        );
        vec3 endColor = mix(
          vec3(249.0, 115.0, 22.0),
          vec3(250.0, 204.0, 21.0),
          streamProgress
        );
        streamColor = mix(
          midColor,
          endColor,
          hermiteStep(1.06, 1.32, s)
        );
      }

      float brightness =
        (0.55 + 0.45 * coreFactor) * shadowFactor * ribbonMask;
      charIndex = clamp(floor(brightness * 9.0), 1.0, 9.0);
      rgb = (streamColor * brightness) / 255.0;
    } else {
      // 4. Tightly Woven Purple & Silver-Lavender Ridges
      float normWave = (sin(psi * 220.0 - uPhase * 3.2) + 1.0) * 0.5;
      float ridgeIntensity = pow(
        max(0.0, hermiteStep(0.06, 0.68, normWave)),
        0.68
      );
      float finalIntensity = ridgeIntensity * shadowFactor;

      if (finalIntensity >= 0.1) {
        vec3 deepPurple = vec3(74.0, 38.0, 132.0);
        vec3 midViolet = vec3(162.0, 114.0, 232.0);
        vec3 silverLavender = vec3(240.0, 226.0, 255.0);

        vec3 ridgeRgb = finalIntensity < 0.48
          ? mix(deepPurple, midViolet, finalIntensity / 0.48)
          : mix(midViolet, silverLavender, (finalIntensity - 0.48) / 0.52);

        float glyphLevel = pow(finalIntensity, 0.74);
        charIndex = clamp(floor(glyphLevel * 9.0), 1.0, 9.0);
        rgb = ridgeRgb / 255.0;
      }
    }
  }

  if (charIndex < 0.5) {
    gl_FragColor = vec4(BG_COLOR, 1.0);
    return;
  }

  vec2 atlasUV = vec2((charIndex + cellLocalUV.x) * 0.1, cellLocalUV.y);
  float glyphAlpha = clamp(texture2D(uAtlas, atlasUV).a * 1.35, 0.0, 1.0);
  gl_FragColor = vec4(mix(BG_COLOR, rgb, glyphAlpha), 1.0);
}
