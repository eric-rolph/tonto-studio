# TONTO Studio

[![Launch Live Synth](https://img.shields.io/badge/Play%20Live-tonto--studio.ericrolph.workers.dev-f59e0b)](https://tonto-studio.ericrolph.workers.dev/)
[![Web Audio + MIDI](https://img.shields.io/badge/Web%20Audio-5--Cabinet%20Modular%20%2B%20MIDI-38bdf8)](https://tonto-studio.ericrolph.workers.dev/)

<p align="center">
  <a href="https://tonto-studio.ericrolph.workers.dev/">
    <img src="docs/preview.png" alt="TONTO Studio five-cabinet modular browser synthesizer" width="780" />
  </a>
</p>

## Device setup and calibration

Both studios now include saved keyboard/channel, microphone and output choices; live MIDI activity; and a downloadable device check. Calibration can fit oscillator tuning and tracking from multiple documented pitches. Recovery supports retry after a storage failure, and pending microphone/tape starts can be canceled safely. See the [workflow and validation guide](docs/studio-completion.md).

## Session and performance update

Automatic local recovery now includes unfinished recordings. Shared transport, MIDI clock, cabinet clip banks/chains, overdub, draggable notes and automation, tape trims/fades, MIDI files and 24-bit/32-bit float WAV are available. The standalone 2600 also has performance capture, MIDI learn and patch undo/redo. TONTO adds frequency shifting, phasing and quad routing. See the [workflow, limits and validation guide](docs/studio-completion.md), including the remaining hardware-calibration work.


A browser instrument with five synthesizer cabinets, a shared patch bus, microphone and MIDI input, an EMS-style pin matrix, and a two-stem tape deck.

Live site: https://tonto-studio.ericrolph.workers.dev/

## Play

Choose a patch, start audio, and use the on-screen keyboard or A W S E D F T G Y H U J K. Z/X change octaves. MIDI supports notes, velocity, pitch bend, sustain, CC1/11 expression and CC7 master volume. Each cabinet has its own output level and pan.

Click or drag between output and input jacks; valid targets get green rings. A source can feed multiple destinations. Click a connected input to restore its normal connection. The cable inspector provides named routing, signed gain, connector adapters, pitch scaling and trigger conversion.

Enable a microphone, then use **Patch microphone** or **MIC OUT** to reach any input. **MIC ENV** carries loudness as a control voltage. Audio stays in the browser; no server receives microphone samples, recordings or patches. Use headphones while monitoring.

The Sequencer & utilities cabinet has three eight-step rows, rests/skips, variable length, direction, external clock/reset, pulse divisions and a sequential switch. It also adds a signed audio/CV mixer, two VCAs, a cycling rise/fall function, pitch quantizer and slew limiter. Try patches 11–14; see [wiring, historical sources and module behavior](docs/sequencing-and-utilities.md). The EMS matrix has 16 sources and 16 destinations; pins sum at full, half or negative strength. External cables override the corresponding column. The joystick supplies two control voltages.

Save stores patches locally. Export/import transfers the complete console state as JSON. Existing 2600 Studio JSON patches import into the ARP cabinet, which also includes all 64 ARP presets. Factory scenes describe synthesis techniques, not verified recreations of commercial recordings.

Tape records stereo cabinet audio and a separate preamplified mono microphone stem. There are eight takes of up to three minutes, varispeed, saturation, wow/flutter, reverse, offsets, overdub layers, audio import and PCM WAV export. Tape speed and pitch move together. Recordings are in memory. **Save session** downloads a `.synthsession` file containing the patch, tape settings, and every take as exact 32-bit float audio. **Open session** restores it in this studio. Save before refreshing or closing; patch JSON alone does not include recordings.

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

Requirements: Node.js, npm, a recent Chrome or Edge, and the existing Windows-user Cloudflare credential store.

```powershell
npm.cmd ci
npm.cmd run dev
npm.cmd run check
npm.cmd run test:browser
./scripts/deploy-local.ps1
```

Local development uses port 8790. Browser tests start that server automatically when needed; CI uses port 8791 for its isolated checkout. `window.studio` exposes a diagnostic handle only on localhost/127.0.0.1. No diagnostics are exposed on the public Worker origin.

GitHub Actions runs on the dedicated `windows11-tonto-studio` self-hosted runner with label `tonto-studio`, installed outside the repository. A push to `main` installs locked dependencies, checks JavaScript and DSP behavior, runs the browser tests, then deploys the `tonto-studio` Worker. This repository and runner are separate from 2600 Studio.

Cloudflare credentials remain encrypted with Windows DPAPI under `%LOCALAPPDATA%\CodexPrivate\Cloudflare`. The deployment script loads the existing credential store for the current Windows user and clears temporary environment values afterwards. No credentials are committed or stored as GitHub secrets. The runner's authentication files also remain outside this repository.

The runner is a hidden user process, not an installed Windows service. After a reboot, run `./scripts/start-runner.ps1`. Your PC and runner must be online to publish updates; the deployed Worker stays available when the PC is off.

## Verification

DSP tests cover voltage conversion direction, both trigger polarities, open adapters, grounding, microphone fan-out, finite output for factory scenes, matrix summing and overrides, feedback, patch validation and WAV headers. Browser tests exercise live AudioWorklet output, cable gestures, microphone routing, historical conversion, matrix/joystick state, old-patch import, persistence, two-stem recording/export, and responsive layout.

No affiliation with Moog, Buchla, ARP, EMS, Mutable Instruments, Malcolm Cecil or the artists whose techniques informed the source specification.
## Reference recordings

Open **Reference lab** from the rack navigation to compare a local hardware recording with a TONTO patch. The lab includes 25 source entries, 13 patch studies, local audio import, waveform/spectrum/envelope comparison, selected-control fitting, and 32-bit float render export. Splice files stay local. See [research, sources and measured results](docs/reference-research.md).

The first measured Music Easel study improves a single percussion approximation; it does not establish hardware equivalence. An external cable to the Moog filter now replaces its normal oscillator mix, and the unpatched mixer has explicit A/B/sub levels.
