#!/bin/sh

set -eu

if [ -n "${JAVA_HOME:-}" ] &&
  "$JAVA_HOME/bin/java" -version 2>&1 | grep -q 'version "21'; then
  JAVA_21_HOME=$JAVA_HOME
elif [ -d /opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home ]; then
  JAVA_21_HOME=/opt/homebrew/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home
elif [ -d /usr/local/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home ]; then
  JAVA_21_HOME=/usr/local/opt/openjdk@21/libexec/openjdk.jdk/Contents/Home
elif JAVA_21_HOME=$(/usr/libexec/java_home -v 21 2>/dev/null) &&
  "$JAVA_21_HOME/bin/java" -version 2>&1 | grep -q 'version "21'; then
  :
else
  echo "JDK 21が見つかりません。JDK 21をインストールしてJAVA_HOMEを設定してください。" >&2
  exit 1
fi

export JAVA_HOME="$JAVA_21_HOME"

SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
PROJECT_ROOT=$(dirname "$SCRIPT_DIR")

cd "$PROJECT_ROOT/android"
exec ./gradlew :app:assembleRelease
