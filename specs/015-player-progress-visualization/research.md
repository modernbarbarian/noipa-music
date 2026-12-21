# Research: Player Progress Visualization

- Decision: Use CSS repeating gradients and the existing `--p` progress custom property.
- Rationale: It creates a deterministic waveform texture, requires no extra DOM nodes or JavaScript animation loop, and preserves native range controls.
- Alternatives considered: Canvas waveform (more implementation and resize complexity) and Web Audio analyser (live audio can require browser/audio graph access and would not remain stable while paused).
- Unknown duration: normalize to zero progress rather than rendering invalid sizes.
