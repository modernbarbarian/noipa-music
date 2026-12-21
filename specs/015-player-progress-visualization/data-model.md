# Data Model: Player Progress Visualization

- `ProgressRatio`: Number from 0 to 1 derived from current time divided by a finite positive duration.
- `ProgressPercent`: `ProgressRatio * 100`, written to `--p` on `.np-progress` and as width on `.mini-progress span`.
- No persisted state or new entity storage.
