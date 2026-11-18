# World Tour: Room Zero

Explore the city. Question the story. Prove it by hand.

A hands-first tabletop travel and investigation game built with Meta IWSDK and WebXR. Follow London, Paris and Cairo as Detective Kai, travel writer Mira Vale or a player-named traveller. Meet contacts, collect discoveries, protect Vita with a nonlethal Lumen freeze and reconstruct a disputed light signal with physical instruments. Earned findings remain in a local notebook.

## Run locally

Use Node.js 24. Run `npm ci`. On Windows, compile the verified SDK helper with `pwsh -NoProfile -File scripts/setup-windows.ps1`, then run `npm run setup`. `npm run dev` starts the managed HTTPS simulator. `npm run typecheck`, `npm test`, `npm run check:boundaries` and `npm run build:low-memory` verify types, domain/security behaviour, boundaries and production packaging. The simulator needs its browser/runtime assets and sufficient memory.

## Architecture

Pure rules and chapter content live in `src/case`; application state and feedback in `src/application`; spatial interactions in `src/xr`; replaceable providers in `src/providers`; local audio in `src/audio`; reusable scene assets in `src/scene-assets`. UIKitML and scene composition live under `public`. `server` supplies optional secured guide/transcription endpoints.

The default experience uses authored guidance and bundled Sarah recordings. Runtime cloud text-to-speech is unnecessary. Optional provider calls use a server-only OpenRouter key in an ignored `.env`, with explicit paid-service launcher flags, bounded requests and validated state. Never put a key in browser code.

## Current verification

The current local prototype passed 71 automated tests, strict client/server type checking and boundary checks. All 117 Sarah assets match their production hashes and the 20 added event/briefing/debrief clips passed decoder checks. Updated simulator and public-release acceptance are tracked separately; these checks do not establish measured Quest performance or independent human usability approval.

City case records and characters are fictional. Destination fact checks retain their source references in the game. Fonts carry their included notices; third-party dependencies and assets retain their own terms. No blanket licence grant for unrelated third-party material is implied.
