import {
  ANALYSER_FFT_SIZE,
  LOWPASS_FREQUENCY_HZ,
  LOWPASS_Q,
} from '../config/constants';

export interface AudioAnalysisGraph {
  context: AudioContext;
  analyser: AnalyserNode;
  timeData: Uint8Array<ArrayBuffer>;
}

interface WebkitWindow {
  webkitAudioContext?: typeof AudioContext;
}

export function createAudioAnalysisGraph(
  audio: HTMLAudioElement
): AudioAnalysisGraph | null {
  const AudioContextClass =
    window.AudioContext || (window as unknown as WebkitWindow).webkitAudioContext;
  if (!AudioContextClass) return null;

  const context = new AudioContextClass();
  const source = context.createMediaElementSource(audio);

  // Route untouched audio directly to speakers
  source.connect(context.destination);

  // Parallel 125 Hz low-pass branch to isolate kick drum & sub-bass transients
  const lowpass = context.createBiquadFilter();
  lowpass.type = 'lowpass';
  lowpass.frequency.value = LOWPASS_FREQUENCY_HZ;
  lowpass.Q.value = LOWPASS_Q;

  const analyser = context.createAnalyser();
  analyser.fftSize = ANALYSER_FFT_SIZE;

  source.connect(lowpass);
  lowpass.connect(analyser);

  return {
    context,
    analyser,
    timeData: new Uint8Array(analyser.fftSize),
  };
}
