import type { PointerEvent, RefObject } from 'react';
import { useCallback, useEffect, useRef } from 'react';
import { FLOW_SPEED, PULSE_LIFETIME_SEC } from '../config/constants';
import type {
  BeatSample,
  PointerState,
  PulseWave,
  ViewportSize,
} from '../types/visualizer';
import { createCurrentsRenderer } from '../webgl/currentsRenderer';

interface UseCurrentsCanvasOptions {
  containerRef: RefObject<HTMLDivElement | null>;
  sampleBeat: (dt: number) => BeatSample;
}

export function useCurrentsCanvas({
  containerRef,
  sampleBeat,
}: UseCurrentsCanvasOptions) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const cssSizeRef = useRef<ViewportSize>({ width: 800, height: 800 });
  const phaseRef = useRef(0);
  const pointerRef = useRef<PointerState>({ u: 0.5, v: 0.5, active: false });
  const pulsesRef = useRef<PulseWave[]>([]);
  const sampleBeatRef = useRef(sampleBeat);

  useEffect(() => {
    sampleBeatRef.current = sampleBeat;
  }, [sampleBeat]);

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
  }, [containerRef]);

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
  }, [containerRef, updateCanvasSize]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const renderer = createCurrentsRenderer(canvas);
    if (!renderer) return;

    let lastFrameTime = performance.now();
    let animationFrameId: number;

    const render = (now: number) => {
      const dt = Math.min(0.05, (now - lastFrameTime) / 1000);
      lastFrameTime = now;

      const beat = sampleBeatRef.current(dt);
      phaseRef.current += dt * FLOW_SPEED;

      const nowSec = now / 1000;
      if (pulsesRef.current.length > 0) {
        pulsesRef.current = pulsesRef.current.filter(
          (p) => nowSec - p.birthTime < PULSE_LIFETIME_SEC
        );
      }

      renderer.render({
        cssSize: cssSizeRef.current,
        phase: phaseRef.current,
        beat,
        pointer: pointerRef.current,
        pulses: pulsesRef.current,
        nowSec,
      });

      animationFrameId = window.requestAnimationFrame(render);
    };

    animationFrameId = window.requestAnimationFrame(render);

    return () => {
      window.cancelAnimationFrame(animationFrameId);
      renderer.dispose();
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
    (e: PointerEvent<HTMLCanvasElement>) => {
      const coords = getNormalizedCoords(e.clientX, e.clientY);
      if (coords) {
        pointerRef.current = { u: coords.u, v: coords.v, active: true };
      }
    },
    [getNormalizedCoords]
  );

  const handlePointerDown = useCallback(
    (e: PointerEvent<HTMLCanvasElement>) => {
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

  return {
    canvasRef,
    handlePointerMove,
    handlePointerDown,
    handlePointerLeave,
  };
}
