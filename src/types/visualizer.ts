export interface PointerState {
  u: number;
  v: number;
  active: boolean;
}

export interface PulseWave {
  birthTime: number;
  u: number;
  v: number;
}

export interface ViewportSize {
  width: number;
  height: number;
}

export interface BeatSample {
  punch: number;
  beatFrac: number;
}
