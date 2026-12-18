# currents-flow

An interactive, audio-reactive WebGL ASCII fluid visualizer inspired by the *Currents* aesthetic, built with React, TypeScript, Tailwind CSS, and Vite.

**Live Preview:** https://currents-flow.netlify.app/

## Features

- **WebGL ASCII Fluid Shader**: Renders a 3D metallic chrome sphere with specular highlights and pink bounce lighting, surrounded by laminar streamlines, a crimson-to-gold central ribbon, and purple-to-lavender vortex ridges mapped onto an offscreen ASCII glyph texture atlas (` .:-=+*#%@`).
- **Audio-Reactive Beat Detection**: Uses the Web Audio API with a parallel 125 Hz low-pass filter (`BiquadFilterNode`) and `AnalyserNode` to isolate kick and sub-bass transients via an asymmetric RMS valley tracker and auto-calibrating peak normalizer (with a 125 BPM fallback when the analyser is unavailable).
- **Interactive Hydrodynamics**: Moving your pointer across the canvas deflects nearby streamlines, while clicking or tapping spawns expanding ripple pulses (up to 8 concurrent waves).
- **Floating Player Controls**: Includes play/pause, scrubbing progress slider, elapsed/total timestamps (`M:SS`), and keyboard support.

## Controls

- **Click / Tap canvas** — Emit expanding ripple waves into the flow field
- **Move pointer / Drag** — Deflect nearby fluid streamlines
- **Space** or **Play / Pause button** — Toggle audio playback
- **Progress slider** — Scrub through the track

## Getting Started

1. Clone the repository and install dependencies:

```bash
npm install
```

2. Add the audio track locally:

`public/let-it-happen.mp3` is listed in `.gitignore`. Place your MP3 file in the `public/` directory with that exact filename:

```text
public/let-it-happen.mp3
```

*(You can also change `SONG_FILENAME` in `src/config/constants.ts` if you want to load a different track.)*

3. Start the development server:

```bash
npm run dev
```

## Scripts

- `npm run dev` — Start the Vite development server
- `npm run build` — Type-check with `tsc -b` and build for production
- `npm run lint` — Lint the codebase with Oxlint
- `npm run preview` — Preview the production build locally

## Tech Stack

- **React 19** + **TypeScript**
- **Vite 8** + **Tailwind CSS v4**
- **WebGL** + **GLSL** shaders
- **Web Audio API**
- **Oxlint**

## Project Structure

```text
public/
  favicon.svg                 # App tab icon
  let-it-happen.mp3           # Local audio track (gitignored; add manually)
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
