# Research: Now Playing Swipe Collapse

- **Decision**: Use Pointer Events for mouse/touch/pen and one `transform: translateY(...)` state.
- **Rationale**: Pointer Events unify touch and mouse gestures and allow direct visual tracking without animation-frame state.
- **Alternatives considered**: Touch Events only; rejected because mouse and pen support are inconsistent. CSS `translate` transition only; rejected because direct finger movement would lack same-frame synchronization.
- **Decision**: Collapse threshold is 80 percent of the visual viewport height.
- **Rationale**: Matches the user requirement that dragging to the bottom collapse the player while allowing some visual tolerance.
- **Alternatives considered**: Fixed 150 px threshold; rejected because viewport heights differ and device-safe areas matter.
- **Decision**: Incomplete drags snap back to zero within 280–350 ms.
- **Rationale**: Long enough to feel smooth, short enough to avoid blocking controls.
