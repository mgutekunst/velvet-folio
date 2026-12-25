#!/usr/bin/env sh
set -eu

# firebase-tools 16 requires Java 25. Homebrew installs openjdk@25 keg-only,
# so add it to PATH when present.
if command -v brew >/dev/null 2>&1; then
  openjdk_bin="$(brew --prefix openjdk@25 2>/dev/null || true)/bin"
  if [ -x "$openjdk_bin/java" ]; then
    PATH="$openjdk_bin:$PATH"
    export PATH
  fi
fi

exec firebase "$@"
