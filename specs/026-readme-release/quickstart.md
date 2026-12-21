# Quickstart: README and release commit

## Verify the app locally

From the repository root:

```bash
python3 -m http.server 8080
```

Open <http://localhost:8080/>. Confirm the page shell loads and the browser can request the application assets.

## Validate documentation and tests

```bash
node --test tests/*.test.js
git diff --check
```

Expected: all tests pass, `git diff --check` emits no errors, and the README links point to existing paths or the public project URLs.

## Release

Review `git status` and the complete diff, then create the requested commit and push it to `origin/main`. Confirm the working tree is clean and `HEAD` matches `origin/main` after the push.
