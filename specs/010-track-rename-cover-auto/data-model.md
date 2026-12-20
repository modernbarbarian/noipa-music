# Data Model: Track rename and cover auto-load

## Track

Existing IndexedDB track entity.

- `id`: immutable unique identifier
- `title`: mutable display title
- `name`: fallback/filename name
- `artist`: unchanged
- `image`: unchanged unless cover lookup succeeds
- `blob` reference: unchanged

### Validation

- `title` after trimming must not be empty.
- The stored title is trimmed and capped at 180 characters.
- Rename updates only `title` and leaves all other fields unchanged.

## Cover Auto-load Preference

- Key: `noipa.coverAutoLoad`
- Type: string boolean in localStorage
- Default: `false`
- Values: `true` / `false`

### State behavior

- `true`: newly saved tracks without an existing cover may start cover lookup.
- `false`: newly saved tracks skip automatic cover lookup.
- Changing the preference does not alter existing tracks or cancel active lookups.
