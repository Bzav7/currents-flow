import type { AudioHTMLAttributes, ChangeEvent } from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  createAudioAnalysisGraph,
  type AudioAnalysisGraph,
} from '../audio/audioGraph';
import { createBeatTracker, type BeatTracker } from '../audio/beatTracker';
import { SONG_ERROR_MESSAGE, SONG_SRC } from '../config/constants';
import type { BeatSample } from '../types/visualizer';

export function useAudioPlayer() {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioGraphRef = useRef<AudioAnalysisGraph | null>(null);
  const beatTrackerRef = useRef<BeatTracker | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);

  const isPlayingRef = useRef(false);
  const isSeekingRef = useRef(false);

  const getBeatTracker = useCallback(() => {
    if (!beatTrackerRef.current) {
      beatTrackerRef.current = createBeatTracker();
    }
    return beatTrackerRef.current;
  }, []);

  const setupAudioGraph = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || audioGraphRef.current) return;
    audioGraphRef.current = createAudioAnalysisGraph(audio);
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
      if (audioGraphRef.current?.context.state === 'suspended') {
        await audioGraphRef.current.context.resume();
      }
      await audio.play();
    } catch {
      isPlayingRef.current = false;
      setIsPlaying(false);
      setAudioError(SONG_ERROR_MESSAGE);
    }
  }, [setupAudioGraph]);

  // Begin scrubbing the track slider
  const handleSeekStart = useCallback(() => {
    isSeekingRef.current = true;
  }, []);

  // Update audio playback position as the slider moves
  const handleSeekChange = useCallback((e: ChangeEvent<HTMLInputElement>) => {
    const nextTime = Number(e.target.value);
    setCurrentTime(nextTime);
    if (audioRef.current) {
      audioRef.current.currentTime = nextTime;
    }
  }, []);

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

  const sampleBeat = useCallback(
    (dt: number): BeatSample => {
      const graph = audioGraphRef.current;
      return getBeatTracker().update(dt, {
        isPlaying: isPlayingRef.current,
        analyser: graph?.analyser ?? null,
        timeData: graph?.timeData ?? null,
        audioCurrentTime: audioRef.current
          ? audioRef.current.currentTime
          : null,
      });
    },
    [getBeatTracker]
  );

  const audioElementProps: AudioHTMLAttributes<HTMLAudioElement> = {
    src: SONG_SRC,
    preload: 'auto',
    loop: true,
    onLoadedMetadata: (e) => {
      setDuration(e.currentTarget.duration || 0);
    },
    onDurationChange: (e) => {
      setDuration(e.currentTarget.duration || 0);
    },
    onTimeUpdate: (e) => {
      if (!isSeekingRef.current) {
        setCurrentTime(e.currentTarget.currentTime);
      }
    },
    onPlay: () => {
      isPlayingRef.current = true;
      getBeatTracker().resetFloor();
      setIsPlaying(true);
      setAudioError(null);
    },
    onPause: () => {
      isPlayingRef.current = false;
      setIsPlaying(false);
    },
    onEnded: () => {
      isPlayingRef.current = false;
      setIsPlaying(false);
    },
    onError: () => {
      isPlayingRef.current = false;
      setIsPlaying(false);
      setAudioError(SONG_ERROR_MESSAGE);
    },
  };

  return {
    audioRef,
    audioElementProps,
    isPlaying,
    audioError,
    currentTime,
    duration,
    togglePlayback,
    handleSeekStart,
    handleSeekChange,
    handleSeekEnd,
    sampleBeat,
  };
}
