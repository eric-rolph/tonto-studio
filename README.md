# TONTO Studio

A modular synthesizer you play in your browser. Five instrument cabinets, inspired by Moog, Buchla, ARP, EMS and Eurorack systems, share one set of patch cables. There are 157 patches to start from, a sequencer, microphone and MIDI input, and a tape deck.

[![Launch Live Synth](https://img.shields.io/badge/Play%20Live-tonto--studio.ericrolph.workers.dev-f59e0b)](https://tonto-studio.ericrolph.workers.dev/)
[![Web Audio + MIDI](https://img.shields.io/badge/Web%20Audio-5--Cabinet%20Modular%20%2B%20MIDI-38bdf8)](https://tonto-studio.ericrolph.workers.dev/)

<p align="center">
  <a href="https://tonto-studio.ericrolph.workers.dev/">
    <img src="docs/preview.png" alt="TONTO Studio playing the Living bass patch: patch memory on the left, a six-channel cabinet mixer in the middle, a live waveform on the right and a piano keyboard below" width="780" />
  </a>
</p>

## Make a sound

1. [Open the live studio](https://tonto-studio.ericrolph.workers.dev/) in a recent Chrome or Edge. On a first visit it starts on the patch **Living bass**.
2. Hold **A** on your computer keyboard, or press a piano key on screen. The first note turns the audio on.
3. Keep holding it and raise **Expression** to open the filter. The ARP oscillator is feeding the Moog, so the Moog channel carries the sound.
4. Use the arrows beside the patch name to load the next sound, or open **Browse library** to preview patches without loading them.

**Before you turn on the microphone,** put on headphones, because speakers can feed back into it.

The **Guide** in the app groups instructions by topic. Only want one instrument? [2600 Studio](https://github.com/eric-rolph/arp-2600-studio) is the ARP cabinet on its own.

## What's in the studio

| Cabinet | What it adds |
| --- | --- |
| **Moog 55** | Oscillator bank, ladder filter, envelope and amplifier |
| **Buchla 200** | FM oscillator pair, wavefolder, function generator and low-pass gate |
| **ARP 2600** | The instrument from 2600 Studio, with all 64 of its patches |
| **EMS VCS3** | Three oscillators, filter, joystick, ring modulator, reverb and a 16 × 16 pin matrix |
| **Eurorack** | FM, harmonic and metal voices, a resonator and a grain processor |
| **Spectral studio** | Filter bank, low/band/high-pass outputs, 12-band vocoder, frequency shifter and phaser |
| **Sequencer & utilities** | Three eight-step rows, a mixer, two amplifiers, a rise/fall function, pitch quantizer and slew limiter |

The desk at the top holds six linked channel strips, a stereo or quad scope, transport and keyboard. Use **Sections** to jump to an instrument or editor, and **Keys** in the bottom bar to bring the keyboard to you.

## Play and patch

### Keys and controls

| Keys | Action |
| --- | --- |
| `A S D F G H J K L ;` | White keys |
| `W E T Y U O P` | Black keys |
| `Z` / `X` | Shift down or up an octave |
| `/` | Find any control, jack or section. Try `moog cutoff`, then press Enter |
| `Space` | Play or stop, outside form controls |
| `Esc` | Cancel a loose cable |
| `Ctrl`/`Cmd` + `Z` | Undo a patch edit. Add `Shift` to redo |

- **Exact values:** click a displayed value to type a number. Hold Shift while dragging a dial for finer adjustments.
- **Stop** in the bottom bar ends playback and finishes a tape recording.
- **M** and **S** mute or solo a cabinet for listening and new recordings. They leave patch cables connected and reset when you load a patch. **Clear M/S** clears them. Level and pan are part of the patch.
- **Spectrum** switches the scope to a logarithmic frequency display. It shows the strongest output channel at each frequency alongside the microphone, and leaves signal levels and recordings unchanged.
- **MIDI** supports notes, velocity, pitch bend, sustain, CC1/11 expression and CC7 master volume.

### Patch cables

- **Connect:** click or drag between an output and an input. Valid targets get green rings. One output can feed several inputs.
- **Disconnect:** click a connected input. This restores its normal connection.
- **Follow a cable:** hover over a patched jack or focus it with the keyboard. The cable lights up and the status bar names both ends.
- **Cable inspector:** connect by name, set signed gain, fit connector adapters, scale pitch and convert triggers.
- **EMS pin matrix:** arrow keys move across rows and columns, Home and End jump to either edge, and Space toggles a pin. Pins sum at full, half or negative strength. An external cable overrides its column. The joystick supplies two control voltages.

### Microphone

Enable a microphone, then use **Patch microphone** or **MIC OUT** to reach any input. **MIC ENV** carries your loudness as a control voltage.

### Sequencer and spectral effects

Patches 11–14 show the sequencer. Its rows have rests, skips, variable length, direction, external clock and reset, pulse divisions and a sequential switch. See [wiring, historical sources and module behavior](docs/sequencing-and-utilities.md).

Patches 15–18 show the Spectral studio. Its filter bank has 14 controls. Its normal connections receive Moog audio, microphone modulation and a Moog saw carrier. All its outputs stay patchable whichever one you monitor.

## Record and keep your work

Press the red circle to record the cabinet mix to tape, and the square to finish. In **Tape**, set trims and fades, then choose **Export mix WAV**.

> [!IMPORTANT]
> Automatic recovery keeps a local copy only when browser storage is available. Choose **Save session** before closing to keep a portable backup.

| Save as | Contains |
| --- | --- |
| **Save session** (`.synthsession`) | The patch, tape settings and every take as exact 32-bit float audio. **Open session** restores it in this studio |
| **Save** or **Export** a patch | The complete console state, in this browser or as JSON. No audio |
| WAV export | The stereo mix or separate stems, as 16-bit, 24-bit or 32-bit float |

- **Tape** records stereo cabinet audio and a separate preamplified mono microphone stem. It holds eight takes of up to three minutes, with varispeed, saturation, wow and flutter, reverse, offsets, overdub layers and audio import. Tape speed and pitch move together.
- **Notes & motion** records up to eight bars of notes and control movements, with a metronome and a count-in of up to two bars that only you hear. Edit pitches, starts, lengths and velocities, quantize to a grid, and draw step, linear or smooth automation. Saved patches and sessions include the phrase. Use Tape to render it to WAV or record microphone audio.
- **MIDI controller mappings** link a hardware knob to any synth parameter, by device and channel. Right-click a control or select one in the mapping panel. Mappings stay in this browser. Sustain and panic remain reserved.
- **Undo / Redo** covers patch edits, including performance data, with forty history entries. Tape takes are separate.

Audio stays in the browser; no server receives microphone samples, recordings or patches. The site uses Cloudflare Web Analytics.

## Patch library

| Patches | Count |
| --- | --- |
| Console patches, including eight performance phrases | 80 |
| Everything from 2600 Studio | 64 |
| Reference studies | 13 |

Open **Browse library** to search, filter, preview, favorite, annotate and organize them. Changing a factory sound keeps your phrase; **Performance** presets load their own notes and motion. Patch 10 is intentionally empty and has no preview.

Bank import and export move whole collections. 2600 Studio banks and JSON patches open in the ARP cabinet. Factory scenes describe synthesis techniques, not verified recreations of commercial recordings. See the [library guide and full catalog](docs/patch-library.md).

## Reference lab

The [Reference lab](https://tonto-studio.ericrolph.workers.dev/reference.html) compares a local hardware recording with a TONTO patch. It has 25 source entries, 13 patch studies, local audio import, waveform, spectrum and envelope comparison, selected-control fitting and 32-bit float render export. Splice files stay local.

The first measured Music Easel study improves a single percussion approximation; it does not establish hardware equivalence. See [research, sources and measured results](docs/reference-research.md).

## Models and scope

This is a playable browser version of the [original specification](docs/original-specification.md). It does **not** claim circuit-level or measured hardware accuracy.

- **ARP:** the existing 2600 Studio `SynthCore`, with its original 32 inputs, 25 sources, normals, oscillator/filter/envelope/control stages and spring approximation. Internal cables and external cabinet cables share those actual DSP inputs.
- **Moog:** oscillator bank, 2× band-limited oscillators and nonlinear four-pole ladder, ADSR and VCA with S-Trig input semantics. The unpatched mixer has A, B and sub levels. An external cable to the filter replaces the normal oscillator mix.
- **Buchla:** FM pair, smooth wavefolder, function generator and lagged low-pass gate; modeled at 1.2 V/octave.
- **EMS:** three oscillators, a three-pole nonlinear diode-style filter, trapezoid, joystick, ring modulation, short feedback reverb and a 16×16 summing matrix.
- **Eurorack:** original FM/harmonic/metal voices, delay resonator and four overlapping windowed grains with freeze. These are **not ports of Plaits, Clouds or Rings**.

**Modern** mode automatically adapts pitch, gate and connector conventions without quantizing pitch. **Historical** mode adds nominal loading, raw pitch mismatches, missing-connector open circuits, incompatible gate behavior, matrix resistor variation and optional synthetic floating-ground hum. Ground switches bond chassis to a common bus. This is an educational voltage model, not a hardware wiring simulator.

Live audio requests a 48 kHz context, and the browser converts to the output device. Offline reference renders can use higher rates.

## Documentation

| To find out about | Read |
| --- | --- |
| Every workflow, file format and check | [Workflow and validation guide](docs/studio-completion.md) |
| How the specification maps to the code, and open research | [Implementation notes](docs/implementation.md) |
| Repairs, tests, performance measurements and remaining limits | [September audit](docs/audit.md) |
| How it compares with other browser studios | [Browser studio comparison](docs/browser-studio-comparison.md) |

## Development

You need Node.js 22 or newer, npm and a recent Chrome or Edge. The studio serves static ES modules directly. Development and testing require no Cloudflare credentials.

```sh
npm ci
npm run dev
```

The local server runs on port 8790. Only localhost and 127.0.0.1 expose the `window.studio` diagnostic handle.

### Tests

```sh
npx playwright install chromium
npm run check
npm run test:browser
```

| Command | Checks |
| --- | --- |
| `check` | Voltage conversion direction, both trigger polarities, open adapters, grounding, microphone fan-out, finite output for factory scenes, matrix summing and overrides, feedback, patch validation and WAV headers |
| `test:browser` | Live AudioWorklet output, cable gestures, microphone routing, historical conversion, matrix/joystick state, old-patch import, persistence, two-stem recording/export and responsive layout |
| `test:stress` | The three-minute capture, recovery and export test. Run it separately |

Browser tests launch the local server if needed. CI uses port 8791.

### Deployment

GitHub Actions runs the [verification workflow](.github/workflows/ci.yml) on pull requests. Pushes to main also run the [deployment workflow](.github/workflows/deploy.yml) on Ubuntu. Deployment uses the repository's Cloudflare credentials after syntax, manifest, unit and Chromium checks pass. The Windows scripts support optional local operations.

## Credits and license

The code is [MIT licensed](LICENSE). The Latin subsets of DM Sans, Barlow Condensed and IBM Plex Mono are served from [public/fonts](public/fonts) with their SIL Open Font Licenses.

No affiliation with Moog, Buchla, ARP, EMS, Mutable Instruments, Malcolm Cecil or the artists whose techniques informed the source specification.
