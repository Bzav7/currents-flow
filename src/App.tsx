import { useRef } from 'react';
import { CurrentsCanvas } from './components/CurrentsCanvas';
import { PlayerControls } from './components/PlayerControls';
import { useAudioPlayer } from './hooks/useAudioPlayer';

export default function App() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const {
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
  } = useAudioPlayer();

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 w-full h-[100dvh] bg-[#07060b] overflow-hidden select-none"
    >
      <audio ref={audioRef} {...audioElementProps} />

      <CurrentsCanvas containerRef={containerRef} sampleBeat={sampleBeat} />

      <PlayerControls
        isPlaying={isPlaying}
        audioError={audioError}
        currentTime={currentTime}
        duration={duration}
        onTogglePlayback={togglePlayback}
        onSeekStart={handleSeekStart}
        onSeekChange={handleSeekChange}
        onSeekEnd={handleSeekEnd}
      />
    </div>
  );
}
