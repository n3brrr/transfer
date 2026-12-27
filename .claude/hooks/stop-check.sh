#!/usr/bin/env bash
# Stop hook: run the project's verify command when the working tree changed since the last green run.
# Exit 2 sends the output back to Claude and keeps it working. Exit 0 lets it stop.
# The stamp lives in the git dir, so it is never committed.
# The command is one line in `check-command`, next to this script, so quotes need no escaping.
CHECK_CMD="$(cat "$(dirname "$0")/check-command")"
[ -n "$CHECK_CMD" ] || exit 0

cd "$(git rev-parse --show-toplevel)" || exit 0
stamp="$(git rev-parse --git-dir)/claude-check-stamp"

state="$(
  {
    git rev-parse HEAD
    git status --porcelain
    git ls-files -m -o --exclude-standard | while IFS= read -r f; do
      [ -f "$f" ] && git hash-object -- "$f"
    done
  } | git hash-object --stdin
)"

if [ -f "$stamp" ] && [ "$(cat "$stamp")" = "$state" ]; then
  exit 0
fi

if bash -c "$CHECK_CMD" >&2; then
  echo "$state" > "$stamp"
  exit 0
fi

echo "'$CHECK_CMD' failed. Fix the errors above before stopping." >&2
exit 2
