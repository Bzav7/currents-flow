import type { RefObject } from 'react';
import { memo } from 'react';
import { useCurrentsCanvas } from '../hooks/useCurrentsCanvas';
import type { BeatSample } from '../types/visualizer';

interface CurrentsCanvasProps {
  containerRef: RefObject<HTMLDivElement | null>;
  sampleBeat: (dt: number) => BeatSample;
}

export const CurrentsCanvas = memo(function CurrentsCanvas({
  containerRef,
  sampleBeat,
}: CurrentsCanvasProps) {
  const {
    canvasRef,
    handlePointerMove,
    handlePointerDown,
    handlePointerLeave,
  } = useCurrentsCanvas({ containerRef, sampleBeat });

  return (
    <canvas
      ref={canvasRef}
      onPointerMove={handlePointerMove}
      onPointerDown={handlePointerDown}
      onPointerLeave={handlePointerLeave}
      onPointerCancel={handlePointerLeave}
      className="block w-full h-full cursor-crosshair touch-none"
    />
  );
});
