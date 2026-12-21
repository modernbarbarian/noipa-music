# Research: Music-Reactive Player Progress Visualization

## Decision 1: Analyze with a hidden companion audio element

**Decision**: Keep the existing audible `<audio id="audio">` on its normal playback path. Create one hidden `Audio` object used only for analysis, connect it once to `MediaElementAudioSourceNode -> AnalyserNode -> zero-gain GainNode -> destination`, and mirror the main element's source, time, rate and play state.

**Rationale**: Routing the audible element through `createMediaElementSource` is irreversible; the element's output is then only through the audio graph. Cross-origin streams without CORS headers would produce silence, and a suspended or failed `AudioContext.resume()` could mute local playback too. A silent companion with zero output gain lets the reliable native player remain untouched, while the analyser still receives real local audio samples. If the companion or context fails, main playback and seeking continue and the UI uses the static fallback.

**Alternatives considered**:
- *Route the main `<audio>` through Web Audio*: simpler, but can silence remote/cross-origin tracks or fail closed when the context is blocked. Rejected.
- *CSS-only beat timing from `audio.currentTime`*: no actual energy, does not satisfy "in time with the music". Rejected.
- *`captureStream()` / MediaRecorder analysis*: heavier, less consistent across Safari and not needed for local playback. Rejected.

## Decision 2: Companion eligibility and cleanup

**Decision**: Only attempt analysis for `blob:`, `data:` and same-origin URLs. Skip cross-origin streams and show the static pattern. Sync companion `currentTime` and `playbackRate` on play, `seeked`, `ratechange`, and periodically if drift exceeds 0.25 s. Pause and clear stale state on `pause`, `ended`, `emptied`, mute/zero volume, track switch, and reduced-motion changes.

**Rationale**: Local files in IndexedDB use `blob:` URLs and are the primary offline path. Remote Zaycev/YouTube URLs are often cross-origin and cannot be reliably sampled without CORS, so they should not attempt analysis. A shared one-time graph avoids creating contexts or MediaElementSources per track.

## Decision 3: Bar mapping and smoothing

**Decision**: Use 48 full-player bars and 32 mini-player bars. Configure `AnalyserNode` with `fftSize = 256`, `smoothingTimeConstant = 0.78`, byte frequency data mapped over ~96 bins with a logarithmic curve and mild high-frequency tilt. Normalize to `[0, 1]`, smooth with attack factor ~0.55 and release factor ~0.4 per 16 ms frame, and render height via `scaleY(0.18 + energy * 0.82)`. Metrics 48 and 32 are independent banks so each compact display reads at its own scale.

**Rationale**: A 256-point FFT is cheap and responsive for a visual bar bank. Log-like band mapping avoids everything bunching in the bass bins; fast release reaches resting state well inside the 150 ms pause criterion. Updating inline transforms avoids per-frame DOM creation and layout writes.

**Alternatives considered**: Canvas rendering (extra draw loop/compositing and scaling work, DOM bars are small in count); linear FFT bins (most variation compressed into a few bars); pre-rendered audio analysis (expensive, unnecessary for real-time display).

## Decision 4: Played/unplayed split and fallback styling

**Decision**: Build each bar as a reusable `<span class="pv-bar">`. Progress coloring is a class toggle for bars before the rounded ratio boundary, driven by `updateSeekUI`. Static fallback uses a deterministic formula for varied bar heights; paused/ended resting state uses a low uniform baseline. Transitions are enabled only while settling; reduced motion disables animation and shows the static pattern.

**Rationale**: Class toggling costs at most 80 operations on seek/timeupdate events (roughly 4 Hz), not every animation frame. Reusing the same bar bank for active, resting, and fallback avoids rebuilding DOM and keeps accessibility (`aria-hidden="true"` hosts) and input behavior unchanged.

## Decision 5: Visual direction

**Decision**: Keep the existing dark/light app variables: muted bars use `var(--seek-track)` and played bars use `var(--text)` (automatic across themes). Full-player bars live in a 22 px-high band behind the transparent native seek track; mini-player bars live in a compact 10 px strip along the bottom of the mini-player. Gaps of 2 px and centered flex layout keep bars readable from 320 px upward.

**Rationale**: Consistent with `015-player-progress-visualization` and app styling, preserves seek thumb visibility and touch target, and avoids theme-specific hard-coded colors.
