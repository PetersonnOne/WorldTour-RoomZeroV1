# World Tour: Room Zero

**A city can tell you a story. Can you prove it?**

[Play the GitHub Pages judging build](https://petersonnone.github.io/world-tour-room-zero/) · [Watch the 2:50 gameplay walkthrough](https://youtu.be/sO75zv654X4)

[Open the illustrated Player Manual (PDF)](docs/WorldTour-RoomZero-Player-Manual.pdf) for controls, routes through all three cities, and optional puzzle solutions.

World Tour: Room Zero is a seated, hands-first travel mystery built with Meta’s Immersive Web SDK (IWSDK) and WebXR. Explore three miniature cities, collect competing accounts, then step into Room Zero to rebuild the event with your own hands. The portal needs Vita to power it and a finding backed by evidence to open it.

![Player experience infographic showing real emulator views of London, Paris, Cairo, the evidence bench, and the explore, reconstruct, travel loop](docs/images/WorldTour-RoomZero-01-Player-Experience.png)

## The experience

| Destination | Case | What you investigate |
| --- | --- | --- |
| London | Waterfront Relay | An operator says the shutter was closed, yet a receiver recorded a signal. Can both accounts be true? |
| Paris | Evening Signal | Reconstruct the evening flash and compare the account with the landing receiver’s record. |
| Cairo | Nile Lantern | Trace the first lantern flash and test whether it could have reached the receiver with the shade down. |

**Choose how to tell the story.** Detective Kai turns the evidence into a supported lead. Travel writer Mira Vale builds a dispatch that distinguishes verified facts from claims. The traveller keeps a personal or family journal. The roles share the same journey and instruments, with different questions and outcomes.

1. **Explore the city.** Point and pinch to move between stops, meet local contacts, and collect records, Vita, and equipment credits. Optional City Stories let you check destination claims against published sources.
2. **Protect what you’ve collected.** Aim and pinch to fire a Lumen Pulse that temporarily freezes a Drainer. Securing Vita at the gate protects it from theft. Findings stay in your notebook.
3. **Test the story in Room Zero.** Inspect the source, shutter or shade, and receiver. Pinch to lift the movable instruments, place them in their docks, turn the barrier, compare timestamps, and test the light path. The rules check the configuration and recorded time before accepting the reconstruction.
4. **Record a finding and travel.** The dossier explains what the reconstruction supports and what remains uncertain. Resolve the case and secure 80 Vita at the gate to activate its portal. The journey carries your findings forward and ends with a review of all three cities.

The tabletop stays within reach while you’re seated. Settings offer workspace height, distance, and recentering. The compass offers guided or on-demand hints, captions remain visible with sound off, and the original score and Sarah’s recorded cues can be adjusted independently. Pause or save manually, then load the checkpoint on the same browser.

## Play and test

Open the [judging build](https://petersonnone.github.io/world-tour-room-zero/) in a compatible Meta Quest browser for immersive XR. Select **Enter XR**, then point and pinch through the welcome screen and choose a role. Native immersive AR uses passthrough when supported. The desktop view and emulator use the exhibition backdrop.

For development without a headset, use the IWSDK browser emulator (IWER) and select its **Hands** input mode. The emulator supplies simulated hands. Physical hand tracking requires a compatible headset. [IWSDK testing guide](https://iwsdk.dev/guides/02-testing-experience.html)

## Architecture

![Runtime architecture infographic tracing WebXR hand input through the IWSDK scene and TypeScript rules to the dossier, bundled guide, and local checkpoint storage](docs/images/WorldTour-RoomZero-02-Runtime-Architecture.png)

The game translates a gesture into an explicit command, tests it against the current case, then shows the result. For example, releasing a receiver near its dock lets the scene snap it into position. Selecting **Test** passes the actual instrument poses to the case rules. The result drives the beam, the caption, and the next available action.

| Layer | Where to look | What it does and why |
| --- | --- | --- |
| Boot and device input | [src/index.ts](src/index.ts), [iwsdk.config.json](iwsdk.config.json) | Starts the IWSDK world, configures WebXR hand input and the seated scene, and registers the investigation system. |
| Spatial interaction and presentation | [src/xr](src/xr), [public/ui](public/ui), [public/scenes](public/scenes) | Turns selection and grab events into game commands. UIKitML defines the dossier panels. The scene reacts with instrument placement, beam, portal, and other visual feedback. |
| Case and tour rules | [src/case](src/case) | Keeps evidence requirements, reconstruction checks, encounters, Vita, and portal gates in TypeScript rules that can be tested independently of the renderer. Chapter data supplies the cases, records, and role-specific outcomes. |
| Journey and saves | [src/application](src/application) | Coordinates the city and case state, carries findings across portal transitions, and saves accepted actions and instrument poses locally. Loading validates and replays the saved actions. |
| Visuals and sound | [src/scene-assets](src/scene-assets), [src/audio](src/audio), [public/audio](public/audio) | Builds the city miniatures and bench, groups static geometry where appropriate, and plays the packaged score, effects, and Sarah’s cues. |
| Guidance and provider boundary | [src/providers](src/providers), [server](server) | Uses authored guide replies by default. The optional local API can select among approved replies and transcribe opted-in microphone input. Guide responses never award Vita, solve a case, or open a portal. |
| Delivery | [vite.config.ts](vite.config.ts), [release/pages-bundle.yml](release/pages-bundle.yml) | Vite builds the static browser app. The Pages workflow verifies the release archive checksum before deploying it over HTTPS. |

### Interaction, state, and feedback

- **Input becomes a command.** IWSDK attaches selection and grab state to scene entities. The [investigation system](src/xr/investigation-system.ts) observes those events and dispatches actions such as inspect, reconstruct, or depart. It converts the shutter and receiver poses to bench-relative coordinates before dispatching the reconstruction, so moving the tabletop preserves the puzzle geometry.
- **Game rules make the decision.** [Case rules](src/case/case-core.ts) check the inspected evidence, chosen timestamp, and alignment. [Tour rules](src/case/tour-core.ts) check encounter state, Vita, and the resolved finding before a portal can open. A rejected action returns an explanation for the dossier. An accepted action updates the journey and determines which cues to show or play.
- **Each city supplies its own data.** [Chapter definitions](src/case/chapters.ts) bind the stops, records, character perspectives, and reconstruction data to a shared session and interaction system. Travel retains the earned notebook entries and resets the bench for the next case. This lets a new chapter reuse the same controls and validation.
- **Saves replay the same rules.** [The checkpoint](src/application/journey-checkpoint.ts) serializes a versioned, bounded list of accepted actions and the movable instruments’ poses. [Restore](src/application/world-tour-session.ts) validates the payload and replays the actions into a fresh session. It adopts the result only after the replay succeeds. The browser keeps one local slot, and loading resumes paused.

### Guide orchestration and trust boundary

The public judging build runs the whole journey with authored guidance and packaged audio. The optional local AI guide uses a bounded orchestration flow:

1. **Collect the question and context.** The [guide controller](src/xr/guide-controller.ts) accepts a preset or typed question and can accept microphone input when the developer has enabled transcription and the player opts in. [The client connection](src/providers/guide-connection.ts) creates an anonymous role session and synchronizes accepted journey commands, without sending the traveller’s display name.
2. **Rebuild context on the server.** The [journey service](server/journey-service.ts) validates the session token, request identity, revision, and command shapes. It replays a batch on a copy and adopts it only if every action passes the same case and tour rules used in the browser.
3. **Route the input and select a reply.** The [transcription adapter](server/transcription.ts) is configured for Meta Muse Voice Transcribe over OpenRouter. It turns an explicitly recorded question into text. The current case determines a shortlist of allowed guide replies. The [model adapter](server/dialogue.ts) defaults to Meta Muse Ember. It asks for a reply index, validates the returned ID, and resolves it to authored text.
4. **Respond or fall back.** The guide can show a caption, play a bundled recording, or highlight the relevant instrument or control. A timeout, invalid reply, or unavailable provider falls back to authored guidance. Cancellation and revision checks keep late replies from appearing in a different case.

The guide coordinates these steps, while the game’s TypeScript rules retain authority over evidence, Vita, and travel. Duplicate request handling and [provider budgets](server/sqlite-provider-budget.ts) limit repeated paid work. Provider credentials stay server-side. The local paid API is restricted to the development computer.

### Hosted build and local development

GitHub Pages serves a static Vite build. Once loaded, the case rules, authored hints, local checkpoints, and packaged audio run in the browser without a game account or a live AI provider. The judging build does not host the optional guide and transcription API.

For local API testing, use `npm run dev:api` for authored replies. To test provider selection, configure your own key in the ignored server-side `.env` using [.env.example](.env.example) and run `npm run dev:api:paid`. `npm run dev:api:voice` additionally enables the optional transcription path. The server validates requests, keeps provider credentials out of the client, applies request budgets, and falls back to authored replies when the provider is unavailable. Stop the API with `npm run dev:api:stop`.

## Run from source

Use Node.js 24 or newer. Install dependencies first:

```sh
npm ci
```

On Windows, initialize the process identity helper and apply the pinned SDK setup:

```powershell
pwsh -NoProfile -File scripts/setup-windows.ps1
npm run setup
```

Then start the managed HTTPS runtime:

```sh
npm run dev
```

Use **Runtime** to play and **Editor** to inspect the scene. Keep one managed runtime open at a time. To stop it, run `node scripts/dev.mjs --stop`.

## Verification

The judging release passed **71 automated tests**, TypeScript and boundary checks, and production inventory verification. The complete London → Paris → Cairo journey was exercised with left- and right-hand input in the emulator, including reconstruction, portal gates, the final notebook, and save and restore. The full journey walkthrough uses emulator footage. Physical Quest performance and comfort still need headset testing.

```sh
npm run typecheck
npm test
npm run check:boundaries
npm run build:low-memory
```

To replay a complete journey in a fresh managed emulator, run `node scripts/smoke-journey.mjs --hand left` or choose `--hand right`. The replay drives public emulator input and observes the game UI.

The cases and characters are fictional. Destination source checks are labelled in the game. The soundtrack and Sarah’s recorded voice are packaged with the build. Brian narrates the demo.

**Target public launch: 31 March 2027.** The judging preview is available now. The next milestones are first-time seated playtests, refinement of the hand feedback and dossier legibility, and new cases built around destination-specific evidence.
