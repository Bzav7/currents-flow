import {
  CELL_ASPECT_RATIO,
  GLYPH_CHARS,
  MAX_PULSES,
  MAX_SQUARE_COLS,
  MIN_SQUARE_COLS,
} from '../config/constants';
import fragmentShaderSource from '../shaders/currents.frag.glsl?raw';
import vertexShaderSource from '../shaders/currents.vert.glsl?raw';
import type {
  BeatSample,
  PointerState,
  PulseWave,
  ViewportSize,
} from '../types/visualizer';
import { createFullScreenQuad, createShaderProgram } from './glUtils';
import { createGlyphAtlasTexture } from './glyphAtlas';

export interface RenderFrameParams {
  cssSize: ViewportSize;
  phase: number;
  beat: BeatSample;
  pointer: PointerState;
  pulses: readonly PulseWave[];
  nowSec: number;
}

export interface CurrentsRenderer {
  render: (params: RenderFrameParams) => void;
  dispose: () => void;
}

export function createCurrentsRenderer(
  canvas: HTMLCanvasElement
): CurrentsRenderer | null {
  const gl = canvas.getContext('webgl', {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    powerPreference: 'high-performance',
  });
  if (!gl) return null;

  const linked = createShaderProgram(
    gl,
    vertexShaderSource,
    fragmentShaderSource
  );
  if (!linked) return null;

  const { program, vertShader, fragShader } = linked;
  gl.useProgram(program);

  const quadBuffer = createFullScreenQuad(gl, program);
  const atlasTexture = createGlyphAtlasTexture(gl, GLYPH_CHARS);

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

  const render = ({
    cssSize,
    phase,
    beat,
    pointer,
    pulses,
    nowSec,
  }: RenderFrameParams) => {
    const w = canvas.width;
    const h = canvas.height;
    gl.viewport(0, 0, w, h);

    const coverScale = Math.min(w, h);
    const offsetX = (w - coverScale) * 0.5;
    const offsetY = (h - coverScale) * 0.5;

    const cssCoverScale = Math.min(cssSize.width, cssSize.height);
    const squareCols = Math.min(
      MAX_SQUARE_COLS,
      Math.max(MIN_SQUARE_COLS, Math.round(cssCoverScale * 0.34))
    );

    const cellW = coverScale / squareCols;
    const cellH = cellW * CELL_ASPECT_RATIO;

    for (let i = 0; i < MAX_PULSES; i++) {
      const pulse = pulses[i];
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
    gl.uniform1f(uPhaseLoc, phase);
    gl.uniform2f(uBeatLoc, beat.punch, beat.beatFrac);
    gl.uniform3f(
      uPointerLoc,
      pointer.u,
      pointer.v,
      pointer.active ? 1.0 : 0.0
    );
    gl.uniform3fv(uPulsesLoc, pulseUniformData);

    gl.drawArrays(gl.TRIANGLES, 0, 6);
  };

  const dispose = () => {
    gl.deleteTexture(atlasTexture);
    gl.deleteBuffer(quadBuffer);
    gl.deleteProgram(program);
    gl.deleteShader(vertShader);
    gl.deleteShader(fragShader);
  };

  return { render, dispose };
}
