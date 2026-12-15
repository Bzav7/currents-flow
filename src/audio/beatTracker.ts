import { LET_IT_HAPPEN_BPM } from '../config/constants';
import type { BeatSample } from '../types/visualizer';

export interface BeatUpdateInput {
  isPlaying: boolean;
  analyser: AnalyserNode | null;
  timeData: Uint8Array<ArrayBuffer> | null;
  audioCurrentTime: number | null;
}

export interface BeatTracker {
  resetFloor: () => void;
  update: (dt: number, input: BeatUpdateInput) => BeatSample;
}

export function createBeatTracker(): BeatTracker {
  let beatPunch = 0;
  let floorRms = 0;
  let peakDelta = 0.14;

  const resetFloor = () => {
    floorRms = 0;
  };

  const update = (
    dt: number,
    { isPlaying, analyser, timeData, audioCurrentTime }: BeatUpdateInput
  ): BeatSample => {
    let beatFrac = 0.0;

    if (isPlaying) {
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
        if (subRms < floorRms) {
          const fallAlpha = 1 - Math.exp(-dt * 14.0);
          floorRms += (subRms - floorRms) * fallAlpha;
        } else {
          const riseAlpha = 1 - Math.exp(-dt * 1.8);
          floorRms += (subRms - floorRms) * riseAlpha;
        }

        // Height of the current kick hit above the sustained bass floor
        const beatDelta = Math.max(0, subRms - floorRms * 0.94);

        // Auto-calibrate to the track's kick loudness
        peakDelta = Math.max(
          0.1,
          beatDelta,
          peakDelta * Math.exp(-dt * 0.3)
        );

        // Gate out quiet atmospheric intros; normalize real kick hits to 0..1
        const targetPunch =
          subRms < 0.06
            ? 0
            : Math.pow(Math.min(1.0, beatDelta / peakDelta), 0.82);

        // Speaker-cone physics: crisp attack on the kick, smooth musical release
        const responseRate = targetPunch > beatPunch ? 42.0 : 12.5;
        const alpha = 1 - Math.exp(-dt * responseRate);
        beatPunch += (targetPunch - beatPunch) * alpha;
      } else if (audioCurrentTime !== null) {
        // Fallback only if Web Audio API analyser is unavailable
        const beatPos = audioCurrentTime * (LET_IT_HAPPEN_BPM / 60.0);
        const beatIndex = Math.floor(beatPos);
        beatFrac = beatPos - beatIndex;
        const attack = Math.min(1.0, beatFrac / 0.075);
        const decay = Math.exp(-Math.max(0.0, beatFrac - 0.04) * 5.4);
        const downbeatAccent = beatIndex % 2 === 0 ? 1.0 : 0.86;
        beatPunch = attack * decay * downbeatAccent;
      }
    } else {
      // Stop punching when paused
      floorRms = 0;
      beatPunch *= Math.pow(0.001, dt);
      if (beatPunch < 0.002) {
        beatPunch = 0.0;
      }
    }

    return { punch: beatPunch, beatFrac };
  };

  return { resetFloor, update };
}
