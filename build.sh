#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
[[ $(uname -sm) == "Darwin arm64" ]] || { echo "Requires Apple silicon macOS"; exit 1; }
blood --version | grep -F 'blood 0.0.23 '
out="$PWD/.build"
bundle="$out/Splicenote.app"
mkdir -p "$bundle/Contents/MacOS"
(
  cd core
  blood build splice --release --emit staticlib --emit-header "$out/splice.h" -o "$out/libsplice.a"
)
cp mac/Info.plist "$bundle/Contents/"
mkdir -p "$out/Splicenote.iconset" "$bundle/Contents/Resources"
xcrun swift tools/Icon.swift "$out/Splicenote.iconset"
iconutil -c icns "$out/Splicenote.iconset" -o "$bundle/Contents/Resources/Splicenote.icns"
compile() {
  xcrun swiftc -swift-version 5 -target arm64-apple-macosx15.0 -O -import-objc-header "$out/splice.h" "$@" "$out/libsplice.a"
}
compile mac/*.swift -o "$bundle/Contents/MacOS/Splicenote"
codesign --force --sign - "$bundle"
case "${1:-}" in
  test)
    compile mac/Media.swift tests/main.swift -o "$out/check"
    compile mac/{Media,Host,Editor,Timeline,T3Draft}.swift tests/Links.swift tests/WindowCheck.swift -o "$out/window-check"
    tests/run.sh "$out/check" "$out/window-check"
    ;;
  install)
    mkdir -p "$HOME/Applications"
    ditto "$bundle" "$HOME/Applications/Splicenote.app"
    open "$HOME/Applications/Splicenote.app"
    ;;
  "") echo "$bundle" ;;
  *) echo "Usage: ./build.sh [test|install]"; exit 1 ;;
esac
