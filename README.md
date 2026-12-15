# currents-flow

Interactive audio-reactive WebGL ASCII fluid visualizer built with React, TypeScript, Tailwind CSS, and Vite.

## Getting Started

1. Ensure `public/let-it-happen.mp3` is present (place your MP3 in `public/` with that filename).
2. Install dependencies and start the dev server:

```bash
npm install
npm run dev
```

## Scripts

- `npm run dev` — Start the Vite development server
- `npm run build` — Type-check with `tsc -b` and build for production
- `npm run lint` — Lint the codebase with Oxlint
- `npm run preview` — Preview the production build locally

## Project Structure

```text
public/
  favicon.svg                 # App favicon
  let-it-happen.mp3           # Audio track
src/
  App.tsx                     # Top-level composition
  main.tsx                    # React entry point
  index.css                   # Tailwind CSS entry
  audio/
    audioGraph.ts             # Web Audio API speaker pass-through & 125 Hz low-pass analyser
    beatTracker.ts            # Sub-bass RMS valley tracker, kick transient normalizer & BPM fallback
  components/
    CurrentsCanvas.tsx        # Interactive full-bleed WebGL canvas
    PlayerControls.tsx        # Floating playback & scrubbing controls
  config/
    constants.ts              # Audio, visualizer, and interaction constants
  hooks/
    useAudioPlayer.ts         # Audio playback state, seeking, Space hotkey & beat sampling
    useCurrentsCanvas.ts      # DPR canvas sizing, pointer/pulse state & rAF render loop
  shaders/
    currents.vert.glsl        # Full-screen quad vertex shader
    currents.frag.glsl        # Chrome sphere, fluid streamlines, vortex wake & ASCII glyph shader
  types/
    visualizer.ts             # Shared visualizer & beat data types
  utils/
    formatTime.ts             # Seconds-to-M:SS formatter
  webgl/
    currentsRenderer.ts       # WebGL lifecycle, uniform updates & draw calls
    glUtils.ts                # Shader compilation, program linking & full-screen quad buffer
    glyphAtlas.ts             # Offscreen canvas ASCII glyph texture atlas generator
```
