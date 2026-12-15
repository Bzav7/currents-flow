import type { ChangeEvent } from 'react';
import { formatTime } from '../utils/formatTime';

interface PlayerControlsProps {
  isPlaying: boolean;
  audioError: string | null;
  currentTime: number;
  duration: number;
  onTogglePlayback: () => void;
  onSeekStart: () => void;
  onSeekChange: (e: ChangeEvent<HTMLInputElement>) => void;
  onSeekEnd: () => void;
}

export function PlayerControls({
  isPlaying,
  audioError,
  currentTime,
  duration,
  onTogglePlayback,
  onSeekStart,
  onSeekChange,
  onSeekEnd,
}: PlayerControlsProps) {
  const progressPercent =
    duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0;

  return (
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
          onClick={onTogglePlayback}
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
            onPointerDown={onSeekStart}
            onPointerUp={onSeekEnd}
            onPointerCancel={onSeekEnd}
            onChange={onSeekChange}
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-default"
          />
        </div>

        <span className="shrink-0 text-[11px] font-mono text-purple-200/60 tabular-nums">
          {formatTime(duration)}
        </span>
      </div>
    </div>
  );
}
