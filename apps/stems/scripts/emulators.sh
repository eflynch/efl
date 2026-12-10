#!/bin/bash
# Runs the Firebase Auth + Firestore emulators for local development.
# Uses a "demo-" project id, so no real Firebase project or login is needed.
set -e
STEMS_DIR=$( cd -- "$( dirname -- "${BASH_SOURCE[0]}" )" &> /dev/null && pwd )/..

# The Firestore emulator needs Java 11+. Prefer Homebrew's OpenJDK if java isn't on PATH.
if ! java -version >/dev/null 2>&1 && [ -x /opt/homebrew/opt/openjdk/bin/java ]; then
  export JAVA_HOME=/opt/homebrew/opt/openjdk
  export PATH="$JAVA_HOME/bin:$PATH"
fi

cd "$STEMS_DIR"
mkdir -p .emulator-data
exec npx firebase emulators:start \
  --project demo-stems \
  --import .emulator-data \
  --export-on-exit .emulator-data
