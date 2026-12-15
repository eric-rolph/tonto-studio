# TONTO Studio

[![Launch Live Synth](https://img.shields.io/badge/Play%20Live-tonto--studio.ericrolph.workers.dev-f59e0b)](https://tonto-studio.ericrolph.workers.dev/)
[![Web Audio + MIDI](https://img.shields.io/badge/Web%20Audio-5--Cabinet%20Modular%20%2B%20MIDI-38bdf8)](https://tonto-studio.ericrolph.workers.dev/)

<p align="center">
  <a href="https://tonto-studio.ericrolph.workers.dev/">
    <img src="docs/preview.png" alt="TONTO Studio five-cabinet modular browser synthesizer" width="780" />
  </a>
</p>

TONTO Studio is a browser instrument with five synthesizer cabinets, a shared patch bus, a spectral processor, microphone and MIDI input, an EMS pin matrix and a two-stem tape deck.

[Open the live studio](https://tonto-studio.ericrolph.workers.dev/) or read the [workflow and validation guide](docs/studio-completion.md).

## First session

1. Play a key on **Living bass**. Hold A and raise **Expression** to open the filter. The ARP oscillator is feeding the Moog, so the Moog channel carries the sound.
2. Open **Browse library** to preview patches without loading them. The arrows beside the patch name load the adjacent sound.
3. Type `/` and search for `moog cutoff`. Press Enter, then click the displayed value to type an exact frequency. Hold Shift while dragging a dial for finer adjustments.
4. Press the red circle to record the cabinet mix to tape. Press the square to finish. In **Tape**, set trims and fades, then choose **Export mix WAV** or **Save session**.

Use **Sections** to jump to an instrument or editor. The navigation rail follows your position. **Keys** in the bottom bar brings the keyboard to the rack, and **Stop** ends playback and finishes a tape recording. The Guide groups instructions by topic.

The desk contains six linked channel strips, a stereo or quad scope, transport and keyboard. Level and pan are patch settings. **M** and **S** isolate cabinet outputs for listening and new recordings. They leave patch cables connected and reset on patch load. **Clear M/S** clears these temporary choices.

## Play

**Spectrum** switches the scope to a logarithmic frequency display. It shows the strongest output channel at each frequency alongside the microphone. Switching views leaves signal levels and tape recordings unchanged.

Follow a connection by hovering over a patched jack or focusing it with the keyboard. The matching cable lights up and the status bar names both ends. In the EMS pin matrix, use the arrow keys to move across rows and columns, Home or End to jump to either edge, and Space to toggle a pin.

Choose a patch, start audio, and use the on-screen keyboard or A W S E D F T G Y H U J K. Z/X change octaves. MIDI supports notes, velocity, pitch bend, sustain, CC1/11 expression and CC7 master volume. Each cabinet has its own output level and pan.

Click or drag between output and input jacks; valid targets get green rings. A source can feed multiple destinations. Click a connected input to restore its normal connection. The cable inspector provides named routing, signed gain, connector adapters, pitch scaling and trigger conversion.

Enable a microphone, then use **Patch microphone** or **MIC OUT** to reach any input. **MIC ENV** carries loudness as a control voltage. Audio stays in the browser; no server receives microphone samples, recordings or patches. Use headphones while monitoring.

The Sequencer & utilities cabinet has three eight-step rows, rests/skips, variable length, direction, external clock/reset, pulse divisions and a sequential switch. It also adds a signed audio/CV mixer, two VCAs, a cycling rise/fall function, pitch quantizer and slew limiter. Try patches 11–14; see [wiring, historical sources and module behavior](docs/sequencing-and-utilities.md). The EMS matrix has 16 sources and 16 destinations; pins sum at full, half or negative strength. External cables override the corresponding column. The joystick supplies two control voltages.

Save stores patches locally. Export/import transfers the complete console state as JSON. Existing 2600 Studio JSON patches import into the ARP cabinet, which also includes all 64 ARP presets. Factory scenes describe synthesis techniques, not verified recreations of commercial recordings.

Tape records stereo cabinet audio and a separate preamplified mono microphone stem. There are eight takes of up to three minutes, varispeed, saturation, wow/flutter, reverse, offsets, overdub layers, audio import and PCM WAV export. Tape speed and pitch move together. Automatic recovery keeps a local copy when browser storage is available. **Save session** downloads a `.synthsession` file containing the patch, tape settings, and every take as exact 32-bit float audio. **Open session** restores it in this studio. Save a session before closing to keep a portable backup. Patch JSON excludes audio.

The **Spectral studio** cabinet adds a 14-control fixed filter bank, simultaneous low/band/high-pass outputs, and a 12-band vocoder. Its normal connections receive Moog audio, microphone modulation, and a Moog saw carrier. Try patches 15–18. All processing outputs remain patchable regardless of the selected monitor.

Live audio runs at a requested 48 kHz context rate; the browser handles conversion to the output device. Offline reference renders can use higher rates. See the [September audit](docs/audit.md) for verified repairs, tests, performance measurements and remaining limits.

## Patch library

157 entries: 80 console patches (including eight performance phrases), all 64 patches from 2600 Studio, and 13 reference studies. This adds 62 console patches and 43 ARP patches to the existing collection. The intentional Empty patch has no sound preview. Open **Browse library** to search, filter, preview, favorite, annotate and organize memories. Bank import/export transfers whole collections; 2600 banks also open in TONTO. See the [library guide and full catalog](docs/patch-library.md).

## Performance memory

**Notes & motion** records up to eight bars of keyboard/MIDI notes and synth control movements. A monitor-only metronome and zero/one/two-bar count-in help capture a phrase. Playback runs on the audio thread; the note editor changes pitches, starts, lengths and velocities, and quantizes to a chosen grid. Automation lanes support editable step, linear and smooth curves. Factory sound changes preserve the phrase; Performance presets load their included notes and motion. Saved patches and full session files include it; use Tape to render it to WAV or record microphone audio.

**MIDI controller mappings** learns an absolute CC for any synth parameter by device and channel. Right-click a synth control or select one in the mapping panel. Mappings stay in this browser. Sustain and panic remain reserved.

**Undo / Redo** restores patch edits, including performance data, with forty history entries and grouped control movements. Ctrl/Command Z and Ctrl/Command Shift Z are available outside text fields. Tape takes are separate.

See the [browser studio comparison and implementation limits](docs/browser-studio-comparison.md).

## Models and scope

This implements a playable browser version of the supplied specification. It does **not** claim circuit-level or measured hardware accuracy. See [implementation notes](docs/implementation.md) for the exact mapping and remaining research work.

- **ARP:** the existing 2600 Studio `SynthCore`, with its original 32 inputs, 25 sources, normals, oscillator/filter/envelope/control stages and spring approximation. Internal cables and external cabinet cables share those actual DSP inputs.
- **Moog:** oscillator bank, 2× band-limited oscillators and nonlinear four-pole ladder, ADSR and VCA with S-Trig input semantics.
- **Buchla:** FM pair, smooth wavefolder, function generator and lagged low-pass gate; modeled at 1.2 V/octave.
- **EMS:** three oscillators, a three-pole nonlinear diode-style filter, trapezoid, joystick, ring modulation, short feedback reverb and a 16×16 summing matrix.
- **Eurorack:** original FM/harmonic/metal voices, delay resonator and four overlapping windowed grains with freeze. These are **not ports of Plaits, Clouds or Rings**.

Modern mode automatically adapts pitch, gate and connector conventions without quantizing pitch. Historical mode adds nominal loading, raw pitch mismatches, missing-connector open circuits, incompatible gate behavior, matrix resistor variation, and optional synthetic floating-ground hum. Ground switches bond chassis to a common bus. This is an educational voltage model, not a hardware wiring simulator.

## Develop and deploy

Use Node.js 22 or newer, npm, and a recent Chrome or Edge. The studio serves static ES modules directly. Development and testing require no Cloudflare credentials.

```sh
npm ci
npx playwright install chromium
npm run check
npm run test:browser
npm run dev
```

The local server runs on port 8790. Browser tests launch it if needed. CI uses port 8791. Run `npm run test:stress` for the three-minute capture, recovery and export test. Only localhost and 127.0.0.1 expose the `window.studio` diagnostic handle.

GitHub Actions runs the [verification workflow](.github/workflows/ci.yml) on pull requests. Pushes to main also run the [deployment workflow](.github/workflows/deploy.yml) on Ubuntu. Deployment uses the repository's Cloudflare credentials after syntax, manifest, unit and Chromium checks pass. The Windows scripts support optional local operations.

The Latin subsets of DM Sans, Barlow Condensed and IBM Plex Mono are served from [public/fonts](public/fonts) with their SIL Open Font Licenses. The instrument uses local browser audio and storage. Cloudflare Web Analytics remains enabled.

## Verification

DSP tests cover voltage conversion direction, both trigger polarities, open adapters, grounding, microphone fan-out, finite output for factory scenes, matrix summing and overrides, feedback, patch validation and WAV headers. Browser tests exercise live AudioWorklet output, cable gestures, microphone routing, historical conversion, matrix/joystick state, old-patch import, persistence, two-stem recording/export, and responsive layout.

No affiliation with Moog, Buchla, ARP, EMS, Mutable Instruments, Malcolm Cecil or the artists whose techniques informed the source specification.
## Reference recordings

Open **Reference lab** from the rack navigation to compare a local hardware recording with a TONTO patch. The lab includes 25 source entries, 13 patch studies, local audio import, waveform/spectrum/envelope comparison, selected-control fitting, and 32-bit float render export. Splice files stay local. See [research, sources and measured results](docs/reference-research.md).

The first measured Music Easel study improves a single percussion approximation; it does not establish hardware equivalence. An external cable to the Moog filter now replaces its normal oscillator mix, and the unpatched mixer has explicit A/B/sub levels.
