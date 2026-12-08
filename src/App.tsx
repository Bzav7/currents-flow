import React, { useEffect, useRef, useState, useCallback } from 'react';

interface PointerState {
  u: number;
  v: number;
  active: boolean;
}

interface PulseWave {
  birthTime: number;
  u: number;
  v: number;
}

// Place your MP3 file inside the project's `public/` folder with this exact name:
const SONG_FILENAME = 'let-it-happen.mp3';
const SONG_SRC = `/${SONG_FILENAME}`;

const GLYPH_CHARS = ' .:-=+*#%@';
const MAX_SQUARE_COLS = 300;
const MIN_SQUARE_COLS = 170;
const FLOW_SPEED = 1.0;
const LET_IT_HAPPEN_BPM = 125.0;
const MAX_PULSES = 8;

const VERTEX_SHADER_SOURCE = `
  attribute vec2 aPosition;
  void main() {
    gl_Position = vec4(aPosition, 0.0, 1.0);
  }
`;

const FRAGMENT_SHADER_SOURCE = `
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
`;

function compileShader(
  gl: WebGLRenderingContext,
  type: number,
  source: string
): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

// Formats playback seconds into M:SS
function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export default function App() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const timeDataRef = useRef<Uint8Array<ArrayBuffer> | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  const isPlayingRef = useRef(false);
  const isSeekingRef = useRef(false);
  const beatPunchRef = useRef(0);
  const floorRmsRef = useRef(0);
  const peakDeltaRef = useRef(0.14);
  const phaseRef = useRef(0);
  const lastFrameTimeRef = useRef(performance.now());
  const cssSizeRef = useRef({ width: 800, height: 800 });
  const pointerRef = useRef<PointerState>({ u: 0.5, v: 0.5, active: false });
  const pulsesRef = useRef<PulseWave[]>([]);

  const setupAudioGraph = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || audioCtxRef.current) return;

    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioContextClass) return;

    const ctx = new AudioContextClass();
    const source = ctx.createMediaElementSource(audio);

    // Route untouched audio directly to speakers
    source.connect(ctx.destination);

    // Parallel 125 Hz low-pass branch to isolate kick drum & sub-bass transients
    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.value = 125;
    lowpass.Q.value = 1.3;

    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;

    source.connect(lowpass);
    lowpass.connect(analyser);

    audioCtxRef.current = ctx;
    analyserRef.current = analyser;
    timeDataRef.current = new Uint8Array(analyser.fftSize);
  }, []);

  const togglePlayback = useCallback(async () => {
    const audio = audioRef.current;
    if (!audio) return;

    if (!audio.paused) {
      audio.pause();
      return;
    }

    try {
      setAudioError(null);
      setupAudioGraph();
      if (audioCtxRef.current?.state === 'suspended') {
        await audioCtxRef.current.resume();
      }
      await audio.play();
    } catch {
      isPlayingRef.current = false;
      setIsPlaying(false);
      setAudioError(`Add "${SONG_FILENAME}" to your public/ folder`);
    }
  }, [setupAudioGraph]);

  // Begin scrubbing the track slider
  const handleSeekStart = useCallback(() => {
    isSeekingRef.current = true;
  }, []);

  // Update audio playback position as the slider moves
  const handleSeekChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const nextTime = Number(e.target.value);
      setCurrentTime(nextTime);
      if (audioRef.current) {
        audioRef.current.currentTime = nextTime;
      }
    },
    []
  );

  // Finish scrubbing and resume automatic time updates
  const handleSeekEnd = useCallback(() => {
    isSeekingRef.current = false;
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && e.target === document.body) {
        e.preventDefault();
        togglePlayback();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [togglePlayback]);

  const updateCanvasSize = useCallback(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const rect = container.getBoundingClientRect();
    cssSizeRef.current = {
      width: Math.max(240, rect.width),
      height: Math.max(240, rect.height),
    };

    const dpr = Math.min(Math.max(window.devicePixelRatio || 1, 1.5), 2);
    const width = Math.max(320, Math.floor(rect.width * dpr));
    const height = Math.max(320, Math.floor(rect.height * dpr));

    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
  }, []);

  useEffect(() => {
    updateCanvasSize();
    const observer = new ResizeObserver(updateCanvasSize);
    if (containerRef.current) {
      observer.observe(containerRef.current);
    }
    window.addEventListener('resize', updateCanvasSize);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', updateCanvasSize);
    };
  }, [updateCanvasSize]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = canvas.getContext('webgl', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
    });
    if (!gl) return;

    const vertShader = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER_SOURCE);
    const fragShader = compileShader(
      gl,
      gl.FRAGMENT_SHADER,
      FRAGMENT_SHADER_SOURCE
    );
    if (!vertShader || !fragShader) return;

    const program = gl.createProgram();
    if (!program) return;
    gl.attachShader(program, vertShader);
    gl.attachShader(program, fragShader);
    gl.linkProgram(program);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gl.deleteProgram(program);
      return;
    }

    gl.useProgram(program);

    // Full-screen quad
    const quadBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );

    const aPosition = gl.getAttribLocation(program, 'aPosition');
    gl.enableVertexAttribArray(aPosition);
    gl.vertexAttribPointer(aPosition, 2, gl.FLOAT, false, 0, 0);

    // Power-of-two glyph texture atlas (2048 x 256 for 10 glyphs)
    const atlasCanvas = document.createElement('canvas');
    atlasCanvas.width = 2048;
    atlasCanvas.height = 256;
    const atlasCtx = atlasCanvas.getContext('2d');
    if (atlasCtx) {
      atlasCtx.clearRect(0, 0, atlasCanvas.width, atlasCanvas.height);
      atlasCtx.fillStyle = '#ffffff';
      atlasCtx.font =
        '800 242px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
      atlasCtx.textAlign = 'center';
      atlasCtx.textBaseline = 'middle';

      const slotW = atlasCanvas.width / GLYPH_CHARS.length;
      for (let i = 0; i < GLYPH_CHARS.length; i++) {
        atlasCtx.save();
        atlasCtx.beginPath();
        atlasCtx.rect(i * slotW, 0, slotW, atlasCanvas.height);
        atlasCtx.clip();
        atlasCtx.translate((i + 0.5) * slotW, 130);
        atlasCtx.scale(1.24, 1.12);
        atlasCtx.fillText(GLYPH_CHARS[i], 0, 0);
        atlasCtx.restore();
      }
    }

    const atlasTexture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, atlasTexture);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      atlasCanvas
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(
      gl.TEXTURE_2D,
      gl.TEXTURE_MIN_FILTER,
      gl.LINEAR_MIPMAP_LINEAR
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.generateMipmap(gl.TEXTURE_2D);

    const uAtlasLoc = gl.getUniformLocation(program, 'uAtlas');
    const uResolutionLoc = gl.getUniformLocation(program, 'uResolution');
    const uGridLoc = gl.getUniformLocation(program, 'uGrid');
    const uCoverScaleLoc = gl.getUniformLocation(program, 'uCoverScale');
    const uPhaseLoc = gl.getUniformLocation(program, 'uPhase');
    const uBeatLoc = gl.getUniformLocation(program, 'uBeat');
    const uPointerLoc = gl.getUniformLocation(program, 'uPointer');
    const uPulsesLoc = gl.getUniformLocation(program, 'uPulses');

    gl.uniform1i(uAtlasLoc, 0);

    const pulseUniformData = new Float32Array(MAX_PULSES * 3);
    let animationFrameId: number;

    const render = (now: number) => {
      const dt = Math.min(0.05, (now - lastFrameTimeRef.current) / 1000);
      lastFrameTimeRef.current = now;

      let beatFrac = 0.0;

      if (isPlayingRef.current) {
        const analyser = analyserRef.current;
        const timeData = timeDataRef.current;

        if (analyser && timeData) {
          analyser.getByteTimeDomainData(timeData);

          // Linear RMS amplitude of the <125 Hz low-pass signal
          let sumSq = 0;
          for (let i = 0; i < timeData.length; i++) {
            const sample = (timeData[i] - 128) / 128;
            sumSq += sample * sample;
          }
          const subRms = Math.sqrt(sumSq / timeData.length);

          // Asymmetric valley tracker: drops quickly between beats, rises slowly during hits
          if (subRms < floorRmsRef.current) {
            const fallAlpha = 1 - Math.exp(-dt * 14.0);
            floorRmsRef.current += (subRms - floorRmsRef.current) * fallAlpha;
          } else {
            const riseAlpha = 1 - Math.exp(-dt * 1.8);
            floorRmsRef.current += (subRms - floorRmsRef.current) * riseAlpha;
          }

          // Height of the current kick hit above the sustained bass floor
          const beatDelta = Math.max(0, subRms - floorRmsRef.current * 0.94);

          // Auto-calibrate to the track's kick loudness
          peakDeltaRef.current = Math.max(
            0.1,
            beatDelta,
            peakDeltaRef.current * Math.exp(-dt * 0.3)
          );

          // Gate out quiet atmospheric intros; normalize real kick hits to 0..1
          const targetPunch =
            subRms < 0.06
              ? 0
              : Math.pow(
                  Math.min(1.0, beatDelta / peakDeltaRef.current),
                  0.82
                );

          // Speaker-cone physics: crisp attack on the kick, smooth musical release
          const responseRate = targetPunch > beatPunchRef.current ? 42.0 : 12.5;
          const alpha = 1 - Math.exp(-dt * responseRate);
          beatPunchRef.current += (targetPunch - beatPunchRef.current) * alpha;
        } else if (audioRef.current) {
          // Fallback only if Web Audio API analyser is unavailable
          const beatPos =
            audioRef.current.currentTime * (LET_IT_HAPPEN_BPM / 60.0);
          const beatIndex = Math.floor(beatPos);
          beatFrac = beatPos - beatIndex;
          const attack = Math.min(1.0, beatFrac / 0.075);
          const decay = Math.exp(-Math.max(0.0, beatFrac - 0.04) * 5.4);
          const downbeatAccent = beatIndex % 2 === 0 ? 1.0 : 0.86;
          beatPunchRef.current = attack * decay * downbeatAccent;
        }
      } else {
        // Stop punching when paused
        floorRmsRef.current = 0;
        beatPunchRef.current *= Math.pow(0.001, dt);
        if (beatPunchRef.current < 0.002) {
          beatPunchRef.current = 0.0;
        }
      }

      phaseRef.current += dt * FLOW_SPEED;

      const w = canvas.width;
      const h = canvas.height;
      gl.viewport(0, 0, w, h);

      const coverScale = Math.min(w, h);
      const offsetX = (w - coverScale) * 0.5;
      const offsetY = (h - coverScale) * 0.5;

      const cssCoverScale = Math.min(
        cssSizeRef.current.width,
        cssSizeRef.current.height
      );
      const squareCols = Math.min(
        MAX_SQUARE_COLS,
        Math.max(MIN_SQUARE_COLS, Math.round(cssCoverScale * 0.34))
      );

      const cellW = coverScale / squareCols;
      const cellH = cellW * 1.52;

      const nowSec = now / 1000;
      if (pulsesRef.current.length > 0) {
        pulsesRef.current = pulsesRef.current.filter(
          (p) => nowSec - p.birthTime < 2.2
        );
      }

      for (let i = 0; i < MAX_PULSES; i++) {
        const pulse = pulsesRef.current[i];
        const base = i * 3;
        if (pulse) {
          pulseUniformData[base] = pulse.u;
          pulseUniformData[base + 1] = pulse.v;
          pulseUniformData[base + 2] = nowSec - pulse.birthTime;
        } else {
          pulseUniformData[base] = 0;
          pulseUniformData[base + 1] = 0;
          pulseUniformData[base + 2] = -1;
        }
      }

      gl.uniform2f(uResolutionLoc, w, h);
      gl.uniform4f(uGridLoc, cellW, cellH, offsetX, offsetY);
      gl.uniform1f(uCoverScaleLoc, coverScale);
      gl.uniform1f(uPhaseLoc, phaseRef.current);
      gl.uniform2f(uBeatLoc, beatPunchRef.current, beatFrac);
      gl.uniform3f(
        uPointerLoc,
        pointerRef.current.u,
        pointerRef.current.v,
        pointerRef.current.active ? 1.0 : 0.0
      );
      gl.uniform3fv(uPulsesLoc, pulseUniformData);

      gl.drawArrays(gl.TRIANGLES, 0, 6);
      animationFrameId = window.requestAnimationFrame(render);
    };

    animationFrameId = window.requestAnimationFrame(render);

    return () => {
      window.cancelAnimationFrame(animationFrameId);
      gl.deleteTexture(atlasTexture);
      gl.deleteBuffer(quadBuffer);
      gl.deleteProgram(program);
      gl.deleteShader(vertShader);
      gl.deleteShader(fragShader);
    };
  }, []);

  const getNormalizedCoords = useCallback(
    (clientX: number, clientY: number): { u: number; v: number } | null => {
      const canvas = canvasRef.current;
      if (!canvas) return null;
      const rect = canvas.getBoundingClientRect();
      const coverScale = Math.min(rect.width, rect.height);
      return {
        u: (clientX - rect.left - (rect.width - coverScale) * 0.5) / coverScale,
        v: (clientY - rect.top - (rect.height - coverScale) * 0.5) / coverScale,
      };
    },
    []
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      const coords = getNormalizedCoords(e.clientX, e.clientY);
      if (coords) {
        pointerRef.current = { u: coords.u, v: coords.v, active: true };
      }
    },
    [getNormalizedCoords]
  );

  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      const coords = getNormalizedCoords(e.clientX, e.clientY);
      if (coords) {
        pointerRef.current = { u: coords.u, v: coords.v, active: true };
        pulsesRef.current.push({
          birthTime: performance.now() / 1000,
          u: coords.u,
          v: coords.v,
        });
      }
    },
    [getNormalizedCoords]
  );

  const handlePointerLeave = useCallback(() => {
    pointerRef.current.active = false;
  }, []);

  const progressPercent =
    duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0;

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 w-full h-[100dvh] bg-[#07060b] overflow-hidden select-none"
    >
      <audio
        ref={audioRef}
        src={SONG_SRC}
        preload="auto"
        loop
        onLoadedMetadata={(e) => {
          setDuration(e.currentTarget.duration || 0);
        }}
        onDurationChange={(e) => {
          setDuration(e.currentTarget.duration || 0);
        }}
        onTimeUpdate={(e) => {
          if (!isSeekingRef.current) {
            setCurrentTime(e.currentTarget.currentTime);
          }
        }}
        onPlay={() => {
          isPlayingRef.current = true;
          floorRmsRef.current = 0;
          setIsPlaying(true);
          setAudioError(null);
        }}
        onPause={() => {
          isPlayingRef.current = false;
          setIsPlaying(false);
        }}
        onEnded={() => {
          isPlayingRef.current = false;
          setIsPlaying(false);
        }}
        onError={() => {
          isPlayingRef.current = false;
          setIsPlaying(false);
          setAudioError(`Add "${SONG_FILENAME}" to your public/ folder`);
        }}
      />

      <canvas
        ref={canvasRef}
        onPointerMove={handlePointerMove}
        onPointerDown={handlePointerDown}
        onPointerLeave={handlePointerLeave}
        onPointerCancel={handlePointerLeave}
        className="block w-full h-full cursor-crosshair touch-none"
      />

      <div
        onPointerDown={(e) => e.stopPropagation()}
        className="fixed bottom-5 sm:bottom-6 left-1/2 -translate-x-1/2 z-10 flex flex-col items-center gap-2 w-[min(92vw,390px)]"
      >
        {audioError && (
          <div className="px-3.5 py-1.5 rounded-full bg-[#130e20]/90 border border-rose-400/35 text-rose-200 text-xs font-mono tracking-wide backdrop-blur-md shadow-lg whitespace-nowrap">
            {audioError}
          </div>
        )}

        <div className="w-full flex items-center gap-3 px-3.5 py-2 rounded-full bg-[#110d1c]/85 border border-purple-300/25 text-purple-100 backdrop-blur-md shadow-xl shadow-black/60">
          <button
            type="button"
            onClick={togglePlayback}
            aria-label={isPlaying ? 'Pause song' : 'Play song'}
            className="shrink-0 flex items-center justify-center w-9 h-9 rounded-full bg-purple-400/15 hover:bg-purple-400/25 active:scale-95 border border-purple-300/25 text-purple-100 transition-all cursor-pointer"
          >
            {isPlaying ? (
              <svg
                className="w-3.5 h-3.5 fill-current"
                viewBox="0 0 16 16"
                aria-hidden="true"
              >
                <rect x="3" y="2" width="3.5" height="12" rx="1" />
                <rect x="9.5" y="2" width="3.5" height="12" rx="1" />
              </svg>
            ) : (
              <svg
                className="w-3.5 h-3.5 fill-current translate-x-[0.5px]"
                viewBox="0 0 16 16"
                aria-hidden="true"
              >
                <path d="M4 2.5a.75.75 0 0 1 1.14-.64l8.5 5.5a.75.75 0 0 1 0 1.28l-8.5 5.5A.75.75 0 0 1 4 13.5v-11Z" />
              </svg>
            )}
          </button>

          <span className="shrink-0 text-[11px] font-mono text-purple-200/80 tabular-nums">
            {formatTime(currentTime)}
          </span>

          <div className="relative flex-1 flex items-center h-7">
            <div className="w-full h-1.5 rounded-full bg-purple-300/15 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-purple-400 via-fuchsia-400 to-rose-400 transition-[width] duration-75"
                style={{ width: `${progressPercent}%` }}
              />
            </div>

            <div
              className="pointer-events-none absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-3 h-3 rounded-full bg-purple-100 shadow-[0_0_8px_rgba(216,180,254,0.85)]"
              style={{ left: `${progressPercent}%` }}
            />

            <input
              type="range"
              min={0}
              max={duration > 0 ? duration : 100}
              step={0.1}
              value={currentTime}
              disabled={duration <= 0}
              aria-label="Seek audio position"
              onPointerDown={handleSeekStart}
              onPointerUp={handleSeekEnd}
              onPointerCancel={handleSeekEnd}
              onChange={handleSeekChange}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-default"
            />
          </div>

          <span className="shrink-0 text-[11px] font-mono text-purple-200/60 tabular-nums">
            {formatTime(duration)}
          </span>
        </div>
      </div>
    </div>
  );
}